import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const menuCss = readFileSync(new URL('../../public/menu.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../../public/partie.html', import.meta.url), 'utf8');

/** Class names used by an element of the page, by its id. */
function classesOf(id: string): string[] {
  const tag = new RegExp(`<[^>]*\\bid="${id}"[^>]*>`).exec(html)?.[0] ?? '';
  return (/class="([^"]*)"/.exec(tag)?.[1] ?? '').split(/\s+/).filter(Boolean);
}

describe('game screen header', () => {
  it('does not reuse a class styled by menu.css (it would draw the title as a big card)', () => {
    const classes = classesOf('mode');
    expect(classes).toContain('game-mode');
    for (const name of classes) {
      expect(menuCss).not.toMatch(new RegExp(`(^|[\\s,}])\\.${name}\\s*[{,]`, 'm'));
    }
  });
});
