const WIDE_GLYPH_RE = /[\p{Ideographic}\p{Emoji_Presentation}\p{Extended_Pictographic}\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\ufe10-\ufe19\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6]/gu;
const HUNK_HEADER_RE = /^@@ -(\d+)(?:,\d+)? \+(\d+)/;
const TOKEN_RE = /\w+|\s+|[^\w\s]/g;
const MIN_INLINE_SIMILARITY = 0.3;
const MAX_LCS_CELLS = 10_000;
const MAX_PAIR_BLOCK = 64;

export const countLines = (text) => (text ? text.split("\n").length - Number(text.endsWith("\n")) : 0);

// Keep room for spacing marks and give wide glyphs at least two columns.
export function displayColumns(text) {
  let columns = text.length;
  for (const glyph of text.match(WIDE_GLYPH_RE) ?? []) {
    if (glyph.length === 1) columns++;
  }
  return columns;
}

// Row height and monospace advance estimate scaled from font_size.
export const rowHeight = (size) => Math.ceil(size * 1.8);
export const charWidth = (size) => size * 0.66;

// Text draws a tab as nothing: pad each to the next 4-column stop.
export const untab = (text) => text.replace(/[^\t]*\t/g, (s) => s.slice(0, -1).padEnd((s.length - 1) - ((s.length - 1) % 4) + 4));

export const tokenize = (text) => text.match(TOKEN_RE) ?? [];

const nonWsLength = (text) => text.replace(/\s+/g, "").length;

function mergeSpans(rawSpans) {
  const collapse = (list) => {
    const out = [];
    for (const span of list) {
      if (!span.text) continue;
      const prev = out[out.length - 1];
      if (prev && prev.emph === span.emph) prev.text += span.text;
      else out.push({ text: span.text, emph: span.emph });
    }
    return out;
  };

  let spans = collapse(rawSpans);
  // Slide matches that duplicate the boundary of an adjacent emphasized span to merge fragmented highlights.
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 1; i + 1 < spans.length; i++) {
      const prev = spans[i - 1], cur = spans[i], next = spans[i + 1];
      if (cur.emph || !prev.emph || !next.emph) continue;
      if (!cur.text.trim()) {
        prev.text += cur.text + next.text;
        spans.splice(i, 2);
        changed = true;
        break;
      }
      if (next.text.endsWith(cur.text)) {
        prev.text += cur.text + next.text.slice(0, next.text.length - cur.text.length);
        spans.splice(i, 2, { text: cur.text, emph: false });
        spans = collapse(spans);
        changed = true;
        break;
      }
      if (prev.text.startsWith(cur.text)) {
        next.text = prev.text.slice(cur.text.length) + cur.text + next.text;
        spans.splice(i - 1, 2, { text: cur.text, emph: false });
        spans = collapse(spans);
        changed = true;
        break;
      }
    }
  }
  return spans;
}

function lcsMiddle(aMid, bMid) {
  const m = aMid.length, n = bMid.length;
  if (m === 0 || n === 0 || m * n > MAX_LCS_CELLS) {
    return {
      oldSpans: m ? [{ text: aMid.join(""), emph: true }] : [],
      newSpans: n ? [{ text: bMid.join(""), emph: true }] : [],
      matchedNonWs: 0,
    };
  }
  const cols = n + 1;
  const dp = new Uint16Array((m + 1) * cols);
  for (let i = m - 1; i >= 0; i--) {
    const row = i * cols, nextRow = (i + 1) * cols;
    for (let j = n - 1; j >= 0; j--) {
      dp[row + j] = aMid[i] === bMid[j]
        ? dp[nextRow + j + 1] + 1
        : Math.max(dp[nextRow + j], dp[row + j + 1]);
    }
  }
  const oldSpans = [], newSpans = [];
  let i = 0, j = 0, matchedNonWs = 0;
  while (i < m && j < n) {
    if (aMid[i] === bMid[j]) {
      oldSpans.push({ text: aMid[i], emph: false });
      newSpans.push({ text: bMid[j], emph: false });
      matchedNonWs += nonWsLength(aMid[i]);
      i++;
      j++;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
      oldSpans.push({ text: aMid[i++], emph: true });
    } else {
      newSpans.push({ text: bMid[j++], emph: true });
    }
  }
  while (i < m) oldSpans.push({ text: aMid[i++], emph: true });
  while (j < n) newSpans.push({ text: bMid[j++], emph: true });
  return { oldSpans, newSpans, matchedNonWs };
}

