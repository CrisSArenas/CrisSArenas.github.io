"""Train a small digit classifier, quantize it to 8-bit integers and write everything the site needs.

Data: the UCI handwritten digits that ship with scikit-learn (1,797 images, 8 x 8 pixels, values 0 to 16, made by
counting ink in 4 x 4 blocks of a 32 x 32 drawing). No download is needed. The test images are never used for
training, for choosing the epoch or for calibration.

Output: model.json (weights, scales and test vectors) used by site/src/edge/ and by bench.c.
Run: python tools/edge-ai/train.py
"""
import json, math, pathlib, time
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split

SEED = 7
torch.manual_seed(SEED); np.random.seed(SEED); torch.set_num_threads(6)
here = pathlib.Path(__file__).parent

d = load_digits()
X, y = d.images.astype(np.float32) / 16, d.target.astype(np.int64)
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.25, random_state=SEED, stratify=y)
Xtr, Xva, ytr, yva = train_test_split(Xtr, ytr, test_size=0.15, random_state=SEED, stratify=ytr)
T = lambda a: torch.from_numpy(a)[:, None] if a.ndim == 3 else torch.from_numpy(a)
xtr, xva, xte = T(Xtr), T(Xva), T(Xte); ttr, tva, tte = map(T, (ytr, yva, yte))


class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.c1 = nn.Conv2d(1, 8, 3, padding=1)
        self.c2 = nn.Conv2d(8, 16, 3, padding=1)
        self.f1 = nn.Linear(16 * 4 * 4, 32)
        self.f2 = nn.Linear(32, 10)

    def forward(self, x, keep=None):
        a = F.relu(self.c1(x)); b = F.max_pool2d(F.relu(self.c2(a)), 2)
        c = F.relu(self.f1(b.flatten(1))); o = self.f2(c)
        if keep is not None:
            for k, v in zip(('a1', 'a2', 'a3', 'a4'), (a, b, c, o)): keep[k] = v
        return o


def jitter(x):
    """small shifts, turns, size and stroke changes, so that a mouse drawing still looks familiar"""
    n = x.shape[0]
    ang = (torch.rand(n) - .5) * .5; sc = 1 + (torch.rand(n) - .5) * .4; sh = (torch.rand(n) - .5) * .5
    tx, ty = (torch.rand(n) - .5) * .5, (torch.rand(n) - .5) * .4
    m = torch.stack([torch.stack([sc * ang.cos(), -ang.sin() + sh, tx], 1), torch.stack([ang.sin(), sc * ang.cos(), ty], 1)], 1)
    out = F.grid_sample(x, F.affine_grid(m, x.shape, align_corners=False), align_corners=False)
    gain = .75 + torch.rand(n, 1, 1, 1) * .7
    return (out * gain).clamp(0, 1)


net = Net(); opt = torch.optim.AdamW(net.parameters(), lr=3e-3, weight_decay=1e-3)
EPOCHS = 160; sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, EPOCHS)
acc = lambda m, x, t: (m(x).argmax(1) == t).float().mean().item()
best, state, t0 = 0, None, time.time()
for ep in range(EPOCHS):
    net.train()
    for idx in torch.randperm(len(xtr)).split(64):
        xb = jitter(xtr[idx]) if torch.rand(1) < .8 else xtr[idx]
        loss = F.cross_entropy(net(xb), ttr[idx], label_smoothing=.03); opt.zero_grad(); loss.backward(); opt.step()
    sched.step(); net.eval()
    with torch.no_grad(): v = acc(net, xva, tva)
    if v >= best: best, state = v, {k: t.clone() for k, t in net.state_dict().items()}
net.load_state_dict(state); net.eval()
params = sum(p.numel() for p in net.parameters())

# ---------- quantization: symmetric int8 weights per output channel, uint8 activations, 32-bit bias ----------
with torch.no_grad():
    acts = {}; net(torch.cat([xtr, jitter(xtr)]), acts)
    top = {k: float(torch.quantile(v.flatten()[torch.randperm(v.numel())[:200000]], .9999)) for k, v in acts.items() if k != 'a4'}
s_in = 1 / 16  # the input really is an integer from 0 to 16
s = {'in': s_in, **{k: v / 255 for k, v in top.items()}}


