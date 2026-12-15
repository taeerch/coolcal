// Builds the bundled reference food file public/foods/tzameret.json (ADR 0005, NUT-8, DL-86) from the Israeli
// Ministry of Health national nutrition database on data.gov.il. Run by hand when a new edition is wanted:
//   node tools/build-foods.mjs
// The output is committed, so builds and CI never depend on the portal (DL-86). Licence: data.gov.il terms of
// use (commercial use and redistribution allowed; the source must be credited; no state endorsement implied).
// Only public data is fetched; nothing about the user is sent.
import { mkdirSync, writeFileSync } from 'node:fs';

const API = 'https://data.gov.il/api/3/action';
const DATASET = 'nutrition-database';
const FOODS = 'c3cb0630-0650-46c1-a068-82d575c094b2'; // foods and recipes, nutrients per 100 g
const UNITS = '98fb46fe-e8de-4067-94d2-b0a8ea4269da'; // household unit names
const WEIGHTS = '755d28c0-75f7-40e1-9c8c-ecdd106f9b2d'; // grams per household unit per food
const SKIP_UNITS = new Set(['700', '2000']); // grams and kilograms: not household units
const MAX_SERVINGS = 20; // the profile schema's limit

async function json(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'coolcal-build-foods' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const body = await res.json();
  if (!body.success) throw new Error(`API error for ${url}`);
  return body.result;
}

async function table(resource) {
  const rows = [];
  for (let offset = 0; ; offset += 5000) {
    const page = await json(`${API}/datastore_search?resource_id=${resource}&limit=5000&offset=${offset}`);
    rows.push(...page.records);
    if (page.records.length < 5000) return rows;
  }
}

const clean = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .trim();
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const round = (v) => (v === null ? null : Math.round(v * 100) / 100);

// What the name says about the state of the food (NUT-5, DL-87). Only clear words count; anything else is
// "as eaten". "Raw" vegetables ("חי") are eaten as they are, so they are not marked.
function stateOf(name) {
  const parts = name.split(',').map((p) => p.trim());
  const qualifiers = parts.slice(1);
  const cooked = /מבושל|צלוי|אפוי|מטוגן|מאודה|בגריל|מוקפץ|מוכן/;
  if (qualifiers.some((p) => /^לא (מבושל|אפוי)/.test(p))) return 'raw';
  if (qualifiers.some((p) => /^(יבש|יבשה|יבשים|יבשות)$/.test(p)) && !qualifiers.some((p) => cooked.test(p)))
    return 'dry';
  if (qualifiers.some((p) => cooked.test(p) && !/^לא /.test(p))) return 'cooked';
  return 'asSold';
}

const pkg = await json(`${API}/package_show?id=${DATASET}`);
const [foods, units, weights] = [await table(FOODS), await table(UNITS), await table(WEIGHTS)];

const unitNames = [];
const unitIndex = new Map();
for (const u of units) {
  const name = clean(u.shmmida);
  if (SKIP_UNITS.has(String(u.smlmida)) || !name) continue;
  unitIndex.set(String(u.smlmida), unitNames.length);
  unitNames.push(name);
}

const servingsByFood = new Map();
for (const w of weights) {
  const unit = unitIndex.get(String(w.mida));
  const grams = num(w.mishkal);
  if (unit === undefined || grams === null || grams <= 0 || grams > 5000) continue;
  const list = servingsByFood.get(String(w.mmitzrach)) ?? [];
  if (!list.some(([u]) => u === unit) && list.length < MAX_SERVINGS) list.push([unit, round(grams)]);
  servingsByFood.set(String(w.mmitzrach), list);
}

const STATES = ['asSold', 'raw', 'dry', 'cooked'];
const rows = [];
let skipped = 0;
for (const f of foods) {
  const he = clean(f.shmmitzrach);
  const kcal = num(f.food_energy);
  if (!he || kcal === null) {
    skipped++;
    continue;
  }
  rows.push([
    String(f.Code),
    he,
    clean(f.english_name),
    round(kcal),
    round(num(f.protein)),
    round(num(f.carbohydrates)),
    round(num(f.total_fat)),
    round(num(f.total_dietary_fiber)),
    STATES.indexOf(stateOf(he)),
    (servingsByFood.get(String(f.Code)) ?? []).flat(),
  ]);
}
rows.sort((a, b) => Number(a[0]) - Number(b[0]));

const header = {
  format: 1,
  source: 'tzameret',
  datasetVersion: pkg.metadata_modified.slice(0, 10),
  fetchedAt: new Date().toISOString().slice(0, 10),
  licence: 'data.gov.il terms of use (https://data.gov.il/terms-of-use)',
  attribution: {
    he: 'מקור: מאגר התזונה הלאומי, משרד הבריאות (data.gov.il)',
    en: 'Source: Israel Ministry of Health, National Nutrition Database (data.gov.il)',
  },
  columns: ['code', 'he', 'en', 'energyKcal', 'protein', 'carbohydrate', 'fat', 'fibre', 'state', 'servings'],
  states: STATES,
  units: unitNames,
};
// One food per line, so a new edition shows as a readable diff.
const lines = rows.map((r) => JSON.stringify(r));
const text = `{\n"header": ${JSON.stringify(header)},\n"foods": [\n${lines.join(',\n')}\n]\n}\n`;
mkdirSync('public/foods', { recursive: true });
writeFileSync('public/foods/tzameret.json', text);
const withServings = rows.filter((r) => r[9].length > 0).length;
console.log(
  `public/foods/tzameret.json: ${rows.length} foods (${skipped} skipped), ${withServings} with household units, ` +
    `${(text.length / 1024).toFixed(0)} KB, dataset ${header.datasetVersion}`,
);
