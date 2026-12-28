# Malaluna

Gioco di gruppo con lupi, villaggio e ruoli segreti, dal telefono e senza account. Da 4 a 30 giocatori. Il narratore è automatico: la voce esce dalla TV (`/tv`) o, senza TV, dal telefono di chi ha creato la partita.

File:
- `gioco.js`: stanze, ruoli, notti, votazioni, fantasmi
- `voci.js`: testi del narratore
- `server.js`: server Node senza dipendenze; le stanze sono in memoria
- `public/`: schermate (`app.js`), disegni (`disegni.js`), suono (`suono.js`), registrazioni (`voce/`)
- `test.js`: partite simulate (`npm test`; `node test.js equilibrio` misura chi vince di più)
- `strumenti/`: script Python che registrano la voce e creano i suoni (servono solo per cambiarli)

Avvio in locale: `node server.js`, poi http://localhost:3000

Crediti: icone game-icons.net (CC BY 3.0). Voce sintetica: im_nicola, Kokoro-82M (Apache 2.0). Caratteri: Grenze Gotisch e Alegreya Sans (OFL). QR: Kazuhiko Arase (MIT).
