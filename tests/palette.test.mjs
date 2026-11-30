import test from "node:test";
import assert from "node:assert/strict";
import { DIFF_PALETTE, diffPalette, isLightHex, isValidHexColor } from "../mods/diff-viewer/palette.js";

test("isLightHex classifies dark and light background hex strings accurately", () => {
  assert.equal(isLightHex("#18181b"), false);
  assert.equal(isLightHex("#0d1117"), false);
  assert.equal(isLightHex("#ffffff"), true);
  assert.equal(isLightHex("#f7f7f5"), true);
  assert.equal(isLightHex("#f7f7f5ff"), true);
  assert.equal(isLightHex("bad"), false);
  assert.equal(isLightHex(null), false);
});

test("isValidHexColor accepts 6-digit and 8-digit hex colors and rejects invalid values", () => {
  assert.equal(isValidHexColor("#0e340f"), true);
  assert.equal(isValidHexColor("#0e340fcc"), true);
  assert.equal(isValidHexColor("#fff"), false);
  assert.equal(isValidHexColor("0e340f"), false);
  assert.equal(isValidHexColor("#gggggg"), false);
  assert.equal(isValidHexColor(null), false);
});

test("diffPalette selects dark or light defaults based on theme background", () => {
  assert.deepEqual(diffPalette({ background: "#141416" }), DIFF_PALETTE.dark);
  assert.deepEqual(diffPalette({ background: "#fafafa" }), DIFF_PALETTE.light);
  assert.deepEqual(diffPalette({}), DIFF_PALETTE.dark);
});

test("diffPalette applies validated theme-scoped and flat overrides while ignoring invalid values", () => {
  const darkCustom = diffPalette(
    { background: "#141416" },
    {
      dark: { addBg: "#114411", delBg: "not-a-hex", lineFg: null },
      light: { addBg: "#ccffcc" },
    }
  );
  assert.equal(darkCustom.addBg, "#114411");
  assert.equal(darkCustom.delBg, DIFF_PALETTE.dark.delBg);
  assert.equal(darkCustom.lineFg, null);

  const flatCustom = diffPalette({ background: "#ffffff" }, { hunkFg: "#0055cc" });
  assert.equal(flatCustom.hunkFg, "#0055cc");
  assert.equal(flatCustom.addBg, DIFF_PALETTE.light.addBg);
});
