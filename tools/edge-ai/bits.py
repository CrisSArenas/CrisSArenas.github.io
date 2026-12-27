"""Accuracy of the digit network when its weights are stored with 2 to 8 bits (symmetric, one scale per output channel).
Activations stay in floating point here, so this shows the effect of the weights alone."""
import json, pathlib
import numpy as np
here = pathlib.Path(__file__).parent; m = json.load(open(here / 'model.json')); F = {k: np.array(v, np.float64) for k, v in m['float'].items()}
X = np.array([t['x'] for t in m['tests']], float).reshape(-1, 1, 8, 8) / 16; y = np.array([t['y'] for t in m['tests']])
shape = {'c1.weight': (8, 1, 3, 3), 'c2.weight': (16, 8, 3, 3), 'f1.weight': (32, 256), 'f2.weight': (10, 32)}
def conv(x, w, b):
    p = np.pad(x, ((0, 0), (0, 0), (1, 1), (1, 1))); out = np.zeros((len(x), w.shape[0], 8, 8)) + b[None, :, None, None]
    for r in range(3):
        for c in range(3): out += np.einsum('nihw,oi->nohw', p[:, :, r:r + 8, c:c + 8], w[:, :, r, c])
    return np.maximum(out, 0)
def run(bits):
    W = {}
    for k, s in shape.items():
        w = F[k].reshape(s)
        if bits < 32:
            top = 2 ** (bits - 1) - 1; sc = np.abs(w).max(tuple(range(1, w.ndim)), keepdims=True) / top; w = np.clip(np.round(w / sc), -top, top) * sc
        W[k] = w
    a = conv(X, W['c1.weight'], F['c1.bias']); a = conv(a, W['c2.weight'], F['c2.bias']); a = a.reshape(len(X), 16, 4, 2, 4, 2).max((3, 5)).reshape(len(X), -1)
    a = np.maximum(a @ W['f1.weight'].T + F['f1.bias'], 0) @ W['f2.weight'].T + F['f2.bias']
    return int((a.argmax(1) == y).sum())
res = {b: run(b) for b in (2, 3, 4, 5, 6, 7, 8, 32)}; n = sum(int(np.prod(s)) for s in shape.values())
print('right of', len(y), res); print('percent', {b: round(100 * v / len(y), 1) for b, v in res.items()}); print('weights', n, {b: round(n * b / 8 / 1024, 1) for b in res})
json.dump(dict(tests=len(y), weights=n, right=res), open(here / 'bits.json', 'w'))
