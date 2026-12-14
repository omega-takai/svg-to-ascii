import type { DiagnosticCollector } from '../diagnostics.js';
import type { Limits } from '../types.js';
import { decodeXmlEntities } from './entities.js';

export interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: XmlElement[];
}

function isWhitespace(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13;
}

function isNameChar(c: number): boolean {
  // letters, digits, '-', '_', ':', '.'
  return (
    (c >= 65 && c <= 90) ||
    (c >= 97 && c <= 122) ||
    (c >= 48 && c <= 57) ||
    c === 45 ||
    c === 95 ||
    c === 58 ||
    c === 46 ||
    c >= 0x80
  );
}

function stripSvgPrefix(rawName: string): string {
  if (rawName.startsWith('svg:')) {
    return rawName.slice(4);
  }
  return rawName;
}

function skipWhitespace(s: string, pos: number): number {
  const len = s.length;
  while (pos < len && isWhitespace(s.charCodeAt(pos))) {
    pos++;
  }
  return pos;
}

function skipDoctype(s: string, pos: number): number {
  const len = s.length;
  let bracketDepth = 0;
  let quote = 0;

  while (pos < len) {
    const c = s.charCodeAt(pos);
    if (quote !== 0) {
      if (c === quote) quote = 0;
      pos++;
      continue;
    }
    if (c === 34 /* '"' */ || c === 39 /* "'" */) {
      quote = c;
      pos++;
      continue;
    }
    if (c === 91 /* '[' */) {
      bracketDepth++;
      pos++;
      continue;
    }
    if (c === 93 /* ']' */) {
      if (bracketDepth > 0) bracketDepth--;
      pos++;
      continue;
    }
    if (c === 62 /* '>' */ && bracketDepth === 0) {
      return pos + 1;
    }
    pos++;
  }
  return len;
}

