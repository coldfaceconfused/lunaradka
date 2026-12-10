// ════════════════════════════════════════════════════════════
// Luna Radka — automatyczne sprawdzenie strony (CI)
//
// Uruchamiane przez GitHub Actions przy każdym PR i pushu do main
// (.github/workflows/sprawdz-strone.yml). Lokalnie:
//
//   node .github/scripts/sprawdz-strone.mjs
//
// Sprawdza:
//   1. składnię plików js/*.js,
//   2. listę prac w js/prace.js (pola, powtórzone id i tytuły),
//   3. obrazy prac: czy istnieją (z wielkością liter, jak na serwerze),
//      czy nie są za duże i czy nie zostały pliki bez pracy,
//   4. lokalne linki i obrazy w plikach HTML i CSS.
// Kończy się błędem (kod 1), jeśli coś jest nie tak.
// ════════════════════════════════════════════════════════════
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, basename, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const IN_CI = !!process.env.GITHUB_ACTIONS;

// limity rozmiaru obrazów (obecnie największe: ok. 830 KB i 150 KB)
const MAX_PRACA_KB = 1200;
const MAX_MINIATURA_KB = 250;

const POLA = {
  id: 'string', tytul: 'string', rok: 'string', technika: 'string', wymiary: 'string',
  opis: 'string', plik: 'string', miniatura: 'string',
  niedostepna: 'boolean', linki: 'boolean', aliasy: 'object',
};
const WYMAGANE = ['id', 'tytul', 'rok', 'technika', 'wymiary', 'opis'];

let errors = 0, warnings = 0;
function blad(file, msg) {
  errors++;
  console.log(IN_CI ? `::error file=${file}::${msg}` : `  ✗ ${file}: ${msg}`);
}
function ostrzezenie(file, msg) {
  warnings++;
  console.log(IN_CI ? `::warning file=${file}::${msg}` : `  ! ${file}: ${msg}`);
}
function sekcja(name) { console.log(`\n▸ ${name}`); }

// pliki w katalogu z dokładną wielkością liter (macOS jej nie rozróżnia, serwer tak)
const listy = {};
function istnieje(relPath) {
  const dir = dirname(relPath), name = basename(relPath);
  if (!listy[dir]) {
    try { listy[dir] = new Set(readdirSync(join(ROOT, dir))); } catch { listy[dir] = new Set(); }
  }
  return listy[dir].has(name);
}
const ukryty = (f) => f.startsWith('.');

// ── 1. Składnia JS ──────────────────────────────────────────
sekcja('Składnia JavaScript');
for (const f of readdirSync(join(ROOT, 'js')).filter((f) => f.endsWith('.js'))) {
  try {
    execFileSync(process.execPath, ['--check', join(ROOT, 'js', f)], { stdio: 'pipe' });
    console.log(`  ✓ js/${f}`);
  } catch (e) {
    blad(`js/${f}`, 'błąd składni: ' + String(e.stderr).split(ROOT + '/').join('').split('\n').filter(Boolean).slice(0, 4).join(' | '));
  }
}

// ── 2. Lista prac ───────────────────────────────────────────
sekcja('Lista prac (js/prace.js)');
const PRACE = 'js/prace.js';
const sandbox = { window: {} };
let works = [];
try {
  vm.runInNewContext(readFileSync(join(ROOT, PRACE), 'utf8'), sandbox, { filename: PRACE });
  works = sandbox.window.LR_PRACE;
  if (!Array.isArray(works) || !works.length) { blad(PRACE, 'brak listy window.LR_PRACE'); works = []; }
} catch (e) {
  blad(PRACE, 'nie da się wczytać pliku: ' + e.message);
}

