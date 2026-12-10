/*
 * A stand-in for Glasshouse, to try the launcher in a computer's browser
 * without a TV:
 *   node tools/dev-server.js --kit <glasshouse>/server/assets/home-kit.js [--port 8765]
 * then open http://localhost:8765/home/launcher/ at 1920 x 1080, or
 * /home/launcher/settings.html at a phone's width. Settings are kept in
 * memory; opening an app is printed here.
 */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), url = require('url');
var arg = function (n, d) { var i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
var PORT = +arg('--port', 8765), KIT = arg('--kit', null);
var ROOT = path.join(__dirname, '..');
var store = {};
var APPS = [['netflix', 'Netflix', '#e50914'], ['youtube.leanback.v4', 'YouTube', '#ff0000'], ['com.disney.disneyplus-prod', 'Disney+', '#113ccf'],
  ['spotify-beehive', 'Spotify', '#1db954'], ['amazon', 'Prime Video', '#00a8e1'], ['tv.stremioorigin.app', 'Origin', '#7b5cff'], ['com.webos.app.browser', 'Web Browser', '#555']];
var TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.md': 'text/plain' };

function send(res, code, body, type) { res.writeHead(code, { 'Content-Type': type || 'application/json', 'Cache-Control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); }
function body(req, cb) { var b = ''; req.on('data', function (d) { b += d; }); req.on('end', function () { try { cb(JSON.parse(b || '{}')); } catch (e) { cb({}); } }); }

http.createServer(function (req, res) {
  var u = url.parse(req.url, true), p = u.pathname;
  if (p === '/home/launcher' ) { res.writeHead(302, { Location: '/home/launcher/' }); return res.end(); }
  if (p.indexOf('/home/launcher/') === 0) {
    var rel = decodeURIComponent(p.slice(15)) || 'index.html';
    var file = /^gallery\//.test(rel) ? path.join(ROOT, rel) : path.join(ROOT, 'launcher', rel);
    if (file.indexOf(ROOT) !== 0) return send(res, 404, 'no');
    return fs.readFile(file, function (e, b) {
      if (e) return send(res, 404, 'not found', 'text/plain');
      if (rel === 'index.html') b = String(b).replace('<head>', '<head><script src="/assets/home-kit.js"></script>');
      send(res, 200, b, TYPES[path.extname(file)] || 'application/octet-stream');
    });
  }
  if (p === '/assets/home-kit.js') return KIT ? send(res, 200, fs.readFileSync(KIT), TYPES['.js']) : send(res, 404, '// pass --kit', 'text/plain');
  if (p === '/api/home/store' && req.method === 'GET') return send(res, 200, { ok: true, values: store });
  if (p === '/api/home/store') return body(req, function (d) { if (d.value === null) delete store[d.key]; else store[d.key] = d.value; send(res, 200, { ok: true }); });
  if (p === '/api/home/catalogue') return send(res, 200, { ok: true, apps: APPS.map(function (a) { return { id: a[0], title: a[1] }; }),
    devices: [{ id: 'com.webos.app.hdmi1', name: 'PlayStation 5', port: 1 }, { id: 'com.webos.app.hdmi2', name: 'HDMI 2', port: 2, unused: true }], layout: {}, order: {} });
  if (p === '/api/home/beat') return send(res, 200, { ok: true, launcher: 'glasshouse-dock', build: 'dev', covered: false, layoutVersion: 1 });
  if (p === '/api/home/open') return body(req, function (d) { console.log('open', JSON.stringify(d)); send(res, 200, { ok: true }); });
  if (p === '/api/home/icon') {
    var a = APPS.filter(function (x) { return x[0] === u.query.id; })[0] || ['', '?', '#444'];
    return send(res, 200, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="16" fill="' + a[2] + '"/><text x="40" y="52" font-size="34" text-anchor="middle" fill="#fff" font-family="Arial">' + a[1].charAt(0) + '</text></svg>', 'image/svg+xml');
  }
  if (p === '/api/home/recents') return send(res, 200, { ok: true, apps: [] });
  if (p === '/api/caps') return send(res, 200, { ok: true, origin: 'http://192.168.1.50:' + PORT });
  if (p === '/api/home/wallpapers/upload') { var n = 0; req.on('data', function (d) { n += d.length; }); return req.on('end', function () { console.log('wallpaper', u.query.slot, n, 'bytes'); send(res, 200, { ok: true }); }); }
  send(res, 404, { ok: false, error: 'not found' });
}).listen(PORT, function () { console.log('http://localhost:' + PORT + '/home/launcher/'); });
