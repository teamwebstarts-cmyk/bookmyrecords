'use strict';

/**
 * Resolves site files for the verification suites.
 *
 * The repository keeps public markup in `pages/`, the home page at the root,
 * and everything else (assets, api, docs) at the root. Tests should ask this
 * module instead of hardcoding paths, so the layout can change in one place.
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const PAGES_DIR = path.join(ROOT_DIR, 'pages');

/** Absolute path to a page by file name, e.g. "about.html" or "index.html". */
function pagePath(fileName) {
  if (fileName === 'index.html') {
    return path.join(ROOT_DIR, 'index.html');
  }
  return path.join(PAGES_DIR, fileName);
}

/** Reads a page's HTML. Throws with a clear message when the page is missing. */
function readPage(fileName) {
  const target = pagePath(fileName);
  if (!fs.existsSync(target)) {
    throw new Error(`Page not found: ${fileName} (looked in ${path.dirname(target)})`);
  }
  return fs.readFileSync(target, 'utf8');
}

/** Every public page file name, home page first. */
function listPageFiles() {
  const pages = fs.existsSync(PAGES_DIR)
    ? fs
        .readdirSync(PAGES_DIR)
        .filter((name) => name.endsWith('.html'))
        .sort()
    : [];
  return ['index.html', ...pages];
}

/** Absolute path for a root-relative repo path such as "assets/js/main.js". */
function repoPath(relativePath) {
  return path.join(ROOT_DIR, relativePath.replace(/^\/+/, ''));
}

/**
 * Resolves a clean site URL ("/about", "/#top", "/assets/x.css") to the file
 * that serves it, or null when nothing matches.
 */
function resolveUrl(rawTarget) {
  const withoutSuffix = String(rawTarget).split('?')[0].split('#')[0];
  const relative = withoutSuffix.replace(/^\/+/, '');

  if (!relative) {
    return fs.existsSync(pagePath('index.html')) ? pagePath('index.html') : null;
  }

  // Assets and other root-relative files are served verbatim.
  const direct = repoPath(relative);
  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) {
    return direct;
  }

  // A page with an explicit .html suffix.
  if (relative.endsWith('.html')) {
    const explicit = pagePath(path.posix.basename(relative));
    return fs.existsSync(explicit) ? explicit : null;
  }

  // A clean page URL.
  const cleanPage = pagePath(`${path.posix.basename(relative)}.html`);
  if (fs.existsSync(cleanPage)) {
    return cleanPage;
  }

  // A directory index.
  const directoryIndex = path.join(direct, 'index.html');
  return fs.existsSync(directoryIndex) ? directoryIndex : null;
}

module.exports = {
  ROOT_DIR,
  PAGES_DIR,
  pagePath,
  readPage,
  listPageFiles,
  repoPath,
  resolveUrl,
};
