"""List manager names and associated club records for photo research.

Names are provisional keys, not proof that people sharing a name are identical.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
records = json.loads((ROOT / 'data/managers.json').read_text(encoding='utf-8'))
people = {}
for club, data in records.items():
    for stint in data['stints']:
        entry = stint['name']
        for name in entry.split(' & '):
            person = people.setdefault(name, {'name': name, 'sourceNames': set(), 'clubs': set()})
            person['sourceNames'].add(entry)
            person['clubs'].add(club)

inventory = []
for person in sorted(people.values(), key=lambda x: x['name'].casefold()):
    inventory.append({**person, 'sourceNames': sorted(person['sourceNames']), 'clubs': sorted(person['clubs'])})

out = ROOT / 'data/manager-photo-inventory.json'
out.write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(f'{len(inventory)} provisional people written to {out.relative_to(ROOT)}')
