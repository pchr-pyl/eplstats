"""Measure where the face sits in every manager photo.

Writes data/manager-photo-focus.json, which the managers page uses to show every face at the same
size and place. It only reads data/manager-photos.json and the images; it never changes them.
A photo that has not been measured yet still shows, framed as a normal head-and-shoulders crop.

  python -X utf8 scripts/build/manager_photo_focus.py --model face_detection_yunet_2023mar.onnx
  python -X utf8 scripts/build/manager_photo_focus.py --check    (no model needed)

Model (230 KB, MIT): https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet
All figures are fractions of the square image: x, y = face centre, h = face height, b = lowest solid
row, px = image width, cut = sides where the subject runs into the image edge. `sha` ties an entry to the exact file.
"""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'data/manager-photo-focus.json'

ap = argparse.ArgumentParser()
ap.add_argument('--model')
ap.add_argument('--check', action='store_true')
args = ap.parse_args()

photos = json.loads((ROOT / 'data/manager-photos.json').read_text(encoding='utf-8'))['photos']
old = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
files = {p['path']: ROOT / 'public' / p['path'].lstrip('/') for p in photos.values()}
sha = {k: hashlib.sha256(f.read_bytes()).hexdigest()[:12] for k, f in files.items()}
todo = [k for k in files if old.get(k, {}).get('sha') != sha[k]]
if args.check or not todo:
    print(f'{len(files)} photos, {len(todo)} not measured')
    for k in todo:
        print(k)
    raise SystemExit(bool(todo))
if not args.model:
    raise SystemExit(f'{len(todo)} photos to measure: pass --model (see the top of this file)')

import cv2  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

N, PAD = 480, 80
detector = cv2.FaceDetectorYN.create(args.model, '', (N + 2 * PAD, N + 2 * PAD), 0.5)
out, missed = {k: v for k, v in old.items() if k in files and k not in todo}, []
for key in todo:
    src = Image.open(files[key]).convert('RGBA')
    im = src.resize((N, N))
    solid = np.array(im)[:, :, 3] > 160
    flat = Image.new('RGBA', (N + 2 * PAD, N + 2 * PAD), (128, 128, 128, 255))
    flat.alpha_composite(im, (PAD, PAD))
    found = detector.detect(cv2.cvtColor(np.array(flat.convert('RGB')), cv2.COLOR_RGB2BGR))[1]
    if found is None:
        missed.append(key)
        continue
    x, y, w, h = max(found, key=lambda f: f[2] * f[3] * f[14])[:4]
    rows = np.where(solid.mean(axis=1) > 0.03)[0]
    out[key] = {
        'sha': sha[key],
        'x': round(float(x + w / 2 - PAD) / N, 3), 'y': round(float(y + h / 2 - PAD) / N, 3), 'h': round(float(h) / N, 3),
        'b': round((int(rows[-1]) + 1) / N, 3), 'px': src.width,
        'cut': ''.join(s for s, c in (('l', 1), ('r', N - 2)) if solid[:, c].mean() > 0.06),
    }
OUT.write_text(json.dumps(dict(sorted(out.items())), indent=1) + '\n', encoding='utf-8')
print(f'{len(todo) - len(missed)} measured, {len(missed)} without a face')
for k in missed:
    print(k)
