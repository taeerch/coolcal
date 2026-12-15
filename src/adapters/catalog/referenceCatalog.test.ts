// The bundled file itself (public/foods/tzameret.json, built by tools/build-foods.mjs) and its loader (DL-86).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseReferenceFile, buildIndex, referencePenalty, search } from '../../domain/food/reference';
import { fetchReferenceCatalog } from './referenceCatalog';
import bundled from '../../../public/foods/tzameret.json?raw';

const file = JSON.parse(bundled) as unknown;

describe('the bundled reference file', () => {
  const parsed = parseReferenceFile(file);

  it('is valid, complete and credits its source', () => {
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.foods.length).toBeGreaterThan(4000);
    expect(parsed.value.attribution.he).toContain('משרד הבריאות');
    expect(new Set(parsed.value.foods.map((f) => f.code)).size).toBe(parsed.value.foods.length);
  });

  it('finds a cooked food before its weight before cooking (DL-87)', () => {
    if (!parsed.ok) return;
    const index = buildIndex(parsed.value.foods, (f) => ({ name: f.he, other: f.en, penalty: referencePenalty(f) }));
    const found = search(index, 'אורז מבושל', 5);
    expect(found.length).toBeGreaterThan(0);
    expect(found[0]?.state).toBe('cooked');
  });
});

describe('fetchReferenceCatalog', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('loads the file once for every search', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(file)));
    vi.stubGlobal('fetch', fetch);
    const catalog = fetchReferenceCatalog();
    const [a, b] = await Promise.all([catalog.load(), catalog.load()]);
    expect(a).toBe(b);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/foods/tzameret.json');
  });

  it('fails on a missing or invalid file, and tries again on the next search', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ header: {}, foods: [] })))
      .mockResolvedValueOnce(new Response(JSON.stringify(file)));
    vi.stubGlobal('fetch', fetch);
    const catalog = fetchReferenceCatalog();
    await expect(catalog.load()).rejects.toThrow('HTTP 404');
    await expect(catalog.load()).rejects.toThrow('invalid file');
    await expect(catalog.load()).resolves.toMatchObject({ source: 'tzameret' });
  });
});
