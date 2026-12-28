// Malaluna: server del gioco. Avvio: node server.js
const http = require('http'), fs = require('fs'), path = require('path');
const G = require('./gioco');
const PORT = +process.env.PORT || 3000;
const HTML = ['index.html', 'text/html; charset=utf-8'], JS = 'text/javascript; charset=utf-8';
const FILES = { '/': HTML, '/tv': HTML, '/stile.css': ['stile.css', 'text/css; charset=utf-8'] };
for (const f of ['qrcode.js', 'disegni.js', 'suono.js', 'app.js']) FILES['/' + f] = [f, JS];
for (const f of fs.readdirSync(path.join(__dirname, 'public'))) if (f.endsWith('.woff2')) FILES['/' + f] = [f, 'font/woff2'];
for (const f of fs.readdirSync(path.join(__dirname, 'public/voce'))) if (f.endsWith('.mp3')) FILES['/voce/' + f] = ['voce/' + f, 'audio/mpeg'];
const send = (res, code, body) => { if (res.destroyed || res.headersSent) return; res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
const bad = m => Object.assign(new Error(m), { user: true });
const body = req => new Promise((ok, no) => {
  let s = ''; req.setEncoding('utf8');
  req.on('data', d => { s += d; if (s.length > 5000) { no(bad('Troppi dati.')); req.destroy(); } });
  req.on('end', () => { try { const o = JSON.parse(s || '{}'); ok(o && typeof o === 'object' ? o : {}); } catch { no(bad('Richiesta non valida.')); } });
  req.on('error', no);
});
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    if ((req.method === 'GET' || req.method === 'HEAD') && FILES[u.pathname]) {
      const [f, type] = FILES[u.pathname];
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': /mp3|woff2/.test(f) ? 'public, max-age=86400' : 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
      return req.method === 'HEAD' ? res.end() : fs.createReadStream(path.join(__dirname, 'public', f)).pipe(res);
    }
    if (req.method !== 'POST') return send(res, 404, { error: 'Pagina non trovata.' });
    const b = await body(req);
    if (u.pathname === '/api/state') return send(res, 200, await G.state(b.code, b.token, b.v, 20000, stop => res.on('close', stop)));
    if (u.pathname === '/api/create') return send(res, 200, G.create(b.name));
    if (u.pathname === '/api/join') return send(res, 200, G.join(b.code, b.name));
    if (u.pathname === '/api/tv') return send(res, 200, G.tv());
    if (u.pathname === '/api/screen') return send(res, 200, G.screen(b.code));
    if (u.pathname === '/api/act') { G.act(b.code, b.token, b); return send(res, 200, { ok: true }); }
    send(res, 404, { error: 'Pagina non trovata.' });
  } catch (e) {
    if (!e.user) console.error(e);
    send(res, e.user ? 400 : 500, { error: e.user ? e.message : 'Errore del server.' });
  }
});
setInterval(() => { try { G.tick(); } catch (e) { console.error(e); } }, 200);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(0));
server.listen(PORT, '0.0.0.0', () => console.log(`Malaluna è accesa: http://localhost:${PORT}`));
