const WIDE_GLYPH_RE = /[\p{Ideographic}\p{Emoji_Presentation}\p{Extended_Pictographic}\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\ufe10-\ufe19\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6]/gu;
const HUNK_HEADER_RE = /^@@ -(\d+)(?:,\d+)? \+(\d+)/;
const TOKEN_RE = /\w+|\s+|[^\w\s]+/g;
const MIN_INLINE_SIMILARITY = 0.2;

export const countLines = (text) => (text ? text.split("\n").length - Number(text.endsWith("\n")) : 0);

// Keep room for spacing marks and give wide glyphs at least two columns.
export function displayColumns(text) {
  let columns = text.length;
  for (const glyph of text.match(WIDE_GLYPH_RE) ?? []) {
    if (glyph.length === 1) columns++;
  }
  return columns;
}

// The diff was laid out for 11px text: 20px rows, 7px characters.
export const rowHeight = (size) => Math.ceil(size * 1.8);
export const charWidth = (size) => size * 0.64;

// Text draws a tab as nothing: pad each to the next 4-column stop.
export const untab = (text) => text.replace(/[^\t]*\t/g, (s) => s.slice(0, -1).padEnd((s.length - 1) - ((s.length - 1) % 4) + 4));

// Token-level common prefix/suffix highlight for paired deletion/addition lines.
export const tokenize = (text) => text.match(TOKEN_RE) ?? [];

export function inlineSegments(oldText, newText) {
  if (!oldText.trim() || !newText.trim() || oldText === newText) return null;
  const a = tokenize(oldText), b = tokenize(newText);
  let pre = 0, suf = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const shared = a.slice(0, pre).join("").length + a.slice(a.length - suf).join("").length;
  if (shared / Math.max(oldText.length, newText.length) < MIN_INLINE_SIMILARITY) return null;
  const toSpans = (tokens) => [
    { text: tokens.slice(0, pre).join(""), emph: false },
    { text: tokens.slice(pre, tokens.length - suf).join(""), emph: true },
    { text: tokens.slice(tokens.length - suf).join(""), emph: false },
  ].filter((s) => s.text.length > 0);
  return { oldSpans: toSpans(a), newSpans: toSpans(b) };
}

// Numbers each diff line once, so a frame only draws the rows on screen.
export function diffRows(lines) {
  let oldLine = 0, newLine = 0;
  const rows = lines.map((line) => {
    const match = HUNK_HEADER_RE.exec(line);
    if (match) {
      oldLine = +match[1];
      newLine = +match[2];
      return { kind: "@", text: line };
    }
    const kind = line[0];
    if (kind === "-") return { kind, number: oldLine++, text: untab(line.slice(1)) || " " };
    if (kind === "+") return { kind, number: newLine++, text: untab(line.slice(1)) || " " };
    if (kind === " ") { oldLine++; return { kind, number: newLine++, text: untab(line.slice(1)) || " " }; }
    return { kind: "", text: line };
  });

  for (let i = 0; i < rows.length; ) {
    if (rows[i].kind !== "-") { i++; continue; }
    let dEnd = i;
    while (dEnd < rows.length && rows[dEnd].kind === "-") dEnd++;
    let aEnd = dEnd;
    while (aEnd < rows.length && rows[aEnd].kind === "+") aEnd++;
    const pairs = Math.min(dEnd - i, aEnd - dEnd);
    for (let k = 0; k < pairs; k++) {
      const diff = inlineSegments(rows[i + k].text, rows[dEnd + k].text);
      if (diff) {
        rows[i + k].segments = diff.oldSpans;
        rows[dEnd + k].segments = diff.newSpans;
      }
    }
    i = aEnd;
  }
  return rows;
}
