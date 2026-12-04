/* ==========================================================================
   Mensajes del chat de Twitch sobre fondo transparente.
   Se conecta al chat oficial de Twitch (modo anónimo, solo lectura) y muestra
   únicamente los mensajes: insignias, nombre con su color, texto y emotes.
   Sin fondo, sin encabezado, sin caja de escritura y sin notificaciones.
   ========================================================================== */
(function (global) {
  'use strict';

  var Irc = global.RLIrc, Emotes = global.RLEmotes;

  // Insignias globales de Twitch (imágenes oficiales)
  var BADGE = 'https://static-cdn.jtvnw.net/badges/v1/';
  var BADGES = {
    broadcaster: '5527c58c-fb7d-422d-b71b-f309dcb85cc1',
    moderator: '3267646d-33f0-4b17-b3df-f923a41db1d0',
    lead_moderator: '3267646d-33f0-4b17-b3df-f923a41db1d0',
    vip: 'b817aba4-fad8-49e2-b88a-7cc744dfa6ec',
    partner: 'd12a2e27-16f6-41d0-ab77-b780518f00a3',
    staff: 'd97c37bd-a6f5-4c38-8f57-4e4bef88af34',
    founder: '511b78a9-ab37-472f-9569-457753bbe7d3',
    subscriber: '5d9f2208-5dd8-11e7-8513-2ff4adfae661',
    premium: 'bbbe0db0-a598-423e-86d0-f9fb98ca1933',
    turbo: 'bd444ec6-8f34-4bf9-91f4-af1e3428d80f'
  };
  var BADGE_ORDER = ['broadcaster', 'lead_moderator', 'moderator', 'vip', 'staff', 'partner', 'founder', 'subscriber', 'premium', 'turbo'];

  var DEFAULT_COLORS = ['#FF0000', '#0000FF', '#008000', '#B22222', '#FF7F50', '#9ACD32', '#FF4500', '#2E8B57', '#DAA520', '#D2691E', '#5F9EA0', '#1E90FF', '#FF69B4', '#8A2BE2', '#00FF7F'];

  function hashColor(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return DEFAULT_COLORS[Math.abs(h) % DEFAULT_COLORS.length];
  }

  // Aclara los colores muy oscuros para que se lean sobre cualquier fondo (igual que hace Twitch en modo oscuro)
  function readable(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#fff';
    var n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, h = 0, s = 0;
    if (max !== min) {
      var d = max - min;
      s = l > .5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    var lum = .2126 * r + .7152 * g + .0722 * b;
    if (lum < .5) l = Math.min(.8, l + (.5 - lum) * .9);
    if (l < .55) l = .55;
    return 'hsl(' + Math.round(h * 360) + ',' + Math.round(s * 100) + '%,' + Math.round(l * 100) + '%)';
  }

  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }

  function body(text, emotesTag) {
    var frag = document.createDocumentFragment();
    var chars = Array.from(text), list = Irc.parseEmotes(emotesTag), cursor = 0;
    function emote(url, name) {
      var img = new Image();
      img.className = 'em'; img.alt = name; img.src = url;
      img.onerror = function () { img.replaceWith(document.createTextNode(name)); };
      frag.appendChild(img);
    }
    function words(seg) {
      if (!seg) return;
      var parts = seg.split(/(\s+)/), buf = '';
      parts.forEach(function (w) {
        if (!w) return;
        var tp = !/^\s+$/.test(w) && Emotes.get(w);
        if (tp) { if (buf) { frag.appendChild(document.createTextNode(buf)); buf = ''; } emote(tp.url, w); }
        else buf += w;
      });
      if (buf) frag.appendChild(document.createTextNode(buf));
    }
    list.forEach(function (e) {
      if (e.start < cursor) return;
      words(chars.slice(cursor, e.start).join(''));
      emote(Emotes.twitchUrl(e.id), chars.slice(e.start, e.end + 1).join(''));
      cursor = e.end + 1;
    });
    words(chars.slice(cursor).join(''));
    return frag;
  }

  function start(container, channel, opts) {
    opts = opts || {};
    var MAX = 60;
    var client = null;

    function add(m) {
      var t = m.tags, login = (t.login || m.nick || '').toLowerCase();
      var text = m.params[1] || '';
      var action = /^\u0001ACTION ([\s\S]*)\u0001$/.exec(text);
      if (action) text = action[1];

      var line = el('div', 'msg');
      line.dataset.id = t.id || '';
      line.dataset.user = t['user-id'] || '';

      var badges = Irc.parseBadges(t.badges);
      BADGE_ORDER.forEach(function (k) {
        if (!badges[k] || !BADGES[k]) return;
        if (k === 'moderator' && badges.lead_moderator) return;
        var b = new Image();
        b.className = 'bd'; b.alt = ''; b.src = BADGE + BADGES[k] + '/2';
        b.onerror = function () { b.remove(); };
        line.appendChild(b);
      });

      var color = readable(t.color || hashColor(login));
      var name = el('span', 'nm');
      name.style.color = color;
      name.textContent = t['display-name'] || login;
      line.appendChild(name);
      if (!action) line.appendChild(document.createTextNode(': '));
      else line.appendChild(document.createTextNode(' '));

      var tx = el('span', 'tx');
      if (action) tx.style.color = color;
      tx.appendChild(body(text, t.emotes));
      line.appendChild(tx);

      container.appendChild(line);
      while (container.childNodes.length > MAX) container.removeChild(container.firstChild);
    }

    function removeWhere(fn) {
      Array.prototype.slice.call(container.childNodes).forEach(function (n) { if (fn(n)) n.remove(); });
    }

    function handle(m) {
      if (m.command === 'PRIVMSG') add(m);
      else if (m.command === 'CLEARMSG') { var id = m.tags['target-msg-id']; removeWhere(function (n) { return n.dataset.id === id; }); }
      else if (m.command === 'CLEARCHAT') {
        var uid = m.tags['target-user-id'];
        if (uid) removeWhere(function (n) { return n.dataset.user === uid; });
        else container.innerHTML = '';
      }
      // Las notificaciones (subs, raids, anuncios, etc.) no se muestran.
    }

    client = new Irc.TwitchChat(channel, {
      message: handle,
      status: function (s) { global.__chatStatus = s; },
      room: function (id) { Emotes.load(id); }
    });
    client.connect();
    return { handle: handle, stop: function () { client.disconnect(); } };
  }

  global.RLMessages = { start: start };
})(window);
