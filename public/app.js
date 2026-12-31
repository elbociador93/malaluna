(function(){
const $=i=>document.getElementById(i),app=$('app'),{disegna,ico,esc}=window.PAESE,R=window.RUOLI,A=window.SUONO;
const store={get(k){try{return localStorage.getItem('mal_'+k)}catch(e){return null}},set(k,v){try{v==null?localStorage.removeItem('mal_'+k):localStorage.setItem('mal_'+k,v)}catch(e){}}};
const TVURL=location.pathname==='/tv',KEY=TVURL?'tv':'sess';
let S=null,sess=null,tab='crea',codeKo=false,busy=false,until=0,lost=0,ask='',aperto=false,svelati=0,colpito=false;
try{sess=JSON.parse(store.get(KEY)||'null')}catch(e){}
const urlCode=(new URLSearchParams(location.search).get('s')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
if(urlCode){if(!TVURL)tab='entra';if(sess&&sess.code!==urlCode)sess=null}
A.acceso=store.get('mute')!=='1';
['pointerup','touchend','click','keydown'].forEach(e=>addEventListener(e,()=>{const era=A.pronto();if(!(S&&S.pausa))A.sblocca();if(!era&&sess)A.prepara(['sulupo','vento','campana','cuore','legno','sparo'])},true));
addEventListener('audio',()=>{if(S){diciAudio();if(A.pronto()&&S.narra&&!S.pausa)suona(true);render()}});
const vib=p=>{try{navigator.vibrate&&navigator.vibrate(p)}catch(e){}};

// ---- Collegamento
let tt;const toast=m=>{const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),3400)};
async function api(p,b,signal){let r,j;try{r=await fetch('/api/'+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b),signal})}catch(e){throw Error('Collegamento assente. Riprova.')}
  try{j=await r.json()}catch(e){throw Error('Il gioco non risponde. Riprova.')}if(!r.ok)throw Object.assign(Error(j.error||'Errore'),{game:r.status===400});return j}
const act=async(type,x)=>{if(!sess)return;try{await api('act',Object.assign({passo:S?S.passo:0},sess,x||{},{type}))}catch(e){toast(e.message)}};
let ctl=null,run=0;
async function listen(){const my=++run;if(ctl)ctl.abort();
  while(sess&&my===run){const c=ctl=new AbortController(),to=setTimeout(()=>c.abort(),28000);
    try{const j=await api('state',Object.assign({},sess,{v:S?S.v:0}),c.signal);if(my!==run)return;const was=lost;lost=0;if(!j.same)take(j);else if(was>=2)render()}
    catch(e){if(my!==run)return;if(e.game){quit();toast(e.message);return}if(++lost===2)render();await new Promise(r=>setTimeout(r,Math.min(3000,400*lost)))}
    finally{clearTimeout(to)}}}
// Aperta su /tv, la pagina crea la stanza da sola e mostra subito QR e codice.
let accende=false;
async function accendi(){if(accende||sess)return;accende=true;while(!sess){try{sess=urlCode&&!codeKo?await api('screen',{code:urlCode}):await api('tv',{});store.set(KEY,JSON.stringify(sess))}catch(e){if(e.game)codeKo=true;await new Promise(r=>setTimeout(r,2000))}}accende=false;wake();render();listen()}
let detto=null;const diciAudio=()=>{if(S&&S.tv&&!S.telefono&&detto!==S.code+A.pronto()){detto=S.code+A.pronto();act('audio',{v:A.pronto()})}};
const passato=()=>S.durata-(until-Date.now());
function take(j){const o=S;S=j;if(sess&&j.code!==sess.code){sess.code=j.code;store.set(KEY,JSON.stringify(sess))}until=j.left!=null?Date.now()+j.left:0;const nuova=!o||o.passo!==j.passo||o.phase!==j.phase;
  if(o&&o.pausa!==j.pausa)A.ferma(j.pausa);
  if(nuova){ask='';svelati=0;colpito=false;aperto=false;if(!j.tv&&o){scrollTo(0,0);if(j.mode==='insieme'&&!['spoglio'].includes(j.phase))vib(120)}suona(!!o||passato()<4000)}
  else if(o.narra&&!j.narra){A.zitto();A.ambiente('')}
  else if(j.narra&&(!o.narra||String(o.voce)!==String(j.voce))&&String(o.voce)!==String(j.voce))A.parla(j.voce);
  render();diciAudio()}
// Ogni fase ha il suo ambiente; la voce arriva dopo l'ululato o la campana.
function suona(voce){if(!S.narra||S.phase==='lobby'){A.zitto();A.ambiente('');return}const p=S.phase,presto=voce&&passato()<4000;
  A.ambiente(['notte','strega','ruoli'].includes(p)?'vento':['spoglio','cacciatore'].includes(p)?'cuore':'',p==='spoglio'||p==='cacciatore'?.8:.42);
  if(!presto){A.zitto();return}let w=0;
  if(p==='notte'){A.effetto('sulupo',.6);w=2400}if(p==='alba'){A.effetto('campana',.55);w=1600}if(p==='sparo'&&S.alba.usciti.length){A.effetto('sparo',1);w=1300}if(p==='fine'&&S.fine.chi==='lupi')A.effetto('sulupo',.35);
  A.parla(S.voce,w)}
function closeAll(){[$('rules'),$('inv'),$('dtv'),$('dregia')].forEach(d=>{if(d.open)d.close()})}
function quit(){sess=null;S=null;run++;if(ctl)ctl.abort();store.set(KEY,null);closeAll();A.zitto();A.ambiente('');detto=null;render();if(TVURL)accendi()}
const wake=async()=>{try{if(sess&&!document.hidden&&navigator.wakeLock)await navigator.wakeLock.request('screen')}catch(e){}};
document.addEventListener('visibilitychange',()=>{chiudi();if(!document.hidden&&sess){listen();wake()}});
addEventListener('online',()=>{if(sess)listen()});
const mmss=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return s>=60?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):String(s)};
const resta=()=>S.pausa?S.left:until-Date.now();
setInterval(()=>{if(!S||S.left==null)return;const n=$('n');if(n&&!S.pausa){n.textContent=mmss(resta());n.classList.toggle('low',resta()<=10000)}
  if(S.phase==='spoglio'&&!S.pausa){const k=Math.max(0,Math.min(S.voti.length,Math.floor((passato()-S.primoVoto)/S.passoVoto)+1));if(k!==svelati){svelati=k;if(S.narra)A.effetto('legno',.9);render()}}},120);

