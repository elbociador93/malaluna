// Regole di Malaluna: stanze, ruoli segreti, notti, votazioni, fantasmi. Nessuna dipendenza.
const { randomInt, randomBytes } = require('crypto');
const VOCI = require('./voci');
let DURATE = {}; try { DURATE = require('./public/voce/durate.json'); } catch { /* senza registrazioni si usano tempi stimati */ }

const rooms = new Map();
const ONLINE_MS = 12000, HOST_MS = 90000, IDLE_MS = 24 * 3600e3, MIN = 4, PIENA = 6, GRANDE = 10, MAX = 30, ATTESA_VIA = 6000;
const EXTRA = ['strega', 'cacciatore', 'innamorati', 'matto'], TEMPI = [0, 2, 3, 5, 8]; // 0 = automatico
const err = m => { throw Object.assign(new Error(m), { user: true }); };
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const pesca = a => a[randomInt(a.length)];
const mescola = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const quantiLupi = n => n < GRANDE ? 1 : n < 12 ? 2 : n < 16 ? 3 : 4;
// Fino a 9 giocatori: un lupo, una guardia e contadini. Veggente e ruoli extra entrano da 10 in su.
function composizione(room, n, sindaco) {
  const c = { lupo: quantiLupi(n), guardia: 1 };
  if (n >= GRANDE) { c.veggente = 1; room.extra.filter(e => e !== 'innamorati').forEach(e => { c[e] = 1; }); }
  if (sindaco) c.sindaco = 1;
  c.contadino = n - Object.values(c).reduce((a, b) => a + b, 0);
  return c;
}

const bump = room => { room.v++; const w = [...room.waiters]; room.waiters.clear(); w.forEach(f => f()); };
const online = (p, now = Date.now()) => p.open > 0 || now - p.seen < ONLINE_MS;
const byId = (room, id) => room.players.find(p => p.id === id);
const token = () => randomBytes(16).toString('hex');
const vivi = room => room.players.filter(p => p.vivo);
const lupi = room => vivi(room).filter(p => p.ruolo === 'lupo');
// Un telefono duplicato sulla TV mostra tutto a tutti: chi lo usa gioca come sindaco, un ruolo senza segreti, oppure non gioca.
const giocatori = room => room.players.filter(p => online(p) && !(p.schermo && !p.gioca));
const segreti = room => vivi(room).filter(p => !p.schermo);
const solo = room => room.comp?.lupo === 1;
const conRuolo = (room, r) => room.players.find(p => p.ruolo === r);

// ---- Stanze
function addPlayer(room, name) {
  name = clean(name, 14);
  if (!name) err('Scrivi il tuo nome.');
  const same = room.players.find(p => p.name.toLowerCase() === name.toLowerCase());
  if (same) {
    if (online(same)) err('C\'è già un giocatore con questo nome.');
    same.token = token(); same.seen = Date.now(); same.on = true; bump(room); // rientra e tiene il suo ruolo
    return same;
  }
  if (room.players.length >= MAX) err('Il paese è pieno: massimo ' + MAX + ' giocatori.');
  const p = { id: 'p' + (++room.n), token: token(), name, look: room.n - 1, wins: 0, schermo: false, gioca: true, vivo: false, ruolo: null, seen: Date.now(), open: 0, on: true };
  room.players.push(p); room.hostId ||= p.id; bump(room);
  return p;
}
const vuota = () => ({ phase: 'lobby', giro: 0, scelte: {}, deadline: 0, minAt: 0, durata: 0, pausa: 0, voce: [], alba: null, voti: null, esito: null, indizio: null, indizi: null, indizioDato: false, ballottaggio: null, coda: null, diario: [], fine: null, avviso30: false, rapida: false, inGioco: 0, chat: [], ultimiVoti: {} });
function nuovaStanza() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code; do { code = Array.from({ length: 6 }, () => pesca(abc)).join(''); } while (rooms.has(code));
  const room = { code, v: 1, n: 0, players: [], screens: [], waiters: new Set(), hostId: null, mode: 'insieme', minuti: 0, extra: [], svela: true, quieta: false, partite: 0, touched: Date.now(), ...vuota() };
  rooms.set(code, room); return room;
}
function create(name) {
  if (!clean(name, 14)) err('Scrivi il tuo nome.');
  const room = nuovaStanza(), p = addPlayer(room, name);
  return { code: room.code, token: p.token };
}
// La TV apre la stanza da sola e mostra il QR: il primo che entra guida la partita.
function tv() { return screen(nuovaStanza().code); }
const getRoom = code => rooms.get(String(code || '').toUpperCase().trim()) || err('Stanza non trovata. Controlla il codice.');
function join(code, name) { let room = getRoom(code); if (room.vai) room = getRoom(room.vai); const p = addPlayer(room, name); return { code: room.code, token: p.token }; }
function screen(code) {
  const room = getRoom(code);
  if (room.screens.length >= 5) err('Ci sono già troppi schermi collegati.');
  const s = { id: 'tv', tv: true, token: token(), seen: Date.now(), open: 0, on: true, voce: false };
  room.screens.push(s); bump(room);
  return { code: room.code, token: s.token, tv: true };
}
function auth(code, tok) {
  const prima = getRoom(code), room = prima.vai ? getRoom(prima.vai) : prima, p = room.players.find(x => x.token === tok) || room.screens.find(x => x.token === tok);
  if (!p) err('Non fai più parte di questa stanza.');
  p.seen = room.touched = Date.now();
  if (!p.on) { p.on = true; bump(room); }
  return [room, p];
}

