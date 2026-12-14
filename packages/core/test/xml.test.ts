import { describe, expect, it } from 'vitest';
import { DiagnosticCollector } from '../src/diagnostics.js';
import { DEFAULT_LIMITS } from '../src/types.js';
import { parseXml } from '../src/xml/scanner.js';

describe('parseXml', () => {
  it('parses basic svg with comments, processing instructions, CDATA, and DOCTYPE', () => {
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [
  <!ENTITY foo "bar">
]>
<!-- leading comment -->
<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
  <![CDATA[<ignored/>]]>
  <g id='grp'>
    <path d="M0 0 L10 10" />
    <circle cx="5" cy="5" r="3"/>
  </g>
</svg>`;
    const diag = new DiagnosticCollector();
    const root = parseXml(svg, DEFAULT_LIMITS, diag);
    expect(root).not.toBeNull();
    expect(root?.name).toBe('svg');
    expect(root?.attrs.viewBox).toBe('0 0 24 24');
    expect(root?.children).toHaveLength(1);
    expect(root?.children[0].name).toBe('g');
    expect(root?.children[0].attrs.id).toBe('grp');
    expect(root?.children[0].children).toHaveLength(2);
    expect(diag.toArray()).toHaveLength(0);
  });

  it('decodes named and numeric XML entities in attributes', () => {
    const svg = `<svg id="a&amp;b &lt;1&gt; &quot;q&quot; &apos;s&apos; &#65; &#x42; &unknown;"></svg>`;
    const diag = new DiagnosticCollector();
    const root = parseXml(svg, DEFAULT_LIMITS, diag);
    expect(root?.attrs.id).toBe(`a&b <1> "q" 's' A B &unknown;`);
  });

  it('strips svg: prefix and preserves other namespace prefixes', () => {
    const svg = `<svg:svg><svg:path d="M0 0"/><inkscape:perspective id="p1"/><sodipodi:namedview/></svg:svg>`;
    const diag = new DiagnosticCollector();
    const root = parseXml(svg, DEFAULT_LIMITS, diag);
    expect(root?.name).toBe('svg');
    expect(root?.children.map((c) => c.name)).toEqual([
      'path',
      'inkscape:perspective',
      'sodipodi:namedview',
    ]);
  });

  it('handles unclosed tags and comments safely at EOF', () => {
    const diag = new DiagnosticCollector();
    expect(parseXml('<svg><path d="M0 0"/><!-- unclosed', DEFAULT_LIMITS, diag)?.children).toHaveLength(1);
    expect(parseXml('<svg><rect width="10"', DEFAULT_LIMITS, diag)?.name).toBe('svg');
    expect(parseXml('<div>not svg</div>', DEFAULT_LIMITS, diag)).toBeNull();
  });

  it('enforces maxElements and maxDepth limits', () => {
    const diag = new DiagnosticCollector();
    const limits = { ...DEFAULT_LIMITS, maxElements: 3, maxDepth: 2 };
    const svg = `<svg><g><g><rect width="1" height="1"/></g></g><line x1="0" y1="0" x2="1" y2="1"/><circle r="1"/></svg>`;
    const root = parseXml(svg, limits, diag);
    expect(root).not.toBeNull();
    const diags = diag.toArray();
    expect(diags.some((d) => d.code === 'LIMIT_EXCEEDED' && d.target === 'depth')).toBe(true);
    expect(diags.some((d) => d.code === 'LIMIT_EXCEEDED' && d.target === 'elements')).toBe(true);
  });
});