// ---- Pezzi comuni
const P=id=>S.players.find(p=>p.id===id),nome=id=>{const p=P(id);return p?esc(p.name):''};
const elenco=ids=>{const n=ids.map(nome);return n.length<2?n.join(''):n.slice(0,-1).join(', ')+' e '+n[n.length-1]};
const inGioco=()=>S.phase==='lobby'?S.players.filter(p=>!p.regista):S.players.filter(p=>!p.attesa);
const eHost=()=>S.host===S.me,ora=()=>S.left!=null?`<span class="ora" id="n">${mmss(resta())}</span>`:'';
const link=()=>location.origin+'/?s='+S.code;
const qr=t=>{try{const q=qrcode(0,'M');q.addData(t);q.make();return `<div class="qr" role="img" aria-label="Codice QR per entrare">${q.createSvgTag({cellSize:4,margin:0,scalable:true})}</div>`}catch(e){return ''}};
const LUPI=n=>n===1?'1 lupo':n+' lupi';
const TITOLO={ruoli:'Chi siete?',strega:'Ancora notte',giorno:'In piazza',voto:'Si vota',spoglio:'I voti',cacciatore:'Il cacciatore',sparo:'Il cacciatore'};
const VINCE={villaggio:'Vince il villaggio',get lupi(){return S&&S.comp&&S.comp.lupo===1?'Vince il lupo':'Vincono i lupi'},matto:'Vince il matto',amore:'Vincono gli innamorati',vuoto:'Non vince nessuno'};
const scena=()=>!S?'notte':S.phase==='fine'?({lupi:'rossa',vuoto:'notte'}[S.fine.chi]||'alba'):({lobby:'sera',ruoli:'notte',notte:'notte',strega:'notte',alba:'alba',sparo:'sera',giorno:'giorno',voto:'sera',spoglio:'sera',verdetto:'sera',cacciatore:'sera'})[S.phase];
const conta=()=>{const c={};(S.voti||[]).slice(0,svelati).forEach(v=>c[v.a]=(c[v.a]||0)+1);return c};
// Che cosa è successo: stesso testo su TV e telefoni
function fatto(){const p=S.phase,a=S.alba;
  if(p==='alba'){if(S.rapida)return a.ferito?`${nome(a.ferito)} è ferito e non vota`:'Nessun ferito';return a.usciti.length?`${elenco(a.usciti)} non ${a.usciti.length>1?'ci sono':'c\'è'} più`:'Ci siete tutti'}
  if(p==='sparo')return a.usciti.length?`${elenco(a.usciti)} non ${a.usciti.length>1?'ci sono':'c\'è'} più`:'Nessuno sparo';
  if(p==='verdetto'){const e=S.esito;return e.id?`${elenco([e.id,...e.amore])} ${e.amore.length?'lasciano':'lascia'} il paese`:'Nessuno lascia il paese'}
  return ''}
const uscitiOra=()=>S.phase==='verdetto'?(S.esito.id?[S.esito.id,...S.esito.amore]:[]):S.alba?S.alba.usciti:[];
const ruoliUsciti=()=>uscitiOra().map(P).filter(p=>p&&p.svelato&&p.ruolo).map(p=>`${esc(p.name)} era: <b>${R[p.ruolo].n}</b>`).join('. ');

// ---- Imposte: il segreto si vede solo finché si tiene premuto
function imposte(pic){const io=S.io,r=R[io.ruolo],n=[];
  if(S.rapida){if(io.ruolo==='lupo')n.push('Partita rapida: ferisci una persona e fatti credere innocente. C\'è un solo voto.');if(io.ruolo==='guardia')n.push('Proteggi una persona dal graffio del lupo.');if(io.ruolo==='veggente')n.push('Scegli bene: hai una sola visione.')}
  if(S.phase==='notte'&&!S.rapida&&io.vivo)n.push({lupo:'Stanotte: tocca chi vuoi colpire.',guardia:'Stanotte: tocca chi vuoi proteggere.',veggente:'Stanotte: tocca chi vuoi scoprire.'}[io.ruolo]||'Stanotte: tocca chi ti sembra strano. Serve al paese per avere un sospetto.');
  if(io.branco&&io.branco.length)n.push('Con te: '+io.branco.map(esc).join(', '));if(io.branco&&!io.branco.length&&!S.rapida)n.push('Sei l\'unico lupo.');
  if(io.saputo&&io.saputo.length)n.push(io.saputo.slice(-4).map(s=>`${esc(s.name)}: ${s.lupo?'è un lupo':'non è un lupo'}`).join('<br>'));
  if(io.cura!==undefined)n.push(`Pozione che salva: ${io.cura?'c\'è':'usata'}<br>Veleno: ${io.veleno?'c\'è':'usato'}`);
  if(io.amore)n.push(`${ico('amore')} Ami ${esc(io.amore)}: se esce, esci anche tu.`);
  return `<button class="imposte ${pic?'pic':''} ${aperto?'ap':''}" id="imposte" aria-label="Tieni premuto per vedere il tuo ruolo segreto"><span class="den" style="font-size:${n.join('').length>120?15:16.5}px">${aperto?`<span style="color:${io.ruolo==='lupo'?'#b32614':'#5b2d12'}">${ico(io.ruolo)}</span><b class="t">${r.n}</b>${pic||S.rapida&&['lupo','veggente','guardia'].includes(io.ruolo)?'':`<span>${r.d}</span>`}${n.map(x=>`<span class="n">${x}</span>`).join('')}`:''}</span><span class="anta s"></span><span class="anta d"></span><span class="hint">Tieni premuto</span></button>`}
const chiudi=()=>{if(aperto){aperto=false;render()}};
app.addEventListener('pointerdown',e=>{if(e.target.closest('#imposte')){aperto=true;render()}});
['pointerup','pointercancel','blur'].forEach(n=>addEventListener(n,chiudi));
app.addEventListener('contextmenu',e=>{if(e.target.closest('#imposte'))e.preventDefault()});
app.addEventListener('keydown',e=>{if(e.target.id==='imposte'&&(e.key===' '||e.key==='Enter')){e.preventDefault();if(!e.repeat){aperto=true;render()}}});
addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter')chiudi()});