export function parseXml(
  input: string,
  limits: Limits,
  diag: DiagnosticCollector,
): XmlElement | null {
  const len = input.length;
  let pos = 0;
  let root: XmlElement | null = null;
  const stack: XmlElement[] = [];
  let elementCount = 0;
  let elementLimitWarned = false;
  let depthLimitWarned = false;
  // When inside an over-depth subtree, we track depth relative to maxDepth so closing tags balance cleanly.
  let ignoredDepth = 0;

  while (pos < len) {
    const lt = input.indexOf('<', pos);
    if (lt === -1) break;
    pos = lt + 1;
    if (pos >= len) break;

    const c = input.charCodeAt(pos);

    // Processing instruction <?...?>
    if (c === 63 /* '?' */) {
      const end = input.indexOf('?>', pos + 1);
      if (end === -1) break;
      pos = end + 2;
      continue;
    }

    // Comment, CDATA, DOCTYPE
    if (c === 33 /* '!' */) {
      if (input.startsWith('!--', pos + 1)) {
        const end = input.indexOf('-->', pos + 4);
        if (end === -1) break;
        pos = end + 3;
        continue;
      }
      if (input.startsWith('![CDATA[', pos)) {
        const end = input.indexOf(']]>', pos + 8);
        if (end === -1) break;
        pos = end + 3;
        continue;
      }
      if (input.startsWith('!DOCTYPE', pos) || input.startsWith('!doctype', pos)) {
        pos = skipDoctype(input, pos + 8);
        continue;
      }
      // Other <!...> declaration
      const end = input.indexOf('>', pos + 1);
      if (end === -1) break;
      pos = end + 1;
      continue;
    }

    // Closing tag </...>
    if (c === 47 /* '/' */) {
      pos++;
      const nameStart = pos;
      while (pos < len && isNameChar(input.charCodeAt(pos))) {
        pos++;
      }
      const rawName = input.slice(nameStart, pos);
      const name = stripSvgPrefix(rawName);
      const closeGt = input.indexOf('>', pos);
      if (closeGt === -1) break;
      pos = closeGt + 1;

      if (ignoredDepth > 0) {
        ignoredDepth--;
        continue;
      }

      // Pop up to matching tag name on stack
      let foundIdx = -1;
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].name === name) {
          foundIdx = k;
          break;
        }
      }
      if (foundIdx !== -1) {
        stack.length = foundIdx;
      }
      continue;
    }

    // Opening tag <name ...>
    if (!isNameChar(c)) {
      // Not a valid tag start, advance past '<'
      continue;
    }

    const nameStart = pos;
    while (pos < len && isNameChar(input.charCodeAt(pos))) {
      pos++;
    }
    const rawName = input.slice(nameStart, pos);
    const name = stripSvgPrefix(rawName);

    const attrs: Record<string, string> = Object.create(null) as Record<string, string>;
    let selfClosing = false;
    let tagClosed = false;

    while (pos < len) {
      pos = skipWhitespace(input, pos);
      if (pos >= len) break;

      const ch = input.charCodeAt(pos);
      if (ch === 62 /* '>' */) {
        pos++;
        tagClosed = true;
        break;
      }
      if (ch === 47 /* '/' */) {
        pos++;
        if (pos < len && input.charCodeAt(pos) === 62 /* '>' */) {
          pos++;
          selfClosing = true;
          tagClosed = true;
          break;
        }
        continue;
      }

      if (!isNameChar(ch)) {
        // Unexpected char in tag; advance 1 char to guarantee progress
        pos++;
        continue;
      }

      const attrStart = pos;
      while (pos < len && isNameChar(input.charCodeAt(pos))) {
        pos++;
      }
      const attrName = input.slice(attrStart, pos);
      pos = skipWhitespace(input, pos);

      let attrValue = '';
      if (pos < len && input.charCodeAt(pos) === 61 /* '=' */) {
        pos++;
        pos = skipWhitespace(input, pos);
        if (pos < len) {
          const quote = input.charCodeAt(pos);
          if (quote === 34 /* '"' */ || quote === 39 /* "'" */) {
            pos++;
            const valStart = pos;
            const endQuote = input.indexOf(quote === 34 ? '"' : "'", pos);
            if (endQuote === -1) {
              attrValue = decodeXmlEntities(input.slice(valStart));
              pos = len;
            } else {
              attrValue = decodeXmlEntities(input.slice(valStart, endQuote));
              pos = endQuote + 1;
            }
          } else {
            const valStart = pos;
            while (
              pos < len &&
              !isWhitespace(input.charCodeAt(pos)) &&
              input.charCodeAt(pos) !== 62 &&
              input.charCodeAt(pos) !== 47
            ) {
              pos++;
            }
            attrValue = decodeXmlEntities(input.slice(valStart, pos));
          }
        }
      }

      if (attrName.length > 0 && attrName !== '__proto__' && attrName !== 'constructor') {
        attrs[attrName] = attrValue;
      }
    }

    if (!tagClosed) {
      // Unclosed tag at EOF: ignore partial tag safely
      break;
    }

    if (ignoredDepth > 0) {
      if (!selfClosing) {
        ignoredDepth++;
      }
      continue;
    }

    // First root element must be <svg>
    if (root === null) {
      if (name !== 'svg') {
        return null;
      }
      const elem: XmlElement = { name, attrs, children: [] };
      root = elem;
      elementCount = 1;
      if (!selfClosing) {
        stack.push(elem);
      }
      continue;
    }

    if (stack.length === 0) {
      // Trailing elements after root </svg> are ignored
      continue;
    }

    // Check depth limit: stack.length is current parent's depth (root is at stack[0], so child would have depth stack.length + 1)
    if (stack.length >= limits.maxDepth) {
      if (!depthLimitWarned) {
        depthLimitWarned = true;
        diag.add(
          'LIMIT_EXCEEDED',
          'error',
          'skipped',
          'depth',
          `Maximum element nesting depth (${limits.maxDepth}) exceeded.`,
          'Flatten deeply nested <g> groups.',
        );
      }
      if (!selfClosing) {
        ignoredDepth = 1;
      }
      continue;
    }

    if (elementCount >= limits.maxElements) {
      if (!elementLimitWarned) {
        elementLimitWarned = true;
        diag.add(
          'LIMIT_EXCEEDED',
          'error',
          'skipped',
          'elements',
          `Maximum element count (${limits.maxElements}) exceeded.`,
          'Simplify the SVG or increase limits.maxElements.',
        );
      }
      if (!selfClosing) {
        ignoredDepth = 1;
      }
      continue;
    }

    elementCount++;
    const elem: XmlElement = { name, attrs, children: [] };
    stack[stack.length - 1].children.push(elem);
    if (!selfClosing) {
      stack.push(elem);
    }
  }

  return root;
}