// ---- Fasi. Ogni fase dura almeno quanto la voce che la racconta.
const quale = (room, base) => { const l = Object.keys(VOCI).filter(k => k.replace(/\d+$/, '') === base); const altri = l.filter(k => !room.voce.includes(k) && k !== room.dette?.[base]); const k = pesca(altri.length ? altri : l); (room.dette ||= {})[base] = k; return k; };
const parla = clips => clips.reduce((t, k) => t + (DURATE[k] || VOCI[k].length * 70) + 350, 0);
const PREMESSA = { notte: 2600, alba: 1800, sparo: 1500 }; // ululato, campana e sparo vengono prima della voce
function fase(room, nome, basi, secondi, min = 0) {
  const voce = basi.map(b => quale(room, b)), detto = parla(voce) + (PREMESSA[nome] || 0);
  room.voce = voce; room.phase = nome; room.passo = (room.passo || 0) + 1; room.pausa = 0;
  room.durata = Math.max(secondi * 1000, detto + 2500); room.dall = Date.now();
  room.deadline = Date.now() + room.durata; room.minAt = Date.now() + Math.max(min * 1000, detto);
  bump(room);
}
function problema(room) { return giocatori(room).length < MIN ? `Servono almeno ${MIN} giocatori.` : null; } // perché non si può ancora partire
// Quando tutti hanno dato il pronto parte un breve conto alla rovescia; se entra qualcuno o uno ci ripensa, si ferma.
function partenza(room, now = Date.now()) {
  if (room.phase !== 'lobby') return;
  const via = !problema(room) && giocatori(room).every(p => p.pronto);
  if (via && !room.deadline) { room.deadline = now + ATTESA_VIA; room.durata = ATTESA_VIA; bump(room); } else if (!via && room.deadline) { room.deadline = 0; bump(room); }
}
function inizia(room) {
  const no = problema(room); if (no) err(no);
  const dentro = giocatori(room), n = dentro.length, sindaco = dentro.find(p => p.schermo);
  const rapida = n < PIENA, comp = composizione(room, n, !!sindaco);
  const mazzo = mescola(Object.entries(comp).filter(([r]) => r !== 'sindaco').flatMap(([r, q]) => Array(q).fill(r)));
  Object.assign(room, vuota(), { rapida, comp, inGioco: n, partite: room.partite + 1 });
  room.players.forEach(p => Object.assign(p, { vivo: false, ruolo: null, svelato: false, uscita: null, amore: null, saputo: [], ultimaGuardia: null, cura: true, veleno: true, ferito: false, scommessa: null, fiuto: 0, pronto: false, vince: false }));
  dentro.forEach(p => { p.vivo = true; p.ruolo = p === sindaco ? 'sindaco' : mazzo.pop(); if (p === sindaco) p.svelato = true; });
  if (n >= GRANDE && room.extra.includes('innamorati')) { const [a, b] = mescola(dentro.filter(p => p !== sindaco)); a.amore = b.id; b.amore = a.id; }
  fase(room, 'ruoli', [], 60);
  room.voce = [room.partite === 1 ? 'ruoli1' : 'ruoli2']; room.minAt = Date.now() + parla(room.voce);
}
function notte(room) {
  room.giro++; room.scelte = {}; room.voti = room.esito = room.alba = room.indizio = room.ballottaggio = null; room.avviso30 = false;
  room.players.forEach(p => { p.ferito = false; });
  room.diario.push({ giro: room.giro });
  const spiriti = fantasmi(room).length;
  room.indizi = !room.rapida && !room.indizioDato && spiriti >= (room.inGioco < 9 ? 1 : 2) && lupi(room).length ? indiziPossibili(room) : null;
  fase(room, 'notte', [room.rapida ? 'rapida' : room.giro === 1 ? 'prima' : 'notte'], 45, 12);
}
const fantasmi = room => room.players.filter(p => p.ruolo && !p.vivo && !p.via && !p.schermo);
const oggi = room => room.diario[room.diario.length - 1];
// Chi ha più voti; in parità si estrae.
function piuVotato(lista) {
  const c = {}; lista.forEach(x => { if (x) c[x] = (c[x] || 0) + 1; });
  const max = Math.max(0, ...Object.values(c)), top = Object.keys(c).filter(k => c[k] === max);
  return { top, max, chi: top.length ? pesca(top) : null };
}
const sceltaDi = (room, p) => p && p.vivo ? byId(room, room.scelte[p.id]) || null : null;

