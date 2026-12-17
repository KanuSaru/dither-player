// Default look. Everything follows the text color it sits in; restyle it with these
// CSS variables on the player or any parent (all optional):
//   --dp-ink     lines, icons, bars and filled buttons         (default: the text color)
//   --dp-muted   secondary text                                (default: text color at 62%)
//   --dp-line    borders                                       (default: text color at 22%)
//   --dp-accent  hover and focus                               (default: the ink)
//   --dp-on-ink  text and icons on filled buttons              (default: Canvas, the page background)
//   --dp-mono    font for times and tabs                       (default: the system monospace)
//
// The defaults live in var() fallbacks, never as declarations, so values set on a
// parent always win. Filled buttons get their fill from box-shadow in the ink color,
// and their text/icon color separately, so the two can never collapse into one.

const INK = "var(--dp-ink, currentColor)";
const MUTED = "var(--dp-muted, color-mix(in srgb, currentColor 62%, transparent))";
const LINE = "var(--dp-line, color-mix(in srgb, currentColor 22%, transparent))";
const ACCENT = "var(--dp-accent, var(--dp-ink, currentColor))";
const ON_INK = "var(--dp-on-ink, Canvas)";
const MONO = "var(--dp-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)";

export const CSS = `
.dp{display:grid;grid-template-columns:minmax(0,1fr);gap:.6rem;min-width:0}
.dp [hidden]{display:none!important}
.dp button{font:inherit;color:inherit;cursor:pointer}
.dp button:focus-visible,.dp input:focus-visible{outline:2px solid ${ACCENT};outline-offset:2px}
.dp-tabs{display:flex}
.dp-tabs button{flex:1;font-family:${MONO};font-size:.95em;line-height:1;padding:.35em .5em;color:${MUTED};background:transparent;border:1px solid ${LINE}}
.dp-tabs button+button{border-left:none}
.dp-tabs button[aria-selected=true]{color:${INK};border-color:${INK};box-shadow:inset 0 0 0 3em ${INK};-webkit-text-fill-color:${ON_INK}}
.dp-panel{display:grid;grid-template-columns:minmax(0,1fr);gap:.5rem;min-width:0}
.dp-viz{min-width:0;overflow:hidden;color:${INK};border-bottom:1px solid ${LINE};padding-bottom:2px}
.dp-viz canvas{display:block;image-rendering:pixelated;transition:color 1ms}
.dp-now{display:grid;gap:.1rem;min-width:0}
.dp-title{margin:0;font-weight:700;line-height:1.25;overflow-wrap:anywhere}
.dp-time{margin:0;font-family:${MONO};font-size:.95em;line-height:1.1;color:${MUTED};font-variant-numeric:tabular-nums;white-space:pre}
.dp-seek{-webkit-appearance:none;appearance:none;width:100%;height:14px;margin:0;color:${INK};background:transparent;cursor:pointer}
.dp-seek::-webkit-slider-runnable-track{height:2px;background:${LINE}}
.dp-seek::-moz-range-track{height:2px;background:${LINE}}
.dp-seek::-moz-range-progress{height:2px;background:currentColor}
.dp-seek::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:10px;margin-top:-4px;background:currentColor;border:0;border-radius:0}
.dp-seek::-moz-range-thumb{width:10px;height:10px;background:currentColor;border:0;border-radius:0}
.dp-buttons{display:flex;gap:.4rem}
.dp-buttons button{display:grid;place-items:center;width:2.25rem;height:2.25rem;padding:0;color:${INK};background:transparent;border:1px solid ${LINE}}
.dp-buttons button.dp-main{border-color:${INK};box-shadow:inset 0 0 0 3em ${INK}}
.dp-buttons button.dp-main svg{color:${ON_INK}}
.dp-buttons button:hover{border-color:${ACCENT}}
.dp-buttons svg{width:16px;height:16px}
.dp-modes{display:flex;gap:.4rem;margin-left:auto}
.dp-modes button{position:relative;color:${MUTED}}
.dp-modes button[aria-pressed=true]{color:${INK};border-color:${INK}}
.dp-one{position:absolute;right:2px;bottom:1px;font:700 9px/1 ${MONO};display:none}
.dp-modes button[data-mode=one] .dp-one{display:block}
.dp-list{margin:0;padding:.35rem 0 0;list-style:none;display:grid;border-top:1px dashed ${LINE}}
.dp-list button{width:100%;text-align:left;font-size:.875em;color:${MUTED};background:none;border:0;padding:.15rem 0}
.dp-list button[aria-current=true]{color:inherit}
.dp-list button[aria-current=true]::before{content:"\\25B8\\00A0";color:${ACCENT}}
.dp-note{margin:0;font-size:.875em;color:${MUTED}}
.dp-small{margin:0;font-size:.8em;color:${MUTED}}
.dp-load{justify-self:start;font-size:.95em;background:transparent;border:1px solid ${LINE};padding:.35em .6em}
.dp-load:hover{border-color:${ACCENT}}
.dp-embed{display:block;width:100%;border:0}
.dp-embed[data-service=Spotify]{border-radius:14px}
`;

/** Put the styles in the document (or the shadow root) the player lives in, once. */
export function injectStyles(el) {
  if (typeof document === "undefined") return;
  const root = el.getRootNode?.() ?? document;
  // a document puts it in its head (if it has one); a shadow root takes it itself. Checked by
  // shape, not instanceof, which fails for a document from another frame.
  const target = "head" in root ? root.head : root;
  if (!target || target.querySelector?.("style[data-dither-player]")) return;
  const style = document.createElement("style");
  style.setAttribute("data-dither-player", "");
  style.textContent = CSS;
  target.prepend(style);
}
