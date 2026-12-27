"""Validate manager photo credit, file integrity, and coverage."""
import json
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
manifest = json.loads((ROOT / 'data/manager-photos.json').read_text(encoding='utf-8'))
names = set()
for path in ('data/managers.json', 'data/built/managers.json'):
    data = json.loads((ROOT / path).read_text(encoding='utf-8'))
    names.update(name for club in data.values() for stint in club['stints'] for name in stint['name'].split(' & '))
photos, missing = manifest['photos'], manifest['missing']
errors = []
if set(photos) & set(missing): errors.append('Names occur in photos and missing lists')
for name in sorted(names - (set(photos) | set(missing))): errors.append(f'Unaccounted manager: {name}')
for name in sorted((set(photos) | set(missing)) - names): errors.append(f'Unexpected manager: {name}')
paths = set()
for name, photo in photos.items():
    for field in ('path', 'source', 'author', 'license', 'licenseUrl', 'changes'):
        if not isinstance(photo.get(field), str) or not photo[field].strip(): errors.append(f'{name}: missing {field}')
    for field in ('source', 'licenseUrl'):
        if urlparse(photo.get(field, '')).scheme != 'https': errors.append(f'{name}: invalid {field}')
    path = photo.get('path', '')
    image = (ROOT / 'public' / path.lstrip('/')).resolve()
    if not path.startswith('/images/managers/') or not image.is_relative_to((ROOT/'public/images/managers').resolve()): errors.append(f'{name}: invalid path')
    elif path in paths: errors.append(f'{name}: duplicate image')
    else:
        paths.add(path)
        try:
            with Image.open(image) as im:
                if im.format != 'PNG' or im.size not in ((256, 256), (512, 512)):
                    errors.append(f'{name}: expected 256px or 512px square PNG')
                elif 'A' not in im.getbands():
                    errors.append(f'{name}: PNG has no alpha channel')
                im.verify()
            with Image.open(image) as im:
                if 'A' in im.getbands() and im.getchannel('A').getextrema()[0] >= 255:
                    errors.append(f'{name}: PNG is not transparent')
        except Exception as exc: errors.append(f'{name}: unreadable image: {exc}')
for name, reason in missing.items():
    if not isinstance(reason, str) or not reason.strip(): errors.append(f'{name}: missing reason')
print(f'{len(names)} manager names, {len(photos)} photos, {len(missing)} missing, {len(errors)} errors')
for error in errors: print(error)
raise SystemExit(bool(errors))
