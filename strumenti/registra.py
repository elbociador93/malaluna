# Registra il narratore da voci.js con la voce italiana im_nicola di Kokoro.
# Uso: python3 registra.py <cartella kokoro-multi-lang-v1_0> <cartella di uscita> [frase ...]
# Serve sherpa-onnx 1.13.0. Per ogni frase fa piu' letture e, se il controllo e' disponibile, tiene la piu' chiara.
import sys, json, subprocess, os, re, numpy as np, sherpa_onnx as so, soundfile as sf
d, out, solo = sys.argv[1], sys.argv[2], sys.argv[3:]
qui = os.path.dirname(os.path.abspath(__file__)); os.makedirs(out, exist_ok=True)
testi = json.loads(subprocess.check_output(['node', '-e', f'console.log(JSON.stringify(require({json.dumps(qui + "/../voci.js")})))']))
tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=2, kokoro=so.OfflineTtsKokoroModelConfig(
    model=d + '/model.onnx', voices=d + '/voices.bin', tokens=d + '/tokens.txt', data_dir=d + '/espeak-ng-data', lang='it'))))
ctrl = None
if os.environ.get('WHISPER'):
    w = os.environ['WHISPER']; ctrl = so.OfflineRecognizer.from_whisper(encoder=w + 'encoder.int8.onnx', decoder=w + 'decoder.int8.onnx', tokens=w + 'tokens.txt', language='it', num_threads=2)
par = lambda s: re.findall(r'[a-zàèìòù]+', s.lower().replace('é', 'è'))
def dist(a, b):
    r = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, r[0] = r[0], i
        for j, y in enumerate(b, 1): p, r[j] = r[j], min(r[j] + 1, r[j - 1] + 1, p + (x != y))
    return r[-1]
def errori(s, sr, t):
    if not ctrl: return 0
    n = int(len(s) * 16000 / sr); x = np.interp(np.arange(n) * sr / 16000, np.arange(len(s)), s).astype(np.float32)
    st = ctrl.create_stream(); st.accept_waveform(16000, np.concatenate([np.zeros(4000, np.float32), x / np.abs(x).max() * .8, np.zeros(8000, np.float32)])); ctrl.decode_stream(st)
    return dist(par(t), par(st.result.text))
def rifila(s, sr):
    on = np.where(np.abs(s) > .004)[0]; return s[max(0, on[0] - sr // 20): on[-1] + sr // 7]
def leggi(t, vel, modo):
    frasi = re.findall(r'[^.?!]+[.?!]', t)
    # le frasi brevi si leggono insieme alla successiva: da sole suonano staccate
    if modo == 'gruppi':
        g = []
        for f in frasi:
            if g and len(g[-1]) < 45: g[-1] += f
            else: g.append(f)
        frasi = g
    pezzi = []
    for i, f in enumerate(frasi):
        a = tts.generate(f.strip(), sid=36, speed=vel); s, sr = rifila(np.array(a.samples, dtype=np.float32), a.sample_rate), a.sample_rate
        pausa = 0 if i == len(frasi) - 1 else 1.0 if i == len(frasi) - 2 else .72   # l'attesa piu' lunga e' prima dell'ultima frase
        pezzi += [s, np.zeros(int(sr * pausa), np.float32)]
    return np.concatenate(pezzi), sr
R = 44100; rng = np.random.default_rng(3); t = np.arange(int(R * .7)) / R   # una stanza piccola e buia
ir = rng.normal(size=len(t)) * np.exp(-t * 9); f = np.fft.rfft(ir); q = np.fft.rfftfreq(len(ir), 1 / R); f *= 1 / (1 + (q / 1800) ** 2) * (q > 150); ir = np.fft.irfft(f, len(ir)); ir /= np.sqrt((ir ** 2).sum())
dur = json.load(open(out + '/durate.json')) if solo else {}; tot = par_n = 0
for k, testo in testi.items():
    if solo and k not in solo: continue
    prove = []
    for modo in ('gruppi', 'frasi'):
        for vel in (.84, .8, .88):
            s, sr = leggi(testo, vel, modo); e = errori(s, sr, testo); prove.append((e, len(prove), s, sr))
            if e == 0: break
        if prove[-1][0] == 0: break
    e, i, s, sr = min(prove, key=lambda p: p[:2]); tot += e; par_n += len(par(testo))
    if e > 1: print(k, 'parole incerte:', e, flush=True)
    sf.write('/tmp/v.wav', s / np.abs(s).max() * .7, sr)
    x = np.frombuffer(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', '/tmp/v.wav', '-af', 'aresample=44100,highpass=f=60,bass=g=3.5:f=140,equalizer=f=350:t=q:w=1.2:g=-1.5,equalizer=f=3200:t=q:w=1.2:g=1.5,treble=g=-1.5:f=8500,acompressor=threshold=-22dB:ratio=2.5:attack=12:release=180', '-f', 'f32le', '-ac', '1', '-']), dtype=np.float32)
    n = len(x) + len(ir); w = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n); y = np.concatenate([x, np.zeros(len(ir))]) + .11 * w
    y = y[:len(x) + int(R * .45)]; y[-int(R * .2):] *= np.linspace(1, 0, int(R * .2)); sf.write('/tmp/v2.wav', (y / np.abs(y).max() * .8).astype(np.float32), R)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', '/tmp/v2.wav', '-af', 'loudnorm=I=-15:TP=-1.2:LRA=9', '-ar', '44100', '-b:a', '80k', f'{out}/{k}.mp3'], check=True)
    dur[k] = int(float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{out}/{k}.mp3'])) * 1000)
json.dump(dur, open(out + '/durate.json', 'w')); print(len(dur), 'frasi,', sum(dur.values()) // 1000, 'secondi, errori', round(100 * tot / max(1, par_n), 1), '%')
