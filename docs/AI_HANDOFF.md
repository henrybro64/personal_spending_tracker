# AI Agent Handoff

_Last updated: 2026-12-29, after removing deprecated Next.js Link legacyBehavior for issue #109_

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

**Stage 1 and Stage 2 are committed and pushed.** The preview title actions now
use plain Next.js Links. The owner asked to commit and push those fixes.

Branch: `feat/issue-109-fluent-ui-pilot`

Pushed commits:

- `8bbc46ac` — Add Fluent appearance previews without changing the Classic default (#109).
- `740ef1b3` — Fix Fluent preview flash, storage access, and Stage 1 review findings (#109).
- `2e71cda9` — Add the Fluent dashboard pilot layout without changing Classic (#109).
- `349e87d4` — Fix Fluent dashboard overflow, links, and Quick facts review findings (#109).
- `07231661` — Fix Fluent preview keyboard tags, metric sizing, and client links (#109).

Working tree after the Link `legacyBehavior` fix:

- Modified: `frontend/app/dashboard-pilot/page-header.tsx`,
  `frontend/tests/e2e/appearance.spec.ts`, this file

## What this fix did

Preview appearances only. Classic dashboard screenshots at 1440px and 390px
still match the pre-fix Classic shots with **0 changed pixels**.

1. **Add spending** and **Batch import** are plain Next.js `<Link>` elements.
   `legacyBehavior` and `passHref` are gone. Each link is styled with
   `makeStyles` and Fluent tokens to match the previous medium button: 32px
   high, 96px minimum width, 14px semibold text, 4px corners, the same
   colors, hover and pressed states, and a `createFocusOutlineStyle` keyboard
   outline. There is no Fluent `<Button>` inside the link and no
   `router.push`. Client navigation, one Tab stop, and Cmd/Ctrl-click still
   work.
2. The title-actions e2e test now uses `test.setTimeout(120_000)` and a
   30-second timeout on the `/data-entry` and `/batch-review` URL checks.
3. A new e2e test opens the Fluent dark dashboard and fails if the console
   logs an error containing `legacyBehavior`. Before the Link fix, that test
   failed with Next.js's deprecation error.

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
Running 62 tests using 5 workers
  62 passed (46.7s)
```

Before the Link fix, the new console test failed with:

```
`legacyBehavior` is deprecated and will be removed in a future release.
```

## Open items

- Not checked: DevTools rendered fonts on macOS/Windows.
- Not checked: axe or measured contrast ratios for body text.
- Do not open a PR, merge, or deploy unless asked.

## Next steps

1. Owner reviews the Link `legacyBehavior` fix on this branch.
2. Do not open a PR unless asked.
3. After the pilot: keep, adjust, or drop the preview layout.
