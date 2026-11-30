// Antigravity CLI-inspired diff color palettes for dark and light themes.
export const DIFF_PALETTE = Object.freeze({
  dark: Object.freeze({
    addBg: "#0e340f",
    addEmphBg: "#2e732e",
    addFg: "#81c995",
    delBg: "#350d0e",
    delEmphBg: "#732022",
    delFg: "#f28b82",
    lineFg: "#e8eaed",
    hunkFg: "#8ab4f8",
  }),
  light: Object.freeze({
    addBg: "#d9ffd9",
    addEmphBg: "#aaf2b4",
    addFg: "#137333",
    delBg: "#ffecec",
    delEmphBg: "#ffc6c6",
    delFg: "#c5221f",
    lineFg: null,
    hunkFg: "#1967d2",
  }),
});

const PALETTE_KEYS = Object.keys(DIFF_PALETTE.dark);
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export const isValidHexColor = (value) => typeof value === "string" && HEX_COLOR_RE.test(value);

export function isLightHex(hex) {
  const clean = typeof hex === "string" ? hex.replace(/^#/, "") : "";
  if (clean.length < 6 || !/^[0-9a-fA-F]{6}/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140;
}

export function diffPalette(themeObj, overrides = null) {
  const mode = isLightHex(themeObj?.background) ? "light" : "dark";
  const base = DIFF_PALETTE[mode];
  if (!overrides || typeof overrides !== "object") return base;
  const scoped = overrides[mode] && typeof overrides[mode] === "object" ? overrides[mode] : overrides;
  const merged = { ...base };
  for (const key of PALETTE_KEYS) {
    const candidate = scoped[key];
    if (candidate === null && key === "lineFg") merged[key] = null;
    else if (isValidHexColor(candidate)) merged[key] = candidate;
  }
  return merged;
}
