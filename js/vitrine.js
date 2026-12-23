/* ============================================================
   Yilgmdé : site vitrine (ordinateur)
   Liens de contact depuis config.js, démo dans le téléphone, QR code.
   ============================================================ */
(function () {
  'use strict';
  const C = window.YILGMDE_CONFIG || {};
  const desk = matchMedia('(min-width: 1024px)');
  const inFrame = /[?&]demo=1/.test(location.search);
  let ready = false;

  /* ---------- QR code (mode octet, correction M, versions 1 à 10) ---------- */
  const SPEC = { 1: [10, [[1, 16]]], 2: [16, [[1, 28]]], 3: [26, [[1, 44]]], 4: [18, [[2, 32]]], 5: [24, [[2, 43]]],
    6: [16, [[4, 27]]], 7: [18, [[4, 31]]], 8: [22, [[2, 38], [2, 39]]], 9: [22, [[3, 36], [2, 37]]], 10: [26, [[4, 43], [1, 44]]] };
  const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
  const gmul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; };
  function rsDivisor(deg) {
    const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1;
    for (let i = 0; i < deg; i++) {
      for (let j = 0; j < deg; j++) { r[j] = gmul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; }
      root = gmul(root, 2);
    }
    return r;
  }
  function rsRemainder(data, div) {
    const r = div.map(() => 0);
    data.forEach(b => { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= gmul(c, f); }); });
    return r;
  }
  function qrMatrix(text) {
    const data = Array.from(new TextEncoder().encode(text));
    let ver, cap = 0;
    for (ver = 1; ver <= 10; ver++) {
      cap = SPEC[ver][1].reduce((n, g) => n + g[0] * g[1], 0);
      if (4 + (ver < 10 ? 8 : 16) + data.length * 8 <= cap * 8) break;
    }
    if (ver > 10) return null;
    const bits = [];
    const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
    put(4, 4); put(data.length, ver < 10 ? 8 : 16); data.forEach(b => put(b, 8));
    put(0, Math.min(4, cap * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    for (let p = 0xEC; bits.length < cap * 8; p ^= 0xEC ^ 0x11) put(p, 8);
    const cw = [];
    for (let i = 0; i < bits.length; i += 8) cw.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
    const [ecLen, groups] = SPEC[ver];
    const div = rsDivisor(ecLen);
    const blocks = []; let k = 0;
    groups.forEach(([n, len]) => { for (let i = 0; i < n; i++) { const d = cw.slice(k, k + len); k += len; blocks.push([d, rsRemainder(d, div)]); } });
    const out = [];
    const maxD = Math.max(...blocks.map(b => b[0].length));
    for (let i = 0; i < maxD; i++) blocks.forEach(b => { if (i < b[0].length) out.push(b[0][i]); });
    for (let i = 0; i < ecLen; i++) blocks.forEach(b => out.push(b[1][i]));

    const N = 17 + 4 * ver;
    const M = Array.from({ length: N }, () => new Array(N).fill(false));
    const F = Array.from({ length: N }, () => new Array(N).fill(false));
    const set = (x, y, v) => { M[y][x] = v; F[y][x] = true; };
    for (let i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, d !== 2 && d !== 4);
      }
    };
    finder(3, 3); finder(N - 4, 3); finder(3, N - 4);
    const al = ALIGN[ver], last = al.length - 1;
    al.forEach((ax, i) => al.forEach((ay, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const format = mask => {
      const d = mask;                         // correction M = 00
      let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((d << 10) | r) ^ 0x5412;
      const g = i => ((b >>> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) set(8, i, g(i));
      set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, g(i));
      for (let i = 0; i < 8; i++) set(N - 1 - i, 8, g(i));
      for (let i = 8; i < 15; i++) set(8, N - 15 + i, g(i));
      set(8, N - 8, true);
    };
    format(0);
    if (ver >= 7) {
      let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      const b = (ver << 12) | r;
      for (let i = 0; i < 18; i++) { const bit = ((b >>> i) & 1) === 1; const a = N - 11 + i % 3, c = Math.floor(i / 3); set(a, c, bit); set(c, a, bit); }
    }
    let bi = 0; const total = out.length * 8;
    for (let right = N - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let v = 0; v < N; v++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? N - 1 - v : v;
        if (!F[y][x] && bi < total) { M[y][x] = ((out[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1; bi++; }
      }
    }
    const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
      (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const apply = m => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!F[y][x] && MASKS[m](x, y)) M[y][x] = !M[y][x]; };
    const penalty = () => {
      let p = 0;
      for (let y = 0; y < N; y++) { let run = 1; for (let x = 1; x < N; x++) { if (M[y][x] === M[y][x - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } }
      for (let x = 0; x < N; x++) { let run = 1; for (let y = 1; y < N; y++) { if (M[y][x] === M[y - 1][x]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } }
      for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3; }
      let dark = 0; M.forEach(r => r.forEach(v => { if (v) dark++; }));
      return p + Math.floor(Math.abs(dark * 20 - N * N * 10) / (N * N)) * 10;
    };
    let best = 0, bestP = Infinity;
    for (let m = 0; m < 8; m++) { apply(m); format(m); const pp = penalty(); if (pp < bestP) { bestP = pp; best = m; } apply(m); }
    apply(best); format(best);
    return M;
  }
  function qrSvg(text) {
    const M = qrMatrix(text);
    if (!M) return '';
    const N = M.length, q = 4, W = N + 2 * q;
    let d = '';
    M.forEach((r, y) => r.forEach((v, x) => { if (v) d += `M${x + q} ${y + q}h1v1h-1z`; }));
    return `<svg viewBox="0 0 ${W} ${W}" shape-rendering="crispEdges" role="img" aria-label="QR code vers le site Yilgmdé"><rect width="${W}" height="${W}" fill="#fff"/><path d="${d}" fill="#0B3D37"/></svg>`;
  }
  window.yilgmdeQrMatrix = qrMatrix;     // utilisé pour vérifier le code

  /* ---------- Mise en place ---------- */
  function frenchSpaces(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = n.nodeValue;
      if (/[?!:;«»]/.test(t)) n.nodeValue = t.replace(/ ([?!;»])/g, '\u202F$1').replace(/ :/g, '\u00A0:').replace(/« /g, '«\u00A0');
    }
  }

  function init() {
    if (ready) return;
    ready = true;
    const root = document.getElementById('vitrine');
    if (!root) return;
    const wa = String(C.whatsapp || '').replace(/\D/g, '');
    root.querySelectorAll('[data-wa]').forEach(a => {
      a.href = `https://wa.me/${wa}?text=${encodeURIComponent(a.dataset.wa || 'Bonjour Yilgmdé.')}`;
      a.target = '_blank'; a.rel = 'noopener';
    });
    root.querySelectorAll('[data-tel]').forEach(a => { a.href = 'tel:' + String(C.telephone || '').replace(/[^\d+]/g, ''); });
    root.querySelectorAll('[data-tel-text]').forEach(s => { s.textContent = C.telephone || ''; });
    root.querySelectorAll('[data-mail]').forEach(a => { a.href = 'mailto:' + (C.email || ''); });
    root.querySelectorAll('[data-mail-text]').forEach(s => { s.textContent = C.email || ''; });
    root.querySelectorAll('[data-pay]').forEach(p => { p.textContent = C.paiement || ''; });
    root.querySelectorAll('[data-year]').forEach(s => { s.textContent = new Date().getFullYear(); });
    frenchSpaces(root);

    // QR code vers la version téléphone (adresse du site, sans paramètres)
    const qr = root.querySelector('[data-qr]');
    if (qr) qr.innerHTML = qrSvg(location.origin + location.pathname.replace(/index\.html$/, ''));

    // Démo : chargée à l'approche de la section, téléphone mis à l'échelle de l'écran
    const wrap = root.querySelector('.vt-phone-wrap');
    const frame = root.querySelector('.vt-phone iframe');
    const fit = () => { if (wrap) wrap.style.setProperty('--k', Math.max(.6, Math.min(1, (window.innerHeight - 290) / 866)).toFixed(3)); };
    const load = () => { if (frame && !frame.src) frame.src = frame.dataset.src; };
    if ('IntersectionObserver' in window && frame) {
      const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { load(); io.disconnect(); } }, { rootMargin: '900px 0px' });
      io.observe(frame);
    } else load();

    // Parcours immersif : la progression de chaque scène épinglée pilote --p (voir vitrine.css)
    const bar = root.querySelector('.vt-bar');
    const scenes = [...root.querySelectorAll('main > section[data-tone]')];
    const pro = root.querySelector('.vt-pro');
    const trk = root.querySelector('.vt-trk');
    const rail = trk && trk.querySelector('.trk-rail');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let railW = 0, ticking = false;
    const prog = el => { const span = el.offsetHeight - window.innerHeight; return span > 0 ? Math.min(1, Math.max(0, -el.getBoundingClientRect().top / span)) : 0; };
    function draw() {
      ticking = false;
      if (pro) {
        const p = reduce ? .9 : prog(pro);
        if (!reduce) pro.style.setProperty('--p', p.toFixed(4));
        pro.classList.toggle('revealed', p > .7);
        if (bar) bar.classList.toggle('hide-logo', p > .6 && pro.getBoundingClientRect().bottom > window.innerHeight * .5);
      }
      if (trk && rail && !reduce) {
        const p = prog(trk);
        rail.style.transform = `translate3d(${(-p * Math.max(0, railW - window.innerWidth)).toFixed(1)}px,0,0)`;
        trk.style.setProperty('--p', p.toFixed(4));
      }
      let tone = 'dark';
      for (const s of scenes) { const r = s.getBoundingClientRect(); if (r.top <= 36 && r.bottom > 36) { tone = s.dataset.tone; break; } }
      if (bar && bar.dataset.tone !== tone) bar.dataset.tone = tone;
    }
    function layout() {
      if (rail && !reduce) { railW = rail.scrollWidth; trk.style.height = Math.round(railW - window.innerWidth + window.innerHeight) + 'px'; }
      fit(); draw();
    }
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(draw); } }, { passive: true });
    window.addEventListener('resize', layout);
    window.addEventListener('load', layout);
    layout();

    // Lien direct vers une section (ex. yilgmde.com/#demo) : on y va tout de suite
    if (/^#[a-z][\w-]*$/i.test(location.hash)) {
      const t = root.querySelector(location.hash);
      if (t) { const h = document.documentElement; h.style.scrollBehavior = 'auto'; t.scrollIntoView(); load(); requestAnimationFrame(() => { h.style.scrollBehavior = ''; }); }
    }
  }

  if (inFrame) return;
  if (desk.matches) init();
  else desk.addEventListener('change', e => { if (e.matches) init(); });
})();
