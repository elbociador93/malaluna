// Voce del narratore, ambiente ed effetti. Tutto registrato: funziona anche sulle TV che non sanno leggere i testi.
window.SUONO=(function(){
let ac,out,vox,amb,ambSrc=null,ambN='',voci=[],turno=0,acceso=true;const buf={};
function sblocca(){try{if(navigator.audioSession)navigator.audioSession.type='playback';
  if(!ac){ac=new (window.AudioContext||window.webkitAudioContext)();out=ac.createDynamicsCompressor();out.threshold.value=-9;out.ratio.value=8;out.attack.value=.004;out.release.value=.15;out.connect(ac.destination);
    vox=ac.createGain();vox.gain.value=1.35;vox.connect(out);amb=ac.createGain();amb.gain.value=0;amb.connect(out);ac.onstatechange=()=>dispatchEvent(new Event('audio'))}
  if(ac.state!=='running')ac.resume()}catch(e){}}
const pronto=()=>!!ac&&ac.state==='running';
const carica=n=>buf[n]||(buf[n]=fetch('/voce/'+n+'.mp3').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(b=>new Promise((ok,no)=>ac.decodeAudioData(b,ok,no))).catch(()=>{delete buf[n];return null}));
async function effetto(n,v=1,dest){if(!acceso||!pronto())return 0;const b=await carica(n);if(!b)return 0;const s=ac.createBufferSource(),g=ac.createGain();s.buffer=b;g.gain.value=v;s.connect(g);g.connect(dest||out);s.start();return s}
async function ambiente(n,v=.5){if(!pronto()||n===ambN)return;ambN=n;const t=ac.currentTime;amb.gain.cancelScheduledValues(t);amb.gain.setTargetAtTime(0,t,.4);const old=ambSrc;ambSrc=null;if(old)setTimeout(()=>{try{old.stop()}catch(e){}},1500);
  if(!n||!acceso)return;const b=await carica(n);if(!b||ambN!==n)return;const s=ac.createBufferSource();s.buffer=b;s.loop=true;s.connect(amb);s.start();ambSrc=s;amb.gain.cancelScheduledValues(ac.currentTime);amb.gain.setTargetAtTime(v,ac.currentTime,1)}
function zitto(){turno++;voci.forEach(s=>{try{s.stop()}catch(e){}});voci=[]}
const dopo=ms=>new Promise(r=>setTimeout(r,ms));
// Legge le frasi una dopo l'altra. Una fase nuova interrompe quella vecchia.
async function parla(lista,attesa=0){zitto();const mio=turno;if(!acceso||!pronto())return;lista.forEach(carica);if(attesa)await dopo(attesa);
  for(const n of lista){if(mio!==turno||!acceso)return;if(n.startsWith('spiriti'))effetto('spiriti',.7);const b=await carica(n);if(mio!==turno)return;if(!b)continue;const s=ac.createBufferSource();s.buffer=b;s.connect(vox);voci.push(s);await new Promise(f=>{s.onended=f;s.start()});if(mio!==turno)return;await dopo(300)}}
return{sblocca,pronto,effetto,ambiente,parla,zitto,prepara:l=>{if(ac)l.forEach(carica)},ferma:p=>{if(ac)p?ac.suspend():ac.resume()},
  get acceso(){return acceso},set acceso(v){acceso=v;if(!v){zitto();ambiente('')}}}})();
