/* =====================================================================
   WAYLINE V1.4 – RECHERCHES RÉELLES
   Wayline cherche lui-même les vrais trajets (trains, vols, cars) et les vrais logements
   disponibles, avec leurs prix, horaires et liens de réservation, puis propose les meilleurs
   selon le foyer et les préférences. Même mécanique que l'IA de ScaniBook (V3.28) :
   V1.5 : deux fournisseurs. Google Gemini avec la recherche Google (pendant la bêta : offre gratuite,
   modèles Gemini 2.5, ~500 recherches par jour, comme ScaniBook) ou Claude (Anthropic) avec recherche
   web ; passer de l'un à l'autre = un seul réglage. Clé sur l'appareil OU serveur relais
   (la clé reste alors sur le serveur : outils/relais_ia.js).
   Un élément trouvé ainsi porte real: true, son lien (url), sa source et la date de la recherche.
   Tant qu'un élément n'a pas été cherché, il reste une estimation, signalée comme telle.
   Chargé après app.js, avant cloud.js ; partage ses variables globales.
   ===================================================================== */
'use strict'

const LVK = { provider: 'wayline.ia.provider', gkey: 'wayline.ia.gkey', gmodel: 'wayline.ia.gmodel', key: 'wayline.ia.key', relay: 'wayline.ia.relay', code: 'wayline.ia.code', model: 'wayline.ia.model', auto: 'wayline.ia.auto', use: 'wayline.ia.use' }
const LV = {
  // Offre gratuite (clé sans facturation, comme ScaniBook) : seuls les Gemini 2.5 ont la recherche Google, 500 recherches par jour.
  GMODELS: [['gemini-2.5-flash', 'Gemini 2.5 Flash (offre gratuite, conseillé pour la bêta)'], ['gemini-2.5-flash-lite', 'Gemini 2.5 Flash-Lite (offre gratuite, plus rapide)'],
    ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite (facturation activée)'], ['gemini-3.6-flash', 'Gemini 3.6 Flash (facturation activée)']],
  FREE: /^gemini-2\.5-flash/,
  MODELS: [['claude-opus-5-5', 'Claude Opus 5.5 (meilleures recherches)'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5 (plus économique)'], ['claude-haiku-5-5', 'Claude Haiku 5.5 (le moins cher)']],
  PRICE: [[/haiku/, 0.10, 0.50], [/sonnet/, 2, 10], [/opus/, 4, 20], [/gemini-2\.5-flash-lite/, 0.10, 0.40], [/gemini-2\.5-flash/, 0.30, 2.50], [/flash-lite/, 0.30, 2.50], [/gemini-3\.6-flash/, 0.75, 3.75], [/flash/, 0.75, 3.75]], USD_EUR: 0.92,
  WEB: { claude: 0.01, gemini: 0 }, // Gemini : 5 000 recherches Google gratuites par mois (au-delà 0,014 $)
  get provider() { return LS.get(LVK.provider) === 'claude' ? 'claude' : 'gemini' },
  get gkey() { return LS.get(LVK.gkey).trim() }, get gmodel() { return LS.get(LVK.gmodel) || 'gemini-2.5-flash' },
  get key() { return LS.get(LVK.key).trim() }, get relay() { return LS.get(LVK.relay).trim().replace(/\/+$/, '') }, get code() { return LS.get(LVK.code).trim() },
  get model() { return LS.get(LVK.model) || 'claude-opus-5-5' }, get auto() { return LS.get(LVK.auto) !== '0' },
  busy: {}, msg: '', queue: Promise.resolve(),
}
const LS = {
  get: (k, d = '') => { try { const v = localStorage.getItem(k); return v == null ? d : v } catch (e) { return d } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} },
  del: (k) => { try { localStorage.removeItem(k) } catch (e) {} },
  json: (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch (e) { return null } },
}
const liveReady = () => !!(LV.relay || (LV.provider === 'claude' ? LV.key : LV.gkey))
const curModel = () => (LV.provider === 'claude' ? LV.model : LV.gmodel)

/* ---------- Le point d'entrée : recherche web avec le fournisseur choisi ---------- */
function claudeWeb(task, system, prompt) { return LV.provider === 'claude' ? claudeCall(task, system, prompt) : geminiCall(task, system, prompt) }

/* ---------- Google Gemini avec la recherche Google ---------- */
async function geminiCall(task, system, prompt) {
  const relay = LV.relay, model = LV.gmodel
  const url = (relay ? relay + '/gemini' : 'https://generativelanguage.googleapis.com/v1beta') + `/models/${encodeURIComponent(model)}:generateContent`
  const headers = { 'content-type': 'application/json' }
  if (relay) { if (LV.code) headers['x-wayline-relais'] = LV.code } else headers['x-goog-api-key'] = LV.gkey
  // Toujours avec la recherche Google, même pour « Tester » : on vérifie ainsi que la clé y a droit.
  const body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }
  let r
  try { r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) }) } catch (e) { throw new Error('Connexion à l\'IA impossible (réseau ?)') }
  const d = await r.json().catch(() => ({})), msg = (d.error && d.error.message) || ''
  if (r.status === 400 && /API key/i.test(msg)) throw new Error('Clé Gemini refusée')
  if (r.status === 401 || r.status === 403) throw new Error((relay ? 'Relais refusé' : 'Clé Gemini refusée') + (msg ? ' : ' + msg : ''))
  if (r.status === 429 && /per ?day|PerDay|daily/i.test(msg)) throw new Error('Quota gratuit du jour atteint (environ 500 recherches) : reprise demain, ou facturation à activer sur la clé.')
  if ((r.status === 429 || r.status === 400) && /grounding|google_search|search tool/i.test(msg) && !LV.FREE.test(model)) throw new Error(`Avec une clé gratuite, la recherche Google n'est ouverte qu'aux modèles Gemini 2.5 : choisissez « Gemini 2.5 Flash » (ou activez la facturation).`)
  if (r.status === 429) throw new Error('Trop de recherches d\'un coup : réessayez dans une minute.')
  if (r.status === 404 || (r.status === 400 && /model/i.test(msg))) throw new Error(`Le modèle ${model} n'est plus proposé par Google : choisissez-en un autre dans Réglages › Recherches réelles.`)
  if (r.status >= 500) throw new Error('Service de recherche momentanément indisponible.')
  if (!r.ok) throw new Error(msg || 'Erreur ' + r.status)
  const c = (d.candidates || [])[0] || {}, u = d.usageMetadata || {}
  record(task, model, u.promptTokenCount || 0, (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), 0, 'gemini', LV.FREE.test(model))
  if (c.finishReason === 'SAFETY' || c.finishReason === 'PROHIBITED_CONTENT') throw new Error('La recherche a été refusée.')
  const txt = ((c.content && c.content.parts) || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('')
  return parseJson(txt)
}

