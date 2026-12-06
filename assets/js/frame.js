/* ==========================================================================
   REDLINE FRAME — Ajustes y generador del marco (SVG)
   El mismo código dibuja el marco en OBS, en la vista previa y en el PNG.
   ========================================================================== */
(function (global) {
  'use strict';

  /* ---- Ajustes: viajan en la URL; solo se escriben los que cambian -------- */
  var SCHEMA = {
    w:        { t: 'n', d: 400, min: 200, max: 2000 },  // tamaño (referencia para el configurador)
    h:        { t: 'n', d: 880, min: 240, max: 2400 },
    side:     { t: 'n', d: 18,  min: 4,   max: 48 },    // grosor de los laterales
    head:     { t: 'n', d: 70,  min: 40,  max: 200 },   // alto de la cabecera (el escudo queda montado sobre su borde inferior)
    foot:     { t: 'n', d: 46,  min: 0,   max: 90 },    // alto del pie (0 = sin pie)
    radius:   { t: 'n', d: 16,  min: 0,   max: 40 },    // redondeo exterior
    iradius:  { t: 'n', d: 8,   min: 0,   max: 30 },    // redondeo de la ventana del chat
    cut:      { t: 'n', d: 22,  min: 0,   max: 60 },    // corte diagonal (esquina superior derecha)
    title:    { t: 's', d: 'CHAT' },
    crest:    { t: 'n', d: 24,  min: 12,  max: 45 },    // ancho del escudo (% del ancho del marco)
    slotw:    { t: 'n', d: 52,  min: 20,  max: 90 },    // ancho del espacio para redes (% del ancho)
    accent:   { t: 'c', d: 'e8112d' },
    panel:    { t: 'c', d: '0e0e11' },
    panelop:  { t: 'n', d: 100, min: 30, max: 100 },
    tint:     { t: 'n', d: 0,   min: 0,  max: 100 },   // velo oscuro dentro de la ventana
    corners:  { t: 'b', d: true },
    texture:  { t: 'b', d: true },
    anim:     { t: 'b', d: true },
    shadow:   { t: 'b', d: true }
  };

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  function coerce(k, raw) {
    var s = SCHEMA[k];
    if (raw === null || raw === undefined) return s.d;
    if (s.t === 'n') { var n = parseFloat(raw); return isNaN(n) ? s.d : clamp(Math.round(n), s.min, s.max); }
    if (s.t === 'b') return !(raw === '0' || raw === 'false' || raw === false);
    if (s.t === 'c') {
      var c = String(raw).replace(/^#/, '').trim().toLowerCase();
      if (/^[0-9a-f]{3}$/.test(c)) c = c.replace(/(.)/g, '$1$1');
      return /^[0-9a-f]{6}$/.test(c) ? c : s.d;
    }
    var str = String(raw).slice(0, 60);
    if (s.opts && s.opts.indexOf(str) === -1) return s.d;
    return str;
  }
  function defaults() { var o = {}; for (var k in SCHEMA) o[k] = SCHEMA[k].d; return o; }
  function fromQuery(q) {
    var p = new URLSearchParams(q || ''), o = defaults();
    for (var k in SCHEMA) if (p.has(k)) o[k] = coerce(k, p.get(k));
    return o;
  }
  function toQuery(o) {
    var p = new URLSearchParams();
    for (var k in SCHEMA) {
      if (o[k] === SCHEMA[k].d) continue;
      p.set(k, SCHEMA[k].t === 'b' ? (o[k] ? '1' : '0') : String(o[k]));
    }
    return p.toString();
  }

  /* ---- Geometría ---------------------------------------------------------- */
  function geometry(W, H, o) {
    var m = o.shadow ? 18 : 0;                       // margen para la sombra
    var x0 = m, y0 = m, x1 = W - m, y1 = H - m;
    var fw = x1 - x0, fh = y1 - y0;
    var head = Math.min(o.head, fh * .45);
    var foot = o.foot;
    // título y escudo: el escudo va centrado sobre la línea cabecera/chat y su mitad superior
    // tiene que quedar siempre por debajo de la palabra del título, sin tocarla
    var tSize = clamp(Math.round(fw * .05), 14, 30);
    var cw = 0, ch = 0, crest = global.RL_CREST;
    if (crest) { cw = fw * o.crest / 100; ch = cw * crest.h / crest.w; }
    var padTop = Math.max(14, head * .12);
    var titleBottom = o.title ? padTop + tSize * .73 : 0;
    var need = titleBottom + (o.title ? Math.max(10, tSize * .5) : 8) + ch / 2;
    if (head < need) { head = need; padTop = Math.max(14, head * .12); head = Math.max(head, padTop + tSize * .73 + Math.max(10, tSize * .5) + ch / 2); }
    var ix = x0 + o.side, iy = y0 + head;
    var iw = Math.max(20, fw - o.side * 2);
    var ih = Math.max(20, fh - head - (foot > 0 ? foot : o.side));
    return { tSize: tSize, padTop: padTop, cw: cw, ch: ch, m: m, x0: x0, y0: y0, x1: x1, y1: y1, head: head, foot: foot, ix: ix, iy: iy, iw: iw, ih: ih,
      ir: Math.min(o.iradius, iw / 2, ih / 2), r: Math.min(o.radius, fw / 4, fh / 4), c: Math.min(o.cut, head - 6, fw / 4) };
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function f(n) { return Math.round(n * 100) / 100; }

  // Medición de texto con las fuentes reales de la página
  var ctx = null;
  function measure(text, font, spacing) {
    try {
      if (!ctx) ctx = document.createElement('canvas').getContext('2d');
      ctx.font = font;
      return ctx.measureText(text).width + spacing * text.length;
    } catch (e) { return text.length * 8; }
  }

  function roundedRectPath(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    return 'M' + f(x + r) + ',' + f(y) + 'H' + f(x + w - r) + 'A' + r + ',' + r + ' 0 0 1 ' + f(x + w) + ',' + f(y + r) +
      'V' + f(y + h - r) + 'A' + r + ',' + r + ' 0 0 1 ' + f(x + w - r) + ',' + f(y + h) +
      'H' + f(x + r) + 'A' + r + ',' + r + ' 0 0 1 ' + f(x) + ',' + f(y + h - r) +
      'V' + f(y + r) + 'A' + r + ',' + r + ' 0 0 1 ' + f(x + r) + ',' + f(y) + 'Z';
  }

  function outerPath(g) {
    var r = g.r, c = g.c;
    var p = 'M' + f(g.x0 + r) + ',' + f(g.y0);
    if (c > 0) p += 'H' + f(g.x1 - c) + 'L' + f(g.x1) + ',' + f(g.y0 + c);
    else p += 'H' + f(g.x1 - r) + 'A' + r + ',' + r + ' 0 0 1 ' + f(g.x1) + ',' + f(g.y0 + r);
    p += 'V' + f(g.y1 - r) + 'A' + r + ',' + r + ' 0 0 1 ' + f(g.x1 - r) + ',' + f(g.y1);
    p += 'H' + f(g.x0 + r) + 'A' + r + ',' + r + ' 0 0 1 ' + f(g.x0) + ',' + f(g.y1 - r);
    p += 'V' + f(g.y0 + r) + 'A' + r + ',' + r + ' 0 0 1 ' + f(g.x0 + r) + ',' + f(g.y0) + 'Z';
    return p;
  }

  /**
   * Devuelve { svg, geo }.
   * opts.noText: omite los textos (los dibuja aparte el exportador PNG) y
   * devuelve opts.texts con la lista para dibujarlos en canvas.
   */
  function build(W, H, o, opts) {
    opts = opts || {};
    var g = geometry(W, H, o);
    var A = '#' + o.accent, P = '#' + o.panel;
    var pa = o.panelop / 100;
    var id = 'rf' + Math.random().toString(36).slice(2, 7);
    var texts = [];
    var D = "'RL Inter Display','RL Inter',system-ui,sans-serif", T = "'RL Inter',system-ui,sans-serif";

    function text(x, y, str, size, weight, fill, spacing, anchor, fam, extra) {
      texts.push({ x: x, y: y, str: str, size: size, weight: weight, fill: fill, spacing: spacing, anchor: anchor || 'start', fam: fam || T });
      if (opts.noText) return '';
      return '<text x="' + f(x) + '" y="' + f(y) + '" font-family="' + fam + '" font-size="' + size + '" font-weight="' + weight +
        '" letter-spacing="' + spacing + '" fill="' + fill + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + (extra || '') + '>' + esc(str) + '</text>';
    }

    var s = [];
    s.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" shape-rendering="geometricPrecision" text-rendering="geometricPrecision">');

    /* defs */
    s.push('<defs>');
    s.push('<linearGradient id="' + id + 'pf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P + '" stop-opacity="' + pa + '"/>' +
      '<stop offset="1" stop-color="' + shade(o.panel, -.35) + '" stop-opacity="' + pa + '"/></linearGradient>');
    s.push('<linearGradient id="' + id + 'hd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".045"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>');
    s.push('<linearGradient id="' + id + 'ac" gradientUnits="userSpaceOnUse" x1="' + f(g.x0 + g.r) + '" y1="0" x2="' + f(g.x0 + (g.x1 - g.x0) * .55) + '" y2="0"><stop offset="0" stop-color="' + A + '"/><stop offset=".55" stop-color="' + A + '" stop-opacity=".5"/><stop offset="1" stop-color="' + A + '" stop-opacity="0"/></linearGradient>');
    s.push('<linearGradient id="' + id + 'sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>');
    s.push('<linearGradient id="' + id + 'hf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>');
    s.push('<mask id="' + id + 'hm"><rect x="' + f(g.x1 - 190) + '" y="' + g.y0 + '" width="190" height="' + f(g.head) + '" fill="url(#' + id + 'hf)"/></mask>');
    s.push('<pattern id="' + id + 'ht" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1" height="6" fill="#fff" fill-opacity=".07"/></pattern>');
    s.push('<mask id="' + id + 'cut"><rect width="' + W + '" height="' + H + '" fill="#fff"/><path d="' + roundedRectPath(g.ix, g.iy, g.iw, g.ih, g.ir) + '" fill="#000"/></mask>');
    s.push('<clipPath id="' + id + 'cl"><path d="' + outerPath(g) + '"/></clipPath>');
    s.push('<filter id="' + id + 'sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#000" flood-opacity=".55"/></filter>');
    s.push('<filter id="' + id + 'gl" x="-200%" y="-50%" width="500%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>');
    s.push('<radialGradient id="' + id + 'rg"><stop offset="0" stop-color="' + A + '" stop-opacity=".13"/><stop offset="1" stop-color="' + A + '" stop-opacity="0"/></radialGradient>');
    s.push('<filter id="' + id + 'ts" x="-10%" y="-40%" width="120%" height="180%"><feDropShadow dx="0" dy="1" stdDeviation="1.2" flood-color="#000" flood-opacity=".6"/></filter>');
    s.push('<filter id="' + id + 'cs" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="3.5" flood-color="#000" flood-opacity=".55"/></filter>');
    s.push('</defs>');

    /* cuerpo del marco (con la ventana recortada) */
    s.push('<g mask="url(#' + id + 'cut)">');
    s.push('<path d="' + outerPath(g) + '" fill="url(#' + id + 'pf)"' + (o.shadow ? ' filter="url(#' + id + 'sh)"' : '') + '/>');
    s.push('<g clip-path="url(#' + id + 'cl)">');
    // brillo suave en la cabecera
    s.push('<rect x="' + g.x0 + '" y="' + g.y0 + '" width="' + f(g.x1 - g.x0) + '" height="' + f(g.head) + '" fill="url(#' + id + 'hd)"/>');
    if (o.texture) s.push('<rect x="' + f(g.x1 - 190) + '" y="' + g.y0 + '" width="190" height="' + f(g.head) + '" fill="url(#' + id + 'ht)" mask="url(#' + id + 'hm)"/>');
    s.push('</g>');
    // filete exterior
    s.push('<path d="' + outerPath(g) + '" fill="none" stroke="#fff" stroke-opacity=".09" stroke-width="1" transform="translate(0,0)"/>');
    s.push('</g>');

    /* acento superior (desde la izquierda) + filo rojo en el corte diagonal */
    var topY = g.y0 + .75;
    var accEnd = g.x0 + (g.x1 - g.x0) * .55;
    s.push('<path d="M' + f(g.x0 + g.r) + ',' + f(topY) + 'H' + f(accEnd) + '" stroke="url(#' + id + 'ac)" stroke-width="2" fill="none"/>');
    if (g.c > 0) {
      s.push('<path d="M' + f(g.x1 - g.c + .5) + ',' + f(g.y0 + .5) + 'L' + f(g.x1 - .5) + ',' + f(g.y0 + g.c - .5) + '" stroke="' + A + '" stroke-width="2" stroke-linecap="round"/>');
      s.push('<path d="M' + f(g.x1 - g.c + .5) + ',' + f(g.y0 + .5) + 'L' + f(g.x1 - .5) + ',' + f(g.y0 + g.c - .5) + '" stroke="' + A + '" stroke-width="4" stroke-opacity=".6" filter="url(#' + id + 'gl)"/>');
    }
    if (o.anim) {
      s.push('<g clip-path="url(#' + id + 'cl)"><rect class="rf-anim" y="' + g.y0 + '" width="90" height="2" fill="url(#' + id + 'sw)">' +
        '<animate attributeName="x" values="' + f(g.x0 - 90) + ';' + f(g.x1) + ';' + f(g.x1) + '" keyTimes="0;.32;1" dur="9s" repeatCount="indefinite"/></rect></g>');
    }

    /* cabecera: título centrado con detalles + escudo debajo */
    var fwid = g.x1 - g.x0, cx = (g.x0 + g.x1) / 2;
    var tSize = g.tSize;
    var tSp = +(tSize * .34).toFixed(1);
    var tFont = '800 ' + tSize + 'px ' + D;
    var title = o.title || '';
    var tw = title ? measure(title, tFont, tSp) - tSp : 0;      // ancho visible (sin el espaciado final)
    var padTop = g.padTop;
    var ty = g.y0 + padTop + tSize * .73;                        // línea base
    var tmid = ty - tSize * .36;                                 // centro óptico del texto

    // resplandor rojo muy tenue detrás del bloque central
    s.push('<g clip-path="url(#' + id + 'cl)"><ellipse cx="' + f(cx) + '" cy="' + f(g.y0 + g.head * .48) + '" rx="' + f(fwid * .36) + '" ry="' + f(g.head * .62) + '" fill="url(#' + id + 'rg)"/></g>');

    if (title) {
      // barras inclinadas (la marca del diseño) a ambos lados, en espejo
      var mh = tSize * .82, sk = mh * .32, gapT = Math.max(12, tSize * .62);
      var markW = sk + 11;
      var mark = '<path d="M' + f(sk) + ',0h4l-' + f(sk) + ',' + f(mh) + 'h-4z" fill="' + A + '" fill-opacity=".42"/>' +
                 '<path d="M' + f(sk + 7) + ',0h4l-' + f(sk) + ',' + f(mh) + 'h-4z" fill="' + A + '"/>';
      var lmx = cx - tw / 2 - gapT - markW, rmx = cx + tw / 2 + gapT + markW;
      s.push('<g transform="translate(' + f(lmx) + ',' + f(tmid - mh / 2) + ')">' + mark + '</g>');
      s.push('<g transform="translate(' + f(rmx) + ',' + f(tmid - mh / 2) + ') scale(-1,1)">' + mark + '</g>');
      // filetes que se desvanecen hacia los costados
      var lineLen = Math.max(0, Math.min(fwid * .2, (fwid / 2 - tw / 2 - gapT - markW) - Math.max(26, o.side + 18) - (g.c > 0 ? g.c * .6 : 0)));
      if (lineLen > 14) {
        var l1 = lmx - 8, r1 = rmx + 8;
        s.push('<linearGradient id="' + id + 'll" gradientUnits="userSpaceOnUse" x1="' + f(l1) + '" y1="0" x2="' + f(l1 - lineLen) + '" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>');
        s.push('<linearGradient id="' + id + 'lr" gradientUnits="userSpaceOnUse" x1="' + f(r1) + '" y1="0" x2="' + f(r1 + lineLen) + '" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>');
        s.push('<path d="M' + f(l1) + ',' + f(tmid) + 'H' + f(l1 - lineLen) + '" stroke="url(#' + id + 'll)" stroke-width="1"/>');
        s.push('<path d="M' + f(r1) + ',' + f(tmid) + 'H' + f(r1 + lineLen) + '" stroke="url(#' + id + 'lr)" stroke-width="1"/>');
        s.push('<rect x="' + f(l1 - 2.5) + '" y="' + f(tmid - 2.5) + '" width="5" height="5" fill="' + A + '" transform="rotate(45 ' + f(l1) + ' ' + f(tmid) + ')"/>');
        s.push('<rect x="' + f(r1 - 2.5) + '" y="' + f(tmid - 2.5) + '" width="5" height="5" fill="' + A + '" transform="rotate(45 ' + f(r1) + ' ' + f(tmid) + ')"/>');
      }
      s.push(text(cx - tw / 2, ty + 1, title, tSize, 800, 'rgba(0,0,0,.6)', tSp, null, D));   // sombra nítida, sin filtro
      s.push(text(cx - tw / 2, ty, title, tSize, 800, '#fff', tSp, null, D));
    }

    /* ventana: hundido + filete */
    var wp = roundedRectPath(g.ix - .5, g.iy - .5, g.iw + 1, g.ih + 1, g.ir + .5);
    s.push('<path d="' + roundedRectPath(g.ix - 1.5, g.iy - 1.5, g.iw + 3, g.ih + 3, g.ir + 1.5) + '" fill="none" stroke="#000" stroke-opacity=".7" stroke-width="2"/>');
    s.push('<path d="' + wp + '" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1"/>');
    if (o.tint > 0) s.push('<path d="' + roundedRectPath(g.ix, g.iy, g.iw, g.ih, g.ir) + '" fill="' + P + '" fill-opacity="' + (o.tint / 100) + '"/>');

    /* esquineros (fuera del área del chat, sobre el marco) */
    if (o.corners) {
      var gp = Math.min(5, o.side / 2), L = clamp(Math.min(g.iw, g.ih) * .06, 10, 22);
      var lx0 = g.ix - gp, ly0 = g.iy - gp, lx1 = g.ix + g.iw + gp, ly1 = g.iy + g.ih + gp;
      var cs = 'fill="none" stroke-width="2" stroke-linecap="square"';
      s.push('<path d="M' + f(lx0) + ',' + f(ly0 + L) + 'V' + f(ly0) + 'H' + f(lx0 + L) + '" stroke="' + A + '" ' + cs + '/>');
      s.push('<path d="M' + f(lx1 - L) + ',' + f(ly0) + 'H' + f(lx1) + 'V' + f(ly0 + L) + '" stroke="#fff" stroke-opacity=".28" ' + cs + '/>');
      s.push('<path d="M' + f(lx0) + ',' + f(ly1 - L) + 'V' + f(ly1) + 'H' + f(lx0 + L) + '" stroke="#fff" stroke-opacity=".28" ' + cs + '/>');
      s.push('<path d="M' + f(lx1 - L) + ',' + f(ly1) + 'H' + f(lx1) + 'V' + f(ly1 - L) + '" stroke="' + A + '" ' + cs + '/>');
    }

    /* escudo de Independiente: centrado y montado sobre la separación cabecera / chat
       (mitad superior sobre la cabecera, mitad inferior sobre el área del chat) */
    var crest = global.RL_CREST;
    if (crest) {
      var cw = g.cw, ch = g.ch;
      var ccx = (g.x0 + g.x1) / 2, ccy = g.iy;
      s.push('<image href="' + crest.src + '" x="' + f(ccx - cw / 2) + '" y="' + f(ccy - ch / 2) + '" width="' + f(cw) + '" height="' + f(ch) + '" preserveAspectRatio="xMidYMid meet" filter="url(#' + id + 'cs)"/>');
      g.crest = { x: ccx - cw / 2, y: ccy - ch / 2, w: cw, h: ch };
    }

    /* pie: espacio reservado para la futura animación de redes sociales (vacío) */
    g.slot = null;
    if (g.foot >= 24) {
      var shh = Math.max(16, Math.round(g.foot - 18));
      var sww = Math.round((g.x1 - g.x0) * o.slotw / 100);
      var sxx = (g.x0 + g.x1) / 2 - sww / 2;
      var syy = g.y1 - g.foot / 2 - shh / 2 + (o.corners ? 1.5 : 0);
      var ce = Math.min(shh * .32, 8);                            // extremos en diagonal, como el corte del marco
      var plate = 'M' + f(sxx + ce) + ',' + f(syy) + 'H' + f(sxx + sww - ce) + 'L' + f(sxx + sww) + ',' + f(syy + shh / 2) +
                  'L' + f(sxx + sww - ce) + ',' + f(syy + shh) + 'H' + f(sxx + ce) + 'L' + f(sxx) + ',' + f(syy + shh / 2) + 'Z';
      s.push('<path d="' + plate + '" fill="#000" fill-opacity=".38"/>');
      s.push('<path d="' + plate + '" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="1"/>');
      s.push('<path d="M' + f(sxx + ce + 6) + ',' + f(syy + .5) + 'H' + f(sxx + sww - ce - 6) + '" stroke="#000" stroke-opacity=".55" stroke-width="1"/>');
      // filos rojos en los extremos
      s.push('<path d="M' + f(sxx + ce) + ',' + f(syy) + 'L' + f(sxx) + ',' + f(syy + shh / 2) + 'L' + f(sxx + ce) + ',' + f(syy + shh) + '" fill="none" stroke="' + A + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>');
      s.push('<path d="M' + f(sxx + sww - ce) + ',' + f(syy) + 'L' + f(sxx + sww) + ',' + f(syy + shh / 2) + 'L' + f(sxx + sww - ce) + ',' + f(syy + shh) + '" fill="none" stroke="' + A + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>');
      // área útil para el contenido futuro (dentro de la placa)
      g.slot = { x: Math.round(sxx + ce + 4), y: Math.round(syy + 2), w: Math.round(sww - ce * 2 - 8), h: Math.round(shh - 4) };
    }

    s.push('</svg>');
    opts.texts = texts;
    return { svg: s.join(''), geo: g, texts: texts };
  }

  function shade(hex, amt) {
    var n = parseInt(hex, 16), r = n >> 16 & 255, gg = n >> 8 & 255, b = n & 255;
    var t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    function m(c) { return Math.round((t - c) * p + c); }
    return 'rgb(' + m(r) + ',' + m(gg) + ',' + m(b) + ')';
  }

  /** Exporta el marco como PNG (con transparencia). */
  function exportPng(W, H, o, scale) {
    scale = scale || 1;
    var res = build(W, H, Object.assign({}, o, { anim: false }), { noText: true });
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas');
        c.width = W * scale; c.height = H * scale;
        var x = c.getContext('2d');
        x.scale(scale, scale);
        x.drawImage(img, 0, 0, W, H);
        res.texts.forEach(function (t) {
          x.font = t.weight + ' ' + t.size + 'px ' + t.fam;
          x.fillStyle = t.fill;
          x.textBaseline = 'alphabetic';
          if ('letterSpacing' in x) {
            x.letterSpacing = t.spacing + 'px';
            x.fillText(t.str, t.x, t.y);
          } else {
            var cx = t.x;
            Array.from(t.str).forEach(function (ch) { x.fillText(ch, cx, t.y); cx += x.measureText(ch).width + t.spacing; });
          }
        });
        c.toBlob(function (b) { b ? resolve(b) : reject(new Error('toBlob')); }, 'image/png');
      };
      img.onerror = reject;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(res.svg);
    });
  }

  global.RLFrame = { SCHEMA: SCHEMA, defaults: defaults, fromQuery: fromQuery, toQuery: toQuery, coerce: coerce,
    geometry: geometry, build: build, exportPng: exportPng };
})(window);
