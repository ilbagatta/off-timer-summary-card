# AGENTS.md — Off Timer Summary Card

Card Lovelace (`custom:off-timer-summary-card`) che spegne un'entità allo scadere di un timer di HA. Lingua: **italiano**, risposte brevi.

- `off-timer-summary-card.js`: unico file servito, JS puro, **nessuna dipendenza e nessuna build**. Opzioni nel commento in testa, versione in `VERSION`.
- **Lo spegnimento non lo fa la card** ma un'automazione di HA su `timer.finished`: un conto nel browser si perderebbe chiudendo la pagina.
- `prepare()` al primo avvio di un'entità (solo admin): timer via websocket `timer/create` con nome fisso `off_timer_<entità>` (così ogni card lo ritrova), poi rinominato; automazione via `config/automation/config/off_timer_card_<entità>`. Se qualcosa non si salva, si toglie tutto; se l'automazione esiste già, si riusa il suo timer senza toccarla. `write()` riscrive due automazioni e uno script: lo chiama l'editor visuale 1,5 s dopo l'ultima modifica a un'opzione di `AUTO` (o alla chiusura), solo se l'automazione della card esiste già.
- **Niente testi o bottoni sulla creazione del timer** nella card e nell'editor (scelta dell'utente): si crea e basta. Si mostrano solo gli errori.
- `warning()`: un solo giro (`repeat` finché il timer è attivo) così il volume di prima resta in una variabile, senza `input_number`. `automation()` è separata apposta: lo spegnimento non dipende dall'avviso.
- Scelta dell'entità nella card: `ha-form` con selettore `entity`, caricato alla prima apertura; ricordata in `localStorage`. `_view()` decide cosa mostrare, `_timer()` trova il timer, `optionsFor()` toglie `on_end` e `script_minutes` alle altre entità.
- L'opzione `timer` (un timer dell'utente) è stata tolta con la 0.1.105 su sua richiesta: il timer è sempre quello della card.
- «+» usa `timer.start` (`timer.change` non supera la durata iniziale), «−» usa `timer.change`.
- Stile ripreso da `firetv-summary-card`: alone in alto, badge, corpo richiudibile, icone in un cerchio.
- Test: `tests/test.html` in un browser (anche Chrome headless con `--dump-dom`), con HA finto; `?shot` disegna le card per `images/card.png` (icone dal CDN jsdelivr), `?dump` stampa le automazioni generate.
- `tests/test_ha.py`: esegue quelle automazioni in un HA vero (`pip install pytest-homeassistant-custom-component`, poi `GEN=<file del dump> pytest -o asyncio_mode=auto tests/test_ha.py`).

## Stato

0.1.105: test verdi in Chrome (HA finto) e delle automazioni in HA 2026.10.4 di prova; ⚠️ selettore di entità, primo avvio e servizio volume da provare su un'installazione vera.

## Regole

- **La repo è pubblica**: niente host, IP, entità personali o token.
- Nomi e opzioni compatibili: le dashboard esistenti non vanno toccate.
- **Numerazione**: dopo 0.1.0 e 0.2.0 l'utente ha voluto 0.1.103; si prosegue con 0.1.104, 0.1.105… Nella release usare `--latest`.
- Nuova versione: `VERSION`, commit, tag `v<versione>` e release GitHub (`gh release create v<versione> --title v<versione> --notes "<frase breve>"`; mai `--generate-notes`). HACS propone l'aggiornamento solo con una nuova release.
