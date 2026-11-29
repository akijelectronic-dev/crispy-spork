/* Sadia AI – "ring-sphere" globe: counter-rotating rings of pulsing glow-beads around a nested core,
   standing on an animated sonar-dial platform. API: AV.init(el), AV.set(mode), AV.mood(name), AV.say(), AV.hook, AV.debug() */
window.AV = (() => {
  const RN = 30, ROWS = [];
  for (let r = 0; r < RN; r++) {
    const lat = -Math.PI / 2 + Math.PI * (r + 0.5) / RN, cl = Math.cos(lat);
    ROWS.push({ lat, cl, sl: Math.sin(lat), m: Math.max(5, Math.round(82 * cl)), dir: r % 2 ? 1 : -1, sp: 0.18 + 0.32 * Math.abs(Math.sin(r * 0.9 + 0.5)), ph: Math.random() * 6.28 });
  }
  const CN = 380, CORE = [];
  for (let i = 0; i < CN; i++) { const k = (i + 0.5) / CN, ph = Math.acos(1 - 2 * k), th = Math.PI * (1 + Math.sqrt(5)) * i; CORE.push([Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)]); }
  const MAXP = ROWS.reduce((s, r) => s + r.m, 0) + CN + 8;
  const SX = new Float32Array(MAXP), SY = new Float32Array(MAXP), SR = new Float32Array(MAXP), SB = new Uint8Array(MAXP), ORD = new Uint16Array(MAXP), CNT = new Uint16Array(49);
  const STARS = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random() * 1.1, p: Math.random() * 6.28, c: Math.random() < 0.3 ? [255, 190, 150] : Math.random() < 0.5 ? [150, 190, 255] : [255, 255, 255] }));
  const RINGS = [
    { a: 1.95, b: 0.5, rot: -0.3, ci: 0.0, sp: 0.16, ph: 3.3, orb: [255, 150, 70], os: 7 },
    { a: 1.78, b: 0.4, rot: -0.16, ci: 0.78, sp: -0.12, ph: 0.9, orb: [205, 95, 255], os: 6 },
    { a: 1.5, b: 0.62, rot: -0.46, ci: 0.25, sp: 0.1, ph: 2.1, orb: [90, 165, 255], os: 4.5 }
  ];
  const MOODS = {
    calm: [[30, 230, 255], [60, 140, 255], [150, 90, 255], [255, 80, 215], [255, 165, 80]],
    happy: [[255, 230, 120], [255, 190, 90], [255, 130, 150], [255, 90, 200], [255, 160, 70]],
    sad: [[110, 170, 255], [80, 120, 240], [100, 90, 220], [150, 110, 230], [90, 200, 230]],
    curious: [[60, 255, 190], [40, 220, 255], [90, 160, 255], [170, 255, 120], [60, 255, 230]],
    angry: [[255, 110, 90], [255, 70, 80], [255, 150, 60], [255, 60, 150], [255, 200, 80]],
    shy: [[255, 160, 220], [255, 120, 200], [200, 110, 255], [255, 190, 170], [255, 140, 230]],
    laugh: [[255, 235, 120], [255, 170, 80], [255, 110, 170], [255, 230, 100], [255, 150, 60]],
    excited: [[255, 120, 200], [255, 200, 60], [60, 230, 255], [255, 80, 150], [255, 220, 90]],
    worried: [[140, 170, 210], [100, 120, 180], [120, 100, 190], [170, 150, 200], [110, 190, 200]],
    sigma: [[175, 195, 225], [95, 115, 155], [45, 65, 120], [225, 175, 75], [255, 215, 120]]
  };
  let pal = MOODS.calm.map(c => c.slice()), goal = MOODS.calm;
  let cv, cx, W = 360, H = 420, D = 1, mode = 'idle', t = 0, amp = 0, rot = 0, spin = 0.07, shrink = 1, run = false, frames = 0, lastErr = '';
  const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const colAt = u => { u = clamp(u, 0, 0.9999) * 4; const i = Math.floor(u), f = u - i, a = pal[i], b = pal[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
  const rgba = (c, a) => 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (+a.toFixed(3)) + ')';
  const lite = (c, k) => [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k];
  function size() {
    if (!cv) return; const r = cv.parentElement.getBoundingClientRect(); D = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(160, Math.round(r.width) || 360); H = Math.max(200, Math.round(r.height) || 420);
    cv.width = Math.round(W * D); cv.height = Math.round(H * D); cv.style.width = W + 'px'; cv.style.height = H + 'px'; cx.setTransform(D, 0, 0, D, 0, 0);
  }
  function ringPt(g, R, c, cy, th) { const ca = Math.cos(g.rot), sa = Math.sin(g.rot), ex = g.a * R * Math.cos(th), ey = g.b * R * Math.sin(th); return [c + ex * ca - ey * sa, cy + ex * sa + ey * ca]; }
  function ringPass(front, R, c, cy) {
    RINGS.forEach(g => {
      const col = lite(colAt(g.ci), 0.35); const from = front ? 0 : Math.PI, to = from + Math.PI;
      for (const [lw, al, wh] of [[5, 0.07, 0], [2.2, 0.22, 0], [1, front ? 0.95 : 0.6, 0.5]]) {
        cx.strokeStyle = rgba(wh ? lite(col, wh) : col, al); cx.lineWidth = lw; cx.beginPath();
        for (let k = 0; k <= 48; k++) { const p = ringPt(g, R, c, cy, from + (to - from) * k / 48); k ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1]); }
        cx.stroke();
      }
      const th = (t * g.sp * (1 + amp * 3) + g.ph) % 6.2832, th2 = th < 0 ? th + 6.2832 : th;
      if ((Math.sin(th2) > 0) === front) {
        const p = ringPt(g, R, c, cy, th2), rr = g.os * (R / 100) * 2.4, gr = cx.createRadialGradient(p[0], p[1], 0, p[0], p[1], rr);
        gr.addColorStop(0, rgba(lite(g.orb, 0.6), 1)); gr.addColorStop(0.25, rgba(g.orb, 0.8)); gr.addColorStop(1, rgba(g.orb, 0));
        cx.fillStyle = gr; cx.fillRect(p[0] - rr, p[1] - rr, rr * 2, rr * 2);
      }
    });
  }
  
  function platform(c, py, R, sc) {
    const ry = 0.14, col = u => colAt(u);
    // soft light cone from the platform up to the globe
    for (let k = 0; k < 4; k++) {
      const wb = R * (1.05 - k * 0.1), wt = R * (0.62 - k * 0.07), cone = cx.createLinearGradient(0, py, 0, py - R * 1.9);
      cone.addColorStop(0, rgba(col(0.2), (0.07 + amp * 0.07))); cone.addColorStop(1, rgba(col(0.5), 0));
      cx.fillStyle = cone; cx.beginPath(); cx.moveTo(c - wb, py); cx.lineTo(c - wt, py - R * 1.9); cx.lineTo(c + wt, py - R * 1.9); cx.lineTo(c + wb, py); cx.closePath(); cx.fill();
    }
    // base glow
    cx.save(); cx.translate(c, py); cx.scale(1, ry);
    const g = cx.createRadialGradient(0, 0, 0, 0, 0, R * 2.2); g.addColorStop(0, rgba(col(0.15), 0.55 + amp * 0.3)); g.addColorStop(0.5, rgba(col(0.6), 0.2)); g.addColorStop(1, rgba(col(0.7), 0));
    cx.fillStyle = g; cx.fillRect(-R * 2.3, -R * 2.3, R * 4.6, R * 4.6); cx.restore();
    const E = (rx, a0, a1) => { cx.beginPath(); cx.ellipse(c, py, rx, rx * ry, 0, a0 === undefined ? 0 : a0, a1 === undefined ? 6.2832 : a1); };
    const spd = mode === 'think' ? 3 : mode === 'talk' ? 1.6 : mode === 'listen' ? 0.7 : 1;
    // expanding (or, while listening, contracting) sonar ripples
    for (let k = 0; k < 4; k++) {
      let p = ((t * (0.22 + amp * 0.5) * spd + k / 4) % 1); if (mode === 'listen') p = 1 - p;
      cx.strokeStyle = rgba(col(0.25 + p * 0.5), 0.5 * Math.pow(1 - Math.abs(mode === 'listen' ? 1 - p : p), 1.6) * (0.6 + amp * 1.3)); cx.lineWidth = 1.3; E(R * (0.6 + p * 1.7)); cx.stroke();
    }
    // inner bright ring that breathes
    cx.strokeStyle = rgba(lite(col(0.05), 0.55), 0.95); cx.lineWidth = 2.6 + amp * 3; E(R * (0.86 + amp * 0.08 * Math.sin(t * 6))); cx.stroke();
    // rotating segmented arcs
    cx.lineCap = 'round'; cx.lineWidth = 3.2;
    for (let s = 0; s < 3; s++) { const a0 = t * 0.9 * spd + s * 2.0944; cx.strokeStyle = rgba(lite(col(0.1 + s * 0.12), 0.35), 0.9); E(R * 1.02, a0, a0 + 0.95); cx.stroke(); }
    // dashed ring (runs one way)
    cx.lineWidth = 1.6; cx.setLineDash([7 * sc, 11 * sc]); cx.lineDashOffset = -t * 22 * spd; cx.strokeStyle = rgba(col(0.45), 0.6); E(R * 1.3); cx.stroke();
    // dotted ring (runs the other way)
    cx.lineWidth = 2.4; cx.setLineDash([0.5, 9 * sc]); cx.lineDashOffset = t * 16 * spd; cx.strokeStyle = rgba(lite(col(0.7), 0.3), 0.75); E(R * 1.68); cx.stroke();
    cx.setLineDash([]); cx.lineCap = 'butt';
    // dial ticks on the outer edge
    cx.strokeStyle = rgba(col(0.55), 0.38); cx.lineWidth = 1.2; cx.beginPath();
    for (let k = 0; k < 72; k++) {
      const th = k * 6.2832 / 72 + t * 0.12 * spd, len = (k % 6 === 0 ? 13 : k % 3 === 0 ? 8 : 4) * sc, rx = R * 2.06;
      cx.moveTo(c + rx * Math.cos(th), py + rx * ry * Math.sin(th)); cx.lineTo(c + (rx + len) * Math.cos(th), py + (rx + len) * ry * Math.sin(th));
    }
    cx.stroke();
    // satellites gliding on the rings
    [[1.3, 0.9, [255, 170, 80]], [1.68, -0.6, [120, 210, 255]], [2.06, 0.4, [255, 110, 200]]].forEach(([k, sp2, cc], i) => {
      const th = t * sp2 * spd + i * 2.1, x = c + R * k * Math.cos(th), y = py + R * k * ry * Math.sin(th), rr = (6 + amp * 6) * sc, gr = cx.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, rgba(lite(cc, 0.7), 1)); gr.addColorStop(0.3, rgba(cc, 0.8)); gr.addColorStop(1, rgba(cc, 0)); cx.fillStyle = gr; cx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    });
  }
  function draw() {
    t += 0.01; rot += 0.016 * spin * 0.5;
    const h = typeof api.hook === 'function' ? +api.hook() || 0 : 0;
    const g = mode === 'talk' ? Math.max(0.1, h) : mode === 'listen' ? 0.2 + 0.08 * Math.sin(t * 3) : mode === 'think' ? 0.12 : 0.04 + 0.02 * Math.sin(t * 1.4);
    amp = lerp(amp, g, 0.18); spin = lerp(spin, mode === 'think' ? 3 : mode === 'talk' ? 1.5 : mode === 'listen' ? 0.7 : 1, 0.04); shrink = lerp(shrink, mode === 'think' ? 0.93 : 1, 0.05);
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) pal[i][k] = lerp(pal[i][k], goal[i][k], 0.05);
    const c = W / 2, cy = H * 0.47, R = Math.min(W * 0.255, H * 0.29) * shrink, cY = Math.cos(rot), sY = Math.sin(rot), tilt = 0.3, ct = Math.cos(tilt), st = Math.sin(tilt), sc = R / 105;
    cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, W, H); cx.globalCompositeOperation = 'lighter';
    for (const s of STARS) { const a = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.8 + s.p)); cx.fillStyle = rgba(s.c, a); cx.beginPath(); cx.arc(s.x * W, s.y * H, s.s, 0, 6.2832); cx.fill(); }
    let gr = cx.createRadialGradient(c, cy, R * 0.3, c, cy, R * 1.9); gr.addColorStop(0, rgba(colAt(0.25), 0.2 + amp * 0.25)); gr.addColorStop(0.6, rgba(colAt(0.7), 0.07)); gr.addColorStop(1, rgba(colAt(0.7), 0)); cx.fillStyle = gr; cx.fillRect(0, 0, W, H);
    const py = cy + R * 1.24;
    platform(c, py, R, sc);
    ringPass(false, R, c, cy);
    // glowing nucleus
    const nr = R * (0.5 + amp * 0.12 + 0.03 * Math.sin(t * 2));
    gr = cx.createRadialGradient(c, cy, 0, c, cy, nr); gr.addColorStop(0, rgba(lite(colAt(0.1), 0.7), 0.38 + amp * 0.3)); gr.addColorStop(0.45, rgba(colAt(0.45), 0.22)); gr.addColorStop(1, rgba(colAt(0.6), 0)); cx.fillStyle = gr; cx.fillRect(c - nr, cy - nr, nr * 2, nr * 2);
    // --- project the beads ---
    let n = 0; const sw = (t * 0.12) % 1, spinK = mode === 'think' ? 3 : mode === 'talk' ? 1.4 : mode === 'listen' ? 0.6 : 1;
    for (let r = 0; r < RN; r++) {
      const row = ROWS[r], band = row.lat / Math.PI + 0.5, sweep = Math.exp(-Math.pow(band - sw, 2) * 90), eq = Math.abs(row.lat) < 0.09 ? 1 : 0;
      const breathe = 1 + amp * 0.14 * Math.sin(t * 5 + r * 0.7) + 0.012 * Math.sin(t * 0.9 + r);
      for (let k = 0; k < row.m; k++) {
        const th = row.ph + k * (6.2832 / row.m) + t * row.sp * row.dir * spinK;
        const x0 = row.cl * Math.cos(th) * breathe, z0 = row.cl * Math.sin(th) * breathe, y0 = row.sl * breathe;
        const xr = (x0 * cY + z0 * sY) * R, zr = (-x0 * sY + z0 * cY) * R, y1 = y0 * R, yr = y1 * ct - zr * st, zz = y1 * st + zr * ct;
        const pp = 1 / (1 - zz / (R * 6)), dep = clamp((zz / R + 1) / 2, 0, 1);
        const pulse = 0.5 + 0.5 * Math.sin(k * 6.2832 / row.m * 3 - t * 1.5 + r * 0.55);
        const u = 0.5 + 0.38 * (xr / R) + 0.25 * (yr / R) + 0.12 * Math.sin(t * 0.4 + r * 0.35);
        SX[n] = c + xr * pp; SY[n] = cy + yr * pp;
        SR[n] = (0.5 + 1.05 * pulse * (0.6 + 0.4 * dep)) * sc * (0.75 + 0.5 * dep) * (1 + 0.5 * sweep + 0.25 * eq) * pp;
        SB[n] = Math.round(clamp(u, 0, 1) * 15) * 3 + (sweep > 0.55 || eq ? 2 : dep < 0.3 ? 0 : dep < 0.62 ? 1 : 2); n++;
      }
    }
    for (let i = 0; i < CN; i++) {
      const p = CORE[i], x0 = p[0], z0 = p[2], cc = Math.cos(-rot * 1.7), ss = Math.sin(-rot * 1.7);
      const xr = (x0 * cc + z0 * ss) * R * 0.5, zr = (-x0 * ss + z0 * cc) * R * 0.5, y1 = p[1] * R * 0.5, yr = y1 * ct - zr * st, zz = y1 * st + zr * ct;
      const dep = clamp((zz / (R * 0.5) + 1) / 2, 0, 1), u = 0.15 + 0.4 * (xr / R) + 0.2 * (yr / R) + 0.3;
      SX[n] = c + xr; SY[n] = cy + yr; SR[n] = (0.55 + 0.6 * dep) * sc; SB[n] = Math.round(clamp(u, 0, 1) * 15) * 3 + (dep < 0.4 ? 0 : 1); n++;
    }
    CNT.fill(0); for (let i = 0; i < n; i++) CNT[SB[i] + 1]++; for (let b = 0; b < 48; b++) CNT[b + 1] += CNT[b];
    const fill = CNT.slice(0, 48); for (let i = 0; i < n; i++) ORD[fill[SB[i]]++] = i;
    const al = [0.24, 0.68, 0.95];
    for (let pass = 0; pass < 2; pass++) {
      for (let b = 0; b < 48; b++) {
        const s0 = CNT[b], s1 = CNT[b + 1], di = b % 3; if (s0 === s1 || (pass === 0 && di === 0)) continue;
        const col = colAt(((b / 3) | 0) / 15); cx.fillStyle = rgba(di === 2 ? lite(col, 0.18) : col, pass === 0 ? al[di] * 0.09 : al[di]); cx.beginPath();
        const m = pass === 0 ? 2.3 : 1;
        for (let k = s0; k < s1; k++) { const i = ORD[k], r = SR[i] * m; cx.moveTo(SX[i] + r, SY[i]); cx.arc(SX[i], SY[i], r, 0, 6.2832); }
        cx.fill();
      }
    }
    ringPass(true, R, c, cy);
  }
  function frame() { try { draw(); frames++; } catch (e) { lastErr = String(e.message || e); } requestAnimationFrame(frame); }
  const api = {
    hook: null,
    init(el) { el.innerHTML = ''; cv = document.createElement('canvas'); cv.style.display = 'block'; el.append(cv); cx = cv.getContext('2d'); size(); window.addEventListener('resize', size); if (!run) { run = true; requestAnimationFrame(frame); } },
    set(m) { mode = m || 'idle'; },
    mood(m) { goal = MOODS[m] || MOODS.calm; },
    say() {},
    debug() { try { const d = cx.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 148) if (d[i] > 0) n++; return 'ক্যানভাস ' + cv.width + '×' + cv.height + ', ফ্রেম ' + frames + ', পিক্সেল ' + n + (lastErr ? ', ত্রুটি: ' + lastErr : ''); } catch (e) { return 'debug ত্রুটি: ' + e.message; } }
  };
  return api;
})();
