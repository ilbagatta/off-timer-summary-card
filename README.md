# Off Timer Summary Card

[![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz/docs/faq/custom_repositories/)
[![Release](https://img.shields.io/github/v/release/ilbagatta/off-timer-summary-card)](https://github.com/ilbagatta/off-timer-summary-card/releases)
[![License](https://img.shields.io/github/license/ilbagatta/off-timer-summary-card)](LICENSE)

Card per Home Assistant che spegne un'entità dopo il tempo scelto, con il conto alla rovescia sempre visibile.

> **English:** a Home Assistant card that turns an entity off after a chosen time, with an always visible countdown.
> Install it from HACS as a custom repository (type **Dashboard**), add the card and pick the entity, also from the card itself.
> For each entity, the first start must be done by an admin user. The card is in Italian only, for now.

<img src="https://raw.githubusercontent.com/ilbagatta/off-timer-summary-card/main/images/card.png" width="420" alt="La card chiusa con il conto alla rovescia, aperta con il timer in corso, negli ultimi due minuti e ferma">

- Chiusa mostra il tempo rimasto e una barra che si accorcia; un tocco sulla testata fa comparire i bottoni.
- Aperta ha il selettore di entità di Home Assistant, con la ricerca: la usi per TV, luci, prese, ventole, clima…
- Più conti insieme, uno per entità: gli altri in corso compaiono come etichette, un tocco e ci passi.
- Durate pronte (15, 20 e 30 minuti, modificabili), −5, +5 e Annulla.
- Aperta dice anche a che ora si spegne. Negli ultimi due minuti diventa arancione.
- Il conto sta in Home Assistant: funziona anche con la pagina chiusa e riparte dopo un riavvio.
- Facoltativi: avviso sul telefono con «+5 minuti» e «Annulla», volume che si abbassa prima della fine, uno script allo scadere.
- Niente package e niente YAML da scrivere.

## Installazione

[![Apri la repository in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=ilbagatta&repository=off-timer-summary-card&category=plugin)

Il pulsante apre HACS e aggiunge la repository; poi premi **Scarica** e ricarica il browser. A mano: HACS → menu ⋮ →
*Repository personalizzati* → `https://github.com/ilbagatta/off-timer-summary-card`, tipo **Dashboard**.

Senza HACS: copia `off-timer-summary-card.js` in `/config/www/` e aggiungi la risorsa `/local/off-timer-summary-card.js`
(tipo *JavaScript module*). Serve Home Assistant 2025.6 o successivo.

## Configurazione

1. Aggiungi la card **Timer di spegnimento** alla dashboard e scegli l'entità da spegnere.
2. Se vuoi, scegli avviso, volume e script, poi salva.
3. Avvia una durata. La prima volta, per ogni entità, deve farlo un utente amministratore.

In Home Assistant troverai:

| Cosa | A che serve |
|---|---|
| Aiutante *Timer* «Spegnimento …» | Il conto alla rovescia. |
| Automazione «Timer di spegnimento: …» | Allo scadere spegne l'entità con `homeassistant.turn_off` e lancia `on_end`; se la spegni prima, annulla il timer. |
| Automazione «… (avviso)» | Solo con `notify` o `warn_volume`: notifica e volume basso; il volume torna com'era se annulli o prolunghi, oppure alla riaccensione. |
| `script.off_timer_<dominio>_<nome>` | Solo con `script_minutes`: avvia il timer da pulsanti, voce o altre dashboard. |

Un'altra card per la stessa entità li riusa.

```yaml
type: custom:off-timer-summary-card
entity: media_player.tv
```

| Opzione | Descrizione |
|---|---|
| `entity` | Cosa spegnere, se dalla card non scegli altro. |
| `picker` | `false` = niente scelta dell'entità nella card. |
| `presets` | Minuti dei bottoni. Senza, `[15, 20, 30]`. |
| `step` | Minuti dei bottoni − e +. Senza, `5`. |
| `title`, `icon` | Titolo e icona della testata. |
| `expanded` | `true` = card già aperta all'avvio. |
| `notify` | Avviso prima della fine, per esempio `notify.mobile_app_telefono`. |
| `warn` | Quanti minuti prima. Senza, `2`. |
| `warn_volume` | Volume (%) dall'avviso in poi, solo per i `media_player`. |
| `on_end` | Script lanciato allo scadere, dopo lo spegnimento. |
| `script_minutes` | Script di avvio, con questi minuti. Compare dopo il primo avvio dalla card. |

## Da sapere

- Scegliere una durata con il timer in corso lo fa ripartire da capo.
- «+» riavvia il timer con il tempo rimasto più il passo (evento `timer.restarted`), quindi la barra riparte piena.
- «−» è spento quando manca meno di un passo alla fine.
- Con l'entità spenta non si può avviare.
- L'entità scelta nella card è ricordata su quel dispositivo; per cambiarla ovunque usa l'editor.
- Avviso e volume valgono anche per le entità scelte nella card; `on_end` e `script_minutes` solo per `entity`.
- Chiusa, se l'entità scelta è ferma, mostra il primo conto in corso tra le altre.
- Togliendo la card, timer, automazioni e script restano: eliminali da *Impostazioni → Dispositivi e servizi → Aiutanti* e da *Automazioni e scene*.
- Cambiando avviso, anticipo, volume, script o passo nell'editor visuale, automazioni e script si riscrivono subito, anche se poi non salvi la card; le modifiche fatte a mano si perdono. Dall'editor YAML non succede.
- Se Home Assistant si riavvia tra l'avviso e la riaccensione, il volume di prima non viene ricordato.

## Licenza

GPL-3.0
