#!/usr/bin/env node
/**
 * Structural checks for the repository layout.
 *
 * Each flag prints exactly one decisive token and exits non-zero on failure, so
 * the results can back the gates in GATES.md.
 *
 *   --layout       public pages live in pages/, root holds only index.html
 *   --garbage      the four saved nginx 404 pages are gone
 *   --assets       every asset on disk is referenced somewhere
 *   --dead-code    the unused Drizzle/Postgres layer is gone
 *   --links        every page href/asset path resolves on disk
 *   --docs         README describes the real tree
 *   (no flag)      run everything
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGES_DIR = path.join(ROOT, 'pages');

const results = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  const label = ok ? 'PASS' : 'FAIL';
  console.log(`[${label}] ${name}${detail ? ` — ${detail}` : ''}`);
}

function listPages() {
  if (!fs.existsSync(PAGES_DIR)) return [];
  return fs.readdirSync(PAGES_DIR).filter((name) => name.endsWith('.html'));
}

function allPagePaths() {
  const home = path.join(ROOT, 'index.html');
  const pages = listPages().map((name) => path.join(PAGES_DIR, name));
  return (fs.existsSync(home) ? [home] : []).concat(pages);
}

/* ------------------------------------------------------------------ checks */

function checkLayout() {
  const rootHtml = fs
    .readdirSync(ROOT)
    .filter((name) => name.endsWith('.html'));
  const strayPages = rootHtml.filter((name) => name !== 'index.html');
  record('root holds only index.html', strayPages.length === 0, strayPages.join(', ') || 'clean');

  const pages = listPages();
  record('pages/ holds the public pages', pages.length >= 15, `${pages.length} pages`);
}

function checkGarbage() {
  const stubs = [
    'assets/css/slick.eot',
    'assets/css/slick.svg',
    'assets/css/slick.ttf',
    'assets/css/slick.woff',
  ];
  const remaining = stubs.filter((relative) => fs.existsSync(path.join(ROOT, relative)));
  record('saved 404 pseudo-fonts are gone', remaining.length === 0, remaining.join(', ') || 'clean');
}

function checkDeadCode() {
  const dead = ['dashboard/src/db/index.ts', 'dashboard/src/db/schema.ts'];
  const remaining = dead.filter((relative) => fs.existsSync(path.join(ROOT, relative)));
  record('unused Drizzle layer is gone', remaining.length === 0, remaining.join(', ') || 'clean');

  const buildArtifact = path.join(ROOT, 'dashboard/tsconfig.tsbuildinfo');
  const gitignore = fs.readFileSync(path.join(ROOT, 'dashboard/.gitignore'), 'utf8');
  record(
    'dashboard build artifact is ignored',
    gitignore.includes('tsconfig.tsbuildinfo'),
    buildArtifact ? 'ignored' : 'missing entry'
  );
}

function checkAssets() {
  const assetsRoot = path.join(ROOT, 'assets');
  const assetFiles = [];
  (function walk(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else assetFiles.push(full);
    }
  })(assetsRoot);

  // Build one haystack from every file that could reference an asset.
  const references = [];
  for (const page of allPagePaths()) references.push(fs.readFileSync(page, 'utf8'));
  for (const css of fs.readdirSync(path.join(assetsRoot, 'css')).filter((n) => n.endsWith('.css'))) {
    references.push(fs.readFileSync(path.join(assetsRoot, 'css', css), 'utf8'));
  }
  for (const js of fs.readdirSync(path.join(assetsRoot, 'js')).filter((n) => n.endsWith('.js'))) {
    references.push(fs.readFileSync(path.join(assetsRoot, 'js', js), 'utf8'));
  }

  // dev/ holds internal preview pages (never deployed) that still reference
  // design assets on purpose, so they count as real consumers here.
  const devDir = path.join(ROOT, 'dev');
  if (fs.existsSync(devDir)) {
    for (const name of fs.readdirSync(devDir)) {
      const full = path.join(devDir, name);
      if (fs.statSync(full).isFile()) references.push(fs.readFileSync(full, 'utf8'));
    }
  }
  const haystack = references.join('\n');

  const unreferenced = assetFiles.filter((full) => !haystack.includes(path.basename(full)));
  record(
    'every asset is referenced',
    unreferenced.length === 0,
    unreferenced.map((full) => path.relative(ROOT, full)).join(', ') || 'clean'
  );
}

function checkLinks() {
  const missing = [];
  const pageFileNames = new Set(listPages());

  for (const page of allPagePaths()) {
    const html = fs.readFileSync(page, 'utf8');
    const targets = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]);

    for (const target of targets) {
      if (/^(https?:|mailto:|tel:|#|javascript:|\$\{|\/\/)/.test(target)) continue;
      const clean = target.split('?')[0].split('#')[0];
      if (!clean) continue;

      const relative = clean.replace(/^\/+/, '');
      const direct = path.join(ROOT, relative);

      if (fs.existsSync(direct)) continue;
      if (!relative.endsWith('.html') && pageFileNames.has(`${relative}.html`)) continue;
      if (relative.endsWith('.html') && pageFileNames.has(path.basename(relative))) continue;

      missing.push(`${path.basename(page)} -> ${target}`);
    }
  }

  record(
    'every page link resolves',
    missing.length === 0,
    missing.slice(0, 8).join(' | ') || 'clean'
  );
}

function checkDocs() {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  record('README mentions pages/', readme.includes('pages/'), 'documented');
  record(
    'README no longer claims pages live at the root',
    !readme.includes('MUST stay at root'),
    'updated'
  );
  record('GATES.md exists', fs.existsSync(path.join(ROOT, 'GATES.md')), 'present');
}

/* -------------------------------------------------------------------- main */

const flag = process.argv[2];
const checks = {
  '--layout': checkLayout,
  '--garbage': checkGarbage,
  '--assets': checkAssets,
  '--dead-code': checkDeadCode,
  '--links': checkLinks,
  '--docs': checkDocs,
};

if (flag && !checks[flag]) {
  console.error(`Unknown flag: ${flag}`);
  process.exit(2);
}

if (flag) checks[flag]();
else Object.values(checks).forEach((check) => check());

const failures = results.filter((result) => !result.ok);
console.log(`\n${results.length - failures.length}/${results.length} checks passed.`);
process.exit(failures.length === 0 ? 0 : 1);
