# herdr-diff-viewer

A [Herdr Desktop](https://herdr.dev) Changes/Diff panel mod that replaces Herdr's low-opacity diff highlights with high-contrast Antigravity CLI-style diff colors, `+` / `-` sign markers, and token-level inline diff highlighting.

![Diff Viewer](preview.png)

## Features

- **High-contrast Antigravity-style diff palettes**: Replaces faint low-alpha (`18`) tinted backgrounds with distinct, readable greens and reds tuned separately for dark and light Herdr themes (automatically detected from `theme().background` luminance).
- **Token-level LCS inline diff highlighting**: Matches consecutive deletion (`-`) and addition (`+`) lines by order-preserving similarity (staying aligned across mid-block insertions or deletions) and runs a token-level LCS diff so multiple edits on the same line stand out cleanly without false matches on indentation.
- **Clear gutter and sign column**: Displays color-coded line numbers alongside a bold `+` / `-` sign column so added, removed, and context lines are unmistakable even at a glance.
- **High-contrast hunk headers & diff stats**: Renders `@@ ... @@` hunk headers in crisp blue on `theme().raised`, and styles file badges (`A`, `D`, `U`) plus `+add` / `−del` counters using the active palette.
- **Drop-in replacement for Herdr's `changes` panel**: Preserves full Git status watching, virtualized vertical/horizontal scrolling, untracked file preview, remote-machine support, and staging/committing (`git add -A && git commit -m ...`), while keeping Herdr's shipped `changes` mod untouched across updates.
- **Customizable via layout `props`**: Optionally override any dark or light palette hex color directly in your layout JSON.

## Color Palettes

| Role | Dark Theme | Light Theme | Usage |
| --- | --- | --- | --- |
| `addBg` | `#0e340f` | `#d9ffd9` | Added row background |
| `addEmphBg` | `#2e732e` | `#aaf2b4` | Added inline changed-token highlight |
| `addFg` | `#81c995` | `#137333` | Added gutter number, `+` sign, `A` badge, `+N` stats |
| `delBg` | `#350d0e` | `#ffecec` | Removed row background |
| `delEmphBg` | `#732022` | `#ffc6c6` | Removed inline changed-token highlight |
| `delFg` | `#f28b82` | `#c5221f` | Removed gutter number, `-` sign, `D`/`U` badges, `−N` stats |
| `lineFg` | `#e8eaed` | theme default (`null`) | Added/removed line text color |
| `hunkFg` | `#8ab4f8` | `#1967d2` | `@@ ... @@` hunk header text color |

## Requirements

- [Herdr Desktop](https://herdr.dev) (`herdr-app` + `herdr-core` / `hc`)
- `git` available in `PATH`

## Installation

### Option 1: Install via your Herdr agent (recommended)

This repository follows the [herdr.dev/mods](https://herdr.dev/mods) structure (`mods/diff-viewer/`, [RECIPE.md](RECIPE.md), and `preview.png`). Ask your coding agent inside Herdr:

> Install the Herdr mod from `https://github.com/klebercsilva/herdr-diff-viewer`

Your agent will inspect [RECIPE.md](RECIPE.md), copy `mods/diff-viewer/` into `~/.config/herdr-app/mods/`, wire the `changes` block in your cloned layout to `diff-viewer`, and validate it with `herdr-app check`. Note that this mod runs read-only `git` commands (`status`, `diff`, `rev-parse`), watches the repository folder, reads untracked text files for preview, and runs `git add -A` / `git commit -m` when you click **Commit**.

### Option 2: Manual installation

1. Copy **only** `mods/diff-viewer` into your Herdr Desktop config folder (leave out `RECIPE.md`, `preview.png`, `tests/`, and `package.json`):

```sh
cp -R mods/diff-viewer ~/.config/herdr-app/mods/diff-viewer
```

2. Clone the shipped `main` layout if you are not already using a personal layout (shipped layouts are overwritten on Herdr startup):

```sh
herdr-app do layout.clone '{"name":"main","as":"my-layout"}'
```

3. In `~/.config/herdr-app/layouts/my-layout.json` (or your active personal layout), update the `changes` block inside `panel-body` to use `diff-viewer`:

```json
{
  "id": "changes",
  "type": "block",
  "content": {
    "mod": "diff-viewer"
  }
}
```

4. Validate the mod:

```sh
herdr-app check ~/.config/herdr-app/mods/diff-viewer
herdr-app status
```

## Configuration

You can optionally override any dark or light palette color via layout `props` (accepts `#rrggbb` or `#rrggbbaa`; set `"lineFg": null` to inherit the active Herdr theme foreground):

```json
{
  "id": "changes",
  "type": "block",
  "content": {
    "mod": "diff-viewer",
    "props": {
      "palette": {
        "dark": {
          "addBg": "#0e340f",
          "addEmphBg": "#2e732e",
          "delBg": "#350d0e",
          "delEmphBg": "#732022"
        },
        "light": {
          "addBg": "#d9ffd9",
          "delBg": "#ffecec"
        }
      }
    }
  }
}
```

## Module Layout

All runtime mod code lives under `mods/diff-viewer/` with zero external dependencies:

- `main.js` — GPUI Changes panel view, shared Git status polling, folder watch lifecycle, virtualized diff rendering, and commit box
- `diff.js` — Unified diff line parser, paired `-`/`+` token-level inline diff highlighter, tab expansion, and wide-glyph column sizing
- `palette.js` — Antigravity CLI dark/light diff palettes, theme luminance detection, and validated `props.palette` merging
- `mod.json` — Mod metadata (`place: "none"`, `title: "Diff Viewer"`)

## Tests & Validation

Run the unit tests (Node built-in test runner):

```sh
npm test
```

Validate the mod with Herdr Desktop:

```sh
herdr-app check ./mods/diff-viewer
```

## License

MIT — see [LICENSE](LICENSE).
