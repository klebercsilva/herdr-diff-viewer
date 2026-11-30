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

test("inlineSegments isolates multiple separate edits on the same line via token LCS", () => {
  const res = inlineSegments("sendRequest(hostA, timeoutMs, retriesOld);", "sendRequest(hostB, timeoutMs, retriesNew);");
  assert.deepEqual(res, {
    oldSpans: [
      { text: "sendRequest(", emph: false },
      { text: "hostA", emph: true },
      { text: ", timeoutMs, ", emph: false },
      { text: "retriesOld", emph: true },
      { text: ");", emph: false },
    ],
    newSpans: [
      { text: "sendRequest(", emph: false },
      { text: "hostB", emph: true },
      { text: ", timeoutMs, ", emph: false },
      { text: "retriesNew", emph: true },
      { text: ");", emph: false },
    ],
  });
});

test("inlineSegments preserves unchanged sub-expressions when wrapped in a new call", () => {
  const oldLine = "  const backoff = config.baseDelayMs * Math.pow(2, attempt);";
  const newLine = "  const exponential = Math.min(config.maxDelayMs, config.baseDelayMs * Math.pow(2, attempt));";
  const res = inlineSegments(oldLine, newLine);
  assert.ok(res);
  assert.equal(res.oldSpans.map((s) => s.text).join(""), oldLine);
  assert.equal(res.newSpans.map((s) => s.text).join(""), newLine);
  assert.ok(res.oldSpans.some((s) => !s.emph && s.text.includes("config.baseDelayMs * Math.pow(2, attempt)")));
  assert.ok(res.newSpans.some((s) => !s.emph && s.text.includes("config.baseDelayMs * Math.pow(2, attempt")));
  assert.ok(res.oldSpans.some((s) => s.emph && s.text === "backoff"));
  assert.ok(res.newSpans.some((s) => s.emph && s.text === "exponential"));
  assert.ok(res.newSpans.some((s) => s.emph && s.text === "Math.min(config.maxDelayMs, "));
});

test("inlineSegments bridges whitespace-only gaps between adjacent emphasized tokens", () => {
  const res = inlineSegments("const label = old alpha;", "const label = new beta;");
  assert.deepEqual(res, {
    oldSpans: [
      { text: "const label = ", emph: false },
      { text: "old alpha", emph: true },
      { text: ";", emph: false },
    ],
    newSpans: [
      { text: "const label = ", emph: false },
      { text: "new beta", emph: true },
      { text: ";", emph: false },
    ],
  });
});

test("inlineSegments rejects identical, blank, low-similarity, and indentation-only matches", () => {
  assert.equal(inlineSegments("same line", "same line"), null);
  assert.equal(inlineSegments("   ", "new code"), null);
  assert.equal(inlineSegments("alpha beta gamma", "1234567890 !@#$%^&*()"), null);
  assert.equal(
    inlineSegments("                const alpha = fetchUsers();", "                return totalAmount * taxRate;"),
    null
  );
});

test("diffRows pairs matching lines across insertions inside a -/+ block", () => {
  const rows = diffRows([
    "@@ -8,5 +8,6 @@ export const DEFAULT_RETRY: RetryConfig = {",
    "-  maxAttempts: 3,",
    "-  baseDelayMs: 250,",
    "-  jitterRatio: 0.1,",
    "+  maxAttempts: 5,",
    "+  baseDelayMs: 200,",
    "+  maxDelayMs: 8_000,",
    "+  jitterRatio: 0.25,",
    " };",
  ]);

  assert.equal(rows[0].kind, "@");
  assert.deepEqual({ kind: rows[1].kind, number: rows[1].number }, { kind: "-", number: 8 });
  assert.deepEqual({ kind: rows[3].kind, number: rows[3].number }, { kind: "-", number: 10 });
  assert.deepEqual({ kind: rows[4].kind, number: rows[4].number }, { kind: "+", number: 8 });
  assert.deepEqual({ kind: rows[6].kind, number: rows[6].number }, { kind: "+", number: 10 });
  assert.deepEqual({ kind: rows[7].kind, number: rows[7].number }, { kind: "+", number: 11 });
  assert.deepEqual({ kind: rows[8].kind, number: rows[8].number }, { kind: " ", number: 12 });

  assert.ok(rows[1].segments?.some((s) => s.emph && s.text === "3"));
  assert.ok(rows[4].segments?.some((s) => s.emph && s.text === "5"));
  assert.ok(rows[2].segments?.some((s) => s.emph && s.text === "250"));
  assert.ok(rows[5].segments?.some((s) => s.emph && s.text === "200"));
  // Pure inserted line remains unpaired while jitterRatio pairs cleanly across it.
  assert.equal(rows[6].segments, undefined);
  assert.ok(rows[3].segments?.some((s) => s.emph && s.text === "1"));
  assert.ok(rows[7].segments?.some((s) => s.emph && s.text === "25"));
});

test("diffRows pairs matching lines across deletions inside a -/+ block", () => {
  const rows = diffRows([
    "@@ -1,3 +1,2 @@",
    "-const host = 'staging';",
    "-const debugFlag = true;",
    "-const port = 3000;",
    "+const host = 'prod';",
    "+const port = 8080;",
  ]);

  assert.ok(rows[1].segments?.some((s) => s.emph && s.text === "staging"));
  assert.equal(rows[2].segments, undefined);
  assert.ok(rows[3].segments?.some((s) => s.emph && s.text === "3000"));
  assert.ok(rows[4].segments?.some((s) => s.emph && s.text === "prod"));
  assert.ok(rows[5].segments?.some((s) => s.emph && s.text === "8080"));
});
