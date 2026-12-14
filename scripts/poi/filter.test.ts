import { describe, expect, it } from 'vitest';
import { PoiCategory } from '../../src/poi';
import { isAllowed } from './filter';
import { candidate } from './fixtures';

describe('isAllowed', () => {
  it('keeps a named public place', () => {
    expect(isAllowed(candidate())).toBe(true);
  });

  it.each(['private', 'no'])('excludes access=%s', (access) => {
    expect(isAllowed(candidate({ tags: { access } }))).toBe(false);
  });

  it('keeps access=yes', () => {
    expect(isAllowed(candidate({ tags: { access: 'yes' } }))).toBe(true);
  });

  it('excludes memorial plaques', () => {
    expect(isAllowed(candidate({ tags: { historic: 'memorial', memorial: 'plaque' } }))).toBe(
      false,
    );
  });

  it('keeps other memorials', () => {
    expect(isAllowed(candidate({ tags: { historic: 'memorial', memorial: 'bust' } }))).toBe(true);
  });

  it('keeps branded places', () => {
    expect(isAllowed(candidate({ tags: { brand: 'X' } }))).toBe(true);
  });

  it('excludes unnamed places', () => {
    expect(isAllowed(candidate({ nameLocal: null, category: PoiCategory.Park }))).toBe(false);
  });

  it.each([
    ['nameRu', { nameRu: 'Музей' }],
    ['nameEn', { nameEn: 'Museum' }],
  ])('accepts a place named only by %s', (_field, names) => {
    expect(isAllowed(candidate({ nameLocal: null, ...names }))).toBe(true);
  });

  it('keeps unnamed murals', () => {
    expect(
      isAllowed(
        candidate({
          nameLocal: null,
          category: PoiCategory.Art,
          tags: { tourism: 'artwork', artwork_type: 'mural' },
        }),
      ),
    ).toBe(true);
  });
});
