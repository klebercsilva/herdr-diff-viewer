import test from "node:test";
import assert from "node:assert/strict";
import { charWidth, countLines, diffRows, displayColumns, inlineSegments, rowHeight, tokenize, untab } from "../mods/diff-viewer/diff.js";

test("countLines counts newline-terminated, unterminated, and empty strings", () => {
  assert.equal(countLines(""), 0);
  assert.equal(countLines("one"), 1);
  assert.equal(countLines("one\n"), 1);
  assert.equal(countLines("one\ntwo\n"), 2);
  assert.equal(countLines("one\ntwo"), 2);
});

test("untab expands tabs to 4-column stops", () => {
  assert.equal(untab("\tfoo"), "    foo");
  assert.equal(untab("ab\tcd"), "ab  cd");
  assert.equal(untab("abcd\tef"), "abcd    ef");
});

test("displayColumns accounts for wide CJK glyphs alongside ASCII text", () => {
  assert.equal(displayColumns("hello"), 5);
  assert.equal(displayColumns("a中b"), 4);
});

test("rowHeight and charWidth scale monotonically from font size", () => {
  assert.equal(rowHeight(11), 20);
  assert.ok(rowHeight(14) > rowHeight(11));
  assert.ok(charWidth(14) > charWidth(11));
});

test("tokenize preserves words, whitespace, and punctuation boundaries", () => {
  assert.deepEqual(tokenize("const x = 42;"), ["const", " ", "x", " ", "=", " ", "42", ";"]);
});

test("inlineSegments highlights changed middle tokens on paired lines", () => {
  const res = inlineSegments(
    "import { remoteSignatureProblem } from './remote-signatures';",
    "import { resolveRemoteSignatures } from './remote-signatures';"
  );
  assert.deepEqual(res, {
    oldSpans: [
      { text: "import { ", emph: false },
      { text: "remoteSignatureProblem", emph: true },
      { text: " } from './remote-signatures';", emph: false },
    ],
    newSpans: [
      { text: "import { ", emph: false },
      { text: "resolveRemoteSignatures", emph: true },
      { text: " } from './remote-signatures';", emph: false },
    ],
  });
});

test("inlineSegments returns null for identical, blank, or low-similarity lines", () => {
  assert.equal(inlineSegments("same line", "same line"), null);
  assert.equal(inlineSegments("   ", "new code"), null);
  assert.equal(inlineSegments("alpha beta gamma", "1234567890 !@#$%^&*()"), null);
});

test("diffRows tracks line numbers and pairs consecutive deletion and addition blocks", () => {
  const rows = diffRows([
    "@@ -16,4 +16,5 @@ export function demo()",
    " const a = 1;",
    "-const retryLimit = 3;",
    "-const mode = 'legacy';",
    "+const retryLimit = 5;",
    "+const mode = 'strict';",
    "+const audit = true;",
    " return a;",
  ]);

  assert.equal(rows[0].kind, "@");
  assert.deepEqual({ kind: rows[1].kind, number: rows[1].number }, { kind: " ", number: 16 });
  assert.deepEqual({ kind: rows[2].kind, number: rows[2].number }, { kind: "-", number: 17 });
  assert.deepEqual({ kind: rows[3].kind, number: rows[3].number }, { kind: "-", number: 18 });
  assert.deepEqual({ kind: rows[4].kind, number: rows[4].number }, { kind: "+", number: 17 });
  assert.deepEqual({ kind: rows[5].kind, number: rows[5].number }, { kind: "+", number: 18 });
  assert.deepEqual({ kind: rows[6].kind, number: rows[6].number }, { kind: "+", number: 19 });
  assert.deepEqual({ kind: rows[7].kind, number: rows[7].number }, { kind: " ", number: 20 });

  assert.ok(rows[2].segments?.some((s) => s.emph && s.text === "3"));
  assert.ok(rows[4].segments?.some((s) => s.emph && s.text === "5"));
  assert.ok(rows[3].segments?.some((s) => s.emph && s.text === "legacy"));
  assert.ok(rows[5].segments?.some((s) => s.emph && s.text === "strict"));
  assert.equal(rows[6].segments, undefined);
});
