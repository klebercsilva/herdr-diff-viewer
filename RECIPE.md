# Diff Viewer

A drop-in replacement for Herdr Desktop's right-hand Changes panel with high-contrast Antigravity CLI-style diff colors, dedicated `+` / `-` sign markers, and token-level inline diff highlighting. It works across both dark and light Herdr themes, automatically refreshes when files change, and supports staging and committing changes directly from the panel.

![Diff Viewer](preview.png)

## What you see

- A full-height rounded (`10px`) panel using `theme().background`, a `1px` `theme().border`, and `13px` UI text in `theme().foreground`, stacked top to bottom into four regions:
  1. **Header (`42px` tall, `14px` horizontal padding, `1px` bottom border):** `Changes` semibold title, a bordered `10px` badge showing `<N> files`, right-aligned `11px` total `+add` (`addFg`) and `−del` (`delFg`) counts.
  2. **Changed-files list (`min-h: 44px`, `max-h: files.length * 28 + 12`, scrollable with vertical `Scrollbar`):** `28px`-tall rounded (`7px`) rows with a `14px` status letter (`A` in `addFg`, `D`/`U` in `delFg`, `M` in `theme().blocked`), truncated directory prefix (`theme().dim`) + filename (max `260px`), and per-file `+add` / `−del` counts. Selected row uses `theme().selected`; hovered row uses `theme().hover`.
  3. **Diff viewport (`flex_1`, monospace `settings().font_family ?? "JetBrains Mono"` at `settings().font_size`, horizontal `overflow_x_scrollbar()` + virtualized vertical `v_virtual_list`):**
     - Row height is `Math.ceil(font_size * 1.8)` px; character width estimate is `font_size * 0.66` px, with `16px` right padding for vertical scrollbar clearance.
     - Hunk headers (`@@ ... @@`): full-width `theme().raised` fill with `hunkFg` (`#8ab4f8` dark / `#1967d2` light) text.
     - Added rows (`+`): `addBg` (`#0e340f` dark / `#d9ffd9` light) row fill, `addEmphBg` (`#2e732e` dark / `#aaf2b4` light) inline token fill on changed segments, `addFg` (`#81c995` dark / `#137333` light) right-aligned line number and semibold `+` column, `lineFg` (`#e8eaed` dark / theme default light) code text.
     - Removed rows (`-`): `delBg` (`#350d0e` dark / `#ffecec` light) row fill, `delEmphBg` (`#732022` dark / `#ffc6c6` light) inline token fill on changed segments, `delFg` (`#f28b82` dark / `#c5221f` light) right-aligned line number and semibold `-` column, `lineFg` code text.
     - Context rows (` `): transparent background, `theme().dim` line number, blank sign column, default text color.
  4. **Commit bar (`10px` padding, `1px` top border):** `32px`-tall `InputState` (`Commit message`) bordered with `theme().accent` while focused (`theme().border` otherwise) beside a `32px`-tall `Commit` button (`theme().solid` / `theme().solid_foreground` when enabled, `theme().raised` / `theme().dim` when disabled).

## How it behaves

- Tracks the active space and focused pane's working directory (including remote spaces via `space.machine`) and refreshes automatically when switching folders/panes.
- Shares Git status scans across panel copies via `globalThis[Symbol.for("herdr.repoStatus.v2")]` and watches local repository roots with `watchFolder(root)` to detect edits without unnecessary polling.
- Automatically opens the first changed file's diff until the user selects another or toggles it closed by clicking the active row again.
- Clicking a file row opens its unified diff against `HEAD` (or reads untracked/new files directly via `readTextFile` as all-added `+` lines).
- Consecutive deletion (`-`) and addition (`+`) blocks are matched via order-preserving maximum-similarity DP (up to 64 lines per side, positional fallback above), tokenized (`/\w+|\s+|[^\w\s]/g`), and diffed with a bounded token-level LCS (`<= 10,000` DP cells) with boundary compaction; pairs whose matched non-whitespace characters cover at least `30%` of the longer line receive `addEmphBg` / `delEmphBg` highlights.
- Pressing `Enter` in the commit input or clicking **Commit** runs `git add -A` followed by `git commit -m <message>`, clears the input on success, shows an inline error note on failure, and forces a refresh.
- Pressing `Escape` while typing in the commit input returns focus to the panel handle.
- Polling pauses while the window is hidden or inactive and catches up when refocused; `close()` cancels the timer and pending `watchFolder` promise and releases the `InputState`.

## Built from

- Mod folder: `mods/diff-viewer/` containing `mod.json`, `main.js`, `diff.js`, and `palette.js`.
- Docking in a cloned `main` layout (`herdr-app do layout.clone '{"name":"main","as":"my-layout"}'`): replace `"mod": "changes"` with `"mod": "diff-viewer"` inside the `changes` block of `panel-body`.
- Optional `props`: `{ palette?: { dark?: Partial<Palette>, light?: Partial<Palette> } | Partial<Palette> }` where each color is `#rrggbb` or `#rrggbbaa` (`lineFg` also accepts `null`).
- `herdr` imports used: `spaces`, `panes`, `focused`, `exec`, `readTextFile`, `watchFolder`, `theme`, `settings`, `window`, `checking`, `props`.
- External programs executed via `exec()`:
  - Read-only status and diffs with `--no-optional-locks -c core.fsmonitor=false -c diff.autoRefreshIndex=false`: `git rev-parse --show-toplevel`, `git status --porcelain=v1 -z --no-renames --untracked-files=all`, `git rev-parse --verify HEAD`, `git diff [HEAD|--cached] --numstat -z --no-renames`, `git diff [HEAD] --no-ext-diff --no-textconv --no-color -- <path>`.
  - Write operations only on explicit user commit: `git add -A`, `git commit -m <message>`.

## Watch out

- `init()` and `render()` run during `herdr-app check`: guard `refresh()`, `refreshIfDue()`, and `cx.timer.every()` with `if (checking()) return;` so checks never execute `git` or open folder watches.
- Read-only Git calls must pass `--no-optional-locks -c core.fsmonitor=false -c diff.autoRefreshIndex=false`, otherwise Git writes `.git/index` / fsmonitor cookies that re-trigger `watchFolder` in a loop.
- Always cancel `watchFolder` promises when switching folders or closing the view, and call `this.input.release()` in `close()`.
- Limits: caps displayed changed files at `1,000`, diff preview at `1,500` lines / `400,000` bytes for untracked files, and truncates individual lines at `4,000` characters.
- Shipped `layouts/main.json` and `mods/changes/` are overwritten on Herdr startup; always install into `mods/diff-viewer/` and reference it from a personal cloned layout.

## Done when

- `node --test tests/*.test.mjs` passes all diff parsing, inline-highlight, and palette unit tests.
- `herdr-app check ~/.config/herdr-app/mods/diff-viewer` exits 0 (`check passed`).
- `herdr-app status` reports `"errors": []` with the personal layout active.
- `herdr-app shot` confirms dark/light diff rows render with crisp green/red row fills, inline changed-token highlights, colored line numbers, `+`/`-` sign markers, and blue hunk headers without clipping or overlap.
