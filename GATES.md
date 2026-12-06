# GATES — Project restructure

Acceptance ledger for the cleanup that moved loose root HTML into a structured
site. Run every command from the repository root.

## G1 — Garbage and dead files are gone

- [x] G1.1 The four saved nginx 404 pages posing as slick fonts are deleted.

```
CHECK: node scripts/verify-structure.js --garbage
EXPECT: 1/1 checks passed
```

- [x] G1.2 No asset on disk is unreferenced.

```
CHECK: node scripts/verify-structure.js --assets
EXPECT: 1/1 checks passed
```

- [x] G1.3 The unused Drizzle/Postgres layer is deleted and the build artifact is ignored.

```
CHECK: node scripts/verify-structure.js --dead-code
EXPECT: 2/2 checks passed
```

## G2 — Public pages live in `pages/`

- [x] G2.1 The root holds only `index.html`; `pages/` holds the remaining 17.

```
CHECK: node scripts/verify-structure.js --layout
EXPECT: 2/2 checks passed
```

- [x] G2.2 Every page href and asset path resolves on disk.

```
CHECK: node scripts/verify-structure.js --links
EXPECT: 1/1 checks passed
```

- [x] G2.3 The asset audit reports zero missing files.

```
CHECK: npm run audit
EXPECT: 0 missing
```

## G3 — Consumers follow the move

- [x] G3.1 The full regression suite passes at the new paths.

```
CHECK: npm test
EXPECT: FAILED:       0
```

- [x] G3.2 The HTTP smoke flow still works end to end.

```
CHECK: npm run smoke
EXPECT: SMOKE TEST PASSED
```

- [x] G3.3 The chatbot indexes the pages from their new location.

```
CHECK: npm run index:chatbot
EXPECT: PASS How can I get GST return filing help?
```

## G4 — The portal still builds

- [x] G4.1 `dashboard/` builds after the dead-code removal.

```
CHECK: npm run build:dashboard
EXPECT: Compiled successfully
```

## G5 — Documentation matches reality

- [x] G5.1 README and the ledger describe the tree that actually exists.

```
CHECK: node scripts/verify-structure.js --docs
EXPECT: 3/3 checks passed
```

## Evidence

Final run on Windows, Node 25.2.0, from the repository root:

| Gate | Command | Result |
|---|---|---|
| G1.1 | `node scripts/verify-structure.js --garbage` | 1/1 passed |
| G1.2 | `node scripts/verify-structure.js --assets` | 1/1 passed |
| G1.3 | `node scripts/verify-structure.js --dead-code` | 2/2 passed |
| G2.1 | `node scripts/verify-structure.js --layout` | 2/2 passed |
| G2.2 | `node scripts/verify-structure.js --links` | 1/1 passed |
| G2.3 | `npm run audit` | 18 pages, 0 missing |
| G3.1 | `npm test` | 139/139 tests passed |
| G3.2 | `npm run smoke` | 6/6 steps passed |
| G3.3 | `npm run index:chatbot` | 6/6 queries passed, 176 chunks |
| G4.1 | `npm run build:dashboard` | 33 routes, exit 0 |
| G5.1 | `node scripts/verify-structure.js --docs` | 3/3 passed |
