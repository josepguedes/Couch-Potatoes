/*
 * The television's side of "watch on TV" (the app's is src/features/cast). It is opened in the
 * browser of the television, which can be many years old, so this is plain JavaScript outside the
 * build: no modules, nothing newer than 2017.
 *
 * The app installed on a television (tv/) uses it too: there everything runs on the television, so
 * what is said goes straight to the app in the same page (window.cpTvApp, see TvApp.tsx), and
 * films are played by Android's own player (window.CouchTV), which opens far more files.
 */
(function () {
  'use strict';
  var ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
  var PART = 60000;
  var pt = /^pt/i.test(navigator.language || 'pt');
  var words = pt
    ? {
        help: 'Abre o Couch Potatoes no telemóvel ou no computador, carrega no botão da televisão e escreve este código:',
        start: 'Carrega em OK para começar',
        ready: 'Pronto. À espera do telemóvel…',
        connecting: 'A ligar…',
        offline: 'Sem ligação. A tentar outra vez…',
        opening: 'A abrir…',
        press: 'Carrega em OK no comando para começar',
        old: 'O browser desta televisão é demasiado antigo.',
        slow: 'Está a demorar mais do que o normal…',
        loading: 'A carregar…',
        menu: 'Episódios, áudio e legendas',
        leave: 'Carrega outra vez em voltar para sair',
        away: 'O telemóvel não respondeu. Abre lá o Couch Potatoes.',
      }
    : {
        help: 'Open Couch Potatoes on your phone or computer, press the television button and type this code:',
        start: 'Press OK to start',
        ready: 'Ready. Waiting for the phone…',
        connecting: 'Connecting…',
        offline: 'No connection. Trying again…',
        opening: 'Opening…',
        press: 'Press OK on the remote to start',
        old: 'The browser of this television is too old.',
        slow: 'This is taking longer than usual…',
        loading: 'Loading…',
        menu: 'Episodes, audio and subtitles',
        leave: 'Press back again to leave',
        away: 'The phone did not answer. Open Couch Potatoes on it.',
      };
  var $ = function (id) {
    return document.getElementById(id);
  };
  var app = window.cpTvApp;
  var video = app && window.CouchTV ? nativeVideo(window.CouchTV) : $('video');
  var status = function (text) {
    $('status').textContent = text;
  };
  $('help').textContent = words.help;
  $('start').textContent = words.start;
  $('hint').textContent = words.menu;

  if (!app && (!window.crypto || !crypto.subtle || !window.WebSocket || !window.TextEncoder)) {
    status(words.old);
    return;
  }

  // ── The code, the same one every time on this television ──
  var code = null;
  try {
    code = localStorage.getItem('cp.tv.own');
  } catch (e) {
    // no storage: a new one each time
  }
  if (!code || code.length !== 8) {
    code = '';
    while (code.length < 8) {
      var n = crypto.getRandomValues(new Uint8Array(1))[0];
      // Every letter as likely as the others.
      if (n < 240) code += ALPHABET[n % ALPHABET.length];
    }
    try {
      localStorage.setItem('cp.tv.own', code);
    } catch (e) {
      // no storage
    }
  }
  $('code').textContent = code.slice(0, 4) + '-' + code.slice(4);

  // ── What is said, encrypted with a key made from the code (see protocol.ts) ──
  var topic = null;
  var key = null;
  function derive() {
    var text = new TextEncoder();
    return crypto.subtle
      .importKey('raw', text.encode(code), 'PBKDF2', false, ['deriveBits'])
      .then(function (base) {
        var how = {
          name: 'PBKDF2',
          hash: 'SHA-256',
          salt: text.encode('couch-potatoes-tv'),
          iterations: 150000,
        };
        return crypto.subtle.deriveBits(how, base, 512);
      })
      .then(function (bits) {
        var id = '';
        new Uint8Array(bits, 0, 16).forEach(function (b) {
          id += ('0' + b.toString(16)).slice(-2);
        });
        topic = 'realtime:tv-' + id;
        return crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, [
          'encrypt',
          'decrypt',
        ]);
      })
      .then(function (k) {
        key = k;
      });
  }

  // ── The live connection ──
  var socket = null;
  var ref = 0;
  var place = null;
  function push(to, event, payload) {
    if (socket && socket.readyState === 1)
      socket.send(
        JSON.stringify({ topic: to, event: event, payload: payload, ref: String(++ref) })
      );
  }
  function say(message) {
    if (app) return app.hear(message);
    if (!key) return;
    var iv = crypto.getRandomValues(new Uint8Array(12));
    crypto.subtle
      .encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(JSON.stringify(message)))
      .then(function (sealed) {
        var s = '';
        [iv, new Uint8Array(sealed)].forEach(function (bytes) {
          for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
        });
        var id = Date.now() + '-' + Math.random();
        push(topic, 'broadcast', {
          type: 'broadcast',
          event: 'from-tv',
          payload: { id: id, i: 0, n: 1, d: btoa(s) },
        });
      });
  }
  var open = {};
  // One at a time and in order: a long message takes longer to read than the short one after it.
  var reading = Promise.resolve();
  function hear(part) {
    if (!part || part.n > 200 || part.d.length > PART) return;
    var have = (open[part.id] = open[part.id] || { got: 0, d: [] });
    if (have.d[part.i] === undefined) have.got++;
    have.d[part.i] = part.d;
    if (have.got < part.n) return;
    delete open[part.id];
    var raw = atob(have.d.join(''));
    var all = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) all[i] = raw.charCodeAt(i);
    reading = reading
      .then(function () {
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12));
      })
      .then(function (data) {
        obey(JSON.parse(new TextDecoder().decode(data)));
      })
      .catch(function () {
        // not from who has the code
      });
  }
  function connect() {
    socket = new WebSocket(
      place.url.replace(/^http/, 'ws') +
        '/realtime/v1/websocket?apikey=' +
        encodeURIComponent(place.key) +
        '&vsn=1.0.0'
    );
    var beat;
    socket.onopen = function () {
      push(topic, 'phx_join', {
        config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false },
      });
      beat = setInterval(function () {
        push('phoenix', 'heartbeat', {});
      }, 25000);
    };
    socket.onmessage = function (e) {
      var m = JSON.parse(e.data);
      if (m.topic !== topic) return;
      if (m.event === 'phx_reply' && m.payload.status === 'ok') {
        if (!film) status(words.ready);
        report();
      } else if (m.event === 'broadcast' && m.payload.event === 'to-tv') hear(m.payload.payload);
      else if (m.event === 'phx_error' || m.event === 'phx_close') socket.close();
    };
    socket.onclose = function () {
      clearInterval(beat);
      open = {};
      if (!film) status(words.offline);
      setTimeout(connect, 3000);
    };
  }

  // ── The app, laid out for a television: rows of things to choose, made by the phone ──
  var page = null;
  /** Choices over the film (audio, subtitles…). */
  var panel = null;
  /** The film being opened: its picture and its name, until it plays. */
  var opening = null;
  /** What is drawn now. */
  var drawn = null;
  var heardAt = 0;
  /** Where the light is: the row, and the place in each row; kept for each page. */
  var spots = {};
  var spot = { row: 0, at: {} };
  /** "Back" was pressed: the page behind is shown as it was left. */
  var goingBack = false;
  /** When the page last changed: a second press of OK was meant for the one before. */
  var changedAt = 0;
  var waiting;
  function toast(text) {
    $('toast').textContent = text;
    $('toast').className = text ? 'on' : '';
  }
  function el(tag, name, text) {
    var e = document.createElement(tag);
    if (name) e.className = name;
    if (text) e.textContent = text;
    return e;
  }
  function toggle(e, name, on) {
    if (on) e.classList.add(name);
    else e.classList.remove(name);
  }
  function choose(act) {
    // Only to be read.
    if (!act) return;
    // Nobody needs to be asked for this one.
    if (act === 'film:toggle') return pressed();
    goingBack = act === 'back';
    say({ t: 'choice', act: act });
    clearTimeout(waiting);
    // Most answers come at once: nothing is said for those.
    waiting = setTimeout(function () {
      if (!app) toast(words.away);
      waiting = setTimeout(function () {
        toast('');
      }, 6000);
    }, 12000);
  }
  /** A section of the bar. The page left behind has its light back in its rows next time. */
  function goTo(tab) {
    spot.side = false;
    if (tab.on) light();
    else choose(tab.act);
  }
  function showPage(next) {
    page = next;
    clearTimeout(waiting);
    if (!film) toast('');
    // Shown first: what is hidden has no places to measure.
    if (!film) idle();
    if (!panel) draw(page);
    report();
  }
  function showPanel(next) {
    if (!next && !panel) return;
    clearTimeout(waiting);
    toast('');
    panel = next;
    if (panel) {
      // The buttons stay under the list opened from one of them.
      if (drawn && drawn.look === 'controls' && panel.look === 'sheet') {
        var under = $('under');
        under.textContent = '';
        var copy = $('rows').firstChild.cloneNode(true);
        [].forEach.call(copy.querySelectorAll('.on'), function (e) {
          e.classList.remove('on');
        });
        var from = copy.querySelector('.lit');
        if (from) from.className = from.className.replace('lit', 'on');
        under.appendChild(copy);
      }
      screen('panel');
      draw(panel);
      showBar();
    } else {
      if (film && started) screen(null);
      else idle();
      if (page) draw(page, true);
    }
  }
  function showOpening(next) {
    var other = !opening || !next || opening.id !== next.id;
    opening = next;
    // The one before is over with, and is taken away when the new one comes.
    if (next && other && film && started) video.pause();
    if (next) {
      if (other) clearTimeout(waiting);
      if (other) toast('');
      $('opening-title').textContent = next.logo ? '' : next.title;
      picture($('opening-logo'), next.logo, next.dark, next.title, 'opening-title');
      $('opening-sub').textContent = next.sub || '';
      background('opening-image', next.image);
      $('opening-text').textContent = words.opening;
      clearTimeout(slow);
      slow = setTimeout(function () {
        $('opening-text').textContent = words.slow;
      }, 15000);
    }
    cover();
  }
  var slow;
  /** What `opening` was when the film on the screen was sent. */
  var playing = null;
  /** The film being opened covers everything, until it plays. */
  function cover() {
    var on = !!opening && error !== 'press' && !(started && playing === opening.id);
    toggle($('opening'), 'on', on);
    return on;
  }
  /** Rows are told apart by name: new ones may come in above. */
  function keyOf(y) {
    var r = drawn.rows[y];
    return r.key || r.name || y;
  }
  /** The place of the light in a row: where it was left, or where the row begins. */
  function placeIn(y) {
    var r = drawn.rows[y];
    var x = spot.at[keyOf(y)];
    if (x === undefined) x = r.from || 0;
    return Math.max(0, Math.min(r.items.length - 1, x));
  }
  var ICON = 'http://www.w3.org/2000/svg';
  var CHECK = 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17Z';
  var MORE = 'M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6-6-6Z';
  var LOCK =
    'M18 8h-1V6A5 5 0 0 0 7 6v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2ZM9 6a3 3 0 0 1 6 0v2H9V6Zm3 11a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z';
  function icon(path, solid) {
    var svg = document.createElementNS(ICON, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    if (solid) svg.setAttribute('class', 'solid');
    var p = document.createElementNS(ICON, 'path');
    p.setAttribute('d', path);
    svg.appendChild(p);
    return svg;
  }
  /** A new picture comes in over the one before, once it is here. */
  function background(id, image) {
    var box = $(id);
    if (box.getAttribute('data-image') === (image || '')) return;
    box.setAttribute('data-image', image || '');
    var old = [].slice.call(box.children);
    var clear = function () {
      old.forEach(function (e) {
        if (e.parentNode) box.removeChild(e);
      });
    };
    if (!image) {
      if (id === 'page-image') glow(null);
      return clear();
    }
    var img = new Image();
    var layer = el('div');
    layer.style.backgroundImage = 'url("' + image + '")';
    box.appendChild(layer);
    img.onload = function () {
      layer.className = 'on';
      if (id === 'page-image') glow(img);
      setTimeout(clear, 700);
    };
    img.onerror = clear;
    img.src = image;
  }
  /** The colours of the picture on the whole page: drawn tiny and stretched, which costs nothing. */
  function glow(img) {
    var c = $('glow');
    if (!c) return;
    c.style.opacity = img ? '' : 0;
    if (img) c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  }
  /** A title in its own lettering; written, when the picture doesn't come. */
  function picture(img, src, dark, text, instead) {
    img.style.display = src ? 'block' : 'none';
    toggle(img, 'dark', !!dark);
    if (!src || img.getAttribute('src') === src) return;
    img.style.opacity = 0;
    img.bad = null;
    img.onload = function () {
      img.style.opacity = 1;
    };
    img.onerror = function () {
      if (img.getAttribute('src') !== src) return;
      img.bad = src;
      img.style.display = 'none';
      $(instead).textContent = text;
    };
    img.src = src;
  }
  function drawSide(list) {
    var side = $('tabs');
    var foot = $('foot');
    side.textContent = foot.textContent = '';
    (list || []).forEach(function (it, i) {
      var b = el('div', 'tab' + (it.on ? ' on' : ''));
      var pic = el('div', 'icon');
      if (it.image) {
        pic.className += ' face';
        pic.style.backgroundImage = 'url("' + it.image + '")';
      } else pic.appendChild(icon(it.icon));
      b.appendChild(pic);
      b.appendChild(el('span', '', it.text));
      b.onmousemove = function () {
        if (spot.side && spot.sideAt === i) return;
        spot.side = true;
        spot.sideAt = i;
        light(true);
      };
      b.onclick = function (e) {
        e.stopPropagation();
        goTo(it);
      };
      (it.foot ? foot : side).appendChild(b);
    });
  }
  function tabs() {
    return document.querySelectorAll('.tab');
  }
  function drawRow(r, text) {
    var row = el('section', r.shape + (r.small ? ' small' : '') + (r.fill ? ' fill' : ''));
    row.said = text;
    if (r.name || r.note) {
      var head = el('h2');
      if (r.name) head.appendChild(el('b', '', r.name));
      if (r.note) head.appendChild(el('span', '', r.note));
      row.appendChild(head);
    }
    var track = el('div', 'track');
    var line = el('div', 'line');
    var pictured = !/^(button|seg|tabs|fact|choice|menu|head)$/.test(r.shape);
    r.items.forEach(function (it, x) {
      var card = el('div', 'item');
      ['on', 'main', 'round', 'apart', 'locked', 'seen', 'busy', 'still'].forEach(function (name) {
        if (it[name]) card.classList.add(name);
      });
      var says = card;
      if (pictured) {
        var pic = el('div', 'pic' + (it.image ? '' : ' none'));
        if (r.shape === 'rank') card.appendChild(el('b', '', String(x + 1)));
        if (it.image) pic.setAttribute('data-image', it.image);
        else if (r.shape !== 'scene') pic.appendChild(el('em', '', it.text));
        if (it.seen) {
          var seen = el('u');
          seen.appendChild(icon('M5 12.5l4.5 4.5L19 7.5'));
          pic.appendChild(seen);
        }
        if (it.locked) pic.appendChild(icon(LOCK, true));
        if (it.badge) pic.appendChild(el('q', '', it.badge));
        card.appendChild(pic);
        if (r.shape === 'scene') pic.appendChild((says = el('div', 'says')));
        else if (r.shape === 'rank' || r.shape === 'episode')
          card.appendChild((says = el('div', 'says')));
      } else if (r.shape === 'choice') {
        card.appendChild(icon(CHECK, true));
        card.appendChild((says = el('div', 'says')));
      } else if (it.icon) {
        card.appendChild(icon(it.icon, true));
        card.appendChild((says = el('div', 'says')));
      }
      says.appendChild(el('p', '', it.text));
      if (it.value) card.appendChild(el('span', '', it.value));
      if (r.shape === 'menu') card.appendChild(icon(MORE, true));
      if (it.sub) says.appendChild(el('small', '', it.sub));
      if (it.about) says.appendChild(el('small', 'about', it.about));
      if (it.done) {
        var bar = el('i');
        bar.appendChild(el('s')).style.width = Math.round(it.done * 100) + '%';
        (r.shape === 'scene' ? says : pictured ? pic : card).appendChild(bar);
      }
      // A television's browser may move a pointer instead of sending the arrows.
      card.onmousemove = function () {
        var y = [].indexOf.call($('rows').children, row);
        if (!spot.side && spot.row === y && placeIn(y) === x) return;
        spot.side = false;
        spot.row = y;
        spot.at[keyOf(y)] = x;
        light(true);
      };
      card.onclick = function (e) {
        e.stopPropagation();
        choose(it.act);
      };
      line.appendChild(card);
    });
    track.appendChild(line);
    row.appendChild(track);
    return row;
  }
  /** `again`: it was only covered for a while, and the light is where it was. */
  function draw(next, again) {
    var same = drawn && drawn.id === next.id;
    if (app) document.documentElement.classList.add('tv-on');
    if (!same) {
      spot = (goingBack || again) && spots[next.id] ? spots[next.id] : { row: 0, at: {} };
      goingBack = false;
      changedAt = Date.now();
    }
    spots[next.id] = spot;
    drawn = next;
    if (spot.key !== undefined)
      next.rows.forEach(function (r, y) {
        if (keyOf(y) === spot.key) spot.row = y;
      });
    // Also when the rows come after the page, as long as the remote wasn't touched.
    if (next.from !== undefined && !spot.moved)
      next.rows.forEach(function (r, y) {
        if (keyOf(y) === next.from) spot.row = y;
      });
    var box = $('page');
    var logo = next.logo === $('page-logo').bad ? '' : next.logo;
    $('page-title').textContent = logo || next.naming ? '' : next.title;
    picture($('page-logo'), logo, next.dark, next.title, 'page-title');
    // The star in the colour of the app.
    var meta = $('page-meta');
    meta.textContent = '';
    (next.meta || '').split('★').forEach(function (part, i) {
      if (i) meta.appendChild(el('em', '', '★'));
      meta.appendChild(document.createTextNode(part));
    });
    if (next.age) meta.appendChild(el('b', '', next.age));
    $('page-about').textContent = next.about || '';
    box.setAttribute(
      'data-look',
      (next.look || '') +
        (next.side ? ' sided' : '') +
        (next.loading ? ' loading' : '') +
        (next.wide ? ' wider' : '')
    );
    look();
    if (next.mark && $('mark').getAttribute('src') !== next.mark) $('mark').src = next.mark;
    if (!panel) background('page-image', next.image);
    var side = JSON.stringify(next.side || null);
    if ($('side').said !== side) {
      $('side').said = side;
      drawSide(next.side);
    }
    // Only the rows that changed are drawn again: the others keep their pictures.
    var rows = $('rows');
    var old = [].slice.call(rows.children);
    next.rows.forEach(function (r, y) {
      var text = JSON.stringify(r);
      var kept = null;
      for (var i = 0; i < old.length && !kept; i++)
        if (old[i].said === text) kept = old.splice(i, 1)[0];
      var row = kept || drawRow(r, text);
      if (rows.children[y] !== row) rows.insertBefore(row, rows.children[y] || null);
    });
    old.forEach(function (e) {
      rows.removeChild(e);
    });
    if (!same) box.classList.remove('enter');
    settle();
    if (!same) box.classList.add('enter');
  }
  /** Everything in its place at once: sliding there is for the remote. */
  function settle() {
    var box = $('page');
    // Under a film nothing has a place: done when it is seen again.
    if (!drawn || !box.offsetWidth) return;
    box.classList.add('still');
    [].forEach.call(document.querySelectorAll('.line'), function (line) {
      line.at = undefined;
    });
    light();
    void box.offsetWidth;
    box.classList.remove('still');
  }
  /** The page as it was made, and what is going on over it. */
  function look() {
    var box = $('page');
    var keep = box.classList.contains('enter') ? ' enter' : '';
    box.className = (box.getAttribute('data-look') || '') + (panel ? ' over' : '') + keep;
  }
  /** Lights the chosen item and brings it into view (not under a moving pointer: it would run). */
  function light(still) {
    if (!drawn || !$('page').offsetWidth) return;
    var sheet = !!panel && panel.look === 'sheet';
    var rows = $('rows').children;
    var side = tabs();
    [].forEach.call(document.querySelectorAll('#page .lit'), function (e) {
      e.classList.remove('lit');
    });
    if (!side.length) spot.side = false;
    toggle($('page'), 'beside', !!spot.side);
    if (spot.side) {
      spot.sideAt = Math.max(0, Math.min(side.length - 1, spot.sideAt || 0));
      side[spot.sideAt].classList.add('lit');
    }
    // Still on its way: the light waits where it was.
    if (!rows.length) {
      $('scroll').style.transform = 'none';
      $('page').classList.remove('down');
      return;
    }
    spot.row = Math.max(0, Math.min(rows.length - 1, spot.row));
    spot.key = keyOf(spot.row);
    // Pictures and places only near the light: a television has little memory.
    var near = sheet ? 7 : 3;
    for (
      var y = Math.max(0, spot.row - near);
      y <= Math.min(rows.length - 1, spot.row + near);
      y++
    ) {
      var line = rows[y].lastChild.firstChild;
      var x = placeIn(y);
      var card = line.children[x];
      if (y === spot.row && !spot.side) card.classList.add('lit');
      if (!still && line.at !== x) {
        line.at = x;
        var room = line.parentNode.clientWidth;
        // The one before stays in sight, whole, at the edge.
        var left = line.children[Math.max(0, x - 1)].offsetLeft - line.children[0].offsetLeft;
        // The last ones stay at the right edge, with nothing empty after them.
        var last = line.lastChild;
        var end = last.offsetLeft + last.offsetWidth - line.children[0].offsetLeft - room;
        line.style.transform =
          'translateX(' + -Math.max(0, Math.min(left, end > 0 ? end + room * 0.03 : 0)) + 'px)';
      }
      for (var i = Math.max(0, x - 8); i < Math.min(line.children.length, x + 12); i++) {
        var pic = line.children[i].querySelector('[data-image]');
        if (!pic) continue;
        pic.style.backgroundImage = 'url("' + pic.getAttribute('data-image') + '")';
        pic.removeAttribute('data-image');
      }
    }
    if (still) return;
    if (!sheet) $('rows').style.transform = '';
    else {
      // The list moves under its name, with the light in the middle.
      var lit = rows[spot.row];
      var seen = $('page').clientHeight - $('rows').offsetTop;
      var most = Math.max(0, $('rows').offsetHeight - seen);
      var head = drawn.rows[0].shape === 'head' ? rows[0] : null;
      var to = lit.offsetTop + lit.offsetHeight / 2 - (seen + (head ? head.offsetHeight : 0)) / 2;
      to = lit === head ? 0 : Math.max(0, Math.min(most, to));
      if (head) head.style.transform = 'translateY(' + to + 'px)';
      for (var s = 0; s < rows.length; s++) rows[s].classList.remove('past');
      $('rows').style.transform = 'translateY(' + -to + 'px)';
      return;
    }
    // Rows that belong together (the seasons and their episodes) are shown together.
    var first = spot.row;
    var last_ = spot.row;
    while (first > 0 && drawn.rows[first].join) first--;
    while (last_ + 1 < rows.length && drawn.rows[last_ + 1].join) last_++;
    var tall = window.innerHeight;
    var above = $('rows').offsetTop;
    var top = 0;
    if (!panel && above + rows[last_].offsetTop + rows[last_].offsetHeight > tall * 0.96)
      top = Math.max(0, above + rows[first].offsetTop - tall * 0.13);
    toggle($('page'), 'down', top > 0);
    for (var z = 0; z < rows.length; z++) toggle(rows[z], 'past', top > 0 && z < first);
    $('scroll').style.transform = 'translateY(' + -top + 'px)';
  }
  var leaveBy = 0;
  /** A press, from the television's remote or from the phone. False when it isn't for the app. */
  function press(k, held) {
    if (cover()) {
      if (k === 'back') {
        say({ t: 'choice', act: 'stop' });
        // Also when nobody answers.
        opening = null;
        cover();
      }
      return true;
    }
    if (film && started && !panel) {
      if (k === 'ok') pressed();
      else if (k === 'up' || k === 'down') {
        if (!held) choose('menu');
      } else if (k === 'back') say({ t: 'choice', act: 'stop' });
      else if (k === 'left' || k === 'right') skip(k === 'left' ? -1 : 1);
      return true;
    }
    if (film && !panel && k === 'back') {
      say({ t: 'choice', act: 'stop' });
      return true;
    }
    if ((film && !panel) || !drawn) return false;
    if (k === 'back') return back();
    spot.moved = true;
    // Used: the buttons stay a while longer.
    if (panel) showBar();
    if (spot.side) {
      if (k === 'ok') goTo(drawn.side[spot.sideAt]);
      else {
        if (k === 'up') spot.sideAt--;
        else if (k === 'down') spot.sideAt++;
        else if (k === 'right') spot.side = false;
        light();
      }
      return true;
    }
    var at = drawn.rows.length ? placeIn(spot.row) : 0;
    if (k === 'left' && at === 0) {
      if (drawn.side && !held) toSide();
      return true;
    }
    // Still on its way.
    if (!drawn.rows.length) return true;
    if (k === 'ok') {
      if (Date.now() - changedAt > 350) choose(drawn.rows[spot.row].items[at].act);
      return true;
    }
    if (k === 'left' || k === 'right') {
      var all = drawn.rows[spot.row].items;
      var way = k === 'left' ? -1 : 1;
      var x = at + way;
      while (all[x] && all[x].still) x += way;
      if (all[x]) spot.at[keyOf(spot.row)] = x;
    } else {
      var from = drawn.rows[spot.row];
      var next = spot.row + (k === 'up' ? -1 : 1);
      var to = drawn.rows[next];
      // Nothing further: it stays where it is.
      if (!to) {
        // Away from the buttons is back to the film.
        if (panel && panel.look === 'controls' && !held) back();
        return true;
      }
      spot.row = next;
      // Between the lines of a keyboard the light goes straight up or down.
      if ((to.small && from.small) || (to.shape === 'grid' && from.shape === 'grid'))
        spot.at[keyOf(next)] = at;
    }
    light();
    return true;
  }
  function toSide() {
    spot.side = true;
    spot.sideAt = 0;
    // The open section, or the first page when it is none of them.
    ['home', 'on'].forEach(function (which) {
      drawn.side.forEach(function (it, i) {
        if (it[which]) spot.sideAt = i;
      });
    });
    light();
  }
  function back() {
    if (panel) {
      choose('close');
      // A list goes back to where it was opened from, which the app knows.
      if (panel.look !== 'sheet') showPanel(null);
      return true;
    }
    // Far down a page: first to its top.
    if (drawn.look !== 'title' && !spot.side && spot.row > 0 && !drawn.rows[0].small) {
      spot.row = 0;
      light();
      return true;
    }
    if (drawn.back) {
      choose('back');
      return true;
    }
    // The first page: to the bar on the side, and from there out of the app, if meant.
    if (!drawn.side) return false;
    if (!spot.side) {
      toSide();
      return true;
    }
    if (!app || Date.now() < leaveBy) return false;
    leaveBy = Date.now() + 3000;
    clearTimeout(waiting);
    toast(words.leave);
    waiting = setTimeout(function () {
      toast('');
    }, 3000);
    return true;
  }

  // ── The film ──
  var film = null;
  var cues = [];
  var error = null;
  var started = false;
  /** Times the film stopped to wait for the line, and when it was last asked to move. */
  var waits = [];
  var movedFilmAt = 0;
  function report() {
    say({
      t: 'state',
      page: page !== null,
      id: film ? film.id : 0,
      time: video.currentTime || 0,
      duration: isFinite(video.duration) ? video.duration : 0,
      paused: video.paused,
      ended: video.ended,
      started: started,
      error: error,
      waits: waits.length,
    });
  }
  /** One of: the code ('home'), the app ('page'), choices over the film ('panel') or it alone. */
  function screen(name) {
    $('home').style.display = name === 'home' ? 'block' : 'none';
    $('page').style.display = name === 'page' || name === 'panel' ? 'block' : 'none';
    look();
    var html = document.documentElement;
    toggle(html, 'tv-film', name !== 'page' && name !== 'home');
    toggle(html, 'tv-panel', name === 'panel');
    toggle(html, 'tv-controls', name === 'panel' && panel.look === 'controls');
    toggle(html, 'tv-sheet', name === 'panel' && panel.look === 'sheet');
    toggle(html, 'tv-wide', name === 'panel' && !!panel.wide);
    if (name) html.classList.remove('tv-bar');
    cover();
  }
  function idle() {
    screen(page ? 'page' : 'home');
    settle();
  }
  function play() {
    var p = video.play();
    if (p)
      p.catch(function (e) {
        // Sound needs someone to have pressed a key on this page first.
        if (!film || e.name !== 'NotAllowedError') return;
        error = 'press';
        screen('home');
        $('code').style.display = $('help').style.display = 'none';
        toast('');
        status(words.press);
        report();
      });
  }
  function unload() {
    var was = panel;
    film = null;
    panel = null;
    cues = [];
    started = false;
    error = null;
    waits = [];
    aim = null;
    clearTimeout(seeking);
    if (was && page) {
      idle();
      draw(page, true);
    }
    $('line').textContent = '';
    video.removeAttribute('src');
    video.load();
  }
  function obey(m) {
    heardAt = Date.now();
    if (m.t === 'page') return showPage(m.page);
    if (m.t === 'panel') return film ? showPanel(m.page) : undefined;
    if (m.t === 'opening') return showOpening(m.film);
    if (m.t === 'key') return press(m.key);
    if (m.t === 'say') {
      clearTimeout(waiting);
      toast(m.text);
      waiting = setTimeout(function () {
        toast('');
      }, 7000);
      return;
    }
    if (m.t === 'load') {
      unload();
      clearTimeout(waiting);
      film = m;
      idle();
      playing = opening && opening.id;
      cover();
      toast(opening ? '' : words.opening);
      status(words.opening);
      $('title').textContent = m.title;
      $('sub').textContent = m.sub || '';
      video.src = m.url;
      play();
    } else if (m.t === 'cues') {
      cues = m.cues;
      if (m.look) $('line').className = 'size-' + m.look.size + (m.look.box ? ' box' : '');
    } else if (m.t === 'fit') {
      // Android's player draws the film itself; in a browser it is the video of the page.
      if (video.setFit) video.setFit(m.fit);
      else video.style.objectFit = m.fit === 'fill' ? 'cover' : m.fit === 'stretch' ? 'fill' : '';
    } else if (m.t === 'play') play();
    else if (m.t === 'pause') video.pause();
    else if (m.t === 'seek') {
      movedFilmAt = Date.now();
      video.currentTime = m.to;
      showBar();
    } else if (m.t === 'stop' || m.t === 'bye') {
      unload();
      clearTimeout(waiting);
      toast('');
      if (m.t === 'bye') {
        page = opening = null;
        heardAt = 0;
      }
      $('code').style.display = $('help').style.display = 'block';
      idle();
      status(words.ready);
    }
    report();
  }
  video.addEventListener('loadedmetadata', function () {
    if (!film) return;
    // The track of the language chosen, where the television lets a page choose.
    var tracks = video.audioTracks;
    if (tracks && film.audio >= 0 && tracks.length > film.audio)
      for (var i = 0; i < tracks.length; i++) tracks[i].enabled = i === film.audio;
    if (film.at > 1) video.currentTime = film.at;
  });
  video.addEventListener('playing', function () {
    if (!film) return;
    started = true;
    error = null;
    if (!panel) screen(null);
    toast('');
    cover();
    showBar();
    report();
  });
  video.addEventListener('error', function () {
    if (!film || !video.getAttribute('src')) return;
    error = 'media';
    report();
  });
  video.addEventListener('waiting', function () {
    if (!film || !started || video.paused) return;
    toast(words.loading);
    // Right after a skip it is bound to wait: that says nothing about the line.
    if (Date.now() - movedFilmAt < 8000) return;
    // Only those close together count: now and then over a long film is nothing.
    var now = Date.now();
    waits = waits.filter(function (at) {
      return now - at < 5 * 60000;
    });
    waits.push(now);
    report();
  });
  video.addEventListener('seeked', function () {
    movedFilmAt = Date.now();
  });
  ['pause', 'ended', 'seeked'].forEach(function (name) {
    video.addEventListener(name, function () {
      if (!film) return;
      report();
      if (started && name !== 'seeked') showBar();
    });
  });
  setInterval(function () {
    // Quiet when the phone is gone: nobody would hear.
    if (app || Date.now() - heardAt < 60000) report();
  }, 3000);

  // ── Subtitles ──
  var shown = '';
  setInterval(function () {
    var at = video.currentTime;
    var text = '';
    if (started)
      for (var i = 0; i < cues.length; i++)
        if (cues[i][0] <= at && at < cues[i][1]) text = cues[i][2];
    if (text !== shown) $('line').textContent = shown = text;
  }, 100);

  // ── The remote ──
  var hide;
  function clock(s) {
    var two = function (x) {
      return ('0' + Math.floor(x)).slice(-2);
    };
    var h = Math.floor(s / 3600);
    return (h ? h + ':' + two((s / 60) % 60) : Math.floor(s / 60)) + ':' + two(s % 60);
  }
  /** Where a skip is going, until the film is told. */
  var aim = null;
  var seeking;
  /** How many times in a row it was asked to skip: held down, it goes further each time. */
  var skips = 0;
  function drawBar() {
    var d = video.duration;
    var at = aim === null ? video.currentTime : aim;
    var known = isFinite(d) && d > 0;
    $('clock').textContent = clock(at);
    $('left').textContent = known ? '-' + clock(Math.max(0, d - at)) : '';
    $('done').style.width = known ? Math.min(100, (100 * at) / d) + '%' : '0';
    $('state').setAttribute(
      'd',
      video.paused
        ? 'M8 5.14v13.72a1 1 0 0 0 1.5.86l11.04-6.86a1 1 0 0 0 0-1.72L9.5 4.28A1 1 0 0 0 8 5.14Z'
        : 'M7 4h3.5v16H7zM13.5 4H17v16h-3.5z'
    );
  }
  /** Shown for a moment, and for as long as the film is paused. */
  function showBar() {
    if ((panel && !panel.look) || !started) return;
    document.documentElement.classList.add('tv-bar');
    drawBar();
    clearInterval(hide);
    var until = Date.now() + (panel ? 8000 : 3500);
    hide = setInterval(function () {
      var mine = film && (!panel || panel.look);
      if (mine && (video.paused || aim !== null || (panel && panel.look === 'sheet')))
        until = Date.now() + 2000;
      if (mine && Date.now() < until) return drawBar();
      clearInterval(hide);
      if (mine && panel) {
        say({ t: 'choice', act: 'close' });
        showPanel(null);
      }
      document.documentElement.classList.remove('tv-bar');
    }, 400);
  }
  /** The first press also hides the button, fills the screen and lets films have sound. */
  function goFull() {
    if (app) return;
    $('start').style.display = 'none';
    var page = document.documentElement;
    var full = page.requestFullscreen || page.webkitRequestFullscreen;
    if (full && !document.fullscreenElement && !document.webkitFullscreenElement) {
      var p = full.call(page);
      if (p && p.catch) p.catch(function () {});
    }
  }
  function pressed() {
    goFull();
    if (error === 'press') {
      error = null;
      status(words.opening);
      play();
    } else if (started) {
      if (video.paused) play();
      else video.pause();
      showBar();
    }
  }
  /** Pressed many times, or held: the film only moves once, to where it ended up. */
  function skip(way) {
    skips = aim === null ? 1 : skips + 1;
    var by = skips > 24 ? 60 : skips > 8 ? 30 : 10;
    var end = isFinite(video.duration) && video.duration > 0 ? video.duration - 2 : Infinity;
    aim = Math.max(0, Math.min(end, (aim === null ? video.currentTime : aim) + way * by));
    showBar();
    clearTimeout(seeking);
    seeking = setTimeout(function () {
      if (aim === null || !film) return;
      movedFilmAt = Date.now();
      video.currentTime = aim;
      aim = null;
      drawBar();
    }, 450);
  }
  document.addEventListener('click', pressed);
  var movedAt = 0;
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    var name =
      k === 37 || k === 412
        ? 'left'
        : k === 38
          ? 'up'
          : k === 39 || k === 417
            ? 'right'
            : k === 40
              ? 'down'
              : k === 10009 || k === 461 || k === 8 || k === 27
                ? 'back'
                : // OK (also a click on the button, which would count twice), play, pause.
                  k === 13 || k === 32 || k === 415 || k === 19 || k === 10252
                  ? 'ok'
                  : null;
    if (!name) return;
    // Held down: not faster than the eye, and never OK or back again and again.
    if (e.repeat) {
      if (name === 'ok' || name === 'back' || Date.now() - movedAt < 80) return e.preventDefault();
    }
    movedAt = Date.now();
    // Back with nothing to go back to leaves the page, as anywhere else.
    if (name === 'ok') {
      e.preventDefault();
      goFull();
      if (!press('ok')) pressed();
    } else if (press(name, e.repeat)) e.preventDefault();
  });

  // ── In the app of the television ──
  /** Android's player, as if it were the video of the page. */
  function nativeVideo(player) {
    var on = {};
    var last = { time: 0, duration: 0, paused: true, ended: false };
    var at = 0;
    var src = null;
    window.cpNative = function (s) {
      if (!src) return;
      last = s;
      at = Date.now();
      if (s.event)
        (on[s.event] || []).forEach(function (f) {
          f();
        });
    };
    return {
      /** Older versions of the app can't. */
      setFit: function (fit) {
        if (player.fit) player.fit(fit);
      },
      get currentTime() {
        // It speaks twice a second: the lines need better than that.
        var since = last.moving ? Math.min(1500, Date.now() - at) / 1000 : 0;
        return last.time + since;
      },
      set currentTime(to) {
        last.time = to;
        last.moving = false;
        player.seek(Math.round(to * 1000));
      },
      get duration() {
        return last.duration || NaN;
      },
      get paused() {
        return last.paused;
      },
      get ended() {
        return last.ended;
      },
      set src(url) {
        src = url;
        last = { time: film.at, duration: 0, paused: false, ended: false };
        player.load(url, Math.round(film.at * 1000), film.audio);
      },
      getAttribute: function () {
        return src;
      },
      removeAttribute: function () {
        src = null;
        last = { time: 0, duration: 0, paused: true, ended: false };
        player.stop();
      },
      load: function () {},
      play: function () {
        player.play();
      },
      pause: function () {
        player.pause();
      },
      addEventListener: function (name, f) {
        (on[name] = on[name] || []).push(f);
      },
    };
  }
  if (app) {
    $('home').style.display = 'none';
    // The remote's keys that a page doesn't get (back, play…), sent by the app.
    window.cpKey = function (name) {
      if (name === 'back') return press('back');
      if (film && started) {
        if (name === 'play') pressed();
        else skip(name === 'rewind' ? -1 : 1);
      }
      return true;
    };
    app.started(obey);
    return;
  }

  // ── Start ──
  status(words.connecting);
  (function begin() {
    fetch('/api/tv')
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (p) {
        place = p;
        return derive();
      })
      .then(connect)
      .catch(function () {
        status(words.offline);
        setTimeout(begin, 5000);
      });
  })();
})();
