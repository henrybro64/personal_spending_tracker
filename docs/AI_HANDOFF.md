# AI Agent Handoff

_Last updated: 2026-12-29, after the Quick facts filtered count and e2e mock cleanup for issue #109_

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

**Stage 1 and Stage 2 are committed and pushed.** PR #111 is open. The Quick
facts Transactions count now follows filters, and the e2e mocks were
deduplicated. The owner asked to commit and push those fixes.

Branch: `feat/issue-109-fluent-ui-pilot`

Pushed commits:

- `8bbc46ac` — Add Fluent appearance previews without changing the Classic default (#109).
- `740ef1b3` — Fix Fluent preview flash, storage access, and Stage 1 review findings (#109).
- `2e71cda9` — Add the Fluent dashboard pilot layout without changing Classic (#109).
- `349e87d4` — Fix Fluent dashboard overflow, links, and Quick facts review findings (#109).
- `07231661` — Fix Fluent preview keyboard tags, metric sizing, and client links (#109).
- `b00efb9a` — Replace deprecated preview action Links and stabilize the title-actions test (#109).

Working tree after this fix:

- Modified: `frontend/app/page.tsx`,
  `frontend/app/dashboard-pilot/quick-facts.ts`,
  `frontend/tests/quick-facts.test.ts`,
  `frontend/tests/e2e/appearance.spec.ts`,
  `frontend/tests/e2e/tablet-layout.spec.ts`,
  `frontend/tests/e2e/support/dashboard.ts`, this file

## What this fix did

Preview appearances only. Classic does not use the Quick facts panel.

1. Quick facts **Transactions** now uses
   `filteredTransactionCount(metrics.selection_coverage, summary.number_of_transactions)`,
   which is `Math.round(selection_coverage * number_of_transactions)`. Missing,
   NaN, or zero inputs return `0`, never `NaN`. It does not use
   `sortedTransactions.length`.
2. Unit tests cover 1649 total with 1, 7, 823 and 1649 matches, 0 matches, and
   an empty dashboard.
3. An e2e test changes the mock when the request has a search filter. Before
   the count fix, the search still showed `1,649` instead of `7`.
4. `tablet-layout.spec.ts` now imports `mockDashboardData` from
   `support/dashboard.ts`. `mockEmptyDashboardData` and `mockReviewDashboard`
   share `buildDashboardView`. The repeated client-navigation check in
   `appearance.spec.ts` is `expectClientNavigation`.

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
  63 passed (39.8s)
```

Before the count fix, the new search e2e failed with:

```
Expected: "7"
Received: "1,649"
```

## Open items

- Not checked: DevTools rendered fonts on macOS/Windows.
- Not checked: axe or measured contrast ratios for body text.
- Do not open a PR, merge, or deploy unless asked.

## Next steps

1. Owner reviews PR #111.
2. Keep #109 open until the pilot decision is made.
3. After the pilot: keep, adjust, or drop the preview layout.
