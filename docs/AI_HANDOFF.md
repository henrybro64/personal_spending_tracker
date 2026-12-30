# AI Agent Handoff

_Last updated: 2026-12-29, after the SonarQube duplication fix for PR #111_

## Task objective

Implement GitHub issue **#109**: UI pilot for a Fluent 2 dark theme and a
Foundry-style dashboard layout, behind an Appearance setting. Classic stays the
default and must look as it does today.

Owner constraints:

- Work on `feat/issue-109-fluent-ui-pilot`, never on `main`.
- Do not commit, push, merge, or deploy without the owner's explicit go-ahead.
- Change only `frontend/` and this file.
- No new runtime dependencies, API calls, or font files.
- Every new string in both `en` and `zh-Hant`.

Issue #100 (Entra sign-in) is merged. The previous version of this file still
described that work as uncommitted.

## Current status

**Stage 1 and Stage 2 are committed and pushed.** PR #111 is open. The owner
asked to commit and push the SonarQube duplication fix.

Branch: `feat/issue-109-fluent-ui-pilot`

Pushed commits:

- `8bbc46ac` — Add Fluent appearance previews without changing the Classic default (#109).
- `740ef1b3` — Fix Fluent preview flash, storage access, and Stage 1 review findings (#109).
- `2e71cda9` — Add the Fluent dashboard pilot layout without changing Classic (#109).
- `349e87d4` — Fix Fluent dashboard overflow, links, and Quick facts review findings (#109).
- `07231661` — Fix Fluent preview keyboard tags, metric sizing, and client links (#109).
- `b00efb9a` — Replace deprecated preview action Links and stabilize the title-actions test (#109).
- `2f83984b` — Show the filtered Quick facts transaction count and dedupe e2e mocks (#109).

Working tree after this commit: clean.

## What SonarQube reported

The Sonar window is still showing the last successful analysis, commit
`b00efb9a`. Quality gate failed on **3.4% duplicated lines on new code**
(required ≤ 3.0%): 82 duplicated lines, 16 blocks, about 2.4k new lines.

Largest new-code clones:

- `frontend/tests/e2e/appearance.spec.ts`: 54 lines. The Fluent dark and
  Fluent light reload tests were copies of each other.
- `frontend/app/page.tsx`: 22 lines. Preview and Classic metric cards were
  copies of each other.

The later analysis of `2f83984b` did not finish. SonarCloud failed it because
the organization is on the free 50,000-line plan:

```
Current LOC usage is: 39896. LOC count in this analysis: 10126.
```

`39896` is the Stock Ticker project. `39896 + 10126 = 50022`, 22 lines over
the cap. A later push can fail the same way even if duplication is under 3%.

## What this fix did

1. `appearance.spec.ts` now shares `expectPreviewAppearanceSurvivesReload`
   between the Fluent dark and Fluent light reload tests. The test names and
   assertions are unchanged.
2. `page.tsx` now renders both Classic and preview metric cards through
   `DashboardMetricCards`. Classic still uses `metricCard` / `metricValue`.
   Preview still adds `previewMetricCard` / `previewMetricValue`.

The 12 new Sonar issues do not fail the quality gate.

## Testing (real results, 2026-12-29)

From `frontend/`:

`npx tsc --noEmit`

```
tsc exit: 0
```

`npm run test:unit`

```
# tests 58
# pass 58
# fail 0
```

`npm run build`

```
✓ Compiled successfully
✓ Generating static pages (9/9)
```

`npm run test:e2e`

```
Running 63 tests using 5 workers
  63 passed (43.6s)
```

Local `python3.12 -m pytest -q` failed 7 backup/restore script tests with
`gzip: ... uploads.tar.gz: trailing garbage ignored`. Those files were not
changed. GitHub Actions backend for `2f83984b` passed.

Browser check: `http://localhost:3000/` showed the sign-in card. The backend
was not running, so the dashboard metric cards were not opened in the
interactive browser. Playwright covered Classic layout, Fluent preview
metrics, and both appearance reload tests.

## Follow-up after PR #111: preview contrast and dropdown font

Branch `fix/issue-109-preview-contrast`. Previews only; Classic is unchanged.

- Merchant bars: `--pst-bar` and `--pst-bar-selected` in `providers.tsx`. Before,
  Fluent dark bars were 2.8:1 on their track and a selected bar in Fluent light
  was 1.2:1.
- Fluent light category palette: darker blue and tan, so dots reach 3:1 on
  `#fafafa`.
- `<select>` now uses the page font in the previews. It was Arial.
- Two e2e tests cover all of this and fail without the fixes.

An axe run (not added to the repo) over all pages, including error, table and AI
result states, found no text contrast failures in either preview.

## Open items

- Existing, also in Classic: several `<select>` elements have no accessible name.
- Existing, also in Classic: in Batch Review at 1440px, the merchant field
  overlaps the Bank column.
- Rendered fonts on Windows were not checked in DevTools.

## Next steps

1. Owner decides: keep, adjust, or drop the preview layout. Then close #109.
