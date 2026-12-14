import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { svgToAscii } from '../src/index.js';
import { BASIC_SHAPES } from './fixtures/basic-shapes.js';

const LUCIDE_ICONS = [
  'house',
  'search',
  'settings',
  'user',
  'mail',
  'calendar',
  'camera',
  'heart',
  'star',
  'check',
  'x',
  'plus',
  'minus',
  'arrow-right',
  'arrow-up',
  'chevron-down',
  'circle',
  'square',
  'triangle',
  'menu',
  'bell',
  'lock',
  'cloud',
  'sun',
  'moon',
  'folder',
  'file',
  'trash-2',
  'download',
  'upload',
] as const;

describe('golden snapshots', () => {
  for (const shape of BASIC_SHAPES) {
    for (const preset of ['ascii', 'box'] as const) {
      it(`basic shape ${shape.name} (${preset})`, async () => {
        const out = svgToAscii(shape.svg, { width: 40, charset: preset });
        await expect(out).toMatchFileSnapshot(`./__golden__/basic-${shape.name}.${preset}.txt`);
      });
    }
  }

  for (const name of LUCIDE_ICONS) {
    it(`lucide ${name} (ascii)`, async () => {
      const iconUrl = new URL(`../node_modules/lucide-static/icons/${name}.svg`, import.meta.url);
      const svg = fs.readFileSync(iconUrl, 'utf8');
      const out = svgToAscii(svg, { width: 32, charset: 'ascii' });
      await expect(out).toMatchFileSnapshot(`./__golden__/lucide-${name}.ascii.txt`);
    });
  }
});
