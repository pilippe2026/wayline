/* =====================================================================
   WAYLINE V1.4 – RECHERCHES RÉELLES
   Wayline cherche lui-même les vrais trajets (trains, vols, cars) et les vrais logements
   disponibles, avec leurs prix, horaires et liens de réservation, puis propose les meilleurs
   selon le foyer et les préférences. Même mécanique que l'IA de ScaniBook (V3.28) :
   V1.5 : deux fournisseurs. Google Gemini avec la recherche Google (pendant la bêta : clé gratuite,
   choix des modèles comme ScaniBook, voir plus bas) ou Claude (Anthropic) avec recherche
   web ; passer de l'un à l'autre = un seul réglage. Clé sur l'appareil OU serveur relais
   (la clé reste alors sur le serveur : relais/index.js).
   Un élément trouvé ainsi porte real: true, son lien (url), sa source et la date de la recherche.
   Tant qu'un élément n'a pas été cherché, il reste une estimation, signalée comme telle.
   Chargé après app.js, avant cloud.js ; partage ses variables globales.
   ===================================================================== */
'use strict'

const LVK = { provider: 'wayline.ia.provider', gkey: 'wayline.ia.gkey', gmodel: 'wayline.ia.gmodel', geco: 'wayline.ia.geco', key: 'wayline.ia.key', relay: 'wayline.ia.relay', code: 'wayline.ia.code',
  model: 'wayline.ia.model', ceco: 'wayline.ia.ceco', auto: 'wayline.ia.auto', use: 'wayline.ia.use', models: 'wayline.ia.models', dead: 'wayline.ia.dead' }
const LV = {
  CLAUDE: [['claude-opus-5-6', 'Claude Opus 5.6 (meilleures recherches)'], ['claude-sonnet-5-6', 'Claude Sonnet 5.6 (plus économique)'], ['claude-haiku-5-5', 'Claude Haiku 5.5 (le moins cher)']],
  /* prix publics, dollars par million de jetons (entrée, sortie) : coût estimé au tarif payant (0 € avec une clé Gemini gratuite) */
  PRICE: [[/haiku/, 0.10, 0.50], [/sonnet/, 2, 10], [/opus/, 4, 20], [/gemini-2\.5-flash-lite/, 0.10, 0.40], [/gemini-2\.5-flash/, 0.30, 2.50], [/flash-lite/, 0.30, 2.50], [/flash/, 0.75, 3.75], [/pro/, 2, 12]], USD_EUR: 0.92,
  WEB: { claude: 0.01, gemini: 0 },
  get provider() { return LS.get(LVK.provider) === 'claude' ? 'claude' : 'gemini' },
  get gkey() { return LS.get(LVK.gkey).trim() },
  get key() { return LS.get(LVK.key).trim() }, get relay() { return LS.get(LVK.relay).trim().replace(/\/+$/, '') }, get code() { return LS.get(LVK.code).trim() },
  get auto() { return LS.get(LVK.auto) !== '0' },
  busy: {}, msg: '', queue: Promise.resolve(), told: new Set(),
}
const LS = {
  get: (k, d = '') => { try { const v = localStorage.getItem(k); return v == null ? d : v } catch (e) { return d } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} },
  del: (k) => { try { localStorage.removeItem(k) } catch (e) {} },
  json: (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch (e) { return null } },
}
const aiReady = () => !!(LV.relay || (LV.provider === 'claude' ? LV.key : LV.gkey))
const liveReady = () => srcReady() || aiReady() // V2.0 : la source directe (js/offers.js) d'abord, l'IA en secours

/* ---------- Modèles Gemini : comme ScaniBook (V2.81 et V3.28) ----------
   Liste par défaut, la plus récente d'abord ; mise à jour chaque jour à partir des modèles que Google
   propose réellement pour la clé. Modèle principal = le premier « flash » stable, FIGÉ ensuite : quand un
   plus récent sort, Wayline le signale sans en changer. Modèle « éco » (moins cher) pour les tâches de fond.
   Un modèle refusé (retiré, ou sans recherche Google pour cette clé, par exemple une clé gratuite) est
   écarté pour cette clé et remplacé par un modèle de même famille ou moins cher, jamais plus cher, et c'est dit. */
const GDEF = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-flash-lite']
const keyTag = () => (LV.relay ? 'relais' : LV.gkey.slice(-6))
const GM = {
  get list() { const c = LS.json(LVK.models); return c && c.k === keyTag() && c.list && c.list.length ? c.list : GDEF },
  get dead() { const d = LS.json(LVK.dead); return d && d.k === keyTag() ? d.m || {} : {} },
}
const gfam = (m) => (/flash-lite/.test(m) ? 'eco' : /pro/.test(m) ? 'top' : 'main')
const gver = (m) => parseFloat((/gemini-(\d+(?:\.\d+)?)/.exec(m) || [])[1] || 0)
const gstable = (m) => !/preview|exp|latest/.test(m)
const gcost = (m) => { const p = LV.PRICE.find((x) => x[0].test(m)); return p ? p[1] + p[2] / 4 : 1 }
const gok = (m) => !GM.dead[m]
const gdefMain = () => GM.list.find((m) => gfam(m) === 'main' && gstable(m) && gok(m)) || GM.list.find(gok) || GDEF[0]
const gdefEco = () => GM.list.find((m) => gfam(m) === 'eco' && gstable(m) && gok(m)) || ''
function mainModel() {
  if (LV.provider === 'claude') return LS.get(LVK.model) || 'claude-opus-5-6'
  const m = LS.get(LVK.gmodel); return m && gok(m) ? m : gdefMain()
}
function ecoModel() {
  if (LV.provider === 'claude') return LS.get(LVK.ceco) || 'claude-haiku-5-5'
  const s = LS.get(LVK.geco); if (s === 'main') return mainModel()
  const m = s && gok(s) ? s : gdefEco(); return m && gcost(m) <= gcost(mainModel()) ? m : mainModel()
}
const ECO_TASKS = new Set(['test', 'auto'])
const modelFor = (task) => (ECO_TASKS.has(task) ? ecoModel() : mainModel())
const curModel = mainModel
function gfallbacks(model) {
  const c = gcost(model), f = gfam(model)
  return GM.list.filter((m) => m !== model && gok(m) && gcost(m) <= c + 1e-9)
    .sort((a, b) => (gfam(b) === f) - (gfam(a) === f) || gcost(b) - gcost(a) || gstable(b) - gstable(a))
}
function gnewer() { if (LV.provider === 'claude') return ''; const cur = mainModel(), f = gfam(cur); return GM.list.find((m) => m !== cur && gfam(m) === f && gstable(m) && gver(m) > gver(cur) && gok(m)) || '' }
function gpin() { if (LV.provider === 'gemini' && !LS.get(LVK.gmodel)) LS.set(LVK.gmodel, gdefMain()) }
function gmarkDead(m, why) {
  const d = GM.dead; d[m] = why; LS.set(LVK.dead, JSON.stringify({ k: keyTag(), m: d }))
  if (LS.get(LVK.gmodel) === m) { const alt = gfallbacks(m)[0]; if (alt) LS.set(LVK.gmodel, alt) }
}
const grank = (id) => -gver(id) * 10 + (/flash-lite/.test(id) ? 1 : /flash/.test(id) ? 0 : /pro/.test(id) ? 2 : 3) + (/preview|exp/.test(id) ? 5 : 0)
async function gmodels(force) { // modèles réellement proposés par Google pour cette clé (une fois par jour)
  if (!LV.gkey || LV.relay || !navigator.onLine) return GM.list
  const c = LS.json(LVK.models)
  if (!force && c && c.k === keyTag() && Date.now() - c.t < 864e5) return GM.list
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': LV.gkey } })
    if (!r.ok) return GM.list
    const d = await r.json(), list = (d.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((id) => /^gemini-\d/.test(id) && /flash|pro/.test(id) && !/embedding|tts|image|live|audio|native|robotics|computer|learnlm|aqa|thinking-exp|transcribe|translate/i.test(id))
      .sort((a, b) => grank(a) - grank(b)).slice(0, 8)
    if (list.length) {
      LS.set(LVK.models, JSON.stringify({ t: Date.now(), k: keyTag(), list }))
      const cur = LS.get(LVK.gmodel)
      if (cur && !list.includes(cur)) { const alt = list.find((m) => gfam(m) === gfam(cur) && gok(m)) || gfallbacks(cur)[0] || gdefMain(); LS.set(LVK.gmodel, alt); toast(`Modèle « ${cur} » retiré par Google : Wayline utilise « ${alt} ».`) }
    }
  } catch (e) {}
  return GM.list
}

