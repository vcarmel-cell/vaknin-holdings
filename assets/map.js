/* Illustrative topographic terrain, drawn procedurally. Not a real property. */
(function () {
  "use strict";

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var R = rng(20150312), N = 256, table = new Float32Array(N * N);
  for (var i = 0; i < table.length; i++) table[i] = R();
  function g(x, y) { return table[(((x % N) + N) % N) * N + (((y % N) + N) % N)]; }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, oct) {
    var f = 0, amp = 0.5, fr = 1;
    for (var o = 0; o < oct; o++) { f += amp * vnoise(x * fr, y * fr); amp *= 0.5; fr *= 2.03; }
    return f;
  }

  /* Interpolated crossing point on a cell edge */
  function lerp(p, q, vp, vq, t) { var k = (t - vp) / (vq - vp); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }

  var map = document.getElementById("map");
  var cv = document.getElementById("terrain");
  if (!map || !cv) return;
  var ctx = cv.getContext("2d");
  var hover = map.querySelector(".hover-sec");
  var readout = document.querySelector("[data-readout]");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var W = 0, H = 0, STEP = 5, cols, rows, hgt, wood, levels, sec, parcel, creek;
  var contourPaths = [], woodPath = null, labelSpots = [];
  /* A 7.5-minute quadrangle in New York State — illustrative extent */
  var LAT_N = 41 + 7.5 / 60, LAT_S = 41, LON_W = 74 + 7.5 / 60, LON_E = 74;

  function build() {
    var rect = map.getBoundingClientRect();
    W = Math.max(320, Math.round(rect.width)); H = Math.max(240, Math.round(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cols = Math.ceil(W / STEP) + 1; rows = Math.ceil(H / STEP) + 1;
    hgt = new Float32Array(cols * rows); wood = new Float32Array(cols * rows);
    var S = 340; /* px per noise unit, fixed so terrain scale stays constant */
    creek = function (x) { return H * 0.74 + H * 0.09 * Math.sin(x / W * 4.1 + 0.8) + H * 0.04 * Math.sin(x / W * 11.0); };
    var mn = Infinity, mx = -Infinity;
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var x = c * STEP, y = r * STEP, u = x / S, v = y / S;
      var h = fbm(u + 3.1, v + 7.7, 5) + 0.55 * fbm(u * 0.45 + 11, v * 0.45 + 2, 3);
      var dy = (y - creek(x)) / (H * 0.16);
      h -= 0.32 * Math.exp(-dy * dy);
      h += 0.10 * (1 - y / H);
      var k = r * cols + c; hgt[k] = h;
      if (h < mn) mn = h; if (h > mx) mx = h;
      wood[k] = fbm(u * 1.4 + 40, v * 1.4 + 17, 4) + 0.12 * (dy * dy < 0.5 ? 1 : 0);
    }
    var NL = 26; levels = [];
    for (var l = 1; l < NL; l++) levels.push(mn + (mx - mn) * l / NL);

    /* Contours: one path per level */
    contourPaths = levels.map(function () { return new Path2D(); });
    labelSpots = [];
    woodPath = new Path2D();
    for (var rr = 0; rr < rows - 1; rr++) for (var cc = 0; cc < cols - 1; cc++) {
      var x0 = cc * STEP, y0 = rr * STEP;
      var P = [[x0, y0], [x0 + STEP, y0], [x0 + STEP, y0 + STEP], [x0, y0 + STEP]];
      var i0 = rr * cols + cc, idx = [i0, i0 + 1, i0 + cols + 1, i0 + cols];
      var V = idx.map(function (q) { return hgt[q]; });
      for (var li = 0; li < levels.length; li++) {
        var t = levels[li], pts = [];
        for (var e = 0; e < 4; e++) {
          var a = V[e], b = V[(e + 1) % 4];
          if ((a < t) !== (b < t)) pts.push(lerp(P[e], P[(e + 1) % 4], a, b, t));
        }
        if (pts.length >= 2) {
          var p = contourPaths[li];
          p.moveTo(pts[0][0], pts[0][1]); p.lineTo(pts[1][0], pts[1][1]);
          if (pts.length === 4) { p.moveTo(pts[2][0], pts[2][1]); p.lineTo(pts[3][0], pts[3][1]); }
          if ((li + 1) % 5 === 0 && Math.abs(pts[1][1] - pts[0][1]) < 1.2 && x0 > W * 0.58 && x0 < W * 0.95 && y0 > H * 0.12 && y0 < H * 0.88) {
            labelSpots.push({ li: li, x: (pts[0][0] + pts[1][0]) / 2, y: (pts[0][1] + pts[1][1]) / 2 });
          }
        }
      }
      /* Woodland tint: polygon of the cell region above threshold */
      var TW = 0.53, Wv = idx.map(function (q) { return wood[q]; }), poly = [];
      for (var e2 = 0; e2 < 4; e2++) {
        var wa = Wv[e2], wb = Wv[(e2 + 1) % 4];
        if (wa >= TW) poly.push(P[e2]);
        if ((wa >= TW) !== (wb >= TW)) poly.push(lerp(P[e2], P[(e2 + 1) % 4], wa, wb, TW));
      }
      if (poly.length >= 3) {
        woodPath.moveTo(poly[0][0], poly[0][1]);
        for (var pi = 1; pi < poly.length; pi++) woodPath.lineTo(poly[pi][0], poly[pi][1]);
        woodPath.closePath();
      }
    }

    /* Section grid: roughly square sections, numbered boustrophedon from the north-east */
    var nRows = W < 640 ? 3 : 4, size = H / nRows, nCols = Math.ceil(W / size);
    sec = { size: size, rows: nRows, cols: nCols, ox: W - nCols * size };
    /* Parcel: an irregular lot inside one eastern section */
    /* Centre column keeps the parcel clear of the headline and legend in both directions */
    var pc = Math.floor(nCols / 2) - (W < 640 ? 0 : 1), pr = W < 640 ? nRows - 1 : nRows - 2;
    var px = sec.ox + pc * size, py = pr * size;
    parcel = [[px + size * 0.18, py + size * 0.22], [px + size * 0.86, py + size * 0.16], [px + size * 0.92, py + size * 0.62],
              [px + size * 0.55, py + size * 0.84], [px + size * 0.12, py + size * 0.70]];
  }

  function secNumber(col, row) {
    var fromEast = sec.cols - 1 - col;
    var n = row % 2 === 0 ? fromEast + 1 : sec.cols - fromEast;
    return row * sec.cols + n;
  }

  function txt(s, x, y, font, fill, halo) {
    ctx.font = font; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineJoin = "round"; ctx.lineWidth = halo || 4; ctx.strokeStyle = "#f7f8f3"; ctx.strokeText(s, x, y);
    ctx.fillStyle = fill; ctx.fillText(s, x, y);
  }

  function draw(progress) {
    var p = progress == null ? 1 : progress;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#f7f8f3"; ctx.fillRect(0, 0, W, H);

    ctx.globalAlpha = Math.min(1, p * 1.6);
    ctx.fillStyle = "#cfe2b5"; ctx.fill(woodPath);
    ctx.globalAlpha = 1;

    /* Section lines */
    ctx.strokeStyle = "rgba(184,41,31,0.55)"; ctx.lineWidth = 1; ctx.setLineDash([]);
    ctx.beginPath();
    for (var c = 0; c <= sec.cols; c++) { var x = Math.round(sec.ox + c * sec.size) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (var r = 1; r < sec.rows; r++) { var y = Math.round(r * sec.size) + 0.5; ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();

    /* Contours appear band by band, low to high */
    var shown = Math.ceil(levels.length * p);
    for (var i = 0; i < shown; i++) {
      var index = (i + 1) % 5 === 0;
      ctx.strokeStyle = "#a26a33"; ctx.lineWidth = index ? 1.5 : 0.7;
      ctx.globalAlpha = index ? 0.95 : 0.75;
      ctx.stroke(contourPaths[i]);
    }
    ctx.globalAlpha = 1;
    if (p < 1) return;

    /* Creek */
    ctx.strokeStyle = "#1f63a8"; ctx.lineWidth = 2; ctx.beginPath();
    for (var xx = -10; xx <= W + 10; xx += 6) {
      var yy = creek(xx) + 6 * Math.sin(xx / 37);
      if (xx === -10) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.stroke();

    /* Index contour elevations, in feet (illustrative) */
    var used = {}, elevAt = [];
    labelSpots.forEach(function (s) {
      if (used[s.li]) return; used[s.li] = 1; elevAt.push([s.x, s.y]);
      txt(String(400 + (s.li + 1) * 20), s.x, s.y, "600 10px Archivo, sans-serif", "#7a4b1f", 4);
    });

    /* Rects of the lettering and legend, so map labels never collide with them */
    var mr = map.getBoundingClientRect(), keepOut = [];
    document.querySelectorAll(".map-head, .legend-box").forEach(function (el) {
      var b = el.getBoundingClientRect();
      if (b.width && b.top < mr.bottom && b.bottom > mr.top) keepOut.push([b.left - mr.left - 18, b.top - mr.top - 18, b.right - mr.left + 18, b.bottom - mr.top + 18]);
    });
    function clear(x, y) { return !keepOut.some(function (k) { return x > k[0] && x < k[2] && y > k[1] && y < k[3]; }); }

    /* Section numbers */
    for (var r2 = 0; r2 < sec.rows; r2++) for (var c2 = 0; c2 < sec.cols; c2++) {
      var cx = sec.ox + (c2 + 0.5) * sec.size, cy = (r2 + 0.5) * sec.size;
      if (cx < 0 || cx > W || !clear(cx, cy)) continue;
      txt(String(secNumber(c2, r2)), cx, cy, "700 15px Archivo, sans-serif", "#b8291f", 5);
    }

    /* Parcel */
    ctx.strokeStyle = "#b8291f"; ctx.lineWidth = 2.5; ctx.beginPath();
    parcel.forEach(function (pt, k) { if (k) ctx.lineTo(pt[0], pt[1]); else ctx.moveTo(pt[0], pt[1]); });
    ctx.closePath(); ctx.fillStyle = "rgba(184,41,31,0.08)"; ctx.fill(); ctx.stroke();

    var lang = document.documentElement.lang;
    var label = map.getAttribute(lang === "he" ? "data-parcel-he" : "data-parcel-en") || "";
    var pcx = (parcel[0][0] + parcel[2][0]) / 2, pcy = (parcel[0][1] + parcel[3][1]) / 2 + 14;
    txt(label, pcx, pcy, "800 11px Archivo, 'Noto Sans Hebrew', sans-serif", "#b8291f", 4);

    var creekLabel = map.getAttribute(lang === "he" ? "data-creek-he" : "data-creek-en") || "";
    var cands = [0.62, 0.5, 0.75, 0.4, 0.86, 0.3, 0.15];
    for (var ci = 0; ci < cands.length; ci++) {
      var lx = W * cands[ci], ly = creek(lx) + 6 * Math.sin(lx / 37) - 14;
      var nearElev = elevAt.some(function (e) { return Math.abs(e[0] - lx) < 60 && Math.abs(e[1] - ly) < 22; });
      if (!nearElev && clear(lx - 40, ly) && clear(lx + 40, ly)) {
        txt(creekLabel, lx, ly, lang === "he" ? "500 14px 'Frank Ruhl Libre', serif" : "italic 13px 'Libre Caslon Text', serif", "#1f63a8", 4);
        break;
      }
    }
  }

  /* Adjoining-sheet fragments: the same terrain engine, offset per sheet, contours only */
  function sheetFragment(c, ox, oy) {
    var b = c.getBoundingClientRect(), w = Math.max(40, Math.round(b.width)), h = Math.max(40, Math.round(b.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2), x2 = c.getContext("2d");
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); x2.setTransform(dpr, 0, 0, dpr, 0, 0);
    var st = 6, cl = Math.ceil(w / st) + 1, rw = Math.ceil(h / st) + 1, f = new Float32Array(cl * rw), mn = Infinity, mx = -Infinity;
    for (var r = 0; r < rw; r++) for (var q = 0; q < cl; q++) {
      var v = fbm((q * st) / 340 + ox, (r * st) / 340 + oy, 5); f[r * cl + q] = v; if (v < mn) mn = v; if (v > mx) mx = v;
    }
    var NL = 18, paths = [];
    for (var l = 0; l < NL; l++) paths.push(new Path2D());
    for (var rr = 0; rr < rw - 1; rr++) for (var cc = 0; cc < cl - 1; cc++) {
      var X = cc * st, Y = rr * st, P = [[X, Y], [X + st, Y], [X + st, Y + st], [X, Y + st]];
      var k0 = rr * cl + cc, V = [f[k0], f[k0 + 1], f[k0 + cl + 1], f[k0 + cl]];
      for (var li = 0; li < NL; li++) {
        var t = mn + (mx - mn) * (li + 1) / (NL + 1), pts = [];
        for (var e = 0; e < 4; e++) { var a = V[e], bb = V[(e + 1) % 4]; if ((a < t) !== (bb < t)) pts.push(lerp(P[e], P[(e + 1) % 4], a, bb, t)); }
        if (pts.length >= 2) { paths[li].moveTo(pts[0][0], pts[0][1]); paths[li].lineTo(pts[1][0], pts[1][1]); }
      }
    }
    x2.clearRect(0, 0, w, h);
    paths.forEach(function (p, i) {
      var idx = (i + 1) % 5 === 0;
      x2.strokeStyle = "#a26a33"; x2.globalAlpha = idx ? 0.7 : 0.4; x2.lineWidth = idx ? 1.4 : 0.7; x2.stroke(p);
    });
    x2.globalAlpha = 1;
  }
  function drawFragments() {
    document.querySelectorAll("canvas[data-sheet]").forEach(function (c, i) {
      var o = (c.getAttribute("data-sheet") || "0,0").split(",");
      sheetFragment(c, parseFloat(o[0]), parseFloat(o[1]));
    });
  }

  function animate() {
    if (reduce) { draw(1); return; }
    var t0 = performance.now(), D = 1400;
    function frame(now) {
      var k = Math.min(1, (now - t0) / D);
      var e = 1 - Math.pow(2, -10 * k); /* exponential ease-out */
      draw(k >= 1 ? 1 : e);
      if (k < 1) requestAnimationFrame(frame);
    }
    draw(0.02);
    requestAnimationFrame(frame);
  }

  function dms(v) {
    var d = Math.floor(v), m = Math.floor((v - d) * 60), s = Math.round(((v - d) * 60 - m) * 60);
    if (s === 60) { s = 0; m++; }
    return d + "°" + String(m).padStart(2, "0") + "′" + String(s).padStart(2, "0") + "″";
  }
  var idleText = readout ? readout.textContent : "";
  function survey(ev) {
    var rect = cv.getBoundingClientRect();
    var x = ev.clientX - rect.left, y = ev.clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return leave();
    var col = Math.floor((x - sec.ox) / sec.size), row = Math.floor(y / sec.size);
    hover.style.left = (sec.ox + col * sec.size) + "px"; hover.style.top = (row * sec.size) + "px";
    hover.style.width = sec.size + "px"; hover.style.height = sec.size + "px";
    map.classList.add("surveying");
    if (readout) {
      var lat = LAT_N - (y / rect.height) * (LAT_N - LAT_S), lon = LON_W - (x / rect.width) * (LON_W - LON_E);
      readout.textContent = "SEC. " + secNumber(col, row) + "   " + dms(lat) + " N   " + dms(lon) + " W";
    }
  }
  function leave() { map.classList.remove("surveying"); if (readout) readout.textContent = idleText; }

  function init() {
    build(); animate(); drawFragments();
    map.addEventListener("pointermove", survey);
    map.addEventListener("pointerdown", survey);
    map.addEventListener("pointerleave", leave);
    var tm; window.addEventListener("resize", function () {
      clearTimeout(tm); tm = setTimeout(function () {
        var r = map.getBoundingClientRect();
        if (Math.round(r.width) !== W || Math.round(r.height) !== H) { build(); draw(1); drawFragments(); }
      }, 150);
    });
    document.addEventListener("langchange", function () { draw(1); });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(init); else init();
})();
