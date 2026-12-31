// Gioca da solo molte partite, con tutti i ruoli, e controlla regole e segreti.
const assert = require('assert');
let T = 1e12; Date.now = () => T;
const G = require('./gioco');
const caso = a => a[Math.floor(Math.random() * a.length)];
function apri(n, prepara = () => {}) {
  const h = G.create('Gioc0'), t = [h.token], c = h.code;
  for (let i = 1; i < n; i++) t.push(G.join(c, 'Gioc' + i).token);
  const room = G.rooms.get(c); prepara((type, x) => G.act(c, h.token, { type, ...x }), room);
  return { c, t, room, vedi: i => G.view(room, room.players[i]), fa: (i, type, x) => G.act(c, t[i], { type, passo: room.passo, ...x }) };
}
const avanti = (g, ms = 1000) => { T += ms; g.room.players.forEach(p => { if (!p.via) p.seen = T; }); g.room.screens.forEach(s => { s.seen = T; }); G.tick(T); };
function controlla(g) {
  g.room.players.forEach((p, i) => { if (!p.schermo || g.room.phase === 'fine') return; const v = g.vedi(i); assert(v.tv && !v.io?.saputo && !v.io?.indizi); v.players.forEach(x => { if (x.ruolo) assert(x.svelato, 'il telefono sulla TV svela un ruolo'); }); }); // nessun telefono riceve ruoli che non deve conoscere
  const r = g.room, tv = G.view(r, { id: 'tv', tv: true });
  if (r.phase !== 'fine') tv.players.forEach(p => { if (p.ruolo) assert(p.svelato, 'la TV svela un ruolo'); });
  assert(!tv.io && !tv.toccabili);
  r.players.forEach((me, i) => { const v = g.vedi(i);
    if (r.phase !== 'fine' && me.vivo && !me.schermo) v.players.forEach(p => { if (p.ruolo && p.id !== me.id && !p.svelato) assert(me.ruolo === 'lupo' && p.ruolo === 'lupo', 'ruolo trapelato'); });
    if (me.ruolo !== 'strega') assert(!v.io || v.io.preda === undefined); });
  assert(!JSON.stringify(tv).includes('intese'));
}
function gioca(g, astuto = false) {
  const { room } = g; g.fa(0, 'start'); let passi = 0, fasi = [];
  while (room.phase !== 'fine') {
    if (fasi[fasi.length - 1] !== room.phase) fasi.push(room.phase); controlla(g);
    room.players.forEach((p, i) => {
      if (p.via) return; const v = g.vedi(i);
      if (room.phase === 'ruoli') g.fa(i, 'pronto');
      if (v.io && !v.tv && !v.io.vivo && !v.io.scommessa) g.fa(i, 'scommetti', { v: caso(['lupi', 'villaggio']) });
      if (v.io?.indizi && !room.scelte[p.id]) return g.fa(i, 'scegli', { id: caso(v.io.indizi).id });
      if (!v.toccabili?.length || room.scelte[p.id]) return;
      let id = caso(v.toccabili);
      if (room.phase === 'notte' && p.ruolo === 'lupo' && v.io.intese.length) id = v.io.intese[0].a;
      if (room.phase === 'notte' && p.ruolo === 'veggente') id = caso(v.toccabili.filter(x => !p.saputo.some(s => s.id === x)).concat(v.toccabili.slice(0, 1)));
      if (room.phase === 'strega') id = p.ruolo === 'strega' ? caso(['cura', 'niente', id]) : 'niente';
      if (astuto && room.phase === 'voto') { // il veggente convince parte del paese
        const vg = room.players.find(x => x.ruolo === 'veggente' && x.vivo), noto = vg && vg.saputo.find(s => s.lupo && v.toccabili.includes(s.id));
        if (noto && p.ruolo !== 'lupo' && Math.random() < .75) id = noto.id;
      }
      g.fa(i, 'scegli', { id });
    });
    if (room.phase === 'giorno' && Math.random() < .5) g.fa(0, 'voto');
    avanti(g); assert(++passi < 5000, 'partita bloccata in ' + room.phase);
  }
  controlla(g); return { chi: room.fine, fasi, giri: room.giro };
}
if (process.argv[2] === 'equilibrio') {
  for (const n of [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20]) for (const q of n < 6 ? [false] : [false, true]) { const c = {}; let giri = 0; const N = 400;
    for (let k = 0; k < N; k++) { const g = apri(n, (f, r) => { if (q) f('quieta'); }); if (process.argv[3]) g.fa(0, 'schermo', { v: true }); const r = gioca(g, true); c[r.chi] = (c[r.chi] || 0) + 1; giri += r.giri; G.rooms.clear(); }
    console.log(n, q ? 'prima notte quieta' : 'normale', 'villaggio', Math.round(100 * (c.villaggio || 0) / N) + '%', 'notti', (giri / N).toFixed(1)); }
  process.exit();
}
const esiti = {}, viste = new Set();
for (let k = 0; k < 600; k++) {
  const n = 4 + k % 17, g = apri(n, (f, room) => { for (const e of ['strega', 'cacciatore', 'innamorati', 'matto']) if (n > 9 && Math.random() < .6) f('extra', { v: e }); if (Math.random() < .5) f('svela'); if (Math.random() < .3) f('quieta'); if (k % 3 === 0) f('mode', { v: 'distanza' }); });
  if (k % 2) G.screen(g.c); else if (k % 3) g.fa(k % 5 % n, 'schermo', { v: true, gioca: n < 5 || k % 4 > 0 });
  const r = gioca(g); esiti[r.chi] = (esiti[r.chi] || 0) + 1; r.fasi.forEach(f => viste.add(f)); G.rooms.clear();
}
for (const f of ['ruoli', 'notte', 'strega', 'alba', 'giorno', 'voto', 'spoglio', 'verdetto', 'cacciatore', 'sparo']) assert(viste.has(f), 'fase mai vista: ' + f);
for (const f of ['villaggio', 'lupi', 'matto']) assert(esiti[f], 'finale mai visto: ' + f);
// Il telefono duplicato sulla TV
{ const g = apri(7), r = g.room; g.fa(2, 'schermo', { v: true }); assert.throws(() => g.fa(3, 'schermo', { v: true }), /già il telefono/);
  g.fa(0, 'start'); assert.equal(r.players[2].ruolo, 'sindaco'); assert(g.vedi(2).narra && !g.vedi(0).narra); assert.equal(g.vedi(4).players[2].ruolo, 'sindaco'); assert.throws(() => g.fa(2, 'schermo', { v: false }), /prossima/);
  while (r.phase === 'ruoli') avanti(g); const l = r.players.findIndex(p => p.ruolo === 'lupo'); g.fa(l, 'scegli', { id: r.players[2].id }); assert(!r.scelte[r.players[l].id], 'la prima notte il sindaco è al sicuro');
  const h = apri(5); h.fa(0, 'schermo', { v: true, gioca: false }); h.fa(0, 'start'); assert.equal(h.room.players[0].ruolo, null); assert(h.vedi(0).tv && h.room.rapida); }
