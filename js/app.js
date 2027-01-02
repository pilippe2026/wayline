// Wayline : interface. Tout reste sur l'appareil (localStorage) ; synchronisation facultative avec un dépôt GitHub privé (js/cloud.js).
'use strict'

const VERSION = '2.9'
const KEY = 'wayline.v1'
const DAY_W = 64

/* ---------- Icônes ---------- */
const I = (d, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
const ICON = {
  train: I('<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 21l2-4M15 21l-2-4"/><circle cx="9" cy="14" r=".6" fill="currentColor"/><circle cx="15" cy="14" r=".6" fill="currentColor"/>'),
  avion: I('<path d="M10.5 21l1.5-1 1.5 1v-2.5L12 17v-5l8 3v-2l-8-5V4.5a1.5 1.5 0 0 0-3 0V8l-8 5v2l8-3v5l-1.5 1.5z" transform="translate(1.5 0)"/>'),
  bus: I('<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 10h16M7 21v-3M17 21v-3"/><circle cx="8" cy="14" r=".6" fill="currentColor"/><circle cx="16" cy="14" r=".6" fill="currentColor"/>'),
  voiture: I('<path d="M5 16V12l2-5h10l2 5v4"/><rect x="3" y="12" width="18" height="5" rx="2"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/>'),
  bed: I('<path d="M3 18V7M3 14h18v4M21 14v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11" r="2"/>'),
  alert: I('<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4"/><circle cx="12" cy="17" r=".7" fill="currentColor"/>'),
  check: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  info: I('<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.8" r=".7" fill="currentColor"/>'),
  mic: I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  minus: I('<path d="M5 12h14"/>'),
  back: I('<path d="M15 5l-7 7 7 7"/>'),
  gear: I('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'),
  link: I('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  bell: I('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
  spark: I('<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>'),
  x: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  lock: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  sun: I('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>'),
  walk: I('<circle cx="13" cy="4.5" r="2"/><path d="M9 21l3-6-2-3 1-5 4 3 3 1M12 15l3 6M11 7l-3 2-1 4"/>'),
  home: I('<path d="M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6"/>'),
  copy: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
  route: I('<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>'),
  share: I('<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>'),
  ticket: I('<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 0 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6H3z"/><path d="M14 6v12" stroke-dasharray="2 2"/>'),
}
const modeIcon = (m) => ICON[m] || ICON.route

/* ---------- État ---------- */
const DEFAULT = () => ({ v: 1, onboarded: false, households: [], activeHh: null, prefs: { pace: 'equilibre', priority: 'confort', modes: { train: true, avion: true, bus: true, voiture: false } }, homeCity: 'paris', trips: [], tips: {}, custom: {} })
let S = load()
restoreCustomCities()
const R = { view: S.onboarded ? 'home' : 'onboard', tripId: null, tab: 'frise', sheet: null, ob: 0, draft: '', pendingCreate: null, openWhy: {}, openOffers: {}, dayIdx: null, open: {}, undo: null }
let editHh = null

function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return Object.assign(DEFAULT(), JSON.parse(raw)) } catch (e) {}
  return DEFAULT()
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) {} if (typeof cloudTouch === 'function') cloudTouch() }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const trip = () => S.trips.find((t) => t.id === R.tripId)
const hhOf = (t) => S.households.find((h) => h.id === (t && t.hhId)) || S.households.find((h) => h.id === S.activeHh) || S.households[0] || { id: 'tmp', name: 'Moi', adults: 1, children: [] }
// Ville de départ d'un foyer : la sienne, sinon la ville habituelle.
const homeOf = (hh) => (hh && CITIES[hh.home] ? hh.home : CITIES[S.homeCity] ? S.homeCity : 'paris')
const issuesOf = (t) => checkTrip(t, hhOf(t), S.prefs, t.ignored || [])
const worst = (list) => (list.some((x) => x.level === 'bad') ? 'bad' : list.some((x) => x.level === 'warn') ? 'warn' : 'ok')
function toast(msg) {
  const el = document.getElementById('toast')
  el.textContent = msg; el.classList.add('on')
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600)
}
// Toute modification d'un voyage peut être annulée d'un geste (les vraies offres trouvées reviennent avec).
const UNDOABLE = new Set(['fix', 'ignore', 'flex', 'choose', 'nights', 'tier', 'pick-leg', 'move-stop', 'rm-stop', 'add-stop', 'del-trip', 'live-pick-leg', 'live-pick-stay', 'hh-use', 'door-pick', 'faster'])
const snap = () => { const t = trip(); return t ? { id: t.id, json: JSON.stringify(t) } : null }
function offerUndo(before) {
  if (!before) return
  const now = S.trips.find((x) => x.id === before.id); if (now && JSON.stringify(now) === before.json) return
  R.undo = before
  const el = document.getElementById('toast'); if (!el.classList.contains('on')) toast(now ? 'Voyage modifié.' : 'Voyage supprimé.')
  if (!el.querySelector('button')) { const b = document.createElement('button'); b.type = 'button'; b.dataset.undo = '1'; b.textContent = 'Annuler'; el.append(' ', b) }
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 7000)
}
function undo() {
  const u = R.undo; if (!u) return
  R.undo = null
  const old = JSON.parse(u.json), i = S.trips.findIndex((x) => x.id === u.id)
  if (i >= 0) S.trips[i] = old; else S.trips.push(old)
  R.view = 'trip'; R.tripId = old.id; R.sheet = null; save(); render(); toast('Modification annulée.')
}
document.getElementById('toast').addEventListener('click', (e) => { if (e.target.dataset.undo) undo() })

/* ---------- Rendu principal ---------- */
const root = document.getElementById('app')
function render() {
  let html = ''
  if (R.view === 'onboard') html = viewOnboard()
  else if (R.view === 'trip' && trip()) html = viewTrip()
  else if (R.view === 'settings') html = viewSettings()
  else { R.view = 'home'; html = viewHome() }
  root.innerHTML = html + (R.sheet ? viewSheet() : '')
  afterRender()
}
function afterRender() {
  document.querySelectorAll('.wheel').forEach(initWheel)
  const inp = document.getElementById('describe')
  if (inp && R.focusDescribe) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); R.focusDescribe = false }
  const fr = document.querySelector('.frise-scroll')
  if (fr && R.friseScroll != null) fr.scrollLeft = R.friseScroll
}

/* ---------- Foyer : éditeur (première ouverture et pastilles) ---------- */
function hhEditor(hh) {
  const av = []
  for (let i = 0; i < hh.adults; i++) av.push(`<div class="av adult"><div class="face">${ICON.sun.replace('ic ', 'ic face-ic ')}</div><span>Adulte</span>${hh.adults > 1 ? `<button class="av-x" data-act="hh-rm-adult" aria-label="Retirer un adulte">${ICON.x}</button>` : ''}</div>`)
  hh.children.forEach((c) => av.push(`<div class="av kid ${c.age < 2 ? 'baby' : ''}">
      <div class="wheel" data-kid="${c.id}" data-age="${c.age}" role="listbox" aria-label="Âge de l'enfant">
        ${Array.from({ length: 18 }, (_, a) => `<div class="w-row" data-age="${a}">${a < 2 ? (a === 0 ? '< 1' : '1') : a}</div>`).join('')}
      </div>
      <div class="w-btns"><button data-act="kid-age" data-id="${c.id}" data-d="-1" aria-label="Plus jeune">${ICON.minus}</button><button data-act="kid-age" data-id="${c.id}" data-d="1" aria-label="Plus âgé">${ICON.plus}</button></div>
      <span>${c.age < 2 ? 'Bébé' : 'Enfant'} · ${c.age < 1 ? 'moins d\'1 an' : c.age + ' an' + (c.age > 1 ? 's' : '')}</span>
      <button class="av-x" data-act="hh-rm-kid" data-id="${c.id}" aria-label="Retirer">${ICON.x}</button></div>`))
  return `<div class="hh-ed">
    <div class="avatars">${av.join('')}</div>
    <div class="add-row">
      <button class="chip-btn" data-act="hh-add" data-k="adult">${ICON.plus} Adulte</button>
      <button class="chip-btn" data-act="hh-add" data-k="kid">${ICON.plus} Enfant</button>
      <button class="chip-btn" data-act="hh-add" data-k="baby">${ICON.plus} Bébé</button>
    </div>
    <p class="hint">Faites tourner la roulette pour l'âge exact : il change les tarifs (train, avion), le lit bébé et les durées de trajet raisonnables.</p>
    <label class="field"><span>Nom de ce foyer</span><input id="hh-name" value="${esc(hh.name)}" maxlength="30" data-input="hh-name"></label>
    ${cityPick('hh-home', homeOf(hh), 'Ville de départ de ce foyer (partout dans le monde)')}
    <label class="field"><span>Adresse de départ (facultatif)</span><input id="hh-addr" value="${esc(hh.addr || '')}" maxlength="160" autocomplete="off" data-input="hh-addr" placeholder="12 rue des Lilas"></label>
    <p class="hint">Avec l'adresse, Wayline calcule les liaisons depuis votre porte. Elle n'est envoyée que si vous cherchez une liaison, et jamais dans un lien de partage.</p>
  </div>`
}
function suggestName(hh) { return hh.children.length ? 'Ma famille' : hh.adults === 1 ? 'Moi' : hh.adults === 2 ? 'À deux' : 'Entre amis' }
function initWheel(w) {
  const rowH = 36, age = Number(w.dataset.age)
  w.scrollTop = age * rowH
  w.querySelectorAll('.w-row').forEach((r) => r.classList.toggle('sel', Number(r.dataset.age) === age))
  let t
  w.addEventListener('scroll', () => {
    clearTimeout(t)
    const a = Math.max(0, Math.min(17, Math.round(w.scrollTop / rowH)))
    w.querySelectorAll('.w-row').forEach((r) => r.classList.toggle('sel', Number(r.dataset.age) === a))
    t = setTimeout(() => { const kid = editHh && editHh.children.find((c) => c.id === w.dataset.kid); if (kid && kid.age !== a) { kid.age = a; render() } }, 160)
  }, { passive: true })
}

