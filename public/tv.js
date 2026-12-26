/*
 * The television's side of "watch on TV" (the app's is src/features/cast). It is opened in the
 * browser of the television, which can be many years old, so this is plain JavaScript outside the
 * build: no modules, nothing newer than 2017.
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
        away: 'The phone did not answer. Open Couch Potatoes on it.',
      };
  var $ = function (id) {
    return document.getElementById(id);
  };
  var video = $('video');
  var status = function (text) {
    $('status').textContent = text;
  };
  $('help').textContent = words.help;
  $('start').textContent = words.start;

  if (!window.crypto || !crypto.subtle || !window.WebSocket || !window.TextEncoder) {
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
  var heardAt = 0;
  /** Where the light is: the row, and the place in each row; kept for each page. */
  var spots = {};
  var spot = { row: 0, at: {} };
  var waiting;
  function toast(text) {
    $('toast').textContent = text;
    $('toast').style.display = text ? 'block' : 'none';
  }
  function el(tag, name, text) {
    var e = document.createElement(tag);
    if (name) e.className = name;
    if (text) e.textContent = text;
    return e;
  }
  function choose(act) {
    say({ t: 'choice', act: act });
    toast(words.opening);
    clearTimeout(waiting);
    waiting = setTimeout(function () {
      toast(words.away);
      waiting = setTimeout(function () {
        toast('');
      }, 6000);
    }, 12000);
  }
  function showPage(next) {
    var same = page && page.id === next.id;
    page = next;
    clearTimeout(waiting);
    if (!film) toast('');
    spot = spots[next.id] = (same && spot) || spots[next.id] || { row: 0, at: {} };
    // Coming back to the first page goes on where it was; a title starts at its first button.
    if (!same && next.back) spot = spots[next.id] = { row: 0, at: {} };
    $('page-title').textContent = next.title || 'Couch Potatoes';
    $('page-meta').textContent = next.meta || '';
    $('page-about').textContent = next.about || '';
    $('page').className = next.back ? 'title' : '';
    $('page-image').style.backgroundImage = next.image ? 'url("' + next.image + '")' : 'none';
    var rows = $('rows');
    rows.textContent = '';
    next.rows.forEach(function (r, y) {
      var row = el('section', r.shape);
      if (r.name) row.appendChild(el('h2', '', r.name));
      var line = el('div', 'line');
      r.items.forEach(function (it, x) {
        var card = el('div', 'item' + (it.on ? ' on' : ''));
        if (r.shape !== 'button') {
          var pic = el('div', 'pic');
          if (it.image) pic.setAttribute('data-image', it.image);
          if (it.done) {
            var bar = el('i');
            bar.style.width = Math.round(it.done * 100) + '%';
            pic.appendChild(bar);
          }
          card.appendChild(pic);
        }
        card.appendChild(el('p', '', it.text));
        if (it.sub) card.appendChild(el('small', '', it.sub));
        // A television's browser may move a pointer instead of sending the arrows.
        card.onmousemove = function () {
          if (spot.row === y && (spot.at[y] || 0) === x) return;
          spot.row = y;
          spot.at[y] = x;
          light(true);
        };
        card.onclick = function (e) {
          e.stopPropagation();
          choose(it.act);
        };
        line.appendChild(card);
      });
      row.appendChild(line);
      rows.appendChild(row);
    });
    // Shown first: what is hidden has no places to measure.
    if (!film) idle();
    light();
    report();
  }
  /** Lights the chosen item and brings it into view (not under a moving pointer: it would run). */
  function light(still) {
    if (!page) return;
    var rows = $('rows').children;
    spot.row = Math.max(0, Math.min(rows.length - 1, spot.row));
    var lit = document.querySelector('.lit');
    if (lit) lit.className = lit.className.replace(' lit', '');
    for (var y = 0; y < rows.length; y++) {
      var line = rows[y].lastChild;
      var x = (spot.at[y] = Math.max(0, Math.min(line.children.length - 1, spot.at[y] || 0)));
      var card = line.children[x];
      if (y === spot.row) card.className += ' lit';
      if (!still) {
        var left = Math.max(
          0,
          card.offsetLeft - line.children[0].offsetLeft - window.innerWidth * 0.2
        );
        line.style.transform = 'translateX(-' + left + 'px)';
      }
      // Pictures only near the light: a television has little memory.
      if (Math.abs(y - spot.row) > 2) continue;
      for (var i = Math.max(0, x - 8); i < Math.min(line.children.length, x + 12); i++) {
        var pic = line.children[i].firstChild;
        var image = pic.getAttribute && pic.getAttribute('data-image');
        if (!image) continue;
        pic.style.backgroundImage = 'url("' + image + '")';
        pic.removeAttribute('data-image');
      }
    }
    if (!still && rows.length) {
      var top = spot.row === 0 ? 0 : rows[spot.row].offsetTop - window.innerHeight * 0.22;
      $('scroll').style.transform = 'translateY(-' + Math.max(0, top) + 'px)';
    }
  }
  /** A press, from the television's remote or from the phone. False when it isn't for the app. */
  function press(k) {
    if (film && started) {
      if (k === 'ok') pressed();
      else if (k === 'back') say({ t: 'choice', act: 'stop' });
      else if (k === 'left' || k === 'right') skip(k === 'left' ? -10 : 10);
      return true;
    }
    if (film && k === 'back') {
      say({ t: 'choice', act: 'stop' });
      return true;
    }
    if (film || !page || !page.rows.length) return false;
    if (k === 'ok') choose(page.rows[spot.row].items[spot.at[spot.row] || 0].act);
    else if (k === 'back') {
      if (!page.back) return false;
      choose('back');
    } else {
      if (k === 'left') spot.at[spot.row]--;
      if (k === 'right') spot.at[spot.row]++;
      if (k === 'up') spot.row--;
      if (k === 'down') spot.row++;
      light();
    }
    return true;
  }

  // ── The film ──
  var film = null;
  var cues = [];
  var error = null;
  var started = false;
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
    });
  }
  /** One of: the code ('home'), the app ('page') or the film (null). */
  function screen(name) {
    $('home').style.display = name === 'home' ? 'block' : 'none';
    $('page').style.display = name === 'page' ? 'block' : 'none';
    document.body.className = name ? '' : 'film';
  }
  function idle() {
    screen(page ? 'page' : 'home');
    light();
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
    film = null;
    cues = [];
    started = false;
    error = null;
    $('line').textContent = '';
    video.removeAttribute('src');
    video.load();
  }
  function obey(m) {
    heardAt = Date.now();
    if (m.t === 'page') return showPage(m.page);
    if (m.t === 'key') return press(m.key);
    if (m.t === 'load') {
      unload();
      film = m;
      idle();
      toast(words.opening);
      status(words.opening);
      $('title').textContent = m.title + (m.sub ? ' · ' + m.sub : '');
      video.src = m.url;
      play();
    } else if (m.t === 'cues') cues = m.cues;
    else if (m.t === 'play') play();
    else if (m.t === 'pause') video.pause();
    else if (m.t === 'seek') {
      video.currentTime = m.to;
      showBar();
    } else if (m.t === 'stop' || m.t === 'bye') {
      unload();
      toast('');
      if (m.t === 'bye') {
        page = null;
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
    screen(null);
    toast('');
    showBar();
    report();
  });
  video.addEventListener('error', function () {
    if (!film || !video.getAttribute('src')) return;
    error = 'media';
    report();
  });
  ['pause', 'ended', 'seeked'].forEach(function (name) {
    video.addEventListener(name, function () {
      if (film) report();
    });
  });
  setInterval(function () {
    // Quiet when the phone is gone: nobody would hear.
    if (Date.now() - heardAt < 60000) report();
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
    return Math.floor(s / 3600) + ':' + two((s / 60) % 60) + ':' + two(s % 60);
  }
  function showBar() {
    var d = video.duration;
    $('bar').style.display = 'block';
    $('clock').textContent = clock(video.currentTime) + (isFinite(d) ? ' / ' + clock(d) : '');
    $('done').style.width = isFinite(d) ? (100 * video.currentTime) / d + '%' : '0';
    clearTimeout(hide);
    hide = setTimeout(function () {
      $('bar').style.display = 'none';
    }, 3000);
  }
  /** The first press also hides the button, fills the screen and lets films have sound. */
  function goFull() {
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
  function skip(by) {
    video.currentTime = Math.max(0, video.currentTime + by);
    showBar();
  }
  document.addEventListener('click', pressed);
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
    // Back with nothing to go back to leaves the page, as anywhere else.
    if (name === 'ok') {
      e.preventDefault();
      goFull();
      if (!press('ok')) pressed();
    } else if (press(name)) e.preventDefault();
  });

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