// ---- Griglia delle finestre, uguale per tutti: da lontano non si capisce chi ha un potere
function griglia(ids,note={}){return `<div class="griglia">${inGioco().filter(p=>p.vivo).map(p=>`<button class="fin ${S.io.scelta===p.id?'on':''}" data-a="scegli" data-v="${p.id}" ${ids.includes(p.id)?'':'disabled'} aria-pressed="${S.io.scelta===p.id}">${esc(p.name)}${note[p.id]?`<small>${note[p.id]}</small>`:''}</button>`).join('')}</div>`}
// Una sola riga che dice a che punto sei e chi si aspetta
const stato=vuoto=>{const io=S.io,m=S.fatti[1]-S.fatti[0];return io.scelta?`<p class="fatto">Fatto${P(io.scelta)?': '+nome(io.scelta):''}. ${m>0?`Aspettiamo ${m===1?'una persona':m+' persone'}.`:'Ci siete tutti.'}</p><p class="sub">Puoi ancora cambiare idea.</p>`:`<p class="sub">${vuoto} ${S.fatti[0]} su ${S.fatti[1]} hanno già scelto.</p>`};
const attesa=()=>S.fatti?`<p class="sub">${S.fatti[0]} su ${S.fatti[1]} ${S.phase==='ruoli'?'hanno guardato':'hanno scelto'}</p>`:'';

// ---- Ingresso
function home(){if(TVURL)return '<section class="tvt"><h1>Malaluna</h1><p>Accendo le luci del paese...</p></section>';
  const old=$('name'),oc=$('code'),n=esc(old?old.value:store.get('name')||''),c=esc(oc?oc.value:urlCode),qrOk=tab==='entra'&&urlCode&&!codeKo,b=(v,t)=>`<button type="button" data-a="tab" data-v="${v}" class="${tab===v?'on':''}" aria-pressed="${tab===v}">${t}</button>`;
  return `<section class="col home"><div><h1>Chi è il lupo?</h1><p>Ogni notte una finestra si spegne. Scoprite chi mente, prima che restino solo i lupi.</p></div>
  <form class="pan" id="f"><div class="seg" ${qrOk?'hidden':''}>${b('crea','Crea')}${b('entra','Entra')}</div>
  <label>Il tuo nome<input id="name" maxlength="14" autocomplete="given-name" value="${n}" required></label>
  ${tab==='crea'?'':`<label ${qrOk?'hidden':''}>Codice della stanza<input id="code" maxlength="6" autocomplete="off" autocapitalize="characters" value="${c}" required></label>`}
  <button class="go" ${busy?'disabled':''}>${busy?'Un momento...':tab==='crea'?'Crea la partita':'Entra in paese'}</button></form>${qrOk?'':`<p class="sub">Avete una TV con internet? Aprite <b>${esc(location.host)}/tv</b> sulla TV e inquadrate il QR.</p>`}</section>`}
const audio=()=>S.narra&&A.acceso&&!A.pronto()?`<button class="avv" id="accendi" data-a="nulla">${S.tv&&!S.telefono?'Premi OK sul telecomando per sentire la voce dalla TV':'Tocca qui per accendere la voce'}</button>`:'';

const opz=(a,v,on,t,d)=>`<button class="opz ${on?'on':''}" data-a="${a}" data-v="${v}" role="switch" aria-checked="${on}"><span><b>${t}</b><small>${d}</small></span><i></i></button>`;
const seg=(a,l,cur)=>`<div class="seg">${l.map(([v,t])=>`<button data-a="${a}" data-v="${v}" class="${String(cur)===String(v)?'on':''}" aria-pressed="${String(cur)===String(v)}">${t}</button>`).join('')}</div>`;
const PLUR={lupo:'lupi',guardia:'guardie',veggente:'veggenti',contadino:'contadini',strega:'streghe',cacciatore:'cacciatori',matto:'matti',sindaco:'sindaci'};
const composto=c=>{const l=Object.entries(c).filter(([,q])=>q>0).map(([r,q])=>`${q} ${q>1?PLUR[r]:r}`);return l.slice(0,-1).join(', ')+' e '+l[l.length-1]};
const chiGioca=()=>{const pv=S.previsti;return pv.n<pv.min?`Siete in ${pv.n}: servono almeno ${pv.min} giocatori.`:`Siete in ${pv.n}: ${composto(pv.comp)}.${pv.rapida?' Partita rapida: una notte e un voto.':''}`};
const conSchermo=()=>S.sullaTv||S.screens;
function regole(){return `<h3>Tempo per discutere</h3>${seg('minuti',S.tempi.map(t=>[t,t?t+' min':'Auto']),S.minuti)}
  ${opz('svela','',S.svela,'Svela il ruolo di chi esce','Spento è più difficile')}${opz('quieta','',S.quieta,'Prima notte tranquilla','Nessuno esce la prima notte')}
  ${S.previsti.grande?`<h3>Ruoli in più</h3>${[['strega','Strega','Una pozione che salva, una che elimina'],['cacciatore','Cacciatore','Quando esce, porta via qualcuno'],['innamorati','Innamorati','Due persone a caso: se esce una, esce l\'altra'],['matto','Matto','Vince se lo votate']].map(([v,t,d])=>opz('extra',v,S.extra.includes(v),t,d)).join('')}`:'<p class="sub">Da 10 giocatori entra il veggente e si possono aggiungere altri ruoli.</p>'}`}
function televisione(){if(S.mode!=='insieme')return '';const da=eHost()?'questo telefono':'il telefono di '+nome(S.host);
  return `<div class="pan"><h3>La TV</h3>${S.sullaTv?`<p class="fatto">Sulla TV c'è il telefono di ${esc(S.sullaTv)}. La voce esce da lì.</p>`:S.screens?S.voceTv?'<p class="fatto">TV collegata. La voce esce da lì.</p>':`<p class="fatto">TV collegata.</p><p>Per sentire la voce dalla TV, premete OK sul telecomando. Intanto parla ${da}.</p>`:`<p>Potete giocare anche senza: parla ${da}.</p>
  ${eHost()?`<p><b>TV con internet:</b> aprite <b>${esc(location.host)}/tv</b> e scrivete qui il codice che appare.</p><form id="ftv" class="riga"><input id="codtv" maxlength="6" autocomplete="off" autocapitalize="characters" aria-label="Codice sulla TV" placeholder="Codice"><button>Collega</button></form>`:''}<p><b>TV senza internet:</b> uno di voi duplica il suo telefono.</p><button class="alt" data-a="apritv">Duplico io il mio telefono sulla TV</button>`}</div>`}