/* ---------- Première ouverture ---------- */
function viewOnboard() {
  if (!editHh) editHh = S.households[0] ? clone(S.households[0]) : { id: uid(), name: 'Ma famille', adults: 2, children: [], home: S.homeCity }
  const dots = `<div class="dots"><i class="${R.ob === 0 ? 'on' : ''}"></i><i class="${R.ob === 1 ? 'on' : ''}"></i></div>`
  if (R.ob === 0) return `<main class="onboard">
    <div class="ob-top"><div class="brand">${logo()}<b>Wayline</b></div><button class="link" data-act="ob-skip">Plus tard</button></div>
    <h1>Qui voyage avec vous&nbsp;?</h1>
    <p class="lead">C'est la seule chose à savoir pour afficher le vrai prix et un itinéraire adapté. Moins d'une minute, modifiable à tout moment.</p>
    ${hhEditor(editHh)}
    <div class="ob-foot">${dots}<button class="btn primary big" data-act="ob-next">Continuer</button></div>
  </main>`
  const p = S.prefs
  const seg = (k, opts) => `<div class="seg" role="radiogroup">${opts.map(([v, l, s]) => `<button role="radio" aria-checked="${p[k] === v}" class="${p[k] === v ? 'on' : ''}" data-act="pref" data-k="${k}" data-v="${v}"><b>${l}</b>${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`
  return `<main class="onboard">
    <div class="ob-top"><button class="icon-btn" data-act="ob-prev" aria-label="Retour">${ICON.back}</button><button class="link" data-act="ob-done">Passer</button></div>
    <h1>Trois réglages, pas plus</h1>
    <p class="lead">Le reste, Wayline l'apprend avec vous.</p>
    <h3>Rythme</h3>${seg('pace', [['tranquille', 'Tranquille', 'peu d\'étapes'], ['equilibre', 'Équilibré', ''], ['intense', 'Intense', 'tout voir']])}
    <h3>Ce qui compte le plus</h3>${seg('priority', [['prix', 'Le prix', ''], ['temps', 'Le temps', ''], ['confort', 'Le confort', '']])}
    <h3>Transports acceptés</h3>
    <div class="modes">${Object.keys(MODES).map((m) => `<button class="mode-tg ${p.modes[m] ? 'on' : ''}" data-act="mode" data-m="${m}" aria-pressed="${!!p.modes[m]}">${modeIcon(m)}<span>${MODES[m].label}</span></button>`).join('')}</div>
    <div class="ob-foot">${dots}<button class="btn primary big" data-act="ob-done">C'est parti</button></div>
  </main>`
}
function logo() { return `<svg class="logo" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="11" fill="var(--brand)"/><path d="M7 25c5 0 5-9 10-9s5 9 10 9 4-5 6-7" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/><circle cx="7" cy="25" r="2.6" fill="var(--sun)"/><circle cx="33" cy="18" r="2.6" fill="var(--sun)"/></svg>` }

/* ---------- Accueil ---------- */
const EXAMPLES = ['Rome, Florence puis Venise, 10 jours fin juillet, départ Paris', 'Séoul, Gyeongju puis Busan, 12 jours en mai, départ Paris', 'Lisbonne, Porto puis Madrid, 10 jours en avril, départ Lyon', 'New York, Washington et Boston, 2 semaines en août', 'Hanoï, Hội An puis Hô Chi Minh-Ville, 3 semaines en février', 'Barcelone et Valence, 4 jours en mai, depuis Toulouse']
// Phrase comprise + corrections faites d'un geste sur les puces (nuits par ville, date de départ).
function draftParse(text) {
  const home = homeOf(draftHh(text)); let p = parseTrip(text, null, { home }); const sig = [p.origin, ...p.stops].join('>')
  if (!R.adj || R.adj.sig !== sig) R.adj = { sig, nights: {}, start: null, origin: null }
  if (R.adj.origin && CITIES[R.adj.origin]) p = parseTrip(text, null, { home, origin: R.adj.origin }) // départ choisi à la main : il n'est plus compté comme étape
  p.stops.forEach((_, i) => { if (R.adj.nights[i]) { p.nights[i] = R.adj.nights[i]; p.explicit[i] = true } })
  if (R.adj.start) { p.start = R.adj.start; p.dateGuessed = false; p.dateLabel = null }
  if (R.adj.origin && CITIES[R.adj.origin]) p.origin = R.adj.origin
  p.group = groupInText(text)
  p.adjusted = !!(R.adj.start || R.adj.origin || Object.keys(R.adj.nights).length)
  return p
}
function previewChips(text) {
  if (!text.trim()) return ''
  const p = draftParse(text), hh = draftHh(text), origin = p.origin || homeOf(hh)
  const look = candidates(text).map((c) => ({ c, st: GEO.state[normCity(c)] })).filter((x) => x.st === 'pending' || x.st === 'miss' || x.st === 'offline')
  const lookHtml = look.map((x) => `<span class="pchip soft">${x.st === 'pending' ? `Recherche de « ${esc(x.c)} »…` : x.st === 'offline' ? `« ${esc(x.c)} » : recherche impossible hors ligne` : `« ${esc(x.c)} » introuvable`}</span>`).join('')
  const idea = !p.stops.length && typeof ideasHtml === 'function' ? ideasHtml(text) : ''
  if (idea) return `<div class="parse">${idea}</div>`
  if (!p.stops.length) return look.length ? `<div class="parse">${lookHtml}</div>` : `<div class="parse empty">${ICON.info} Citez au moins une ville, partout dans le monde (par exemple : « Séoul puis Busan, 10 jours en mai »).</div>`
  const tot = p.nights.reduce((a, b) => a + b, 0)
  return `<div class="parse">
    <p class="parse-h">Wayline a compris <small>· touchez pour corriger</small></p>
    <button class="pchip ${p.origin ? '' : 'soft'}" data-act="sheet" data-s="origin" aria-label="Changer la ville de départ">${ICON.route} depuis ${esc(CITIES[origin].n)}${p.roundTrip ? ', aller-retour' : ', aller simple'} <u>changer</u></button>
    ${hh.id !== hhOf(null).id ? `<span class="pchip">${ICON.check} Foyer : ${esc(hh.name)}</span>` : ''}
    ${p.stops.map((k, i) => `<span class="pchip stop">${esc(CITIES[k].n)}<button class="pc-b" data-act="adj-n" data-i="${i}" data-d="-1" ${p.nights[i] <= 1 ? 'disabled' : ''} aria-label="Une nuit de moins à ${esc(CITIES[k].n)}">${ICON.minus}</button><b>${p.nights[i]} nuit${p.nights[i] > 1 ? 's' : ''}</b><button class="pc-b" data-act="adj-n" data-i="${i}" data-d="1" aria-label="Une nuit de plus à ${esc(CITIES[k].n)}">${ICON.plus}</button></span>`).join('')}
    <label class="pchip date ${p.dateGuessed ? 'soft' : ''}">${p.dateGuessed ? 'Date à préciser' : p.dateLabel ? 'Départ (' + esc(p.dateLabel) + ')' : 'Départ'} <input type="date" value="${p.start}" data-change="adj-start" aria-label="Date de départ"></label>
    <span class="pchip soft">${tot} nuit${tot > 1 ? 's' : ''} · retour ${fmtDay(addDays(p.start, tot))}</span>${p.budget ? `<span class="pchip">Budget ${euro(budgetOf(p, hh))}${p.budget.each ? ' (' + euro(p.budget.v) + '/pers.)' : ''}</span>` : ''}${groupChip(p.group, hh)}${lookHtml}
  </div>`
}
// « 2 adultes et 3 enfants » dans la phrase alors que le foyer actif est différent : on le signale au lieu de l'ignorer.
function groupInText(text) {
  const t = ' ' + norm(text).replace(/[^a-z0-9]+/g, ' ') + ' ', n = (re) => { const m = re.exec(t); return m ? (/^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]]) || null : null }
  const a = n(/ (\d+|[a-z]+) adultes? /), k = n(/ (\d+|[a-z]+) enfants? /)
  return a || k ? { a, k } : null
}
function groupChip(g, hh) {
  if (!g) return ''
  const c = hhCounts(hh); if ((!g.a || g.a === c.adults) && (!g.k || g.k === c.kids.length)) return ''
  return `<button class="pchip warn" data-act="sheet" data-s="hh-active">${ICON.alert} « ${esc(hh.name)} » compte ${esc(hhLabel(hh))} : changer de foyer</button>`
}
const budgetOf = (p, hh) => (p.budget ? p.budget.v * (p.budget.each ? Math.max(1, hhCounts(hh).total) : 1) : null)
function budgetHtml(t) {
  if (!t.budget) return ''
  const k = knownPrice(t), left = t.budget - k.sum, over = left < 0
  const msg = !k.n ? `Budget ${euro(t.budget)}` : over ? `Budget ${euro(t.budget)} dépassé de ${euro(-left)}` : k.done ? `Budget ${euro(t.budget)} : reste ${euro(left)} pour les repas et les activités` : `${euro(k.sum)} sur ${euro(t.budget)}, ${k.all - k.n} prix à trouver`
  return `<div class="budget ${over ? 'bad' : ''}"><div class="prog"><div style="width:${Math.min(100, (k.sum / t.budget) * 100)}%"></div></div><small>${msg}</small></div>`
}
function viewHome() {
  const hh = hhOf(null)
  const trips = S.trips.slice().sort((a, b) => b.created - a.created)
  return `<main class="home">
    <header class="top"><div class="brand">${logo()}<b>Wayline</b><span class="beta">V${VERSION} · bêta</span></div><div class="top-a">${typeof cloudPill === 'function' ? cloudPill() : ''}<button class="icon-btn" data-act="go-settings" aria-label="Réglages">${ICON.gear}</button></div></header>
    <section class="hero">
      <button class="hh-pill" data-act="sheet" data-s="hh-active">${hhPills(hh)}<span class="pill-edit">Changer</span></button>
      <h1>Où allez-vous&nbsp;?</h1>
      <div class="describe">
        <textarea id="describe" rows="2" placeholder="Lisbonne, Porto puis Madrid, 10 jours en avril, départ Lyon" data-input="draft">${esc(R.draft)}</textarea>
        <button class="mic" data-act="mic" aria-label="Dicter">${ICON.mic}</button>
      </div>
      <div id="preview">${previewChips(R.draft)}</div>
      <button class="btn primary big wide" data-act="create" ${R.draft.trim() ? '' : 'disabled'}>${ICON.spark} Construire mon voyage</button>
      <div class="examples">${EXAMPLES.map((e) => `<button class="ex" data-act="example" data-v="${esc(e)}">${esc(e)}</button>`).join('')}</div>
    </section>
    ${typeof newsHtml === 'function' ? newsHtml(null) : ''}<section class="trips">
      <h2>Mes voyages</h2>
      ${trips.length ? trips.map(tripCard).join('') : `<div class="empty-card"><p>Aucun voyage pour l'instant. Décrivez-en un ci-dessus, ou ouvrez l'exemple pour voir la frise et le moteur de cohérence en action.</p><button class="btn" data-act="demo">Ouvrir le voyage exemple (Italie en famille)</button></div>`}
    </section>
    <p class="foot-note">${ICON.info} ${typeof liveReady === 'function' && liveReady() ? 'Wayline cherche les vraies offres (horaires, prix, logements disponibles) : confirmez toujours sur le site du vendeur avant de payer.' : 'Activez les recherches réelles (Réglages) pour obtenir les vrais horaires et prix.'} ${typeof cloudOn === 'function' && cloudOn() ? 'Vos voyages sont synchronisés avec votre dépôt GitHub privé.' : 'Vos voyages restent sur cet appareil (synchronisation possible dans Réglages).'}</p>
  </main>`
}
function hhPills(hh) {
  const c = hhCounts(hh)
  const kids = hh.children.map((k) => (k.age < 2 ? 'bébé' : k.age + ' ans'))
  return `<span class="pills" aria-hidden="true">${Array.from({ length: c.adults }, () => `<i class="p-ad"></i>`).join('')}${hh.children.map((k) => `<i class="p-kid ${k.age < 2 ? 'baby' : ''}"></i>`).join('')}</span><span class="pill-name">${esc(hh.name)}<small>${c.adults} adulte${c.adults > 1 ? 's' : ''}${kids.length ? ' · ' + (kids.length > 1 ? kids.length + ' enfants (' + kids.join(', ') + ')' : '1 enfant (' + kids[0] + ')') : ''}</small></span>`
}
function tripCard(t) {
  const hh = hhOf(t), iss = issuesOf(t), w = worst(iss), tot = totals(t), s = sched(t), days = s.end || 1
  const bar = t.stops.map((st, i) => `<i style="flex:${st.nights};background:${cityColor(st.city)}" title="${esc(CITIES[st.city].n)}"></i>`).join('')
  const nb = iss.filter((x) => x.level !== 'info').length
  return `<button class="trip-card" data-act="open-trip" data-id="${t.id}">
    <div class="tc-head"><b>${esc(tripTitle(t))}</b><span class="status ${w}">${w === 'ok' ? ICON.check + ' Tout s\'enchaîne' : ICON.alert + ' ' + nb + ' à vérifier'}</span></div>
    <div class="tc-bar">${bar}</div>
    <div class="tc-meta">${fmtShort(t.start)} → ${fmtShort(tripEnd(t))} · ${days} nuits · ${esc(hh.name)}${knownPrice(t).done ? ` · <b>${euro(knownPrice(t).sum)}</b>` : ''}</div>
  </button>`
}
/* ---------- Prix : seuls les vrais prix s'affichent en euros (décision bêta : pas d'estimations) ---------- */
const isReal = (x) => !!(x && x.real && !x.noPrice)
function knownPrice(t) {
  let sum = 0, n = 0, all = 0
  const paid = (x) => x.booked && x.paid > 0 // prix réellement payé, saisi après la réservation
  t.legs.forEach((l) => { if (l.opt && paid(l)) { all++; n++; sum += l.paid; return } if (!l.opt || l.from === l.to || l.opt.mode === 'voiture' || (l.booked && !isReal(l.opt))) return; all++; if (isReal(l.opt)) { sum += l.opt.price; n++ } })
  t.stops.forEach((st) => { if (st.stay && paid(st.stay)) { all++; n++; sum += st.stay.paid; return } if (!st.stay || (st.stay.booked && !isReal(st.stay))) return; all++; if (isReal(st.stay)) { sum += st.stay.total; n++ } })
  return { sum, n, all, done: all > 0 && n === all }
}
const LVL_T = 'Niveau de prix comparé au choix le moins cher. Le vrai prix s\'affiche après la recherche des offres.'
function level(p, ref) {
  const r = p / Math.max(1, ref), k = r < 1.1 ? 1 : r < 1.35 ? 2 : r < 1.8 ? 3 : 4 // ref = le moins cher
  return `<span class="lvl" title="${LVL_T}" aria-label="Prix ${['bas', 'moyen', 'élevé', 'très élevé'][k - 1]}">${'€'.repeat(k)}<i>${'€'.repeat(4 - k)}</i></span>`
}
const priceTxt = (x, p, ref) => (isReal(x) ? euro(p) : ref ? level(p, ref) : '<span class="lvl-q">prix à chercher</span>')
function totalTxt(t, hh) {
  const k = knownPrice(t), c = hhCounts(hh)
  if (k.done) return { b: euro(k.sum), s: `transports et logements · ${euro(k.sum / Math.max(1, c.total))}/pers.` }
  if (k.n) return { b: euro(k.sum) + ' +', s: `${k.n}/${k.all} prix réels · ${k.all - k.n} à chercher` }
  return { b: 'À chercher', s: `${k.all} prix réel${k.all > 1 ? 's' : ''} à trouver` }
}
const noAmount = (label) => String(label).replace(/ \((?:[+−±]\s?)?[\d\s  ]+ €\)/g, '')
function cityColor(k) { const h = hash(k) % 360; return `hsl(${h} 55% var(--block-l))` }

/* ---------- Voyage ---------- */
function viewTrip() {
  const t = trip(), hh = hhOf(t), tot = totals(t), iss = issuesOf(t), w = worst(iss), tt = totalTxt(t, hh)
  const tabs = [['frise', 'Frise'], ['scenarios', 'Choix'], ['panier', 'Réserver'], ['jour', 'Jour J']]
  let body = ''
  if (R.tab === 'scenarios') body = tabScenarios(t, hh)
  else if (R.tab === 'panier') body = tabCart(t, hh)
  else if (R.tab === 'jour') body = tabToday(t, hh)
  else body = tabFrise(t, hh, iss)
  return `<main class="tripv">
    <header class="t-top">
      <button class="icon-btn" data-act="home" aria-label="Mes voyages">${ICON.back}</button>
      <div class="t-title"><b>${esc(tripTitle(t))}</b><small>${fmtDay(t.start)} → ${fmtDay(tripEnd(t))} · depuis ${esc(CITIES[t.origin].n)}</small></div>
      <div class="top-a"><button class="icon-btn" data-act="share" aria-label="Partager ce voyage">${ICON.share}</button><button class="icon-btn" data-act="sheet" data-s="trip-set" aria-label="Paramètres du voyage">${ICON.gear}</button></div>
    </header>
    <div class="t-sum">
      <button class="hh-pill small" data-act="sheet" data-s="hh-trip" aria-label="Changer de foyer pour ce voyage">${hhPills(hh)}<span class="pill-edit">Changer</span></button>
      <div class="kpis">
        <div><b>${tt.b}</b><small>${tt.s}</small></div>
        <div><b>${fmtDur(tot.travel)}</b><small>de transport, porte à porte</small></div>
        <div><b>${sched(t).end} nuit${sched(t).end > 1 ? 's' : ''}</b><small>${t.stops.length} étape${t.stops.length > 1 ? 's' : ''}</small></div>
      </div>
      ${budgetHtml(t)}
      ${typeof gainHtml === 'function' ? gainHtml(t, hh) : ''}
    </div>
    <nav class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${R.tab === k}" class="${R.tab === k ? 'on' : ''}" data-act="tab" data-k="${k}">${l}${k === 'frise' && w !== 'ok' ? `<i class="dot ${w}"></i>` : ''}</button>`).join('')}</nav>
    ${typeof newsHtml === 'function' ? newsHtml(t) : ''}${typeof liveBanner === 'function' ? liveBanner(t) : ''}${iss.filter((x) => x.slow).map(issueHtml).join('')}
    <section class="t-body">${body}</section>
  </main>`
}

const pendingCount = (t) => (typeof pending === 'function' ? pending(t).n : 0)
function levelOf(iss, t, i) { const l = iss.filter((x) => x.where.t === t && x.where.i === i && x.level !== 'info'); return l.length ? worst(l) : 'ok' }
function tabFrise(t, hh, iss) {
  const nbBad = iss.filter((x) => x.level === 'bad').length, nbWarn = iss.filter((x) => x.level === 'warn').length
  const banner = nbBad ? `<div class="banner bad">${ICON.alert}<div><b>${nbBad} conflit${nbBad > 1 ? 's' : ''}${nbWarn ? ` et ${nbWarn} point${nbWarn > 1 ? 's' : ''} d'attention` : ''}</b><small>Touchez un point rouge ou une alerte ci-dessous : la correction est proposée.</small></div></div>`
    : nbWarn ? `<div class="banner warn">${ICON.alert}<div><b>Tout s'enchaîne, ${nbWarn} point${nbWarn > 1 ? 's' : ''} d'attention</b><small>Rien de bloquant, mais à regarder.</small></div></div>`
      : pendingCount(t) ? `<div class="banner ok">${ICON.check}<div><b>Itinéraire cohérent, à confirmer</b><small>Nuits couvertes et trajets plausibles. Les vrais horaires arrivent avec la recherche des offres.</small></div></div>`
        : `<div class="banner ok">${ICON.check}<div><b>Tout s'enchaîne</b><small>Nuits couvertes et vrais horaires compatibles.</small></div></div>`
  const demoTip = t.demo && !S.tips.demo ? `<div class="tip">${ICON.lock}<span>Le logement de Venise est déjà réservé. Étirez Florence d'une nuit avec la poignée <b>⟷</b> pour voir le moteur réagir.</span><button class="icon-btn sm" data-act="tip-ok" data-k="demo" aria-label="Compris">${ICON.x}</button></div>` : ''
  const tip = !S.tips.stretch ? `<div class="tip">${ICON.spark}<span>Étirez une étape avec la poignée <b>⟷</b> à droite de son bloc pour ajouter ou retirer une nuit. La frise recalcule tout.</span><button class="icon-btn sm" data-act="tip-ok" aria-label="Compris">${ICON.x}</button></div>` : ''
  const ask = iss.filter((x) => x.key.startsWith('home-')) // la question qui change tout le voyage passe en premier
  const shown = iss.filter((x) => !ask.includes(x) && !x.slow) // un trajet trop long est signalé en haut de chaque onglet
  return `${ask.map(issueHtml).join('')}${banner}${demoTip || tip}
    <div class="frise-wrap">${friseHtml(t, hh, iss)}</div>
    <div class="legend"><span><i class="lg ok"></i>tout s'enchaîne</span><span><i class="lg warn"></i>attention</span><span><i class="lg bad"></i>conflit</span><span>${ICON.lock} réservé</span></div>
    ${typeof doorListHtml === 'function' ? doorListHtml(t) : ''}
    ${typeof railHtml === 'function' ? railHtml(t) : ''}
    ${typeof calHtml === 'function' ? calHtml(t, hh) : ''}
    <div class="issues">${shown.map(issueHtml).join('')}</div>
    <button class="btn wide" data-act="sheet" data-s="addstop">${ICON.plus} Ajouter une étape</button>`
}
function friseHtml(t, hh, iss) {
  const s = sched(t), days = s.end + 1, W = DAY_W, width = days * W
  const head = Array.from({ length: days }, (_, d) => { const iso = addDays(t.start, d), dt = toDate(iso); return `<div class="dh ${dt.getUTCDay() % 6 === 0 ? 'we' : ''}" style="left:${d * W}px;width:${W}px"><small>${DAYS_SHORT[dt.getUTCDay()]}</small><b>${dt.getUTCDate()}</b></div>` }).join('')
  const blocks = t.stops.map((st, i) => {
    const lv = levelOf(iss, 'stop', i), left = s.offs[i] * W, w = st.nights * W
    return `<div class="blk lv-${lv}" style="left:${left}px;width:${w}px;--c:${cityColor(st.city)}" data-act="sheet" data-s="stop" data-i="${i}">
      <b>${esc(CITIES[st.city].n)}</b><small>${st.nights} nuit${st.nights > 1 ? 's' : ''}</small>
      <span class="grip" data-grip="${i}" aria-label="Étirer ${esc(CITIES[st.city].n)}" title="Étirer">⟷</span></div>`
  }).join('')
  const legs = t.legs.map((l, i) => {
    if (l.from === l.to) return ''
    const lv = levelOf(iss, 'leg', i), x = (i < t.stops.length ? s.offs[i] : s.end) * W + (i === 0 ? 14 : 0)
    const o = l.opt
    return `<button class="leg lv-${lv}" style="left:${x}px" data-act="sheet" data-s="leg" data-i="${i}" aria-label="Trajet ${esc(CITIES[l.from].n)} vers ${esc(CITIES[l.to].n)}">
      ${o ? optIcon(o) : ICON.alert}${l.booked ? `<i class="lk">${ICON.lock}</i>` : ''}<small>${o ? fmtTime(o.dep) : '?'}</small></button>`
  }).join('')
  const stays = t.stops.map((st, i) => {
    const e = expectedStay(t, i), lv = levelOf(iss, 'stay', i)
    const want = lv === 'ok' && st.stay ? '' : `<div class="want" style="left:${diffDays(t.start, e.from) * W}px;width:${Math.max(0, e.nights) * W}px"></div>`
    if (!st.stay) return want + `<button class="stay lv-bad empty" style="left:${diffDays(t.start, e.from) * W + 4}px;width:${Math.max(1, e.nights) * W - 8}px" data-act="sheet" data-s="stop" data-i="${i}">${ICON.bed}<span>Aucun logement</span></button>`
    const left = diffDays(t.start, st.stay.from) * W
    return want + `<button class="stay lv-${lv}" style="left:${left + 4}px;width:${Math.max(1, st.stay.nights) * W - 8}px" data-act="sheet" data-s="stay" data-i="${i}">${st.stay.booked ? ICON.lock : ICON.bed}<span>${esc(st.stay.name)}</span></button>`
  }).join('')
  return `<div class="frise-scroll"><div class="frise" id="frise" style="width:${width + 24}px">
    <div class="f-days">${head}</div>
    <div class="f-stops">${blocks}</div>
    <div class="f-legs">${legs}</div>
    <div class="f-stays">${stays}</div>
  </div></div>`
}
function issueHtml(x) {
  const open = R.openWhy[x.key]
  return `<div class="issue ${x.level}">
    <div class="is-h">${x.level === 'info' ? ICON.info : ICON.alert}<b>${esc(x.title)}</b></div>
    <p class="why">${esc(noAmount(x.why))}</p>
    ${x.fixes.length ? `<div class="fixes">${x.fixes.map((f, k) => `<button class="btn fix ${k === 0 ? 'primary' : ''}" data-act="fix" data-key="${esc(x.key)}" data-k="${k}">${esc(noAmount(f.label))}</button>`).join('')}</div>` : ''}
    ${x.slow && typeof fasterBtn === 'function' ? fasterBtn(x) : ''}
    ${x.level !== 'info' ? `<button class="link sm" data-act="ignore" data-key="${esc(x.key)}">Garder ainsi</button>` : ''}
  </div>`
}

/* ---------- Scénarios ---------- */
function tabScenarios(t, hh) {
  const list = scenarios(t, hh, S.prefs), c = hhCounts(hh)
  // Le scénario en cours est le voyage lui-même : il garde ses vraies offres (sinon il serait recalculé en estimations).
  list.forEach((s) => { if (s.key === t.strategy) { const iss = issuesOf(t); Object.assign(s, { trip: t, tot: totals(t), issues: iss, bad: iss.filter((x) => x.level === 'bad').length, warn: iss.filter((x) => x.level === 'warn').length }) } })
  // Deux scénarios qui retiennent les mêmes offres n'en font qu'un : on le dit, au lieu de proposer un faux choix.
  const sig = (s) => s.trip.legs.map((l) => (l.opt ? l.opt.key : '')).concat(s.trip.stops.map((st) => (st.stay && st.stay.real ? st.stay.name : '?' + s.key))).join('|')
  for (const s of list.slice().sort((a, b) => (b.key === t.strategy) - (a.key === t.strategy))) {
    if (!list.includes(s)) continue
    list.filter((o) => o !== s && sig(o) === sig(s)).forEach((o) => { (s.also = s.also || []).push(o.title.toLowerCase()); list.splice(list.indexOf(o), 1) })
  }
  recommend(list)
  const stays = (s) => s.trip.stops.map((x) => x.stay).filter(Boolean), sumOf = (s) => stays(s).reduce((a, x) => a + x.total, 0), rated = list.some((s) => stayScore(s.trip)), realStays = list.every((s) => stays(s).length && stays(s).every((x) => x.real && !x.noPrice))
  const sameLegs = list.length > 1 && list.every((s) => s.trip.legs.every((l, i) => (l.opt || {}).key === (list[0].trip.legs[i].opt || {}).key))
  const pr = { prix: 'le prix', temps: 'le temps', confort: 'le confort' }[S.prefs.priority]
  const avg = Math.min(...list.map((s) => s.tot.price)), allReal = list.every((s) => knownPrice(s.trip).done)
  const someReal = list.some((s) => knownPrice(s.trip).done) // jamais un vrai prix en face d'une estimation
  const money = (s) => (knownPrice(s.trip).done ? euro(knownPrice(s.trip).sum) : someReal ? '<span class="lvl-q">à chercher</span>' : level(s.tot.price, avg))
  const none = !list.some((s) => s.recommended)
  const cmp = `<table class="cmp"><thead><tr><th></th>${list.map((s) => `<th scope="col"><a href="#sc-${s.key}">${s.title}</a>${s.recommended ? `<i class="cmp-rec">${ICON.spark}</i>` : ''}</th>`).join('')}</tr></thead><tbody>
    <tr><th scope="row">Prix</th>${list.map((s) => `<td>${money(s)}</td>`).join('')}</tr>
    ${realStays ? `<tr><th scope="row">dont logement</th>${list.map((s) => `<td>${euro(sumOf(s))}</td>`).join('')}</tr>` : ''}
    ${rated ? `<tr><th scope="row">Note du logement</th>${list.map((s) => `<td>${stayScore(s.trip) ? stayScore(s.trip).toFixed(1).replace('.', ',') + '/10' : '?'}</td>`).join('')}</tr>` : ''}
    <tr><th scope="row">Transport</th>${list.map((s) => `<td>${fmtDur(s.tot.travel)}</td>`).join('')}</tr>
    <tr><th scope="row">Changements</th>${list.map((s) => `<td>${s.tot.changes}</td>`).join('')}</tr>
    <tr><th scope="row">Cohérence</th>${list.map((s) => `<td class="${s.bad ? 'bad' : s.warn ? 'warn' : 'ok'}">${s.bad ? ICON.alert + ' ' + s.bad : s.warn ? ICON.alert + ' ' + s.warn : ICON.check}</td>`).join('')}</tr></tbody></table>`
  return `<p class="lead sm">${['', 'Un itinéraire complet', 'Deux itinéraires complets', 'Trois itinéraires complets'][list.length]} pour <b>${esc(hhLabel(hh))}</b>${list.length > 1 ? ', classés' : ', choisi'} selon votre priorité (${pr}).${allReal ? ' Vrais prix, composés à partir des offres déjà trouvées, pour tout le foyer.' : ' Les € comparent les scénarios entre eux : les vrais prix arrivent avec la recherche des offres.'}</p>
  ${none ? `<div class="banner bad">${ICON.alert}<div><b>Aucun scénario ne s'enchaîne encore</b><small>Wayline ne recommande pas un voyage qui garde un conflit. Corrigez-le sur la frise : la solution est proposée. <button class="link" data-act="tab" data-k="frise">Voir la frise</button></small></div></div>` : ''}
  ${cmp}
  ${sameLegs && allReal ? '<p class="hint">Les trajets sont les mêmes dans tous ces choix : seul le logement change, et avec lui le temps pour le rejoindre.</p>' : ''}
  <div class="cards">${list.map((s) => {
    const cur = t.strategy === s.key
    const segs = s.trip.legs.map((l, i) => (l.opt ? `<span class="seg-m">${optIcon(l.opt)}<small>${fmtDur((doorPlan(s.trip, i) || { total: l.opt.door }).total)}</small></span>` : '')).join('<i class="sep"></i>')
    return `<article class="card ${s.recommended ? 'rec' : ''} ${cur ? 'cur' : ''}" id="sc-${s.key}">
      <div class="c-top"><h3>${s.title}</h3>${s.recommended ? `<span class="badge">${ICON.spark} Recommandé pour vous</span>` : ''}${cur ? '<span class="badge plain">Votre choix actuel</span>' : ''}${s.also ? `<span class="badge plain">Aussi ${s.also.join(' et ')}</span>` : ''}</div>
      <div class="c-price"><b>${money(s)}</b><small>${knownPrice(s.trip).done ? euro(knownPrice(s.trip).sum / Math.max(1, c.total)) + ' par personne' : someReal ? 'ses vrais prix restent à trouver' : 'prix comparé aux autres scénarios'}</small></div>
      <div class="c-kpi"><span><b>${fmtDur(s.tot.travel)}</b> transport</span><span><b>${s.tot.changes}</b> changement${s.tot.changes > 1 ? 's' : ''}</span></div>
      <div class="c-legs">${segs}</div>
      <div class="c-check ${s.bad ? 'bad' : s.warn ? 'warn' : 'ok'}">${s.bad ? ICON.alert + ` ${s.bad} conflit${s.bad > 1 ? 's' : ''} à corriger` : s.warn ? ICON.alert + ` ${s.warn} point${s.warn > 1 ? 's' : ''} d'attention` : ICON.check + ' Tout s\'enchaîne'}</div>
      ${s.bad + s.warn ? `<ul class="c-iss">${s.issues.filter((x) => x.level !== 'info').slice(0, 3).map((x) => `<li class="${x.level}">${esc(x.title)}</li>`).join('')}</ul>` : ''}
      <button class="link sm" data-act="why" data-k="${s.key}">Pourquoi ce choix&nbsp;?</button>
      ${R.openWhy['sc-' + s.key] ? `<p class="why">${esc(s.why)}</p>` : ''}
      <button class="link sm" data-act="offers" data-k="${s.key}" aria-expanded="${!!showOffers(s.key, cur)}">${showOffers(s.key, cur) ? 'Masquer les offres' : `Voir les offres (${cartItems(s.trip, hh).length})`}</button>
      ${showOffers(s.key, cur) ? offersList(s.trip, hh) : ''}
      ${cur ? '' : `<button class="btn ${s.recommended ? 'primary' : ''} wide" data-act="choose" data-k="${s.key}">Choisir ce scénario</button>`}
    </article>`
  }).join('')}</div>
  ${typeof adviceHtml === 'function' ? adviceHtml(t) : ''}
  <p class="foot-note">${ICON.info} Les éléments déjà réservés sont conservés dans chaque scénario.</p>`
}

const showOffers = (k) => !!R.openOffers[k]
function offersList(t, hh) {
  const rows = []
  t.legs.forEach((l, i) => { if (l.opt && l.from !== l.to) rows.push({ x: l.opt, d: l.date, ic: optIcon(l.opt), t: `${CITIES[l.from].n} → ${CITIES[l.to].n}`, s: `${fmtShort(l.date)} · ${fmtTime(l.opt.dep)} → ${fmtTime(l.opt.arrMin)} · ${l.opt.label}`, price: l.opt.price, o: offers(t, hh, 'leg', i), b: l.booked }) })
  t.stops.forEach((st, i) => { if (st.stay) rows.push({ x: st.stay, d: st.stay.from, ic: ICON.bed, t: `${st.stay.name}, ${CITIES[st.city].n}`, s: `${fmtShort(st.stay.from)} → ${fmtShort(addDays(st.stay.from, st.stay.nights))} · ${st.stay.nights} nuit${st.stay.nights > 1 ? 's' : ''}`, price: st.stay.total, o: offers(t, hh, 'stay', i), b: st.stay.booked }) })
  rows.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.ic === ICON.bed ? 1 : -1))
  return `<ul class="offers">${rows.map((r) => `<li><div class="of-h">${r.ic}<div><b>${esc(r.t)}</b><small>${esc(r.s)}</small></div><span>${r.b ? ICON.lock : priceTxt(r.x, r.price)}</span></div><div class="of-a">${offerBtns(r.o)}</div></li>`).join('')}</ul>
    <p class="hint">Pour une offre réelle, le premier lien ouvre directement la page de l'offre. Sinon, les liens ouvrent la recherche, préremplie avec vos villes, dates et voyageurs.</p>`
}

/* ---------- Sécuriser (panier) ---------- */
function cartItems(t, hh) {
  const items = [], peak = (iso) => [6, 7].includes(toDate(iso).getUTCMonth())
  t.legs.forEach((l, i) => {
    if (!l.opt || l.from === l.to) return
    const vol = l.opt.mode === 'avion' ? 3 : l.opt.mode === 'train' ? 2 : l.opt.mode === 'bus' ? 1 : 0
    items.push({ kind: 'leg', i, vol, price: l.opt.price, booked: l.booked, watch: l.watch, canc: l.opt.cancellable, date: l.date,
      title: `${optName(l.opt)} ${CITIES[l.from].n} → ${CITIES[l.to].n}`, sub: `${fmtDay(l.date)} · ${fmtTime(l.opt.dep)} → ${fmtTime(l.opt.arrMin)}${l.opt.arrOff ? ` (+${l.opt.arrOff} j)` : ''} · ${fmtDur(l.opt.dur)} · ${l.opt.label}`,
      hint: l.opt.mode === 'avion' ? 'Les prix des vols bougent le plus vite.' : l.opt.mode === 'train' ? 'Les petits prix train partent tôt.' : l.opt.mode === 'voiture' ? 'Rien à réserver : budget carburant et péages.' : '',
      offers: offers(t, hh, 'leg', i) })
  })
  t.stops.forEach((st, i) => {
    if (!st.stay) return
    const s = st.stay, fam = hhCounts(hh).persons > 2
    items.push({ kind: 'stay', i, vol: (fam ? 2 : 1) + (peak(s.from) ? 1.5 : 0), price: s.total, booked: s.booked, watch: s.watch, canc: s.cancellable, date: s.from,
      title: `${s.name}, ${CITIES[st.city].n}`, sub: `${fmtShort(s.from)} → ${fmtShort(addDays(s.from, s.nights))} · ${s.nights} nuit${s.nights > 1 ? 's' : ''} · ${s.units > 1 ? s.units + ' unités · ' : ''}${isReal(s) ? euro(s.priceNight) + '/nuit' : esc(TIERS[s.tier].long)}`,
      hint: fam && peak(s.from) ? 'Logements familiaux rares en été : à sécuriser en premier.' : fam ? 'Peu de logements pour ce nombre de voyageurs.' : '',
      offers: offers(t, hh, 'stay', i) })
  })
  return items.sort((a, b) => (b.vol + (b.canc ? 0.6 : 0)) - (a.vol + (a.canc ? 0.6 : 0)))
}
// Liens vers les offres réelles, préremplis avec villes, dates et voyageurs du foyer.
function offers(t, hh, kind, i) {
  const item = kind === 'stay' ? t.stops[i].stay : t.legs[i].opt, real = typeof liveOffer === 'function' ? liveOffer(item) : null
  const list = offers0(t, hh, kind, i)
  const two = partOffers(item); if (two.length) return [...two, ...list]
  return real ? [real, ...list.filter((x) => x.url !== real.url)] : list
}
function offers0(t, hh, kind, i) { // liens préremplis : voir js/sources.js
  return kind === 'stay' ? stayLinks(t, hh, i) : legLinks(t, hh, i)
}
const offerBtns = (list, cls = 'sm') => list.map((o, k) => `<a class="btn ${cls} ${k ? 'ghost' : 'offer'}" href="${esc(o.url)}" target="_blank" rel="noopener"${o.why ? ` title="${esc(o.why)}"` : ''}>${ICON.link} ${esc(o.p)}</a>`).join('')
const offerBtnsShort = (list) => { const n = Math.max(1, list.filter((x) => x.part).length), k = list.length - n; return offerBtns(list.slice(0, n)) + (k > 0 ? `<details class="more"><summary>${k} autre${k > 1 ? 's' : ''} site${k > 1 ? 's' : ''}</summary><div class="ci-a">${offerBtns(list.slice(n))}</div></details>` : '') }
function tabCart(t, hh) {
  const items = cartItems(t, hh), done = items.filter((x) => x.booked).length, tt = totalTxt(t, hh), seen = new Set()
  items.forEach((x) => { if (x.hint && seen.has(x.hint)) x.hint = ''; else if (x.hint) seen.add(x.hint) })
  const itemOf = (x) => (x.kind === 'stay' ? t.stops[x.i].stay : t.legs[x.i].opt)
  const iss = issuesOf(t), bad = iss.filter((x) => x.level === 'bad').length
  return `<div class="cart-head">
      <div class="prog"><div style="width:${items.length ? (done / items.length) * 100 : 0}%"></div></div>
      <p><b>${done}/${items.length}</b> éléments réservés · ${tt.b === 'À chercher' ? 'prix à chercher' : 'prix connus : ' + tt.b}</p>
    </div>
    ${bad ? `<div class="banner bad">${ICON.alert}<div><b>Corrigez d'abord ${bad} conflit${bad > 1 ? 's' : ''}</b><small>Réserver maintenant figerait une erreur. <button class="link" data-act="tab" data-k="frise">Voir la frise</button></small></div></div>` : ''}
    <p class="lead sm">Ordre conseillé : ce qui risque de partir ou de monter d'abord, les options annulables en tête.</p>
    <ol class="cart">${items.map((x, n) => `<li class="ci ${x.booked ? 'done' : ''}">
      <div class="ci-n">${x.booked ? ICON.check : n + 1}</div>
      <div class="ci-b">
        <div class="ci-t"><b>${esc(x.title)}</b><span>${x.booked && !isReal(itemOf(x)) ? ICON.lock : priceTxt(itemOf(x), x.price)}</span></div>
        <small>${esc(x.sub)}</small>${x.kind === 'leg' ? partsHtml(itemOf(x)) : ''}
        <div class="tags">${typeof realTag === 'function' && !x.booked ? realTag(x.kind === 'stay' ? t.stops[x.i].stay : t.legs[x.i].opt) : ''}${isReal(itemOf(x)) ? `<span class="tag ${x.canc ? 'ok' : ''}">${esc(cancTxt(itemOf(x), true))}</span>${insTag(itemOf(x))}` : ''}${x.hint ? `<span class="tag soft">${esc(x.hint)}</span>` : ''}</div>
        <div class="ci-a">
          <button class="btn sm ${x.booked || oldPrice(itemOf(x)) ? '' : 'primary'}" data-act="book" data-kind="${x.kind}" data-i="${x.i}">${x.booked ? 'Annuler le marquage' : 'J\'ai réservé'}</button>
          ${x.booked ? `<button class="btn sm" data-act="sheet" data-s="booked" data-kind="${x.kind}" data-i="${x.i}">${itemRef(t, x) ? 'N° ' + esc(itemRef(t, x)) : 'Ajouter le n° de réservation'}</button>` : isReal(itemOf(x)) && typeof canRecheck === 'function' && canRecheck(t, x.kind, x.i) ? `<button class="btn sm ${oldPrice(itemOf(x)) ? 'primary' : ''}" data-act="recheck" data-kind="${x.kind}" data-i="${x.i}">Revérifier le prix</button>` : ''}${detBtn(t, x.kind, x.i)}${followBtn(t, x.kind, x.i)}
        </div>
        ${!x.booked && oldPrice(itemOf(x)) ? '<small class="cost">Prix relevé il y a plus de 48 heures : revérifiez avant de réserver.</small>' : ''}${proofHtml(t, x.kind, x.i, true)}
        <div class="ci-a">${offerBtnsShort(x.offers)}</div>
      </div></li>`).join('')}</ol>
    <div class="legal">${ICON.info}<p>Wayline vous <b>redirige</b> vers les sites : chaque prestation est vendue séparément par le partenaire, ce n'est pas un forfait touristique. Marquez « J'ai réservé » une fois la réservation faite : l'élément est verrouillé sur la frise et le moteur vérifie que le reste suit. « Revérifier le prix » et « Prix complet » consomment chacun une recherche.</p></div>`
}

const itemAt = (t, kind, i) => (kind === 'leg' ? t.legs[i] : t.stops[i].stay)
const itemRef = (t, x) => (itemAt(t, x.kind, x.i) || {}).ref || ''
// Heures d'accueil : celles du site quand il les donne, sinon « à vérifier » (jamais une valeur supposée).
const stayHours = (s) => { const a = !s.real || s.inKnown, b = !s.real || s.untilKnown; return a && b ? `${s.checkin} – ${s.until === '24:00' ? '24 h/24' : s.until}` : a ? `dès ${s.checkin}` : 'heure à vérifier' }
const stayOut = (s) => (!s.real || s.outKnown ? `avant ${s.checkout}` : 'heure à vérifier')

/* ---------- Aujourd'hui ---------- */
function tabToday(t, hh) {
  const s = sched(t), days = s.end + 1, today = todayIso()
  let d = R.dayIdx
  if (d == null) { const k = diffDays(t.start, today); d = k >= 0 && k < days ? k : 0 }
  const iso = addDays(t.start, d)
  const chips = Array.from({ length: days }, (_, k) => { const x = addDays(t.start, k); return `<button class="dchip ${k === d ? 'on' : ''}" data-act="day" data-k="${k}"><small>${DAYS_SHORT[toDate(x).getUTCDay()]}</small><b>${toDate(x).getUTCDate()}</b></button>` }).join('')
  const legsToday = t.legs.map((l, i) => ({ l, i })).filter(({ l }) => l.date === iso && l.opt)
  const stIdx = t.stops.findIndex((st) => st.stay && stayDates(st.stay).includes(iso))
  const sleep = stIdx >= 0 ? t.stops[stIdx] : null
  const legCards = legsToday.map(({ l, i }) => `<div class="today-card">
      <div class="tc-k">${optIcon(l.opt)} ${optName(l.opt)} · ${esc(l.opt.label)}</div>
      <div class="tt"><div><b>${fmtTime(l.opt.dep)}</b><small>${esc(l.opt.depSt)}</small></div><i class="arrow"></i><div><b>${fmtTime(l.opt.arrMin)}${l.opt.arrOff ? ' <sup>+1</sup>' : ''}</b><small>${esc(l.opt.arrSt)}</small></div></div>
      ${partsHtml(l.opt)}<div class="tags">${l.booked ? '<span class="tag ok">' + ICON.ticket + ' Billet enregistré</span>' : '<span class="tag warn">Pas encore réservé</span>'}${l.opt.changes ? `<span class="tag">${l.opt.changes} changement${l.opt.changes > 1 ? 's' : ''}</span>` : '<span class="tag">Direct</span>'}<span class="tag">${fmtDur(l.opt.dur)}</span>${l.ref ? `<span class="tag">N° ${esc(l.ref)}</span>` : ''}</div>
      ${typeof doorDayHtml === 'function' ? doorDayHtml(t, i) : ''}
    </div>`).join('')
  const arriving = sleep && sleep.stay.from === iso
  const stayCard = sleep ? `<div class="today-card">
      <div class="tc-k">${ICON.bed} Ce soir à ${esc(CITIES[sleep.city].n)}</div>
      <b class="big">${esc(sleep.stay.name)}</b>
      ${sleep.stay.addr ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(sleep.stay.addr)}" target="_blank" rel="noopener">${esc(sleep.stay.addr)}</a>` : `<small>${sleep.stay.q ? esc(sleep.stay.q) + ' · ' : ''}${sleep.stay.booked ? `<button class="link sm" data-act="sheet" data-s="booked" data-kind="stay" data-i="${stIdx}">Ajouter l'adresse</button>` : 'adresse à noter après la réservation'}</small>`}
      <div class="tags">${arriving ? `<span class="tag">Arrivée : ${stayHours(sleep.stay)}</span>` : ''}<span class="tag">Départ : ${stayOut(sleep.stay)}</span>${sleep.stay.ref ? `<span class="tag">N° ${esc(sleep.stay.ref)}</span>` : ''}${sleep.stay.booked ? '<span class="tag ok">Réservé</span>' : '<span class="tag warn">Pas encore réservé</span>'}</div>
    </div>` : d === days - 1 ? `<div class="today-card"><div class="tc-k">${ICON.route} Retour</div><b class="big">Dernier jour du voyage</b></div>` : `<div class="today-card bad"><div class="tc-k">${ICON.alert} Pas de logement cette nuit</div><button class="link" data-act="tab" data-k="frise">Corriger sur la frise</button></div>`
  return `<div class="day-chips">${chips}</div>
    <h2 class="day-title">${fmtDayLong(iso)}${iso === today ? ' · aujourd\'hui' : ''}</h2>
    ${legCards || ''}${stayCard}
    <button class="btn wide" data-act="ics">Ajouter le voyage à mon calendrier</button>
    <p class="foot-note">${ICON.check} Cet écran fonctionne aussi sans réseau, une fois l'application ouverte une première fois.</p>`
}

/* ---------- Réglages ---------- */
function viewSettings() {
  const p = S.prefs
  const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${p[k] === v ? 'on' : ''}" data-act="pref" data-k="${k}" data-v="${v}"><b>${l}</b></button>`).join('')}</div>`
  return `<main class="settings">
    <header class="top"><button class="icon-btn" data-act="home" aria-label="Retour">${ICON.back}</button><h1>Réglages</h1><span></span></header>
    <section><h2>Mes foyers</h2>
      ${S.households.map((h) => `<div class="row-hh ${h.id === S.activeHh ? 'on' : ''}"><button class="hh-pill" data-act="hh-activate" data-id="${h.id}">${hhPills(h)}</button>
        <div class="row-a"><button class="btn sm" data-act="sheet" data-s="hh-edit" data-id="${h.id}">Modifier</button><button class="icon-btn sm" data-act="hh-ver" data-k="copy" data-id="${h.id}" aria-label="Copier ${esc(h.name)}">${ICON.copy}</button>${S.households.length > 1 ? `<button class="icon-btn sm" data-act="hh-del" data-id="${h.id}" aria-label="Supprimer">${ICON.x}</button>` : ''}</div></div>`).join('')}
      <button class="btn wide" data-act="sheet" data-s="hh-new">${ICON.plus} Ajouter un foyer (ex. « Week-end entre amis »)</button>
      <p class="hint">Le foyer actif (surligné) sert aux nouveaux voyages. Chaque foyer a sa ville de départ, et chaque voyage peut avoir son foyer.</p>
    </section>
    <section><h2>Préférences</h2>
      <h3>Rythme</h3>${seg('pace', [['tranquille', 'Tranquille'], ['equilibre', 'Équilibré'], ['intense', 'Intense']])}
      <h3>Priorité</h3>${seg('priority', [['prix', 'Prix'], ['temps', 'Temps'], ['confort', 'Confort']])}
      <h3>Transports acceptés</h3><div class="modes">${Object.keys(MODES).map((m) => `<button class="mode-tg ${p.modes[m] ? 'on' : ''}" data-act="mode" data-m="${m}">${modeIcon(m)}<span>${MODES[m].label}</span></button>`).join('')}</div>
    </section>
    ${typeof srcSettingsHtml === 'function' ? srcSettingsHtml() : ''}
    ${typeof cloudSettingsHtml === 'function' ? `<details class="fold" ${keepOpen('cloud')}><summary><b>Synchroniser mes appareils</b><small>${cloudOn() ? 'activée' : 'facultatif, demande un compte GitHub'}</small></summary>${cloudSettingsHtml()}</details>` : ''}
    ${typeof liveSettingsHtml === 'function' ? `<details class="fold" ${keepOpen('ia')}><summary><b>Ancienne recherche par IA</b><small>secours, inutile avec les vraies offres</small></summary>${liveSettingsHtml()}</details>` : ''}
    <section><h2>Mes données</h2>
      <p class="hint">Tout reste sur cet appareil. Pour retrouver vos voyages ailleurs : activez la synchronisation ci-dessus, ou enregistrez une sauvegarde et ouvrez-la sur l'autre appareil.</p>
      <div class="row-btns"><button class="btn" data-act="export">Enregistrer une sauvegarde</button><label class="btn">Ouvrir une sauvegarde…<input type="file" accept=".json,application/json" data-change="import" hidden></label></div>
      <button class="link danger" data-act="reset">Tout effacer et recommencer</button>
    </section>
    ${typeof privacyHtml === 'function' ? privacyHtml() : ''}
    <section><h2>À propos</h2><p class="hint">Wayline V${VERSION}, version bêta, fournie « en l'état », sans garantie. Avec les recherches réelles, Wayline trouve sur le web les vrais horaires, prix et logements disponibles et indique leur source ; les prix bougent, confirmez toujours sur le site du vendeur avant de payer. Un élément marqué « Estimation » n'a pas encore été cherché : il est calculé à partir des distances et n'est pas une offre. Les liens vers les offres (Skyscanner pour les vols, BlaBlaCar pour les trains, cars et covoiturages, Booking.com et Airbnb pour les logements, Rome2Rio, Google Maps) ouvrent directement la page de résultats, préremplie avec vos villes, dates et voyageurs. Les offres trouvées par la recherche sont classées par prix en tenant compte de la fiabilité du site : un site signalé « Prudence » doit être nettement moins cher pour passer devant un site officiel ou reconnu.</p>
      <p class="hint">Sources : offres de Google Flights, Skyscanner, Omio, Booking.com, Airbnb et Google Hotels, obtenues par SerpApi ; liaisons Google Maps ; aéroports OurAirports (domaine public) ; recherche de villes <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a> (données GeoNames, licence CC BY 4.0). Polices Atkinson Hyperlegible et Bricolage Grotesque (SIL Open Font License 1.1), hébergées avec l'application. © 2026 Wayline. Tous droits réservés.</p></section>
  </main>`
}

/* ---------- Feuilles (panneaux du bas) ---------- */
function viewSheet() {
  const sh = R.sheet, t = trip(), hh = t ? hhOf(t) : hhOf(null)
  let title = '', body = ''
  if (sh.s === 'hh-pick') {
    title = sh.trip ? 'Qui fait ce voyage ?' : 'Avec quel foyer partez-vous ?'
    body = hhPickHtml(sh)
  } else if (sh.s === 'origin') {
    title = 'D\'où partez-vous ?'
    body = cityPick('draft-origin', draftParse(R.draft).origin || homeOf(draftHh(R.draft)), 'Ville de départ de ce voyage') + '<p class="hint">Grande ville ou village, partout dans le monde : Wayline trouve les aéroports les plus proches.</p>'
  } else if (sh.s.startsWith('hh')) {
    const others = S.trips.filter((x) => x.hhId === editHh.id && !(sh.trip && x.id === R.tripId)).length, exists = S.households.some((h) => h.id === editHh.id)
    title = exists ? 'Modifier le foyer' : 'Nouveau foyer'
    body = hhEditor(editHh) + (sh.trip && exists ? `<button class="btn primary big wide" data-act="hh-save-as">Garder ces voyageurs pour ce voyage seulement</button><button class="btn wide" data-act="hh-save">Modifier « ${esc((S.households.find((h) => h.id === editHh.id) || editHh).name)} » partout${others ? ` (${others} autre${others > 1 ? 's' : ''} voyage${others > 1 ? 's' : ''})` : ''}</button>` : `<button class="btn primary big wide" data-act="hh-save">Enregistrer</button>${others ? `<p class="hint">Ce foyer sert à ${others} voyage${others > 1 ? 's' : ''} : les prix non réservés y seront à rechercher.</p>` : ''}`)
  } else if (sh.s === 'stop') {
    const st = t.stops[sh.i], C = CITIES[st.city], e = expectedStay(t, sh.i)
    title = C.n
    body = `<div class="stepper"><span>Nuits à ${esc(C.n)}</span><button class="icon-btn" data-act="nights" data-i="${sh.i}" data-d="-1" ${st.nights <= 1 ? 'disabled' : ''} aria-label="Une nuit de moins">${ICON.minus}</button><b>${st.nights}</b><button class="icon-btn" data-act="nights" data-i="${sh.i}" data-d="1" aria-label="Une nuit de plus">${ICON.plus}</button></div>
      <p class="hint">Du ${fmtDay(e.from)} au ${fmtDay(addDays(e.from, e.nights))}.</p>
      <h3>Logement</h3>
      ${['confort', 'std', 'eco'].map((tier, _, all) => { const s = makeStay(st.city, tier, e.from, e.nights, hh), ref = Math.min(...['confort', 'std', 'eco'].map((x) => makeStay(st.city, x, e.from, e.nights, hh).total)), on = st.stay && st.stay.tier === tier; return `<button class="opt ${on ? 'on' : ''}" data-act="tier" data-i="${sh.i}" data-tier="${tier}" ${st.stay && st.stay.booked ? 'disabled' : ''}><div><b>${TIERS[tier].long}</b><small>${esc(TIERS[tier].perks)} · ${TIERS[tier].cancellable ? 'annulable' : 'non annulable'}${s.units > 1 ? ' · ' + s.units + ' unités' : ''}</small></div><span>${level(s.total, ref)}</span></button>` }).join('')}
      ${st.stay && st.stay.booked ? `<p class="hint">${ICON.lock} Logement réservé : changez-le depuis « Réserver ».</p>` : ''}
      <div class="row-btns"><button class="btn" data-act="move-stop" data-i="${sh.i}" data-d="-1" ${sh.i === 0 ? 'disabled' : ''}>Avancer l'étape</button><button class="btn" data-act="move-stop" data-i="${sh.i}" data-d="1" ${sh.i === t.stops.length - 1 ? 'disabled' : ''}>Reculer l'étape</button></div>
      ${t.stops.length > 1 ? `<button class="link danger" data-act="rm-stop" data-i="${sh.i}">Retirer ${esc(C.n)} du voyage</button>` : ''}`
  } else if (sh.s === 'stay') {
    const st = t.stops[sh.i], s = st.stay
    title = s.name
    body = `<p><b>${esc(s.real ? s.kind || 'Logement' : TIERS[s.tier].long)}</b>${s.q && s.q !== s.kind ? ' · ' + (s.real ? '' : 'quartier ') + esc(s.q) : ''}, ${esc(CITIES[st.city].n)}</p>
      <div class="facts"><div><small>Arrivée</small><b>${fmtDay(s.from)}</b><small>${stayHours(s)}</small></div><div><small>Départ</small><b>${fmtDay(addDays(s.from, s.nights))}</b><small>${stayOut(s)}</small></div><div><small>Prix</small><b>${isReal(s) ? euro(s.total) : 'À chercher'}</b><small>${isReal(s) ? euro(s.priceNight) + '/nuit' : 'via les liens ci-dessous'}${s.units > 1 ? ' · ' + s.units + ' unités' : ''}</small></div></div>
      <div class="row-btns">${offerBtns(offers(t, hh, 'stay', sh.i), '')}</div>
      ${proofHtml(t, 'stay', sh.i)}<div class="row-btns">${followBtn(t, 'stay', sh.i)}</div>
      ${typeof liveStayHtml === 'function' ? liveStayHtml(t, sh.i) : ''}
      <p class="hint">${s.real ? esc([s.kind, s.rating, s.note].filter(Boolean).join(' · ')) : esc(TIERS[s.tier].perks)} · ${s.real ? esc(cancTxt(s)) : s.cancellable ? 'annulation gratuite jusqu\'à 48 h avant' : 'non annulable'}.</p>
      <div class="row-btns"><button class="btn ${s.booked ? '' : 'primary'}" data-act="book" data-kind="stay" data-i="${sh.i}">${s.booked ? ICON.lock + ' Réservé (annuler le marquage)' : 'J\'ai réservé ce logement'}</button><button class="btn" data-act="sheet" data-s="stop" data-i="${sh.i}">Changer de formule</button></div>`
  } else if (sh.s === 'leg') {
    const l = t.legs[sh.i], o = l.opt, exp = legExpectedDate(t, sh.i)
    title = `${CITIES[l.from].n} → ${CITIES[l.to].n}`
    const opts = legOptions(l.from, l.to, exp, hh).sort((a, b) => a.dep - b.dep), refP = Math.min(...opts.map((x) => x.price))
    body = `<p class="hint">${fmtDayLong(exp)} · ${l.booked ? ICON.lock + ' billet réservé, ' + (o.cancellable ? 'échangeable' : o.real ? 'conditions d\'échange à vérifier' : 'non échangeable') : 'choisissez votre départ'}</p>
      ${typeof doorHtml === 'function' ? doorHtml(t, sh.i) : ''}
      ${railNote(l) ? `<p class="hint">${esc(railNote(l))}.</p>` : ''}${proofHtml(t, 'leg', sh.i)}<div class="row-btns">${detBtn(t, 'leg', sh.i)}${followBtn(t, 'leg', sh.i)}</div>
      ${typeof liveLegHtml === 'function' ? liveLegHtml(t, sh.i) : ''}
      <details class="est" ${o && !o.real ? 'open' : ''}><summary>Horaires types (en attendant les vraies offres)</summary>
      <div class="opts">${opts.map((x) => `<button class="opt ${o && x.key === o.key ? 'on' : ''} ${S.prefs.modes[x.mode] ? '' : 'off'}" data-act="pick-leg" data-i="${sh.i}" data-key="${x.key}" ${l.booked ? 'disabled' : ''}>
        <div class="om">${optIcon(x)}</div>
        <div><b>${fmtTime(x.dep)} → ${fmtTime(x.arrMin)}${x.arrOff ? ' <sup>+' + x.arrOff + '</sup>' : ''}</b><small>${esc(x.label)} · ${fmtDur(x.dur)}${x.changes ? ` · ${x.changes} changement${x.changes > 1 ? 's' : ''} (${x.conn} min)` : ' · direct'}${x.cancellable ? ' · échangeable' : ''}</small><small class="st">${esc(x.depSt)} → ${esc(x.arrSt)}</small>${partsHtml(x)}</div>
        <span>${level(x.price, refP)}</span></button>`).join('')}</div>
      <p class="hint">Horaires types et niveaux de prix comparés, calculés à partir des distances : ce ne sont pas des offres. Les modes que vous n'acceptez pas sont grisés.</p></details>
      ${o ? `<h3>Voir les offres</h3><div class="row-btns">${offerBtns(offers(t, hh, 'leg', sh.i), '')}</div>` : ''}
      ${o ? `<button class="btn ${l.booked ? '' : 'primary'} wide" data-act="book" data-kind="leg" data-i="${sh.i}">${l.booked ? 'Annuler le marquage « réservé »' : 'J\'ai réservé ce trajet'}</button>` : ''}`
  } else if (sh.s === 'booked') {
    const it = itemAt(t, sh.kind, sh.i) || {}, stay = sh.kind === 'stay'
    title = stay ? it.name || 'Logement' : `${CITIES[it.from].n} → ${CITIES[it.to].n}`
    body = `<p>Réservé ! Notez ici ce qui servira le jour J. Tout est facultatif et reste dans vos données.</p>
      <label class="field"><span>Numéro de réservation</span><input id="bk-ref" value="${esc(it.ref || '')}" maxlength="40" autocomplete="off" autocapitalize="characters"></label>
      <label class="field"><span>Prix payé (€, pour tout le foyer)</span><input id="bk-paid" inputmode="decimal" value="${it.paid || ''}" placeholder="${isReal(stay ? it : it.opt) ? Math.round(stay ? it.total : it.opt.price) : ''}"></label>
      ${stay ? `<label class="field"><span>Adresse exacte</span><input id="bk-addr" value="${esc(it.addr || '')}" maxlength="160" autocomplete="off"></label><label class="field"><span>Annulation gratuite jusqu'au (selon votre confirmation)</span><input id="bk-canc" type="date" value="${cancDay(it)}"></label>` : ''}
      <button class="btn primary big wide" data-act="bk-save">Enregistrer</button>`
  } else if (sh.s === 'invite' || sh.s === 'invited') {
    title = sh.s === 'invite' ? 'Inviter un testeur' : 'Activer les vraies offres'
    body = inviteSheet(sh)
  } else if (sh.s === 'addstop') {
    title = 'Ajouter une étape'
    body = `${cityPick('new-city', null, 'Ville (partout dans le monde)')}
      <label class="field"><span>Position</span><select id="new-pos">${t.stops.map((s, i) => `<option value="${i + 1}" ${i === t.stops.length - 1 ? 'selected' : ''}>Après ${esc(CITIES[s.city].n)}</option>`).join('')}<option value="0">En premier</option></select></label>
      <label class="field"><span>Nuits</span><input id="new-n" type="number" inputmode="numeric" min="1" max="60" value="2"></label>
      <button class="btn primary big wide" data-act="add-stop">Ajouter</button>`
  } else if (sh.s === 'share') {
    title = 'Partager ce voyage'
    body = `<p>Envoyez ce lien à vos compagnons de voyage (message, e-mail…). En l'ouvrant, ils reçoivent une copie du voyage et des voyageurs, sans compte ni réglage.</p>
      <label class="field"><span>Lien du voyage</span><input id="share-url" readonly value="${esc(R.shareUrl || '')}"></label>
      <button class="btn primary big wide" data-act="copy-share">Copier le lien</button>
      <p class="hint">${ICON.info} Le voyage est contenu dans le lien lui-même : il ne passe par aucun serveur. C'est une copie : les changements de chacun ne se mélangent pas. Pour travailler à plusieurs sur le même voyage, renvoyez un lien après modification.</p>`
  } else if (sh.s === 'trip-set') {
    title = 'Paramètres du voyage'
    body = `<label class="field"><span>Date de départ</span><input type="date" value="${t.start}" data-change="trip-start"></label>
      <label class="field"><span>Budget total (€, facultatif)</span><input inputmode="numeric" value="${t.budget || ''}" placeholder="ex. 1500" data-change="trip-budget"></label>
      ${cityPick('trip-origin', t.origin, 'Ville de départ (partout dans le monde)')}
      <label class="check"><input type="checkbox" ${t.roundTrip ? 'checked' : ''} data-change="trip-round"> Revenir à ${esc(CITIES[t.origin].n)} à la fin</label>
      <label class="field"><span>Foyer</span><select data-change="trip-hh">${S.households.map((h) => `<option value="${h.id}" ${h.id === hh.id ? 'selected' : ''}>${esc(h.name)} (${esc(hhLabel(h))})</option>`).join('')}</select></label>
      <button class="btn wide" data-act="share">${ICON.share} Partager ce voyage par un lien</button>
      <button class="link danger" data-act="del-trip">Supprimer ce voyage</button>`
  }
  return `<div class="sheet-bg" data-act="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sh-grab"></div><div class="sh-h"><h2>${esc(title)}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Fermer">${ICON.x}</button></div><div class="sh-b">${body}</div></div>`
}

/* ---------- Actions ---------- */
function openSheet(s, extra) {
  R.sheet = Object.assign({ s }, extra || {})
  if (s === 'hh-trip' || s === 'hh-active') { R.sheet.s = 'hh-pick'; R.sheet.trip = s === 'hh-trip' }
  else if (s === 'hh-edit') editHh = clone(S.households.find((h) => h.id === extra.id) || hhOf(null))
  else if (s === 'hh-new') editHh = { id: uid(), name: 'Entre amis', adults: 4, children: [], home: homeOf(hhOf(null)) }
  R.cp = null
  render()
}
function commitTrip(t, reprice) { sync(t, hhOf(t), reprice); save(); render() }
async function createTrip(text) {
  const cands = candidates(text).filter((c) => !GEO.state[normCity(c)] || GEO.state[normCity(c)] === 'pending' || GEO.state[normCity(c)] === 'offline')
  if (cands.length) { toast('Recherche des destinations…'); await Promise.all(cands.map(geocode)) }
  let p = draftParse(text)
  // Recherches réelles activées : l'IA relit la phrase (dates, fêtes, durées par ville) ; l'analyse locale reste le secours.
  // L'IA ne relit la phrase que si elle reste ambiguë (date devinée, vacances, ponts…) : sinon, création immédiate.
  const unsure = !p.stops.length || p.dateGuessed || / (vacances|zone [abc]|pont|ferie|rentree|fetes) /.test(' ' + norm(text).replace(/[^a-z0-9]+/g, ' ') + ' ')
  if (unsure && !p.adjusted && typeof aiParse === 'function' && typeof liveReady === 'function' && liveReady()) {
    toast('Lecture de votre demande…')
    const ai = await aiParse(text).catch(() => null)
    if (ai && ai.stops.length) p = ai
  }
  if (!p.stops.length) { toast(typeof ideasHtml === 'function' && ideasHtml(text) ? 'Choisissez un des itinéraires proposés, ou citez une ville.' : 'Je n\'ai reconnu aucune ville. Essayez « Lisbonne puis Porto, 6 jours en mai ».'); return }
  if (!S.households.length) { R.pendingCreate = text; R.view = 'onboard'; R.ob = 0; editHh = null; toast('Dites-moi d\'abord qui voyage : sans cela, pas de prix juste.'); render(); return }
  const hh = draftHh(text), t = newTrip(p, homeOf(hh))
  t.hhId = hh.id
  const bud = budgetOf(p.budget ? p : { budget: parseBudget(text) }, hh); if (bud) t.budget = bud
  const sc = scenarios(t, hh, S.prefs), rec = sc.find((s) => s.recommended)
  Object.assign(t, (rec || sc[0]).trip, { id: t.id, created: t.created, hhId: hh.id })
  S.trips.push(t); save()
  R.view = 'trip'; R.tripId = t.id; R.tab = rec ? 'scenarios' : 'frise'; R.draft = ''; R.adj = null; R.dayIdx = null; R.friseScroll = 0
  render(); window.scrollTo(0, 0)
  if (!rec) toast('Un point bloque encore : la correction est proposée sur la frise.')
}
function createDemo() {
  const hh = hhOf(null)
  const p = parseTrip('Rome, Florence puis Venise, 10 jours fin juillet, départ Paris')
  const t = newTrip(p, 'paris'); t.hhId = hh.id
  const sc = scenarios(t, hh, S.prefs), calm = sc.find((s) => s.key === 'calm')
  Object.assign(t, calm.trip, { id: t.id, created: t.created, hhId: hh.id })
  const v = t.stops[2].stay; v.booked = true; v.paxSig = paxSig(hh); v.paxLabel = hhLabel(hh)
  t.demo = true
  S.trips.push(t); save()
  R.view = 'trip'; R.tripId = t.id; R.tab = 'frise'; R.dayIdx = null
  render()
}
function ensureHh() { if (!S.households.find((h) => h.id === editHh.id)) S.households.push(editHh); if (!S.activeHh) S.activeHh = editHh.id }
function saveHh() {
  const name = (document.getElementById('hh-name') || {}).value
  if (name != null) editHh.name = name.trim() || suggestName(editHh)
  const i = S.households.findIndex((h) => h.id === editHh.id)
  if (i >= 0) S.households[i] = editHh; else S.households.push(editHh)
  if (!S.activeHh) S.activeHh = editHh.id
  S.trips.filter((t) => t.hhId === editHh.id).forEach((t) => sync(t, editHh, true))
  save()
}

const ACTIONS = {
  'ob-skip': () => { S.onboarded = true; save(); R.view = 'home'; render() },
  'ob-next': () => { saveHhFromOnboard(); R.ob = 1; render() },
  'ob-prev': () => { R.ob = 0; render() },
  'ob-done': () => {
    saveHhFromOnboard(); S.onboarded = true; save(); R.view = 'home'; editHh = null
    if (R.pendingCreate) { const tx = R.pendingCreate; R.pendingCreate = null; createTrip(tx) } else render()
  },
  'hh-add': (el) => {
    const k = el.dataset.k
    if (k === 'adult') editHh.adults = Math.min(12, editHh.adults + 1)
    else editHh.children.push({ id: uid(), age: k === 'baby' ? 0 : 6 })
    if (R.view === 'onboard') editHh.name = suggestName(editHh)
    render()
  },
  'hh-rm-adult': () => { editHh.adults = Math.max(1, editHh.adults - 1); if (R.view === 'onboard') editHh.name = suggestName(editHh); render() },
  'hh-rm-kid': (el) => { editHh.children = editHh.children.filter((c) => c.id !== el.dataset.id); if (R.view === 'onboard') editHh.name = suggestName(editHh); render() },
  'kid-age': (el) => { const c = editHh.children.find((x) => x.id === el.dataset.id); c.age = Math.max(0, Math.min(17, c.age + Number(el.dataset.d))); render() },
  'hh-save': () => {
    saveHh()
    if (R.sheet.trip && trip()) setTripHh(trip(), editHh.id)
    else if (R.sheet.s === 'hh-new') S.activeHh = editHh.id
    save(); R.sheet = null; render(); toast(`Foyer « ${editHh.name} » enregistré.`)
  },
  'hh-save-as': () => { // les autres voyages gardent le foyer d'origine
    const base = S.households.find((h) => h.id === editHh.id), typed = document.getElementById('hh-name').value.trim()
    editHh = Object.assign(clone(editHh), { id: uid(), name: typed })
    if (base && typed === base.name) document.getElementById('hh-name').value = freeName(`${base.name} · ${CITIES[trip().stops[0].city].n}`.slice(0, 30))
    saveHh(); setTripHh(trip(), editHh.id); save(); R.sheet = null; render(); toast(`« ${editHh.name} » créé pour ce voyage. Vos autres voyages ne changent pas.`)
  },
  'hh-use': (el) => {
    const id = el.dataset.id
    if (R.sheet.trip) { const moved = setTripHh(trip(), id); R.sheet = null; save(); render(); toast(`Voyage pour « ${hhOf(trip()).name} »${moved ? ', au départ de ' + CITIES[trip().origin].n : ''}.`) }
    else { S.activeHh = id; R.sheet = null; save(); render() }
  },
  'hh-ver': (el) => { // nouvelle version à partir d'un foyer existant
    const forTrip = !!(R.sheet && R.sheet.trip), base = S.households.find((h) => h.id === el.dataset.id) || hhOf(forTrip ? trip() : null), v = HH_VERS[el.dataset.k]
    R.sheet = { s: 'hh-new', trip: forTrip }; R.cp = null
    editHh = Object.assign(clone(base), { id: uid(), children: base.children.map((c) => ({ id: uid(), age: c.age })) }, v.make(base))
    editHh.name = freeName(v.n || base.name); render()
  },
  'hh-activate': (el) => { S.activeHh = el.dataset.id; save(); render() },
  'hh-del': (el) => { const id = el.dataset.id, used = S.trips.filter((t) => t.hhId === id); if (used.length && !confirmInline('hh-' + id)) return toast(`Ce foyer sert à ${used.length} voyage${used.length > 1 ? 's' : ''}. Touchez encore pour le supprimer.`); S.households = S.households.filter((h) => h.id !== id); if (S.activeHh === id) S.activeHh = S.households[0].id; used.forEach((t) => setTripHh(t, S.activeHh)); save(); render() },
  pref: (el) => { S.prefs[el.dataset.k] = el.dataset.v; save(); render() },
  mode: (el) => { const m = el.dataset.m; S.prefs.modes[m] = !S.prefs.modes[m]; if (!Object.values(S.prefs.modes).some(Boolean)) S.prefs.modes[m] = true; save(); render() },
  'go-settings': () => { R.view = 'settings'; render() },
  home: () => { R.view = 'home'; R.sheet = null; render() },
  example: (el) => { R.draft = el.dataset.v; R.focusDescribe = true; render(); scheduleLookup() },
  create: () => createTrip(R.draft),
  demo: () => createDemo(),
  'open-trip': (el) => { R.view = 'trip'; R.tripId = el.dataset.id; R.tab = 'frise'; R.dayIdx = null; R.friseScroll = 0; render(); window.scrollTo(0, 0) },
  tab: (el) => { R.tab = el.dataset.k; R.sheet = null; render() },
  sheet: (el) => openSheet(el.dataset.s, { i: el.dataset.i != null ? Number(el.dataset.i) : undefined, id: el.dataset.id, kind: el.dataset.kind, trip: !!el.dataset.trip }),
  'close-sheet': () => { R.sheet = null; render() },
  'adj-n': (el) => { const p = draftParse(R.draft), i = Number(el.dataset.i); R.adj.nights[i] = Math.max(1, Math.min(60, p.nights[i] + Number(el.dataset.d))); updatePreview() },
  share: () => shareTrip(trip()),
  'copy-share': async () => { try { await navigator.clipboard.writeText(R.shareUrl); toast('Lien copié.') } catch (e) { const i = document.getElementById('share-url'); if (i) { i.select(); toast('Lien sélectionné : copiez-le.') } } },
  'tip-ok': (el) => { if (el.dataset.k === 'demo') S.tips.demo = true; else S.tips.stretch = true; save(); render() },
  fix: (el) => {
    const t = trip(), x = issuesOf(t).find((i) => i.key === el.dataset.key)
    if (!x) return render()
    x.fixes[Number(el.dataset.k)].run(t); commitTrip(t); toast('Corrigé. La frise a été recalculée.')
  },
  ignore: (el) => { const t = trip(); (t.ignored = t.ignored || []).push(el.dataset.key); save(); render() },
  flex: (el) => { const t = trip(); t.start = addDays(t.start, Number(el.dataset.k)); commitTrip(t, true); toast('Dates décalées au ' + fmtDay(t.start) + '.') },
  offers: (el) => { const k = el.dataset.k, cur = trip().strategy === k; R.openOffers[k] = !showOffers(k, cur); render() },
  why: (el) => { const k = 'sc-' + el.dataset.k; R.openWhy[k] = !R.openWhy[k]; render() },
  choose: (el) => {
    const t = trip(), hh = hhOf(t), sc = buildScenario(t, hh, S.prefs, el.dataset.k)
    Object.assign(t, sc, { id: t.id, created: t.created, hhId: t.hhId, ignored: [] })
    save(); R.tab = 'frise'; render(); toast(`Scénario « ${STRATS[el.dataset.k].title.toLowerCase()} » appliqué.`)
  },
  book: (el) => {
    const t = trip(), hh = hhOf(t), i = Number(el.dataset.i)
    const item = el.dataset.kind === 'leg' ? t.legs[i] : t.stops[i].stay
    item.booked = !item.booked
    item.paxSig = item.booked ? paxSig(hh) : null; item.paxLabel = item.booked ? hhLabel(hh) : null
    R.sheet = item.booked && !(el.dataset.kind === 'leg' && item.opt.mode === 'voiture') ? { s: 'booked', kind: el.dataset.kind, i } : null
    commitTrip(t); toast(item.booked ? 'Marqué comme réservé : verrouillé sur la frise.' : 'Marquage retiré.')
  },
  'bk-save': () => {
    const t = trip(), it = itemAt(t, R.sheet.kind, R.sheet.i), v = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : '' }
    it.ref = v('bk-ref'); it.paid = Math.round(num(v('bk-paid').replace(/[\s\u00a0\u202f]/g, '')) || 0) || null
    if (R.sheet.kind === 'stay') { it.addr = v('bk-addr'); const c = v('bk-canc'); if (c !== cancDay(it)) { it.cancelUntil = c ? new Date(c + 'T23:59:00').toISOString() : null; it.cancellable = !!c } }
    R.sheet = null; save(); render(); toast('Noté. À retrouver dans « Jour J ».')
  },
  day: (el) => { R.dayIdx = Number(el.dataset.k); render() },
  nights: (el) => { const t = trip(), i = Number(el.dataset.i); t.stops[i].nights = Math.max(1, t.stops[i].nights + Number(el.dataset.d)); commitTrip(t) },
  tier: (el) => { const t = trip(), i = Number(el.dataset.i), e = expectedStay(t, i); t.stops[i].stay = makeStay(t.stops[i].city, el.dataset.tier, e.from, e.nights, hhOf(t)); commitTrip(t) },
  'pick-leg': (el) => { const t = trip(), i = Number(el.dataset.i), l = t.legs[i], exp = legExpectedDate(t, i); l.opt = legOptions(l.from, l.to, exp, hhOf(t)).find((x) => x.key === el.dataset.key); l.date = exp; commitTrip(t) },
  'move-stop': (el) => { const t = trip(), i = Number(el.dataset.i), j = i + Number(el.dataset.d); [t.stops[i], t.stops[j]] = [t.stops[j], t.stops[i]]; R.sheet = null; commitTrip(t) },
  'rm-stop': (el) => { const t = trip(); t.stops.splice(Number(el.dataset.i), 1); R.sheet = null; commitTrip(t) },
  'add-stop': async () => {
    const raw = document.getElementById('new-city').value.trim(), pos = Number(document.getElementById('new-pos').value), nn = document.getElementById('new-n').value
    if (!raw) return toast('Tapez le nom d\'une ville.')
    let city = (R.cp && R.cp.key && R.cp.name === raw ? R.cp.key : null) || resolveCity(raw) || ((findCities(raw).found[0] || {}).k)
    if (!city) { toast(`Recherche de « ${raw} »…`); city = await geocode(raw) }
    if (!city) return toast(GEO.state[normCity(raw)] === 'offline' ? 'Pas de réseau : seules les villes intégrées sont disponibles.' : `« ${raw} » introuvable. Vérifiez l'orthographe.`)
    const t = trip(), hh = hhOf(t)
    t.stops.splice(pos, 0, { id: uid(), city, nights: Math.max(1, Math.min(60, Math.round(Number(nn)) || 2)), stay: null, said: true })
    sync(t, hh)
    const e = expectedStay(t, pos); t.stops[pos].stay = makeStay(city, STRATS[t.strategy || 'calm'].tier(hh), e.from, e.nights, hh)
    R.sheet = null; commitTrip(t); toast(`${CITIES[city].n} ajoutée. Vérifiez la frise.`)
  },
  'del-trip': () => { if (!confirmInline('del')) return; S.trips = S.trips.filter((x) => x.id !== R.tripId); save(); R.sheet = null; R.view = 'home'; render() },
  export: () => {
    const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }), a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `wayline-sauvegarde-${todayIso()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  },
  reset: () => { if (!confirmInline('reset')) return; S = DEFAULT(); save(); editHh = null; R.view = 'onboard'; R.ob = 0; render() },
  mic: () => startDictation(),
}
const pendingConfirm = {}
function confirmInline(k) {
  if (pendingConfirm[k] && Date.now() - pendingConfirm[k] < 4000) { delete pendingConfirm[k]; return true }
  pendingConfirm[k] = Date.now(); toast('Touchez encore une fois pour confirmer.'); return false
}
function saveHhFromOnboard() {
  const name = document.getElementById('hh-name')
  if (name) editHh.name = name.value.trim() || suggestName(editHh)
  const i = S.households.findIndex((h) => h.id === editHh.id)
  if (i >= 0) S.households[i] = clone(editHh); else S.households.push(clone(editHh))
  S.activeHh = S.activeHh || editHh.id
  save()
}

/* ---------- Villes du monde entier : recherche en ligne (Open-Meteo, gratuit, sans clé) ---------- */
const GEO = { state: {}, promise: {} }, DOUBT = new Set()
const REGION_PRICE = { eu: 110, na: 170, jp: 120, kr: 100, cn: 80, in: 50, as: 60, am: 80, af: 80, me: 120, tr: 80, oc: 150 }
function restoreCustomCities() {
  S.custom = S.custom || {}
  for (const [k, c] of Object.entries(S.custom)) addCity(k, c)
  ALIASES = buildAliases()
}
function tzOffset(tz, iso) {
  try {
    const v = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(new Date(iso + 'T12:00:00Z')).find((x) => x.type === 'timeZoneName').value
    const m = v.match(/GMT([+-])(\d+)(?::(\d+))?/)
    return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) + (m[3] ? Number(m[3]) / 60 : 0)) : 0
  } catch (e) { return 0 }
}
const CAND_STOP = /^(depart|departs|depuis|au|aux|de|d|du|des|a|en|vers|puis|et|le|la|les|l|pour|avec|par|ensuite|enfin|on|je|nous|aller|visiter|voir|partant|partir|retour|un|une|faire|passer|sejour|voyage|circuit|tour|road|trip)$/
const CAND_BAD = /^(\d.*|jours?|j|nuits?|semaines?|mois|week|end|weekend|debut|mi|fin|demain|simple|famille|enfants?|amis|ans?|adultes?|bebe|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|20\d\d|vacances|noel|paques|ete|hiver|printemps|automne|toussaint)$/
function candidates(text) {
  const out = []
  // « … départ Chartres », même sans virgule : la ville de départ est lue à part.
  const src = norm(text).replace(/\b(?:au depart d[e ]|depart d[e ]|en partant d[e ]|depart|depuis)\s+([a-z][a-z -]*)/g, (all, rest) => {
    const w = [], all0 = rest.split(/\s+/).filter(Boolean)
    for (const x of all0) { if (w.length > 3 || CAND_BAD.test(x) || /^(puis|et|vers|pour|avec|par|via|ensuite|retour)$/.test(x)) break; w.push(x) }
    while (w.length > 1 && /^(en|a|au|le|la|de|du|on|je|nous)$/.test(w[w.length - 1])) w.pop()
    const name = w.join(' ') // l'article compte : « La Bourboule »
    if (name.length > 2 && !CAND_STOP.test(name) && !resolveCity(name) && !findCities(name).found.length) out.push(name)
    return ' ; ' + all0.slice(w.length).join(' ')
  })
  src.split(/[,;.\n]|\bpuis\b|\bet\b|\bensuite\b|->|→|\bvia\b|\bpar\b|\bavant\b|\bapres\b/).forEach((seg) => {
    // « Poitiers Séoul », « aller de Poitiers à Séoul », « Paris vers Poitiers » : ville inconnue collée à une ville connue.
    const at = findCities(seg); if (at.found.length) {
      const tail = (x) => { const w = x.trim().split(' ').filter(Boolean); while (w.length && CAND_STOP.test(w[w.length - 1])) w.pop(); const k = w.findLastIndex((y) => /^(de|depuis|trajet|vol|train|aller|voyage|a|vers)$/.test(y)); return w.slice(k + 1) }
      const head = (x) => { const m = /^ (?:a|vers|jusqu a) (.+)$/.exec(x); if (!m) return []; const w = m[1].trim().split(' '), k = w.findIndex((y) => CAND_BAD.test(y) || /^(avec|en|pour|pendant|depart|retour|puis|et|par)$/.test(y)); return k < 0 ? w : w.slice(0, k) }
      for (const w of [tail(at.t.slice(0, at.found[0].pos)), head(at.t.slice(at.found[at.found.length - 1].end))]) {
        const name = w.join(' '); if (!w.length || w.length > 4 || name.length < 3 || w.some((x) => CAND_BAD.test(x) || x === '|') || CAND_STOP.test(name) || out.includes(name) || resolveCity(name)) continue
        DOUBT.add(name); if (GEO.state[name] !== 'miss') out.push(name) // incertain : gardé seulement si une ville porte exactement ce nom
      }
      return
    }
    const w = seg.replace(/[^a-z0-9 -]/g, ' ').split(/\s+/).filter(Boolean)
    while (w.length && CAND_STOP.test(w[0])) w.shift()
    while (w.length && CAND_STOP.test(w[w.length - 1])) w.pop()
    if (!w.length || w.length > 4 || w.some((x) => CAND_BAD.test(x))) return
    const name = w.join(' ')
    if (name.length < 3 || (typeof ideaOf === 'function' && ideaOf(name)) || resolveCity(name) || findCities(name).found.length) return
    if (!out.includes(name)) out.push(name)
  })
  return out
}
// Une ville trouvée en ligne devient une ville de Wayline ; deux villes du même nom restent distinctes.
function geoCity(res, alias) {
  const cc = res.country_code.toUpperCase(), at = { lat: res.latitude, lon: res.longitude }, near = (k) => CITIES[k] && CITIES[k].cc === cc && kmOf(CITIES[k], at) < 40, known = resolveCity(res.name)
  if (known && near(known)) { if (alias) { CITIES[known].a = [...(CITIES[known].a || []), alias]; ALIASES = buildAliases() } return known }
  let k = 'x-' + normCity(res.name).replace(/ /g, '-') + '-' + cc.toLowerCase()
  if (CITIES[k] && !near(k)) k += '-' + Math.round(at.lat * 10) + '-' + Math.round(at.lon * 10)
  if (CITIES[k]) return k
  const c = { n: res.name, ...at, cc, tz: tzOffset(res.timezone, todayIso()), p: REGION_PRICE[COUNTRY_REGION(cc)] || 100, a: alias ? [alias] : [], custom: true, island: false, region: res.admin1 || '' }
  S.custom[k] = c; save(); addCity(k, c); ALIASES = buildAliases()
  return k
}
/* ---------- Choisir une ville : on tape, on touche (villes intégrées et recherche mondiale) ---------- */
const countryOf = (cc) => { try { return cc ? new Intl.DisplayNames(['fr'], { type: 'region' }).of(cc) : '' } catch (e) { return cc || '' } }
function cityPick(id, key, label) {
  return `<div class="field cp"><label for="${id}"><span>${label}</span></label><input id="${id}" data-input="cp" data-pick="${id}" value="${key && CITIES[key] ? esc(CITIES[key].n) : ''}" placeholder="Tapez une ville : Chartres, Séoul, Cusco…" autocomplete="off" autocapitalize="words" spellcheck="false"><div class="cp-list" id="cp-${id}" aria-live="polite">${R.cp && R.cp.id === id ? cpListHtml() : ''}</div></div>`
}
function cpListHtml() {
  const c = R.cp; if (!c || !c.q) return ''
  return c.list.map((x, n) => `<button type="button" data-act="cp-pick" data-n="${n}"><b>${esc(x.n)}</b><small>${esc([x.region, countryOf(x.cc)].filter(Boolean).join(', '))}</small></button>`).join('') + (c.st === 'pending' ? '<p class="hint"><span class="spin"></span> Recherche dans le monde entier…</p>' : c.st === 'offline' ? '<p class="hint">Pas de réseau : seules les villes intégrées sont proposées.</p>' : c.list.length ? '' : '<p class="hint">Aucune ville de ce nom. Vérifiez l\'orthographe.</p>')
}
let cpT
function cpInput(el) {
  const id = el.dataset.pick, raw = el.value.trim(), q = normCity(raw), draw = () => { const b = document.getElementById('cp-' + id); if (b) b.innerHTML = cpListHtml() }
  clearTimeout(cpT)
  if (q.length < 2) { R.cp = null; const b = document.getElementById('cp-' + id); if (b) b.innerHTML = ''; return }
  const local = [...new Set(ALIASES.filter((x) => x.a.startsWith(q)).sort((a, b) => a.a.length - b.a.length).map((x) => x.k))].slice(0, 4).map((k) => ({ key: k, n: CITIES[k].n, cc: CITIES[k].cc, lat: CITIES[k].lat, lon: CITIES[k].lon, region: (S.custom[k] || {}).region || '' }))
  const c = R.cp = { id, q, list: local, st: 'pending' }; draw()
  cpT = setTimeout(async () => {
    try {
      const j = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(raw)}&count=8&language=fr&format=json`)).json()
      for (const x of j.results || []) if (x.country_code && x.latitude != null && /^PPL/.test(x.feature_code || 'PPL') && !c.list.some((y) => kmOf(y, { lat: x.latitude, lon: x.longitude }) < 15)) c.list.push({ res: x, n: x.name, cc: x.country_code.toUpperCase(), lat: x.latitude, lon: x.longitude, region: [x.admin2, x.admin1].filter(Boolean)[0] || '' })
      c.st = 'ok'
    } catch (e) { c.st = 'offline' }
    if (R.cp === c) draw()
  }, 300)
}
const PICKS = {
  'hh-home': (k) => { editHh.home = k; render() },
  'draft-origin': (k) => { draftParse(R.draft); R.adj.origin = k; R.adj.nights = {}; R.sheet = null; render() },
  'trip-origin': (k) => { const t = trip(); startFrom(t, k); commitTrip(t); toast(`Départ de ${CITIES[k].n}.`) },
  'new-city': (k, name) => { R.cp = { id: 'new-city', key: k, name, q: '', list: [] }; document.getElementById('new-city').value = name; document.getElementById('cp-new-city').innerHTML = '' },
}
ACTIONS['cp-pick'] = (el) => {
  const c = R.cp, x = c && c.list[Number(el.dataset.n)]; if (!x) return
  R.cp = null; PICKS[c.id](x.key || geoCity(x.res), x.n)
}

