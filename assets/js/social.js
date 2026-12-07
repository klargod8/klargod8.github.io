/* ==========================================================================
   Redes sociales en la placa inferior del marco.
   Se muestran de a una: entra desde la derecha, queda ~40 s y sale hacia la
   izquierda; después entra la siguiente. Íconos lineales genéricos (no son
   los logos de las marcas), en el color de acento del marco.
   ========================================================================== */
(function (global) {
  'use strict';

  var ICONS = {
    // logo de Instagram
    camera: '<rect x="2.2" y="2.2" width="15.6" height="15.6" rx="4.6"/><circle cx="10" cy="10" r="3.9"/><circle cx="14.7" cy="5.3" r=".35"/>',
    // logo de YouTube
    play: '<rect x="1.8" y="4.2" width="16.4" height="11.6" rx="3.8"/><path d="M8.4 7.4v5.2l4.4-2.6z"/>',
    // logo de TikTok
    note: '<rect x="2.2" y="2.2" width="15.6" height="15.6" rx="4.6"/><path d="M10.9 5v7a2.4 2.4 0 1 1-2.4-2.4"/><path d="M10.9 5c0 1.4 1.3 2.6 3.2 2.6"/>',
    // señal de transmisión en vivo
    live: '<circle cx="10" cy="10" r="1.6"/><path d="M6.6 6.6a4.8 4.8 0 0 0 0 6.8M13.4 6.6a4.8 4.8 0 0 1 0 6.8M4 4a8.5 8.5 0 0 0 0 12M16 4a8.5 8.5 0 0 1 0 12"/>',
    // logo de Discord
    headset: '<path d="M5.5 5.2C8.5 4.2 11.5 4.2 14.5 5.2C16.5 7.5 17.8 10.5 18 14C16.8 15.2 15.2 16 13.8 16.4L13 15C11 15.6 9 15.6 7 15L6.2 16.4C4.8 16 3.2 15.2 2 14C2.2 10.5 3.5 7.5 5.5 5.2Z"/><ellipse cx="7.3" cy="10.6" rx="1.1" ry="1.3"/><ellipse cx="12.7" cy="10.6" rx="1.1" ry="1.3"/>'
  };

  var NETWORKS = [
    { net: 'Instagram', user: 'Klarki8twitch', icon: 'camera' },
    { net: 'YouTube', user: 'Klargod8', icon: 'play' },
    { net: 'TikTok', user: 'Klargod', icon: 'note' },
    { net: 'Twitch', user: 'Klarki8', icon: 'live' },
    { net: 'Discord', user: '939 mb', icon: 'headset' }
  ];

  var IN = 900, OUT = 700;   // ms de entrada y salida

  function start(slot, opts) {
    opts = opts || {};
    var hold = opts.hold || 40000;   // tiempo visible de cada red (entre 30 y 50 s)
    var i = 0, timer = null;

    function item(n) {
      var el = document.createElement('div');
      el.className = 'soc';
      el.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true">' + ICONS[n.icon] + '</svg>' +
        '<span class="net"></span><span class="user"></span>';
      el.querySelector('.net').textContent = n.net;
      el.querySelector('.user').textContent = n.user;
      return el;
    }

    function show() {
      var el = item(NETWORKS[i]);
      slot.appendChild(el);
      // si el texto no entra en la placa, se achica proporcionalmente
      var fs = 12;
      function contentWidth() {
        var w = 0, kids = el.children;
        for (var k = 0; k < kids.length; k++) w += kids[k].getBoundingClientRect().width;
        return w + (kids.length - 1) * fs * .5;
      }
      el.style.fontSize = fs + 'px';
      var room = slot.getBoundingClientRect().width * .86;
      while (contentWidth() > room && fs > 8) { fs -= .5; el.style.fontSize = fs + 'px'; room = slot.getBoundingClientRect().width * .86; }
      void el.offsetWidth;
      el.classList.add('in');
      timer = setTimeout(function () {
        el.classList.remove('in');
        el.classList.add('out');
        setTimeout(function () {
          el.remove();
          i = (i + 1) % NETWORKS.length;
          show();
        }, OUT);
      }, IN + hold);
    }

    show();
    return { stop: function () { clearTimeout(timer); } };
  }

  global.RLSocial = { start: start };
})(window);
