// Safe, zero-dependency recursive-descent parser for JavaScript object/array
// literals (used to extract embedded WhoScored JSON-like literals from scraped
// HTML without ever invoking eval() or new Function()).
//
// Supports: objects (quoted or unquoted identifier/numeric keys), arrays
// (including sparse slots), trailing commas, single/double-quoted strings with
// JS escapes, numbers (int, float, scientific, hex, unary +/-), booleans,
// null, undefined, NaN, Infinity, and JS comments.
// Rejects any executable syntax (function calls, identifiers other than the
// allowed keywords, operators, template literals, `new`, `function`, etc.).

'use strict';

const IDENT_START = /^[A-Za-z_$]$/;
const IDENT_PART = /^[A-Za-z0-9_$]$/;
const HEX_DIGIT = /^[0-9A-Fa-f]$/;
const DIGIT = /^[0-9]$/;

function parseJsLiteral(src) {
  if (typeof src !== 'string') {
    throw new TypeError('Expected string input');
  }
  const len = src.length;
  let pos = 0;

  function fail(msg) {
    const snippet = src.slice(Math.max(0, pos - 20), Math.min(len, pos + 20));
    throw new SyntaxError(`${msg} at offset ${pos} near ${JSON.stringify(snippet)}`);
  }

  function skipWsAndComments() {
    while (pos < len) {
      const ch = src[pos];
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v' || ch === '\uFEFF') {
        pos++;
        continue;
      }
      if (ch === '/' && pos + 1 < len) {
        const next = src[pos + 1];
        if (next === '/') {
          pos += 2;
          while (pos < len && src[pos] !== '\n' && src[pos] !== '\r') pos++;
          continue;
        }
        if (next === '*') {
          pos += 2;
          const end = src.indexOf('*/', pos);
          if (end < 0) fail('Unterminated block comment');
          pos = end + 2;
          continue;
        }
      }
      break;
    }
  }

  function parseString() {
    const quote = src[pos++];
    let out = '';
    while (pos < len) {
      const ch = src[pos++];
      if (ch === quote) return out;
      if (ch === '\n' || ch === '\r') fail('Unterminated string literal');
      if (ch !== '\\') {
        out += ch;
        continue;
      }
      if (pos >= len) fail('Unterminated escape sequence');
      const esc = src[pos++];
      switch (esc) {
        case '\\': out += '\\'; break;
        case "'": out += "'"; break;
        case '"': out += '"'; break;
        case '/': out += '/'; break;
        case 'b': out += '\b'; break;
        case 'f': out += '\f'; break;
        case 'n': out += '\n'; break;
        case 'r': out += '\r'; break;
        case 't': out += '\t'; break;
        case 'v': out += '\v'; break;
        case '0':
          if (pos < len && DIGIT.test(src[pos])) fail('Octal escape not allowed');
          out += '\0';
          break;
        case '\n': break; // line continuation
        case '\r':
          if (pos < len && src[pos] === '\n') pos++;
          break;
        case 'x': {
          const hex = src.slice(pos, pos + 2);
          if (hex.length !== 2 || !/^[0-9A-Fa-f]{2}$/.test(hex)) fail('Invalid \\x escape');
          pos += 2;
          out += String.fromCharCode(parseInt(hex, 16));
          break;
        }
        case 'u': {
          if (src[pos] === '{') {
            const close = src.indexOf('}', pos + 1);
            if (close < 0) fail('Invalid \\u{} escape');
            const hex = src.slice(pos + 1, close);
            if (!/^[0-9A-Fa-f]+$/.test(hex)) fail('Invalid \\u{} escape');
            const cp = parseInt(hex, 16);
            if (cp > 0x10ffff) fail('Unicode code point out of range');
            pos = close + 1;
            out += String.fromCodePoint(cp);
          } else {
            const hex = src.slice(pos, pos + 4);
            if (hex.length !== 4 || !/^[0-9A-Fa-f]{4}$/.test(hex)) fail('Invalid \\u escape');
            pos += 4;
            out += String.fromCharCode(parseInt(hex, 16));
          }
          break;
        }
        default:
          // Non-special JS identity escape (e.g. \a -> a)
          out += esc;
          break;
      }
    }
    fail('Unterminated string literal');
  }

  function parseNumber() {
    const start = pos;
    let sign = 1;
    if (src[pos] === '-') {
      sign = -1;
      pos++;
    } else if (src[pos] === '+') {
      pos++;
    }
    if (src.startsWith('Infinity', pos)) {
      pos += 8;
      return sign * Infinity;
    }
    if (src.startsWith('NaN', pos)) {
      pos += 3;
      return NaN;
    }
    if (src[pos] === '0' && (src[pos + 1] === 'x' || src[pos + 1] === 'X')) {
      pos += 2;
      const hexStart = pos;
      while (pos < len && HEX_DIGIT.test(src[pos])) pos++;
      if (pos === hexStart) fail('Invalid hex number');
      return sign * parseInt(src.slice(hexStart, pos), 16);
    }
    let hasDigits = false;
    while (pos < len && DIGIT.test(src[pos])) {
      hasDigits = true;
      pos++;
    }
    if (pos < len && src[pos] === '.') {
      pos++;
      while (pos < len && DIGIT.test(src[pos])) {
        hasDigits = true;
        pos++;
      }
    }
    if (!hasDigits) fail('Invalid number');
    if (pos < len && (src[pos] === 'e' || src[pos] === 'E')) {
      pos++;
      if (pos < len && (src[pos] === '+' || src[pos] === '-')) pos++;
      const expStart = pos;
      while (pos < len && DIGIT.test(src[pos])) pos++;
      if (pos === expStart) fail('Invalid exponent');
    }
    const raw = src.slice(start, pos);
    const num = Number(raw);
    if (Number.isNaN(num)) fail('Invalid number');
    return num;
  }

  function parseIdentifier() {
    const start = pos;
    if (!IDENT_START.test(src[pos])) fail('Expected identifier');
    pos++;
    while (pos < len && IDENT_PART.test(src[pos])) pos++;
    return src.slice(start, pos);
  }

  function parseArray() {
    pos++; // '['
    const arr = [];
    while (true) {
      skipWsAndComments();
      if (pos >= len) fail('Unterminated array');
      if (src[pos] === ']') {
        pos++;
        return arr;
      }
      if (src[pos] === ',') {
        // Sparse array slot -> undefined (JSON.stringify turns this into null)
        arr.push(undefined);
        pos++;
        continue;
      }
      arr.push(parseValue());
      skipWsAndComments();
      if (src[pos] === ',') {
        pos++;
        continue;
      }
      if (src[pos] === ']') {
        pos++;
        return arr;
      }
      fail('Expected , or ] in array');
    }
  }

  function parseObject() {
    pos++; // '{'
    const obj = Object.create(null);
    while (true) {
      skipWsAndComments();
      if (pos >= len) fail('Unterminated object');
      if (src[pos] === '}') {
        pos++;
        return obj;
      }
      let key;
      const ch = src[pos];
      if (ch === '"' || ch === "'") {
        key = parseString();
      } else if (IDENT_START.test(ch)) {
        key = parseIdentifier();
      } else if (DIGIT.test(ch) || ch === '.') {
        key = String(parseNumber());
      } else {
        fail('Expected object property key');
      }
      skipWsAndComments();
      if (src[pos] !== ':') fail('Expected : after object key');
      pos++;
      const val = parseValue();
      // Guard against prototype pollution keys
      if (key !== '__proto__' && key !== 'constructor' && key !== 'prototype') {
        obj[key] = val;
      }
      skipWsAndComments();
      if (src[pos] === ',') {
        pos++;
        continue;
      }
      if (src[pos] === '}') {
        pos++;
        return obj;
      }
      fail('Expected , or } in object');
    }
  }

  function parseValue() {
    skipWsAndComments();
    if (pos >= len) fail('Unexpected end of input');
    const ch = src[pos];
    if (ch === '{') return parseObject();
    if (ch === '[') return parseArray();
    if (ch === '"' || ch === "'") return parseString();
    if (ch === '-' || ch === '+' || ch === '.' || DIGIT.test(ch)) return parseNumber();
    if (IDENT_START.test(ch)) {
      const id = parseIdentifier();
      if (id === 'true') return true;
      if (id === 'false') return false;
      if (id === 'null') return null;
      if (id === 'undefined') return undefined;
      if (id === 'NaN') return NaN;
      if (id === 'Infinity') return Infinity;
      fail(`Disallowed identifier ${JSON.stringify(id)}`);
    }
    fail(`Unexpected token ${JSON.stringify(ch)}`);
  }

  const value = parseValue();
  skipWsAndComments();
  if (pos !== len) fail('Unexpected trailing content');
  return value;
}

module.exports = { parseJsLiteral };
