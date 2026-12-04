/* ==========================================================================
   REDLINE CHAT — Conexión con el chat de Twitch
   Se usa la interfaz oficial de chat de Twitch (IRC sobre WebSocket) en modo
   anónimo de solo lectura: no hace falta cuenta, token ni contraseña. Es el
   mismo método que usan los overlays de chat más populares.
   ========================================================================== */
(function (global) {
  'use strict';

  var TAG_UNESCAPE = { ':': ';', 's': ' ', '\\': '\\', 'r': '\r', 'n': '\n' };

  function unescapeTag(v) {
    if (!v) return '';
    return v.replace(/\\(.?)/g, function (_, c) {
      return c in TAG_UNESCAPE ? TAG_UNESCAPE[c] : c;
    });
  }

  /** Convierte una línea IRC cruda en un objeto. */
  function parse(line) {
    var msg = { raw: line, tags: {}, prefix: '', nick: '', command: '', params: [] };
    var pos = 0, next;

    if (line.charAt(0) === '@') {
      next = line.indexOf(' ');
      var rawTags = line.slice(1, next).split(';');
      for (var i = 0; i < rawTags.length; i++) {
        var eq = rawTags[i].indexOf('=');
        if (eq === -1) msg.tags[rawTags[i]] = '';
        else msg.tags[rawTags[i].slice(0, eq)] = unescapeTag(rawTags[i].slice(eq + 1));
      }
      pos = next + 1;
    }
    while (line.charAt(pos) === ' ') pos++;

    if (line.charAt(pos) === ':') {
      next = line.indexOf(' ', pos);
      msg.prefix = line.slice(pos + 1, next);
      var bang = msg.prefix.indexOf('!');
      msg.nick = bang > -1 ? msg.prefix.slice(0, bang) : msg.prefix;
      pos = next + 1;
      while (line.charAt(pos) === ' ') pos++;
    }

    next = line.indexOf(' ', pos);
    if (next === -1) { msg.command = line.slice(pos); return msg; }
    msg.command = line.slice(pos, next);
    pos = next + 1;

    while (pos < line.length) {
      while (line.charAt(pos) === ' ') pos++;
      if (line.charAt(pos) === ':') { msg.params.push(line.slice(pos + 1)); break; }
      next = line.indexOf(' ', pos);
      if (next === -1) { msg.params.push(line.slice(pos)); break; }
      msg.params.push(line.slice(pos, next));
      pos = next + 1;
    }
    return msg;
  }

  /** badges="moderator/1,subscriber/12" → { moderator: '1', subscriber: '12' } */
  function parseBadges(str) {
    var out = {};
    if (!str) return out;
    str.split(',').forEach(function (b) {
      var p = b.split('/');
      if (p[0]) out[p[0]] = p[1] || '';
    });
    return out;
  }

  /** emotes="25:0-4,12-16/1902:6-10" → [{id, start, end}] ordenado */
  function parseEmotes(str) {
    var list = [];
    if (!str) return list;
    str.split('/').forEach(function (group) {
      var c = group.indexOf(':');
      if (c === -1) return;
      var id = group.slice(0, c);
      group.slice(c + 1).split(',').forEach(function (r) {
        var d = r.split('-');
        var s = parseInt(d[0], 10), e = parseInt(d[1], 10);
        if (!isNaN(s) && !isNaN(e)) list.push({ id: id, start: s, end: e });
      });
    });
    return list.sort(function (a, b) { return a.start - b.start; });
  }

  /* ------------------------------------------------------------------------
     Cliente: maneja conexión, reconexión automática y keep‑alive.
     ------------------------------------------------------------------------ */
  function TwitchChat(channel, handlers) {
    this.channel = channel;
    this.h = handlers || {};
    this.ws = null;
    this.retry = 0;
    this.closed = false;
    this.pingTimer = null;
    this.pongTimer = null;
    this.reconnectTimer = null;
  }

  TwitchChat.URL = 'wss://irc-ws.chat.twitch.tv:443';

  TwitchChat.prototype.connect = function () {
    var self = this;
    this.closed = false;
    clearTimeout(this.reconnectTimer);
    this._emit('status', 'connecting');

    var ws;
    try { ws = new WebSocket(TwitchChat.URL); }
    catch (e) { return this._scheduleReconnect(); }
    this.ws = ws;

    ws.onopen = function () {
      // Login anónimo (justinfan + número aleatorio) — solo lectura.
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      ws.send('PASS SCHMOOPIIE');
      ws.send('NICK justinfan' + (10000 + Math.floor(Math.random() * 80000)));
      ws.send('JOIN #' + self.channel);
      self._startKeepAlive();
    };

    ws.onmessage = function (ev) {
      String(ev.data).split('\r\n').forEach(function (line) {
        if (line) self._handle(parse(line));
      });
    };

    ws.onclose = function () {
      self._stopKeepAlive();
      if (self.ws !== ws) return;
      self._emit('status', 'disconnected');
      if (!self.closed) self._scheduleReconnect();
    };

    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  };

  TwitchChat.prototype.disconnect = function () {
    this.closed = true;
    this._stopKeepAlive();
    clearTimeout(this.reconnectTimer);
    if (this.ws) { try { this.ws.close(); } catch (e) {} }
    this.ws = null;
  };

  TwitchChat.prototype._scheduleReconnect = function () {
    var self = this;
    var delay = Math.min(30000, 1000 * Math.pow(2, this.retry++)) + Math.random() * 500;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(function () { self.connect(); }, delay);
  };

  TwitchChat.prototype._startKeepAlive = function () {
    var self = this;
    this._stopKeepAlive();
    // Si en 10 s no hay PONG, la conexión está muerta: se reconecta.
    this.pingTimer = setInterval(function () {
      if (!self.ws || self.ws.readyState !== 1) return;
      self.ws.send('PING :redline');
      clearTimeout(self.pongTimer);
      self.pongTimer = setTimeout(function () { try { self.ws.close(); } catch (e) {} }, 10000);
    }, 120000);
  };

  TwitchChat.prototype._stopKeepAlive = function () {
    clearInterval(this.pingTimer);
    clearTimeout(this.pongTimer);
  };

  TwitchChat.prototype._emit = function (name, a, b) {
    if (typeof this.h[name] === 'function') this.h[name](a, b);
  };

  TwitchChat.prototype._handle = function (m) {
    switch (m.command) {
      case 'PING':
        if (this.ws) this.ws.send('PONG :' + (m.params[0] || 'tmi.twitch.tv'));
        break;
      case 'PONG':
        clearTimeout(this.pongTimer);
        break;
      case 'RECONNECT':
        try { this.ws.close(); } catch (e) {}
        break;
      case 'ROOMSTATE':
        this.retry = 0;
        this._emit('status', 'connected');
        if (m.tags['room-id']) this._emit('room', m.tags['room-id']);
        break;
      case 'NOTICE':
        this._emit('notice', m);
        break;
      default:
        this._emit('message', m);
    }
  };

  global.RLIrc = {
    parse: parse,
    parseBadges: parseBadges,
    parseEmotes: parseEmotes,
    unescapeTag: unescapeTag,
    TwitchChat: TwitchChat
  };
})(typeof window !== 'undefined' ? window : globalThis);