const ids = new Map(), tytuly = new Map();
const norm = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
works.forEach((w, i) => {
  const kto = `praca nr ${i + 1} („${w && w.tytul || w && w.id || '?'}”)`;
  if (!w || typeof w !== 'object') { blad(PRACE, `${kto}: to nie jest obiekt`); return; }
  for (const k of Object.keys(w)) {
    if (!(k in POLA)) blad(PRACE, `${kto}: nieznane pole „${k}” (literówka?)`);
    else if (typeof w[k] !== POLA[k]) blad(PRACE, `${kto}: pole „${k}” ma zły typ`);
  }
  for (const k of WYMAGANE) if (!(k in w)) blad(PRACE, `${kto}: brak pola „${k}”`);
  for (const k of ['id', 'tytul', 'technika', 'wymiary']) {
    if (typeof w[k] === 'string' && !w[k].trim()) blad(PRACE, `${kto}: puste pole „${k}”`);
  }
  if (typeof w.id === 'string') {
    if (!/^[a-z0-9-]+$/.test(w.id)) blad(PRACE, `${kto}: id „${w.id}” może zawierać tylko małe litery bez polskich znaków, cyfry i „-”`);
    if (ids.has(w.id)) blad(PRACE, `${kto}: id „${w.id}” powtarza się (jest już w pracy nr ${ids.get(w.id) + 1})`);
    ids.set(w.id, i);
  }
  if (w.aliasy !== undefined && (!Array.isArray(w.aliasy) || w.aliasy.some((a) => typeof a !== 'string'))) {
    blad(PRACE, `${kto}: „aliasy” musi być listą tekstów, np. ["Inny tytuł"]`);
  }
  // ten sam tytuł może mieć kilka prac, ale link w opisie
  // („Tytuł” w cudzysłowie) prowadzi wtedy tylko do jednej z nich
  for (const t of [w.tytul].concat(Array.isArray(w.aliasy) ? w.aliasy : [])) {
    if (typeof t !== 'string') continue;
    const n = norm(t);
    if (tytuly.has(n) && tytuly.get(n) !== w.id) ostrzezenie(PRACE, `„${t}” to tytuł lub alias dwóch prac (${tytuly.get(n)}, ${w.id}) — link w opisie prowadzi tylko do jednej z nich`);
    else tytuly.set(n, w.id);
  }
});
if (works.length) console.log(`  ${works.length} prac`);

// ── 3. Obrazy prac ──────────────────────────────────────────
sekcja('Obrazy prac (art/prace, art/min)');
const uzyte = new Set();
function sprawdzObraz(w, pole, domyslny, maxKB) {
  const path = w[pole] || domyslny;
  uzyte.add(path);
  if (!istnieje(path)) { blad(PRACE, `„${w.tytul}”: brak pliku ${path}`); return; }
  const kb = statSync(join(ROOT, path)).size / 1024;
  if (kb > maxKB) blad(path, `plik ma ${Math.round(kb)} KB, a limit to ${maxKB} KB — zmniejsz go przed dodaniem`);
}
for (const w of works) {
  if (!w || typeof w.id !== 'string') continue;
  sprawdzObraz(w, 'plik', `art/prace/${w.id}.jpg`, MAX_PRACA_KB);
  sprawdzObraz(w, 'miniatura', `art/min/${w.id}.jpg`, MAX_MINIATURA_KB);
}
for (const dir of ['art/prace', 'art/min']) {
  for (const f of readdirSync(join(ROOT, dir))) {
    if (!ukryty(f) && !uzyte.has(`${dir}/${f}`)) blad(`${dir}/${f}`, 'plik nie należy do żadnej pracy w js/prace.js (usuń go albo dopisz pracę)');
  }
}
console.log(`  sprawdzono ${uzyte.size} plików`);

// ── 4. Lokalne linki w HTML i CSS ───────────────────────────
sekcja('Linki i obrazy w HTML i CSS');
const zewnetrzny = (u) => /^(https?:|mailto:|tel:|data:|#|\/\/)/i.test(u);
function sprawdzOdnosniki(file, urls) {
  let n = 0;
  for (let u of urls) {
    if (!u || zewnetrzny(u)) continue;
    u = decodeURI(u.split(/[?#]/)[0]);
    const path = relative(ROOT, join(ROOT, dirname(file), u));
    n++;
    if (!istnieje(path)) blad(file, `odnośnik do nieistniejącego pliku: ${u}`);
  }
  return n;
}
const strony = readdirSync(ROOT).filter((f) => f.endsWith('.html'));
for (const f of strony) {
  const html = readFileSync(join(ROOT, f), 'utf8');
  const urls = [...html.matchAll(/\s(?:href|src)\s*=\s*"([^"]*)"/g)].map((m) => m[1]);
  const n = sprawdzOdnosniki(f, urls);
  console.log(`  ${f}: ${n} lokalnych odnośników`);
}
for (const f of readdirSync(join(ROOT, 'css')).filter((f) => f.endsWith('.css'))) {
  const css = readFileSync(join(ROOT, 'css', f), 'utf8');
  const urls = [...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1]);
  sprawdzOdnosniki(`css/${f}`, urls);
}
if (!existsSync(join(ROOT, 'index.html'))) blad('index.html', 'brak strony głównej');

// ── Wynik ───────────────────────────────────────────────────
if (warnings) console.log(`\n! Ostrzeżenia (nie blokują): ${warnings}`);
console.log(errors ? `✗ Znaleziono problemów: ${errors}` : '✓ Wszystko w porządku');
process.exit(errors ? 1 : 0);
