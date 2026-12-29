# AI Agent Handoff

_Last updated: 2026-12-29, after the second Stage 2 review fixes for issue #109_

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

**Stage 1 and Stage 2 are committed and pushed.** A second round of Stage 2
review fixes is implemented. The owner asked to commit and push those fixes.

Branch: `feat/issue-109-fluent-ui-pilot`

Pushed commits:

- `8bbc46ac` — Add Fluent appearance previews without changing the Classic default (#109).
- `740ef1b3` — Fix Fluent preview flash, storage access, and Stage 1 review findings (#109).
- `2e71cda9` — Add the Fluent dashboard pilot layout without changing Classic (#109).
- `349e87d4` — Fix Fluent dashboard overflow, links, and Quick facts review findings (#109).

Working tree after the second Stage 2 review fixes:

- Modified: `frontend/app/page.tsx`,
  `frontend/app/dashboard-pilot/page-header.tsx`,
  `frontend/app/dashboard-pilot/quick-facts-panel.tsx`,
  `frontend/app/dashboard-pilot/category-tag.tsx`,
  `frontend/tests/e2e/appearance.spec.ts`, this file

## What the second Stage 2 review fixes did

Preview appearances only. Classic dashboard screenshots at 1440px and 390px
still match the pre-fix Classic shots with **0 changed pixels**.

1. Dismissible Quick facts filter tags are in the Tab order again.
   `tabIndex={-1}` remains only on the non-dismissible range tag. A new e2e
   test applies Spend with Tab and Enter, then Tabs to the Spend tag and
   removes it with Enter. It uses no mouse and no `.focus()` call. Before the
   fix, Tab never reached the tag (`tabIndex` was `-1`).
2. Each dismissible tag's accessible name is exactly `Clear <name>`
   (`清除<name>` in zh-Hant). Before the fix it was `Spend Clear Spend`.
3. Preview metric amounts size to the card with
   `min(30px, calc(100cqi / 8.75))`. Measured `NT$16,054,332.80` sizes:
   1440px 24.3px, 1280px 18.2px, 1024px 22.2px, 768px 23.7px, 390px 30px.
   The amount stayed inside the card at every review width.
4. Preview category tags wrap on word boundaries only. At 390px the preview
   table is at least 560px wide so the Category column has room, the full
   name stays in `title`, and the tag does not overlap Amount.
5. Add spending, Batch import, and the breadcrumb use Next.js client
   navigation. Each remains one link with one Tab stop. The e2e test keeps a
   `window` marker across those navigations.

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
Running 61 tests using 5 workers
  61 passed (51.9s)
```

Before the keyboard fix, the new Tab/Enter test failed on the accessible name
(`Spend Clear Spend`) and Tab could not reach the Spend tag.

## Open items

- Not checked: DevTools rendered fonts on macOS/Windows.
- Not checked: axe or measured contrast ratios for body text.
- Do not open a PR, merge, or deploy unless asked.

## Next steps

1. Owner reviews the second Stage 2 review fixes on this branch.
2. Do not open a PR unless asked.
3. After the pilot: keep, adjust, or drop the preview layout.
