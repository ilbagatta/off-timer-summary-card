/* off-timer-summary-card — timer di spegnimento per un'entità, nello stile di firetv-summary-card (senza build).
 * Chiusa: icona, titolo, badge dell'entità e conto alla rovescia. Un tocco la apre e mostra i bottoni.
 *
 *   type: custom:off-timer-summary-card
 *   entity: media_player.tv                 # cosa spegnere; da aperta se ne può scegliere un'altra
 *   picker: false                           # facoltativo: niente scelta dell'entità nella card
 *   presets: [15, 20, 30]                   # facoltativo: minuti dei bottoni
 *   step: 5                                 # facoltativo: minuti dei bottoni − e +
 *   title: Spegnimento TV                   # facoltativo
 *   icon: mdi:timer-outline                 # facoltativo
 *   expanded: true                          # facoltativo: aperta all'avvio
 *   notify: notify.mobile_app_telefono      # facoltativo: avviso sul telefono prima della fine
 *   warn: 2                                 # facoltativo: minuti prima della fine per avviso e volume
 *   warn_volume: 7                          # facoltativo, solo media_player: volume (%) dall'avviso in poi
 *   on_end: script.spegni_altro             # facoltativo: script lanciato allo scadere
 *   script_minutes: 20                      # facoltativo: script di avvio, con questi minuti
 *
 * Le ultime cinque servono alle automazioni: cambiandole dall'editor visuale si aggiornano da sole.
 * on_end e script_minutes valgono solo per `entity`, non per le altre scelte dalla card.
 * Il conto alla rovescia sta in Home Assistant, non nel browser: allo scadere spegne un'automazione,
 * anche con la pagina chiusa.
 */