function prontezza(){const v=S.previsti,io=P(S.me),conta=`Pronti ${v.pronti} su ${v.n}.`,chi=v.mancano.length&&v.mancano.length<6?` Mancano: ${v.mancano.map(esc).join(', ')}.`:'';
  return `<div class="pan"><p>${chiGioca()}</p>${io.regista?'':`<button class="${io.votato?'alt':'go'}" data-a="pronti" data-v="${io.votato?0:1}">${io.votato?'Aspettate, non sono pronto':'Sono pronto'}</button>`}
  ${S.left!=null?`<p class="fatto">Tutti pronti. Si comincia tra <span id="n">${mmss(resta())}</span></p>`:`<p class="sub">${conta}${chi}</p>`}
  ${eHost()&&!v.no&&S.left==null&&(io.votato||io.regista)?`<button class="txt" data-a="forza">${ask==='forza'?'Tocca ancora per partire':'Parti senza aspettare'}</button>`:''}<button class="txt" data-a="rules">Prima volta? Leggi come si gioca</button></div>`}
function lobby(){const h=eHost(),ins=S.mode==='insieme',inv=`<div class="pan">${qr(link())}<p class="cod">${S.code}</p><button class="go" data-a="share">Invita gli amici</button></div>`;
  return `<section class="col">${audio()}${S.screens?'':inv}${prontezza()}
  <div class="pan"><h2>In paese: ${S.players.length}</h2>${gente()}</div>
  ${h?`<div class="pan"><h3>Come giocate?</h3>${seg('mode',[['insieme','Tutti insieme'],['distanza','A distanza']],S.mode)}${ins?'':'<p>Si discute in chat. Di notte i lupi hanno la loro chat segreta.</p>'}</div>`:''}
  ${televisione()}${h?`<div class="pan">${regole()}</div>`:''}${S.screens?'<button class="alt" data-a="invite">Mostra il codice</button>':''}
  <button class="txt" data-a="leave">${ask==='leave'?'Tocca ancora per uscire':'Esci dalla stanza'}</button></section>`}
function gente(){const h=eHost(),f=S.phase!=='lobby';return `<ul class="gente">${S.players.filter(p=>!p.via||f).map(p=>{const n=[];if(p.id===S.host)n.push('Guida la partita');if(p.schermo)n.push(p.regista?'Telefono sulla TV, non gioca':f?'Telefono sulla TV':'Telefono sulla TV, fa il sindaco');if(p.attesa&&!p.regista)n.push('Gioca dalla prossima');if(!p.on&&!p.via)n.push('Non collegato');else if(!f&&p.votato)n.push('Pronto');if(p.ruolo&&f&&p.id!==S.me)n.push(R[p.ruolo].n);if(p.via)n.push('Ha lasciato la partita');else if(f&&!p.vivo&&!p.attesa)n.push('Fuori');if(p.ferito)n.push('Ferito: oggi non vota');if(p.wins)n.push(p.wins===1?'1 vittoria':p.wins+' vittorie');
  return `<li class="${p.on&&(p.vivo||!f)?'':'off'}"><span class="lume"></span><span class="nm">${esc(p.name)}${p.id===S.me?' (tu)':''}${n.length?`<small>${n.join(' · ')}</small>`:''}</span>${h&&p.id!==S.me&&!p.via?`<button class="rm" data-a="kick" data-v="${p.id}" aria-label="Togli ${esc(p.name)}">${ask==='kick'+p.id?'Togli?':'×'}</button>`:''}</li>`}).join('')}</ul>`}

