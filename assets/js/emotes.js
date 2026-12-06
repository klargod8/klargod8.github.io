/* ==========================================================================
   REDLINE CHAT — Emotes
   · Twitch: vienen indicados en cada mensaje (no requiere nada extra).
   · 7TV, BetterTTV y FrankerFaceZ: se descargan sus listas públicas (globales
     + las del canal). Si alguna falla, el chat sigue funcionando igual.
   ========================================================================== */
(function (global) {
  'use strict';

  var map = Object.create(null);   // nombre → { url, zw }
  var loadedFor = null;

  function twitchUrl(id) {
    return 'https://static-cdn.jtvnw.net/emoticons/v2/' + id + '/default/dark/3.0';
  }

  function fetchJson(url, ms) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 8000);
    return fetch(url, ctrl ? { signal: ctrl.signal } : {})
      .then(function (r) { clearTimeout(t); if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function () { clearTimeout(t); return null; });
  }

  function abs(u) { return u && u.indexOf('//') === 0 ? 'https:' + u : u; }

  function add(name, url, zw, priority) {
    if (!name || !url) return;
    var cur = map[name];
    if (cur && cur.p > priority) return;   // los del canal pisan a los globales
    map[name] = { url: url, zw: !!zw, p: priority };
  }

  /* -- 7TV --------------------------------------------------------------- */
  function seventv(set, prio) {
    if (!set || !set.emotes) return;
    set.emotes.forEach(function (e) {
      var d = e.data || {};
      var host = d.host;
      if (!host || !host.url) return;
      var files = (host.files || []).filter(function (f) { return /\.webp$/.test(f.name); });
      var pick = files.filter(function (f) { return /^4x/.test(f.name); })[0] || files[files.length - 1];
      if (!pick) return;
      // flag 256 = zero‑width (se superpone al emote anterior)
      add(e.name, abs(host.url) + '/' + pick.name, ((e.flags | 0) & 1) || ((d.flags | 0) & 256), prio);
    });
  }

  /* -- BTTV -------------------------------------------------------------- */
  var BTTV_ZW = { 'SoSnowy': 1, 'IceCold': 1, 'SantaHat': 1, 'TopHat': 1, 'ReinDeer': 1, 'CandyCane': 1, 'cvMask': 1, 'cvHazmat': 1 };
  function bttv(list, prio) {
    (list || []).forEach(function (e) {
      add(e.code, 'https://cdn.betterttv.net/emote/' + e.id + '/3x', BTTV_ZW[e.code], prio);
    });
  }

  /* -- FFZ --------------------------------------------------------------- */
  function ffz(data, prio) {
    if (!data || !data.sets) return;
    Object.keys(data.sets).forEach(function (k) {
      (data.sets[k].emoticons || []).forEach(function (e) {
        var u = e.animated ? (e.animated['4'] || e.animated['2'] || e.animated['1']) : (e.urls['4'] || e.urls['2'] || e.urls['1']);
        add(e.name, abs(u), false, prio);
      });
    });
  }

  /** Carga las listas globales y las del canal (por id numérico de Twitch). */
  function load(roomId) {
    if (loadedFor === roomId) return Promise.resolve();
    loadedFor = roomId;
    return Promise.all([
      fetchJson('https://7tv.io/v3/emote-sets/global').then(function (d) { seventv(d, 1); }),
      fetchJson('https://7tv.io/v3/users/twitch/' + roomId).then(function (d) { seventv(d && d.emote_set, 3); }),
      fetchJson('https://api.betterttv.net/3/cached/emotes/global').then(function (d) { bttv(d, 1); }),
      fetchJson('https://api.betterttv.net/3/cached/users/twitch/' + roomId).then(function (d) {
        if (d) { bttv(d.channelEmotes, 2); bttv(d.sharedEmotes, 2); }
      }),
      fetchJson('https://api.frankerfacez.com/v1/set/global').then(function (d) { ffz(d, 0); }),
      fetchJson('https://api.frankerfacez.com/v1/room/id/' + roomId).then(function (d) { ffz(d, 2); })
    ]);
  }

  function get(name) { return map[name] || null; }
  function count() { return Object.keys(map).length; }

  global.RLEmotes = { load: load, get: get, count: count, twitchUrl: twitchUrl };
})(window);
