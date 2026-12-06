#!/usr/bin/env node
/**
 * Builds the Next.js portal (dashboard/) on hosts that run `server.js`.
 *
 * Render runs `npm install` and then `npm start`, so both the postinstall hook
 * and the build script call into here. Vercel never needs this build: the
 * dashboard folder is excluded by .vercelignore and /admin is rewritten to
 * Render instead. CI also skips it, because the offline test suite does not
 * exercise the portal.
 *
 * Set SKIP_DASHBOARD_BUILD=1 to bypass the build explicitly.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const DASHBOARD_DIR = path.join(ROOT_DIR, 'dashboard');
const DASHBOARD_BUILD_OUTPUT = path.join(DASHBOARD_DIR, '.next', 'BUILD_ID');

function isDashboardRequested() {
  if (process.env.SKIP_DASHBOARD_BUILD === '1') {
    console.log('[dashboard-build] Skipped: SKIP_DASHBOARD_BUILD=1');
    return false;
  }

  // Vercel cannot build the dashboard (it is excluded from the upload) and does
  // not run server.js, so there is nothing to do there.
  if (process.env.VERCEL === '1' || process.env.VERCEL === 'true') {
    console.log('[dashboard-build] Skipped: running on Vercel.');
    return false;
  }

  // The GitHub Actions workflow installs dependencies to run the offline test
  // suite only; building the portal there would add ~1 minute for no benefit.
  if (process.env.GITHUB_ACTIONS === 'true') {
    console.log('[dashboard-build] Skipped: running in GitHub Actions.');
    return false;
  }

  return true;
}

function runCommand(command, args, workingDirectory) {
  console.log(`[dashboard-build] ${command} ${args.join(' ')}  (cwd: ${workingDirectory})`);
  const result = spawnSync(command, args, {
    cwd: workingDirectory,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
  });

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} exited with code ${result.status}`);
  }
}

function main() {
  if (!isDashboardRequested()) {
    return;
  }

  if (!fs.existsSync(path.join(DASHBOARD_DIR, 'package.json'))) {
    console.log('[dashboard-build] Skipped: dashboard/package.json not found.');
    return;
  }

  if (fs.existsSync(DASHBOARD_BUILD_OUTPUT)) {
    console.log('[dashboard-build] Existing build found; nothing to do.');
    return;
  }

  try {
    // Install the dashboard's own dependencies (including the TypeScript and
    // Tailwind dev dependencies that `next build` needs).
    runCommand('npm', ['ci', '--include=dev', '--no-audit', '--no-fund'], DASHBOARD_DIR);
    runCommand('npm', ['run', 'build'], DASHBOARD_DIR);
    console.log('[dashboard-build] Dashboard build complete.');
  } catch (error) {
    // A failed dashboard build must not take the public marketing site and the
    // API down with it. server.js keeps serving the API plus the legacy admin
    // panel, and reports the dashboard as unavailable on /admin.
    console.error('[dashboard-build] FAILED:', error.message);
    console.error('[dashboard-build] Continuing without the portal build.');
    if (process.env.DASHBOARD_BUILD_STRICT === '1') {
      process.exit(1);
    }
  }
}

main();