// ---- Partita sul telefono
const DOMANDA={lupo:'Chi vuoi colpire?',veggente:'Chi vuoi scoprire?',guardia:'Chi vuoi proteggere?'};
// Dove siamo nel giro: notte, alba, piazza, voto
const PASSI=[['Notte',['notte','strega']],['Alba',['alba']],['Piazza',['giorno']],['Voto',['voto','spoglio','verdetto']]];
const passi=()=>{const k=PASSI.findIndex(([,f])=>f.includes(S.phase));return k<0?'':`<ol class="passi" aria-label="Momento della partita">${PASSI.map(([n],i)=>`<li class="${i===k?'ora-qui':''}" ${i===k?'aria-current="step"':''}>${n}</li>`).join('')}</ol>`};
function gioco(){const io=S.io,p=S.phase,h=eHost(),b=[];let t=TITOLO[p]||'',top='';
  if(p==='notte')t=S.rapida?'L\'unica notte':'Notte '+S.giro;if(p==='alba')t='L\'alba';if(p==='verdetto')t='Il verdetto';if(p==='voto'&&S.ballottaggio)t='Ballottaggio';
  top=`<div class="barra"><h2>${t}</h2>${ora()}</div>${passi()}`;
  if(lost>=2)b.push('<p class="avv">Collegamento perso. Sto riprovando...</p>');b.push(audio());if(S.pausa)b.push('<p class="avv">Partita in pausa.</p>');
  if(!io)b.push(`<div class="pan"><h3>La partita è già iniziata</h3><p>Entri in paese dalla prossima.</p>${S.mode==="insieme"&&!conSchermo()?`<button class="alt" data-a="apritv">Intanto, metti il mio telefono sulla TV</button>`:""}</div>`);
  else if(p==='ruoli')b.push(`<p>In gioco: ${composto(S.comp)}.</p>`,imposte(),'<p>Tieni premuto per vedere chi sei. Non farlo vedere a nessuno.</p>',io.pronto?'<p class="fatto">Fatto. Aspettiamo gli altri.</p>':'<button class="go" data-a="pronto">Ho visto chi sono</button>',attesa());
  else if(p==='notte'||p==='strega'){
    if(!io.vivo)b.push(fantasma());
    else{const st=p==='strega',s=io.ruolo==='strega',note={};(io.intese||[]).forEach(x=>note[x.a]=(note[x.a]?note[x.a]+', ':'')+esc(x.name));
      let q=st?s?io.preda?`Stanotte tocca a ${nome(io.preda)}. Chi vuoi eliminare, o salvare?`:'Stanotte nessuna vittima. Vuoi eliminare qualcuno?':'Di chi ti fidi di più?':DOMANDA[io.ruolo]||'Chi ti sembra strano?';
      if(S.rapida&&io.ruolo==='lupo')q='Chi vuoi ferire?';
      b.push(`<p class="domanda">${q}</p>`,griglia(st&&s&&!io.veleno?[]:S.toccabili,note));
      if(st)b.push(`<div class="lista">${s&&io.cura&&io.preda?`<button class="alt ${io.scelta==='cura'?'on':''}" data-a="scegli" data-v="cura">Salva ${nome(io.preda)}</button>`:''}<button class="alt ${io.scelta==='niente'?'on':''}" data-a="scegli" data-v="niente">${s?'Non faccio niente':'Di nessuno'}</button></div>`);
      b.push(stato('Tocca un nome.'))}}
  else if(p==='alba'||p==='verdetto'||p==='sparo'){const r=ruoliUsciti();
    b.push(`<h1 class="titolone">${fatto()}</h1>`,r?`<p>${r}.</p>`:'',`<p class="sub">${esc(S.testo.join(' '))}</p>`);
    if(S.indizio&&p==='alba')b.push(`<p class="avv">${ico('spirito')} ${esc(S.indizio)}</p>`);if(p==='alba'&&S.sospetto)b.push(`<p>Stanotte il paese ha sospettato soprattutto di <b>${nome(S.sospetto)}</b>.</p>`);
    if(uscitiOra().includes(S.me))b.push('<p><b>Sei fuori: ora sei un fantasma.</b> Vedi tutto, ma non dire niente a chi è ancora in gioco.</p>');
    if(h)b.push('<button class="alt" data-a="salta">Avanti</button>')}
  else if(p==='giorno'){const pr=io.vivo&&S.pronti,m=S.fatti[1]-S.fatti[0];if(S.stanotte&&S.stanotte.length)b.push(`<p>Stanotte non ${S.stanotte.length>1?'ci sono':'c\'è'} più <b>${elenco(S.stanotte)}</b>.</p>`);if(S.indizio)b.push(`<p class="avv">${ico('spirito')} ${esc(S.indizio)}</p>`);
    if(io.vivo)b.push(`<p>${S.mode==='insieme'?'Parlatene ad alta voce':'Scrivetevi qui sotto'}: chi è il lupo?</p><button class="${pr?'alt':'go'}" data-a="pronti" data-v="${pr?0:1}">${pr?'Aspettate, voglio parlare ancora':'Sono pronto a votare'}</button>`);
    b.push(`<p class="${pr?'fatto':'sub'}">Pronti ${S.fatti[0]} su ${S.fatti[1]}. ${m>0?'Quando lo siete tutti, si vota.':'Si vota.'}</p>`);if(h)b.push(`<button class="txt" data-a="votasubito">${ask==='votasubito'?'Tocca ancora per votare':'Votiamo subito'}</button>`)}
  else if(p==='voto'){if(!io.vivo)b.push('<p>Il paese sta votando.</p>');else if(io.ferito)b.push('<p>Sei ferito: oggi non voti.</p>');else b.push(`<p>Chi deve lasciare il paese?${S.ballottaggio?' Si sceglie solo tra i più votati.':''}</p>`,griglia(S.toccabili),stato('Tocca un nome.'));if(!io.vivo||io.ferito)b.push(attesa())}
  else if(p==='spoglio'){const c=conta();b.push(`<div class="pan">${S.voti.length?'':'<p>Nessuno ha votato.</p>'}<ul class="gente">${Object.keys(c).sort((a,x)=>c[x]-c[a]).map(id=>`<li><span class="nm">${nome(id)}<small>${S.voti.slice(0,svelati).filter(v=>v.a===id).map(v=>nome(v.da)).join(', ')}</small></span><span class="ora">${c[id]}</span></li>`).join('')||'<li>Si aprono i voti...</li>'}</ul></div>`)}
  else if(p==='cacciatore')b.push(S.cacciatore===S.me?`<p>Hai un ultimo colpo. Chi porti con te?</p>${griglia(S.toccabili)}`:`<p>${nome(S.cacciatore)} era il cacciatore e sta prendendo la mira.</p>`);
  if(io&&!io.vivo&&!['notte','strega'].includes(p))b.push(fantasma(true));
  if(io&&io.vivo&&p!=='ruoli')b.push(imposte(true));
  if(!['notte','strega','voto','ruoli'].includes(p)&&!(p==='giorno'&&S.mode==='distanza'&&!h))b.push(`<div class="pan"><div class="barra"><h3>In paese: ${inGioco().filter(x=>x.vivo).length}</h3><button class="txt" data-a="invite">${S.code}</button></div>${gente()}</div>`);
  b.push(`<div>${h?`<button class="txt" data-a="reset">${ask==='reset'?'Tocca ancora: la partita finisce':'Ferma e torna all\'inizio'}</button>`:''}<button class="txt" data-a="leave">${ask==='leave'?'Tocca ancora per uscire':'Esci dalla stanza'}</button></div>`);
  return `<section class="col entra" id="s${S.passo}">${top}${b.join('')}</section>`}
function fantasma(breve){const io=S.io;let x=`<h3>${ico('spirito')} Sei un fantasma</h3>`;
  if(!S.rapida)x+=io.scommessa?`<p>Hai scommesso: ${VINCE[io.scommessa].toLowerCase()}.</p>`:`<p>Chi vincerà? Si scommette una volta sola.</p><div class="seg"><button data-a="scommetti" data-v="villaggio">Il villaggio</button><button data-a="scommetti" data-v="lupi">${S.comp.lupo===1?'Il lupo':'I lupi'}</button></div>`;
  if(io.indizi)x+=`<p>Scegliete l'indizio per i vivi. È uno solo in tutta la partita: vince il più votato.</p><div class="lista">${io.indizi.map(i=>`<button class="alt ${io.scelta===i.id?'on':''}" data-a="scegli" data-v="${i.id}">${esc(i.testo)}</button>`).join('')}<button class="alt ${io.scelta==='aspetta'?'on':''}" data-a="scegli" data-v="aspetta">Teniamolo per dopo</button></div>`;
  else if(!breve)x+=`<p class="sub">${io.indizioDato?'L\'indizio è già stato mandato.':'Il paese dorme.'}</p>`;
  if(!breve)x+=`<ul class="gente">${inGioco().filter(p=>p.vivo).map(p=>`<li><span class="lume"></span><span class="nm">${esc(p.name)}</span><span>${p.ruolo?R[p.ruolo].n:''}</span></li>`).join('')}</ul>`;
  return `<div class="pan">${x}</div>`}
