/* ==========================================================================
   REDLINE FRAME — Configurador
   ========================================================================== */
(function () {
  'use strict';

  var F = window.RLFrame;
  var STORE = 'redline-web:settings:v2', STORE_CH = 'redline-web:channel', STORE_TH = 'redline-web:theme';
  var OVERLAP = 4;   // px que el chat se mete por debajo del marco (oculta los bordes)
  var $ = function (id) { return document.getElementById(id); };

  var S;
  if (location.search.length > 1) S = F.fromQuery(location.search);
  else { var sv = null; try { sv = localStorage.getItem(STORE); } catch (e) {} S = F.fromQuery(sv || ''); }
  var channel = '', theme = 'dark';
  var qp = new URLSearchParams(location.search);
  try { channel = qp.get('channel') || localStorage.getItem(STORE_CH) || ''; theme = qp.get('theme') || localStorage.getItem(STORE_TH) || 'dark'; } catch (e) {}
  if (theme !== 'light') theme = 'dark';
  var mockMode = 'real';

  /* ---- Interfaz ---------------------------------------------------------- */
  var UI = [
    null,
    { title: 'Medidas', items: [
      { type: 'size' },
      { k: 'side', type: 'range', label: 'Grosor de los laterales', min: 4, max: 40, unit: ' px' },
      { k: 'head', type: 'range', label: 'Alto de la cabecera', min: 40, max: 200, unit: ' px' },
      { k: 'foot', type: 'range', label: 'Alto del pie', min: 0, max: 80, unit: ' px', fmt: function (v) { return v === 0 ? 'Sin pie' : v < 24 ? v + ' px (sin espacio para redes)' : v + ' px'; } }
    ]},
    { title: 'Forma', items: [
      { k: 'radius', type: 'range', label: 'Redondeo exterior', min: 0, max: 36, unit: ' px' },
      { k: 'iradius', type: 'range', label: 'Redondeo de la ventana', min: 0, max: 24, unit: ' px' },
      { k: 'cut', type: 'range', label: 'Corte diagonal', min: 0, max: 50, unit: ' px', fmt: function (v) { return v ? v + ' px' : 'Sin corte'; } }
    ]},
    { title: 'Encabezado', items: [
      { k: 'title', type: 'text', label: 'Título', ph: 'CHAT' },
      { k: 'crest', type: 'range', label: 'Tamaño del escudo', min: 12, max: 45, unit: ' %' }
    ]},
    { title: 'Espacio para redes', items: [
      { k: 'slotw', type: 'range', label: 'Ancho del espacio', min: 20, max: 90, unit: ' %',
        hint: 'Queda vacío y reservado en el centro del pie para agregar la animación de redes más adelante.' }
    ]},
    { title: 'Colores', items: [
      { k: 'accent', type: 'color', label: 'Color de acento', swatches: ['e8112d', 'ff2442', 'c8102e', 'ff4655', 'b0001e', 'ff5a36'] },
      { k: 'panel', type: 'color', label: 'Color del marco', swatches: ['0e0e11', '08080a', '141418', '1a1a1f', '1a1012'] },
      { k: 'panelop', type: 'range', label: 'Opacidad del marco', min: 30, max: 100, unit: ' %' },
      { k: 'tint', type: 'range', label: 'Velo dentro de la ventana', min: 0, max: 100, unit: ' %', fmt: function (v) { return v ? v + ' %' : 'Transparente'; },
        hint: 'Dejalo en "Transparente" para ver el chat tal cual es. Subilo solo si usás un chat con fondo transparente.' }
    ]},
    { title: 'Detalles', items: [
      { k: 'corners', type: 'toggle', label: 'Esquineros', sub: 'Marcas en las esquinas de la ventana' },
      { k: 'texture', type: 'toggle', label: 'Textura diagonal', sub: 'En la cabecera, muy sutil' },
      { k: 'anim', type: 'toggle', label: 'Animaciones', sub: 'Destello en el filete y punto "en vivo"' },
      { k: 'shadow', type: 'toggle', label: 'Sombra exterior', sub: 'Agrega 18 px de margen alrededor' }
    ]},
    { title: 'Tu canal', items: [
      { type: 'channel', label: 'Canal de Twitch', ph: 'nombre_del_canal', hint: 'El chat oficial de Twitch de este canal aparece dentro del marco.' },
      { type: 'theme', label: 'Tema del chat de Twitch' }
    ]}
  ];

  UI[0] = UI.pop();

  var refs = [];
  function h(tag, attrs, html) {
    var e = document.createElement(tag);
    for (var a in attrs || {}) { if (a === 'class') e.className = attrs[a]; else e.setAttribute(a, attrs[a]); }
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function fill(input) { input.style.setProperty('--p', ((input.value - input.min) / (input.max - input.min) * 100) + '%'); }

  function build() {
    var host = $('controls');
    host.innerHTML = '';
    refs = [];
    UI.forEach(function (sec) {
      var s = h('div', { class: 'section' });
      s.appendChild(h('h2', {}, sec.title));
      sec.items.forEach(function (it) { var c = control(it); s.appendChild(c); if (it.showIf) refs.push([c, it.showIf]); });
      host.appendChild(s);
    });
    var reset = h('button', { class: 'reset', type: 'button' }, 'Restablecer valores por defecto');
    reset.onclick = function () { S = F.defaults(); build(); changed(); };
    host.appendChild(reset);
    vis();
  }
  function vis() { refs.forEach(function (r) { r[0].style.display = r[1]() ? '' : 'none'; }); }

  function control(it) {
    var k = it.k, wrap, input;
    if (it.type === 'toggle') {
      wrap = h('label', { class: 'toggle' });
      wrap.appendChild(h('span', {}, it.label + '<small>' + it.sub + '</small>'));
      input = h('input', { type: 'checkbox' });
      input.checked = !!S[k];
      input.onchange = function () { S[k] = input.checked; changed(); };
      wrap.appendChild(input);
      wrap.appendChild(h('span', { class: 'sw' }));
      return wrap;
    }
    wrap = h('div', { class: 'field' });

    if (it.type === 'size') {
      wrap.appendChild(h('div', { class: 'label' }, '<span>Tamaño total del marco</span>'));
      var row = h('div', { class: 'size-row' });
      ['w', 'h'].forEach(function (key) {
        var box = h('div', { class: 'num' });
        var inp = h('input', { class: 'text', type: 'number', min: F.SCHEMA[key].min, max: F.SCHEMA[key].max, step: 10 });
        inp.value = S[key];
        inp.oninput = function () { var v = F.coerce(key, inp.value); if (+inp.value >= F.SCHEMA[key].min) { S[key] = v; changed(); } };
        inp.onblur = function () { inp.value = S[key]; };
        box.appendChild(inp);
        box.appendChild(h('span', {}, key === 'w' ? 'ancho' : 'alto'));
        row.appendChild(box);
      });
      wrap.appendChild(row);
      var pr = h('div', { class: 'presets' });
      [[400, 760, 'Angosto'], [460, 860, 'Estándar'], [520, 980, 'Amplio'], [360, 600, 'Compacto'], [700, 420, 'Horizontal']].forEach(function (p) {
        var b = h('button', { type: 'button' }, p[2] + ' · ' + p[0] + '×' + p[1]);
        b.onclick = function () { S.w = p[0]; S.h = p[1]; build(); changed(); };
        pr.appendChild(b);
      });
      wrap.appendChild(pr);
      wrap.appendChild(h('div', { class: 'hint' }, 'Usá estas mismas medidas como ancho y alto de la fuente en OBS.'));
      return wrap;
    }

    var lab = h('label', {}, '<span>' + it.label + '</span>');
    var val = h('span', { class: 'val' });
    lab.appendChild(val);
    wrap.appendChild(lab);

    switch (it.type) {
      case 'theme': {
        var tseg = h('div', { class: 'seg' });
        [['dark', 'Oscuro'], ['light', 'Claro']].forEach(function (o) {
          var b = h('button', { type: 'button' }, o[1]);
          if (theme === o[0]) b.classList.add('on');
          b.onclick = function () {
            theme = o[0];
            try { localStorage.setItem(STORE_TH, theme); } catch (e) {}
            tseg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
            changed();
          };
          tseg.appendChild(b);
        });
        wrap.appendChild(tseg);
        break;
      }
      case 'channel':
        input = h('input', { class: 'text', type: 'text', placeholder: it.ph, spellcheck: 'false' });
        input.value = channel;
        input.oninput = function () {
          channel = input.value.trim().replace(/^#|^@/, '').replace(/^https?:\/\/(www\.)?twitch\.tv\//i, '').split(/[/?#\s]/)[0].toLowerCase();
          try { localStorage.setItem(STORE_CH, channel); } catch (e) {}
          changedChannel();
        };
        wrap.appendChild(input);
        break;
      case 'text':
        input = h('input', { class: 'text', type: 'text', placeholder: it.ph, maxlength: '40', spellcheck: 'false' });
        input.value = S[k];
        input.oninput = function () { S[k] = input.value; changed(); };
        wrap.appendChild(input);
        break;
      case 'range':
        input = h('input', { type: 'range', min: it.min, max: it.max, step: 1 });
        input.value = S[k];
        var show = function () { val.textContent = it.fmt ? it.fmt(+input.value) : input.value + (it.unit || ''); fill(input); };
        input.oninput = function () { S[k] = +input.value; show(); changed(); };
        show();
        wrap.appendChild(input);
        break;
      case 'seg': {
        var seg = h('div', { class: 'seg' });
        it.opts.forEach(function (o) {
          var b = h('button', { type: 'button' }, o[1]);
          if (S[k] === o[0]) b.classList.add('on');
          b.onclick = function () { S[k] = o[0]; seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); changed(); };
          seg.appendChild(b);
        });
        wrap.appendChild(seg);
        break;
      }
      case 'color': {
        var cr = h('div', { class: 'color' });
        var picker = h('input', { type: 'color' });
        var hex = h('input', { class: 'text', type: 'text', maxlength: '7', spellcheck: 'false' });
        var sw = h('div', { class: 'swatches' });
        var set = function (v, from) {
          S[k] = v;
          if (from !== 'picker') picker.value = '#' + v;
          if (from !== 'hex') hex.value = '#' + v.toUpperCase();
          sw.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === v); });
          changed();
        };
        picker.oninput = function () { set(picker.value.slice(1).toLowerCase(), 'picker'); };
        hex.oninput = function () { if (/^#?[0-9a-f]{6}$/i.test(hex.value.trim())) set(F.coerce(k, hex.value), 'hex'); };
        hex.onblur = function () { hex.value = '#' + S[k].toUpperCase(); };
        it.swatches.forEach(function (c) {
          var b = h('button', { type: 'button', 'data-v': c, title: '#' + c.toUpperCase() });
          b.style.background = '#' + c;
          b.onclick = function () { set(c); };
          sw.appendChild(b);
        });
        cr.appendChild(picker); cr.appendChild(hex);
        wrap.appendChild(cr); wrap.appendChild(sw);
        picker.value = '#' + S[k]; hex.value = '#' + S[k].toUpperCase();
        sw.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === S[k]); });
        break;
      }
    }
    if (it.hint) wrap.appendChild(h('div', { class: 'hint' }, it.hint));
    return wrap;
  }

  /* ---- Vista previa -------------------------------------------------------- */
  var MOCK_LINES = [
    ['#ff7f50', 'Brunito', 'buenas! llegué recién'],
    ['#1e90ff', 'ElTanoGamer', 'qué jugada eso último'],
    ['#9acd32', 'nachoplays', 'jajaja no puedo'],
    ['#ff69b4', 'MaruVidal', 'el marco quedó tremendo 🔥'],
    ['#b98aff', 'ZeroLag', 'gg wp'],
    ['#daa520', 'Kiara', 'saludos desde Córdoba!'],
    ['#00c8a0', 'tomi_rush', 'cuándo es el próximo stream?'],
    ['#ff4a5e', 'Lucia_Rojas', 'se lee perfecto el chat así'],
    ['#5f9ea0', 'Sofi_Arg', 'recuerden seguir el canal ❤️'],
    ['#2e8b57', 'nicolasfps', 'vamos que se puede'],
    ['#ff8fb1', 'sakura_7', 'qué lindo diseño'],
    ['#7fd1ff', 'pibe_nuevo', 'primera vez que entro, hola!']
  ];
  var realFrame = null;
  function canEmbed() { return /^https:$/.test(location.protocol) && !!channel; }
  function realSrc() {
    return 'https://www.twitch.tv/embed/' + encodeURIComponent(channel) + '/chat?parent=' + encodeURIComponent(location.hostname) + (theme === 'dark' ? '&darkpopout' : '');
  }
  function renderMock(g) {
    var m = $('mockchat');
    var wantReal = mockMode === 'real' && canEmbed();
    if (!realFrame) {
      realFrame = document.createElement('iframe');
      realFrame.className = 'mock';
      realFrame.style.border = '0';
      realFrame.title = 'Tu chat de Twitch';
      m.parentNode.insertBefore(realFrame, m);
    }
    realFrame.style.display = wantReal ? '' : 'none';
    if (wantReal) {
      realFrame.style.left = (g.ix - OVERLAP) + 'px'; realFrame.style.top = (g.iy - OVERLAP) + 'px';
      realFrame.style.width = (g.iw + OVERLAP * 2) + 'px'; realFrame.style.height = (g.ih + OVERLAP * 2) + 'px';
      if (realFrame.getAttribute('src') !== realSrc()) realFrame.setAttribute('src', realSrc());
    }
    if (wantReal) { m.style.display = 'none'; return; }
    var mode = mockMode === 'real' ? theme : mockMode;
    renderMockInner(m, g, mode);
  }
  function renderMockInner(m, g, mode) {
    var mockMode_ = mode;
    m.className = 'mock ' + mockMode_;
    m.style.display = mockMode_ === 'none' ? 'none' : '';
    m.style.left = (g.ix - OVERLAP) + 'px';
    m.style.top = (g.iy - OVERLAP) + 'px';
    m.style.width = (g.iw + OVERLAP * 2) + 'px';
    m.style.height = (g.ih + OVERLAP * 2) + 'px';
    if (!m.childNodes.length || m.dataset.mode !== mockMode_) {
      m.dataset.mode = mockMode_;
      var html = '<span class="lbl">' + (mockMode === 'real' ? (channel ? 'Tu chat aparece al publicar la página' : 'Escribí tu canal en el panel') : 'Chat de ejemplo') + '</span>';
      for (var i = 0; i < 3; i++) MOCK_LINES.forEach(function (l) {
        html += '<div class="ln"><b style="color:' + l[0] + '">' + l[1] + '</b><i>:</i> ' + l[2] + '</div>';
      });
      html += '<div class="bar"></div>';
      m.innerHTML = html;
    }
  }

  function fitCanvas() {
    var vp = $('viewport'), cv = $('canvas');
    var aw = vp.clientWidth - 56, ah = vp.clientHeight - 64;
    var sc = Math.min(1, aw / S.w, ah / S.h);
    cv.style.transform = 'scale(' + sc + ')';
    $('dimtag').textContent = S.w + ' × ' + S.h + ' px' + (sc < 1 ? '  ·  vista al ' + Math.round(sc * 100) + ' %' : '');
    $('dimtag').style.transform = 'scale(' + (1 / sc) + ')';
    $('dimtag').style.transformOrigin = 'left bottom';
  }

  function render() {
    var cv = $('canvas');
    cv.style.width = S.w + 'px';
    cv.style.height = S.h + 'px';
    var res = F.build(S.w, S.h, S);
    $('frm').innerHTML = res.svg;
    renderMock(res.geo);
    fitCanvas();
    $('ow').textContent = S.w;
    $('oh').textContent = S.h;
  }

  /* ---- Salida -------------------------------------------------------------- */
  function base(file) { return location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '') + file; }
  function frameUrl() {
    var p = new URLSearchParams();
    p.set('channel', channel || 'TU_CANAL');
    if (theme === 'light') p.set('theme', 'light');
    var q = F.toQuery(S);
    return base('') + '?' + p.toString() + (q ? '&' + q : '');
  }

  function renderHelp() {
    $('help').innerHTML = (channel ? '' : '<span class="warn">Escribí el nombre de tu canal en el panel.</span> ') +
      'En OBS: <b>Fuentes → + → Navegador</b>, pegá la dirección en <b>URL</b> y poné <b>ancho ' + S.w + '</b> y <b>alto ' + S.h + '</b>. El marco y el chat oficial de Twitch aparecen juntos.';
  }
  function changedChannel() { $('url').textContent = frameUrl(); renderHelp(); render(); }

  var postSave;
  function changed() {
    render();
    $('url').textContent = frameUrl();
    renderHelp();
    vis();
    clearTimeout(postSave);
    postSave = setTimeout(function () { try { localStorage.setItem(STORE, F.toQuery(S)); } catch (e) {} }, 300);
  }

  function toast(t) { var e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(e._t); e._t = setTimeout(function () { e.classList.remove('show'); }, 1800); }
  function copy(s, msg) {
    var done = function () { toast(msg); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(s).then(done, function () { fb(s); done(); });
    else { fb(s); done(); }
  }
  function fb(s) { var t = document.createElement('textarea'); t.value = s; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e) {} t.remove(); }

  $('copy').onclick = function () { copy(frameUrl(), channel ? 'Dirección copiada — pegala en OBS' : 'Copiada (todavía sin canal)'); };
  function segBind(id, fn) {
    var seg = $(id);
    seg.querySelectorAll('button').forEach(function (b) {
      b.onclick = function () { seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); fn(b.dataset.v); };
    });
  }
  segBind('mock', function (v) { mockMode = v; render(); });
  segBind('bg', function (v) { $('viewport').className = 'viewport bg-' + v; });
  window.addEventListener('resize', fitCanvas);

  build();
  changed();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);
})();
