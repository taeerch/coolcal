// NFR-16: initial JS (the entry chunk and its static imports) ≤ 500 KB gzipped.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 500;
const manifest = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'));
const seen = new Set();
function walk(key) {
  if (seen.has(key)) return;
  seen.add(key);
  for (const dep of manifest[key].imports ?? []) walk(dep);
}
for (const [key, chunk] of Object.entries(manifest)) if (chunk.isEntry) walk(key);
let total = 0;
for (const key of seen) total += gzipSync(readFileSync(`dist/${manifest[key].file}`)).length;
const kb = total / 1024;
console.log(`Initial JS: ${kb.toFixed(1)} KB gzipped (limit ${LIMIT_KB} KB)`);
if (kb > LIMIT_KB) process.exit(1);