function computeInlineDiff(oldText, newText) {
  if (!oldText.trim() || !newText.trim() || oldText === newText) return null;
  const a = tokenize(oldText), b = tokenize(newText);
  let pre = 0, suf = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;

  const prefixText = a.slice(0, pre).join("");
  const suffixText = suf > 0 ? a.slice(a.length - suf).join("") : "";
  const mid = lcsMiddle(a.slice(pre, a.length - suf), b.slice(pre, b.length - suf));

  const matchedNonWs = nonWsLength(prefixText) + mid.matchedNonWs + nonWsLength(suffixText);
  const totalNonWs = Math.max(nonWsLength(oldText), nonWsLength(newText));
  const score = totalNonWs === 0 ? 0 : matchedNonWs / totalNonWs;
  if (score < MIN_INLINE_SIMILARITY) return null;

  const oldSpans = mergeSpans([
    { text: prefixText, emph: false },
    ...mid.oldSpans,
    { text: suffixText, emph: false },
  ]);
  const newSpans = mergeSpans([
    { text: prefixText, emph: false },
    ...mid.newSpans,
    { text: suffixText, emph: false },
  ]);
  return { oldSpans, newSpans, score };
}

// Token-level inline diff highlight for paired deletion/addition lines.
export function inlineSegments(oldText, newText) {
  const diff = computeInlineDiff(oldText, newText);
  return diff ? { oldSpans: diff.oldSpans, newSpans: diff.newSpans } : null;
}

// Order-preserving maximum-similarity line pairing within a -/+ hunk block.
function pairDiffBlock(delRows, addRows) {
  const dLen = delRows.length, aLen = addRows.length;
  if (dLen === 0 || aLen === 0) return;
  if (dLen > MAX_PAIR_BLOCK || aLen > MAX_PAIR_BLOCK) {
    const pairs = Math.min(dLen, aLen);
    for (let k = 0; k < pairs; k++) {
      const diff = computeInlineDiff(delRows[k].text, addRows[k].text);
      if (diff) { delRows[k].segments = diff.oldSpans; addRows[k].segments = diff.newSpans; }
    }
    return;
  }

  const diffs = Array.from({ length: dLen }, (_, i) =>
    Array.from({ length: aLen }, (__, j) => computeInlineDiff(delRows[i].text, addRows[j].text))
  );
  const cols = aLen + 1;
  const dp = new Float64Array((dLen + 1) * cols);
  for (let i = dLen - 1; i >= 0; i--) {
    const row = i * cols, nextRow = (i + 1) * cols;
    for (let j = aLen - 1; j >= 0; j--) {
      let best = Math.max(dp[nextRow + j], dp[row + j + 1]);
      const cand = diffs[i][j];
      if (cand) best = Math.max(best, cand.score + dp[nextRow + j + 1]);
      dp[row + j] = best;
    }
  }

  let i = 0, j = 0;
  while (i < dLen && j < aLen) {
    const cand = diffs[i][j];
    const row = i * cols, nextRow = (i + 1) * cols;
    if (cand && Math.abs(dp[row + j] - (cand.score + dp[nextRow + j + 1])) < 1e-9) {
      delRows[i].segments = cand.oldSpans;
      addRows[j].segments = cand.newSpans;
      i++;
      j++;
    } else if (dp[nextRow + j] >= dp[row + j + 1]) {
      i++;
    } else {
      j++;
    }
  }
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
    pairDiffBlock(rows.slice(i, dEnd), rows.slice(dEnd, aEnd));
    i = aEnd;
  }
  return rows;
}
