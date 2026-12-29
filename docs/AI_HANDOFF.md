# AI Agent Handoff

_Last updated: 2026-12-29, after Stage 2 of issue #109_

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

**Stage 1 is approved, committed, and pushed.** Stage 2 (dashboard pilot layout)
is implemented. The owner asked to commit and push Stage 2.

Branch: `feat/issue-109-fluent-ui-pilot`

Pushed commits:

- `8bbc46ac` — Add Fluent appearance previews without changing the Classic default (#109).
- `740ef1b3` — Fix Fluent preview flash, storage access, and Stage 1 review findings (#109).

Working tree after Stage 2:

- New: `frontend/app/dashboard-pilot/page-header.tsx`,
  `frontend/app/dashboard-pilot/quick-facts-panel.tsx`,
  `frontend/app/dashboard-pilot/quick-facts.ts`,
  `frontend/app/dashboard-pilot/category-tag.tsx`,
  `frontend/tests/quick-facts.test.ts`
- Modified: `frontend/app/page.tsx`, `frontend/app/messages.ts`,
  `frontend/app/settings/page.tsx`, `frontend/tests/e2e/appearance.spec.ts`,
  `frontend/tests/e2e/support/dashboard.ts`, this file

## What Stage 2 did

Two small fixes requested with the Stage 2 go-ahead:

1. `frontend/tests/e2e/appearance.spec.ts` types `seen` as `string[]` and
   declares `window.__pstProviderBackgrounds`. No `any` or `ts-ignore`.
2. Settings appearance radios keep their current `aria-label`s. Each description
   has an id, and the matching radio uses `aria-describedby`.

Dashboard pilot, preview appearances only (`fluent-dark` and `fluent-light`):

- Classic still renders the original report header. It does not mount breadcrumb,
  title-row actions, Quick facts, or category tags.
- Preview uses `DashboardPilotHeader`: breadcrumb, title row with Add spending
  and Batch import, language and Display currency switches (accessible names
  unchanged), converted-totals note under the title row, then time-range pills.
- Preview uses `QuickFactsPanel` for net, spend/refunds, transactions, average,
  top category, last import, stored model total, statement count, and active
  filters. Loading and empty values use `—` or translated empty copy, never
  `NaN` or `undefined`.
- Recovery card `dashboard-initial-recovery` still appears while
  `dashboardView === null`.
- Nested preview grid is `minmax(0, 1fr) 300px` at ≥1280px, with Quick facts
  sticky on the right. Below 1280px Quick facts sits above the metric grid.
  `dashboard-shell` is unchanged (2 columns ≥960px, 1 column below).
- Preview charts stack in one column until 1600px so they are not crushed beside
  Quick facts. Classic keeps `primaryVisualsGrid`.
- Category legend and transaction Category cells use Fluent Tags in preview.

## Testing (real results, 2026-12-29)

From `frontend/`:

`npx tsc --noEmit`

```
tsc exit: 0
```

`npm run test:unit`

```
# tests 57
# pass 57
# fail 0
```

`npm run build`

```
✓ Compiled successfully
✓ Generating static pages (9/9)
```

`npm run test:e2e`

```
Running 56 tests using 5 workers
  56 passed (44.3s)
```

Classic pixel comparison of Stage 2 screenshots against Stage 1 `after-classic`
at 1440px and 390px: dashboard, data-entry, transactions, batch-review,
ai-insights, and sign-in had **0 changed pixels**. Settings still differs from
the original pre-pilot page because Stage 1 added the Appearance card; the
Stage 1 review also removed a duplicate Appearance eyebrow.

Screenshots are outside the repo in `/tmp/issue-109-screenshots/stage2d/`.

## Open items

- Not checked: DevTools rendered fonts on macOS/Windows.
- Not checked: axe or measured contrast ratios for body text.
- Not checked: dedicated 1024px and 768px screenshots. Placement at those widths
  is covered by e2e.
- Optional `@axe-core/playwright` was not added.
- `quickFactsDismissFilter` is translated but unused; Fluent Tag dismiss uses
  the default control.
- Do not open a PR, merge, or deploy unless asked.

## Next steps

1. Owner reviews Stage 2 on this branch.
2. Do not open a PR unless asked.
3. After the pilot: keep, adjust, or drop the preview layout.
