// Extract require.config.params['args'].fixtureMatches array from a WS team page.
// Usage: node extract_ws_fixtures.js <input.html> <output.json>
const fs = require('fs');
const { parseJsLiteral } = require('./parse_js_literal');
const h = fs.readFileSync(process.argv[2], 'utf8');
const marker = 'fixtureMatches:';
let i = h.indexOf(marker);
if (i < 0) { console.error('fixtureMatches not found'); process.exit(1); }
i += marker.length;
while (i < h.length && /\s/.test(h[i])) i++;
if (h[i] !== '[') { console.error('expected ['); process.exit(1); }
let depth = 0, inStr = false, q = '', j = i;
for (; j < h.length; j++) {
  const c = h[j];
  if (inStr) {
    if (c === '\\') j++;
    else if (c === q) inStr = false;
    continue;
  }
  if (c === '"' || c === "'") { inStr = true; q = c; continue; }
  if (c === '[') depth++;
  else if (c === ']') { depth--; if (depth === 0) { j++; break; } }
}
const arr = parseJsLiteral(h.slice(i, j));
fs.writeFileSync(process.argv[3], JSON.stringify(arr));
console.log('rows', arr.length);
