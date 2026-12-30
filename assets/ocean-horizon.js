/* Realistic 3D Perspective Ocean Surface, Atmospheric Horizon Mist & Live Sky Reflection Shimmer */
(() => {
  const cv = document.getElementById("oceanHorizon");
  const horizonEl = document.querySelector(".hero-horizon");
  if (!cv || !horizonEl) return;
  const ctx = cv.getContext("2d");
  if (!ctx) return;

  const motion = { matches: false, addEventListener() {} };
  let W = 0, H = 0, dpr = 1, raf = 0, visible = true, running = !document.hidden;
  let nightMix = document.documentElement.dataset.theme === "dark" ? 1 : 0;

  const ROWS = 34;
  const wavelets = [];
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  for (let r = 0; r < ROWS; r++) {
    const z = r / (ROWS - 1);
    const persp = Math.pow(z, 1.75);
    const count = Math.round(28 - z * 14);
    for (let i = 0; i < count; i++) {
      wavelets.push({
        u: rnd(),
        z,
        persp,
        len: (0.018 + persp * 0.095) * (0.65 + rnd() * 0.75),
        spd: (0.012 + persp * 0.038) * (rnd() < 0.18 ? -0.65 : 1),
        ph: rnd() * Math.PI * 2,
        amp: 0.45 + rnd() * 0.55
      });
    }
  }

  function lerp(a, b, t) { return a + (b - a) * t; }
  function rgba(d, n, nm, a) {
    const r = (d[0] + (n[0] - d[0]) * nm) | 0;
    const g = (d[1] + (n[1] - d[1]) * nm) | 0;
    const b = (d[2] + (n[2] - d[2]) * nm) | 0;
    return `rgba(${r},${g},${b},${a.toFixed(3)})`;
  }
  function rgbA(c, a) {
    return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
  }

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 1.6);
    W = horizonEl.clientWidth || innerWidth;
    H = horizonEl.clientHeight || 148;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(performance.now());
  }

  function draw(ts) {
    const t = motion.matches ? 1.2 : ts * 0.001;
    const targetNight = document.documentElement.dataset.theme === "dark" ? 1 : 0;
    nightMix += (targetNight - nightMix) * 0.07;
    const nm = nightMix;

    // Pull live real-time sky colors & sun/moon X position from painted-sky.js
    const sky = window.__skyState || null;
    const horCol = sky ? sky.horizonRGB : [lerp(204, 22, nm), lerp(236, 52, nm), lerp(252, 92, nm)];
    const glintCol = sky ? sky.glintRGB : [lerp(255, 192, nm), lerp(244, 222, nm), lerp(206, 252, nm)];
    const reflX = W * (sky ? sky.bodyXNorm : lerp(0.58, 0.72, nm));

    ctx.clearRect(0, 0, W, H);

    const hy = Math.round(H * 0.44);
    const seaH = H - hy;

    // 1. Atmospheric Horizon Mist synced to real-time sky horizon color
    const hazeTop = hy - H * 0.44;
    const hazeG = ctx.createLinearGradient(0, hazeTop, 0, hy + seaH * 0.24);
    hazeG.addColorStop(0.0, rgbA(horCol, 0.0));
    hazeG.addColorStop(0.58, rgbA(horCol, 0.46));
    hazeG.addColorStop(0.82, rgbA(horCol, 0.84));
    hazeG.addColorStop(1.0, rgbA(horCol, 0.0));
    ctx.fillStyle = hazeG;
    ctx.fillRect(0, hazeTop, W, (hy + seaH * 0.24) - hazeTop);

    // 2. Optical Ocean Surface Base Gradient (reflects live sky at horizon, blends into #oceanCanvas below)
    const seaTopCol = [
      lerp(horCol[0], 68, 0.28),
      lerp(horCol[1], 148, 0.28),
      lerp(horCol[2], 188, 0.28)
    ];
    const seaG = ctx.createLinearGradient(0, hy - 2, 0, H);
    seaG.addColorStop(0.0, rgbA(seaTopCol, 0.92));
    seaG.addColorStop(0.16, rgba([92, 174, 212], [18, 62, 98], nm, 0.95));
    seaG.addColorStop(0.45, rgba([56, 146, 184], [14, 56, 86], nm, 0.97));
    seaG.addColorStop(0.78, rgba([108, 192, 222], [14, 70, 100], nm, 0.98));
    seaG.addColorStop(1.0, rgba([192, 234, 248], [14, 78, 108], nm, 1.0));
    ctx.fillStyle = seaG;
    ctx.fillRect(0, hy - 2, W, seaH + 3);

    // 3. Perspective Sun / Moon Glitter Path directly underneath the live Sun / Moon X position
    const topW = W * 0.06;
    const botW = W * 0.24;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(reflX - topW, hy - 1);
    ctx.lineTo(reflX + topW, hy - 1);
    ctx.lineTo(reflX + botW, H + 2);
    ctx.lineTo(reflX - botW, H + 2);
    ctx.closePath();
    const pathG = ctx.createLinearGradient(0, hy, 0, H);
    pathG.addColorStop(0.0, rgbA(glintCol, lerp(0.58, 0.44, nm)));
    pathG.addColorStop(0.45, rgbA(glintCol, lerp(0.28, 0.20, nm)));
    pathG.addColorStop(1.0, rgbA(glintCol, lerp(0.08, 0.05, nm)));
    ctx.fillStyle = pathG;
    ctx.fill();
    ctx.restore();

    // 4. 3D Perspective Wave Troughs & Specular Highlights (concentrated directly below Sun/Moon)
    ctx.lineCap = "round";
    for (let i = 0; i < wavelets.length; i++) {
      const wv = wavelets[i];
      const swell = Math.sin(t * (1.85 + wv.z * 1.2) + wv.ph + wv.u * 6.0) * (0.5 + wv.persp * 1.7);
      const y = hy + 2 + wv.persp * (seaH - 4) + swell;
      const u = ((wv.u + t * wv.spd) % 1 + 1) % 1;
      const x = u * (W + 160) - 80;
      const halfL = wv.len * W * 0.5;
      const shimmer = 0.5 + 0.5 * Math.sin(t * (2.2 + wv.z * 1.4) + wv.ph);

      // Perspective corridor width directly below the Sun/Moon (narrow at horizon, wider near viewer)
      const corridorW = W * lerp(0.08, 0.22, wv.persp);
      const distRefl = Math.abs(x - reflX) / corridorW;
      const inGlint = Math.exp(-distRefl * distRefl * 1.55);

      const troughA = (0.07 + wv.persp * 0.15) * wv.amp;
      ctx.strokeStyle = rgba([14, 68, 102], [4, 18, 36], nm, troughA);
      ctx.lineWidth = 0.8 + wv.persp * 2.1;
      ctx.beginPath();
      ctx.moveTo(x - halfL, y + 1.2 + wv.persp * 1.4);
      ctx.quadraticCurveTo(x, y + 0.4, x + halfL, y + 1.2 + wv.persp * 1.4);
      ctx.stroke();

      const crestBase = (0.10 + (1 - wv.persp) * 0.14 + shimmer * 0.14) * wv.amp;
      const crestA = Math.min(0.95, crestBase + inGlint * (0.52 + shimmer * 0.36));
      const warmMix = Math.min(1, inGlint * 1.05);
      const crestCol = [
        lerp(lerp(205, 118, nm), glintCol[0], warmMix),
        lerp(lerp(236, 198, nm), glintCol[1], warmMix),
        lerp(lerp(252, 242, nm), glintCol[2], warmMix)
      ];
      ctx.strokeStyle = rgbA(crestCol, crestA);
      ctx.lineWidth = 0.7 + wv.persp * 1.65 + inGlint * 0.65;
      ctx.beginPath();
      ctx.moveTo(x - halfL * 0.92, y);
      ctx.quadraticCurveTo(x, y - 0.6 - wv.persp * 0.9, x + halfL * 0.92, y);
      ctx.stroke();
    }

    // 5. Subtle Horizon Rim Glow
    const rimG = ctx.createLinearGradient(0, hy - 2, 0, hy + 4);
    rimG.addColorStop(0, rgbA(glintCol, 0.0));
    rimG.addColorStop(0.5, rgbA(glintCol, lerp(0.46, 0.26, nm)));
    rimG.addColorStop(1, rgbA(glintCol, 0.0));
    ctx.fillStyle = rimG;
    ctx.fillRect(0, hy - 2, W, 6);

    // 6. Gentle Shoreline Foam Swash along bottom edge of sandy island
    const islLeft = W > 860 ? Math.max(-8, W * 0.5 - 570) : -10;
    const islW = W > 860 ? 410 : (W > 720 ? 310 : 254);
    const foamY = H - 14 + Math.sin(t * 1.45) * 2.2;
    const foamG = ctx.createLinearGradient(islLeft, foamY, islLeft + islW, foamY);
    foamG.addColorStop(0.0, rgba([255, 255, 255], [186, 236, 252], nm, 0.0));
    foamG.addColorStop(0.18, rgba([255, 254, 250], [196, 240, 255], nm, lerp(0.50, 0.28, nm)));
    foamG.addColorStop(0.75, rgba([255, 254, 250], [196, 240, 255], nm, lerp(0.44, 0.24, nm)));
    foamG.addColorStop(1.0, rgba([255, 255, 255], [186, 236, 252], nm, 0.0));
    ctx.strokeStyle = foamG;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(islLeft + 10, foamY);
    ctx.quadraticCurveTo(islLeft + islW * 0.5, foamY - 3.5, islLeft + islW - 8, foamY + 1.5);
    ctx.stroke();

    horizonEl.classList.add("horizon-real-on");
  }

  function frame(ts) {
    if (!running || !visible || motion.matches) { raf = 0; return; }
    draw(ts);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (!raf && running && visible && !motion.matches) raf = requestAnimationFrame(frame);
    else if (motion.matches) draw(performance.now());
  }

  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start(); }, { threshold: 0 }).observe(horizonEl);
  new MutationObserver(() => { if (motion.matches) draw(performance.now()); else start(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  document.addEventListener("visibilitychange", () => { running = !document.hidden; if (running) start(); });
  motion.addEventListener("change", start);
  new ResizeObserver(resize).observe(horizonEl);
  resize();
  start();
})();