function chiudiNotte(room) {
  const d = oggi(room), nome = p => p ? p.name : null;
  const branco = lupi(room).map(l => room.scelte[l.id]).filter(id => byId(room, id)?.vivo);
  const quieta = room.quieta && room.giro === 1 && !room.rapida;
  room.preda = quieta ? null : piuVotato(branco).chi;
  const g = conRuolo(room, 'guardia'), v = conRuolo(room, 'veggente'), gt = sceltaDi(room, g), vt = sceltaDi(room, v);
  room.protetto = gt ? gt.id : null; if (g && g.vivo) g.ultimaGuardia = room.protetto;
  if (vt) { v.saputo.push({ giro: room.giro, id: vt.id, name: vt.name, lupo: vt.ruolo === 'lupo' }); d.veggente = nome(vt); d.visto = vt.ruolo === 'lupo'; }
  d.preda = nome(byId(room, room.preda)); d.guardia = nome(gt); d.quieta = quieta;
  // Chi non ha poteri indica un sospetto: all'alba il paese sa chi è stato indicato di più.
  const sosp = vivi(room).filter(p => !['lupo', 'guardia', 'veggente', 'sindaco'].includes(p.ruolo));
  sosp.forEach(p => { if (byId(room, room.scelte[p.id])?.ruolo === 'lupo') p.fiuto++; });
  const s = piuVotato(sosp.map(p => room.scelte[p.id])); room.sospetto = s.max >= 2 && s.top.length === 1 ? s.top[0] : null;
  if (room.indizi) {
    const w = piuVotato(fantasmi(room).map(p => room.scelte[p.id]).filter(x => x === 'aspetta' || room.indizi.some(i => i.id === x)));
    if (w.chi && w.chi !== 'aspetta') { room.indizio = room.indizi.find(i => i.id === w.chi).testo; room.indizioDato = true; d.indizio = room.indizio; }
  }
  const st = conRuolo(room, 'strega');
  room.scelte = {}; room.indizi = null;
  if (st && !(st.svelato && !st.vivo) && !st.via) return fase(room, 'strega', ['strega'], 28, 10); // si fa anche se la strega è fuori di nascosto
  alba(room);
}
function esce(room, p, come) {
  if (!p || !p.vivo) return [];
  p.vivo = false; p.uscita = come; p.svelato = room.svela || p.ruolo === 'sindaco';
  const out = [p.id];
  if (p.ruolo === 'cacciatore' && come !== 'via') (room.coda ||= []).push(p.id);
  const a = byId(room, p.amore);
  if (a && a.vivo) out.push(...esce(room, a, 'amore'));
  return out;
}
function alba(room) {
  const d = oggi(room), preda = byId(room, room.preda), st = conRuolo(room, 'strega'), atto = st && st.vivo ? room.scelte[st.id] : null;
  let salvo = !!preda && room.protetto === preda.id, veleno = null;
  if (room.phase === 'strega' && atto) {
    if (atto === 'cura' && st.cura && preda) { st.cura = false; salvo = true; d.cura = preda.name; }
    else if (st.veleno && byId(room, atto)?.vivo) { st.veleno = false; veleno = byId(room, atto); d.veleno = veleno.name; }
  }
  const basi = []; room.alba = { usciti: [], amore: false, ferito: null };
  if (room.rapida) {
    if (preda && !salvo) { preda.ferito = true; room.alba.ferito = preda.id; basi.push('ferito'); } else basi.push(preda ? 'illeso' : 'salvi');
  } else {
    const usciti = []; if (preda && !salvo) usciti.push(...esce(room, preda, 'lupi')); if (veleno) usciti.push(...esce(room, veleno, 'veleno'));
    room.alba.usciti = usciti; room.alba.amore = usciti.some(id => byId(room, id).uscita === 'amore');
    const diretti = usciti.filter(id => byId(room, id).uscita !== 'amore').length;
    basi.push(diretti > 1 ? 'vittime' : diretti ? 'vittima' : d.quieta ? solo(room) ? 'calma' : 'tranquilla' : 'salvi');
    if (room.alba.amore) basi.push('amore');
  }
  if (room.indizio) basi.push('spiriti');
  d.usciti = room.alba.usciti.map(id => byId(room, id).name); d.salvo = salvo;
  room.scelte = {};
  fase(room, 'alba', basi, room.indizio ? 18 : 13);
}
// Dopo ogni uscita: prima il colpo del cacciatore, poi si guarda se qualcuno ha vinto.
function dopo(room, seguito) {
  if (room.coda && room.coda.length) {
    room.cacciatore = room.coda.shift(); room.seguito = seguito; room.scelte = {}; room.colpito = null;
    if (byId(room, room.cacciatore) && vivi(room).length) return fase(room, 'cacciatore', ['cacciatore'], 28);
  }
  const f = vincitore(room); if (f) return fine(room, f);
  if (seguito === 'notte') notte(room); else giorno(room);
}
function sparo(room) {
  const t = byId(room, room.scelte[room.cacciatore]), c = byId(room, room.cacciatore);
  const usciti = t && t.vivo ? esce(room, t, 'sparo') : [];
  room.alba = { usciti, amore: usciti.length > 1, sparo: c ? c.name : '' }; oggi(room).sparo = usciti.length ? t.name : null;
  fase(room, 'sparo', usciti.length ? usciti.length > 1 ? ['sparo', 'amore'] : ['sparo'] : ['vuoto'], 8);
}
function vincitore(room) {
  const v = vivi(room), l = lupi(room).length;
  if (!v.length) return 'vuoto';
  if (v.length === 2 && v[0].amore === v[1].id && (v[0].ruolo === 'lupo') !== (v[1].ruolo === 'lupo')) return 'amore';
  if (!l) return 'villaggio';
  return l >= v.length - l ? 'lupi' : null;
}
function giorno(room) {
  room.players.forEach(p => { p.pronto = false; });
  room.scelte = {}; room.avviso30 = false;
  const s = room.minuti ? room.minuti * 60 : Math.min(360, Math.max(120, vivi(room).length * 30));
  fase(room, 'giorno', ['giorno'], s, 8);
}
function voto(room, tra = null) { room.scelte = {}; room.voti = null; room.ballottaggio = tra; fase(room, 'voto', [tra ? 'pari' : 'voto'], 40, 4); }
const votanti = room => vivi(room).filter(p => !p.ferito);
const votabili = (room, me) => vivi(room).filter(p => p.id !== me.id && (!room.ballottaggio || room.ballottaggio.includes(p.id)));
function spoglio(room) {
  room.voti = mescola(votanti(room).filter(p => byId(room, room.scelte[p.id])?.vivo).map(p => ({ da: p.id, a: room.scelte[p.id] })));
  room.ultimiVoti = Object.fromEntries(room.voti.map(v => [v.da, v.a]));
  room.voti.forEach(v => { if (byId(room, v.a).ruolo === 'lupo') byId(room, v.da).fiuto += 2; });
  room.passoVoto = Math.min(1400, 14000 / Math.max(1, room.voti.length));
  room.primoVoto = parla(['spoglio1']); // i voti si aprono quando il narratore ha finito
  fase(room, 'spoglio', ['spoglio'], (room.primoVoto + 2200 + room.voti.length * room.passoVoto) / 1000);
}
function verdetto(room) {
  const r = piuVotato(room.voti.map(v => v.a)), d = oggi(room);
  if (r.top.length > 1 && !room.ballottaggio) return voto(room, r.top);
  const p = r.top.length === 1 ? byId(room, r.top[0]) : null;
  const usciti = p ? esce(room, p, 'voto') : [];
  room.esito = { id: p ? p.id : null, amore: usciti.slice(1) }; d.voto = p ? p.name : null; room.ballottaggio = null;
  if (p && (room.rapida || p.ruolo === 'matto')) p.svelato = true;
  const basi = [!p ? solo(room) ? 'indeciso' : 'nessuno' : !p.svelato || p.ruolo === 'matto' ? 'deciso' : p.ruolo === 'lupo' ? 'lupo' : 'innocente'];
  if (usciti.length > 1) basi.push('amore');
  fase(room, 'verdetto', basi, 10);
}
function dopoVerdetto(room) {
  const p = byId(room, room.esito.id);
  if (room.rapida) return fine(room, p && p.ruolo === 'lupo' ? 'villaggio' : 'lupi');
  if (p && p.ruolo === 'matto') return fine(room, 'matto');
  dopo(room, 'notte');
}
function fine(room, chi) {
  room.fine = chi; room.coda = null;
  room.players.forEach(p => {
    if (!p.ruolo || p.via) return;
    p.vince = chi === 'amore' ? p.vivo : chi === 'matto' ? p.ruolo === 'matto' : chi === 'lupi' ? p.ruolo === 'lupo' : chi === 'villaggio' ? !['lupo', 'matto'].includes(p.ruolo) : false;
    if (p.vince) p.wins++;
  });
  fase(room, 'fine', ['fine' + (chi === 'lupi' && solo(room) ? 'lupo' : chi)], 1); room.deadline = 0;
}

