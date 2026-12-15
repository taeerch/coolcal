// Copies the OCR engine and language models into public/ocr/ (git-ignored), so the app serves them itself:
// the CSP allows no third-party hosts (T10). They are loaded only when a PDF is imported (ADR 0004).
// The models are the ones measured in Phase 2 (tesseract.js-data 4.0.0_best_int; hashes checked below).
import { copyFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';

const out = 'public/ocr';
mkdirSync(`${out}/core`, { recursive: true });
mkdirSync(`${out}/lang`, { recursive: true });

copyFileSync('node_modules/tesseract.js/dist/worker.min.js', `${out}/worker.min.js`);
// Only the LSTM builds are used (OEM 1); the engine picks the variant the device supports.
for (const f of readdirSync('node_modules/tesseract.js-core')) {
  if (/lstm\.wasm\.js$/.test(f)) copyFileSync(`node_modules/tesseract.js-core/${f}`, `${out}/core/${f}`);
}

// SHA-256 of the unpacked models used in the Phase 2 accuracy test (docs/research/phase2-ocr.md).
const expected = {
  heb: 'a95d74d445e9bbb772a3572b4f01741309b3ab2c015773ef6fe7f25829c2dd0b',
  eng: '5dc5d8d640a212c9d6184921ba103b186f50e0fed9ee716c53e6b312b400d747',
};
for (const [lang, sha] of Object.entries(expected)) {
  const src = `node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`;
  const actual = createHash('sha256')
    .update(gunzipSync(readFileSync(src)))
    .digest('hex');
  if (actual !== sha) {
    console.error(`OCR model ${lang} differs from the tested one (${actual}). Refusing to build.`);
    process.exit(1);
  }
  copyFileSync(src, `${out}/lang/${lang}.traineddata.gz`);
}
console.log('OCR assets copied to public/ocr');
