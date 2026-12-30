/* Realistic 3D Perspective Ocean Surface, Atmospheric Horizon Mist & Sky Reflection Shimmer */
(() => {
  const cv = document.getElementById("oceanHorizon");
  const horizonEl = document.querySelector(".hero-horizon");
  if (!cv || !horizonEl) return;
  const ctx = cv.getContext("2d");
  if (!ctx) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let W = 0, H = 0, dpr = 1, raf = 0, visible = true, running = !document.hidden;
  let nightMix = document.documentElement.dataset.theme === "dark" ? 1 : 0;

  // Deterministic pseudo-random wavelets arranged in 3D perspective depth rows
  const ROWS = 34;
  const wavelets = [];
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  for (let r = 0; r < ROWS; r++) {
    const z = r / (ROWS - 1); // 0 = far horizon, 1 = near foreground
    const persp = Math.pow(z, 1.75);
    const count = Math.round(28 - z * 14);
    for (let i = 0; i < count; i++) {
      wavelets.push({
        u: rnd(),
        z,
        persp,
        len: (0.018 + persp * 0.095) * (0.65 + rnd() * 0.75),
        spd: (0.005 + persp * 0.022) * (rnd() < 0.18 ? -0.6 : 1),
        ph: rnd() * Math.PI * 2,
        amp: 0.45 + rnd() * 0.55,
        glint: rnd()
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

    ctx.clearRect(0, 0, W, H);

    // Horizon line sits at ~44% of .hero-horizon height so the island rises prominently above water
    const hy = Math.round(H * 0.44);
    const seaH = H - hy;

    // 1. Atmospheric Horizon Haze (dissolves sky painting smoothly into distant ocean — eliminates 2D seam!)
    const hazeTop = hy - H * 0.44;
    const hazeG = ctx.createLinearGradient(0, hazeTop, 0, hy + seaH * 0.26);
    hazeG.addColorStop(0.0, rgba([255, 224, 178], [22, 46, 86], nm, 0.0));
    hazeG.addColorStop(0.55, rgba([255, 218, 166], [30, 58, 102], nm, 0.48));
    hazeG.addColorStop(0.80, rgba([255, 228, 184], [46, 82, 128], nm, 0.82));
    hazeG.addColorStop(1.0, rgba([188, 224, 238], [18, 62, 92], nm, 0.0));
    ctx.fillStyle = hazeG;
    ctx.fillRect(0, hazeTop, W, (hy + seaH * 0.26) - hazeTop);

    // 2. Optical Ocean Surface Base Gradient (reflects sky at horizon, deepens cleanly into #oceanCanvas below)
    const seaG = ctx.createLinearGradient(0, hy - 2, 0, H);
    seaG.addColorStop(0.0, rgba([244, 198, 146], [34, 68, 110], nm, 0.92));
    seaG.addColorStop(0.14, rgba([132, 186, 206], [22, 66, 102], nm, 0.95));
    seaG.addColorStop(0.42, rgba([68, 148, 178], [16, 58, 86], nm, 0.97));
    seaG.addColorStop(0.76, rgba([92, 178, 206], [14, 72, 102], nm, 0.98));
    seaG.addColorStop(1.0, rgba([182, 232, 246], [14, 78, 108], nm, 1.0));
    ctx.fillStyle = seaG;
    ctx.fillRect(0, hy - 2, W, seaH + 3);

    // 3. Soft Sky Color Reflection Column on the Water (warm sun reflection on right / starry golden reflection at night)
    const reflX = W * lerp(0.72, 0.82, nm);
    const reflW = W * 0.34;
    const reflG = ctx.createRadialGradient(reflX, hy + seaH * 0.14, 4, reflX, hy + seaH * 0.42, reflW);
    reflG.addColorStop(0.0, rgba([255, 232, 168], [255, 224, 132], nm, lerp(0.56, 0.42, nm)));
    reflG.addColorStop(0.42, rgba([255, 182, 112], [110, 178, 232], nm, lerp(0.24, 0.20, nm)));
    reflG.addColorStop(1.0, rgba([255, 180, 110], [40, 110, 160], nm, 0.0));
    ctx.fillStyle = reflG;
    ctx.fillRect(0, hy - 1, W, seaH + 2);

    // 4. 3D Perspective Wave Troughs & Specular Highlights (far = dense thin lines, near = broad soft swells)
    ctx.lineCap = "round";
    for (let i = 0; i < wavelets.length; i++) {
      const wv = wavelets[i];
      const y = hy + 2 + wv.persp * (seaH - 4);
      const u = ((wv.u + t * wv.spd) % 1 + 1) % 1;
      const x = u * (W + 160) - 80;
      const halfL = wv.len * W * 0.5;
      const shimmer = 0.5 + 0.5 * Math.sin(t * (2.2 + wv.z * 1.4) + wv.ph);

      // Distance from sun/moon reflection column boosts golden specular sparkle
      const distRefl = Math.abs(x - reflX) / (W * 0.32);
      const inGlint = Math.max(0, 1 - distRefl * distRefl);

      // Subtle dark wave trough underneath (adds real 3D ocean volume)
      const troughA = (0.08 + wv.persp * 0.16) * wv.amp;
      ctx.strokeStyle = rgba([18, 68, 98], [4, 18, 36], nm, troughA);
      ctx.lineWidth = 0.8 + wv.persp * 2.2;
      ctx.beginPath();
      ctx.moveTo(x - halfL, y + 1.2 + wv.persp * 1.4);
      ctx.quadraticCurveTo(x, y + 0.4, x + halfL, y + 1.2 + wv.persp * 1.4);
      ctx.stroke();

      // Bright sky-reflected crest highlight
      const crestBase = (0.14 + (1 - wv.persp) * 0.20 + shimmer * 0.22) * wv.amp;
      const crestA = Math.min(0.88, crestBase + inGlint * (0.34 + shimmer * 0.32));
      const warmMix = Math.min(1, inGlint * 0.9 + (1 - wv.persp) * 0.35);
      const dCol = [lerp(222, 255, warmMix), lerp(244, 232, warmMix), lerp(255, 174, warmMix)];
      const nCol = [lerp(132, 255, warmMix), lerp(214, 224, warmMix), lerp(248, 140, warmMix)];
      ctx.strokeStyle = rgba(dCol, nCol, nm, crestA);
      ctx.lineWidth = 0.7 + wv.persp * 1.65;
      ctx.beginPath();
      ctx.moveTo(x - halfL * 0.92, y);
      ctx.quadraticCurveTo(x, y - 0.6 - wv.persp * 0.9, x + halfL * 0.92, y);
      ctx.stroke();
    }

    // 5. Crisp Distant Horizon Rim Glow (subtle optical silver-gold line where sky meets sea)
    const rimG = ctx.createLinearGradient(0, hy - 2, 0, hy + 4);
    rimG.addColorStop(0, rgba([255, 238, 200], [160, 210, 245], nm, 0.0));
    rimG.addColorStop(0.5, rgba([255, 244, 214], [190, 226, 255], nm, lerp(0.52, 0.30, nm)));
    rimG.addColorStop(1, rgba([255, 238, 200], [160, 210, 245], nm, 0.0));
    ctx.fillStyle = rimG;
    ctx.fillRect(0, hy - 2, W, 6);

    // 6. Gentle Shoreline Foam Swash right along the bottom edge of the left sandy island (never covers the island!)
    const islLeft = W > 860 ? Math.max(-8, W * 0.5 - 570) : -10;
    const islW = W > 860 ? 410 : (W > 720 ? 310 : 254);
    const foamY = H - 14 + Math.sin(t * 1.45) * 2.2;
    const foamG = ctx.createLinearGradient(islLeft, foamY, islLeft + islW, foamY);
    foamG.addColorStop(0.0, rgba([255, 255, 255], [186, 236, 252], nm, 0.0));
    foamG.addColorStop(0.18, rgba([255, 252, 245], [196, 240, 255], nm, lerp(0.46, 0.28, nm)));
    foamG.addColorStop(0.75, rgba([255, 252, 245], [196, 240, 255], nm, lerp(0.42, 0.24, nm)));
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