/* ---------- Claude avec recherche web ---------- */
async function claudeCall(task, system, prompt) {
  const relay = LV.relay, url = relay ? relay + '/anthropic/v1/messages' : 'https://api.anthropic.com/v1/messages'
  const headers = { 'content-type': 'application/json', 'anthropic-version': '2026-10-21' }
  if (relay) { if (LV.code) headers['x-wayline-relais'] = LV.code } else { headers['x-api-key'] = LV.key; headers['anthropic-dangerous-direct-browser-access'] = 'true' }
  const body = {
    model: LV.model, max_tokens: 16000, system,
    output_config: { effort: 'low' },
    tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 6 }, { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 4 }],
    messages: [{ role: 'user', content: prompt }],
  }
  let txt = '', inTok = 0, outTok = 0, web = 0
  for (let turn = 0; turn < 4; turn++) {
    let r
    try { r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) }) } catch (e) { throw new Error('Connexion à l\'IA impossible (réseau ?)') }
    const d = await r.json().catch(() => ({})), msg = (d.error && d.error.message) || ''
    if (r.status === 401 || r.status === 403) throw new Error((relay ? 'Relais refusé' : 'Clé Claude refusée') + (msg ? ' : ' + msg : ''))
    if (r.status === 429) throw new Error('Trop de recherches d\'un coup : réessayez dans une minute.')
    if (r.status >= 500 || r.status === 529) throw new Error('Service de recherche momentanément indisponible.')
    if (!r.ok) throw new Error(msg || 'Erreur ' + r.status)
    const u = d.usage || {}
    inTok += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0); outTok += u.output_tokens || 0
    web += (u.server_tool_use && u.server_tool_use.web_search_requests) || 0
    if (d.stop_reason === 'refusal') { record(task, LV.model, inTok, outTok, web, 'claude'); throw new Error('La recherche a été refusée.') }
    txt = (d.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('')
    if (d.stop_reason !== 'pause_turn') break
    body.messages = [...body.messages, { role: 'assistant', content: d.content }] // recherche longue : on la laisse finir
  }
  record(task, LV.model, inTok, outTok, web, 'claude')
  return parseJson(txt)
}
function parseJson(txt) {
  const s = String(txt || '').replace(/```(?:json)?/g, '')
  const a = s.indexOf('{'), b = s.lastIndexOf('}')
  if (a < 0 || b < a) throw new Error('Réponse de recherche illisible.')
  return JSON.parse(s.slice(a, b + 1))
}
function record(task, model, i, o, w, prov, free) {
  const p = LV.PRICE.find(([re]) => re.test(model)) || LV.PRICE[2]
  const u = LS.json(LVK.use) || { n: 0, eur: 0, since: new Date().toISOString() }
  u.n++; if (free) { u.free = (u.free || 0) + 1; LS.set(LVK.use, JSON.stringify(u)); return } // offre gratuite : 0 €
  u.eur += ((i * p[1] + o * p[2]) / 1e6 + w * LV.WEB[prov]) * LV.USD_EUR
  LS.set(LVK.use, JSON.stringify(u))
}

/* ---------- Ce qu'on demande ---------- */
const SYS = `Tu es le moteur de recherche de Wayline, une application qui organise des voyages multidestinations.
Tu cherches sur le web de VRAIES offres actuelles (horaires, prix, disponibilités) sur les sites officiels des transporteurs, des agences et des plateformes de réservation.
Règles :
- N'invente jamais un horaire, un prix ou un lien. Si une information n'est pas trouvée, mets null.
- Les prix sont le total pour TOUT le groupe décrit, en euros (convertis si besoin et indique la devise d'origine dans "note").
- "url" est la page où l'on peut vérifier et réserver cette offre (la plus précise possible).
- "source" est le nom du site où tu as trouvé l'information.
- Range les offres de la plus recommandée à la moins recommandée pour ce groupe et ces préférences, et explique en une phrase le choix de la première dans "why".
- Réponds uniquement par un objet JSON valide, sans texte autour.`
const PREF_TXT = { prix: 'le prix le plus bas', temps: 'le temps de trajet le plus court', confort: 'le confort et la simplicité' }
const PACE_TXT = { tranquille: 'rythme tranquille', equilibre: 'rythme équilibré', intense: 'rythme intense' }
function groupTxt(hh) {
  const c = hhCounts(hh)
  return `${c.adults} adulte${c.adults > 1 ? 's' : ''}${c.kids.length ? `, enfants de ${c.kids.map((a) => (a < 1 ? 'moins d\'1 an' : a + ' ans')).join(', ')}` : ''}`
}
function legPrompt(t, i, hh) {
  const l = t.legs[i], A = CITIES[l.from], B = CITIES[l.to], modes = Object.keys(MODES).filter((m) => S.prefs.modes[m]).map((m) => MODES[m].label.toLowerCase())
  return `Trajet : de ${A.n} (${A.cc || ''}) à ${B.n} (${B.cc || ''}), le ${fmtDayLong(l.date)} (${l.date}).
Voyageurs : ${groupTxt(hh)}.
Transports acceptés : ${modes.join(', ')}. Priorité : ${PREF_TXT[S.prefs.priority] || 'le confort'}.
Trouve jusqu'à 5 vraies offres pour ce jour (trains, vols, cars selon ce qui existe vraiment), avec horaires de départ et d'arrivée en heure locale.
Format :
{"offers":[{"mode":"train|avion|bus|voiture","operator":"","name":"ex. TGV INOUI 6201 ou vol AF1234","dep":"HH:MM","arr":"HH:MM","arrDayOffset":0,"durationMin":0,"changes":0,"depStation":"","arrStation":"","price":0,"cancellable":true,"url":"","source":"","note":""}],"why":""}`
}
function stayPrompt(t, i, hh) {
  const st = t.stops[i], s = st.stay, C = CITIES[st.city], out = addDays(s.from, s.nights)
  const want = { eco: 'petit budget (studio, auberge, hôtel simple)', std: 'hôtel avec chambre familiale ou chambres communicantes', confort: 'appartement ou hôtel confortable avec plusieurs chambres' }[s.tier] || 'hôtel'
  return `Logement à ${C.n} (${C.cc || ''}), arrivée le ${s.from}, départ le ${out} (${s.nights} nuit${s.nights > 1 ? 's' : ''}).
Voyageurs : ${groupTxt(hh)}. Type recherché : ${want}. Priorité : ${PREF_TXT[S.prefs.priority] || 'le confort'}, ${PACE_TXT[S.prefs.pace] || ''}.
Trouve jusqu'à 5 vrais logements disponibles à ces dates pour tout le groupe (lits pour chacun, lit bébé si besoin), dans des quartiers pratiques.
Format :
{"offers":[{"name":"","type":"hôtel|appartement|auberge|studio","neighborhood":"","priceTotal":0,"pricePerNight":0,"rooms":1,"checkin":"15:00","checkinUntil":"22:00","checkout":"11:00","cancellable":true,"rating":"","url":"","source":"","note":""}],"why":""}`
}

/* ---------- Transformation en éléments du voyage ---------- */
const hm = (s) => { const m = /^(\d{1,2})[:h](\d{2})/.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null }
const num = (v) => { const n = typeof v === 'number' ? v : parseFloat(String(v || '').replace(/[^\d.,]/g, '').replace(',', '.')); return isFinite(n) ? n : null }
const safeUrl = (u) => /^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : null
function toLegOpt(o, k, l) {
  const mode = MODES[o.mode] ? o.mode : 'train', dep = hm(o.dep), arrMin = hm(o.arr)
  if (dep == null || (arrMin == null && !num(o.durationMin))) return null
  const A = CITIES[l.from], B = CITIES[l.to], off = Math.max(0, Math.min(2, Math.round(num(o.arrDayOffset) || 0)))
  let arr = arrMin != null ? off * 1440 + arrMin : dep + num(o.durationMin) + (B.tz - A.tz) * 60
  if (arr < dep && arrMin != null && !off) arr += 1440
  const dur = num(o.durationMin) || Math.max(10, arr - dep - (B.tz - A.tz) * 60), changes = Math.max(0, Math.round(num(o.changes) || 0))
  return {
    mode, slot: 'r' + k, key: 'real-' + k + '-' + (o.name || o.operator || mode).replace(/\W+/g, ''), dep, dur, arr, arrOff: Math.floor(arr / 1440), arrMin: ((arr % 1440) + 1440) % 1440,
    door: dur + (mode === 'avion' ? 160 : mode === 'voiture' ? 0 : 40), changes, conn: changes ? 45 : 0, price: Math.round(num(o.price) || 0),
    label: [o.operator, o.name].filter(Boolean).join(' · ') || MODES[mode].label, depSt: o.depStation || A.n, arrSt: o.arrStation || B.n,
    cancellable: !!o.cancellable, real: true, url: safeUrl(o.url), source: String(o.source || ''), note: String(o.note || ''), checked: new Date().toISOString(), noPrice: !num(o.price),
  }
}
function toStay(o, st, hh) {
  const s = st.stay, total = num(o.priceTotal) || (num(o.pricePerNight) || 0) * s.nights
  if (!o.name) return null
  return Object.assign({}, s, {
    name: String(o.name), q: String(o.neighborhood || o.type || ''), kind: String(o.type || ''), units: Math.max(1, Math.round(num(o.rooms) || 1)),
    priceNight: Math.round(num(o.pricePerNight) || total / Math.max(1, s.nights)), total: Math.round(total),
    checkin: hm(o.checkin) != null ? fmtTime(hm(o.checkin)) : s.checkin, until: hm(o.checkinUntil) != null ? fmtTime(hm(o.checkinUntil)) : s.until,
    checkout: hm(o.checkout) != null ? fmtTime(hm(o.checkout)) : s.checkout, cancellable: !!o.cancellable, booked: false,
    real: true, url: safeUrl(o.url), source: String(o.source || ''), rating: String(o.rating || ''), note: String(o.note || ''), checked: new Date().toISOString(), noPrice: !total,
  })
}

/* ---------- Recherches ---------- */
function serial(fn) { const p = LV.queue.then(fn, fn); LV.queue = p.catch(() => {}); return p }
async function searchLeg(tripId, i, apply) {
  const t = S.trips.find((x) => x.id === tripId); if (!t || !t.legs[i]) return
  const l = t.legs[i], hh = hhOf(t), k = tripId + ':leg:' + i
  LV.busy[k] = true; refresh()
  try {
    const res = await claudeWeb('trajet', SYS, legPrompt(t, i, hh))
    const opts = (res.offers || []).map((o, n) => toLegOpt(o, n, l)).filter(Boolean)
    l.real = { date: l.date, at: new Date().toISOString(), opts, why: String(res.why || '') }
    if (apply && opts.length && !l.booked) { const okM = opts.filter((o) => S.prefs.modes[o.mode]); l.opt = (okM[0] || opts[0]) }
    if (!opts.length) toast(`Aucune offre trouvée pour ${CITIES[l.from].n} → ${CITIES[l.to].n}.`)
    save()
  } catch (e) { toast(e.message) } finally { delete LV.busy[k]; refresh() }
}
async function searchStay(tripId, i, apply) {
  const t = S.trips.find((x) => x.id === tripId); if (!t || !t.stops[i] || !t.stops[i].stay) return
  const st = t.stops[i], hh = hhOf(t), k = tripId + ':stay:' + i
  LV.busy[k] = true; refresh()
  try {
    const res = await claudeWeb('logement', SYS, stayPrompt(t, i, hh))
    const opts = (res.offers || []).map((o) => toStay(o, st, hh)).filter(Boolean)
    st.real = { from: st.stay.from, nights: st.stay.nights, at: new Date().toISOString(), opts, why: String(res.why || '') }
    if (apply && opts.length && !st.stay.booked) st.stay = Object.assign({}, opts[0])
    if (!opts.length) toast(`Aucun logement trouvé à ${CITIES[st.city].n}.`)
    save()
  } catch (e) { toast(e.message) } finally { delete LV.busy[k]; refresh() }
}
function pending(t) { // éléments encore estimés
  const legs = t.legs.map((l, i) => (l.opt && !l.booked && !(l.opt.real && l.opt.mode !== 'voiture') && l.opt.mode !== 'voiture' ? i : -1)).filter((i) => i >= 0)
  const stays = t.stops.map((st, i) => (st.stay && !st.stay.booked && !st.stay.real ? i : -1)).filter((i) => i >= 0)
  return { legs, stays, n: legs.length + stays.length }
}
async function searchTrip(tripId) {
  const t = S.trips.find((x) => x.id === tripId); if (!t) return
  if (!liveReady()) { toast('Activez d\'abord les recherches réelles dans Réglages.'); R.view = 'settings'; render(); return }
  const p = pending(t); if (!p.n) { toast('Tout est déjà issu de vraies offres.'); return }
  LV.busy[tripId] = p.n; refresh()
  const jobs = [...p.legs.map((i) => () => searchLeg(tripId, i, true)), ...p.stays.map((i) => () => searchStay(tripId, i, true))]
  for (const j of jobs) { await serial(j); LV.busy[tripId] = Math.max(0, (LV.busy[tripId] || 1) - 1); refresh() }
  delete LV.busy[tripId]
  const tt = S.trips.find((x) => x.id === tripId)
  if (tt) { sync(tt, hhOf(tt)); save() }
  refresh(); toast('Vraies offres trouvées : vérifiez la frise puis « Sécuriser ».')
}
function refresh() { if (!R.sheet || ['leg', 'stay', 'stop'].includes(R.sheet.s)) render() }

/* ---------- Interface ---------- */
const realTag = (x) => x && x.real ? `<span class="tag ok" title="${esc(x.source || '')}">Offre réelle · ${new Date(x.checked).toLocaleDateString('fr-FR')}</span>` : '<span class="tag warn">Estimation</span>'
function liveBanner(t) {
  const p = pending(t), busy = LV.busy[t.id]
  if (busy) return `<div class="banner info live-b"><span class="spin"></span><div><b>Recherche des vraies offres…</b><small>Encore ${busy} élément${busy > 1 ? 's' : ''} à chercher. Vous pouvez continuer à utiliser l'app.</small></div></div>`
  if (!p.n) return ''
  return `<div class="banner warn live-b">${ICON.spark}<div><b>${p.n} élément${p.n > 1 ? 's sont' : ' est'} encore estimé${p.n > 1 ? 's' : ''}</b><small>${liveReady() ? 'Wayline peut chercher les vrais horaires, prix et logements disponibles.' : 'Activez les recherches réelles pour remplacer les estimations par de vraies offres.'}</small>
    <button class="btn sm primary" data-act="live-trip">${liveReady() ? 'Chercher les vraies offres' : 'Activer les recherches réelles'}</button></div></div>`
}
function liveLegHtml(t, i) {
  const l = t.legs[i], k = t.id + ':leg:' + i
  if (LV.busy[k]) return '<p class="hint"><span class="spin"></span> Recherche des vrais horaires et prix…</p>'
  const r = l.real && l.real.date === l.date ? l.real : null
  const head = `<h3>Vraies offres ${realTag(l.opt)}</h3>`
  if (!r) return `${head}<button class="btn primary wide" data-act="live-leg" data-i="${i}" ${l.booked ? 'disabled' : ''}>${ICON.spark} Chercher les vrais horaires et prix</button>`
  return `${head}${r.why ? `<p class="hint">${esc(r.why)}</p>` : ''}<div class="opts">${r.opts.map((x, n) => `<button class="opt ${l.opt && l.opt.key === x.key ? 'on' : ''} ${S.prefs.modes[x.mode] ? '' : 'off'}" data-act="live-pick-leg" data-i="${i}" data-n="${n}" ${l.booked ? 'disabled' : ''}>
      <div class="om">${modeIcon(x.mode)}</div><div><b>${fmtTime(x.dep)} → ${fmtTime(x.arrMin)}${x.arrOff ? ' <sup>+' + x.arrOff + '</sup>' : ''}</b><small>${esc(x.label)} · ${fmtDur(x.dur)}${x.changes ? ` · ${x.changes} changement${x.changes > 1 ? 's' : ''}` : ' · direct'}</small><small class="st">${esc(x.depSt)} → ${esc(x.arrSt)}${x.source ? ' · ' + esc(x.source) : ''}</small></div>
      <span>${x.noPrice ? 'prix ?' : euro(x.price)}</span></button>`).join('')}</div>
    <p class="hint">Trouvé le ${new Date(r.at).toLocaleString('fr-FR')}. Les prix bougent : confirmez sur le site avant de payer. <button class="link sm" data-act="live-leg" data-i="${i}">Relancer</button></p>`
}
function liveStayHtml(t, i) {
  const st = t.stops[i], k = t.id + ':stay:' + i
  if (LV.busy[k]) return '<p class="hint"><span class="spin"></span> Recherche des logements disponibles…</p>'
  const r = st.real && st.stay && st.real.from === st.stay.from && st.real.nights === st.stay.nights ? st.real : null
  const head = `<h3>Vrais logements ${realTag(st.stay)}</h3>`
  if (!r) return `${head}<button class="btn primary wide" data-act="live-stay" data-i="${i}" ${st.stay && st.stay.booked ? 'disabled' : ''}>${ICON.spark} Chercher les logements disponibles</button>`
  return `${head}${r.why ? `<p class="hint">${esc(r.why)}</p>` : ''}<div class="opts">${r.opts.map((x, n) => `<button class="opt ${st.stay && st.stay.real && st.stay.name === x.name ? 'on' : ''}" data-act="live-pick-stay" data-i="${i}" data-n="${n}" ${st.stay && st.stay.booked ? 'disabled' : ''}>
      <div><b>${esc(x.name)}</b><small>${esc([x.kind, x.q, x.rating].filter(Boolean).join(' · '))} · ${x.cancellable ? 'annulable' : 'non annulable'}</small><small class="st">${esc(x.source || '')}${x.note ? ' · ' + esc(x.note) : ''}</small></div>
      <span>${x.noPrice ? 'prix ?' : euro(x.total)}</span></button>`).join('')}</div>
    <p class="hint">Trouvé le ${new Date(r.at).toLocaleString('fr-FR')}. Disponibilités et prix à confirmer sur le site. <button class="link sm" data-act="live-stay" data-i="${i}">Relancer</button></p>`
}
function liveOffer(x) { return x && x.real && x.url ? { p: x.source || 'Voir l\'offre', url: x.url } : null }
function liveSettingsHtml() {
  const u = LS.json(LVK.use), gem = LV.provider === 'gemini'
  const keyBox = gem
    ? `<label class="field"><span>Clé API Gemini</span><input id="lv-gkey" data-live="gkey" type="password" value="" placeholder="${LV.gkey ? 'enregistrée sur cet appareil' : 'AIza…'}" autocomplete="off"></label>
      <p class="hint">À créer sur aistudio.google.com › Get API key, sans facturation : <b>offre gratuite</b>, environ 500 recherches par jour avec les modèles Gemini 2.5, comme ScaniBook. Avec l'offre gratuite, Google peut utiliser les demandes (villes, dates, composition du foyer) pour améliorer ses produits : à signaler aux bêta-testeurs. Plus tard, activer la facturation ouvre les modèles Gemini 3 (5 000 recherches gratuites par mois, ensuite quelques dixièmes de centime).</p>`
    : `<label class="field"><span>Clé API Claude</span><input id="lv-key" data-live="key" type="password" value="" placeholder="${LV.key ? 'enregistrée sur cet appareil' : 'sk-ant-…'}" autocomplete="off"></label>
      <p class="hint">À créer sur console.anthropic.com › API Keys, avec un plafond de dépenses mensuel. L'abonnement Claude Pro ne couvre pas cet usage.</p>`
  const models = gem ? LV.GMODELS : LV.MODELS
  return `<section id="lv-set"><h2>Recherches réelles <span class="beta">bêta</span></h2>
    <p class="hint">Wayline cherche lui-même les vrais trains, vols, cars et logements disponibles, avec prix, horaires et liens de réservation, puis vous propose les meilleurs. Comme l'IA de ScaniBook.</p>
    <h3>Fournisseur</h3>
    <div class="seg"><button class="${gem ? 'on' : ''}" data-act="live-prov" data-v="gemini"><b>Google Gemini</b><small>bêta, gratuit</small></button><button class="${gem ? '' : 'on'}" data-act="live-prov" data-v="claude"><b>Claude</b><small>définitif, ~2 à 3 centimes</small></button></div>
    <label class="field"><span>Serveur relais (recommandé pour les bêta-testeurs)</span><input id="lv-relay" data-live="relay" value="${esc(LV.relay)}" placeholder="https://wayline-ia.mon-compte.workers.dev" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label class="field"><span>Code d'accès au relais</span><input id="lv-code" data-live="code" type="password" value="" placeholder="${LV.code ? 'enregistré sur cet appareil' : 'facultatif'}" autocomplete="off"></label>
    <details class="cl-how" ${LV.relay ? '' : 'open'}><summary>Ou : votre propre clé ${gem ? 'Gemini' : 'Claude'} sur cet appareil</summary>${keyBox}</details>
    <label class="field"><span>Modèle</span><select id="lv-model" data-live="model">${models.map(([v, l]) => `<option value="${v}" ${curModel() === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" id="lv-auto" data-live="auto" ${LV.auto ? 'checked' : ''}> Chercher automatiquement les vraies offres à la création d'un voyage</label>
    <div class="row-btns"><button class="btn primary" data-act="live-test">Tester</button>${LV.key || LV.gkey || LV.code ? '<button class="btn sm" data-act="live-forget">Oublier les clés et le code</button>' : ''}</div>
    <p class="hint" id="lv-msg" aria-live="polite">${esc(LV.msg)}</p>
    <p class="hint">${liveReady() ? `État : <b>activées</b> (${gem ? 'Gemini' : 'Claude'}, ${LV.relay ? 'serveur relais' : 'clé sur cet appareil'}).` : 'État : <b>désactivées</b> (prix et horaires estimés).'}${u ? ` Consommation depuis le ${new Date(u.since).toLocaleDateString('fr-FR')} : ${u.n} recherche${u.n > 1 ? 's' : ''}${u.free ? ` (dont ${u.free} avec l'offre gratuite, 0 €)` : ''}, environ ${u.eur.toFixed(2).replace('.', ',')} €.` : ''}</p>
  </section>`
}
function liveSave() {
  const v = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : null }
  const relay = v('lv-relay'), code = v('lv-code'), key = v('lv-key'), gkey = v('lv-gkey'), model = v('lv-model'), auto = document.getElementById('lv-auto')
  if (relay != null) { if (relay && !/^https:\/\//i.test(relay)) { LV.msg = 'L\'adresse du relais doit commencer par https://'; } else LS.set(LVK.relay, relay) }
  if (code) LS.set(LVK.code, code)
  if (key) LS.set(LVK.key, key)
  if (gkey) LS.set(LVK.gkey, gkey)
  if (model) LS.set(LV.provider === 'claude' ? LVK.model : LVK.gmodel, model)
  if (auto) LS.set(LVK.auto, auto.checked ? '1' : '0')
}
// Pas de nouveau rendu ici : l'événement « change » arrive aussi pendant un rendu (champ qui perd le focus).
root.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.live) liveSave() })

Object.assign(ACTIONS, {
  'live-trip': () => { if (!liveReady()) { R.view = 'settings'; render(); setTimeout(() => { const el = document.getElementById('lv-set'); if (el) el.scrollIntoView({ behavior: 'smooth' }) }, 50); return } searchTrip(R.tripId) },
  'live-leg': (el) => serial(() => searchLeg(R.tripId, Number(el.dataset.i), false)),
  'live-stay': (el) => serial(() => searchStay(R.tripId, Number(el.dataset.i), false)),
  'live-pick-leg': (el) => { const t = trip(), l = t.legs[Number(el.dataset.i)], o = l.real && l.real.opts[Number(el.dataset.n)]; if (!o) return; l.opt = o; commitTrip(t); toast('Offre réelle choisie.') },
  'live-pick-stay': (el) => { const t = trip(), st = t.stops[Number(el.dataset.i)], o = st.real && st.real.opts[Number(el.dataset.n)]; if (!o) return; st.stay = Object.assign({}, o); commitTrip(t); toast('Logement réel choisi.') },
  'live-test': async () => {
    liveSave()
    if (!liveReady()) { LV.msg = 'Renseignez un serveur relais ou une clé.'; return render() }
    LV.msg = 'Test en cours…'; render()
    try { const r = await claudeWeb('test', 'Réponds uniquement par du JSON valide.', 'Réponds {"ok":true} sans faire de recherche.'); LV.msg = r && r.ok ? `✔ Recherches réelles opérationnelles (${LV.provider === 'claude' ? 'Claude' : 'Gemini'}).` : '⚠ Réponse inattendue.' } catch (e) { LV.msg = '⚠ ' + e.message }
    render()
  },
  'live-forget': () => { if (!confirmInline('live-forget')) return; [LVK.key, LVK.gkey, LVK.code].forEach(LS.del); LV.msg = 'Clés et code effacés de cet appareil.'; render() },
  'live-prov': (el) => { liveSave(); LS.set(LVK.provider, el.dataset.v); LV.msg = ''; render() },
})

/* Après la création d'un voyage : recherche automatique des vraies offres */
const createTrip0 = createTrip
createTrip = async function (text) {
  const before = new Set(S.trips.map((t) => t.id))
  await createTrip0(text)
  const t = S.trips.find((x) => !before.has(x.id))
  if (t && liveReady() && LV.auto) searchTrip(t.id)
}
