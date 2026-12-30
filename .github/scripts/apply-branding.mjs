#!/usr/bin/env node
// Keep XUWU's Post Office branding after upstream merges.
// Runs in the Upstream Sync workflow after git merge. Fails loudly if an
// expected file/field moved, so a sync never silently ships upstream defaults.
import fs from 'node:fs';
import path from 'node:path';

const BRAND = "XUWU's Post Office";
const root = process.cwd();
const errors = [];
const changed = [];

const abs = (p) => path.join(root, p);
const exists = (p) => fs.existsSync(abs(p));
const read = (p) => fs.readFileSync(abs(p), 'utf8');
const write = (p, s) => {
  fs.writeFileSync(abs(p), s, 'utf8');
  changed.push(p);
};

// 1. frontend store default copyright (store/index.ts or store/index.js)
const storeFile = ['frontend/src/store/index.ts', 'frontend/src/store/index.js'].find(exists);
if (!storeFile) {
  errors.push('store file not found (expected frontend/src/store/index.ts or .js)');
} else {
  const orig = read(storeFile);
  const re = /(copyright:\s*)(['"])(?:\\.|(?!\2)[^\n])*\2/;
  if (!re.test(orig)) {
    errors.push(`${storeFile}: copyright field not found`);
  } else {
    const next = orig.replace(re, `$1"${BRAND}"`);
    if (next !== orig) write(storeFile, next);
  }
}

// 2. frontend/index.html document title + meta description + iOS title
if (!exists('frontend/index.html')) {
  errors.push('frontend/index.html not found');
} else {
  const p = 'frontend/index.html';
  const orig = read(p);
  let s = orig;
  s = s.replace(/<title>[^<]*<\/title>/i, `<title>${BRAND}</title>`);
  s = s.replace(
    /<meta\s+name=["']description["']\s+content=["'][^"']*["'][^>]*>/i,
    `<meta name="description" content="${BRAND}">`,
  );
  s = s.replace(
    /<meta\s+name=["']apple-mobile-web-app-title["']\s+content=["'][^"']*["'][^>]*>/i,
    `<meta name="apple-mobile-web-app-title" content="${BRAND}">`,
  );
  if (
    !s.includes(`<title>${BRAND}</title>`)
    || !s.includes(`name="description" content="${BRAND}"`)
    || !s.includes(`name="apple-mobile-web-app-title" content="${BRAND}"`)
  ) {
    errors.push(`${p}: failed to set <title>/description/apple-mobile-web-app-title`);
  }
  if (s !== orig) write(p, s);
}

// 3. message-registry.ts: views.Header.title (en/zh defaults shown before settings load)
if (!exists('frontend/src/i18n/message-registry.ts')) {
  errors.push('frontend/src/i18n/message-registry.ts not found');
} else {
  const p = 'frontend/src/i18n/message-registry.ts';
  const orig = read(p);
  const blockRe = /("views\.Header"\s*:\s*\{[\s\S]*?"title"\s*:\s*\{)([\s\S]*?)(\})/;
  if (!blockRe.test(orig)) {
    errors.push(`${p}: views.Header.title block not found`);
  } else {
    const next = orig.replace(blockRe, (m, head, body, tail) => (
      head + body.replace(/("[^"]*"\s*:\s*)"[^"]*"/g, `$1"${BRAND}"`) + tail
    ));
    if (next !== orig) write(p, next);
  }
}

// 4. locale source files: views.Header.title for the other 10 languages
const localeDir = 'frontend/src/i18n/locales/source';
const localeFiles = [];
if (exists(localeDir)) {
  for (const f of fs.readdirSync(abs(localeDir)).filter((n) => n.endsWith('.ts')).sort()) {
    const p = path.join(localeDir, f);
    localeFiles.push(p);
    const orig = read(p);
    if (!/"views\.Header\.title"\s*:/.test(orig)) continue;
    const next = orig.replace(
      /("views\.Header\.title"\s*:\s*)"(?:[^"\\]|\\.)*"/,
      `$1"${BRAND}"`,
    );
    if (next !== orig) write(p, next);
  }
}

// 5. frontend/vite.config.ts: PWA manifest name / short_name / description
if (!exists('frontend/vite.config.ts')) {
  errors.push('frontend/vite.config.ts not found');
} else {
  const p = 'frontend/vite.config.ts';
  const orig = read(p);
  const manifestStart = orig.indexOf('manifest: {');
  if (manifestStart === -1) {
    errors.push(`${p}: manifest block not found`);
  } else {
    const head = orig.slice(0, manifestStart);
    let tail = orig.slice(manifestStart);
    tail = tail.replace(/^(\s*name:\s*)(['"])[^\n'"]*\2/m, `$1"${BRAND}"`);
    tail = tail.replace(/^(\s*short_name:\s*)(['"])[^\n'"]*\2/m, `$1"${BRAND}"`);
    tail = tail.replace(/^(\s*description:\s*)(['"])[^\n'"]*\2/m, `$1"${BRAND}"`);
    if (
      !tail.includes(`name: "${BRAND}"`)
      || !tail.includes(`short_name: "${BRAND}"`)
    ) {
      errors.push(`${p}: failed to set PWA manifest name/short_name`);
    }
    const next = head + tail;
    if (next !== orig) write(p, next);
  }
}

// Verification: targeted files must contain the brand and none of the known old defaults.
const forbidden = [
  'Dream Hunter',
  'Cloudflare Temp Email',
  'Cloudflare \u4e34\u65f6\u90ae\u4ef6', // zh
  'Cloudflare \u81e8\u6642\u90f5\u4ef6', // zh-Hant
  'Cloudflare Tempor\u00e4re E-Mail', // de
  'Cloudflare E-mail Tempor\u00e1rio', // pt-BR
  'Cloudflare Correo Temporal', // es
  'Cloudflare \u4e00\u6642\u30e1\u30fc\u30eb', // ja
];
const scanFiles = [
  storeFile,
  'frontend/index.html',
  'frontend/src/i18n/message-registry.ts',
  'frontend/vite.config.ts',
  ...localeFiles,
].filter(Boolean);

for (const f of [...new Set(scanFiles)]) {
  if (!exists(f)) continue;
  const s = read(f);
  for (const bad of forbidden) {
    if (s.includes(bad)) errors.push(`${f}: still contains old brand text ${JSON.stringify(bad)}`);
  }
}
if (storeFile && exists(storeFile) && !read(storeFile).includes(BRAND)) {
  errors.push(`${storeFile}: brand not present`);
}
if (exists('frontend/src/i18n/message-registry.ts') && !read('frontend/src/i18n/message-registry.ts').includes(`"${BRAND}"`)) {
  errors.push('frontend/src/i18n/message-registry.ts: brand not present');
}
for (const p of localeFiles) {
  const s = read(p);
  if (s.includes('"views.Header.title"') && !s.includes(BRAND)) {
    errors.push(`${p}: brand not present in views.Header.title`);
  }
}

if (errors.length) {
  console.error('apply-branding: FAILED');
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}

console.log(changed.length
  ? `apply-branding: updated ${changed.length} file(s): ${changed.join(', ')}`
  : 'apply-branding: branding already in place.');