// La TV apre la stanza da sola, chi inquadra entra, si parte quando tutti sono pronti
{ const tv = G.tv(), r = G.rooms.get(tv.code); assert.equal(r.players.length, 0); const t = [], ctl = () => { T += 1000; r.players.forEach(p => { p.seen = T; }); r.screens.forEach(s => { s.seen = T; }); G.tick(T); };
  for (let i = 0; i < 5; i++) t.push(G.join(tv.code, 'G' + i).token); const io = (i, type, x) => G.act(tv.code, t[i], { type, passo: r.passo, ...x }); assert.equal(r.hostId, r.players[0].id);
  assert(G.view(r, r.players[0]).narra, 'finché la TV è muta parla il telefono di chi guida'); G.act(tv.code, tv.token, { type: 'audio', v: true }); assert(!G.view(r, r.players[0]).narra);
  [0, 1, 2, 3].forEach(i => io(i, 'pronto')); for (let k = 0; k < 20; k++) ctl(); assert.equal(r.phase, 'lobby', 'non parte se manca un pronto');
  io(4, 'pronto'); ctl(); assert(r.deadline); t.push(G.join(tv.code, 'Tardi').token); ctl(); assert.equal(r.deadline, 0, 'chi entra ferma il conto alla rovescia');
  io(5, 'pronto'); for (let k = 0; k < 8; k++) ctl(); assert.equal(r.phase, 'ruoli'); io(0, 'reset'); assert(r.players.every(p => !p.pronto), 'a ogni partita si ridà il pronto');
  for (let i = 0; i < 6; i++) io(i, 'leave'); assert(G.rooms.has(tv.code) && r.phase === 'lobby' && !r.hostId, 'la TV resta pronta');
  const h = G.create('Io'), st = G.rooms.get(h.code); assert.throws(() => G.act(h.code, h.token, { type: 'collega', codice: 'ZZZZZZ' }), /non trovata/); G.act(h.code, h.token, { type: 'collega', codice: tv.code }); assert.equal(st.screens.length, 1);
  G.state(tv.code, tv.token, 0).then(v => { if (v.code !== h.code) { console.error('la TV non ha seguito la stanza'); process.exit(1); } }); }
