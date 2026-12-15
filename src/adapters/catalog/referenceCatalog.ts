/**
 * Loads the bundled reference foods from /foods/tzameret.json (tools/build-foods.mjs, ADR 0005). The file is
 * part of the offline install (service worker precache) but is read only on the first search; one load is
 * shared by every later search.
 */
import type { ReferenceCatalog } from '../../application/ports';
import { parseReferenceFile, type ReferenceSet } from '../../domain/food/reference';

export function fetchReferenceCatalog(url = '/foods/tzameret.json'): ReferenceCatalog {
  let loading: Promise<ReferenceSet> | undefined;
  return {
    load() {
      loading ??= (async () => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`reference foods: HTTP ${res.status}`);
        const parsed = parseReferenceFile(await res.json());
        if (!parsed.ok) throw new Error('reference foods: invalid file');
        return parsed.value;
      })().catch((e: unknown) => {
        loading = undefined; // let a later search try again (e.g. after coming back online)
        throw e;
      });
      return loading;
    },
  };
}