// ---- Indizi dei fantasmi: sempre veri, mai decisivi
function indiziPossibili(room) {
  const v = vivi(room), l = lupi(room), altri = v.filter(p => !['lupo', 'sindaco'].includes(p.ruolo)), out = [];
  const lettere = s => [...new Set(s.toUpperCase().normalize('NFD').replace(/[^A-Z]/g, ''))];
  const w = pesca(l), let1 = lettere(w.name).filter(c => { const n = altri.filter(p => lettere(p.name).includes(c)).length; return n >= 2 && n < altri.length; });
  if (let1.length) out.push(`Nel nome di un lupo c'è la lettera ${pesca(let1)}.`);
  const gruppo = Math.min(altri.length, Math.max(3, Math.ceil(v.length / 2)));
  if (gruppo >= 3) { const g = mescola([w, ...mescola(altri).slice(0, gruppo - 1)]).map(p => p.name); out.push(`C'è almeno un lupo tra ${g.slice(0, -1).join(', ')} e ${g[g.length - 1]}.`); }
  const vv = Object.entries(room.ultimiVoti), bersagli = mescola(l.map(x => room.ultimiVoti[x.id]).filter(a => a && vv.filter(([da, x]) => x === a && byId(room, da)?.vivo).length >= 2));
  if (bersagli.length && byId(room, bersagli[0])) out.push(`Un lupo ha votato contro ${byId(room, bersagli[0]).name}.`);
  const lung = w.name.length, corti = altri.filter(p => p.name.length <= lung).length, lunghi = altri.filter(p => p.name.length >= lung).length;
  if (corti >= 2 && corti < altri.length) out.push(`Un lupo ha un nome di ${lung} lettere o meno.`);
  else if (lunghi >= 2 && lunghi < altri.length) out.push(`Un lupo ha un nome di almeno ${lung} lettere.`);
  const uno = t => l.length > 1 ? t : t.replace('di un lupo', 'del lupo').replace("C'è almeno un lupo tra", 'Il lupo è tra').replace(/^Un lupo/, 'Il lupo');
  return out.length ? mescola(out).slice(0, 3).map((testo, i) => ({ id: 'i' + i, testo: uno(testo) })) : null;
}

