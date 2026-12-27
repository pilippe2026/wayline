/* =====================================================================
   WAYLINE V1.3 – BÊTA CONNECTÉE : SYNCHRONISATION ENTRE APPAREILS
   Même principe que ScaniBook : pas de compte ni de serveur Wayline.
   Stockage : un dépôt GitHub PRIVÉ personnel (gratuit), via l'API GitHub.
   - wayline-data/core.json : foyers, préférences, voyages, villes ajoutées ;
   - chaque envoi = un « commit » horodaté (appareil + date) : historique complet sur GitHub.
   Fusion sans perte (comme ScaniBook V3.11) : à partir de la dernière version commune,
   voyage par voyage et champ par champ ; si le MÊME champ a changé des deux côtés,
   la valeur de cet appareil est gardée. Point de restauration avant chaque écriture.
   Ce fichier est chargé après app.js et partage ses variables globales (S, R, ACTIONS…).
   ===================================================================== */
'use strict'

const CLK = { owner: 'wayline.gh.owner', repo: 'wayline.gh.repo', token: 'wayline.gh.token', auto: 'wayline.sync.auto', device: 'wayline.device',
  last: 'wayline.sync.last', base: 'wayline.sync.base', dirty: 'wayline.sync.dirty', restore: 'wayline.restore', merge: 'wayline.sync.merge' }
