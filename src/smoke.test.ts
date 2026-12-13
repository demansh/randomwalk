import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('index.html placeholder', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

  it('declares a mobile viewport', () => {
    // GIVEN the page markup
    // WHEN looking for the viewport meta
    const viewport = /<meta name="viewport" content="([^"]+)"/.exec(html)?.[1];

    // THEN it fits device width at 1x scale
    expect(viewport).toContain('width=device-width');
    expect(viewport).toContain('initial-scale=1');
  });

  it('shows the app title', () => {
    // GIVEN the page markup
    // WHEN reading title and heading
    // THEN both say RandomWalk
    expect(html).toContain('<title>RandomWalk</title>');
    expect(html).toContain('<h1>RandomWalk</h1>');
  });
});