def quant(w, b, sin, sout):
    dims = tuple(range(1, w.dim())); sw = (w.abs().amax(dims) / 127).clamp_min(1e-9).double()
    qw = torch.round(w.double() / sw.view(-1, *[1] * (w.dim() - 1))).clamp(-127, 127).to(torch.int32)
    qb = torch.round(b.double() / (sw * sin)).to(torch.int64)
    if sout is None: sout = float(sw.max() * sin * 256)      # output layer: only the order of the scores matters
    mult, shift = [], []                                      # real multiplier -> 31-bit integer and a right shift
    for r in (sw * sin / sout).tolist():
        m, e = math.frexp(r); q = round(m * 2 ** 31)
        if q == 2 ** 31: q //= 2; e += 1
        mult.append(q); shift.append(31 - e)
    return dict(w=qw.flatten().tolist(), b=qb.tolist(), m=mult, s=shift), sout


L = {}
L['c1'], _ = quant(net.c1.weight.data, net.c1.bias.data, s['in'], s['a1'])
L['c2'], _ = quant(net.c2.weight.data, net.c2.bias.data, s['a1'], s['a2'])
L['f1'], _ = quant(net.f1.weight.data, net.f1.bias.data, s['a2'], s['a3'])
L['f2'], s_out = quant(net.f2.weight.data, net.f2.bias.data, s['a3'], None)


# ---------- integer-only reference, the one that bench.c and engine.ts must match bit for bit ----------
def requant(acc, m, sh):
    """(acc * m) >> sh, rounded half away from minus infinity, exactly as in the C and TypeScript versions"""
    return (acc.astype(np.int64) * m + (np.int64(1) << (sh - 1))) >> sh


def infer(img):
    x = np.zeros((1, 10, 10), np.int64); x[0, 1:9, 1:9] = img
    for name, ci, co in (('c1', 1, 8), ('c2', 8, 16)):
        l = L[name]; w = np.array(l['w']).reshape(co, ci, 3, 3); out = np.zeros((co, 8, 8), np.int64)
        for o in range(co):
            a = np.full((8, 8), l['b'][o], np.int64)
            for i in range(ci):
                for r in range(3):
                    for c in range(3): a += w[o, i, r, c] * x[i, r:r + 8, c:c + 8]
            out[o] = np.clip(requant(a, l['m'][o], l['s'][o]), 0, 255)
        if name == 'c2': out = out.reshape(co, 4, 2, 4, 2).max((2, 4)); x = out
        else: x = np.pad(out, ((0, 0), (1, 1), (1, 1)))
    v = x.flatten()
    for name, n_out in (('f1', 32), ('f2', 10)):
        l = L[name]; w = np.array(l['w']).reshape(n_out, -1); a = w @ v + np.array(l['b'])
        r = np.array([requant(a[k], l['m'][k], l['s'][k]) for k in range(n_out)])
        v = np.clip(r, 0, 255) if name == 'f1' else r
    return v


raw = np.rint(Xte * 16).astype(int)
scores = np.array([infer(i) for i in raw]); q_acc = float((scores.argmax(1) == yte).mean())
with torch.no_grad(): f_out = net(xte); f_acc = acc(net, xte, tte)
agree = float((scores.argmax(1) == f_out.argmax(1).numpy()).mean())
flash_int8 = sum(len(l['w']) + 4 * len(l['b']) + 4 * len(l['m']) + len(l['s']) for l in L.values())
macs = 8 * 64 * 9 + 16 * 64 * 8 * 9 + 256 * 32 + 32 * 10
ram = 8 * 64 + 16 * 64 + 32 + 10 * 4  # activations held at the same time in the C version
conf = np.zeros((10, 10), int)
for t, p in zip(yte, scores.argmax(1)): conf[t, p] += 1
f32 = {k: [float(f'{v:.6g}') for v in p.detach().flatten().tolist()] for k, p in net.named_parameters()}
meta = dict(params=params, macs=macs, test=len(yte), train=len(ytr) + len(yva), floatAcc=f_acc, int8Acc=q_acc, agree=agree, floatBytes=params * 4, int8Bytes=flash_int8, ramBytes=ram,
            errors=[[int(t), int(p)] for t, p in zip(yte, scores.argmax(1)) if t != p])
json.dump(dict(meta=meta, outScale=s_out, layers=L, tests=[dict(x=raw[i].flatten().tolist(), y=int(yte[i]), out=scores[i].tolist()) for i in range(len(raw))], float=f32), open(here / 'model.json', 'w'))
print(json.dumps({k: v for k, v in meta.items()}, indent=1)); print(f'{time.time() - t0:.0f} s, validation {best:.4f}')
