const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function parseDecimal(s: string): number {
  if (s.length === 0 || s.length > 8) return -1;
  let val = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code < 48 || code > 57) return -1;
    val = val * 10 + (code - 48);
  }
  return val;
}

function parseHex(s: string): number {
  if (s.length === 0 || s.length > 8) return -1;
  let val = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    let digit = -1;
    if (code >= 48 && code <= 57) digit = code - 48;
    else if (code >= 65 && code <= 70) digit = code - 55;
    else if (code >= 97 && code <= 102) digit = code - 87;
    if (digit < 0) return -1;
    val = val * 16 + digit;
  }
  return val;
}

function isValidCodePoint(cp: number): boolean {
  if (cp <= 0 || cp > 0x10ffff) return false;
  if (cp >= 0xd800 && cp <= 0xdfff) return false;
  return true;
}

export function decodeXmlEntities(input: string): string {
  const firstAmp = input.indexOf('&');
  if (firstAmp === -1) return input;

  let out = input.slice(0, firstAmp);
  let i = firstAmp;
  const len = input.length;

  while (i < len) {
    if (input.charCodeAt(i) !== 38 /* '&' */) {
      const nextAmp = input.indexOf('&', i);
      if (nextAmp === -1) {
        out += input.slice(i);
        break;
      }
      out += input.slice(i, nextAmp);
      i = nextAmp;
    }

    const semi = input.indexOf(';', i + 1);
    if (semi === -1 || semi - i > 12) {
      out += '&';
      i += 1;
      continue;
    }

    const ref = input.slice(i + 1, semi);
    let replacement: string | undefined;

    if (ref.length > 1 && ref.charCodeAt(0) === 35 /* '#' */) {
      const cp =
        ref.charCodeAt(1) === 120 /* 'x' */ || ref.charCodeAt(1) === 88 /* 'X' */
          ? parseHex(ref.slice(2))
          : parseDecimal(ref.slice(1));
      if (isValidCodePoint(cp)) {
        replacement = String.fromCodePoint(cp);
      }
    } else if (Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, ref)) {
      replacement = NAMED_ENTITIES[ref];
    }

    if (replacement !== undefined) {
      out += replacement;
      i = semi + 1;
    } else {
      out += '&';
      i += 1;
    }
  }

  return out;
}