// Usciti tutti: se c'è una TV accesa resta pronta con lo stesso codice, altrimenti la stanza si chiude.
function svuota(room) {
  room.players = []; room.hostId = null;
  if (room.screens.some(s => s.on)) { Object.assign(room, vuota(), { partite: 0 }); room.passo = (room.passo || 0) + 1; } else rooms.delete(room.code);
  bump(room);
}
// Partita creata dal telefono: la TV accesa per conto suo passa in questa stanza.
function collega(room, codice) {
  const r = getRoom(codice); if (r === room) err('Scrivi il codice che vedi sulla TV.');
  if (!r.screens.length || r.players.length) err('Questo non è il codice di una TV libera.');
  room.screens.push(...r.screens); r.screens = []; r.vai = room.code; r.touched = Date.now(); bump(r); bump(room);
}
function remove(room, id) {
  const p = byId(room, id); if (!p) return;
  const inCorso = !['lobby', 'fine'].includes(room.phase) && p.ruolo;
  if (inCorso) { // resta nel racconto, ma fuori dal gioco
    const era = p.vivo; esce(room, p, 'via'); p.via = true; p.svelato = room.svela || p.ruolo === 'sindaco'; p.token = token(); p.on = false; p.seen = 0;
    delete room.scelte[p.id]; room.coda = (room.coda || []).filter(x => x !== id);
    if (era && !room.rapida && !['spoglio', 'alba', 'verdetto', 'sparo', 'cacciatore'].includes(room.phase)) { const f = vincitore(room); if (f) { fine(room, f); } }
    if (era && room.rapida && p.ruolo === 'lupo') fine(room, 'villaggio');
  } else room.players = room.players.filter(x => x !== p);
  const veri = room.players.filter(x => !x.via);
  if (!veri.length) return svuota(room);
  if (room.hostId === id) room.hostId = (veri.find(x => online(x)) || veri[0]).id;
  bump(room);
}
// Dove finisce un messaggio: i lupi di notte tra loro, i fantasmi tra loro, gli altri in piazza.
function canale(room, me) {
  if (room.mode !== 'distanza' || me.tv) return null;
  if (['lobby', 'fine'].includes(room.phase)) return 'piazza';
  if (me.ruolo && !me.vivo) return 'spiriti';
  if (room.phase === 'notte') return me.ruolo === 'lupo' && !room.rapida ? 'branco' : null;
  return me.vivo && ['alba', 'giorno', 'voto', 'verdetto', 'sparo'].includes(room.phase) ? 'piazza' : null;
}
// Chi può essere toccato in questo momento da questo giocatore
function bersagli(room, me) {
  if (room.phase === 'cacciatore') return me.id === room.cacciatore ? vivi(room) : [];
  if (!me.vivo) return [];
  if (room.phase === 'voto') return me.ferito ? [] : votabili(room, me);
  if (me.schermo) return [];
  if (room.phase === 'strega') return vivi(room).filter(p => p !== me);
  if (room.phase !== 'notte') return [];
  if (me.ruolo === 'lupo') return vivi(room).filter(p => p.ruolo !== 'lupo' && !(room.giro === 1 && p.ruolo === 'sindaco')); // la prima notte il sindaco è al sicuro
  if (me.ruolo === 'guardia') return vivi(room).filter(p => p.id !== me.ultimaGuardia);
  return vivi(room).filter(p => p !== me);
}

