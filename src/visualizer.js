// A 1-bit spectrum: one column per frequency band, dense at the bottom and thinning
// out toward the top, ordered-dithered with the same 4×4 Bayer grid as dither-moon.

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

function inkOf(el) {
  const m = getComputedStyle(el).color.match(/[\d.]+/g);
  return m ? m.slice(0, 3).map(Number) : [230, 226, 214];
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ pixelSize: number, height: number }} size  screen pixels per bar pixel, rows
 */
export function createVisualizer(canvas, size) {
  const ctx = canvas.getContext("2d");
  // some browsers (or privacy settings) give no 2D canvas: no bars, and the music still plays
  if (!ctx) return { available: false, connect() {}, setRunning() {}, resize() {}, redraw() {}, destroy() {} };
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let analyser = null;
  let bins = new Uint8Array(0);
  let levels = [];
  let running = false;
  let frame = 0;
  let visible = true;

  function fit() {
    const box = canvas.parentElement;
    const W = Math.max(8, Math.floor((box?.clientWidth || 120) / size.pixelSize));
    const H = Math.max(3, size.height);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
      canvas.style.width = `${W * size.pixelSize}px`;
      canvas.style.height = `${H * size.pixelSize}px`;
    }
    if (levels.length !== W) levels = new Array(W).fill(0);
  }

  function draw() {
    fit();
    const W = canvas.width, H = canvas.height;
    const live = running && analyser && !still;
    if (live) analyser.getByteFrequencyData(bins);
    const ink = inkOf(canvas);
    const img = ctx.createImageData(W, H);
    let moving = false;
    for (let x = 0; x < W; x++) {
      // columns spread over the bands on a log scale, closer to how we hear
      const b = Math.min(bins.length - 1, Math.floor(Math.pow(bins.length || 1, x / W)));
      const target = live && b >= 0 ? bins[b] / 255 : 0;
      levels[x] += (target - levels[x]) * (target > levels[x] ? 0.6 : 0.15);
      if (levels[x] > 0.01) moving = true;
      const v = Math.max(1 / H, 0.9 * levels[x]) * H;
      for (let y = 0; y < H; y++) {
        const fill = Math.min(1, Math.max(0, v - y)) * (1 - (0.6 * y) / H);
        if (fill > BAYER[(y & 3) * 4 + (x & 3)]) {
          const i = ((H - 1 - y) * W + x) * 4;
          img.data[i] = ink[0];
          img.data[i + 1] = ink[1];
          img.data[i + 2] = ink[2];
          img.data[i + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return moving;
  }

  function loop() {
    frame = 0;
    const moving = visible ? draw() : true;
    if (running || moving) frame = requestAnimationFrame(loop);
  }

  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => draw()) : null;
  if (canvas.parentElement) ro?.observe(canvas.parentElement);
  const io =
    typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([e]) => {
          visible = e.isIntersecting;
        })
      : null;
  io?.observe(canvas);
  // the ink is read as it draws; a paused player draws nothing, so a new color (a theme,
  // a CSS variable) would wait for the music: the 1ms color transition in styles.js says when
  const recolor = () => !frame && draw();
  canvas.addEventListener("transitionend", recolor);
  draw();

  return {
    available: true,
    connect(node) {
      analyser = node;
      bins = new Uint8Array(node.frequencyBinCount);
    },
    setRunning(on) {
      running = on;
      if (!frame) frame = requestAnimationFrame(loop);
    },
    resize(next) {
      Object.assign(size, next);
      draw();
    },
    redraw: draw,
    destroy() {
      cancelAnimationFrame(frame);
      ro?.disconnect();
      io?.disconnect();
      canvas.removeEventListener("transitionend", recolor);
    },
  };
}