/* ---------- Le point d'entrée : recherche web avec le fournisseur choisi ---------- */
/* Mémoire des recherches (V1.9) : la même recherche refaite dans les 6 heures répond tout de suite, sans appel. */
const CACHE_K = 'wayline.ia.cache', CACHE_MS = 6 * 3600 * 1000, KEEP_MS = 24 * 3600 * 1000 // les offres des sites se gardent 24 h, chaque recherche étant comptée
function cacheGet(k, ms = CACHE_MS) { const c = LS.json(CACHE_K) || {}, x = c[k]; return x && Date.now() - x.at < ms ? x.o : null }
function cachePut(k, o) {
  const c = LS.json(CACHE_K) || {}; c[k] = { at: Date.now(), o }
  const keys = Object.keys(c).filter((x) => Date.now() - c[x].at < KEEP_MS).sort((a, b) => c[b].at - c[a].at).slice(0, 80)
  const out = {}; keys.forEach((x) => (out[x] = c[x])); LS.set(CACHE_K, JSON.stringify(out))
}
async function claudeWeb(task, system, prompt) {
  if (task === 'test') return claudeWeb0(task, system, prompt)
  // Mémoire propre à la clé (ou au relais) et au modèle : changer de clé ou de modèle refait une vraie recherche.
  const k = LV.provider + ':' + hash([LV.relay, LV.provider === 'claude' ? LV.key.slice(-6) : LV.gkey.slice(-6), LV.provider === 'claude' ? '' : LS.get(LVK.gmodel), system, prompt].join('|'))
  const fresh = LV.fresh; LV.fresh = false
  const hit = !fresh && cacheGet(k); if (hit) return hit
  const o = await claudeWeb0(task, system, prompt)
  if (o && (o.offers || o.legs || o.stays || o.stops)) cachePut(k, o)
  return o
}
async function claudeWeb0(task, system, prompt) {
  if (LV.provider === 'claude') return claudeCall(task, system, prompt)
  await gmodels(); gpin()
  const first = modelFor(task), chain = [first, ...gfallbacks(first)]
  let last = ''
  for (const model of chain) {
    for (let a = 0; a < 4; a++) {
      const res = await geminiCall(model, task, system, prompt)
      // Offre gratuite : Google limite le nombre de recherches par minute. On attend le délai qu'il indique, puis on reprend.
      if (res.wait && a < 3) { last = res.err; await pauseFor(res.wait * (a ? 1.5 : 1)); continue }
      if (res.wait || res.next) { last = res.err; if (res.dead) gmarkDead(model, res.err); break }
      if (model !== first) gswitched(first, model, last)
      return res.o
    }
  }
  // Plus aucun modèle : c'est le cas des clés gratuites récentes (Google leur a fermé la recherche). Réessayer n'y changerait rien.
  if (LV.provider === 'gemini' && !LV.relay && chain.every((m) => !gok(m))) throw new Error('Google n\'autorise plus la recherche gratuite avec cette clé : passez à « Vraies offres » dans Réglages')
  throw new Error(last || 'Recherche indisponible')
}
function gswitched(from, to, why) { // passage à un autre modèle : toujours dit, jamais vers un modèle plus cher
  const k = from + '>' + to; if (LV.told.has(k)) return; LV.told.add(k)
  toast(`Modèle « ${from} » indisponible${why ? ' (' + why + ')' : ''} : Wayline utilise « ${to} » (même famille ou moins cher).`)
}

/* Rythme : l'offre gratuite de Gemini n'accepte que quelques recherches par minute ; on les espace. */
const GAP_MS = () => (LS.get('wayline.ia.gap') !== '' ? Number(LS.get('wayline.ia.gap')) : LV.provider === 'gemini' && !LV.relay ? 7000 : 1200)
async function pace() {
  const wait = (LV.lastCall || 0) + GAP_MS() - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  LV.lastCall = Date.now()
}
async function pauseFor(ms) {
  ms = Math.max(2000, Math.min(65000, ms))
  LV.pauseUntil = Date.now() + ms; refresh()
  const tick = setInterval(() => { const el = document.getElementById('live-pause'); if (el) el.textContent = Math.max(0, Math.ceil((LV.pauseUntil - Date.now()) / 1000)) }, 1000)
  await new Promise((r) => setTimeout(r, ms))
  clearInterval(tick); LV.pauseUntil = 0; LV.lastCall = Date.now(); refresh()
}