(() => {
  const TAG = 'off-timer-summary-card';
  if (customElements.get(TAG)) return;
  const VERSION = '0.1.106';

  const PRESETS = [15, 20, 30];
  const STEP = 5;
  const LAST = 120; // ultimi secondi, in arancione
  const DOWN = ['off', 'standby', 'unavailable', 'unknown'];
  const DOMAINS = ['media_player', 'light', 'switch', 'fan', 'climate', 'humidifier', 'water_heater', 'input_boolean', 'remote', 'siren'];
  const ICONS = { media_player: 'mdi:television', light: 'mdi:lightbulb', switch: 'mdi:power-socket-eu', fan: 'mdi:fan', climate: 'mdi:thermostat',
    humidifier: 'mdi:air-humidifier', water_heater: 'mdi:water-boiler', remote: 'mdi:remote', siren: 'mdi:bullhorn' };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const minutes = (list) => list.map(Number).filter((n) => Number.isFinite(n) && n > 0 && n <= 1440);
  // ha-form si carica solo con l'editor di una card di HA
  const loadForm = async () => {
    if (customElements.get('ha-form')) return;
    const helpers = await window.loadCardHelpers?.();
    const el = await helpers?.createCardElement({ type: 'entities', entities: [] });
    await el?.constructor.getConfigElement?.();
  };
  const isAdmin = (hass) => hass.user?.is_admin !== false;
  const label = (m) => (m % 60 ? `${m} min` : `${m / 60} h`);
  // "0:20:00" → secondi
  const seconds = (v) => { const p = String(v ?? '').split(':').map(Number); return p.length === 3 && p.every(Number.isFinite) ? p[0] * 3600 + p[1] * 60 + p[2] : 0; };
  const clock = (s) => {
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), two = (n) => String(n).padStart(2, '0');
    return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
  };

  const CSS = `
    :host { display: block; }
    * { box-sizing: border-box; }
    ha-card { position: relative; overflow: hidden; color: var(--primary-text-color); --c: 129,140,248; }
    ha-card.last { --c: 251,146,60; }
    .glow { position: absolute; inset: 0; pointer-events: none; z-index: 0; opacity: 0; transition: opacity .6s ease;
            background: radial-gradient(ellipse 75% 85px at 50% 0%, rgba(var(--c),.24), rgba(var(--c),.09) 60%, rgba(var(--c),0) 100%); }
    ha-card.lit .glow { opacity: 1; }
    .head, .wrap { position: relative; z-index: 1; }
    .head { display: flex; align-items: center; gap: 12px; padding: 8px 14px 8px 16px; min-height: 52px; cursor: pointer; user-select: none;
            -webkit-tap-highlight-color: transparent; outline: none; border-radius: var(--ha-card-border-radius, 12px); }
    .head:focus-visible { box-shadow: inset 0 0 0 2px var(--primary-color); }
    .hicon { flex: none; display: inline-flex; color: var(--primary-text-color); --mdc-icon-size: 24px; transition: color .4s ease; }
    ha-card.lit .hicon { color: rgb(var(--c)); }
    .title { flex: 1 1 auto; min-width: 0; font-size: 1.1em; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .badges { display: flex; gap: 4px; flex: none; }
    .badge { --tone: rgb(var(--c)); height: 26px; min-width: 26px; padding: 0 9px 0 6px; border-radius: 13px; display: flex; align-items: center;
             justify-content: center; gap: 4px; color: var(--tone); cursor: pointer; background: color-mix(in srgb, var(--tone) 14%, transparent);
             font-size: .8em; font-weight: 600; line-height: 1; white-space: nowrap; font-variant-numeric: tabular-nums; -webkit-tap-highlight-color: transparent; }
    .badge ha-icon { --mdc-icon-size: 16px; display: inline-flex; }
    .badge.solo { padding: 0; }
    .badge.off { --tone: var(--secondary-text-color); opacity: .6; background: color-mix(in srgb, var(--tone) 8%, transparent); }
    [hidden] { display: none !important; }
    .chev { flex: none; width: 7px; height: 7px; margin: 0 6px 0 2px; opacity: .55; border-right: 2px solid var(--secondary-text-color);
            border-bottom: 2px solid var(--secondary-text-color); transform: rotate(-45deg); transition: transform .2s, opacity .2s; }
    ha-card.open .chev { transform: rotate(45deg); opacity: 1; }
    .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; z-index: 1; opacity: 0; transition: opacity .3s ease; background: rgba(var(--c), .16); pointer-events: none; }
    .bar i { display: block; height: 100%; width: 100%; background: rgb(var(--c)); transform-origin: left; transition: transform 1s linear; }
    ha-card.lit .bar { opacity: 1; }
    .wrap { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .25s ease; }
    ha-card.open .wrap { grid-template-rows: 1fr; }
    .inner { min-height: 0; overflow: hidden; }
    ha-card:not(.open) .inner { visibility: hidden; transition: visibility 0s .25s; }
    .pick { padding: 4px 16px 12px; }
    .run { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 16px 12px; }
    .run .badge { border: 0; font: inherit; font-size: .8em; font-weight: 600; height: 30px; border-radius: 15px; --tone: rgb(129,140,248); }
    .now { display: flex; align-items: baseline; justify-content: center; gap: 10px; padding: 2px 16px 12px; }
    .left { font-size: 34px; font-weight: 600; line-height: 1.1; font-variant-numeric: tabular-nums; color: rgb(var(--c)); }
    .end, .note { font-size: 12.5px; color: var(--secondary-text-color); }
    .note { padding: 0 16px 12px; text-align: center; }
    .acts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 4px 16px 0; }
    .acts:last-child { padding: 8px 16px 16px; }
    .act { font: inherit; color: inherit; text-align: left; display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 44px; padding: 6px 8px 6px 6px;
           border-radius: 12px; cursor: pointer; overflow: hidden; background: rgba(128,128,128,.10); border: 1.5px solid transparent;
           -webkit-tap-highlight-color: transparent; transition: border-color .3s ease, background-color .2s ease, transform .1s ease; user-select: none; }
    .act:hover { background-color: rgba(128,128,128,.16); border-color: rgba(var(--a), .35); }
    .act:active { transform: scale(.97); }
    .act:disabled { opacity: .45; cursor: default; pointer-events: none; }
    .act:focus-visible, .badge:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
    .ic { width: 28px; height: 28px; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center;
          background: rgba(var(--a), .22); color: rgb(var(--a)); --mdc-icon-size: 16px; }
    .n { min-width: 0; font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
  `;

  class OffTimerSummaryCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._found = {}; // entità → timer trovato o creato dalla card
      this._looked = {};
    }

    static async getConfigElement() {
      await loadForm();
      return document.createElement(`${TAG}-editor`);
    }

    static getStubConfig(hass) {
      const entity = Object.keys(hass?.states || {}).find((id) => id.startsWith('media_player.'));
      return entity ? { entity } : {};
    }

    setConfig(config) {
      if (config?.presets != null && !Array.isArray(config.presets)) throw new Error("'presets' deve essere una lista di minuti");
      this._config = { icon: 'mdi:timer-outline', ...config };
      this._presets = minutes(config?.presets || PRESETS);
      this._step = minutes([config?.step ?? STEP])[0] || STEP;
      this._open = !!this._config.expanded;
      this._sel = this._config.entity;
      try { this._sel = (this._config.picker !== false && localStorage.getItem(this._key())) || this._sel; } catch (err) { /* memoria del browser non disponibile */ }
      this._build();
    }

    getCardSize() { return this._open ? 4 + Math.ceil(this._presets.length / 3) : 1; }
    getGridOptions() { return { columns: 12, min_columns: 6, rows: 'auto' }; }

    set hass(hass) { this._hass = hass; this._update(); if (this._form && this._open) this._form.hass = hass; }
    connectedCallback() { this._update(); }
    disconnectedCallback() { clearTimeout(this._tick); }

    _build() {
      const c = this._config;
      const act = (key, icon, name, color) => `<button type="button" class="act" data-k="${key}" style="--a:${color}"><span class="ic"><ha-icon icon="${icon}"></ha-icon></span><span class="n">${name}</span></button>`;
      this.shadowRoot.innerHTML = `<style>${CSS}</style>
        <ha-card><div class="glow"></div>
          <div class="head" role="button" tabindex="0">
            <span class="hicon"><ha-icon icon="${esc(c.icon)}"></ha-icon></span>
            <div class="title"></div>
            <div class="badges">
              <div class="badge time" hidden><ha-icon icon="mdi:timer-sand"></ha-icon><span></span></div>
              <div class="badge solo ent"><ha-icon></ha-icon></div>
            </div>
            <div class="chev"></div>
          </div>
          <div class="wrap"><div class="inner">
            <div class="pick" hidden></div>
            <div class="run" hidden></div>
            <div class="now" hidden><span class="left"></span><span class="end"></span></div>
            <div class="note" hidden></div>
            <div class="acts">${this._presets.map((m) => act(`p${m}`, 'mdi:timer-outline', label(m), '129,140,248')).join('')}</div>
            <div class="acts">${act('minus', 'mdi:minus', `${this._step} min`, '56,189,248')}${act('plus', 'mdi:plus', `${this._step} min`, '56,189,248')}${act('cancel', 'mdi:close', 'Annulla', '248,113,113')}</div>
          </div></div>
          <div class="bar"><i></i></div>
        </ha-card>`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      this._el = { card: $('ha-card'), head: $('.head'), title: $('.title'), time: $('.time'), ent: $('.ent'), now: $('.now'), left: $('.left'), end: $('.end'), note: $('.note'), pick: $('.pick'), run: $('.run'), bar: $('.bar i') };
      this._acts = [...this.shadowRoot.querySelectorAll('.act')];
      this._el.head.addEventListener('click', (e) => this._tapHead(e));
      this._el.head.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this._tapHead(e); } });
      this._acts.forEach((el) => el.addEventListener('click', () => this._press(el.dataset.k)));
      this._el.run.addEventListener('click', (e) => { const b = e.target.closest('[data-e]'); if (b) this._select(b.dataset.e); });
      this._form = null;
      this._applyOpen();
      this._update();
    }

    _tapHead(e) {
      const mi = e.target.closest('[data-mi]');
      if (mi) return mi.dataset.mi && this._fire('hass-more-info', { entityId: mi.dataset.mi });
      // chiusa può mostrare un altro conto in corso: aprendola si resta su quello
      const shown = this._open ? null : this._view();
      this._open = !this._open;
      if (shown && shown !== this._sel) this._select(shown);
      this._applyOpen();
      this._update();
    }

    _applyOpen() {
      this._el.card.classList.toggle('open', this._open);
      this._el.head.setAttribute('aria-expanded', String(this._open));
      if (this._open) this._picker();
    }

    _key() { return `${TAG}:${this._config.entity || ''}`; }

    // il selettore di entità di HA, con la sua ricerca; si carica alla prima apertura
    async _picker() {
      if (this._form || this._config.picker === false) return;
      const form = this._form = document.createElement('ha-form'), box = this._el.pick;
      try { await loadForm(); } catch (err) { return; }
      if (this._form !== form) return; // nel frattempo la card è stata ricostruita
      form.schema = [{ name: 'entity', selector: { entity: { domain: DOMAINS } } }];
      form.computeLabel = () => 'Cosa spegnere';
      form.hass = this._hass;
      form.data = { entity: this._sel };
      form.addEventListener('value-changed', (e) => { e.stopPropagation(); this._select(e.detail.value?.entity); });
      box.append(form);
      box.hidden = false;
    }

    _select(entity) {
      this._sel = entity || this._config.entity;
      this._error = null;
      try {
        if (this._sel === this._config.entity) localStorage.removeItem(this._key());
        else localStorage.setItem(this._key(), this._sel);
      } catch (err) { /* vale fino al ricaricamento */ }
      if (this._form) this._form.data = { entity: this._sel };
      this._update();
    }

    // timer di un'entità: quello col nome della card o quello della sua automazione
    _timer(entity) {
      if (!entity) return null;
      const own = `timer.${scriptKey(entity)}`;
      if (this._found[entity]) return this._found[entity];
      if (this._hass.states[own]) return own;
      if (!this._looked[entity] && isAdmin(this._hass) && Object.values(this._hass.states).some((x) => x.attributes?.id === autoId(entity))) {
        this._looked[entity] = true;
        readAuto(this._hass, entity).then((auto) => { const t = timerOf(auto); if (t && this._hass.states[t]) { this._found[entity] = t; this._update(); } }).catch(() => {});
      }
      return null;
    }

    // secondi rimasti, o null se il timer non è in corso
    _left(entity) {
      const t = this._hass?.states[this._timer(entity)];
      const end = t?.state === 'active' ? Date.parse(t.attributes.finishes_at) : NaN;
      return Number.isNaN(end) ? null : Math.max(0, Math.ceil((end - Date.now()) / 1000));
    }

    // gli altri conti in corso, dal primo che finisce
    _others() {
      if (this._config.picker === false) return [];
      const states = this._hass.states, list = new Set([this._config.entity, ...Object.keys(this._found)]);
      for (const id of Object.keys(states)) {
        if (!id.startsWith('timer.off_timer_') || states[id].state !== 'active') continue;
        const rest = id.slice(16), d = DOMAINS.find((x) => rest.startsWith(`${x}_`) && states[`${x}.${rest.slice(x.length + 1)}`]);
        if (d) list.add(`${d}.${rest.slice(d.length + 1)}`);
      }
      return [...list].filter((e) => e && e !== this._sel).map((entity) => ({ entity, left: this._left(entity) }))
        .filter((x) => x.left !== null).sort((a, b) => a.left - b.left);
    }

    // entità mostrata: quella scelta o, da chiusa e ferma, il primo conto in corso
    _view() { return !this._open && this._hass && this._left(this._sel) === null ? this._others()[0]?.entity || this._sel : this._sel; }

    _name(entity) { return this._hass.states[entity]?.attributes.friendly_name || entity; }
    _icon(entity) { return this._hass.states[entity]?.attributes.icon || ICONS[String(entity).split('.')[0]] || 'mdi:power'; }

    _update() {
      clearTimeout(this._tick);
      if (!this._hass || !this._el) return;
      const c = this._config, el = this._el, id = this._view(), timer = this._timer(id), e = this._hass.states[id], t = this._hass.states[timer];
      const up = !!e && !DOWN.includes(e.state), left = this._left(id), on = left !== null, others = this._others();
      const text = (node, v) => { if (node.textContent !== v) node.textContent = v; };
      const name = id && this._name(id);
      el.time.dataset.mi = timer || '';
      el.ent.dataset.mi = id || '';

      text(el.title, (id === c.entity && c.title) || (name ? `Spegni ${name}` : 'Timer di spegnimento'));
      el.card.classList.toggle('lit', on);
      el.card.classList.toggle('last', on && left <= LAST);
      el.ent.classList.toggle('off', !up);
      el.ent.title = `${name || 'Entità'}: ${up ? 'acceso' : 'spento'}`;
      const icon = this._icon(id);
      const ic = el.ent.querySelector('ha-icon');
      if (ic.getAttribute('icon') !== icon) ic.setAttribute('icon', icon);

      const admin = isAdmin(this._hass);
      const note = this._error || (!id ? "Scegli l'entità da spegnere."
        : !e ? `Entità non trovata: ${id}`
        : timer && (!t || t.state === 'unavailable') ? `Timer non disponibile: ${timer}`
        : !timer && !admin ? 'La prima volta deve avviarlo un amministratore.'
        : t?.state === 'paused' ? 'Timer in pausa: scegli una durata per ripartire.'
        : !up && !on ? 'È già spento: accendilo per avviare il timer.' : '');
      text(el.note, note);
      el.note.hidden = !note;

      el.time.hidden = !on;
      el.now.hidden = !on;
      if (on) {
        text(el.time.querySelector('span'), clock(left));
        text(el.left, clock(left));
        const end = new Date(Date.parse(t.attributes.finishes_at));
        text(el.end, `si spegne alle ${end.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`);
        const total = seconds(t.attributes.duration);
        el.bar.style.transform = `scaleX(${total ? Math.min(1, left / total) : 1})`;
      }

      const chips = others.map((x) => `<button type="button" class="badge" data-e="${esc(x.entity)}" title="${esc(this._name(x.entity))}"><ha-icon icon="${esc(this._icon(x.entity))}"></ha-icon><span>${esc(this._name(x.entity))} · ${clock(x.left)}</span></button>`).join('');
      if (this._chips !== chips || !el.run.childElementCount) el.run.innerHTML = this._chips = chips;
      el.run.hidden = !chips;

      const ready = timer ? !!t && t.state !== 'unavailable' : admin, step = this._step * 60;
      this._acts.forEach((b) => {
        const k = b.dataset.k;
        b.disabled = !!this._busy || !ready
          || (k === 'cancel' ? !t || t.state === 'idle' : k === 'minus' ? !on || left <= step : k === 'plus' ? !on : !up);
      });
      if ((on || others.length) && this.isConnected) {
        // al prossimo secondo del timer, non dell'orologio
        const ms = Date.parse((on ? t : this._hass.states[this._timer(others[0].entity)]).attributes.finishes_at) - Date.now();
        this._tick = setTimeout(() => this._update(), (ms > 0 ? ms % 1000 : 1000) + 5);
      }
    }

    async _press(k) {
      if (this._busy || !this._hass) return;
      const entity = this._sel, left = this._left(entity), step = this._step * 60;
      let timer = this._timer(entity);
      const call = (service, data) => this._hass.callService('timer', service, { entity_id: timer, ...data });
      this._busy = true;
      this._error = null;
      this._update();
      try {
        // prima volta per questa entità: timer e automazioni si creano adesso
        if (!timer) timer = this._found[entity] = await prepare(this._hass, optionsFor(this._config, entity));
        if (k === 'cancel') await call('cancel');
        else if (k === 'minus') { if (left > step) await call('change', { duration: { seconds: -step } }); }
        // timer.change non può superare la durata iniziale: si riavvia con il tempo rimasto più il passo
        else if (k === 'plus') { if (left !== null) await call('start', { duration: { seconds: left + step } }); }
        else await call('start', { duration: { minutes: Number(k.slice(1)) } });
      } catch (err) {
        this._error = `Non riuscito: ${err?.body?.message || err?.message || 'errore sconosciuto'}`;
      } finally {
        this._busy = false;
        this._update();
      }
    }

    _fire(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true })); }
  }

  // --- preparazione: timer, automazioni e script per un'entità ---
  const WARN = 2;
  const objId = (entity) => entity.replace('.', '_');
  const autoId = (entity) => `off_timer_card_${objId(entity)}`;
  const scriptKey = (entity) => `off_timer_${objId(entity)}`;
  const timerOf = (auto) => (auto?.triggers || []).find((x) => x.event_type === 'timer.finished')?.event_data?.entity_id;
  const NOTE = 'Creata da off-timer-summary-card: cambiando le opzioni nell\'editor della card viene riscritta.';

  // allo scadere spegne; se l'entità viene spenta prima, annulla il timer
  const automation = (c, name) => ({
    alias: `Timer di spegnimento: ${name}`,
    description: NOTE,
    mode: 'queued',
    triggers: [
      { trigger: 'event', event_type: 'timer.finished', event_data: { entity_id: c.timer }, id: 'fine' },
      { trigger: 'state', entity_id: c.entity, to: 'off', for: { seconds: 10 }, id: 'spento' },
    ],
    conditions: [],
    actions: [{ choose: [
      { conditions: [{ condition: 'trigger', id: 'fine' }], sequence: [
        { action: 'homeassistant.turn_off', target: { entity_id: c.entity }, continue_on_error: true },
        ...(c.on_end ? [{ action: 'script.turn_on', target: { entity_id: c.on_end } }] : []),
      ] },
      { conditions: [{ condition: 'trigger', id: 'spento' }, { condition: 'state', entity_id: c.timer, state: 'active' }],
        sequence: [{ action: 'timer.cancel', target: { entity_id: c.timer } }] },
    ] }],
  });

  // avviso prima della fine: notifica e volume basso; il volume torna com'era se il timer viene annullato o prolungato,
  // oppure alla riaccensione. Un solo giro dura quanto il timer, così il volume di prima resta in una variabile.
  function warning(c, name) {
    const volume = c.warn_volume != null && c.entity.startsWith('media_player.') ? Number(c.warn_volume) / 100 : null;
    if (!c.notify && volume === null) return null;
    const warn = (Number(c.warn) || WARN) * 60, step = (Number(c.step) || STEP), tag = scriptKey(c.entity);
    const ev = (type, id) => ({ trigger: 'event', event_type: `timer.${type}`, event_data: { entity_id: c.timer }, id });
    const tap = (what, id) => ({ trigger: 'event', event_type: 'mobile_app_notification_action', event_data: { action: `${tag}_${what}`.toUpperCase() }, id });
    const left = `(as_timestamp(state_attr('${c.timer}', 'finishes_at'), 0) - as_timestamp(now()))`;
    const up = `states('${c.entity}') not in ['off', 'standby', 'unavailable', 'unknown']`;
    const active = { condition: 'state', entity_id: c.timer, state: 'active' };
    const minutesText = warn === 60 ? '1 minuto' : `${warn / 60} minuti`;
    const changed = [ev('restarted', 'cambio'), ev('changed', 'cambio'), ev('cancelled', 'annullato'), ev('finished', 'fine')];
    const setVolume = (v) => ({ action: 'media_player.volume_set', target: { entity_id: c.entity }, data: { volume_level: v }, continue_on_error: true });
    const say = (data) => ({ action: c.notify, data, continue_on_error: true });
    return {
      alias: `Timer di spegnimento: ${name} (avviso)`,
      description: NOTE,
      mode: 'single',
      max_exceeded: 'silent',
      triggers: [ev('started', 'avvio'), ev('restarted', 'avvio'), { trigger: 'homeassistant', event: 'start', id: 'avvio' }],
      conditions: [active],
      actions: [{ repeat: { while: [active], sequence: [
        { wait_for_trigger: changed, timeout: { seconds: `{{ [${left} - ${warn}, 1] | max }}` }, continue_on_timeout: true },
        { if: [{ condition: 'template', value_template: '{{ wait.trigger is none }}' }, active], then: [
          { variables: { prima: `{{ state_attr('${c.entity}', 'volume_level') | float(0) }}` } },
          ...(c.notify ? [say({ title: 'Timer di spegnimento', message: `${name}: si spegne tra ${minutesText}.`,
            data: { tag, actions: [{ action: `${tag}_piu`.toUpperCase(), title: `+${step} minuti` }, { action: `${tag}_annulla`.toUpperCase(), title: 'Annulla' }] } })] : []),
          ...(volume !== null ? [{ if: [{ condition: 'template', value_template: `{{ prima > ${volume} }}` }], then: [setVolume(volume)] }] : []),
          { wait_for_trigger: [...changed, ...(c.notify ? [tap('piu', 'piu'), tap('annulla', 'annulla')] : [])],
            timeout: { seconds: `{{ [${left}, 0] | max + 30 }}` }, continue_on_timeout: true },
          { variables: { esito: "{{ wait.trigger.id if wait.trigger else 'fine' }}" } },
          ...(c.notify ? [
            { choose: [
              { conditions: [{ condition: 'template', value_template: "{{ esito == 'piu' }}" }, active], sequence: [
                { action: 'timer.start', target: { entity_id: c.timer }, data: { duration: { seconds: `{{ [${left}, 0] | max | round(0, 'ceil') | int + ${step * 60} }}` } } }] },
              { conditions: [{ condition: 'template', value_template: "{{ esito == 'annulla' }}" }], sequence: [
                { action: 'timer.cancel', target: { entity_id: c.timer } }] },
            ] },
            say({ message: 'clear_notification', data: { tag } }),
          ] : []),
          ...(volume !== null ? [{ if: [{ condition: 'template', value_template: `{{ prima > ${volume} }}` }], then: [
            { if: [{ condition: 'template', value_template: `{{ esito == 'fine' or not (${up}) }}` }], then: [
              { wait_for_trigger: [{ trigger: 'template', value_template: `{{ ${up} }}`, for: { seconds: 5 } }], timeout: { hours: 24 }, continue_on_timeout: true }] },
            // alzato a mano nel frattempo: si lascia com'è
            { if: [{ condition: 'template', value_template: `{{ ${up} and state_attr('${c.entity}', 'volume_level') | float(1) <= ${volume} + 0.01 }}` }],
              then: [setVolume('{{ prima }}')] },
          ] }] : []),
        ] },
      ] } }],
    };
  }

  // per avviarlo da altre parti (pulsanti, voce, altre dashboard) senza passare parametri
  const starter = (c, name) => (Number(c.script_minutes) > 0 ? {
    alias: `Timer di spegnimento: ${name}`,
    description: 'Creato da off-timer-summary-card.',
    icon: 'mdi:timer-outline',
    mode: 'restart',
    fields: { minuti: { name: 'Minuti', default: Number(c.script_minutes), selector: { number: { min: 1, max: 1440, mode: 'box', unit_of_measurement: 'min' } } } },
    sequence: [
      { condition: 'template', value_template: `{{ states('${c.entity}') not in ['off', 'standby', 'unavailable', 'unknown'] }}` },
      { action: 'timer.start', target: { entity_id: c.timer }, data: { duration: { minutes: `{{ minuti | default(${Number(c.script_minutes)}) | int(${Number(c.script_minutes)}) }}` } } },
    ],
  } : null);

  // script finale e script di avvio sono pensati per l'entità della card, non per le altre scelte al momento
  const optionsFor = (config, entity) => {
    const c = { ...config, entity };
    if (entity !== config.entity) { delete c.on_end; delete c.script_minutes; }
    return c;
  };

  const missing = (err) => err?.status_code === 404;
  const readAuto = (hass, entity) => hass.callApi('GET', `config/automation/config/${autoId(entity)}`).catch((err) => { if (missing(err)) return null; throw err; });
  // scrive automazioni e script; quelli non più richiesti si tolgono
  async function write(hass, c) {
    const name = hass.states[c.entity]?.attributes.friendly_name || c.entity;
    const put = (path, body) => (body ? hass.callApi('POST', path, body) : hass.callApi('DELETE', path).catch((err) => { if (!missing(err)) throw err; }));
    await put(`config/automation/config/${autoId(c.entity)}`, automation(c, name));
    await put(`config/automation/config/${autoId(c.entity)}_avviso`, warning(c, name));
    await put(`config/script/config/${scriptKey(c.entity)}`, starter(c, name));
  }

  const SET = { icon: 'mdi:timer-outline', duration: '0:30:00', restore: true };
  async function prepare(hass, c) {
    // già preparata da un'altra card: si riusa lo stesso timer, senza toccare le sue automazioni
    const old = await readAuto(hass, c.entity);
    if (old) {
      const timer = timerOf(old);
      if (timer && hass.states[timer]) return timer;
      throw new Error(`L'automazione «${old.alias}» esiste già ma il suo timer no: eliminala e riprova`);
    }
    const name = hass.states[c.entity]?.attributes.friendly_name || c.entity;
    const made = await hass.callWS({ type: 'timer/create', name: scriptKey(c.entity), ...SET });
    try {
      const list = await hass.callWS({ type: 'config/entity_registry/list' });
      const timer = list.find((x) => x.platform === 'timer' && x.unique_id === made.id)?.entity_id;
      if (!timer) throw new Error('Timer non trovato');
      await write(hass, { ...c, timer });
      // creato con un nome fisso perché anche le altre card lo ritrovino; questo è quello da leggere
      await hass.callWS({ type: 'timer/update', timer_id: made.id, name: `Spegnimento ${name}`, ...SET });
      return timer;
    } catch (err) {
      // niente resti: un timer senza automazione conterebbe senza spegnere
      const undo = [`automation/config/${autoId(c.entity)}`, `automation/config/${autoId(c.entity)}_avviso`, `script/config/${scriptKey(c.entity)}`];
      for (const path of undo) await hass.callApi('DELETE', `config/${path}`).catch(() => {});
      await hass.callWS({ type: 'timer/delete', timer_id: made.id }).catch(() => {});
      throw err;
    }
  }

  // --- editor visuale ---
  const LABELS = { entity: 'Entità da spegnere', picker: "Scelta dell'entità nella card", presets: 'Durate dei bottoni (minuti)', step: 'Minuti dei bottoni − e +',
    title: 'Titolo', icon: 'Icona', expanded: "Aperta all'avvio", notify: "Avviso sul telefono", warn: 'Minuti di anticipo', warn_volume: "Volume dall'avviso in poi (solo TV e casse)",
    on_end: 'Script da lanciare allo scadere', script_minutes: 'Script di avvio, con questi minuti' };
  const num = (name, min, max, unit) => ({ name, selector: { number: { min, max, mode: 'box', unit_of_measurement: unit } } });
  const schema = (hass) => [
    { name: 'entity', required: true, selector: { entity: { domain: DOMAINS } } },
    { name: 'presets', selector: { select: { multiple: true, custom_value: true, options: ['5', '10', '15', '20', '30', '45', '60', '90', '120'] } } },
    { name: 'step', selector: { number: { min: 1, max: 60, mode: 'box', unit_of_measurement: 'min' } } },
    { name: 'title', selector: { text: {} } },
    { name: 'icon', selector: { icon: {} } },
    { name: 'expanded', selector: { boolean: {} } },
    { name: 'picker', selector: { boolean: {} } },
    { name: 'notify', selector: { select: { mode: 'dropdown', custom_value: true, options: Object.keys(hass.services?.notify || {}).filter((n) => n.startsWith('mobile_app_')).map((n) => `notify.${n}`) } } },
    num('warn', 1, 30, 'min'),
    num('warn_volume', 0, 100, '%'),
    { name: 'on_end', selector: { entity: { domain: 'script' } } },
    num('script_minutes', 1, 1440, 'min'),
  ];

  // opzioni che finiscono nelle automazioni
  const AUTO = ['step', 'notify', 'warn', 'warn_volume', 'on_end', 'script_minutes'];
  const AUTO_DELAY = 1500; // ms dall'ultima modifica

  class OffTimerSummaryCardEditor extends HTMLElement {
    setConfig(config) { this._config = config || {}; this._render(); }
    set hass(hass) { this._hass = hass; this._render(); }
    disconnectedCallback() { if (this._wait) this._sync(); }

    _render() {
      if (!this._hass || !this._config) return;
      if (!this._form) {
        this.innerHTML = '<div class="ot-err" role="alert" style="margin:0 0 16px;color:var(--error-color)" hidden></div>';
        this._err = this.firstElementChild;
        this._form = document.createElement('ha-form');
        this._form.schema = schema(this._hass);
        this._form.computeLabel = (s) => LABELS[s.name] || s.name;
        this._form.addEventListener('value-changed', (e) => { e.stopPropagation(); this._changed(e.detail.value); });
        this.append(this._form);
      }
      this._lookup();
      this._err.textContent = this._message || '';
      this._err.hidden = !this._message;
      this._form.hass = this._hass;
      this._form.data = { ...this._config, presets: (this._config.presets || PRESETS).map(String), step: this._config.step ?? STEP, picker: this._config.picker !== false };
    }

    // legge una volta sola se il timer dell'entità è della card
    _lookup() {
      const { entity } = this._config;
      if (!entity || !isAdmin(this._hass) || this._looked === entity) return;
      this._looked = entity;
      this._managed = readAuto(this._hass, entity).then(timerOf);
      this._managed.catch(() => {});
    }

    _later() {
      clearTimeout(this._wait);
      this._wait = setTimeout(() => this._sync(), AUTO_DELAY);
    }

    // riporta le opzioni nelle automazioni, una scrittura alla volta
    _sync() {
      clearTimeout(this._wait);
      this._wait = null;
      const hass = this._hass, config = this._config, managed = this._managed;
      this._queue = (this._queue || Promise.resolve()).then(async () => {
        const timer = await managed;
        if (timer) await write(hass, { ...config, timer });
        this._message = null;
      }).catch((err) => {
        this._message = `Automazioni non aggiornate: ${err?.body?.message || err?.message || 'errore sconosciuto'}`;
      }).then(() => this._render());
    }

    _changed(value) {
      const config = { ...value };
      delete config.timer; // opzione tolta con la 0.1.105
      if (config.picker !== false) delete config.picker;
      const list = minutes(config.presets || []);
      if (!list.length || (!this._config.presets && String(list) === String(PRESETS))) delete config.presets;
      else config.presets = list;
      if (!this._config.step && Number(config.step) === STEP) delete config.step;
      for (const k of ['entity', 'step', 'title', 'icon', 'notify', 'warn', 'warn_volume', 'on_end', 'script_minutes']) if (config[k] === '' || config[k] == null) delete config[k];
      const old = this._config;
      if (config.entity !== old.entity) { clearTimeout(this._wait); this._wait = null; } else if (AUTO.some((k) => config[k] !== old[k])) this._later();
      this._save(config);
    }

    _save(config) {
      this._config = config;
      this._render();
      this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
    }
  }

  OffTimerSummaryCard.build = { automation, warning, starter }; // per i test
  customElements.define(TAG, OffTimerSummaryCard);
  customElements.define(`${TAG}-editor`, OffTimerSummaryCardEditor);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: TAG, name: 'Timer di spegnimento', description: "Spegne un'entità dopo il tempo scelto, con conto alla rovescia", preview: false });
  console.info(`%c OFF-TIMER-SUMMARY-CARD %c ${VERSION} `, 'color:#fff;background:#818cf8;font-weight:600', 'color:#818cf8;background:transparent');
})();
