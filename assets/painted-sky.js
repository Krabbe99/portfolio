/* Realistic Real-Time Atmospheric Sky Engine
 * - Syncs Sun / Moon celestial arc & atmospheric palette with real local clock
 * - Dawn / Morning / Midday / Golden Hour Sunset / Twilight / Starry Night
 * - Photorealistic Sun bloom, real-phase Lunar disc with craters, twinkling stars & shooting stars
 * - Multi-layer volumetric drifting clouds lit by current Sun/Moon angle
 * - Occasional gliding seabird flocks in daytime / golden hour
 * - Exports window.__skyState so ocean-horizon.js reflects live sky & sun/moon glint
 */
(() => {
  const cv = document.getElementById("skyVanGogh");
  const heroEl = document.querySelector(".hero-shell");
  const skyEl = document.querySelector(".hero-sky");
  if (!cv || !heroEl) return;
  const ctx = cv.getContext("2d");
  if (!ctx) return;

  const motion = { matches: false, addEventListener() {} };
  let W = 0, H = 0, dpr = 1, raf = 0, visible = true, running = !document.hidden;
  let nightMix = document.documentElement.dataset.theme === "dark" ? 1 : 0;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpRGB = (c1, c2, t) => [
    lerp(c1[0], c2[0], t),
    lerp(c1[1], c2[1], t),
    lerp(c1[2], c2[2], t)
  ];
  const rgbStr = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;

  // Deterministic PRNG for stars, clouds & craters
  let seed = 42071;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // Starfield (155 realistic stars with magnitude & spectral color temperature)
  const stars = Array.from({ length: 155 }, () => {
    const temp = rnd();
    const col = temp < 0.22 ? [196, 224, 255] : temp < 0.78 ? [246, 250, 255] : [255, 232, 196];
    return {
      x: rnd(),
      y: Math.pow(rnd(), 1.35) * 0.76,
      r: 0.45 + Math.pow(rnd(), 3.2) * 1.65,
      a: 0.28 + rnd() * 0.72,
      tw: 1.1 + rnd() * 2.8,
      ph: rnd() * Math.PI * 2,
      col
    };
  });

  // Lunar maria / crater features (normalized to moon radius)
  const craters = [
    { x: -0.26, y: -0.22, r: 0.26, a: 0.14 },
    { x:  0.14, y: -0.18, r: 0.22, a: 0.11 },
    { x: -0.12, y:  0.14, r: 0.30, a: 0.12 },
    { x:  0.28, y:  0.18, r: 0.18, a: 0.10 },
    { x: -0.38, y:  0.08, r: 0.14, a: 0.13 },
    { x:  0.02, y: -0.40, r: 0.15, a: 0.09 },
    { x:  0.34, y: -0.32, r: 0.11, a: 0.08 },
    { x: -0.04, y:  0.38, r: 0.16, a: 0.09 }
  ];

  // Multi-layer volumetric cumulus & cirrus clouds
  const clouds = [];
  const cloudLayers = [
    { count: 5, yMin: 0.06, yMax: 0.24, scMin: 0.65, scMax: 1.05, spd: 0.0058, depth: 0.28, puffs: 7 }, // High wispy
    { count: 6, yMin: 0.14, yMax: 0.42, scMin: 0.90, scMax: 1.45, spd: 0.0112, depth: 0.62, puffs: 9 }, // Mid cumulus
    { count: 4, yMin: 0.26, yMax: 0.56, scMin: 1.15, scMax: 1.75, spd: 0.0175, depth: 0.95, puffs: 10 } // Near lush
  ];
  for (const L of cloudLayers) {
    for (let i = 0; i < L.count; i++) {
      const puffs = [];
      const baseW = 110 + rnd() * 90;
      for (let p = 0; p < L.puffs; p++) {
        const u = (p / (L.puffs - 1)) * 2 - 1; // -1..1
        const arch = Math.cos(u * Math.PI * 0.5);
        puffs.push({
          ox: u * baseW * 0.52 + (rnd() - 0.5) * 16,
          oy: -arch * (18 + rnd() * 18) + (rnd() - 0.5) * 7,
          rx: (24 + arch * 28 + rnd() * 12),
          ry: (15 + arch * 18 + rnd() * 8)
        });
      }
      clouds.push({
        x: (i / L.count) + (rnd() - 0.5) * 0.18,
        y: lerp(L.yMin, L.yMax, rnd()),
        scale: lerp(L.scMin, L.scMax, rnd()),
        spd: L.spd * (0.8 + rnd() * 0.4),
        depth: L.depth,
        alpha: 0.55 + L.depth * 0.35,
        puffs
      });
    }
  }

  // Occasional realistic gliding seabird flocks
  let birds = [];
  let nextFlockAt = 3.5; // First flock appears shortly after load!
  function spawnFlock(t) {
    const dir = rnd() < 0.65 ? 1 : -1;
    const count = 2 + Math.floor(rnd() * 4); // 2-5 birds
    const baseY = 0.14 + rnd() * 0.30;
    const baseSpd = (0.024 + rnd() * 0.014) * dir;
    const startX = dir > 0 ? -0.06 : 1.06;
    const flock = [];
    for (let i = 0; i < count; i++) {
      flock.push({
        x: startX - dir * (i * 0.026 + rnd() * 0.015),
        y: baseY + (i % 2 === 0 ? -1 : 1) * (i * 0.014 + rnd() * 0.008),
        dir,
        spd: baseSpd * (0.94 + rnd() * 0.12),
        size: (0.72 + rnd() * 0.44) * (1 - i * 0.06),
        flapSpd: 4.6 + rnd() * 1.6,
        ph: rnd() * Math.PI * 2,
        glideCycle: 3.5 + rnd() * 3.0
      });
    }
    birds = birds.concat(flock);
    nextFlockAt = t + 14 + rnd() * 12;
  }

  // Compute realistic lunar phase (0 = new, 0.5 = full, 1 = new) from current Date
  function getMoonPhase(now) {
    const synodic = 29.53058867;
    const knownNew = Date.UTC(2000, 0, 6, 18, 14, 0);
    const days = (now.getTime() - knownNew) / 86400000;
    return ((days % synodic) + synodic) % synodic / synodic;
  }

  // Real-time daytime sky palette keyframes (hour 5.5 -> 18.25)
  const dayKeyframes = [
    { h: 5.5,  zen: [34, 62, 118],  mid: [142, 116, 146], hor: [255, 168, 112], sun: [255, 178, 96],  glint: [255, 196, 128], clHi: [255, 224, 192], clSh: [148, 122, 148] }, // Dawn
    { h: 6.8,  zen: [42, 112, 192], mid: [118, 176, 228], hor: [252, 214, 172], sun: [255, 224, 152], glint: [255, 226, 170], clHi: [255, 246, 232], clSh: [164, 186, 212] }, // Early sunrise
    { h: 9.5,  zen: [26, 108, 196], mid: [86, 168, 235],  hor: [204, 236, 252], sun: [255, 248, 218], glint: [255, 244, 206], clHi: [255, 255, 255], clSh: [164, 196, 224] }, // Crisp morning
    { h: 12.5, zen: [18, 98, 188],  mid: [72, 160, 234],  hor: [198, 234, 252], sun: [255, 252, 232], glint: [255, 248, 218], clHi: [255, 255, 255], clSh: [158, 192, 222] }, // Bright midday
    { h: 15.8, zen: [30, 104, 186], mid: [96, 166, 226],  hor: [228, 232, 236], sun: [255, 238, 188], glint: [255, 232, 178], clHi: [255, 250, 242], clSh: [162, 184, 208] }, // Afternoon
    { h: 17.3, zen: [44, 84, 154],  mid: [182, 134, 132], hor: [255, 166, 98],  sun: [255, 176, 86],  glint: [255, 184, 110], clHi: [255, 220, 176], clSh: [148, 112, 128] }, // Golden hour
    { h: 18.25,zen: [24, 46, 98],   mid: [108, 76, 116],  hor: [236, 126, 86],  sun: [255, 132, 72],  glint: [248, 152, 104], clHi: [255, 186, 146], clSh: [96, 76, 108] }    // Sunset rim
  ];

  function sampleDayPalette(hour) {
    const h = clamp(hour, 5.5, 18.25);
    let i = 1;
    while (i < dayKeyframes.length - 1 && h > dayKeyframes[i].h) i++;
    const a = dayKeyframes[i - 1], b = dayKeyframes[i];
    const f = clamp((h - a.h) / Math.max(0.001, b.h - a.h), 0, 1);
    return {
      zen: lerpRGB(a.zen, b.zen, f),
      mid: lerpRGB(a.mid, b.mid, f),
      hor: lerpRGB(a.hor, b.hor, f),
      sun: lerpRGB(a.sun, b.sun, f),
      glint: lerpRGB(a.glint, b.glint, f),
      clHi: lerpRGB(a.clHi, b.clHi, f),
      clSh: lerpRGB(a.clSh, b.clSh, f)
    };
  }

  const nightPal = {
    zen: [4, 11, 28],
    mid: [10, 26, 58],
    hor: [22, 52, 92],
    moon: [232, 242, 255],
    glint: [188, 220, 252],
    clHi: [76, 104, 144],
    clSh: [14, 28, 52]
  };

  function getCelestialArc(hour, isNight) {
    // True sky arc synced to local time: East (left 16%) -> Zenith (center 50%) -> West (right 86%)
    // Positioned cleanly in the open upper sky band (15%-36% height) so it's never hidden behind cards or header
    let p;
    if (!isNight) {
      const dh = (hour >= 5.5 && hour <= 18.25) ? hour : 10.5;
      p = clamp((dh - 5.5) / (18.25 - 5.5), 0.04, 0.96);
    } else {
      let nh;
      if (hour >= 18.25) nh = hour - 18.25;
      else if (hour < 5.5) nh = hour + (24 - 18.25);
      else nh = 3.5;
      p = clamp(nh / 11.25, 0.08, 0.92);
    }
    const angle = (p - 0.5) * Math.PI * 0.86;
    const elev = Math.cos(angle);
    const nx = 0.50 + Math.sin(angle) * 0.36;
    const ny = 0.37 - elev * 0.22; // 0.15 at noon/midnight, 0.33 near sunrise/sunset — always in clear upper sky!
    return { nx, ny, elev, p };
  }

  function drawCloud(c, t, pal, bodyX, bodyY, nm) {
    const cx = (((c.x + t * c.spd) % 1.32) + 1.32) % 1.32 - 0.16;
    const px = cx * W;
    const py = c.y * H + Math.sin(t * 0.42 + c.x * 7.5) * (2.5 + c.depth * 2.5);
    const sc = c.scale * (W < 720 ? 0.68 : 1.0);

    const dx = bodyX - px;
    const dy = bodyY - py;
    const dist = Math.hypot(dx, dy) || 1;
    const lx = (dx / dist) * 10 * sc;
    const ly = (dy / dist) * 6 * sc;
    const proximity = clamp(1 - dist / (W * 0.55), 0, 1);

    ctx.save();
    ctx.translate(px, py);

    for (const pf of c.puffs) {
      const rx = pf.rx * sc, ry = pf.ry * sc;
      const gx = pf.ox * sc - lx * 0.25;
      const gy = pf.oy * sc + ry * 0.22;
      const g = ctx.createRadialGradient(gx, gy - ry * 0.3, rx * 0.12, gx, gy, rx * 1.15);
      const aBase = c.alpha * lerp(0.50, 0.26, nm);
      g.addColorStop(0, rgbStr(pal.clSh, aBase * 0.82));
      g.addColorStop(0.65, rgbStr(pal.clSh, aBase * 0.40));
      g.addColorStop(1, rgbStr(pal.clSh, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(gx, gy, rx * 1.1, ry * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pf of c.puffs) {
      const rx = pf.rx * sc, ry = pf.ry * sc;
      const gx = pf.ox * sc + lx * 0.22;
      const gy = pf.oy * sc + ly * 0.16;
      const g = ctx.createRadialGradient(gx + lx * 0.2, gy - ry * 0.32, rx * 0.08, gx, gy, rx * 1.05);
      const aHi = c.alpha * lerp(0.80, 0.32, nm) * (1 + proximity * 0.22);
      g.addColorStop(0, rgbStr(pal.clHi, Math.min(0.92, aHi)));
      g.addColorStop(0.58, rgbStr(pal.clHi, Math.min(0.72, aHi * 0.50)));
      g.addColorStop(1, rgbStr(pal.clHi, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(gx, gy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawBird(b, t, nm) {
    const px = b.x * W;
    const py = b.y * H + Math.sin(t * 1.4 + b.ph) * 4;
    const s = b.size * (W < 720 ? 9 : 12.5);
    const cyc = (t + b.ph) % b.glideCycle;
    const flapping = cyc < b.glideCycle * 0.58;
    const wing = flapping ? Math.sin(t * b.flapSpd + b.ph) : 0.18 * Math.sin(t * 1.5 + b.ph);
    const wingY = -wing * s * 0.62;
    const tipY = wingY + (flapping ? -wing * s * 0.32 : -s * 0.12);

    ctx.save();
    ctx.translate(px, py);
    ctx.scale(b.dir, 1);
    const a = (1 - nm * 0.72) * 0.72;
    ctx.strokeStyle = `rgba(${lerp(32, 180, nm) | 0},${lerp(52, 205, nm) | 0},${lerp(78, 235, nm) | 0},${a.toFixed(3)})`;
    ctx.lineWidth = Math.max(1.25, s * 0.13);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-s * 1.15, tipY * 0.9);
    ctx.quadraticCurveTo(-s * 0.55, wingY - s * 0.18, 0, 0);
    ctx.quadraticCurveTo(s * 0.52, wingY - s * 0.22, s * 1.05, tipY);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, s * 0.22, s * 0.08, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSun(sx, sy, sunRGB, elev, alpha, t) {
    if (alpha <= 0.01) return;
    const r = W < 720 ? 25 : 35;
    ctx.save();
    ctx.globalAlpha = alpha;

    // Subtle rotating crepuscular sunbeams
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(t * 0.035);
    const raysN = 12;
    for (let i = 0; i < raysN; i++) {
      const ang = (i / raysN) * Math.PI * 2;
      const len = r * (3.6 + (i % 2) * 1.4);
      const rg = ctx.createLinearGradient(0, 0, Math.cos(ang) * len, Math.sin(ang) * len);
      rg.addColorStop(0, "rgba(255, 240, 172, 0.26)");
      rg.addColorStop(0.55, "rgba(255, 224, 130, 0.08)");
      rg.addColorStop(1, "rgba(255, 210, 110, 0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang - 0.07) * len, Math.sin(ang - 0.07) * len);
      ctx.lineTo(Math.cos(ang + 0.07) * len, Math.sin(ang + 0.07) * len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Wide warm golden atmospheric scattering bloom
    const outerR = r * (6.0 + (1 - elev) * 2.5);
    const gOut = ctx.createRadialGradient(sx, sy, r * 0.45, sx, sy, outerR);
    gOut.addColorStop(0, "rgba(255, 224, 118, 0.56)");
    gOut.addColorStop(0.26, "rgba(255, 198, 92, 0.24)");
    gOut.addColorStop(0.62, rgbStr(sunRGB, 0.07));
    gOut.addColorStop(1, rgbStr(sunRGB, 0));
    ctx.fillStyle = gOut;
    ctx.beginPath();
    ctx.arc(sx, sy, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Inner bright golden solar corona
    const gIn = ctx.createRadialGradient(sx, sy, r * 0.25, sx, sy, r * 2.3);
    gIn.addColorStop(0, "rgba(255, 255, 244, 1)");
    gIn.addColorStop(0.45, "rgba(255, 226, 118, 0.84)");
    gIn.addColorStop(1, "rgba(255, 186, 72, 0)");
    ctx.fillStyle = gIn;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Crisp luminous golden-white solar disc
    const discG = ctx.createRadialGradient(sx - r * 0.12, sy - r * 0.12, 0, sx, sy, r);
    discG.addColorStop(0, "#ffffff");
    discG.addColorStop(0.62, "#fff5c2");
    discG.addColorStop(0.88, "#ffd45c");
    discG.addColorStop(1, "#ffae34");
    ctx.fillStyle = discG;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawMoon(mx, my, phase, alpha) {
    if (alpha <= 0.01) return;
    const r = W < 720 ? 24 : 33;
    ctx.save();
    ctx.globalAlpha = alpha;

    // Luminous silver-blue lunar atmospheric halo
    const halo = ctx.createRadialGradient(mx, my, r * 0.7, mx, my, r * 5.6);
    halo.addColorStop(0, "rgba(224, 240, 255, 0.44)");
    halo.addColorStop(0.32, "rgba(156, 202, 252, 0.18)");
    halo.addColorStop(1, "rgba(100, 150, 220, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, r * 5.6, 0, Math.PI * 2);
    ctx.fill();

    // Clipped lunar disc with realistic maria craters
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, Math.PI * 2);
    ctx.clip();

    const mG = ctx.createRadialGradient(mx - r * 0.28, my - r * 0.28, r * 0.1, mx, my, r * 1.1);
    mG.addColorStop(0, "#ffffff");
    mG.addColorStop(0.55, "#e6f0fc");
    mG.addColorStop(1, "#b4cbe6");
    ctx.fillStyle = mG;
    ctx.fillRect(mx - r, my - r, r * 2, r * 2);

    for (const cr of craters) {
      const cg = ctx.createRadialGradient(
        mx + cr.x * r, my + cr.y * r, 0,
        mx + cr.x * r, my + cr.y * r, cr.r * r
      );
      cg.addColorStop(0, `rgba(90,114,148,${(cr.a * 1.25).toFixed(3)})`);
      cg.addColorStop(1, "rgba(90,114,148,0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(mx + cr.x * r, my + cr.y * r, cr.r * r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Real-time lunar phase shadow (always keeps at least a crisp crescent visible)
    const adjPhase = Math.abs(phase - 0.5) > 0.44 ? 0.16 : phase;
    const illum = 0.5 * (1 - Math.cos(adjPhase * Math.PI * 2));
    if (illum < 0.96) {
      const waxing = adjPhase < 0.5;
      const offset = (waxing ? -1 : 1) * (0.38 + illum * 1.32) * r;
      ctx.fillStyle = "rgba(8, 20, 46, 0.86)";
      ctx.beginPath();
      ctx.arc(mx + offset, my - r * 0.08, r * 1.04, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 1.6);
    W = heroEl.clientWidth || innerWidth;
    H = heroEl.clientHeight || 680;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(performance.now());
  }

  let lastTs = 0;
  function draw(ts) {
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) * 0.001) : 0.016;
    lastTs = ts;
    const t = motion.matches ? 12.0 : ts * 0.001;

    const targetNight = document.documentElement.dataset.theme === "dark" ? 1 : 0;
    nightMix += (targetNight - nightMix) * (motion.matches ? 1 : 0.065);
    const nm = nightMix;

    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    const dayHour = (hour >= 5.5 && hour <= 18.25) ? hour : 10.5;
    const dp = sampleDayPalette(dayHour);

    const zen = lerpRGB(dp.zen, nightPal.zen, nm);
    const mid = lerpRGB(dp.mid, nightPal.mid, nm);
    const hor = lerpRGB(dp.hor, nightPal.hor, nm);
    const glint = lerpRGB(dp.glint, nightPal.glint, nm);
    const clPal = {
      clHi: lerpRGB(dp.clHi, nightPal.clHi, nm),
      clSh: lerpRGB(dp.clSh, nightPal.clSh, nm)
    };

    // 1. Physical Sky Atmospheric Gradient
    const skyG = ctx.createLinearGradient(0, 0, 0, H);
    skyG.addColorStop(0.0, rgbStr(zen));
    skyG.addColorStop(0.46, rgbStr(mid));
    skyG.addColorStop(0.84, rgbStr(hor));
    skyG.addColorStop(1.0, rgbStr(lerpRGB(hor, [216, 240, 252], (1 - nm) * 0.25)));
    ctx.fillStyle = skyG;
    ctx.fillRect(0, 0, W, H);

    // 2. Night Sky: Subtle Milky Way Haze + Realistic Twinkling Stars + Occasional Shooting Star
    if (nm > 0.08) {
      ctx.save();
      ctx.globalAlpha = nm;

      // Delicate Milky Way band diagonal across upper sky
      ctx.save();
      ctx.translate(W * 0.52, H * 0.26);
      ctx.rotate(-0.32);
      const mw = ctx.createRadialGradient(0, 0, 10, 0, 0, W * 0.48);
      mw.addColorStop(0, "rgba(148, 192, 248, 0.085)");
      mw.addColorStop(0.45, "rgba(110, 154, 224, 0.038)");
      mw.addColorStop(1, "rgba(60, 100, 180, 0)");
      ctx.scale(1.6, 0.34);
      ctx.fillStyle = mw;
      ctx.beginPath();
      ctx.arc(0, 0, W * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Twinkling stars
      for (const st of stars) {
        const tw = 0.55 + 0.45 * Math.sin(t * st.tw + st.ph);
        const a = st.a * tw * nm;
        const sx = st.x * W, sy = st.y * H;
        ctx.fillStyle = rgbStr(st.col, a);
        ctx.beginPath();
        ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
        ctx.fill();
        if (st.r > 1.45 && tw > 0.78) {
          ctx.fillStyle = rgbStr(st.col, a * 0.28);
          ctx.beginPath();
          ctx.arc(sx, sy, st.r * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Delicate shooting star every ~11s
      if (!motion.matches) {
        const cyc = t % 11.5;
        if (cyc < 0.95) {
          const p = cyc / 0.95;
          const x0 = W * 0.22 + p * W * 0.38;
          const y0 = H * 0.08 + p * H * 0.14;
          const len = W * 0.095;
          const sg = ctx.createLinearGradient(x0, y0, x0 - len, y0 - len * 0.36);
          const fa = Math.sin(p * Math.PI) * nm * 0.85;
          sg.addColorStop(0, `rgba(240,248,255,${fa.toFixed(3)})`);
          sg.addColorStop(1, "rgba(180,220,255,0)");
          ctx.strokeStyle = sg;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 - len, y0 - len * 0.36);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 3. True Celestial Positions (Sun & Moon synced with real local time)
    const sunArc = getCelestialArc(hour, false);
    const moonArc = getCelestialArc(hour, true);
    const sunX = sunArc.nx * W, sunY = sunArc.ny * H;
    const moonX = moonArc.nx * W, moonY = moonArc.ny * H;

    // Warm horizon glow under the sun
    if (nm < 0.96) {
      const hg = ctx.createRadialGradient(sunX, H * 0.86, 10, sunX, H * 0.86, W * 0.52);
      hg.addColorStop(0, rgbStr(dp.sun, (1 - nm) * 0.28));
      hg.addColorStop(1, rgbStr(dp.sun, 0));
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, W, H);
    }

    // 4. High & Mid Clouds (behind Sun/Moon so celestial bodies shine unobstructed)
    const activeX = lerp(sunX, moonX, nm);
    const activeY = lerp(sunY, moonY, nm);
    for (const c of clouds) {
      if (c.depth < 0.85) drawCloud(c, t, clPal, activeX, activeY, nm);
    }

    // 5. Photorealistic Sun & Real-Phase Moon
    drawSun(sunX, sunY, dp.sun, sunArc.elev, clamp(1 - nm * 1.25, 0, 1), t);
    drawMoon(moonX, moonY, getMoonPhase(now), clamp((nm - 0.12) * 1.2, 0, 1));

    // 6. Subtle Near Wispy Clouds (soft translucent foreground parallax)
    ctx.save();
    ctx.globalAlpha = 0.65;
    for (const c of clouds) {
      if (c.depth >= 0.85) drawCloud(c, t, clPal, activeX, activeY, nm);
    }
    ctx.restore();

    // 7. Occasional Realistic Seabirds Gliding Across the Sky (Daytime / Golden Hour)
    if (!motion.matches && nm < 0.65) {
      if (t >= nextFlockAt) spawnFlock(t);
      for (let i = birds.length - 1; i >= 0; i--) {
        const b = birds[i];
        b.x += b.spd * dt;
        drawBird(b, t, nm);
        if ((b.dir > 0 && b.x > 1.12) || (b.dir < 0 && b.x < -0.12)) {
          birds.splice(i, 1);
        }
      }
    }

    // 8. Export live sky state for ocean-horizon.js reflection sync!
    window.__skyState = {
      horizonRGB: hor,
      zenithRGB: zen,
      glintRGB: glint,
      bodyXNorm: lerp(sunArc.nx, moonArc.nx, nm),
      nightMix: nm
    };

    if (skyEl && !skyEl.classList.contains("vg-webgl-on")) {
      skyEl.classList.add("vg-webgl-on");
    }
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

  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start(); }, { threshold: 0 }).observe(heroEl);
  new MutationObserver(() => { if (motion.matches) draw(performance.now()); else start(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  document.addEventListener("visibilitychange", () => { running = !document.hidden; if (running) { lastTs = 0; start(); } });
  motion.addEventListener("change", start);
  new ResizeObserver(resize).observe(heroEl);
  resize();
  start();
})();
