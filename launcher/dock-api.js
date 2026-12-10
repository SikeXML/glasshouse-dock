/*
 * Glasshouse Dock as a Glasshouse launcher: what the dock's server code used
 * to do, now done in the page with Glasshouse's launcher API
 * (docs/development/WRITING-LAUNCHERS.md in Glasshouse), so a Glasshouse
 * update no longer breaks the dock.
 *
 * Both pages call dockApi(path, method, data, cb) with the routes they always
 * used; this file answers them:
 *   /api/dock/config      the settings, kept in Glasshouse's launcher storage
 *   /api/dock/gallery     the paintings shipped in gallery/
 *   /api/dock/wallpaper   a picture of your own, saved as Glasshouse's wallpaper
 *   /api/home/catalogue   apps and inputs, from Glasshouse.catalogue()
 *   /api/home/open        Glasshouse.open() and Glasshouse.lgHome()
 * Anything else goes to Glasshouse as it is (recent apps on Back).
 *
 * settings.html opened on a phone has no window.Glasshouse (Glasshouse adds
 * it to the start page only); it uses the same routes the API itself calls.
 *
 * ES5 only. MIT licence, see LICENSE.
 */
(function () {
  'use strict';
  var DEFAULTS = {
    apps: [],                 // dock entries: "app:<id>" or "dev:<id>", up to 8; empty = the first six apps
    row2: ['dock:settings', 'dock:allapps', 'dock:lghome'],
    style: 'tiles',           // tiles | glass | liquid | clear
    tileColors: {},           // entry -> "#rrggbb" (tiles style); none = the icon's own colour
    icons: {},                // entry -> a picture of your own: "/path" on the TV or an https:// address
    size: 'medium',           // small | medium | large
    bar: true,                // the frosted bar behind the dock
    labels: false,            // names under the tiles: true, 'focus' (only the focused one) or false
    accent: '#ffffff',        // the focus ring
    position: 'bottom',       // bottom | middle
    wallpaper: { type: 'glasshouse', value: '', every: 30, caption: true },  // glasshouse | gallery | color | gradient; a picture of your own is Glasshouse's wallpaper; gallery: a painting's id or "rotate"
    dim: 0.15,
    clock: { show: true, position: 'top-right', format: '24', seconds: false, date: true, size: 'medium' },
    weather: { show: false, place: '', lat: null, lon: null, units: 'c' },
    greeting: false,
    hint: true
  };
  
  function mkdir(p) { try { fs.mkdirSync(p); } catch (e) { if (e.code !== 'EEXIST') throw e; } }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function merge(base, extra) {
    var out = clone(base);
    Object.keys(extra || {}).forEach(function (k) {
      var v = extra[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) out[k] = merge(out[k], v);
      else out[k] = v;
    });
    return out;
  }
  
  function read() {
    try { return merge(DEFAULTS, JSON.parse(fs.readFileSync(CONFIG, 'utf8'))); } catch (e) { return clone(DEFAULTS); }
  }
  function write(c) {
    mkdir(ROOT);
    var tmp = CONFIG + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(c, null, 2));
    fs.renameSync(tmp, CONFIG);
  }
  
  var HEX = /^#[0-9a-fA-F]{6}$/;
  var ENTRY = /^(app|dev|dock):[A-Za-z0-9._:\-]{1,120}$/;
  function oneOf(v, list, d) { return list.indexOf(v) >= 0 ? v : d; }
  function num(v, lo, hi, d) { v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; }
  function entries(a, max) {
    if (!Array.isArray(a)) return [];
    var seen = {}, out = [];
    a.forEach(function (x) { if (typeof x === 'string' && ENTRY.test(x) && !seen[x] && out.length < max) { seen[x] = 1; out.push(x); } });
    return out;
  }
  
  /* Everything a client sends is checked against what the page can draw. */
  function clean(c) {
    var o = merge(DEFAULTS, c);
    o.apps = entries(o.apps, 8);
    o.row2 = entries(o.row2, 6);
    o.style = oneOf(o.style, ['tiles', 'glass', 'liquid', 'clear'], 'tiles');
    var tc = {};
    Object.keys(o.tileColors || {}).forEach(function (k) { if (ENTRY.test(k) && HEX.test(o.tileColors[k])) tc[k] = o.tileColors[k]; });
    o.tileColors = tc;
    var ic = {};
    Object.keys(o.icons || {}).forEach(function (k) { var v = o.icons[k]; if (ENTRY.test(k) && typeof v === 'string' && /^(\/|https:\/\/)[^"'<>\s\\]{1,300}$/.test(v)) ic[k] = v; });
    o.icons = ic;
    o.size = oneOf(o.size, ['small', 'medium', 'large'], 'medium');
    o.bar = !!o.bar; o.labels = o.labels === 'focus' ? 'focus' : !!o.labels; o.greeting = !!o.greeting; o.hint = !!o.hint;
    o.accent = HEX.test(o.accent) ? o.accent : '#ffffff';
    o.position = oneOf(o.position, ['bottom', 'middle'], 'bottom');
    var w = o.wallpaper || {};
    o.wallpaper = {
      type: oneOf(w.type, ['glasshouse', 'gallery', 'color', 'gradient'], 'glasshouse'), value: String(w.value || '').slice(0, 200),
      every: [10, 30, 60].indexOf(Number(w.every)) >= 0 ? Number(w.every) : 30, caption: w.caption !== false
    };
    o.dim = num(o.dim, 0, 0.7, 0.15);
    var k = o.clock || {};
    o.clock = {
      show: !!k.show,
      position: oneOf(k.position, ['top-left', 'top-right', 'top-center', 'center', 'bottom-right'], 'top-right'),
      format: oneOf(String(k.format), ['12', '24'], '24'),
      seconds: !!k.seconds, date: !!k.date,
      size: oneOf(k.size, ['small', 'medium', 'large', 'huge'], 'medium')
    };
    var w2 = o.weather || {};
    o.weather = {
      show: !!w2.show, place: String(w2.place || '').slice(0, 80),
      lat: w2.lat === null || w2.lat === '' ? null : num(w2.lat, -90, 90, null),
      lon: w2.lon === null || w2.lon === '' ? null : num(w2.lon, -180, 180, null),
      units: oneOf(w2.units, ['c', 'f'], 'c')
    };
    return o;
  }

  var KEY = 'config';
  var GH = function () { return window.Glasshouse || (window.parent !== window && window.parent.Glasshouse) || null; };

  function xhr(method, path, body, type, cb) {
    var x = new XMLHttpRequest();
    x.open(method, path, true);
    x.timeout = 15000;
    if (body !== null && body !== undefined) x.setRequestHeader('Content-Type', type || 'application/json');
    x.onload = function () {
      var r = null;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      if (x.status >= 200 && x.status < 300) return cb(r || { ok: true });
      cb({ ok: false, status: x.status, error: (r && r.error) || 'HTTP ' + x.status });
    };
    x.onerror = x.ontimeout = function () { cb({ ok: false, error: 'Glasshouse is not answering' }); };
    x.send(body === null || body === undefined ? null : (type ? body : JSON.stringify(body)));
  }

  /* Read fresh each time: the kit reads its storage once per page load, and a phone may have changed it since. */
  function readConfig(cb) {
    xhr('GET', '/api/home/store', null, null, function (r) {
      if (r.ok !== false && r.values) return cb(clean(r.values[KEY] || {}));
      var gh = GH();
      if (!gh) return cb(clean({}));
      gh.storage.get(KEY, function (err, v) { cb(clean(v || {})); });
    });
  }
  function writeConfig(c, cb) {
    var gh = GH();
    if (gh) return gh.storage.set(KEY, c, function (err) { cb(err ? { ok: false, error: err.message } : { ok: true }); });
    xhr('POST', '/api/home/store', { key: KEY, value: c }, null, cb);
  }

  var lanAddress = null;
  function lan(cb) {
    if (lanAddress !== null) return cb(lanAddress);
    xhr('GET', '/api/caps', null, null, function (r) {
      lanAddress = (r && r.origin) ? String(r.origin).replace(/^https?:\/\//, '').replace(/:\d+$/, '') : '';
      cb(lanAddress);
    });
  }

  function catalogue(cb) {
    var gh = GH();
    if (!gh) return xhr('GET', '/api/home/catalogue', null, null, cb);
    gh.catalogue(function (err, c) {
      if (err) return cb({ ok: false, error: err.message });
      var apps = [], devices = [], i;
      for (i = 0; i < c.apps.length; i++) if (!c.apps[i].hidden) apps.push({ id: c.apps[i].id, title: c.apps[i].title });
      for (i = 0; i < c.inputs.length; i++) if (!c.inputs[i].hidden) devices.push({ id: c.inputs[i].id, name: c.inputs[i].title });
      cb({ ok: true, apps: apps, devices: devices });
    });
  }

  function open(d, cb) {
    var gh = GH(), done = function (err) { cb(err ? { ok: false, error: err.message } : { ok: true }); };
    if (!gh) return xhr('POST', '/api/home/open', d, null, cb);
    if (d.kind === 'lg') return gh.lgHome(done);
    gh.open(d.kind === 'dev' ? 'input' : 'app', d.id, done);
  }

  var paintings = null;
  function gallery(cb) {
    if (paintings) return cb({ ok: true, paintings: paintings });
    xhr('GET', galleryBase() + 'gallery.json', null, null, function (r) {
      paintings = Array.isArray(r) ? r : [];
      cb({ ok: true, paintings: paintings });
    });
  }
  /* settings.html and index.html sit side by side in the launcher's folder, with gallery/ beside them */
  function galleryBase() { return 'gallery/'; }

  /*
   * A picture of your own becomes Glasshouse's Home wallpaper, for every time of
   * day, so the dock's "Glasshouse" background shows it. Made 1920 x 1080 or
   * smaller as a JPEG first, as Glasshouse's own dashboard does.
   */
  var SLOTS = ['morning', 'afternoon', 'evening', 'night'];
  function uploadPicture(file, cb) {
    var url = (window.URL || window.webkitURL).createObjectURL(file), img = new Image();
    img.onerror = function () { cb({ ok: false, error: 'That picture could not be read' }); };
    img.onload = function () {
      var k = Math.min(1, 1920 / img.width, 1080 / img.height);
      var c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      (window.URL || window.webkitURL).revokeObjectURL(url);
      var bin = atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var n = 0;
      (function next() {
        if (n === SLOTS.length) return cb({ ok: true });
        xhr('POST', '/api/home/wallpapers/upload?slot=' + SLOTS[n++], bytes, 'image/jpeg', function (r) {
          if (r.ok === false) return cb(r);
          next();
        });
      })();
    };
    img.src = url;
  }

  window.dockGalleryImage = function (id, thumb) { return galleryBase() + (thumb ? 'thumbs/' : '') + encodeURIComponent(id); };
  window.dockIcon = function (appId) { var gh = GH(); return gh ? gh.iconUrl(appId) : '/api/home/icon?id=' + encodeURIComponent(appId); };
  window.dockUploadPicture = uploadPicture;

  window.dockApi = function (path, method, data, cb) {
    cb = cb || function () {};
    if (path === '/api/dock/config' && method === 'GET') {
      return readConfig(function (c) { lan(function (l) { cb({ ok: true, config: c, lan: l || null }); }); });
    }
    if (path === '/api/dock/config' && method === 'POST') {
      return readConfig(function (c) {
        var next = clean(merge(c, data || {}));
        writeConfig(next, function (r) { cb(r.ok === false ? r : { ok: true, config: next }); });
      });
    }
    if (path === '/api/dock/gallery') return gallery(cb);
    if (path === '/api/home/catalogue') return catalogue(cb);
    if (path === '/api/home/open') return open(data || {}, cb);
    if (path === '/api/home/beat') return cb({ ok: true });   /* home-kit.js sends the heartbeat */
    xhr(method, path, method === 'POST' ? (data || {}) : null, null, cb);
  };
})();