function act(code, tok, a) {
  const [room, me] = auth(code, tok), host = room.hostId === me.id, ora = a.passo === room.passo;
  if (me.tv) { if (a.type === 'audio' && me.voce !== !!a.v) { me.voce = !!a.v; bump(room); } if (a.type === 'leave') { room.screens = room.screens.filter(x => x !== me); bump(room); } return; }
  const hostOnly = () => host || err('Può farlo solo chi ha creato la partita.');
  const inLobby = () => { hostOnly(); return room.phase === 'lobby'; };
  switch (a.type) {
    case 'mode': if (!inLobby()) return; if (!['insieme', 'distanza'].includes(a.v)) err('Versione non valida.'); room.mode = a.v; if (a.v === 'distanza') room.players.forEach(p => { p.schermo = false; }); bump(room); return;
    case 'minuti': if (!inLobby()) return; if (!TEMPI.includes(a.v)) err('Tempo non valido.'); room.minuti = a.v; bump(room); return;
    case 'extra': if (!inLobby()) return; if (!EXTRA.includes(a.v)) err('Ruolo non valido.'); room.extra = room.extra.includes(a.v) ? room.extra.filter(x => x !== a.v) : [...room.extra, a.v]; bump(room); return;
    case 'svela': if (!inLobby()) return; room.svela = !room.svela; bump(room); return;
    case 'quieta': if (!inLobby()) return; room.quieta = !room.quieta; bump(room); return;
    case 'start': if (inLobby()) inizia(room); return;
    case 'schermo': { // questo telefono va sulla TV (o smette)
      if (room.mode !== 'insieme') err('Lo schermo sulla TV serve quando giocate tutti insieme.');
      if (room.phase !== 'lobby' && me.ruolo) err('Puoi cambiarlo prima della prossima partita.');
      const altro = room.players.find(p => p.schermo && p !== me);
      if (a.v && altro) { if (online(altro)) err(`C'è già il telefono di ${altro.name} sulla TV.`); altro.schermo = false; }
      me.schermo = !!a.v; me.gioca = a.gioca !== false; bump(room); return;
    }
    case 'collega': if (inLobby()) collega(room, a.codice); return;
    case 'pronto': if (room.phase === 'lobby') { me.pronto = a.v !== false; bump(room); partenza(room); return; }
      if (room.phase === 'giorno' && ora && me.vivo) { me.pronto = a.v !== false; bump(room); return; }
      if (room.phase === 'ruoli' && me.vivo && !me.pronto) { me.pronto = true; bump(room); } return;
    case 'scegli': {
      if (!ora) return; const id = String(a.id || '');
      const spirito = room.phase === 'notte' && room.indizi && !me.vivo && me.ruolo && (id === 'aspetta' || room.indizi.some(i => i.id === id));
      const niente = room.phase === 'strega' && me.vivo && (id === 'niente' || (id === 'cura' && me.ruolo === 'strega' && me.cura && room.preda));
      if (!spirito && !niente && !bersagli(room, me).some(p => p.id === id)) return;
      if (room.phase === 'strega' && me.ruolo === 'strega' && !me.veleno && !niente) return;
      room.scelte[me.id] = id; bump(room); if (room.phase === 'cacciatore') sparo(room); return;
    }
    case 'scommetti': if (me.ruolo && !me.vivo && !me.scommessa && room.phase !== 'fine' && ['villaggio', 'lupi'].includes(a.v)) { me.scommessa = a.v; bump(room); } return;
    case 'chat': {
      const testo = clean(a.testo, 200), dove = canale(room, me); if (!testo) return; if (!dove) err('Adesso non puoi scrivere.');
      room.chat.push({ n: (room.nc = (room.nc || 0) + 1), da: me.id, name: me.name, dove, testo }); if (room.chat.length > 200) room.chat.shift(); bump(room); return;
    }
    case 'voto': hostOnly(); if (room.phase === 'giorno' && ora) voto(room); return;
    case 'salta': hostOnly(); if (ora && ['alba', 'verdetto', 'sparo'].includes(room.phase) && Date.now() > room.minAt) scade(room); return;
    case 'pausa': hostOnly(); if (['lobby', 'fine'].includes(room.phase) || !ora) return;
      if (room.pausa) { room.deadline = Date.now() + room.pausa; room.pausa = 0; } else { room.pausa = Math.max(1000, room.deadline - Date.now()); room.deadline = 0; } bump(room); return;
    case 'reset': hostOnly(); { const c = room.chat.filter(m => m.dove === 'piazza').slice(-30); Object.assign(room, vuota()); room.chat = c; }
      room.players = room.players.filter(p => !p.via); room.players.forEach(p => { p.vivo = false; p.ruolo = null; p.svelato = false; p.pronto = false; }); room.passo++; bump(room); return;
    case 'kick': hostOnly(); if (a.id !== me.id) remove(room, a.id); return;
    case 'leave': remove(room, me.id); return;
    default: err('Azione sconosciuta.');
  }
}
function scade(room) {
  room.deadline = 0;
  switch (room.phase) {
    case 'lobby': if (!problema(room)) inizia(room); return;
    case 'ruoli': return notte(room);
    case 'notte': return chiudiNotte(room);
    case 'strega': return alba(room);
    case 'alba': return room.rapida ? giorno(room) : dopo(room, 'giorno');
    case 'giorno': return voto(room);
    case 'voto': return spoglio(room);
    case 'spoglio': return verdetto(room);
    case 'verdetto': return dopoVerdetto(room);
    case 'cacciatore': return sparo(room);
    case 'sparo': return dopo(room, room.seguito);
  }
}
// Hanno scelto tutti? I lupi devono anche essere d'accordo, altrimenti si aspetta la fine del tempo.
function tuttiPronti(room) {
  const v = (room.phase === 'voto' ? vivi(room) : segreti(room)).filter(p => p.on);
  if (room.phase === 'ruoli' || room.phase === 'giorno') return v.length > 0 && v.every(p => p.pronto);
  if (room.phase === 'voto') return v.filter(p => !p.ferito).every(p => room.scelte[p.id]);
  if (room.phase === 'notte') return v.every(p => room.scelte[p.id]) && new Set(lupi(room).filter(p => p.on).map(p => room.scelte[p.id])).size <= 1;
  if (room.phase === 'strega') return v.every(p => room.scelte[p.id]);
  return false;
}