// Situazioni precise
{ const L = { id: 'a', ruolo: 'lupo', vivo: true, amore: 'b' }, C = { id: 'b', ruolo: 'contadino', vivo: true, amore: 'a' };
  assert.equal(G.vincitore({ players: [L, C] }), 'amore'); assert.equal(G.vincitore({ players: [{ ...L, amore: null }, { ...C, amore: null }] }), 'lupi'); assert.equal(G.vincitore({ players: [C] }), 'villaggio'); assert.equal(G.vincitore({ players: [] }), 'vuoto'); }
{ const g = apri(3); assert.throws(() => g.fa(0, 'start'), /almeno 4/); }
{ const conta = g => g.room.players.reduce((c, p) => { c[p.ruolo] = (c[p.ruolo] || 0) + 1; return c; }, {});
  for (let n = 4; n <= 9; n++) { const g = apri(n, f => ['strega', 'cacciatore', 'matto', 'innamorati'].forEach(v => f('extra', { v }))); g.fa(0, 'start'); assert.deepEqual(conta(g), { lupo: 1, guardia: 1, contadino: n - 2 }, 'fino a 9: lupo, guardia e contadini'); assert(g.room.players.every(p => !p.amore)); }
  const g = apri(10, f => ['strega', 'cacciatore', 'matto', 'innamorati'].forEach(v => f('extra', { v }))); g.fa(0, 'start'); assert.deepEqual(conta(g), { lupo: 2, guardia: 1, veggente: 1, strega: 1, cacciatore: 1, matto: 1, contadino: 3 }); assert.equal(g.room.players.filter(p => p.amore).length, 2); }
{ const g = apri(7), r = g.room; g.fa(0, 'start'); while (r.phase !== 'giorno') { avanti(g); if (r.phase === 'fine') throw Error('finita presto'); } const i = r.players.map((p, k) => p.vivo ? k : -1).filter(k => k >= 0);
  i.slice(1).forEach(k => g.fa(k, 'pronto')); for (let k = 0; k < 20; k++) avanti(g); assert.equal(r.phase, 'giorno', 'si aspetta chi vuole parlare'); g.fa(i[0], 'pronto'); avanti(g); assert.equal(r.phase, 'voto', 'tutti pronti: si vota'); }
{ const g = apri(11); assert.throws(() => g.fa(1, 'start'), /solo chi ha creato/); g.fa(0, 'start');
  const r = g.room; g.t.forEach((_, i) => g.fa(i, 'pronto')); avanti(g, 500); assert.equal(r.phase, 'ruoli', 'la voce va lasciata finire'); while (r.phase === 'ruoli') avanti(g);
  assert.equal(r.phase, 'notte'); const di = x => r.players.findIndex(p => p.ruolo === x), v = di('contadino'), gu = di('guardia'), lup = r.players.map((p, i) => p.ruolo === 'lupo' ? i : -1).filter(i => i >= 0);
  assert.equal(lup.length, 2); g.fa(lup[0], 'scegli', { id: r.players[lup[1]].id }); assert(!r.scelte[r.players[lup[0]].id], 'un lupo non colpisce un lupo');
  lup.forEach(i => g.fa(i, 'scegli', { id: r.players[v].id })); g.fa(gu, 'scegli', { id: r.players[v].id }); while (r.phase === 'notte') avanti(g);
  assert.equal(r.phase, 'alba'); assert(r.players[v].vivo, 'la guardia salva'); while (r.phase === 'alba') avanti(g);
  g.fa(0, 'pausa'); const f = r.phase; avanti(g, 1e6); assert.equal(r.phase, f, 'la pausa ferma tutto'); g.fa(0, 'pausa'); g.fa(0, 'voto'); while (r.phase === 'voto') avanti(g); while (r.phase !== 'notte') avanti(g);
  g.fa(gu, 'scegli', { id: r.players[v].id }); assert(!r.scelte[r.players[gu].id], 'la guardia non protegge due volte di fila la stessa persona');
  lup.forEach(i => g.fa(0, 'kick', { id: r.players[i].id })); if (lup[0] !== 0 && lup[1] !== 0) assert.equal(r.fine, 'villaggio'); }
{ const g = apri(7, f => f('mode', { v: 'distanza' })), r = g.room; g.fa(0, 'start'); while (r.phase === 'ruoli') avanti(g);
  const l = r.players.findIndex(p => p.ruolo === 'lupo'), a = r.players.findIndex(p => p.ruolo !== 'lupo'); g.fa(l, 'chat', { testo: 'segreto' });
  assert(!JSON.stringify(g.vedi(a)).includes('segreto')); assert.throws(() => g.fa(a, 'chat', { testo: 'ciao' }), /non puoi/); }
setImmediate(() => { console.log('Tutto a posto.', JSON.stringify(esiti)); process.exit(); });