/* ---------- Plusieurs foyers : un par façon de voyager ---------- */
const HH_VERS = {
  nokids: { n: 'Sans les enfants', ok: (h) => h.children.length > 0, make: () => ({ children: [] }) },
  solo: { n: 'En solo', ok: (h) => h.adults > 1 || h.children.length > 0, make: () => ({ adults: 1, children: [] }) },
  friends: { n: 'Entre amis', ok: () => true, make: () => ({ adults: 4, children: [], addr: '' }) },
  copy: { n: '', ok: () => true, make: () => ({}) },
}
const freeName = (n) => { let x = n, k = 2; while (S.households.some((h) => h.name === x)) x = `${n} ${k++}`; return x }
// Un foyer cité dans la phrase (« Rome entre amis ») est choisi d'office.
function draftHh(text) {
  const t = ' ' + normCity(text) + ' '
  return S.households.find((h) => { const n = normCity(h.name); if (n.length < 4 || resolveCity(n)) return false; const i = t.indexOf(' ' + n + ' '); return i >= 0 && !/^(jours?|nuits?|semaines?|mois|villes?|adultes?|enfants?) /.test(t.slice(i + n.length + 2)) }) || hhOf(null)
}
// Changer le foyer d'un voyage : son départ suit s'il venait du foyer d'avant et que rien n'est réservé.
function setTripHh(t, id) {
  const from = homeOf(hhOf(t)), to = homeOf(S.households.find((h) => h.id === id)), move = t.origin === from && to !== from && !t.legs.some((l) => l.booked)
  t.hhId = id; if (move) t.origin = to
  sync(t, hhOf(t), true); return move
}
function hhPickHtml(sh) {
  const cur = sh.trip ? hhOf(trip()) : hhOf(null), have = new Set(S.households.map(paxSig))
  const vers = Object.entries(HH_VERS).filter(([k, v]) => k !== 'copy' && v.ok(cur) && !have.has(paxSig(Object.assign({}, cur, v.make(cur)))))
  return `${S.households.map((h) => `<div class="hh-row ${h.id === cur.id ? 'on' : ''}"><button class="hh-main" data-act="hh-use" data-id="${h.id}" aria-pressed="${h.id === cur.id}">${hhPills(h)}<small class="hh-from">${ICON.home} ${esc(CITIES[homeOf(h)].n)}</small></button>
      <button class="btn sm" data-act="sheet" data-s="hh-edit" data-id="${h.id}" ${sh.trip ? 'data-trip="1"' : ''}>Modifier</button></div>`).join('')}
    <h3>Créer une autre version</h3>
    <div class="add-row">${vers.map(([k, v]) => `<button class="chip-btn" data-act="hh-ver" data-k="${k}">${ICON.plus} ${v.n}</button>`).join('')}<button class="chip-btn" data-act="hh-ver" data-k="copy">${ICON.copy} Copier « ${esc(cur.name)} »</button></div>
    <p class="hint">${sh.trip ? 'Le changement ne concerne que ce voyage. Les prix non réservés seront à rechercher pour ces voyageurs.' : 'Le foyer choisi sert aux prochains voyages ; ceux déjà créés gardent le leur. Vous pouvez aussi le citer dans la phrase, par exemple « Rome entre amis ».'}</p>`
}
function geocode(name) {
  const key = normCity(name)
  if (GEO.promise[key] && GEO.state[key] !== 'offline') return GEO.promise[key]
  GEO.state[key] = 'pending'
  GEO.promise[key] = fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=fr&format=json`)
    .then((r) => r.json())
    .then((j) => {
      const list = (j.results || []).filter((x) => x.country_code && x.latitude != null && (!DOUBT.has(key) || (normCity(x.name) === key && (x.population || 0) >= 1000)))
      const res = list.find((x) => /^PPL/.test(x.feature_code || '')) || list[0]
      if (!res) { GEO.state[key] = 'miss'; return null }
      const k = geoCity(res, name)
      GEO.state[key] = 'ok'
      return k
    })
    .catch(() => { GEO.state[key] = 'offline'; return null })
  return GEO.promise[key]
}
let lookupT
function scheduleLookup() {
  clearTimeout(lookupT)
  lookupT = setTimeout(() => {
    const todo = candidates(R.draft).filter((c) => !GEO.state[normCity(c)])
    if (!todo.length) return
    todo.forEach((c) => geocode(c).then(updatePreview))
    updatePreview()
  }, 450)
}

/* ---------- Dictée (si le navigateur la propose) ---------- */
function startDictation() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!SR) { toast('La dictée n\'est pas disponible dans ce navigateur. Utilisez le micro du clavier.'); return }
  const r = new SR(); r.lang = 'fr-FR'; r.interimResults = true
  const btn = document.querySelector('.mic'); btn && btn.classList.add('rec')
  r.onresult = (e) => { R.draft = Array.from(e.results).map((x) => x[0].transcript).join(' '); const ta = document.getElementById('describe'); if (ta) ta.value = R.draft; updatePreview(); scheduleLookup() }
  r.onend = () => { render() }
  r.onerror = () => toast('Dictée interrompue.')
  r.start()
}
function updatePreview() {
  const p = document.getElementById('preview'); if (p) p.innerHTML = previewChips(R.draft)
  const b = document.querySelector('[data-act="create"]'); if (b) b.disabled = !R.draft.trim()
}

/* ---------- Événements ---------- */
let drag = null, justDragged = 0
root.addEventListener('click', (e) => {
  if (Date.now() - justDragged < 350) { e.preventDefault(); return }
  const el = e.target.closest('[data-act]')
  if (!el || el.disabled) return
  const fn = ACTIONS[el.dataset.act]
  if (fn) {
    if (el.tagName === 'A') return
    e.preventDefault(); const fr = document.querySelector('.frise-scroll'); if (fr) R.friseScroll = fr.scrollLeft
    const before = UNDOABLE.has(el.dataset.act) ? snap() : null, r = fn(el)
    if (before) Promise.resolve(r).then(() => offerUndo(before))
  }
})
// Panneaux repliables des réglages : leur état survit au réaffichage.
root.addEventListener('toggle', (e) => { if (e.target.dataset && e.target.dataset.keep) R.open[e.target.dataset.keep] = e.target.open }, true)
const keepOpen = (k) => `data-keep="${k}" ${R.open[k] ? 'open' : ''}`
root.addEventListener('input', (e) => {
  const k = e.target.dataset.input
  if (k === 'draft') { R.draft = e.target.value; updatePreview(); scheduleLookup() }
  if (k === 'hh-name' && editHh) editHh.name = e.target.value
  if (k === 'hh-addr' && editHh) editHh.addr = e.target.value.trim()
  if (k === 'cp') cpInput(e.target)
})
root.addEventListener('keydown', (e) => { if (e.target.id === 'describe' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (R.draft.trim()) createTrip(R.draft) } })
root.addEventListener('change', async (e) => {
  const k = e.target.dataset.change, t = trip()
  if (k === 'adj-start' && e.target.value) { draftParse(R.draft); R.adj.start = e.target.value; updatePreview() }
  if (k === 'trip-start' && e.target.value) {
    const first = t.dateGuessed; t.start = e.target.value; delete t.dateGuessed; commitTrip(t, true)
    if (first && typeof liveReady === 'function' && liveReady() && LV.auto) searchTrip(t.id, true)
  }
  if (k === 'trip-budget') { const v = Math.round(num(e.target.value.replace(/[\s\u00a0\u202f]/g, '')) || 0); if (v > 0) t.budget = v; else delete t.budget; save(); render() }
  if (k === 'trip-round') { t.roundTrip = e.target.checked; commitTrip(t) }
  if (k === 'trip-hh') { setTripHh(t, e.target.value); save(); render() }
  if (k === 'import') {
    try { const data = JSON.parse(await e.target.files[0].text()); if (!data.trips || !data.households) throw 0; S = Object.assign(DEFAULT(), data); save(); R.view = 'home'; render(); toast('Sauvegarde ouverte.') } catch (err) { toast('Ce fichier n\'est pas une sauvegarde Wayline.') }
  }
})
// Étirer une étape de la frise au doigt (ou à la souris)
root.addEventListener('pointerdown', (e) => {
  const g = e.target.closest('[data-grip]')
  if (!g) return
  e.preventDefault(); e.stopPropagation()
  const t = trip(), i = Number(g.dataset.grip)
  drag = { i, x: e.clientX, n: t.stops[i].nights, moved: false, before: snap() }
  document.body.classList.add('dragging')
})
window.addEventListener('pointermove', (e) => {
  if (!drag) return
  const t = trip(), n = Math.max(1, Math.min(30, drag.n + Math.round((e.clientX - drag.x) / DAY_W)))
  if (n !== t.stops[drag.i].nights) {
    drag.moved = true
    t.stops[drag.i].nights = n
    sync(t, hhOf(t))
    const wrap = document.querySelector('.frise-wrap')
    if (wrap) { const sc = wrap.querySelector('.frise-scroll').scrollLeft; wrap.innerHTML = friseHtml(t, hhOf(t), issuesOf(t)); wrap.querySelector('.frise-scroll').scrollLeft = sc }
    if (navigator.vibrate) try { navigator.vibrate(8) } catch (err) {}
  }
})
const endDrag = () => {
  if (!drag) return
  document.body.classList.remove('dragging')
  if (drag.moved) { justDragged = Date.now(); S.tips.stretch = true; const fr = document.querySelector('.frise-scroll'); if (fr) R.friseScroll = fr.scrollLeft; save(); render(); toast(`${CITIES[trip().stops[drag.i].city].n} : ${trip().stops[drag.i].nights} nuit${trip().stops[drag.i].nights > 1 ? 's' : ''}.`); offerUndo(drag.before) }
  drag = null
}
window.addEventListener('pointerup', endDrag)
window.addEventListener('pointercancel', endDrag)

/* ---------- Partage d'un voyage par simple lien (le voyage est dans le lien, aucun serveur) ---------- */
const b64u = (u8) => { let bin = ''; for (let i = 0; i < u8.length; i += 32768) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
const unb64u = (s) => { const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/')), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u }
async function zip(u8, how) { const s = new Blob([u8]).stream().pipeThrough(how === 'in' ? new CompressionStream('deflate-raw') : new DecompressionStream('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer()) }
function sharePayload(t) {
  const hh = hhOf(t), tr = clone(t)
  tr.legs.forEach((l) => { delete l.real; delete l.tr; delete l.miss; delete l.ref; delete l.paid; if (l.opt && l.opt.rt) l.opt = Object.assign({}, l.opt, { rt: Object.assign({}, l.opt.rt, { token: null }) }); if (l.opt) { l.opt = Object.assign({}, l.opt); delete l.opt.book; delete l.opt.det } }); tr.stops.forEach((s) => { delete s.real; delete s.miss; if (s.stay) { delete s.stay.ref; delete s.stay.paid } })
  delete tr.demo; delete tr.ignored; delete tr.follow; delete tr.news
  const cities = {}; [tr.origin, ...tr.stops.map((s) => s.city)].forEach((k) => { if (S.custom && S.custom[k]) cities[k] = S.custom[k] })
  return { app: 'wayline', v: 1, trip: tr, hh: { name: hh.name, adults: hh.adults, children: hh.children }, cities }
}
async function shareUrlOf(t) {
  let b = new TextEncoder().encode(JSON.stringify(sharePayload(t))), z = 'j'
  if (window.CompressionStream) { try { b = await zip(b, 'in'); z = 'z' } catch (e) {} }
  return location.origin + location.pathname + '#voyage=' + z + b64u(b)
}
async function shareTrip(t) {
  if (!t) return
  R.shareUrl = await shareUrlOf(t)
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'Wayline : ' + tripTitle(t), text: 'Notre voyage ' + tripTitle(t) + ' sur Wayline', url: R.shareUrl }); return } catch (e) { if (e && e.name === 'AbortError') return }
  }
  openSheet('share', {})
}
async function receiveShared(code) {
  try {
    let b = unb64u(code.slice(1))
    if (code[0] === 'z') b = await zip(b, 'out')
    const d = JSON.parse(new TextDecoder().decode(b))
    if (!d || d.app !== 'wayline' || !d.trip || !d.hh) throw 0
    S.custom = S.custom || {}
    for (const [k, c] of Object.entries(d.cities || {})) if (!CITIES[k]) { S.custom[k] = c; addCity(k, c) }
    ALIASES = buildAliases()
    const t = d.trip
    if (!CITIES[t.origin] || t.stops.some((s) => !CITIES[s.city])) throw 0
    const sig = paxSig(d.hh)
    let hh = S.households.find((h) => paxSig(h) === sig)
    if (!hh) { hh = { id: uid(), name: String(d.hh.name || 'Voyageurs'), adults: Math.max(1, Number(d.hh.adults) || 1), children: (d.hh.children || []).map((c) => ({ id: uid(), age: Math.max(0, Math.min(17, Number(c.age) || 0)) })) }; S.households.push(hh) }
    if (!S.activeHh) S.activeHh = hh.id
    S.onboarded = true
    Object.assign(t, { id: uid(), created: Date.now(), hhId: hh.id, ignored: [], shared: true })
    S.trips.push(t); save()
    R.view = 'trip'; R.tripId = t.id; R.tab = 'frise'
    toast('Voyage reçu : ' + tripTitle(t) + '.')
  } catch (e) { toast('Ce lien de voyage est incomplet ou abîmé.') }
  history.replaceState(null, '', location.pathname + location.search)
  render()
}

/* ---------- Démarrage ---------- */
if (S.onboarded && !S.households.length) R.view = 'home'
render()
if (location.hash.startsWith('#voyage=')) window.addEventListener('DOMContentLoaded', () => receiveShared(location.hash.slice(8))) // une fois tous les fichiers chargés
document.documentElement.classList.add('ready')
if ('serviceWorker' in navigator && location.protocol !== 'file:') window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