/* ---------- Google Gemini avec la recherche Google ---------- */
async function geminiCall(model, task, system, prompt) {
  await pace()
  const relay = LV.relay
  const url = (relay ? relay + '/gemini' : 'https://generativelanguage.googleapis.com/v1beta') + `/models/${encodeURIComponent(model)}:generateContent`
  const headers = { 'content-type': 'application/json' }
  if (relay) { if (LV.code) headers['x-wayline-relais'] = LV.code } else headers['x-goog-api-key'] = LV.gkey
  // Toujours avec la recherche Google, même pour « Tester » : on vérifie ainsi que la clé y a droit avec ce modèle.
  const body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }] }
  if (task !== 'lecture') body.tools = [{ google_search: {} }]
  // Rapidité (V1.9) : pas de « réflexion » avant de répondre ; la recherche Google fait le travail. Réglage connu des modèles 2.5.
  if (/gemini-2\.5-flash/.test(model)) body.generationConfig = { thinkingConfig: { thinkingBudget: 0 } }
  let r
  try { r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) }) } catch (e) { throw new Error('Connexion à l\'IA impossible (réseau ?)') }
  const d = await r.json().catch(() => ({})), msg = (d.error && d.error.message) || ''
  if (r.status === 400 && /API key/i.test(msg)) throw new Error('Clé Gemini refusée')
  if (r.status === 401 || (r.status === 403 && !/grounding|search/i.test(msg))) throw new Error((relay ? 'Relais refusé' : 'Clé Gemini refusée') + (msg ? ' : ' + msg : ''))
  if ([400, 403, 429].includes(r.status) && /grounding|google[_ ]search|search tool/i.test(msg)) return { next: true, dead: true, err: 'pas de recherche Google avec cette clé' }
  if (r.status === 404 || (r.status === 400 && /model/i.test(msg))) return { next: true, dead: true, err: /new users/i.test(msg) ? 'fermé par Google aux nouveaux utilisateurs' : 'modèle retiré' }
  const det = JSON.stringify((d.error && d.error.details) || [])
  // « limit: 0 » : cette clé n'a aucun droit à la recherche avec ce modèle ; attendre ne sert à rien.
  if (r.status === 429 && body.tools && /limit: ?0\b/.test(msg)) return { next: true, dead: true, err: 'pas de recherche Google avec cette clé' }
  if (r.status === 429 && /per ?day|PerDay|daily/i.test(msg + det) && !/per ?minute|PerMinute/i.test(msg + det)) return { next: true, err: 'quota gratuit du jour atteint' }
  if (r.status === 429 || r.status >= 500) {
    const ri = ((d.error && d.error.details) || []).find((x) => String(x['@type'] || '').includes('RetryInfo'))
    const delay = ri ? parseFloat(ri.retryDelay) * 1000 + 800 : r.status === 429 ? 30000 : 4000
    return { wait: delay, err: r.status === 429 ? 'limite de l\'offre gratuite (recherches par minute)' : 'service momentanément indisponible' }
  }
  if (!r.ok) throw new Error(msg || 'Erreur ' + r.status)
  const c = (d.candidates || [])[0] || {}, u = d.usageMetadata || {}
  record(task, model, u.promptTokenCount || 0, (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), 0, 'gemini')
  if (c.finishReason === 'SAFETY' || c.finishReason === 'PROHIBITED_CONTENT') throw new Error('La recherche a été refusée.')
  const txt = ((c.content && c.content.parts) || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('')
  return { o: parseJson(txt) }
}