function racconto(){const f=S.fine,l=f.diario.map(d=>{const s=[];if(d.quieta)s.push('Prima notte tranquilla.');else if(d.preda)s.push(`${S.rapida?'Il lupo ferisce':S.comp.lupo===1?'Il lupo sceglie':'I lupi scelgono'} ${esc(d.preda)}.`);if(d.guardia)s.push(`La guardia protegge ${esc(d.guardia)}.`);if(d.veggente)s.push(`Il veggente guarda ${esc(d.veggente)}: ${d.visto?'è un lupo':'non è un lupo'}.`);if(d.cura)s.push(`La strega salva ${esc(d.cura)}.`);if(d.veleno)s.push(`La strega avvelena ${esc(d.veleno)}.`);if(d.usciti)s.push(d.usciti.length?`All'alba ${d.usciti.length>1?'mancano':'manca'} ${d.usciti.map(esc).join(', ')}.`:S.rapida?'':'All\'alba ci sono tutti.');if(d.indizio)s.push(`Gli spiriti dicono: "${esc(d.indizio)}"`);if(d.voto!==undefined)s.push(d.voto?`Il paese vota contro ${esc(d.voto)}.`:'Il voto non decide niente.');if(d.sparo)s.push(`Il cacciatore porta con sé ${esc(d.sparo)}.`);return `<li>${s.filter(Boolean).join(' ')}</li>`});return `<ol class="racconto">${l.join('')}</ol>`}
const premi=()=>{const f=S.fine,o=[];if(f.fiuto)o.push(`Miglior fiuto: <b>${esc(f.fiuto.name)}</b>.`);const ok=f.scommesse.filter(s=>s.ok).map(s=>esc(s.name));if(ok.length)o.push(`Fantasmi che ci hanno visto giusto: <b>${ok.join(', ')}</b>.`);if(f.amanti.length)o.push(`Gli innamorati erano <b>${f.amanti.map(esc).join(' e ')}</b>.`);return o.join(' ')};
function fine(){const v=S.fine.vince.includes(S.me);return `<section class="col">${audio()}<div><h1 class="titolone">${VINCE[S.fine.chi]}</h1><p>${S.io?v?'Hai vinto.':'Hai perso.':''} ${premi()}</p></div>
  ${eHost()?'<button class="go" data-a="reset1">Un\'altra partita</button>':`<p class="sub">${nome(S.host)} può far partire un'altra partita.</p>`}
  <div class="pan"><h3>Chi erano</h3><ul class="gente">${inGioco().map(p=>`<li class="${p.vivo?'':'off'}"><span class="lume"></span><span class="nm">${esc(p.name)}<small>${p.wins?(p.wins===1?'1 vittoria':p.wins+' vittorie'):''}</small></span><span style="color:${R[p.ruolo].c};font-weight:700">${ico(p.ruolo)} ${R[p.ruolo].n}</span></li>`).join('')}</ul></div>
  <div class="pan"><h3>Che cosa è successo davvero</h3>${racconto()}</div><button class="txt" data-a="leave">${ask==='leave'?'Tocca ancora per uscire':'Esci dalla stanza'}</button></section>`}

// ---- TV
function tv(){const p=S.phase,sind=S.telefono&&S.io&&S.io.vivo,capo=S.players.find(x=>x.ruolo==='sindaco'),sub=s=>`<p>${s}</p>`,voce=()=>sub(esc(S.testo.join(' ')));let m='';
  if(p==='lobby'){const v=S.previsti;m=`<div class="tvl ${v.n>7?'':'gr'}">${qr(link())}<div>${S.left!=null?`<h2>Tutti pronti</h2><p>Si comincia tra</p><p class="cod" id="n">${mmss(resta())}</p>`:`<h2>Inquadra ed entra in paese</h2><p>oppure ${esc(location.host)}, codice</p><p class="cod">${S.code}</p><p>${v.n<v.min?(v.n?`Siete in ${v.n}. `:'')+`Servono almeno ${v.min} giocatori.`:`Pronti ${v.pronti} su ${v.n}`}</p>`}</div></div>`}
  else if(p==='ruoli')m=`<h1>Benvenuti a Malaluna</h1>${sub(`${capo?`${esc(capo.name)} è il sindaco: sta con il villaggio. `:''}Guardate il telefono di nascosto: ${S.fatti[0]} su ${S.fatti[1]}`)}${sub('In gioco: '+composto(S.comp))}`;
  else if(p==='notte')m=`<h1>${S.rapida?'L\'unica notte':'Notte '+S.giro}</h1>${sub(`Occhi sul telefono, in silenzio. Hanno scelto ${S.fatti[0]} su ${S.fatti[1]}`)}`;
  else if(p==='strega')m=`<h1>Ancora notte</h1>${sub(`Scegliete di nuovo. Fatto: ${S.fatti[0]} su ${S.fatti[1]}`)}`;
  else if(p==='giorno')m=`<h1>Chi sta mentendo?</h1>${S.indizio?`<p class="ind">Gli spiriti: ${esc(S.indizio)}</p>`:''}${sub(`${S.stanotte&&S.stanotte.length?`Stanotte non ${S.stanotte.length>1?'ci sono':'c\'è'} più ${elenco(S.stanotte)}. `:''}Pronti a votare: ${S.fatti[0]} su ${S.fatti[1]}`)}`;
  else if(p==='voto')m=`<h1>${S.ballottaggio?'Ballottaggio':'Si vota'}</h1>${S.ballottaggio?sub('Solo tra '+elenco(S.ballottaggio)):sub(`${sind&&!S.io.ferito&&!S.io.scelta?'Sindaco, tocca una casa per votare. ':''}Hanno votato ${S.fatti[0]} su ${S.fatti[1]}`)}`;
  else if(p==='spoglio'){const v=S.voti[svelati-1];m=v?`<h1>${nome(v.da)} vota ${nome(v.a)}</h1>`:`<h1>${S.voti.length?'I voti sono chiusi':'Nessuno ha votato'}</h1>`}
  else if(p==='cacciatore')m=`<h1>${nome(S.cacciatore)} prende la mira</h1>${sub('Era il cacciatore. Ha un ultimo colpo.')}`;
  else if(p==='fine')m=`<h1>${VINCE[S.fine.chi]}</h1>${sub(premi()||'Sul telefono trovate tutto quello che è successo.')}`;
  else{const r=ruoliUsciti();m=`<h1>${fatto()}</h1>${S.indizio&&p==='alba'?`<p class="ind">Gli spiriti: ${esc(S.indizio)}</p>`:r?sub(r+'.'):voce()}${p==='alba'&&S.sospetto?sub(`Il paese sospetta soprattutto di ${nome(S.sospetto)}.`):''}`}
  if(S.pausa)m='<h1>Pausa</h1>';if(lost>=2)m='<h1>Collegamento perso</h1><p>Sto riprovando...</p>';
  const t=['notte','strega','giorno','voto','cacciatore'].includes(p);
  return `<section>${audio()||passi()}${S.telefono?'<p class="gira">Gira il telefono in orizzontale</p>':''}<div class="tvt ${p==='lobby'?'inv':''}" aria-live="polite">${m}</div>${t?`<div class="tvora" id="n">${mmss(resta())}</div>`:''}</section>`}

// ---- Disegno a schermo: si toccano solo i pezzi cambiati, così un tocco non va mai perso
function morph(a,b){const x=[...a.childNodes],y=[...b.childNodes];for(let i=0;i<Math.max(x.length,y.length);i++){const o=x[i],n=y[i];if(!n){o.remove();continue}if(!o){a.appendChild(n);continue}
  if(o.nodeType!==n.nodeType||o.nodeName!==n.nodeName||o.id!==n.id){a.replaceChild(n,o);continue}
  if(o.nodeType===3){if(o.data!==n.data)o.data=n.data;continue}if(o.nodeType!==1||o.isEqualNode(n))continue;
  for(const t of [...o.attributes])if(!n.hasAttribute(t.name))o.removeAttribute(t.name);for(const t of n.attributes)if(o.getAttribute(t.name)!==t.value)o.setAttribute(t.name,t.value);if(o.nodeName!=='INPUT')morph(o,n)}}
let sc='';
function render(){const isTv=!!(S&&S.tv)||TVURL&&!S;document.body.className='s-'+scena()+(S&&S.tv||TVURL&&!S?' tv':'')+(S&&S.phase==='lobby'?' lob':'');
  const d=document.createElement('main');d.innerHTML=S?S.tv?tv():S.phase==='lobby'?lobby():S.phase==='fine'?fine():gioco():sess?'<section class="col home"><p>Rientro in paese...</p></section>':home();morph(app,d);
  // il paese si vede in grande sulla TV e nella pagina d'ingresso
  let k='';if(S&&S.tv){const segni={};uscitiOra().forEach(i=>segni[i]='colpita');if(S.phase==='spoglio'){const v=S.voti[svelati-1];if(v)segni[v.a]='scelta colpita'}k=disegna(inGioco(),{tocca:S.toccabili,scelta:S.io&&S.phase==='voto'?S.io.scelta:null,voti:S.phase==='spoglio'?conta():null,segni})}
  else if(!S&&!sess)k=disegna([{name:' ',look:1,vivo:true},{name:' ',look:3,vivo:false},{name:' ',look:2,vivo:true}],{zitto:true}).replace('xMidYMax slice','xMidYMax slice');
  if(k!==sc){sc=k;const t=document.createElement('div');t.innerHTML=k;morph($('scena'),t)}
  const z=$('pausa'),hp=S&&eHost()&&!['lobby','fine'].includes(S.phase);z.hidden=!hp;if(hp){z.setAttribute('aria-label',S.pausa?'Riprendi':'Metti in pausa');z.innerHTML=S.pausa?'<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>':'<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>'}
  const av=$('avanti'),hs=S&&S.telefono&&eHost()&&!S.pausa;let c=hs?{lobby:P(S.me).regista?['forza',ask==='forza'?'Tocca ancora':'Parti']:null,giorno:['voto','Passate al voto'],alba:['salta','Avanti'],verdetto:['salta','Avanti'],sparo:['salta','Avanti'],fine:['reset1','Un\'altra partita']}[S.phase]:null;
  if(S&&S.telefono&&S.phase==='lobby'&&!P(S.me).regista)c=P(S.me).votato?['pronti','Non sono pronto',0]:['pronti','Sono pronto',1];
  av.hidden=!c;if(c){av.dataset.a=c[0];av.dataset.v=c[2];av.textContent=c[1];av.disabled=c[0]==='forza'&&!!S.previsti.no}
  const ok=$('accendi');if(ok&&S.tv&&document.activeElement===document.body)ok.focus();
 $('regia').hidden=!(S&&S.telefono);
  chat();if($('inv').open)invite();if($('dregia').open)regia()}
function regia(){if(!S||!S.telefono){$('dregia').close();return}const h=eHost(),l=S.phase==='lobby',d=document.createElement('div');
  d.innerHTML=`<p>Tutto quello che apri qui si vede sulla TV.</p>${l?`<p>${chiGioca()} ${S.giocaSchermo?'Giochi come sindaco.':'Fai solo da schermo.'}</p>${h?regole():''}<button class="alt" data-a="toglitv">Togli il mio telefono dalla TV</button>`:h?`<button class="alt" data-a="reset">${ask==='reset'?'Tocca ancora: la partita finisce':'Ferma e torna all\'inizio'}</button>`:''}<button class="txt" data-a="leave">${ask==='leave'?'Tocca ancora per uscire':'Esci dalla stanza'}</button>`;morph($('regiab'),d)}
// A tutto schermo e in orizzontale, dove il telefono lo permette
async function pieno(){try{const e=document.documentElement;await (e.requestFullscreen||e.webkitRequestFullscreen).call(e);await screen.orientation.lock('landscape')}catch(e){}}
let ultimo=0;
function chat(){const c=$('chat'),v=!!(S&&!S.tv&&S.chat&&(S.canale||S.chat.length));c.hidden=!v;if(!v)return;const k=S.canale;$('chf').hidden=!k;$('cht').textContent=k==='branco'?'Chat segreta dei lupi':k==='spiriti'?'Chat dei fantasmi':'Piazza';
  const l=$('chl'),vis=S.chat.filter(m=>S.phase==='fine'||S.phase==='lobby'||m.dove===(k||'piazza')),giu=l.scrollHeight-l.scrollTop-l.clientHeight<60,n=vis.length?vis[vis.length-1].n:0;
  const d=document.createElement('div');d.innerHTML=vis.map(m=>`<p class="${m.dove}"><b>${esc(m.name)}</b> ${esc(m.testo)}</p>`).join('')||'<p class="sub">Ancora nessun messaggio.</p>';morph(l,d);if(n!==ultimo&&giu)l.scrollTop=1e6;ultimo=n}
$('chf').addEventListener('submit',e=>{e.preventDefault();const t=$('chi').value.trim();if(!t)return;$('chi').value='';act('chat',{testo:t})});
function invite(){$('invb').innerHTML=`${qr(link())}<p class="cod">${S.code}</p><button class="go" data-a="share">Manda il link</button>`}
const drawSound=()=>{$('snd').setAttribute('aria-label',A.acceso?'Spegni il suono':'Accendi il suono');$('snd').innerHTML=`<svg viewBox="0 0 24 24"><path d="M11 5 6.500 9H3v6h3.500L11 19z"/>${A.acceso?'<path d="M15 9a4 4 0 0 1 0 6M18 6a9 9 0 0 1 0 12"/>':'<path d="m16 9 6 6M22 9l-6 6"/>'}</svg>`};

app.addEventListener('submit',async e=>{e.preventDefault();if(e.target.id==='ftv'){const k=$('codtv').value.trim();if(k)act('collega',{codice:k});return}if(busy)return;const name=$('name')?$('name').value.trim():'',code=$('code')?$('code').value.trim():'';if(name)store.set('name',name);busy=true;render();
  try{sess=await api(tab==='crea'?'create':'join',{name,code});store.set(KEY,JSON.stringify(sess));S=null;busy=false;scrollTo(0,0);wake();listen()}catch(x){busy=false;if(x.game&&/anza/.test(x.message))codeKo=true;toast(x.message)}render()});
let td;const due=(k,f)=>{clearTimeout(td);if(ask===k){ask='';f()}else{ask=k;render();td=setTimeout(()=>{if(ask===k){ask='';render()}},3500)}};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,v=b.dataset.v;
  switch(a){
    case 'tab':tab=v;render();break;
    case 'rules':$('rules').showModal();break;case 'close':b.closest('dialog').close();break;case 'invite':invite();$('inv').showModal();break;
    case 'apritv':$('dtv').showModal();break;case 'regia':regia();$('dregia').showModal();break;
    case 'schermo':$('dtv').close();pieno();act('schermo',{v:true,gioca:v==='1'});break;case 'toglitv':$('dregia').close();try{if(document.fullscreenElement)document.exitFullscreen()}catch(x){}act('schermo',{v:false});break;
    case 'sound':A.acceso=!A.acceso;store.set('mute',A.acceso?null:'1');drawSound();if(A.acceso&&S)suona(false);render();break;
    case 'share':try{if(navigator.share)await navigator.share({title:'Malaluna',text:'Vieni a Malaluna. Codice '+S.code,url:link()});else{await navigator.clipboard.writeText(link());toast('Link copiato.')}}catch(x){if(x.name!=='AbortError')toast('Codice: '+S.code)}break;
    case 'minuti':act('minuti',{v:+v});break;case 'mode':case 'extra':case 'scommetti':act(a,{v});break;
    case 'scegli':if(b.disabled)return;S.io.scelta=v;render();act('scegli',{id:v});break;
    case 'svela':case 'quieta':case 'start':case 'pronto':case 'voto':case 'salta':case 'pausa':act(a);break;
    case 'pronti':act('pronto',{v:v==='1'});break;case 'forza':due('forza',()=>act('start'));break;case 'votasubito':due('votasubito',()=>act('voto'));break;
    case 'reset1':act('reset');break;case 'reset':due('reset',()=>act('reset'));break;
    case 'kick':due('kick'+v,()=>act('kick',{id:v}));break;
    case 'leave':due('leave',async()=>{await act('leave');quit()});break;
  }});
$('rr').innerHTML=Object.values(R).map(r=>`<dt>${r.n}</dt><dd>${r.d}</dd>`).join('');drawSound();

// ---- Neve
// Su TV e chiavette la neve usa meno fiocchi su una tela piccola, ingrandita dalla scheda grafica; se lo schermo fatica ancora, si ferma.
(function(){const c=$('neve'),x=c.getContext('2d');if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const passo=TVURL?50:33,lato=TVURL?640:1e9,tanti=TVURL?45:130;let f=[],w,h,last=0,prima=0,lenti=0,visti=0,ferma=false;
  const mis=()=>{const k=Math.min(1,lato/innerWidth);w=c.width=Math.round(innerWidth*k);h=c.height=Math.round(innerHeight*k);const n=Math.min(tanti,Math.round(innerWidth*innerHeight/9000));f=Array.from({length:n},()=>({x:Math.random()*w,y:Math.random()*h,r:Math.max(.7,(.8+Math.random()*2.2*(innerHeight/700))*k),v:.25+Math.random()*.7,o:Math.random()*6}))};mis();addEventListener('resize',mis);
  (function giro(t){if(ferma)return;requestAnimationFrame(giro);
    if(TVURL&&t>8000&&!document.hidden){if(prima&&t-prima<1000){visti++;if(t-prima>60)lenti++}if(visti>=200){if(lenti>50){ferma=true;x.clearRect(0,0,w,h);document.documentElement.classList.add('calma');return}visti=lenti=0}}prima=t;
    const d=t-last;if(d<passo-4||document.hidden)return;last=t;const s=Math.min(3,d/33);x.clearRect(0,0,w,h);x.fillStyle='#ffffffb8';x.beginPath();for(const p of f){p.y+=p.v*p.r*s;p.x+=Math.sin(t/1400+p.o)*.45*s*(w/innerWidth);if(p.y>h+5){p.y=-5;p.x=Math.random()*w}x.moveTo(p.x+p.r,p.y);x.arc(p.x,p.y,p.r,0,7)}x.fill()})(0)})();
render();if(TVURL)A.sblocca();if(sess){listen();wake()}else if(TVURL)accendi();
})();
