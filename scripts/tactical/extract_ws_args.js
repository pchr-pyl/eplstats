// Extract require.config.params["args"] object literal from a WhoScored HTML file.
// Usage: node extract_ws_args.js <input.html> <output.json>
const fs = require('fs');
const { parseJsLiteral } = require('./parse_js_literal');
const html = fs.readFileSync(process.argv[2], 'utf8');
const marker = 'require.config.params["args"] =';
let i = html.indexOf(marker);
if (i < 0) { console.error('marker not found'); process.exit(1); }
i += marker.length;
while (i < html.length && /\s/.test(html[i])) i++;
// find end of statement: '};' at depth 0 followed by newline-ish
let depth = 0, inStr = false, strCh = '', esc = false, end = -1;
for (let j = i; j < html.length; j++) {
  const ch = html[j];
  if (inStr) {
    if (esc) esc = false;
    else if (ch === '\\') esc = true;
    else if (ch === strCh) inStr = false;
    continue;
  }
  if (ch === '"' || ch === "'") { inStr = true; strCh = ch; continue; }
  if (ch === '{') depth++;
  else if (ch === '}') {
    depth--;
    if (depth === 0) {
      // expect ';' next non-space
      let k = j + 1;
      while (k < html.length && /\s/.test(html[k])) k++;
      if (html[k] === ';') { end = j + 1; break; }
    }
  }
}
if (end < 0) { console.error('end not found'); process.exit(1); }
const literal = html.slice(i, end);
const obj = parseJsLiteral(literal);
fs.writeFileSync(process.argv[3], JSON.stringify(obj));
console.log('wrote', process.argv[3], literal.length, 'chars');
console.log('keys:', Object.keys(obj));