/* ---------- Claude avec recherche web ---------- */
async function claudeCall(task, system, prompt) {
  const relay = LV.relay, url = relay ? relay + '/anthropic/v1/messages' : 'https://api.anthropic.com/v1/messages'
  const headers = { 'content-type': 'application/json', 'anthropic-version': '2026-10-21' }
  if (relay) { if (LV.code) headers['x-wayline-relais'] = LV.code } else { headers['x-api-key'] = LV.key; headers['anthropic-dangerous-direct-browser-access'] = 'true' }
  const body = {
    model: modelFor(task), max_tokens: 16000, system,
    output_config: { effort: 'low' },
    tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 6 }, { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 4 }],
    messages: [{ role: 'user', content: prompt }],
  }
  let txt = '', inTok = 0, outTok = 0, web = 0, waits = 0
  for (let turn = 0; turn < 4; turn++) {
    let r
    try { r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) }) } catch (e) { throw new Error('Connexion à l\'IA impossible (réseau ?)') }
    const d = await r.json().catch(() => ({})), msg = (d.error && d.error.message) || ''
    if (r.status === 401 || r.status === 403) throw new Error((relay ? 'Relais refusé' : 'Clé Claude refusée') + (msg ? ' : ' + msg : ''))
    if (r.status === 429 && waits++ < 3) { await pauseFor((parseFloat(r.headers.get('retry-after')) || 30) * 1000); turn--; continue }
    if (r.status === 429) throw new Error('Limite de recherches atteinte : réessayez dans une minute.')
    if (r.status >= 500 || r.status === 529) throw new Error('Service de recherche momentanément indisponible.')
    if (!r.ok) throw new Error(msg || 'Erreur ' + r.status)
    const u = d.usage || {}
    inTok += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0); outTok += u.output_tokens || 0
    web += (u.server_tool_use && u.server_tool_use.web_search_requests) || 0
    if (d.stop_reason === 'refusal') { record(task, body.model, inTok, outTok, web, 'claude'); throw new Error('La recherche a été refusée.') }
    txt = (d.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('')
    if (d.stop_reason !== 'pause_turn') break
    body.messages = [...body.messages, { role: 'assistant', content: d.content }] // recherche longue : on la laisse finir
  }
  record(task, body.model, inTok, outTok, web, 'claude')
  return parseJson(txt)
}
function parseJson(txt) {
  const s = String(txt || '').replace(/```(?:json)?/g, '')
  const a = s.indexOf('{'), b = s.lastIndexOf('}')
  if (a < 0 || b < a) throw new Error('Réponse de recherche illisible.')
  return JSON.parse(s.slice(a, b + 1))
}
function record(task, model, i, o, w, prov) {
  const p = LV.PRICE.find(([re]) => re.test(model)) || LV.PRICE[2]
  const u = LS.json(LVK.use) || { n: 0, eur: 0, since: new Date().toISOString() }
  u.n++; u.eur += ((i * p[1] + o * p[2]) / 1e6 + w * LV.WEB[prov]) * LV.USD_EUR
  LS.set(LVK.use, JSON.stringify(u))
}

/* ---------- Ce qu'on demande ---------- */
const SYS = `Tu es le moteur de recherche de Wayline, une application qui organise des voyages multidestinations.
Tu cherches sur le web de VRAIES offres actuelles (horaires, prix, disponibilités) sur les sites officiels des transporteurs, des agences et des plateformes de réservation.
Règles :
- N'invente jamais un horaire, un prix ou un lien. Si une information n'est pas trouvée, mets null.
- Les prix sont le total pour TOUT le groupe décrit, en euros (convertis si besoin et indique la devise d'origine dans "note").
- Cherche d'abord sur les sites officiels des transporteurs et des hôtels, puis sur les grandes plateformes reconnues (Booking.com, Airbnb, Trainline, Skyscanner, BlaBlaCar…). Évite les agences en ligne peu fiables (frais cachés, remboursements difficiles, correspondances non garanties) et ne propose jamais un site inconnu sans le signaler dans "note".
- À service égal, préfère le tarif le plus bas.
- "url" est la page de résultats ou de l'offre elle-même, avec le trajet ou la ville, les dates et les voyageurs déjà remplis. Jamais la page d'accueil d'un site. Si tu n'as pas ce lien, mets null.
- "source" est le nom du site où l'on réserve.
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
Format ("iata" : codes IATA en minuscules de l'aéroport principal de départ et d'arrivée, null s'il n'y en a pas) :
{"iata":{"from":"","to":""},"offers":[{"mode":"train|avion|bus|voiture","operator":"","name":"ex. TGV INOUI 6201 ou vol AF1234","dep":"HH:MM","arr":"HH:MM","arrDayOffset":0,"durationMin":0,"changes":0,"depStation":"","arrStation":"","price":0,"cancellable":true,"url":"","source":"","note":""}],"why":""}`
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
    door: dur + (mode === 'avion' ? 160 : mode === 'voiture' ? 0 : 40), changes, conn: changes ? num(o.conn) || 45 : 0, price: Math.round(num(o.price) || 0),
    label: [o.operator, o.name].filter(Boolean).join(' · ') || MODES[mode].label, depSt: o.depStation || A.n, arrSt: o.arrStation || B.n,
    cancellable: !!o.cancellable, real: true, url: safeUrl(o.url), source: String(o.source || ''), note: String(o.note || ''), checked: new Date().toISOString(), noPrice: !num(o.price), rt: o.rt || null, agent: o.agent || '', ins: o.ins || null, book: o.book || null, pair: o.pair || null,
    parts: o.parts || null, feed: o.feed || 0, gap: o.gap || '', half: !!o.half,
  }
}
function toStay(o, st, hh) {
  const s = st.stay, total = num(o.priceTotal) || (num(o.pricePerNight) || 0) * s.nights
  if (!o.name) return null
  return Object.assign({}, s, {
    name: String(o.name), q: String(o.neighborhood || o.type || ''), kind: String(o.type || ''), units: Math.max(1, Math.round(num(o.rooms) || 1)),
    priceNight: Math.round(num(o.pricePerNight) || total / Math.max(1, s.nights)), total: Math.round(total),
    checkin: hm(o.checkin) != null ? fmtTime(hm(o.checkin)) : s.checkin, until: hm(o.checkinUntil) != null ? fmtTime(hm(o.checkinUntil)) : s.until,
    checkout: hm(o.checkout) != null ? fmtTime(hm(o.checkout)) : s.checkout, inKnown: hm(o.checkin) != null, untilKnown: hm(o.checkinUntil) != null, outKnown: hm(o.checkout) != null, ref: '', paid: null, addr: '', cancellable: !!o.cancellable, cancelUntil: o.cancelUntil || null, noPrepay: !!o.noPrepay, meal: String(o.meal || ''), taxIn: !!o.taxIn, agent: o.agent || '', booked: false,
    gps: o.gps || null, real: true, url: safeUrl(o.url), source: String(o.source || ''), rating: String(o.rating || ''), note: String(o.note || ''), checked: new Date().toISOString(), noPrice: !total,
  })
}

// Fiabilité du site, lien qui mène à la recherche (et non à l'accueil), classement prix + fiabilité.
function tidy(opts, links, priceOf) {
  opts.forEach((o) => { o.url = fixUrl(o.url, links); o.trust = trustOf(o.url, o.source); if (o.agent && TRUST_LV[trustOf('', o.agent)].rank === 3) o.trust = 'prudence' }) // vendu par une agence peu fiable, même via un bon comparateur
  const out = rankOffers(opts, priceOf, S.prefs.priority === 'prix' && !(typeof QUICK !== 'undefined' && QUICK))
  const ok = out.filter((o) => TRUST_LV[o.trust].rank <= 1 && priceOf(o) > 0)
  if (ok.length) { const best = ok.reduce((a, b) => (priceOf(b) < priceOf(a) ? b : a)); best.bestPrice = true }
  return out
}
const bestTag = (x) => x.bestPrice ? '<span class="tag ok">Meilleur prix fiable</span>' : ''

/* ---------- Recherches ---------- */
function serial(fn) { const p = LV.queue.then(fn, fn); LV.queue = p.catch(() => {}); return p }
function applyLeg(t, i, res, apply, hh) {
  const l = t.legs[i]
  if (res.iata && typeof res.iata === 'object') l.iata = { from: iataOk(res.iata.from) ? String(res.iata.from).toLowerCase() : null, to: iataOk(res.iata.to) ? String(res.iata.to).toLowerCase() : null }
  const opts = tidy((res.offers || []).map((o, n) => toLegOpt(o, n, l)).filter(Boolean), legLinks(t, hh, i), (o) => o.price)
  l.real = { date: l.date, at: new Date().toISOString(), opts, why: String(res.why || '') }
  if (apply && opts.length && !l.booked) { const okM = opts.filter((o) => S.prefs.modes[o.mode]); l.opt = (okM[0] || opts[0]) }
  return opts.length
}
function applyStay(t, i, res, apply, hh) {
  const st = t.stops[i]
  const opts = tidy((res.offers || []).map((o) => toStay(o, st, hh)).filter(Boolean), stayLinks(t, hh, i), (o) => o.total)
  st.real = { from: st.stay.from, nights: st.stay.nights, at: new Date().toISOString(), opts, why: String(res.why || '') }
  if (apply && opts.length && !st.stay.booked) { const priced = opts.filter((o) => !o.noPrice); st.stay = Object.assign({}, priced.length ? pickRealStay(priced, t.strategy || 'calm') : opts[0]) } // même choix que l'écran « Choix »
  return opts.length
}
async function searchLeg(tripId, i, apply, bg, quiet) {
  const t = S.trips.find((x) => x.id === tripId); if (!t || !t.legs[i]) return false
  const l = t.legs[i], hh = hhOf(t), k = tripId + ':leg:' + i
  LV.busy[k] = true; refresh()
  try {
    const res = await claudeWeb(bg ? 'auto' : 'trajet', SYS, legPrompt(t, i, hh))
    const n = applyLeg(t, i, res, apply, hh)
    if (!n && !quiet) toast(`Aucune offre trouvée pour ${CITIES[l.from].n} → ${CITIES[l.to].n}.`)
    save(); return n > 0
  } catch (e) { if (quiet) LV.lastErr = e.message; else toast(e.message); return false } finally { delete LV.busy[k]; refresh() }
}
async function searchStay(tripId, i, apply, bg, quiet) {
  const t = S.trips.find((x) => x.id === tripId); if (!t || !t.stops[i] || !t.stops[i].stay) return false
  const st = t.stops[i], hh = hhOf(t), k = tripId + ':stay:' + i
  LV.busy[k] = true; refresh()
  try {
    const res = await claudeWeb(bg ? 'auto' : 'logement', SYS, stayPrompt(t, i, hh))
    const n = applyStay(t, i, res, apply, hh)
    if (!n && !quiet) toast(`Aucun logement trouvé à ${CITIES[st.city].n}.`)
    save(); return n > 0
  } catch (e) { if (quiet) LV.lastErr = e.message; else toast(e.message); return false } finally { delete LV.busy[k]; refresh() }
}
function pending(t) { // éléments sans vraie offre
  const legs = t.legs.map((l, i) => (l.opt && !l.booked && l.from !== l.to && !(l.opt.real && l.opt.mode !== 'voiture') && l.opt.mode !== 'voiture' ? i : -1)).filter((i) => i >= 0)
  const stays = t.stops.map((st, i) => (st.stay && !st.stay.booked && !st.stay.real ? i : -1)).filter((i) => i >= 0)
  return { legs, stays, n: legs.length + stays.length }
}
// Une seule recherche pour tout le voyage : beaucoup moins d'appels, donc beaucoup moins de risques d'atteindre la limite gratuite.
function batchPrompt(t, p, hh) {
  const modes = Object.keys(MODES).filter((m) => S.prefs.modes[m]).map((m) => MODES[m].label.toLowerCase())
  const items = [
    ...p.legs.map((i) => { const l = t.legs[i], A = CITIES[l.from], B = CITIES[l.to]; return `- L${i} : trajet de ${A.n} (${A.cc || ''}) à ${B.n} (${B.cc || ''}) le ${fmtDayLong(l.date)} (${l.date}).` }),
    ...p.stays.map((i) => { const st = t.stops[i], s = st.stay, C = CITIES[st.city]; return `- S${i} : logement à ${C.n} (${C.cc || ''}), arrivée le ${s.from}, départ le ${addDays(s.from, s.nights)} (${s.nights} nuit${s.nights > 1 ? 's' : ''}), type : ${{ eco: 'petit budget', std: 'hôtel avec chambre familiale', confort: 'appartement ou hôtel confortable avec plusieurs chambres' }[s.tier] || 'hôtel'}.` }),
  ]
  return `Voyageurs : ${groupTxt(hh)}. Transports acceptés : ${modes.join(', ')}. Priorité : ${PREF_TXT[S.prefs.priority] || 'le confort'}.
Trouve de vraies offres pour CHACUN des éléments suivants (jusqu'à 3 offres par élément, horaires en heure locale) :
${items.join('\n')}
Format :
{"legs":[{"id":"L0","iata":{"from":"","to":""},"offers":[{"mode":"train|avion|bus|voiture","operator":"","name":"","dep":"HH:MM","arr":"HH:MM","arrDayOffset":0,"durationMin":0,"changes":0,"depStation":"","arrStation":"","price":0,"cancellable":true,"url":"","source":"","note":""}],"why":""}],
 "stays":[{"id":"S0","offers":[{"name":"","type":"hôtel|appartement|auberge|studio","neighborhood":"","priceTotal":0,"pricePerNight":0,"rooms":1,"checkin":"15:00","checkinUntil":"22:00","checkout":"11:00","cancellable":true,"rating":"","url":"","source":"","note":""}],"why":""}]}`
}
async function searchBatch(tripId, p, bg) {
  const t = S.trips.find((x) => x.id === tripId); if (!t) return
  const hh = hhOf(t)
  try {
    const res = await claudeWeb(bg ? 'auto' : 'voyage', SYS, batchPrompt(t, p, hh))
    const tt = S.trips.find((x) => x.id === tripId); if (!tt) return
    ;(res.legs || []).forEach((x) => { const i = Number(String(x && x.id).replace(/^L/, '')); if (p.legs.includes(i) && tt.legs[i] && (x.offers || []).length) applyLeg(tt, i, x, true, hh) })
    ;(res.stays || []).forEach((x) => { const i = Number(String(x && x.id).replace(/^S/, '')); if (p.stays.includes(i) && tt.stops[i] && tt.stops[i].stay && (x.offers || []).length) applyStay(tt, i, x, true, hh) })
    save()
  } catch (e) { LV.lastErr = e.message }
}
async function searchTrip(tripId, bg) {
  const t = S.trips.find((x) => x.id === tripId); if (!t) return
  if (!liveReady()) { toast('Activez d\'abord les recherches réelles dans Réglages.'); R.view = 'settings'; render(); return }
  if (LV.busy[tripId]) { toast('La recherche est déjà en cours.'); return }
  const p = pending(t); if (!p.n) { toast('Tout est déjà issu de vraies offres.'); return }
  if (srcReady()) return srcTrip(tripId)
  LV.busy[tripId] = p.n; LV.lastErr = ''; refresh()
  if (p.n > 1) { await serial(() => searchBatch(tripId, p, bg)); const tt = S.trips.find((x) => x.id === tripId); LV.busy[tripId] = tt ? pending(tt).n : 0; refresh() }
  // Ce que la recherche groupée n'a pas trouvé : un par un, espacés.
  const left = (() => { const tt = S.trips.find((x) => x.id === tripId); return tt ? pending(tt) : { legs: [], stays: [], n: 0 } })()
  const jobs = [...left.legs.map((i) => () => searchLeg(tripId, i, true, bg, true)), ...left.stays.map((i) => () => searchStay(tripId, i, true, bg, true))]
  for (const j of jobs) { await serial(j); LV.busy[tripId] = Math.max(0, (LV.busy[tripId] || 1) - 1); refresh() }
  delete LV.busy[tripId]
  const tt = S.trips.find((x) => x.id === tripId)
  if (tt) { sync(tt, hhOf(tt)); save() }
  const miss = tt ? pending(tt).n : 0
  refresh()
  if (!miss) toast('Vraies offres trouvées : vérifiez la frise puis « Réserver ».')
  else toast(`${miss} élément${miss > 1 ? 's' : ''} sans vraie offre${LV.lastErr ? ' (' + LV.lastErr + ')' : ''}. Relancez la recherche dans une minute.`)
}
function refresh() { if (!R.sheet || ['leg', 'stay', 'stop'].includes(R.sheet.s)) render() }

/* ---------- Interface ---------- */
const isOld = (x) => Date.now() - Date.parse(x.checked) > 48 * 3600 * 1000
const deltaTag = (x) => { const p = x.total != null ? x.total : x.price, d = x.before ? p - x.before : 0; return d ? `<span class="tag ${d < 0 ? 'ok' : 'warn'}">${d < 0 ? 'Baisse' : 'Hausse'} de ${euro(Math.abs(d))}</span>` : '' }
const realTag = (x) => x && x.real ? `<span class="tag ${isOld(x) ? 'warn' : 'ok'}" title="${esc(x.source || '')}">${isOld(x) ? 'Prix à revérifier' : 'Offre réelle'} · ${new Date(x.checked).toLocaleDateString('fr-FR')}</span>${deltaTag(x)}${x.trust && x.trust !== 'officiel' && x.trust !== 'fiable' ? trustTag(x.trust) : ''}` : ''
function liveBanner(t) {
  const p = pending(t), busy = LV.busy[t.id]
  if (busy) return `<div class="banner info live-b"><span class="spin"></span><div><b>Recherche des vraies offres…</b><small>${LV.pauseUntil ? `Pause demandée par Google (offre gratuite : quelques recherches par minute). Reprise automatique dans <b id="live-pause">${Math.max(0, Math.ceil((LV.pauseUntil - Date.now()) / 1000))}</b> s.` : `Encore ${busy} élément${busy > 1 ? 's' : ''} à chercher.`} Vous pouvez continuer à utiliser l'app.</small></div></div>`
  if (!p.n) return ''
  if (t.dateGuessed && liveReady()) return `<div class="banner info live-b">${ICON.info}<div><b>Quand partez-vous ?</b><small>Vous n'avez pas donné de date. Choisissez-la avant de chercher : une recherche à une mauvaise date serait perdue.</small><input class="date-in" type="date" value="${t.start}" data-change="trip-start" aria-label="Date de départ"> <button class="btn sm" data-act="date-ok">Garder le ${fmtShort(t.start)}</button></div></div>`
  return `<div class="banner warn live-b">${ICON.spark}<div><b>${p.n} prix réel${p.n > 1 ? 's' : ''} à chercher</b><small>${liveReady() ? 'Wayline peut chercher les vrais horaires, prix et logements disponibles.' : 'Activez les recherches réelles : Wayline trouve les vrais horaires, prix et logements disponibles. En attendant, les liens ouvrent la recherche déjà remplie sur chaque site.'}</small>
    ${missHtml(t)}${LV.lastErr && !srcReady() ? `<small>Dernière recherche : ${esc(LV.lastErr)}.</small>` : ''}
    <button class="btn sm primary" data-act="live-trip">${liveReady() ? 'Chercher les vraies offres' : 'Activer les recherches réelles'}</button>${srcReady() ? `<small class="cost">${costTxt(t)}</small>` : ''}${aiReady() && !srcReady() ? ' <button class="btn sm" data-act="src-open">Passer à la source directe</button>' : ''}</div></div>`
}
function liveLegHtml(t, i) {
  const l = t.legs[i], k = t.id + ':leg:' + i
  if (LV.busy[k]) return '<p class="hint"><span class="spin"></span> Recherche des vrais horaires et prix…</p>'
  const r = l.real && l.real.date === l.date ? l.real : null
  const head = `<h3>Vraies offres ${realTag(l.opt)}</h3>`
  if (!r) return `${head}<button class="btn primary wide" data-act="live-leg" data-i="${i}" ${l.booked ? 'disabled' : ''}>${ICON.spark} Chercher les vrais horaires et prix</button>`
  return `${head}${r.why ? `<p class="hint">${esc(r.why)}</p>` : ''}<div class="opts">${r.opts.map((x, n) => `<button class="opt ${l.opt && l.opt.key === x.key ? 'on' : ''} ${S.prefs.modes[x.mode] ? '' : 'off'}" data-act="live-pick-leg" data-i="${i}" data-n="${n}" ${l.booked ? 'disabled' : ''}>
      <div class="om">${optIcon(x)}</div><div><b>${fmtTime(x.dep)} → ${fmtTime(x.arrMin)}${x.arrOff ? ' <sup>+' + x.arrOff + '</sup>' : ''}</b><small>${esc(x.label)} · ${fmtDur(x.dur)}${x.changes ? ` · ${x.changes} changement${x.changes > 1 ? 's' : ''}` : ' · direct'}</small>${partsHtml(x)}<small class="st">${x.parts ? '' : `${esc(x.depSt)} → ${esc(x.arrSt)}`}${x.source ? ' · ' + esc(x.source) : ''}${x.note ? ' · ' + esc(x.note) : ''}</small><span class="tags">${trustTag(x.trust)}${bestTag(x)}${insTag(x)}</span></div>
      <span>${x.noPrice ? 'prix ?' : euro(x.price)}</span></button>`).join('')}</div>
    <p class="hint">Trouvé le ${new Date(r.at).toLocaleString('fr-FR')}. Les prix bougent : confirmez sur le site avant de payer. <button class="link sm" data-act="live-leg" data-i="${i}">Relancer</button></p>${moreHtml('leg', t, i)}`
}
function liveStayHtml(t, i) {
  const st = t.stops[i], k = t.id + ':stay:' + i
  if (LV.busy[k]) return '<p class="hint"><span class="spin"></span> Recherche des logements disponibles…</p>'
  const r = st.real && st.stay && st.real.from === st.stay.from && st.real.nights === st.stay.nights ? st.real : null
  const head = `<h3>Vrais logements ${realTag(st.stay)}</h3>`
  if (!r) return `${head}<button class="btn primary wide" data-act="live-stay" data-i="${i}" ${st.stay && st.stay.booked ? 'disabled' : ''}>${ICON.spark} Chercher les logements disponibles</button>`
  return `${head}${r.why ? `<p class="hint">${esc(r.why)}</p>` : ''}<div class="opts">${r.opts.map((x, n) => `<button class="opt ${st.stay && st.stay.real && st.stay.name === x.name ? 'on' : ''}" data-act="live-pick-stay" data-i="${i}" data-n="${n}" ${st.stay && st.stay.booked ? 'disabled' : ''}>
      <div><b>${esc(x.name)}</b><small>${esc([x.kind, x.q, x.rating].filter(Boolean).join(' · '))} · ${esc(cancTxt(x))}</small><small class="st">${esc(x.source || '')}${x.note ? ' · ' + esc(x.note) : ''}</small><span class="tags">${trustTag(x.trust)}${bestTag(x)}</span></div>
      <span>${x.noPrice ? 'prix ?' : euro(x.total)}</span></button>`).join('')}</div>
    <p class="hint">Trouvé le ${new Date(r.at).toLocaleString('fr-FR')}. Disponibilités et prix à confirmer sur le site. <button class="link sm" data-act="live-stay" data-i="${i}">Relancer</button></p>${moreHtml('stay', t, i)}`
}
function liveOffer(x) { return x && x.real && x.url ? { p: x.source || 'Voir l\'offre', url: x.url, why: x.trust ? (TRUST_LV[x.trust] || {}).n : '' } : null }
function liveSettingsHtml() {
  const u = LS.json(LVK.use), gem = LV.provider === 'gemini'
  const keyBox = gem
    ? `<label class="field"><span>Clé API Gemini</span><input id="lv-gkey" data-live="gkey" type="password" value="" placeholder="${LV.gkey ? 'enregistrée sur cet appareil' : 'AIza…'}" autocomplete="off"></label>
      <p class="hint">À créer sur aistudio.google.com › Get API key, sans facturation : <b>offre gratuite</b>, comme ScaniBook. Wayline prend le modèle le plus récent qui accepte la recherche Google avec votre clé, et passe au suivant s'il est refusé (en le disant). Avec l'offre gratuite, Google peut utiliser les demandes (villes, dates, composition du foyer) pour améliorer ses produits : à signaler aux bêta-testeurs.</p>`
    : `<label class="field"><span>Clé API Claude</span><input id="lv-key" data-live="key" type="password" value="" placeholder="${LV.key ? 'enregistrée sur cet appareil' : 'sk-ant-…'}" autocomplete="off"></label>
      <p class="hint">À créer sur console.anthropic.com › API Keys, avec un plafond de dépenses mensuel. L'abonnement Claude Pro ne couvre pas cet usage.</p>`
  const main = mainModel(), eco = ecoModel(), nw = gnewer()
  const opts = gem ? [...new Set([...GM.list.filter(gok), main])].map((m) => [m, m]) : LV.CLAUDE
  const ecoSel = gem ? LS.get(LVK.geco) : LS.get(LVK.ceco)
  return `<section id="lv-set"><h2>Secours : recherche par IA</h2>
    <p class="hint">Moins fiable : depuis juillet 2026, Google refuse la recherche web aux nouvelles clés Gemini gratuites. Préférez « Vraies offres » ci-dessus.</p>
    <p class="hint">Wayline cherche lui-même les vrais trains, vols, cars et logements disponibles, avec prix, horaires et liens de réservation, puis vous propose les meilleurs. Comme l'IA de ScaniBook.</p>
    <h3>Fournisseur</h3>
    <div class="seg"><button class="${gem ? 'on' : ''}" data-act="live-prov" data-v="gemini"><b>Google Gemini</b><small>bêta, gratuit</small></button><button class="${gem ? '' : 'on'}" data-act="live-prov" data-v="claude"><b>Claude</b><small>définitif, ~2 à 3 centimes</small></button></div>
    <label class="field"><span>Serveur relais (recommandé pour les bêta-testeurs)</span><input id="lv-relay" data-live="relay" value="${esc(LV.relay)}" placeholder="https://wayline-ia.mon-compte.workers.dev" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label class="field"><span>Code d'accès au relais</span><input id="lv-code" data-live="code" type="password" value="" placeholder="${LV.code ? 'enregistré sur cet appareil' : 'facultatif'}" autocomplete="off"></label>
    <details class="cl-how" ${LV.relay ? '' : 'open'}><summary>Ou : votre propre clé ${gem ? 'Gemini' : 'Claude'} sur cet appareil</summary>${keyBox}</details>
    <label class="field"><span>Modèle principal (vos recherches)</span><select id="lv-model" data-live="model">${opts.map(([v, l]) => `<option value="${v}" ${main === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    ${nw ? `<p class="hint">Un modèle plus récent est disponible : <b>${esc(nw)}</b>. Wayline ne change pas de lui-même. <button class="link sm" data-act="live-newer">Utiliser ${esc(nw)}</button></p>` : ''}
    <label class="field"><span>Modèle « éco » (tâches de fond, moins cher)</span><select id="lv-eco" data-live="eco"><option value="main" ${ecoSel === 'main' ? 'selected' : ''}>Le même que le principal</option>${opts.map(([v, l]) => `<option value="${v}" ${ecoSel !== 'main' && eco === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    ${gem && Object.keys(GM.dead).length ? `<p class="hint">Écartés pour cette clé : ${Object.entries(GM.dead).map(([m, w]) => `${esc(m)} (${esc(w)})`).join(', ')}.</p>` : ''}
    <label class="check"><input type="checkbox" id="lv-auto" data-live="auto" ${LV.auto ? 'checked' : ''}> Chercher automatiquement les vraies offres à la création d'un voyage</label>
    <div class="row-btns"><button class="btn primary" data-act="live-test">Tester</button>${LV.key || LV.gkey || LV.code ? '<button class="btn sm" data-act="live-forget">Oublier les clés et le code</button>' : ''}</div>
    <p class="hint" id="lv-msg" aria-live="polite">${esc(LV.msg)}</p>
    <p class="hint">${aiReady() ? `État : <b>activée</b> (${gem ? 'Gemini' : 'Claude'}, ${LV.relay ? 'serveur relais' : 'clé sur cet appareil'}).` : 'État : <b>désactivée</b>.'}${u ? ` Consommation depuis le ${new Date(u.since).toLocaleDateString('fr-FR')} : ${u.n} recherche${u.n > 1 ? 's' : ''}, environ ${u.eur.toFixed(2).replace('.', ',')} € au tarif payant${gem ? ' (0 € avec une clé gratuite)' : ''}.` : ''}</p>
  </section>`
}
function liveSave() {
  const v = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : null }
  const relay = v('lv-relay'), code = v('lv-code'), key = v('lv-key'), gkey = v('lv-gkey'), model = v('lv-model'), eco = v('lv-eco'), auto = document.getElementById('lv-auto')
  if (relay != null) { if (relay && !/^https:\/\//i.test(relay)) { LV.msg = 'L\'adresse du relais doit commencer par https://'; } else LS.set(LVK.relay, relay) }
  if (code) LS.set(LVK.code, code)
  if (key) LS.set(LVK.key, key)
  if (gkey && gkey !== LV.gkey) { LS.set(LVK.gkey, gkey); LS.del(LVK.gmodel) } // nouvelle clé : modèle choisi à nouveau, comme au premier jour
  if (model) LS.set(LV.provider === 'claude' ? LVK.model : LVK.gmodel, model)
  if (eco) LS.set(LV.provider === 'claude' ? LVK.ceco : LVK.geco, eco)
  if (auto) LS.set(LVK.auto, auto.checked ? '1' : '0')
}
// Pas de nouveau rendu ici : l'événement « change » arrive aussi pendant un rendu (champ qui perd le focus).
root.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.live) liveSave() })

Object.assign(ACTIONS, {
  'date-ok': () => { const t = trip(); delete t.dateGuessed; save(); render(); if (LV.auto) searchTrip(t.id, true) },
  'live-trip': () => { if (!liveReady()) { R.view = 'settings'; render(); setTimeout(() => { const el = document.getElementById('src-set'); if (el) el.scrollIntoView({ behavior: 'smooth' }) }, 50); return } searchTrip(R.tripId) },
  // « Chercher » / « Relancer » sur un élément : toujours une recherche neuve (pas la mémoire des 6 heures).
  'src-open': () => { R.view = 'settings'; render(); setTimeout(() => { const el = document.getElementById('src-set'); if (el) el.scrollIntoView({ behavior: 'smooth' }) }, 50) },
  'live-leg': (el) => srcReady() ? srcSingle(R.tripId, 'leg', Number(el.dataset.i)) : serial(() => { LV.fresh = true; return searchLeg(R.tripId, Number(el.dataset.i), false) }),
  'live-stay': (el) => srcReady() ? srcSingle(R.tripId, 'stay', Number(el.dataset.i)) : serial(() => { LV.fresh = true; return searchStay(R.tripId, Number(el.dataset.i), false) }),
  'live-pick-leg': (el) => { const t = trip(), l = t.legs[Number(el.dataset.i)], o = l.real && l.real.opts[Number(el.dataset.n)]; if (!o) return
    // Autre aller d'un aller-retour : le retour (et son prix) dépend de lui, on le recherche à nouveau.
    if (pickPair(t, Number(el.dataset.i), o)) { commitTrip(t); return toast('Billet unique choisi pour l\'aller et le retour.') }
    const j = o.rt && (!l.opt || l.opt.key !== o.key) ? returnOf(t, Number(el.dataset.i)) : -1
    l.opt = o; if (j >= 0) dropReal(t.legs[j]); commitTrip(t)
    if (j >= 0) { toast('Aller choisi. Recherche des retours possibles…'); srcOne(t.id, 'leg', j, true) } else toast('Offre réelle choisie.') },
  'live-pick-stay': (el) => { const t = trip(), st = t.stops[Number(el.dataset.i)], o = st.real && st.real.opts[Number(el.dataset.n)]; if (!o) return; st.stay = Object.assign({}, o); commitTrip(t); toast('Logement réel choisi.') },
  'live-test': async () => {
    liveSave()
    if (!aiReady()) { LV.msg = 'Renseignez un serveur relais ou une clé.'; return render() }
    LV.msg = 'Test en cours…'; render()
    try { const r = await claudeWeb('test', 'Réponds uniquement par du JSON valide.', 'Réponds {"ok":true} sans faire de recherche.'); LV.msg = r && r.ok ? `✔ Recherches réelles opérationnelles (${LV.provider === 'claude' ? 'Claude' : 'Gemini'}).` : '⚠ Réponse inattendue.' } catch (e) { LV.msg = '⚠ ' + e.message }
    render()
  },
  'live-forget': () => { if (!confirmInline('live-forget')) return; [LVK.key, LVK.gkey, LVK.code, LVK.gmodel].forEach(LS.del); LV.msg = 'Clés et code effacés de cet appareil.'; render() },
  'live-newer': () => { const m = gnewer(); if (m) { LS.set(LVK.gmodel, m); LV.msg = `Modèle principal : ${m}.`; render() } },
  'live-prov': (el) => { liveSave(); LS.set(LVK.provider, el.dataset.v); LV.msg = ''; render() },
})

/* Lecture de la phrase par l'IA (si les recherches réelles sont activées) ; l'analyse locale reste le secours. */
const PARSE_SYS = `Tu lis la demande de voyage d'un utilisateur de Wayline et tu la transformes en plan structuré.
Règles :
- Respecte exactement ce que la personne a écrit : villes dans l'ordre, nuits par ville, dates. N'ajoute aucune ville.
- La ville de départ (ou de retour) n'est pas une étape, même si elle est citée en premier ou en dernier.
- « 5 jours à X » au milieu d'un circuit = 4 nuits à X. Une durée globale (« 10 jours ») va dans totalNights (10 jours = 9 nuits).
- Pour une fête ou des vacances scolaires (Noël, Pâques, Toussaint, vacances d'hiver en France…), donne la vraie date de début .
- Mets null pour tout ce qui n'est pas dit. Réponds uniquement par un objet JSON valide, sans texte autour.`
async function aiParse(text) {
  if (!aiReady() && !iaOn()) return null
  const today = todayIso()
  const prompt = `Aujourd'hui : ${today}. Ville habituelle de l'utilisateur : ${CITIES[homeOf(draftHh(text))].n}.
Demande : « ${String(text).slice(0, 600)} »
Format : {"origin":null,"stops":[{"city":"","country":"","nights":null}],"start":"AAAA-MM-JJ ou null","totalNights":null,"oneWay":false}`
  const r = await Promise.race([iaOn() ? iaCall('lecture', { demande: String(text).slice(0, 600), aujourdhui: today, ville: CITIES[homeOf(draftHh(text))].n }) : claudeWeb('lecture', PARSE_SYS, prompt), new Promise((_, rej) => setTimeout(() => rej(new Error('délai')), 25000))])
  if (!r || !Array.isArray(r.stops) || !r.stops.length) return null
  const local = parseTrip(text, today, { home: homeOf(draftHh(text)) })
  const place = async (name) => { if (!name) return null; const n = String(name); return resolveCity(n) || ((findCities(n).found[0] || {}).k) || (await geocode(n)) }
  const origin = (r.origin ? await place(r.origin) : null) || local.origin
  const stops = [], explicit = []
  for (const x of r.stops.slice(0, 15)) {
    const k = await place(x && x.city); if (!k || k === origin || stops[stops.length - 1] === k) continue
    const n = Math.round(num(x.nights) || 0); stops.push(k); explicit.push(n >= 1 && n <= 60 ? n : null)
  }
  if (!stops.length) return null
  const total = Math.round(num(r.totalNights) || 0), given = explicit.reduce((a, b) => a + (b || 0), 0), free = explicit.filter((x) => !x).length
  const each = free && total - given >= free ? (total - given) / free : 3
  let k = 0
  const nights = explicit.map((x) => x || Math.max(1, Math.floor(each) + (k++ < Math.round((each % 1) * free) ? 1 : 0)))
  const start = /^\d{4}-\d{2}-\d{2}$/.test(String(r.start || '')) && r.start > today ? r.start : null
  return { origin, said: local.said, stops, nights, explicit: explicit.map((x) => !!x), start: start || local.start, dateGuessed: !start && local.dateGuessed, dateLabel: null, roundTrip: !r.oneWay, ai: true }
}

/* Après la création d'un voyage : recherche automatique des vraies offres */
const createTrip0 = createTrip
createTrip = async function (text) {
  const before = new Set(S.trips.map((t) => t.id))
  await createTrip0(text)
  const t = S.trips.find((x) => !before.has(x.id))
  if (t && liveReady() && LV.auto && !t.dateGuessed) searchTrip(t.id, true) // tâche de fond : modèle éco
}
