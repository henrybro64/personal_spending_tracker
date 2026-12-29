# AI Agent Handoff

_Last updated: 2026-12-29, after Stage 2 review fixes for issue #109_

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

**Stage 1 and Stage 2 are committed and pushed.** Stage 2 review fixes are
implemented. The owner asked to commit and push those fixes.

Branch: `feat/issue-109-fluent-ui-pilot`

Pushed commits:

- `8bbc46ac` — Add Fluent appearance previews without changing the Classic default (#109).
- `740ef1b3` — Fix Fluent preview flash, storage access, and Stage 1 review findings (#109).
- `2e71cda9` — Add the Fluent dashboard pilot layout without changing Classic (#109).

Working tree after the Stage 2 review fixes:

- Modified: `frontend/app/page.tsx`, `frontend/app/messages.ts`,
  `frontend/app/dashboard-pilot/page-header.tsx`,
  `frontend/app/dashboard-pilot/quick-facts-panel.tsx`,
  `frontend/app/dashboard-pilot/category-tag.tsx`,
  `frontend/tests/e2e/appearance.spec.ts`, this file

## What the Stage 2 review fixes did

Preview appearances only. Classic dashboard screenshots at 1440px and 390px
still match the Stage 2 Classic shots with **0 changed pixels**.

1. Preview metric values scale with `clamp(15px, 1.35vw, 28px)` and stay on one
   line, so `US$501,697.90` and `NT$16,054,332.80` fit inside their cards at
   1440, 1280, 1024, 768 and 390px. The metric grid still keeps at least 2
   columns at 1024–1366px.
2. Preview category tags wrap, keep the full name in `title`, and stay clear of
   the Amount column, including `Shopping / Online Retail` and
   `Bank Fees / Interest`.
3. **Add spending** and **Batch import** are Fluent buttons rendered as links
   (`as="a"`), one Tab stop each.
4. The breadcrumb first item is a real link to `/`. Both items are plain
   breadcrumb text with no button box.
5. Filter dismiss controls use `quickFactsDismissFilter`. After dismiss, focus
   moves to the next remaining tag.
6. Quick facts now explain that the stored model total ignores search, merchant
   and amount filters but follows the date range, and that the statement count
   is all time. Both strings exist in `en` and `zh-Hant`.
7. Category tags have extra space between the color dot and the left border.

New e2e tests cover findings 1, 2, 3 and 5. Before the metric and category
fixes, those two tests failed on overflow (`scrollWidth > clientWidth`) and tag
overlap (`821.125 > 791.5`).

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
Running 60 tests using 5 workers
  60 passed (44.8s)
```

## Open items

- Not checked: DevTools rendered fonts on macOS/Windows.
- Not checked: axe or measured contrast ratios for body text.
- Do not open a PR, merge, or deploy unless asked.

## Next steps

1. Owner reviews the Stage 2 review fixes on this branch.
2. Do not open a PR unless asked.
3. After the pilot: keep, adjust, or drop the preview layout.