// ---- Quello che vede UN telefono o UNA TV. I segreti degli altri non escono mai dal server.
function view(room, me) {
  const ph = room.phase, tutto = ph === 'fine', schermo = !!me.tv || !!me.schermo, spirito = !!me.ruolo && !me.vivo && !schermo && ph !== 'lobby', gioca = ph !== 'lobby' && !!me.ruolo;
  const branco = gioca && me.ruolo === 'lupo';
  const attesi = ph === 'voto' ? vivi(room).filter(p => p.on && !p.ferito) : segreti(room).filter(p => p.on);
  const conTv = room.screens.some(s => s.on && s.voce) || room.players.some(p => p.schermo && p.on && !p.via);
  const out = {
    code: room.code, v: room.v, me: me.id, tv: schermo, telefono: !!me.schermo, giocaSchermo: !!me.gioca, host: room.hostId, mode: room.mode, phase: ph, passo: room.passo || 0, giro: room.giro, rapida: room.rapida,
    minuti: room.minuti, tempi: TEMPI, extra: room.extra, svela: room.svela, quieta: room.quieta, partite: room.partite, screens: room.screens.filter(s => s.on).length, voceTv: room.screens.some(s => s.on && s.voce), sullaTv: room.players.filter(p => p.schermo && p.on && !p.via).map(p => p.name)[0] || null,
    left: room.pausa || (room.deadline ? Math.max(0, room.deadline - Date.now()) : null), pausa: !!room.pausa, durata: room.durata, ruoli: ph === 'lobby' ? null : room.players.filter(p => p.ruolo).length,
    // A voce parla la TV; senza TV il telefono di chi ha creato la partita. A distanza ognuno sente il proprio.
    narra: schermo || (room.mode === 'distanza' ? true : !conTv && me.id === room.hostId), voce: room.voce, testo: room.voce.map(k => VOCI[k]),
    players: room.players.map(p => ({
      id: p.id, name: p.name, look: p.look, on: p.on, via: !!p.via, wins: p.wins, schermo: p.schermo, regista: p.schermo && !p.gioca, vivo: ph === 'lobby' || p.vivo, attesa: ph !== 'lobby' && !p.ruolo, ferito: !!p.ferito,
      ruolo: ph !== 'lobby' && (tutto || spirito || p.svelato || p.id === me.id || (branco && p.ruolo === 'lupo')) ? p.ruolo : null,
      uscita: p.uscita || null, svelato: !!p.svelato, votato: ph === 'voto' ? !!room.scelte[p.id] : ph === 'lobby' ? !!p.pronto : undefined
    })),
    fatti: ['notte', 'strega', 'voto', 'ruoli', 'giorno'].includes(ph) ? [attesi.filter(p => ph === 'ruoli' || ph === 'giorno' ? p.pronto : room.scelte[p.id]).length, attesi.length] : null,
    comp: ph === 'lobby' ? null : room.comp, stanotte: ph === 'giorno' && room.alba ? room.alba.usciti : null,
    alba: ['alba', 'sparo'].includes(ph) ? room.alba : null, sospetto: ph === 'alba' || ph === 'giorno' ? room.sospetto : null, indizio: ['alba', 'giorno', 'voto'].includes(ph) ? room.indizio : null,
    pronti: ph === 'giorno' ? !!me.pronto : undefined,
    ballottaggio: ph === 'voto' ? room.ballottaggio : null, voti: ph === 'spoglio' ? room.voti : null, passoVoto: room.passoVoto, primoVoto: room.primoVoto, esito: ph === 'verdetto' ? room.esito : null,
    cacciatore: ph === 'cacciatore' ? room.cacciatore : null
  };
  if (ph === 'lobby') { const n = giocatori(room).length; out.previsti = { n, min: MIN, rapida: n < PIENA, comp: composizione(room, Math.max(n, MIN), giocatori(room).some(p => p.schermo)), grande: n >= GRANDE, no: problema(room), pronti: giocatori(room).filter(p => p.pronto).length, mancano: giocatori(room).filter(p => !p.pronto).map(p => p.name) }; }
  if (gioca && me.schermo) { out.io = { ruolo: me.ruolo, vivo: me.vivo, ferito: me.ferito, scelta: room.scelte[me.id] || null }; out.toccabili = bersagli(room, me).map(p => p.id); }
  if (gioca && !schermo) {
    const amato = byId(room, me.amore);
    out.io = { ruolo: me.ruolo, vivo: me.vivo, pronto: me.pronto, ferito: me.ferito, amore: amato ? amato.name : null, scelta: room.scelte[me.id] || null, scommessa: me.scommessa, via: me.via };
    if (me.ruolo === 'veggente') out.io.saputo = me.saputo;
    if (me.ruolo === 'strega') Object.assign(out.io, { cura: me.cura, veleno: me.veleno }, ph === 'strega' && me.vivo ? { preda: room.preda } : {});
    if (branco) { out.io.branco = room.players.filter(p => p.ruolo === 'lupo' && p !== me && !p.via).map(p => p.name); if (ph === 'notte' && me.vivo) out.io.intese = lupi(room).filter(p => p !== me && room.scelte[p.id]).map(p => ({ name: p.name, a: room.scelte[p.id] })); }
    if (spirito && ph === 'notte' && room.indizi) out.io.indizi = room.indizi;
    if (spirito) out.io.indizioDato = room.indizioDato;
    out.toccabili = bersagli(room, me).map(p => p.id);
  }
  if (room.mode === 'distanza' && !me.tv) {
    const c = canale(room, me); out.canale = c;
    out.chat = room.chat.filter(m => m.dove === 'piazza' || (m.dove === 'branco' && (branco || spirito || tutto)) || (m.dove === 'spiriti' && (spirito || tutto))).slice(-60);
  }
  if (tutto) out.fine = { chi: room.fine, vince: room.players.filter(p => p.vince).map(p => p.id), diario: room.diario, scommesse: room.players.filter(p => p.scommessa).map(p => ({ name: p.name, ok: p.scommessa === room.fine })), fiuto: (m => m && m.fiuto ? { name: m.name, n: m.fiuto } : null)([...room.players].filter(p => p.ruolo && p.ruolo !== 'lupo').sort((a, b) => b.fiuto - a.fiuto)[0]), amanti: room.players.filter(p => p.amore).map(p => p.name) };
  return out;
}
// Se non c'è niente di nuovo la risposta aspetta: così ogni fase arriva a tutti nello stesso momento.
function state(code, tok, v, ms = 20000, onAbort = () => {}) {
  const [room, me] = auth(code, tok);
  if (+v !== room.v) return Promise.resolve(view(room, me));
  me.open++;
  return new Promise(done => {
    let ended = false, t; const end = () => { if (ended) return; ended = true; clearTimeout(t); room.waiters.delete(end); me.open--; me.seen = Date.now(); done(); };
    t = setTimeout(end, ms); room.waiters.add(end); onAbort(end);
  }).then(() => {
    if (room.vai) return state(room.vai, tok, 0);
    if (rooms.get(room.code) !== room) err('La stanza è stata chiusa.');
    if (me.token !== tok || !(me.tv ? room.screens : room.players).includes(me)) err('Non fai più parte di questa stanza.');
    return +v === room.v ? { same: true } : view(room, me);
  });
}
function tick(now = Date.now()) {
  for (const room of rooms.values()) {
    if (now - room.touched > IDLE_MS) { rooms.delete(room.code); bump(room); continue; }
    for (const p of [...room.players, ...room.screens]) if (!p.via && p.on !== online(p, now)) { p.on = !p.on; bump(room); }
    room.screens = room.screens.filter(s => s.on || now - s.seen < 10 * 60e3);
    if (room.vai && now - room.touched > 5 * 60e3 || !room.players.length && !room.screens.length && !room.vai) { rooms.delete(room.code); bump(room); continue; }
    if (room.players.length && room.screens.some(s => s.on) && room.players.every(p => !p.on && now - p.seen > 15 * 60e3)) { svuota(room); continue; }
    partenza(room, now);
    const h = byId(room, room.hostId);
    if (h && !h.open && now - h.seen > HOST_MS) { const n = room.players.find(p => p.on && !p.via); if (n) { room.hostId = n.id; bump(room); } }
    if (!room.deadline) continue;
    if (room.phase === 'giorno' && !room.avviso30 && room.durata > 60000 && room.deadline - now < 30000) { room.avviso30 = true; room.voce = ['manca1']; bump(room); }
    if (now >= room.deadline || (now >= room.minAt && tuttiPronti(room))) scade(room);
  }
}
module.exports = { rooms, tv, create, join, screen, act, state, tick, view, vincitore };
