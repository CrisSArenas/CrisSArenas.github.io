"""Write site/src/edge/model.json: the 8-bit weights, a few unseen test images for the page, and the measured results.
The timing figures are the medians printed by bench.c; see README.md in this folder for the computer and the settings."""
import base64, hashlib, json, pathlib
import numpy as np
here = pathlib.Path(__file__).parent; m = json.load(open(here / 'model.json')); b = json.load(open(here / 'bench.json'))
layers = {k: dict(w=base64.b64encode(np.array(l['w'], np.int8).tobytes()).decode(), b=l['b'], m=l['m'], s=l['s']) for k, l in m['layers'].items()}
T = m['tests']; wrong = [i for i, t in enumerate(T) if int(np.argmax(t['out'])) != t['y']]
pick, seen = [], set()
for i, t in enumerate(T):
    if t['y'] not in seen and i not in wrong: seen.add(t['y']); pick.append(i)
pick = sorted(pick, key=lambda i: T[i]['y']) + wrong
meta = {k: m['meta'][k] for k in ('params', 'macs', 'test', 'train', 'floatAcc', 'int8Acc', 'agree', 'floatBytes', 'int8Bytes', 'ramBytes')}
sha = hashlib.sha256(json.dumps(layers, separators=(',', ':')).encode()).hexdigest()
json.dump(dict(sha256=sha, layers=layers, samples=[dict(x=T[i]['x'], y=T[i]['y']) for i in pick], meta=meta, bench=b), open(here / '../../site/src/edge/model.json', 'w'), separators=(',', ':'))
print('wrote site/src/edge/model.json', len(pick), 'samples')