const CL_FILE = 'wayline-data/core.json'
const ls = {
  get: (k, d = '') => { try { const v = localStorage.getItem(k); return v == null ? d : v } catch (e) { return d } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} },
  del: (k) => { try { localStorage.removeItem(k) } catch (e) {} },
  json: (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch (e) { return null } },
}
const CL = {
  get owner() { return ls.get(CLK.owner).trim() }, get repo() { return ls.get(CLK.repo).trim() || 'wayline-data' },
  get token() { return ls.get(CLK.token).trim() }, get auto() { return ls.get(CLK.auto) !== '0' },
  get device() {
    const ua = navigator.userAgent, pf = navigator.platform || ''
    return ls.get(CLK.device) || (/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (pf === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(pf) ? 'Mac' : /Win/.test(pf) ? 'PC' : 'Appareil')
  },
  get last() { return ls.json(CLK.last) }, set last(v) { ls.set(CLK.last, JSON.stringify(v)) },
  get dirty() { return ls.get(CLK.dirty) === '1' }, set dirty(v) { ls.set(CLK.dirty, v ? '1' : '0'); cloudPillUpdate() },
  busy: false, mute: 0, timer: 0, branch: null, private: null, err: '', msg: '',
}
const cloudOn = () => !!(CL.owner && CL.repo && CL.token)

/* ---------- API GitHub ---------- */
async function gh(path, method = 'GET', body) {
  const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(CL.owner)}/${encodeURIComponent(CL.repo)}${path}`, {
    method, cache: 'no-store',
    headers: Object.assign({ Authorization: 'Bearer ' + CL.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body ? { 'Content-Type': 'application/json' } : {}),
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!r.ok) {
    let m = ''; try { m = (await r.json()).message || '' } catch (e) {}
    const er = new Error(r.status === 401 ? 'Jeton GitHub refusé (vérifiez le jeton ou sa date d\'expiration)'
      : r.status === 404 ? 'Dépôt introuvable (vérifiez le pseudo, le nom du dépôt et les droits du jeton)'
      : r.status === 403 ? 'Accès refusé par GitHub : le jeton doit avoir « Contents : Read and write » sur ce dépôt'
      : `GitHub ${r.status} ${m}`)
    er.status = r.status; throw er
  }
  return r.status === 204 ? null : r.json()
}
const b64utf8 = (s) => { const b = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < b.length; i += 32768) bin += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(bin) }
const utf8b64 = (b) => { const bin = atob(String(b).replace(/\s/g, '')), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new TextDecoder('utf-8').decode(u) }

/* ---------- Données échangées ---------- */
const CL_FIELDS = ['v', 'onboarded', 'households', 'activeHh', 'prefs', 'homeCity', 'trips', 'tips', 'custom']
function cloudData() { const d = {}; for (const k of CL_FIELDS) d[k] = clone(S[k] === undefined ? null : S[k]); return d }
function cloudCore() { return { app: 'WAYLINE', version: VERSION, date: new Date().toISOString(), device: CL.device, data: cloudData() } }
async function remoteInfo() { // dernier envoi présent sur GitHub
  if (!CL.branch) { const rp = await gh(''); CL.branch = rp.default_branch || 'main'; CL.private = rp.private }
  let f
  try { f = await gh(`/contents/${CL_FILE}?ref=${encodeURIComponent(CL.branch)}`) } catch (e) { if (e.status === 404 || e.status === 409) return { empty: true }; throw e }
  let core = null
  try { core = JSON.parse(utf8b64(f.content)) } catch (e) {}
  if (!core && f.git_url) try { core = JSON.parse(utf8b64((await gh('/git/blobs/' + f.sha)).content)) } catch (e) {}
  if (!core || core.app !== 'WAYLINE' || !core.data) throw new Error('le fichier ' + CL_FILE + ' du dépôt n\'est pas une sauvegarde Wayline')
  return { sha: f.sha, core, device: core.device || '?', date: core.date }
}

/* ---------- Point de restauration (avant toute écriture venue d'un autre appareil) ---------- */
function restorePoint(why) { ls.set(CLK.restore, JSON.stringify({ date: new Date().toISOString(), why, data: cloudData() })) }
function applyData(d, why) {
  restorePoint(why)
  CL.mute++
  try {
    for (const k of CL_FIELDS) if (d[k] !== undefined && d[k] !== null) S[k] = clone(d[k])
    S = Object.assign(DEFAULT(), S)
    restoreCustomCities()
    if (R.tripId && !S.trips.find((t) => t.id === R.tripId)) { R.tripId = null; if (R.view === 'trip') R.view = 'home' }
    save()
  } finally { CL.mute-- }
  R.sheet = null; render()
}

/* ---------- Envoyer / récupérer / fusionner ---------- */
function setMsg(t) { CL.msg = t; const m = document.getElementById('cl-msg'); if (m) m.textContent = t }
async function cloudPush(force = false) {
  if (!cloudOn() || CL.busy) return
  CL.busy = true; CL.err = ''; cloudPillUpdate(); setMsg('Envoi…')
  let conflict = null
  try {
    const h = await remoteInfo()
    const L = CL.last
    if (!force && !h.empty && (!L || h.sha !== L.sha)) conflict = h
    else {
      const core = cloudCore(), n = S.trips.length
      const body = { message: `WAYLINE · ${CL.device} · ${core.date} · ${n} voyage${n > 1 ? 's' : ''}`, content: b64utf8(JSON.stringify(core, null, 1)), branch: CL.branch }
      if (!h.empty) body.sha = h.sha
      let r
      try { r = await gh(`/contents/${CL_FILE}`, 'PUT', body) } catch (e) { if (e.status === 409 || e.status === 422) { CL.busy = false; return cloudMerge() } throw e }
      CL.last = { sha: r.content.sha, date: core.date, device: CL.device }
      ls.set(CLK.base, JSON.stringify(core.data)); CL.dirty = false
      setMsg(`Envoyé : ${n} voyage${n > 1 ? 's' : ''}, depuis ${CL.device}.`)
    }
  } catch (e) { CL.err = e.message; setMsg('⚠ ' + e.message); toast('Synchronisation : ' + e.message) }
  CL.busy = false; cloudPillUpdate(); cloudInfoUpdate()
  if (conflict) return cloudMerge(conflict)
}
async function cloudPull(h) {
  if (!cloudOn() || CL.busy) return
  CL.busy = true; CL.err = ''; cloudPillUpdate(); setMsg('Récupération…')
  try {
    h = h || await remoteInfo()
    if (h.empty) throw new Error('aucune donnée sur GitHub pour l\'instant : faites d\'abord « Envoyer » depuis l\'appareil principal')
    applyData(h.core.data, 'Avant récupération depuis ' + h.device)
    CL.last = { sha: h.sha, date: h.date, device: h.device }
    ls.set(CLK.base, JSON.stringify(h.core.data)); CL.dirty = false
    setMsg(`Récupéré : ${S.trips.length} voyage(s), envoyés depuis ${h.device}.`); toast(`Voyages récupérés depuis ${h.device}.`)
  } catch (e) { CL.err = e.message; setMsg('⚠ ' + e.message); toast('Synchronisation : ' + e.message) }
  CL.busy = false; cloudPillUpdate(); cloudInfoUpdate()
}

/* Fusion à trois versions : base (dernière version commune), cet appareil, l'autre appareil */
const MG = {
  key: (v) => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, kk) => (o[kk] = x[kk], o), {}) : x),
  isObj: (v) => v && typeof v === 'object' && !Array.isArray(v),
}
function merge3(b, l, r, st) {
  const K = MG.key, kl = K(l), kr = K(r)
  if (kl === kr) return l
  const kb = K(b)
  if (kl === kb) return r
  if (kr === kb) return l
  if (MG.isObj(l) && MG.isObj(r)) {
    const o = {}, bb = MG.isObj(b) ? b : {}
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) { const v = merge3(bb[k], l[k], r[k], st); if (v !== undefined) o[k] = v }
    return o
  }
  st.conflicts++; return l
}
function mergeList(B, L, R2, st, name) {
  const by = (a) => new Map((a || []).filter((x) => x && x.id != null).map((x) => [x.id, x]))
  const mb = by(B), ml = by(L), mr = by(R2), out = [], K = MG.key
  const ids = [...ml.keys(), ...[...mr.keys()].filter((id) => !ml.has(id))]
  for (const id of ids) {
    const b = mb.get(id), l = ml.get(id), r = mr.get(id)
    if (l && r) { if (K(l) !== K(r) && !(b && K(r) === K(b))) st.fromRemote++; out.push(merge3(b, l, r, st)) }
    else if (l) { if (b && K(l) === K(b)) st.deleted++; else out.push(l) } // supprimé ailleurs et pas modifié ici : supprimé
    else if (r) { if (b && K(r) === K(b)) st.deleted++; else { out.push(r); if (!b && name === 'trips') st.newTrips++; else st.fromRemote++ } }
  }
  return out
}
function mergeData(B, L, R2) {
  const st = { conflicts: 0, fromRemote: 0, deleted: 0, newTrips: 0 }
  B = B || {}
  const M = {}
  for (const k of CL_FIELDS) M[k] = (k === 'trips' || k === 'households') ? mergeList(B[k], L[k], R2[k], st, k) : merge3(B[k], L[k], R2[k], st)
  if (!M.households.find((h) => h.id === M.activeHh)) M.activeHh = (M.households[0] || {}).id || null
  return { data: M, st }
}
async function cloudMerge(h) {
  if (!cloudOn() || CL.busy) return
  CL.busy = true; CL.err = ''; cloudPillUpdate(); setMsg('Fusion des deux versions…')
  let ok = false
  try {
    h = h || await remoteInfo()
    if (h.empty) { CL.busy = false; return cloudPush(true) }
    const { data, st } = mergeData(ls.json(CLK.base), cloudData(), h.core.data)
    applyData(data, 'Avant fusion avec ' + h.device)
    CL.last = { sha: h.sha, date: h.date, device: h.device }
    ls.set(CLK.merge, JSON.stringify(Object.assign({ date: new Date().toISOString(), device: h.device }, st)))
    ok = true
    const parts = []
    if (st.newTrips) parts.push(`${st.newTrips} voyage(s) ajouté(s) depuis ${h.device}`)
    if (st.fromRemote) parts.push(`${st.fromRemote} modification(s) reçue(s)`)
    if (st.deleted) parts.push(`${st.deleted} suppression(s)`)
    if (st.conflicts) parts.push(`${st.conflicts} champ(s) changé(s) des deux côtés : valeur de cet appareil gardée`)
    toast('Versions fusionnées' + (parts.length ? ' : ' + parts.join(' · ') : ''))
  } catch (e) { CL.err = e.message; setMsg('⚠ ' + e.message); toast('Synchronisation : ' + e.message) }
  CL.busy = false; cloudPillUpdate(); cloudInfoUpdate()
  if (ok) { CL.dirty = true; await cloudPush(true) } // la fusion part tout de suite (elle s'appuie sur la version distante)
}
async function cloudNow() { // bouton nuage : récupère si une version plus récente existe, sinon envoie
  if (!cloudOn()) { R.view = 'settings'; render(); return }
  if (CL.busy) return
  try {
    const h = await remoteInfo(), L = CL.last, remoteNew = !h.empty && (!L || h.sha !== L.sha)
    if (remoteNew && (CL.dirty || (!L && S.trips.length))) return cloudMerge(h)
    if (remoteNew) return cloudPull(h)
    return cloudPush()
  } catch (e) { CL.err = e.message; cloudPillUpdate(); toast('Synchronisation : ' + e.message) }
}
async function cloudBoot() {
  cloudPillUpdate()
  if (!cloudOn() || !CL.auto) return
  try {
    const h = await remoteInfo(), L = CL.last
    if (h.empty) return CL.dirty || S.trips.length ? cloudPush() : null
    if (L && h.sha === L.sha) { if (CL.dirty) cloudPush(); return }
    if (!CL.dirty && (L || !S.trips.length)) return cloudPull(h)
    return cloudMerge(h)
  } catch (e) { CL.err = e.message; cloudPillUpdate() }
}
/* Appelé par save() (app.js) : toute modification part automatiquement 20 s plus tard */
function cloudTouch() {
  if (CL.mute) return
  CL.dirty = true
  if (cloudOn() && CL.auto) { clearTimeout(CL.timer); CL.timer = setTimeout(() => cloudPush(), 20000) }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && CL.dirty && cloudOn() && CL.auto && !CL.busy) { clearTimeout(CL.timer); cloudPush() }
})

/* ---------- Interface : pastille nuage dans l'en-tête ---------- */
const CL_ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 9.1 4.5 4.5 0 0 0 7 18z"/></svg>'
function cloudState() { return CL.busy ? 'busy' : CL.err ? 'err' : CL.dirty ? 'dirty' : 'ok' }
function cloudTitle(st) {
  const L = CL.last
  return { busy: 'Synchronisation en cours…', err: 'Synchronisation : ' + CL.err + ' (touchez pour réessayer)', dirty: 'Modifications à envoyer (touchez pour synchroniser)',
    ok: 'Voyages synchronisés' + (L ? ' – ' + new Date(L.date).toLocaleString('fr-FR') : '') }[st]
}
function cloudPill() {
  if (!cloudOn()) return ''
  const st = cloudState()
  return `<button class="icon-btn cloud" id="cl-pill" data-act="cloud-now" data-st="${st}" aria-label="${esc(cloudTitle(st))}" title="${esc(cloudTitle(st))}">${CL_ICON}</button>`
}
function cloudPillUpdate() {
  const b = document.getElementById('cl-pill')
  if (!b) return
  const st = cloudState(); b.dataset.st = st; b.title = cloudTitle(st); b.setAttribute('aria-label', b.title)
}

/* ---------- Interface : Réglages ---------- */
const classicToken = () => /^gh[ops]_/.test(CL.token)
function cloudInfoHtml() {
  if (!cloudOn()) return 'Non configurée : vos voyages restent uniquement sur cet appareil.'
  const L = CL.last, m = ls.json(CLK.merge)
  return `${CL.private === false ? '<b class="cl-ko">⚠ Ce dépôt est PUBLIC : rendez-le privé (Settings › General › Change visibility).</b><br>' : ''}Cet appareil : <b>${esc(CL.device)}</b> · ${L ? `dernière synchro le ${new Date(L.date).toLocaleString('fr-FR')} (${esc(L.device)})` : 'jamais synchronisé'}${CL.dirty ? ' · <b>modifications à envoyer</b>' : ''}`
    + (m ? `<br>Dernière fusion automatique : ${new Date(m.date).toLocaleString('fr-FR')} (${esc(m.device)}) · ${m.conflicts ? `<b>${m.conflicts}</b> champ(s) changé(s) des deux côtés, valeur de cet appareil gardée` : 'aucun conflit'}` : '')
    + (classicToken() ? '<br><b class="cl-ko">⚠ Jeton « classique » : il donne accès à tous vos dépôts. Remplacez-le par un jeton « Fine-grained » limité au dépôt de données.</b>' : '')
}
function cloudInfoUpdate() { const el = document.getElementById('cl-info'); if (el) el.innerHTML = cloudInfoHtml() }
function cloudSettingsHtml() {
  const rp = ls.json(CLK.restore)
  return `<section id="cl-sync"><h2>Synchronisation entre appareils <span class="beta">bêta</span></h2>
    <p class="hint">Retrouvez vos foyers et vos voyages sur iPhone, iPad, Mac et PC. Ils sont stockés dans <b>votre propre dépôt GitHub privé</b> (gratuit) : Wayline n'a ni compte ni serveur.</p>
    <details class="cl-how"><summary>Mettre en place (5 minutes, une seule fois)</summary><ol>
      <li>Sur github.com : « + » › « New repository », nom <b>wayline-data</b>, cochez <b>Private</b>, « Create repository ».</li>
      <li>Photo de profil › Settings › Developer settings › Personal access tokens › <b>Fine-grained tokens</b> › « Generate new token » : Repository access « Only select repositories » › wayline-data ; Permissions › Repository › <b>Contents : Read and write</b> ; une date d'expiration.</li>
      <li>Collez votre pseudo GitHub et le jeton ci-dessous, puis « Tester la connexion ». Faites de même sur chaque appareil.</li>
    </ol></details>
    <label class="field"><span>Pseudo GitHub</span><input id="cl-owner" data-cloud="owner" value="${esc(CL.owner)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ex. pilippe2026"></label>
    <label class="field"><span>Dépôt privé de données</span><input id="cl-repo" data-cloud="repo" value="${esc(CL.repo)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label class="field"><span>Jeton GitHub (fine-grained)</span><input id="cl-token" data-cloud="token" type="password" value="" autocomplete="off" placeholder="${CL.token ? 'enregistré sur cet appareil' : 'github_pat_…'}"></label>
    <label class="field"><span>Nom de cet appareil</span><input id="cl-device" data-cloud="device" value="${esc(CL.device)}" maxlength="30"></label>
    <label class="check"><input type="checkbox" id="cl-auto" data-cloud="auto" ${CL.auto ? 'checked' : ''}> Synchroniser automatiquement</label>
    <div class="row-btns"><button class="btn primary" data-act="cloud-test">Tester la connexion</button><button class="btn" data-act="cloud-now" ${cloudOn() ? '' : 'disabled'}>Synchroniser maintenant</button></div>
    <p class="hint cl-info" id="cl-info">${cloudInfoHtml()}</p>
    <p class="hint" id="cl-msg" aria-live="polite">${esc(CL.msg)}</p>
    <div class="row-btns"><button class="btn sm" data-act="cloud-push" ${cloudOn() ? '' : 'disabled'}>Envoyer cet appareil (remplace GitHub)</button><button class="btn sm" data-act="cloud-pull" ${cloudOn() ? '' : 'disabled'}>Récupérer depuis GitHub (remplace cet appareil)</button></div>
    ${rp ? `<p class="hint">Point de restauration : ${new Date(rp.date).toLocaleString('fr-FR')} (${esc(rp.why)}). <button class="link sm" data-act="cloud-restore">Revenir à cet état</button></p>` : ''}
    ${cloudOn() ? '<button class="link danger" data-act="cloud-off">Déconnecter cet appareil</button>' : ''}
  </section>`
}
const sharedHost = () => /\.github\.io$/i.test(location.hostname) ? location.hostname : ''
function privacyHtml() {
  const host = sharedHost()
  return `<section id="cl-priv"><h2>Confidentialité et sécurité</h2>
    <p class="hint">Vos foyers et vos voyages restent sur cet appareil (et dans votre dépôt GitHub privé si vous activez la synchronisation). Si vous activez les vraies offres, les villes, les dates et l'âge des voyageurs passent par votre relais Cloudflare et SerpApi pour interroger les sites (jamais les prénoms) ; si vous cherchez une liaison, l'adresse de départ de votre foyer (si vous l'avez saisie) et celle du logement sont envoyées à Google Maps par le même chemin ; si Claude est allumé sur ce relais, il reçoit le texte de vos demandes et le détail du voyage. Wayline n'a ni compte, ni publicité, ni mesure d'audience.</p>
    <p class="hint">Jeton GitHub : <b>${CL.token ? 'enregistré sur cet appareil' : 'aucun'}</b></p>
    <ul class="cl-list">
      <li>Prenez un jeton « fine-grained » limité au seul dépôt de données, droit « Contents » en lecture et écriture, avec une date d'expiration.</li>
      <li>Les recherches de villes passent par Open-Meteo (sans compte) : seul le nom tapé est envoyé. Les liens vers les offres ouvrent le site choisi, qui applique ses propres conditions.</li>
      ${host ? `<li>Toutes les pages publiées sous <b>${esc(host)}</b> partagent le même stockage du navigateur. N'y publiez que des applications de confiance, ou utilisez un nom de domaine dédié.</li>` : ''}
    </ul>
    <button class="btn sm" data-act="cloud-forget" ${CL.token ? '' : 'disabled'}>Oublier le jeton sur cet appareil</button>
  </section>`
}

/* ---------- Actions ---------- */
Object.assign(ACTIONS, {
  'cloud-now': () => cloudNow(),
  'cloud-test': async () => {
    cloudSaveFields()
    if (!cloudOn()) return setMsg('Renseignez le pseudo, le dépôt et le jeton.')
    setMsg('Test…')
    try {
      CL.branch = null; CL.err = ''
      const h = await remoteInfo()
      const okMsg = `✔ Connexion réussie au dépôt ${CL.private ? 'privé' : 'PUBLIC (rendez-le privé)'} « ${CL.repo} ». ${h.empty ? 'Aucune donnée stockée pour l\'instant.' : `Des voyages y sont déjà stockés (envoyés depuis ${h.device} le ${new Date(h.date).toLocaleString('fr-FR')}).`}`
      setMsg(okMsg); cloudInfoUpdate(); render()
      // Le premier envoi part aussitôt : sans cela, son message effaçait « Connexion réussie » avant qu'on puisse le lire.
      if (CL.auto) { await cloudBoot(); if (CL.msg !== okMsg) setMsg(okMsg + ' ' + CL.msg) }
    } catch (e) { setMsg('⚠ ' + e.message) }
  },
  'cloud-push': () => { cloudSaveFields(); cloudPush(true) },
  'cloud-pull': () => { if (!confirmInline('cloud-pull')) return; cloudSaveFields(); cloudPull() },
  'cloud-off': () => {
    if (!confirmInline('cloud-off')) return
    ;[CLK.token, CLK.last, CLK.base].forEach(ls.del); CL.branch = null; CL.err = ''; clearTimeout(CL.timer)
    setMsg('Synchronisation désactivée sur cet appareil. Vos données restent sur l\'appareil et sur GitHub.'); render()
  },
  'cloud-forget': () => {
    if (!confirmInline('cloud-forget')) return
    ;[CLK.token, CLK.last, CLK.base].forEach(ls.del); CL.branch = null; clearTimeout(CL.timer)
    render(); toast('Jeton effacé de cet appareil. Vos voyages ne sont pas touchés.')
  },
  'cloud-restore': () => {
    if (!confirmInline('cloud-restore')) return
    const rp = ls.json(CLK.restore); if (!rp) return
    const cur = cloudData()
    for (const k of CL_FIELDS) if (rp.data[k] !== undefined && rp.data[k] !== null) S[k] = rp.data[k]
    S = Object.assign(DEFAULT(), S); restoreCustomCities()
    ls.set(CLK.restore, JSON.stringify({ date: new Date().toISOString(), why: 'Avant retour au point de restauration', data: cur }))
    save(); render(); toast('État précédent rétabli. Il partira à la prochaine synchronisation.')
  },
})
function cloudSaveFields() {
  const v = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : null }
  const owner = v('cl-owner'), repo = v('cl-repo'), token = v('cl-token'), device = v('cl-device'), auto = document.getElementById('cl-auto')
  const before = CL.owner + '/' + CL.repo
  if (owner != null) ls.set(CLK.owner, owner)
  if (repo != null) ls.set(CLK.repo, repo || 'wayline-data')
  if (token) { ls.set(CLK.token, token); const el = document.getElementById('cl-token'); if (el) { el.value = ''; el.placeholder = 'enregistré sur cet appareil' } }
  if (device != null) ls.set(CLK.device, device || CL.device)
  if (auto) ls.set(CLK.auto, auto.checked ? '1' : '0')
  if (CL.owner + '/' + CL.repo !== before) { ls.del(CLK.last); ls.del(CLK.base) } // autre dépôt : pas de version commune
  CL.branch = null
}
root.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.cloud) { cloudSaveFields(); cloudInfoUpdate(); cloudPillUpdate() } })

/* ---------- Démarrage ---------- */
render()
cloudBoot()
