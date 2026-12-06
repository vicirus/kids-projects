/* Puzzle piece matcher.
   Finds where a photographed loose piece belongs in a reference picture of the
   whole puzzle (a photo of the finished puzzle, or the box art), on a known
   rows x cols grid. Runs entirely in the browser, no server.

   How it works:
   1. Find the piece in its photo: it sits on a plain background, so pixels that
      differ from the border colour are "piece". Keep the biggest blob, fill holes.
   2. Its area is about one grid cell, so the area gives the scale. The deepest
      point inside the blob (furthest from any edge) is the middle of the piece.
   3. Take a disc of colours around that middle and slide it over each grid cell
      of the reference, at every rotation, scoring with normalised correlation
      (so lighting differences matter less) plus a small colour-match term.
   4. Coarse search first, then refine the best cells. Return cells ranked. */
(function (root) {
  'use strict';
  const CELL = 32;            // working size of one grid cell, in pixels (width)
  const DISC = 0.85;          // use piece pixels out to this fraction of the larger cell side (knobs included)
  const COARSE_ROT = 24;      // rotations tried in the first pass (15 degrees apart)
  // tuning, chosen on simulated pieces cut from the box art and matched to the photo
  const opts = { chroma: 1, win: 0.4, tex: 0.15, refine: 20 };

  // ---------- small image helpers (planar float images) ----------
  function planar(w, h) { return { w, h, r: new Float32Array(w * h), g: new Float32Array(w * h), b: new Float32Array(w * h) }; }
  function fromImageData(id) {
    const o = planar(id.width, id.height), d = id.data;
    for (let i = 0, j = 0; i < o.r.length; i++, j += 4) { o.r[i] = d[j]; o.g[i] = d[j + 1]; o.b[i] = d[j + 2]; }
    return o;
  }
  // Draw an image/canvas at a smaller size, halving in steps so it stays smooth.
  function drawScaled(src, maxSide) {
    let w = src.naturalWidth || src.videoWidth || src.width, h = src.naturalHeight || src.videoHeight || src.height;
    const s = Math.min(1, maxSide / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * s)), th = Math.max(1, Math.round(h * s));
    let cur = src, cw = w, ch = h;
    while (cw / 2 >= tw * 1.0001 && ch / 2 >= th) {
      const c = document.createElement('canvas'); c.width = Math.round(cw / 2); c.height = Math.round(ch / 2);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, c.width, c.height);
      cur = c; cw = c.width; ch = c.height;
    }
    const c = document.createElement('canvas'); c.width = tw; c.height = th;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, tw, th);
    return c;
  }
  function canvasData(c) { return c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); }

  // Area-average resample of one channel to nw x nh.
  function resampleChan(src, w, h, nw, nh) {
    const S = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += src[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; } }
    const out = new Float32Array(nw * nh), sx = w / nw, sy = h / nh;
    for (let y = 0; y < nh; y++) {
      let y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.min(h, Math.round((y + 1) * sy)));
      for (let x = 0; x < nw; x++) {
        let x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.min(w, Math.round((x + 1) * sx)));
        if (x0 >= w) x0 = w - 1; if (y0 >= h) y0 = h - 1;
        const s = S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0];
        out[y * nw + x] = s / ((x1 - x0) * (y1 - y0));
      }
    }
    return out;
  }
  function resample(img, nw, nh) { const o = planar(nw, nh); for (const k of 'rgb') o[k] = resampleChan(img[k], img.w, img.h, nw, nh); return o; }
  function blur3(img) {
    const o = planar(img.w, img.h), w = img.w, h = img.h;
    for (const k of 'rgb') {
      const s = img[k], t = new Float32Array(w * h), d = o[k];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const xl = x ? x - 1 : 0, xr = x < w - 1 ? x + 1 : x, i = y * w; t[i + x] = (s[i + xl] + s[i + x] + s[i + xr]) / 3; }
      for (let y = 0; y < h; y++) { const yu = y ? y - 1 : 0, yd = y < h - 1 ? y + 1 : y; for (let x = 0; x < w; x++) d[y * w + x] = (t[yu * w + x] + t[y * w + x] + t[yd * w + x]) / 3; }
    }
    return o;
  }
  function pad(img, m) {
    const W = img.w + 2 * m, H = img.h + 2 * m, o = planar(W, H);
    for (let y = 0; y < H; y++) { const sy = Math.min(img.h - 1, Math.max(0, y - m)); for (let x = 0; x < W; x++) { const sx = Math.min(img.w - 1, Math.max(0, x - m)), i = sy * img.w + sx, j = y * W + x; o.r[j] = img.r[i]; o.g[j] = img.g[i]; o.b[j] = img.b[i]; } }
    return o;
  }

  // ---------- reference ----------
  // Build the working copy of a reference picture for a rows x cols puzzle.
  function prepareRef(imgEl, rows, cols) {
    const iw = imgEl.naturalWidth || imgEl.width, ih = imgEl.naturalHeight || imgEl.height;
    const W = cols * CELL, H = Math.round(ih * W / iw);
    const img = blur3(resample(fromImageData(canvasData(drawScaled(imgEl, Math.max(W, H) * 2))), W, H));
    const m = CELL;
    return { rows, cols, W, H, cellW: W / cols, cellH: H / rows, m, img: pad(img, m) };
  }

  // ---------- piece segmentation ----------
  function otsu(vals, bins) {
    const hist = new Float64Array(bins); for (const v of vals) hist[Math.min(bins - 1, v | 0)]++;
    const n = vals.length; let sum = 0; for (let i = 0; i < bins; i++) sum += i * hist[i];
    let sB = 0, wB = 0, best = 0, t = bins / 4;
    for (let i = 0; i < bins; i++) { wB += hist[i]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; t = i; } }
    return t;
  }
  function morph(mask, w, h, r, erode) {
    // separable square min/max
    const t = new Uint8Array(w * h), o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = erode ? 1 : 0; for (let k = -r; k <= r; k++) { const xx = x + k; const m = xx < 0 || xx >= w ? (erode ? 0 : 0) : mask[y * w + xx]; if (erode ? !m : m) { v = erode ? 0 : 1; break; } } t[y * w + x] = v; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = erode ? 1 : 0; for (let k = -r; k <= r; k++) { const yy = y + k; const m = yy < 0 || yy >= h ? 0 : t[yy * w + x]; if (erode ? !m : m) { v = erode ? 0 : 1; break; } } o[y * w + x] = v; }
    return o;
  }
  function largestBlob(mask, w, h) {
    const lab = new Int32Array(w * h), stack = []; let best = 0, bestN = 0, cur = 0;
    for (let i = 0; i < w * h; i++) {
      if (!mask[i] || lab[i]) continue; cur++; let n = 0; stack.push(i); lab[i] = cur;
      while (stack.length) { const p = stack.pop(); n++; const x = p % w, y = (p / w) | 0;
        if (x > 0 && mask[p - 1] && !lab[p - 1]) { lab[p - 1] = cur; stack.push(p - 1); }
        if (x < w - 1 && mask[p + 1] && !lab[p + 1]) { lab[p + 1] = cur; stack.push(p + 1); }
        if (y > 0 && mask[p - w] && !lab[p - w]) { lab[p - w] = cur; stack.push(p - w); }
        if (y < h - 1 && mask[p + w] && !lab[p + w]) { lab[p + w] = cur; stack.push(p + w); } }
      if (n > bestN) { bestN = n; best = cur; }
    }
    const o = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) o[i] = lab[i] === best ? 1 : 0;
    // fill holes: flood the outside from the border
    const out = new Uint8Array(w * h); const st = [];
    for (let x = 0; x < w; x++) { st.push(x, (h - 1) * w + x); } for (let y = 0; y < h; y++) { st.push(y * w, y * w + w - 1); }
    while (st.length) { const p = st.pop(); if (out[p] || o[p]) continue; out[p] = 1; const x = p % w, y = (p / w) | 0; if (x > 0) st.push(p - 1); if (x < w - 1) st.push(p + 1); if (y > 0) st.push(p - w); if (y < h - 1) st.push(p + w); }
    for (let i = 0; i < w * h; i++) o[i] = out[i] ? 0 : 1;
    return o;
  }
  function distance(mask, w, h) {
    const INF = 1e9, d = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) d[i] = mask[i] ? INF : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!d[i]) continue; let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 1); else v = Math.min(v, 1); if (y > 0) v = Math.min(v, d[i - w] + 1); else v = Math.min(v, 1);
      if (x > 0 && y > 0) v = Math.min(v, d[i - w - 1] + 1.414); if (x < w - 1 && y > 0) v = Math.min(v, d[i - w + 1] + 1.414); d[i] = v; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (!d[i]) continue; let v = d[i];
      if (x < w - 1) v = Math.min(v, d[i + 1] + 1); else v = Math.min(v, 1); if (y < h - 1) v = Math.min(v, d[i + w] + 1); else v = Math.min(v, 1);
      if (x < w - 1 && y < h - 1) v = Math.min(v, d[i + w + 1] + 1.414); if (x > 0 && y < h - 1) v = Math.min(v, d[i + w - 1] + 1.414); d[i] = v; }
    return d;
  }
  function solve3(A, b) {
    const M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < 3; c++) { let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]];
      const d = M[c][c] || 1e-9; for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r][c] / d; for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k]; } }
    return [M[0][3] / (M[0][0] || 1e-9), M[1][3] / (M[1][1] || 1e-9), M[2][3] / (M[2][2] || 1e-9)];
  }
  // Which way the piece's straight sides point (an angle mod 90 degrees).
  // Turn the outline through 0..89 degrees; when the straight sides line up with
  // the axes, the outline points pile up in a few rows/columns (sharp peaks).
  function orientation(mask, w, h) {
    const px = [], py = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (mask[i] && (!mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w])) { px.push(x); py.push(y); } }
    const n = px.length; if (n < 40) return { angle: 0, strength: 0 };
    let mx = 0, my = 0; for (let i = 0; i < n; i++) { mx += px[i]; my += py[i]; } mx /= n; my /= n;
    const L = Math.ceil(Math.hypot(w, h)) + 4, hx = new Float32Array(L), hy = new Float32Array(L), sc = [];
    for (let t = 0; t < 180; t++) {
      const a = t * Math.PI / 360, c = Math.cos(a), s = Math.sin(a); hx.fill(0); hy.fill(0);
      for (let i = 0; i < n; i++) { const dx = px[i] - mx, dy = py[i] - my; hx[Math.round(dx * c + dy * s + L / 2)]++; hy[Math.round(-dx * s + dy * c + L / 2)]++; }
      let q = 0; for (let k = 1; k < L - 1; k++) { const vx = hx[k - 1] + hx[k] + hx[k + 1], vy = hy[k - 1] + hy[k] + hy[k + 1]; q += vx * vx + vy * vy; }
      sc.push(q);
    }
    // smooth over neighbouring angles (circular in 90 degrees), pick the best
    let best = 0, bi = 0, sum = 0; const m = sc.length;
    for (let t = 0; t < m; t++) { const v = sc[(t + m - 1) % m] + 2 * sc[t] + sc[(t + 1) % m]; sum += v; if (v > best) { best = v; bi = t; } }
    return { angle: bi * Math.PI / 360, strength: best / (sum / m) - 1 };
  }
  // Returns {mask, area, cx, cy, bg, box, ok, orient}
  function segment(img) {
    const { w, h } = img, n = w * h;
    // background: fit a smooth (planar) colour to a thin border, so uneven light is ok
    const pts = [];
    const bw = Math.max(2, Math.round(Math.min(w, h) / 80));
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (x < bw || y < bw || x >= w - bw || y >= h - bw) pts.push(y * w + x);
    const plane = [];
    for (const k of 'rgb') {
      // least squares v = a + b x + c y, with one round of outlier trimming
      let use = pts;
      let coef = [0, 0, 0];
      for (let it = 0; it < 2; it++) {
        let S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], T = [0, 0, 0];
        for (const i of use) { const x = (i % w) / w, y = ((i / w) | 0) / h, v = img[k][i], f = [1, x, y]; for (let a = 0; a < 3; a++) { T[a] += f[a] * v; for (let b = 0; b < 3; b++) S[a][b] += f[a] * f[b]; } }
        coef = solve3(S, T);
        const res = use.map(i => Math.abs(img[k][i] - (coef[0] + coef[1] * (i % w) / w + coef[2] * ((i / w) | 0) / h)));
        const sorted = res.slice().sort((a, b) => a - b), cut = sorted[Math.floor(sorted.length * 0.8)] + 1;
        use = use.filter((_, j) => res[j] <= cut);
      }
      plane.push(coef);
    }
    const bgAt = (c, x, y) => plane[c][0] + plane[c][1] * x / w + plane[c][2] * y / h;
    const bg = [bgAt(0, w / 2, h / 2), bgAt(1, w / 2, h / 2), bgAt(2, w / 2, h / 2)];
    // distance from background, chroma counted more (shadows are grey, pieces are colourful)
    const dist = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i % w, y = (i / w) | 0;
      const R0 = bgAt(0, x, y), G0 = bgAt(1, x, y), B0 = bgAt(2, x, y), bs = R0 + G0 + B0 + 1;
      const r = img.r[i], g = img.g[i], b = img.b[i], s = r + g + b + 1;
      const dl = Math.abs(s - bs) / 3, dc = (Math.abs(r / s - R0 / bs) + Math.abs(g / s - G0 / bs) + Math.abs(b / s - B0 / bs)) * 255 * 1.5;
      dist[i] = Math.min(255, Math.sqrt(dl * dl * 0.6 + dc * dc));
    }
    let t = Math.max(18, otsu(dist, 256));
    let mask = new Uint8Array(n); for (let i = 0; i < n; i++) mask[i] = dist[i] > t ? 1 : 0;
    const r = Math.max(1, Math.round(Math.min(w, h) / 150));
    mask = morph(morph(mask, w, h, r, true), w, h, r, false);   // open: drop specks
    mask = morph(morph(mask, w, h, r, false), w, h, r, true);   // close: join cracks
    mask = largestBlob(mask, w, h);
    let area = 0; for (let i = 0; i < n; i++) area += mask[i];
    let ok = area > n * 0.015 && area < n * 0.8;
    if (!ok) { // fall back: assume the piece is in the middle of the photo
      area = 0; const rx = w * 0.3, ry = h * 0.3;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = ((x - w / 2) / rx) ** 2 + ((y - h / 2) / ry) ** 2 <= 1 ? 1 : 0; mask[y * w + x] = v; area += v; }
    }
    const d = distance(mask, w, h); let best = -1, cx = w / 2, cy = h / 2;
    for (let i = 0; i < n; i++) if (d[i] > best) { best = d[i]; cx = i % w; cy = (i / w) | 0; }
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { mask, area, cx, cy, bg, box: [x0, y0, x1 + 1, y1 + 1], ok, w, h, orient: ok ? orientation(mask, w, h) : { angle: 0, strength: 0 } };
  }

  // ---------- piece samples ----------
  function preparePiece(imgEl, ref) {
    const c = drawScaled(imgEl, 640);
    const full = fromImageData(canvasData(c));
    const seg = segment(full);
    const k = Math.sqrt(ref.cellW * ref.cellH / seg.area);       // photo px -> working px
    const nw = Math.max(8, Math.round(full.w * k)), nh = Math.max(8, Math.round(full.h * k));
    const small = blur3(resample(full, nw, nh));
    const mf = new Float32Array(seg.mask.length); for (let i = 0; i < mf.length; i++) mf[i] = seg.mask[i];
    const ms = resampleChan(mf, full.w, full.h, nw, nh);
    const cx = (seg.cx + 0.5) * nw / full.w - 0.5, cy = (seg.cy + 0.5) * nh / full.h - 0.5;
    const R = DISC * Math.max(ref.cellW, ref.cellH);
    const dx = [], dy = [], pr = [], pg = [], pb = [];
    // white-balance against the background (paper is about neutral)
    const bgm = (seg.bg[0] + seg.bg[1] + seg.bg[2]) / 3, wb = seg.bg.map(v => bgm / Math.max(20, v));
    for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
      if (x < 0 || y < 0 || x >= nw || y >= nh) continue;
      const ox = x - cx, oy = y - cy; if (ox * ox + oy * oy > R * R) continue;
      const i = y * nw + x; if (ms[i] < 0.95) continue;
      dx.push(ox); dy.push(oy); pr.push(small.r[i] * wb[0]); pg.push(small.g[i] * wb[1]); pb.push(small.b[i] * wb[2]);
    }
    return { seg, canvas: c, samples: makeSamples(dx, dy, [pr, pg, pb]) };
  }
  function makeSamples(dx, dy, ch) {
    const n = dx.length, norm = [], std = [];
    let mr = 0, mg = 0, mb = 0;
    for (let c = 0; c < 3; c++) {
      const a = ch[c]; let m = 0; for (const v of a) m += v; m /= n || 1;
      let s = 0; const o = new Float32Array(n); for (let i = 0; i < n; i++) { o[i] = a[i] - m; s += o[i] * o[i]; }
      const sd = Math.sqrt(s) || 1; for (let i = 0; i < n; i++) o[i] /= sd; norm.push(o); std.push(Math.sqrt(s / (n || 1)));
      if (c === 0) mr = m; else if (c === 1) mg = m; else mb = m;
    }
    const tot = mr + mg + mb + 1;
    return { n, dx: Float32Array.from(dx), dy: Float32Array.from(dy), norm, std, chroma: [mr / tot, mg / tot] };
  }
  function subsample(s, max) {
    if (s.n <= max) return s;
    const step = s.n / max, idx = []; for (let i = 0; i < max; i++) idx.push(Math.floor(i * step));
    const pick = a => Float32Array.from(idx.map(i => a[i]));
    // re-normalise the picked values
    const norm = s.norm.map(a => { const o = pick(a); let m = 0; for (const v of o) m += v; m /= o.length; let q = 0; for (let i = 0; i < o.length; i++) { o[i] -= m; q += o[i] * o[i]; } q = Math.sqrt(q) || 1; for (let i = 0; i < o.length; i++) o[i] /= q; return o; });
    return { n: idx.length, dx: pick(s.dx), dy: pick(s.dy), norm, std: s.std, chroma: s.chroma };
  }
  // integer index offsets of every sample, rotated by angle a, in a padded ref of width W
  function offsets(s, a, W) {
    const c = Math.cos(a), si = Math.sin(a), o = new Int32Array(s.n);
    for (let i = 0; i < s.n; i++) o[i] = Math.round(s.dy[i] * c + s.dx[i] * si) * W + Math.round(s.dx[i] * c - s.dy[i] * si);
    return o;
  }

  // ---------- scoring ----------
  function score(ref, s, off, x, y, wch) {
    const img = ref.img, W = img.w, base = (Math.round(y) + ref.m) * W + Math.round(x) + ref.m, n = s.n;
    const R = img.r, G = img.g, B = img.b, nr = s.norm[0], ng = s.norm[1], nb = s.norm[2];
    let sr = 0, sg = 0, sb = 0, qr = 0, qg = 0, qb = 0, pr = 0, pg = 0, pb = 0;
    for (let i = 0; i < n; i++) {
      const j = base + off[i], r = R[j], g = G[j], b = B[j];
      sr += r; sg += g; sb += b; qr += r * r; qg += g * g; qb += b * b; pr += nr[i] * r; pg += ng[i] * g; pb += nb[i] * b;
    }
    const vr = Math.sqrt(Math.max(1e-6, qr - sr * sr / n)), vg = Math.sqrt(Math.max(1e-6, qg - sg * sg / n)), vb = Math.sqrt(Math.max(1e-6, qb - sb * sb / n));
    const ncc = (wch[0] * pr / vr + wch[1] * pg / vg + wch[2] * pb / vb);
    const tot = sr + sg + sb + 1, cr = sr / tot, cg = sg / tot;
    const cd = Math.abs(cr - s.chroma[0]) + Math.abs(cg - s.chroma[1]);
    // texture-amount term: a busy piece should not match a flat patch and vice versa
    const ts = (s.std[0] + s.std[1] + s.std[2]) / 3 + 2, tr = (vr + vg + vb) / 3 / Math.sqrt(n) + 2;
    const td = Math.abs(Math.log(ts / tr));
    return ncc - opts.chroma * cd - opts.tex * td;
  }
  function channelWeights(s) {
    // flat channels say little about pattern; weight channels by their variation
    const t = s.std[0] + s.std[1] + s.std[2] + 1e-6; return s.std.map(v => (v + t * 0.1) / (t * 1.3));
  }

  // ---------- search ----------
  // refs: array of prepared refs (same grid). piece: from preparePiece (made with refs[0]).
  function match(refs, piece) {
    const ref0 = refs[0], rows = ref0.rows, cols = ref0.cols;
    const full = piece.samples, coarse = subsample(full, 160), wch = channelWeights(full);
    // rotations to try: if the outline shows clear straight sides, only the 4 ways
    // that line them up with the grid; otherwise every 15 degrees
    const o = piece.seg.orient, useO = o.strength > 0.12, D = Math.PI / 180, rots = [];
    if (useO) { for (let k = 0; k < 4; k++) for (const d of [-6, 0, 6]) rots.push(-o.angle + k * Math.PI / 2 + d * D); }
    else for (let k = 0; k < COARSE_ROT; k++) rots.push(k * 2 * Math.PI / COARSE_ROT);
    const cells = [];
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) cells.push({ row, col, score: -9, x: 0, y: 0, rot: 0, ref: 0 });
    refs.forEach((ref, ri) => {
      const offC = rots.map(a => offsets(coarse, a, ref.img.w));
      const wx = ref.cellW * opts.win, wy = ref.cellH * opts.win, st = Math.max(2, Math.round(ref.cellW / 8));
      for (const c of cells) {
        const ccx = (c.col + 0.5) * ref.cellW, ccy = (c.row + 0.5) * ref.cellH;
        for (let y = ccy - wy; y <= ccy + wy; y += st) for (let x = ccx - wx; x <= ccx + wx; x += st) for (let k = 0; k < rots.length; k++) {
          const v = score(ref, coarse, offC[k], x, y, wch);
          if (v > c.score) { c.score = v; c.x = x; c.y = y; c.rot = rots[k]; c.ref = ri; }
        }
      }
    });
    cells.sort((a, b) => b.score - a.score);
    // refine the best few with all samples and finer steps
    const top = cells.slice(0, opts.refine);
    for (const c of top) {
      const ref = refs[c.ref]; let best = -9, bx = c.x, by = c.y, brot = c.rot;
      for (let dr = useO ? -4 : -12; dr <= (useO ? 4 : 12); dr += useO ? 2 : 3) {
        const a = c.rot + dr * Math.PI / 180, off = offsets(full, a, ref.img.w);
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
          const v = score(ref, full, off, c.x + dx, c.y + dy, wch);
          if (v > best) { best = v; bx = c.x + dx; by = c.y + dy; brot = a; }
        }
      }
      c.fine = best; c.x = bx; c.y = by; c.rot = brot;
    }
    top.sort((a, b) => b.fine - a.fine);
    const gap = top.length > 1 ? top[0].fine - top[1].fine : 1;
    return {
      best: top.slice(0, 5).map(c => ({ row: c.row, col: c.col, score: c.fine, rot: ((c.rot * 180 / Math.PI) % 360 + 360) % 360, x: c.x / ref0.cellW, y: c.y / ref0.cellH, ref: c.ref })),
      confident: gap > 0.12 && top[0].fine > 0.35,
      gap
    };
  }

  root.PuzzleMatcher = { prepareRef, preparePiece, match, segment, opts, drawScaled, fromImageData, canvasData, CELL };
})(typeof window !== 'undefined' ? window : globalThis);
