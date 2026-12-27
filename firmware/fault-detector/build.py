"""Train the network of the fault detector and put its weights into the C file.

    python firmware/fault-detector/build.py

1. make_data.mjs simulates motors.  2. The C code itself, compiled here, turns each recording into its 52 inputs.
3. PyTorch learns from them.  4. The weights become 8-bit whole numbers and are written into detector.gen.c.
5. The finished C program is measured on motors it has never seen. Every figure on the page comes from step 5."""
import json, pathlib, subprocess, sys, tempfile
import numpy as np, torch

HERE = pathlib.Path(__file__).resolve().parent
VC = r'C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools\VC\Auxiliary\Build\vcvars64.bat'
BLANK = '#define SHIFT 8\nstatic const int8_t WEIGHT1[INPUTS * HIDDEN] = {0};\nstatic const int32_t BIAS1[HIDDEN] = {0};\nstatic const int8_t WEIGHT2[CLASSES * HIDDEN] = {0};\nstatic const int32_t BIAS2[CLASSES] = {0};\n'


def compile_c(tmp, source, name):
    (tmp / f'{name}.c').write_text(source, encoding='utf-8'); host = (HERE / 'host.c').read_text(encoding='utf-8').replace('DETECTOR', f'"{name}.c"'); (tmp / f'{name}_host.c').write_text(host, encoding='utf-8')
    (tmp / 'b.bat').write_text(f'@call "{VC}" >nul 2>nul\r\n@cd /d "{tmp}"\r\n@cl /nologo /O2 /W3 {name}_host.c /Fe:{name}.exe >{name}.log\r\n')
    subprocess.run(['cmd', '/c', str(tmp / 'b.bat')], check=True, stderr=subprocess.DEVNULL); return tmp / f'{name}.exe'


def run(exe, tmp, part):
    out = subprocess.run([str(exe), str(tmp / f'{part}.head'), str(tmp / f'{part}.body')], capture_output=True, text=True, check=True).stdout
    return np.array([l.split() for l in out.splitlines()], dtype=np.int64), np.fromfile(tmp / f'{part}.head', np.float32).reshape(-1, 5)


def c_list(a, per=20):
    a = [str(int(v)) for v in np.asarray(a).ravel()]; return '{\n' + ',\n'.join('  ' + ', '.join(a[i:i + per]) for i in range(0, len(a), per)) + '\n}'


def main():
    torch.set_num_threads(1); torch.manual_seed(1); source = (HERE / 'detector.c').read_text(encoding='utf-8')
    with tempfile.TemporaryDirectory() as t:
        tmp = pathlib.Path(t); subprocess.run(['node', '--experimental-strip-types', '--no-warnings', str(HERE / 'make_data.mjs'), t], check=True)
        exe = compile_c(tmp, source.replace('/*WEIGHTS*/', BLANK), 'blank'); d, h = run(exe, tmp, 'train')
        x = torch.tensor(d[:, :52], dtype=torch.float32) / 64; y = torch.tensor(h[:, 0], dtype=torch.long)
        net = torch.nn.Sequential(torch.nn.Linear(52, 16), torch.nn.ReLU(), torch.nn.Dropout(.1), torch.nn.Linear(16, 4)); opt = torch.optim.AdamW(net.parameters(), 3e-3, weight_decay=2e-3); loss = torch.nn.CrossEntropyLoss(weight=torch.tensor([1.8, 1., 1., 1.]))
        for epoch in range(60):
            for g in opt.param_groups: g['lr'] = 3e-3 * (1 - epoch / 60) + 1e-4
            for i in torch.randperm(len(x)).split(128): opt.zero_grad(); loss(net(x[i] + .03 * torch.randn_like(x[i])), y[i]).backward(); opt.step()
            with torch.no_grad(): net[0].weight.clamp_(-1.9, 1.9)
        net.eval(); w1, b1, w2, b2 = [p.detach().numpy().astype(np.float64) for p in (net[0].weight, net[0].bias, net[3].weight, net[3].bias)]
        # whole numbers: input = 64 x, first layer in steps of s1, hidden values in steps that fill one byte
        s1 = 127 / np.abs(w1).max(); W1 = np.round(w1 * s1); top = np.percentile(np.maximum(0, d[:, :52] @ W1.T + b1 * s1 * 64), 99.9); shift = max(0, int(np.ceil(np.log2(top / 255)))); B1 = np.round(b1 * s1 * 64) + (1 << shift >> 1)
        unit = 2 ** shift / (s1 * 64); s2 = 127 / np.abs(w2).max(); W2 = np.round(w2 * s2); B2 = np.round(b2 * s2 / unit)
        weights = f'// Learned by build.py from simulated motors. Do not edit by hand.\n#define SHIFT {shift}\nstatic const int8_t WEIGHT1[INPUTS * HIDDEN] = {c_list(W1)};\nstatic const int32_t BIAS1[HIDDEN] = {c_list(B1, 8)};\nstatic const int8_t WEIGHT2[CLASSES * HIDDEN] = {c_list(W2, 16)};\nstatic const int32_t BIAS2[CLASSES] = {c_list(B2)};\n'
        final = source.replace('/*WEIGHTS*/', weights); (HERE / 'detector.gen.c').write_text(final, encoding='utf-8', newline='\n')
        r, th = run(compile_c(tmp, final, 'final'), tmp, 'test'); label, damage, noise, said = th[:, 0].astype(int), th[:, 1], th[:, 3], r[:, 56]
        with torch.no_grad(): full = net(torch.tensor(r[:, :52], dtype=torch.float32) / 64).argmax(1).numpy()
        table = [[int(((label == a) & (said == b)).sum()) for b in range(4)] for a in range(4)]; by = [dict(damage=round(lo, 2), right=round(float((said == label)[(label > 0) & (damage >= lo) & (damage < lo + .17)].mean() * 100), 1)) for lo in np.arange(.15, 1, .17)]
        out = dict(motors=len(label), right=round(float((said == label).mean() * 100), 2), rightWith32Bit=round(float((full == label).mean() * 100), 2), falseAlarms=round(float((said[label == 0] != 0).mean() * 100), 2), missed=round(float((said[label > 0] == 0).mean() * 100), 2), wrongPart=round(float(((said != label) & (said > 0) & (label > 0)).sum() / (label > 0).sum() * 100), 2), byDamage=by, table=table, samples=[dict(motor=[float(v) for v in th[i]], scores=[int(v) for v in r[i, 52:56]]) for i in range(60)], weightBytes=int(W1.size + W2.size + 4 * (B1.size + B2.size)), shift=shift)
        (HERE / 'result.json').write_text(json.dumps(out, indent=1) + '\n', encoding='utf-8'); print(json.dumps({k: v for k, v in out.items() if k != 'samples'}))


if __name__ == '__main__': main()
