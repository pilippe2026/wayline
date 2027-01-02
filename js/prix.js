/* =====================================================================
   WAYLINE V2.5 – LE BON PRIX, SÛR ET COMPLET
   1. Verdict sur le prix d'un vol (donnée de Google, reçue avec les vols)   2. Date limite d'annulation
   3. Trains pas encore en vente   4. Fiche de confiance   5. Calendrier des vrais prix
   6. Prix complet : vendeur, bagages, échange   7. Billet multidestination
   8. Suivi des prix   9. Recherches concentrées sur les postes chers
   Rien n'est estimé ici : ce que le site ne dit pas est marqué « à vérifier ».
   Chargé après offers.js et door.js ; partage leurs variables globales.
   ===================================================================== */
'use strict'

const DAY_MS = 864e5
const oldPrice = (x) => isReal(x) && isOld(x)
const itemOfKind = (t, kind, i) => (kind === 'leg' ? (t.legs[i] || {}).opt : (t.stops[i] || {}).stay)
const localDay = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/* ---------- 1. Verdict sur le prix d'un vol ---------- */
// Le prix de l'offre comparé à la fourchette habituelle ; à défaut, l'avis de Google, qui ne vaut que pour le vol le moins cher.
function insLevel(o) {
  const n = o && o.ins; if (!n || !n.p) return ''
  if (n.lo && n.hi) return n.p < n.lo ? 'low' : n.p > n.hi ? 'high' : 'typical'
  return n.level && n.low && n.p <= n.low * 1.02 ? n.level : ''
}
function insTag(o) {
  const v = insLevel(o); if (!v) return ''
  const r = o.ins.lo && o.ins.hi ? `D'habitude entre ${euro(o.ins.lo)} et ${euro(o.ins.hi)} (Google Flights)` : 'Selon Google Flights'
  return `<span class="tag ${{ low: 'ok', typical: 'soft', high: 'warn' }[v]}" title="${r}">${{ low: 'Prix bas', typical: 'Prix habituel', high: 'Prix élevé' }[v]}</span>`
}
function insHtml(o) {
  const v = insLevel(o); if (!v) return ''
  const r = o.ins.lo && o.ins.hi ? ` D'habitude, ce trajet coûte entre ${euro(o.ins.lo)} et ${euro(o.ins.hi)}${o.rt ? ' aller-retour' : ''}.` : ''
  return `<p class="verdict ${v}"><b>${{ low: 'Prix bas : bon moment pour réserver.', typical: 'Prix habituel.', high: 'Prix élevé : essayez d\'autres dates.' }[v]}</b>${r} <small>Source : Google Flights.</small></p>`
}

/* ---------- 2. Date limite d'annulation ---------- */
const cancOpen = (s) => !!(s && s.cancellable && Date.parse(s.cancelUntil) > Date.now())
const cancDay = (s) => (s && Date.parse(s.cancelUntil) ? localDay(s.cancelUntil) : '')
function cancTxt(s, short) {
  if (!s.cancellable) return short ? 'Annulation à vérifier' : 'annulation à vérifier'
  const c = Date.parse(s.cancelUntil)
  if (!c) return short ? 'Annulable' : 'annulable, date limite à vérifier'
  if (c < Date.now()) return 'Annulation gratuite terminée'
  const w = new Date(c).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  return short ? `Annulable jusqu'au ${fmtShort(localDay(c))}` : `annulation gratuite jusqu'au ${w}, à votre heure (à confirmer pour la chambre choisie)`
}

/* ---------- 3. Trains pas encore en vente ---------- */
// Relevé sur sncf-connect.com le 31/12/2026. À actualiser à chaque ouverture des ventes.
const RAIL = { lu: '31/12/2026', fin: '2027-07-02', avec: ['FR', 'IT', 'ES', 'LU', 'CH'] }
function railNote(l) {
  if (!l || !l.date || l.booked || !S.prefs.modes.train || !CITIES[l.from] || !CITIES[l.to] || l.from === l.to || !legPlan(l).omio) return ''
  if (l.real && l.real.date === l.date && l.real.opts.some((o) => o.mode === 'train')) return ''
  const a = CITIES[l.from].cc, b = CITIES[l.to].cc
  if ((a === 'FR' || b === 'FR') && RAIL.avec.includes(a) && RAIL.avec.includes(b) && l.date > RAIL.fin) return `Les TGV INOUI et OUIGO ne sont pas encore en vente pour ce jour : ventes ouvertes jusqu'au ${fmtShort(RAIL.fin)} ${RAIL.fin.slice(0, 4)} (relevé du ${RAIL.lu})`
  if ((a === 'DE' || b === 'DE') && (a === 'FR' || b === 'FR' || a === b) && diffDays(todayIso(), l.date) > 183) return 'Ces trains sont en général mis en vente 6 mois avant le départ'
  return ''
}
function railHtml(t) {
  const list = t.legs.map((l, i) => ({ l, i, n: railNote(l) })).filter((x) => x.n); if (!list.length) return ''
  return `<div class="flex rail">${list.map((x) => `<p><b>${esc(CITIES[x.l.from].n)} → ${esc(CITIES[x.l.to].n)}</b> : ${esc(x.n)}.</p>${srcReady() ? `<button class="btn sm" data-act="follow-rail" data-i="${x.i}">${ICON.bell} ${(t.follow || {})[railKey(x.l)] ? 'Ouverture surveillée (arrêter)' : 'Surveiller l\'ouverture'}</button>` : ''}`).join('')}</div>`
}

/* ---------- 4. Fiche de confiance ---------- */
// Six lignes, toujours les mêmes ; « confirmé » seulement si le site l'a écrit.
function mateOf(t, i) { // l'autre moitié d'un billet aller-retour ou multidestination
  const l = t.legs[i], o = l && l.opt; if (!o) return -1
  if (o.pair) return t.legs.findIndex((x) => x.opt && x.opt.rt && x.opt.rt.id === o.pair.id)
  if (o.rt && o.rt.far) return t.legs.findIndex((x) => x.opt && x.opt.pair && x.opt.pair.id === o.rt.id)
  return t.legs.findIndex((x, j) => j !== i && x.opt && x.opt.real && x.from === l.to && x.to === l.from && ((o.rt && x.date === o.rt.ret) || (x.opt.rt && x.opt.rt.ret === l.date)))
}
function proofLines(t, kind, i) {
  const x = itemOfKind(t, kind, i), L = [], add = (n, ok, s) => L.push({ n, ok, s }), at = new Date(x.checked).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const seller = x.agent || (/^Google (Flights|Hotels)/.test(x.source) ? '' : x.source)
  if (kind === 'leg') {
    const m = mateOf(t, i), whole = m >= 0 ? x.price + t.legs[m].opt.price : x.price, d = x.det
    add('Prix total', true, `${euro(whole)} pour tout le groupe${m >= 0 ? ', aller et retour' : ''}${x.mode === 'avion' ? `${x.feed ? ', train compris' : ''}${x.gap ? ', ' + x.gap + ' non compris' : ''}, hors options` : ''}`)
    add('Relevé', !isOld(x), at)
    add('Vendeur', !!seller, seller || 'pas indiqué par Google Flights')
    add('Bagages', !!(d && d.bags.length), d && d.bags.length ? d.bags.join(' ; ') : x.mode === 'avion' ? 'souvent en supplément, à vérifier' : 'à vérifier')
    add('Échange, remboursement', !!(d && d.ext.length), d && d.ext.length ? d.ext.join(' ; ') : 'à vérifier')
    add('Horaires', true, `${fmtTime(x.dep)} → ${fmtTime(x.arrMin)}${x.arrOff ? ' (+' + x.arrOff + ' j)' : ''}`)
  } else {
    add('Prix total', x.taxIn, `${euro(x.total)} pour le séjour${x.taxIn ? ', taxes annoncées comprises' : ', frais et taxes à vérifier'}`)
    add('Relevé', !isOld(x), at)
    add('Vendeur', !!seller, seller || 'à vérifier')
    add('Paiement', !!x.noPrepay, x.noPrepay ? 'réservation possible sans payer d\'avance' : 'moment du paiement à vérifier')
    add('Annulation', !!(x.cancellable && x.cancelUntil), cancTxt(x))
    add('Accueil', !!x.inKnown, x.inKnown ? stayHours(x) : 'heures à vérifier')
  }
  return L
}
function proofHtml(t, kind, i, fold) {
  const x = itemOfKind(t, kind, i), it = kind === 'leg' ? t.legs[i] : x; if (!x || !isReal(x) || (x.mode === 'voiture') || (fold && it.booked)) return ''
  const L = proofLines(t, kind, i), ok = L.filter((y) => y.ok).length, d = x.det
  const list = `<ul class="proof">${L.map((y) => `<li class="${y.ok ? 'ok' : 'todo'}">${y.ok ? ICON.check : ICON.alert}<div><b>${y.n}</b> ${esc(y.s)}<small>${y.ok ? (y.n === 'Relevé' ? 'récent' : 'indiqué par le site') : 'à vérifier'}</small></div></li>`).join('')}</ul>`
  const sellers = d ? `<div class="sellers"><b>Qui vend ce billet</b>${d.sellers.map((s, n) => `<div><span>${esc(s.n)}${s.air ? ' <small>compagnie</small>' : ''}${s.sep ? ' <small>billets séparés</small>' : ''}</span><b>${euro(s.price)}</b>${n ? '' : '<span class="tag ok">Conseillé</span>'}</div>`).join('')}</div>${d.sep ? `<p class="verdict high"><b>Aller et retour sont deux billets séparés.</b> Un changement sur l'un ne protège pas l'autre.</p>` : ''}` : ''
  const body = (kind === 'leg' ? insHtml(x) : '') + list + sellers
  return fold ? `<details class="more proof-d" ${keepOpen('proof' + kind + i)}><summary>Fiche de l'offre : ${ok}/${L.length} points confirmés</summary>${body}</details>` : `<h3>Fiche de l'offre</h3>${body}`
}

/* ---------- 5. Calendrier des vrais prix ---------- */
const CAL = {} // relu sans dépense pendant 24 h
function calGroups(t) { // les vols du voyage ; un aller-retour lointain compte pour un seul prix
  const used = new Set(), out = []
  t.legs.forEach((l, i) => {
    if (used.has(i) || !l.opt || l.from === l.to || l.opt.mode !== 'avion') return
    const j = returnOf(t, i), rt = j >= 0 && t.legs[j].opt && t.legs[j].opt.mode === 'avion' ? diffDays(l.date, t.legs[j].date) : 0
    if (rt > 0) used.add(j)
    out.push({ i, from: l.from, to: l.to, off: diffDays(t.start, l.date), rt: Math.max(0, rt) })
  })
  return out
}
const calSig = (t, hh) => JSON.stringify([paxSig(hh), calGroups(t)])
async function calLoad(tripId) {
  const t = S.trips.find((x) => x.id === tripId), hh = hhOf(t), sig = calSig(t, hh), groups = calGroups(t); if ((CAL[tripId] || {}).busy) return
  CAL[tripId] = { sig, busy: true }; render()
  try {
    const maps = await Promise.all(groups.map(async (g) => {
      const l = t.legs[g.i], a = await flyCode(l, 'a'), b = await flyCode(l, 'b')
      const s = addDays(l.date, -30), e = addDays(l.date, 30), min = addDays(todayIso(), 1), max = addDays(todayIso(), 330 - g.rt), start = s < min ? min : s, end = e > max ? max : e
      if (start > end) throw new SrcError('dates trop lointaines : les prix sortent environ 11 mois à l\'avance')
      const list = await srcCached('cal', Object.assign({ engine: 'google_flights_calendar', departure_id: a, arrival_id: b, date_range_start: start, date_range_end: end, type: g.rt ? 1 : 2, currency: 'EUR', hl: 'fr', gl: 'fr' }, g.rt ? { round_trip_days: g.rt } : {}, paxFlight(hh)), (d) => (d.prices || []).map((x) => [x.outbound_date, money(x.price)]).filter((x) => x[0] && x[1]), false, 70)
      if (!list.length) throw new SrcError(`aucun prix publié pour ${CITIES[l.from].n} → ${CITIES[l.to].n}`)
      return { off: g.off, a, b, map: Object.fromEntries(list) }
    }))
    CAL[tripId] = { sig, maps, at: Date.now() }
  } catch (e) { CAL[tripId] = { sig, err: e.message } }
  srcState(); refresh()
}
function calDays(t, c) { // total des vols pour chaque jour de départ où tous les prix sont connus
  const out = []
  for (let k = -62; k <= 62; k++) { const start = addDays(t.start, k); let sum = 0; for (const m of c.maps) { const p = m.map[addDays(start, m.off)]; if (!p) { sum = 0; break } sum += p } if (sum) out.push({ k, start, sum }) }
  return out
}
function calHtml(t, hh) {
  if (!srcReady()) return ''
  const groups = calGroups(t); if (!groups.length) return ''
  if (t.legs.some((l) => l.booked) || t.stops.some((s) => s.stay && s.stay.booked)) return `<div class="flex muted">${ICON.lock} Calendrier des prix indisponible : une partie du voyage est déjà réservée.</div>`
  const c = CAL[t.id], n = groups.length, head = (s) => `<div class="flex cal"><div class="flex-h"><b>Quel jour partir ?</b>${s || ''}</div>`
  if (c && c.sig === calSig(t, hh)) {
    if (c.busy) return head() + '<p class="hint"><span class="spin"></span> Lecture des prix jour par jour…</p></div>'
    if (c.maps) {
      const days = calDays(t, c); if (!days.length) return head() + '<p class="hint">Aucun jour où tous les vols du voyage ont un prix publié.</p></div>'
      const min = Math.min(...days.map((d) => d.sum)), best = days.find((d) => d.sum === min), cur = days.find((d) => d.k === 0), first = (toDate(days[0].start).getUTCDay() + 6) % 7, by = new Map(days.map((d) => [d.start, d]))
      const span = diffDays(days[0].start, days[days.length - 1].start) + 1
      const cells = Array.from({ length: span }, (_, n0) => { const iso = addDays(days[0].start, n0), d = by.get(iso); return d ? `<button class="fx ${d.k === 0 ? 'cur' : ''} ${d.sum <= min * 1.05 ? 'best' : ''}" data-act="flex" data-k="${d.k}" ${d.k === 0 ? 'disabled' : ''} aria-label="Partir le ${fmtDay(iso)}, ${euro(d.sum)}"><small>${fmtShort(iso)}</small><b>${d.sum < 1000 ? euro(d.sum) : Math.round(d.sum).toLocaleString('fr-FR')}</b></button>` : `<span class="fx none"><small>${fmtShort(iso)}</small></span>` }).join('')
      // Prix du calendrier très différent des vols déjà trouvés le même jour : on le dit au lieu de laisser croire à une économie.
      const known = groups.reduce((a, g) => { const l = t.legs[g.i], r = l.real && l.real.date === l.date ? l.real.opts.filter((o) => o.mode === 'avion' && !(o.rt && o.rt.far) && !o.pair).map((o) => (o.rt ? o.rt.low : ticketOnly(o))) : []; return a == null || !r.length ? null : a + Math.min(...r) }, 0)
      const odd = known && cur && (cur.sum < known * 0.65 || cur.sum > known * 1.5)
      return head(cur && min < cur.sum * 0.97 ? `<small class="save">${euro(cur.sum - min)} de moins en partant le ${fmtShort(best.start)}</small>` : cur ? '<small>vos dates sont parmi les moins chères</small>' : '') + `
        <div class="cal-g"><i>L</i><i>M</i><i>M</i><i>J</i><i>V</i><i>S</i><i>D</i>${'<span></span>'.repeat(first)}${cells}</div>
        ${odd ? `<p class="hint"><b>Écart à vérifier :</b> pour vos dates, les vols trouvés coûtent ${euro(known)}, le calendrier annonce ${euro(cur.sum)}.</p>` : ''}
        <p class="hint">Vols seuls (${c.maps.map((m) => m.a + ' → ' + m.b).join(', ')}), prix le plus bas de chaque jour selon Google Flights. Trains et logements non compris. Touchez un jour pour décaler tout le voyage.</p></div>`
    }
  }
  const err = c && c.err && c.sig === calSig(t, hh) ? `<p class="hint">Calendrier indisponible : ${esc(c.err)}.</p>` : ''
  return head() + `<p class="hint">Comparez les vrais prix des vols, un mois avant et un mois après vos dates.</p>${err}<button class="btn wide" data-act="cal">Voir les prix jour par jour</button><small class="cost">${n} recherche${n > 1 ? 's' : ''}</small></div>`
}

/* ---------- 6. Prix complet d'un vol : vendeurs, bagages, échange ---------- */
function ticketOf(t, i) { // où se trouve le jeton de réservation du billet, et comment le redemander
  const l = t.legs[i], o = l && l.opt; if (!o || !isReal(o) || o.mode !== 'avion' || !/^Google Flights( \+|$)/.test(o.source)) return null
  const m = mateOf(t, i)
  if (m < 0) return o.rt || !o.book ? null : { a: i, b: -1, book: o.book }
  const a = o.rt ? i : m, b = o.rt ? m : i, x = t.legs[b].opt; return x.book ? { a, b, book: x.book, far: !!t.legs[a].opt.rt.far } : null
}
function sellersOf(d) {
  const arr = (x) => (Array.isArray(x) ? x.map(String) : [])
  return (d.booking_options || []).map((x) => {
    const one = (b) => ({ n: b.book_with || '', air: b.airline === true, price: money(b.price), title: b.option_title || '', ext: arr(b.extensions), bags: arr(b.baggage_prices), sep: false })
    if (x.together && money(x.together.price)) return one(x.together)
    if (!x.departing || !x.returning) return null
    const a = one(x.departing), b = one(x.returning); if (!a.price || !b.price) return null
    return { n: a.n === b.n ? a.n : `${a.n} + ${b.n}`, air: a.air && b.air, price: a.price + b.price, title: '', ext: [...new Set([...a.ext, ...b.ext])], bags: [...a.bags.map((y) => 'Aller : ' + y), ...b.bags.map((y) => 'Retour : ' + y)], sep: true }
  }).filter((x) => x && x.n && x.price)
}
function rankSellers(list) { // la compagnie d'abord si elle n'est pas plus de 5 % plus chère ; sinon prix et fiabilité du vendeur
  const by = new Map(); list.forEach((s) => { const k = s.n + s.sep; if (!by.has(k) || by.get(k).price > s.price) by.set(k, s) })
  const v = (s) => trustPrice(s.price, s.air ? 'officiel' : trustOf('', s.n)) * (s.sep ? 1.05 : 1), all = [...by.values()].sort((a, b) => v(a) - v(b)), min = Math.min(...all.map((s) => s.price))
  const air = all.filter((s) => s.air && !s.sep && s.price <= min * 1.05).sort((a, b) => a.price - b.price)[0]
  return air ? [air, ...all.filter((s) => s !== air)] : all
}
const detBtn = (t, kind, i) => { const k = kind === 'leg' && srcReady() && !t.legs[i].booked && ticketOf(t, i); return k && !t.legs[i].opt.det ? `<button class="btn sm" data-act="full" data-i="${i}">Prix complet (1 recherche)</button>` : '' }
async function fullPrice(tripId, i) {
  const t = S.trips.find((x) => x.id === tripId), k = ticketOf(t, i), hh = hhOf(t), busy = `${tripId}:leg:${i}`; if (!k || LV.busy[busy]) return
  const keys = [k.a, k.b].filter((n) => n >= 0).map((n) => [n, t.legs[n].opt.key]); LV.busy[busy] = true; toast('Recherche des vendeurs et des bagages…')
  try {
    const p = Object.assign(k.far ? await multiParams(t, k.a, k.b, hh) : await flightParams(t.legs[k.a], hh, k.b >= 0 ? t.legs[k.b].date : null), { booking_token: k.book })
    const list = rankSellers(sellersOf(await srcGet('/offres', p))); if (!list.length) throw new SrcError('aucun vendeur indiqué pour ce vol')
    const tt = S.trips.find((x) => x.id === tripId); if (!tt || keys.some(([n, key]) => !tt.legs[n] || !tt.legs[n].opt || tt.legs[n].opt.key !== key)) return
    const top = list[0], det = { at: new Date().toISOString(), sellers: list.slice(0, 5).map(({ n, air, price, sep }) => ({ n, air, price, sep })), ext: [top.title, ...top.ext].filter(Boolean).slice(0, 6), bags: top.bags.slice(0, 6), sep: top.sep }
    if (!top.ext.length) det.ext = []
    const was = keys.reduce((a, [n]) => a + ticketOnly(tt.legs[n].opt), 0), last = keys[keys.length - 1][0]
    keys.forEach(([n]) => { const o = tt.legs[n].opt; tt.legs[n].opt = Object.assign({}, o, { det, agent: top.n, trust: top.air ? 'officiel' : trustOf('', top.n), checked: det.at }) })
    const o = tt.legs[last].opt, first = keys.length > 1 ? ticketOnly(tt.legs[keys[0][0]].opt) : 0
    o.base = o.base || o.price; o.price = Math.max(1, top.price - first) + (o.feed || 0)
    save(); const d = Math.round(top.price - was); toast(`${top.n} : ${euro(top.price)}${d ? ` (${signedEuro(d)} par rapport au prix affiché)` : ''}.`)
  } catch (e) { toast('Détail indisponible : ' + e.message + '.') } finally { delete LV.busy[busy]; srcState(); refresh() }
}

/* ---------- 7. Un seul billet pour arriver dans une ville et repartir d'une autre ---------- */
function openPair(t) {
  if (!S.prefs.modes.avion) return null
  const far = (l) => l && !l.booked && l.opt && l.opt.mode === 'avion' && l.from !== l.to && !legPlan(l).omio && dist(l.from, l.to) >= 2500
  for (let i = 0; i < t.legs.length; i++) {
    const l = t.legs[i]; if (!far(l) || returnOf(t, i) >= 0 || l.opt.rt) continue
    for (let j = t.legs.length - 1; j > i; j--) { const m = t.legs[j]; if (far(m) && m.to === l.from && m.from !== l.to && !m.opt.pair) return [i, j] }
  }
  return null
}
async function multiParams(t, i, j, hh) {
  const seg = async (l) => ({ departure_id: await flyIds(l.from, l.to), arrival_id: await flyIds(l.to, l.from), date: l.date })
  return Object.assign({ engine: 'google_flights', type: 3, multi_city_json: JSON.stringify([await seg(t.legs[i]), await seg(t.legs[j])]), currency: 'EUR', hl: 'fr', gl: 'fr' }, paxFlight(hh))
}
async function multiTrip(tripId, legs) {
  const t = S.trips.find((x) => x.id === tripId), pr = openPair(t); if (!pr || !pr.some((i) => legs.includes(i))) return
  const [i, j] = pr, hh = hhOf(t), A = t.legs[i], B = t.legs[j], sig = [A, B].map((l) => [l.from, l.to, l.date].join()).join('|'), pax = paxSig(hh)
  const sum = isReal(A.opt) && isReal(B.opt) ? A.opt.price + B.opt.price : Infinity
  const say = (l, s) => { if (l.real && !l.real.why.includes(s)) l.real.why += ' ' + s }
  try {
    const p = await multiParams(t, i, j, hh), outs = bestLegs((await feedFlights(A, hh, (await srcCached('multi', p, flightOffers)).filter((o) => o.token))).list, hh), out = outs.find((o) => o.price < sum * 0.97)
    if (!outs.length) return
    if (!out) { const m = `Billet unique avec le retour vérifié : dès ${euro(Math.min(...outs.map((o) => o.price)))}, pas plus avantageux.`; say(A, m); say(B, m); save(); return }
    const backs = (await feedFlights(B, hh, await srcCached('multi2', Object.assign({}, p, { departure_token: out.token }), flightOffers))).list, back = bestLegs(backs, hh).find((o) => o.price + (out.feed || 0) < sum * 0.97 && !(o.gap && !B.opt.gap))
    const tt = S.trips.find((x) => x.id === tripId), a = tt && tt.legs[i], b = tt && tt.legs[j]
    if (!back || !a || !b || a.booked || b.booked || paxSig(hhOf(tt)) !== pax || [a, b].map((l) => [l.from, l.to, l.date].join()).join('|') !== sig) return
    const id = hash(sig + out.dep + back.dep + back.price), ticket = ticketOnly(back), all = back.price + (out.feed || 0), note = `Billet unique aller et retour : ${euro(ticket)} au total, à réserver ensemble`
    const oa = toLegOpt(Object.assign({}, out, { price: ticket / 2 + (out.feed || 0), note, rt: { id, far: b.from, token: null, out: a.date, ret: b.date, low: ticketOnly(out) } }), 'm', a)
    const ob = toLegOpt(Object.assign({}, back, { price: back.price - Math.round(ticket / 2), ins: null, note, pair: { id } }), 'm', b); if (!oa || !ob) return
    const why = sum < Infinity ? `Billet unique choisi : ${euro(sum - all)} de moins que deux allers simples (${euro(sum)}).` : 'Billet unique pour arriver dans une ville et repartir d\'une autre.'
    ;[[a, oa], [b, ob]].forEach(([l, o]) => { tidy([o], [], (x) => x.price); o.bestPrice = false; const r = l.real && l.real.date === l.date ? l.real : { date: l.date, opts: [], why: '' }; l.real = { date: l.date, at: new Date().toISOString(), opts: [o, ...r.opts.filter((x) => !x.pair && !(x.rt && x.rt.far))], why: (r.why + ' ' + why).trim() }; l.opt = o; delete l.miss })
    sync(tt, hhOf(tt)); save()
  } catch (e) { if (e.stop) SR.err = e.message; else { say(A, `Billet unique non comparé : ${e.message}.`); save() } }
}
// Choisir une moitié du billet unique choisit l'autre ; renvoie faux si l'offre n'est pas un billet unique.
function pickPair(t, i, o) {
  const id = (o.rt && o.rt.far && o.rt.id) || (o.pair && o.pair.id); if (!id) return false
  const half = (l) => ((l.real && l.real.date === l.date && l.real.opts) || []).find((x) => (x.pair && x.pair.id === id) || (x.rt && x.rt.far && x.rt.id === id)), m = t.legs.find((l, j) => j !== i && !l.booked && half(l))
  if (!m) return false
  m.opt = half(m); t.legs[i].opt = o; return true
}
// Une moitié seule n'a pas de prix à elle : on revient à la meilleure offre vendue séparément, sinon « à chercher ».
function keepPairs(t) {
  t.legs.forEach((l, i) => {
    const o = l.opt; if (!o || !o.real || l.booked || !((o.rt && o.rt.far) || o.pair) || mateOf(t, i) >= 0) return
    const alt = realLegOpts(l, l.date).find((x) => S.prefs.modes[x.mode]); if (alt) l.opt = alt; else dropReal(l)
  })
}

/* ---------- Ce que Wayline fait gagner ---------- */
// Uniquement à partir des vraies offres trouvées pour ce voyage : le choix actuel face à la moyenne des offres comparées (3 au moins).
// Rien n'est estimé, et rien ne s'affiche s'il n'y a pas de gain.
let gainMemo = { k: '', v: null }
function gains(t, hh) {
  const live = t.legs.map((l) => (l.opt && l.opt.real && l.real && l.real.date === l.date ? l.real.opts : []))
  const key = JSON.stringify([t.id, t.start, t.origin, paxSig(hh), S.prefs.modes, t.legs.map((l, i) => [l.to, l.booked, l.opt && l.opt.key, l.opt && l.opt.price, live[i].map((o) => [o.key, o.price])]), t.stops.map((s) => [s.nights, s.stay && s.stay.name, s.stay && s.stay.total, s.stay && s.stay.paid, s.real && s.real.at])])
  if (gainMemo.k === key) return gainMemo.v
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, g = { money: 0, base: 0, time: 0, n: 0, traps: [] }
  t.legs.forEach((l, i) => {
    const o = l.opt, opts = live[i].filter((x) => !x.noPrice && !x.gap && S.prefs.modes[x.mode]); if (!o || l.paid || !isReal(o) || o.gap || opts.length < 3) return
    g.money += mean(opts.map((x) => x.price)) - o.price; g.base += o.price; g.time += mean(opts.map((x) => x.dur)) - o.dur; g.n += opts.length
  })
  t.stops.forEach((st, i) => {
    const s = st.stay, opts = s && !s.paid && isReal(s) ? realStayOpts(st, expectedStay(t, i)) : []; if (opts.length < 3) return
    g.money += mean(opts.map((x) => x.total)) - s.total; g.base += s.total; g.n += opts.length
  })
  // Pièges : offres trouvées qui auraient créé une alerte de trajet que le choix actuel n'a pas.
  const bad = (x, i) => checkTrip(x, hh, S.prefs, []).filter((y) => y.level !== 'info' && y.where.t === 'leg' && y.where.i === i)
  t.legs.forEach((l, i) => {
    if (l.booked || live[i].length < 2 || bad(t, i).length) return
    live[i].filter((o) => o.key !== l.opt.key && S.prefs.modes[o.mode]).forEach((o) => { const x = clone(t); x.legs[i].opt = clone(o); const y = bad(x, i)[0]; if (y) g.traps.push({ leg: `${CITIES[l.from].n} → ${CITIES[l.to].n}`, at: fmtTime(o.dep), why: y.title.replace(/^.+ → [^:]+ : (.)/, (_, c) => c.toUpperCase()) }) })
  })
  gainMemo = { k: key, v: g }; return g
}
function gainHtml(t, hh) {
  const g = gains(t, hh), money = g.money >= 5 && g.money >= g.base * 0.02 ? Math.round(g.money) : 0, time = g.time >= 30 ? Math.round(g.time / 5) * 5 : 0, k = g.traps.length, s = k > 1 ? 's' : ''
  const head = [money && `${euro(money)} de moins`, time && `${fmtDur(time)} de trajet en moins`, k && `${k} piège${s} évité${s}`].filter(Boolean); if (!head.length) return ''
  const cost = money && g.time <= -30 ? `, pour ${fmtDur(Math.round(-g.time / 5) * 5)} de trajet en plus` : time && g.money <= -5 ? `, pour ${euro(-g.money)} de plus` : ''
  return `<details class="gain" ${keepOpen('gain')}><summary>${ICON.spark}<span><b>${head.join(' · ')}</b><small>avec Wayline, sur ce voyage</small></span></summary><ul>
    ${money || time ? `<li>Par rapport à la moyenne des ${g.n} vraies offres comparées (trajets et logements)${cost}.</li>` : ''}
    ${g.traps.slice(0, 3).map((x) => `<li>${esc(x.leg)}, départ ${x.at} : écarté. ${esc(x.why)}.</li>`).join('')}${k > 3 ? `<li>Et ${k - 3} autre${k > 4 ? 's' : ''}.</li>` : ''}</ul></details>`
}

/* ---------- 8. Suivi des prix ---------- */
const railKey = (l) => ['R', l.from, l.to, l.date].join('|')
const followKey = (t, kind, i) => { if (kind === 'leg') { const l = t.legs[i], o = l.opt; return ['L', l.from, l.to, l.date, o.mode, o.dep, o.arrMin].join('|') } const s = t.stops[i].stay; return ['S', t.stops[i].city, s.from, s.nights, norm(s.name)].join('|') }
function canFollow(t, kind, i) {
  const x = itemOfKind(t, kind, i); if (!srcReady() || !x || !isReal(x) || !siteOf(x) || t.start < todayIso()) return false
  if (kind === 'stay') return !x.booked || cancOpen(x)
  return !t.legs[i].booked && (x.rt ? !!x.rt.low : !isRoundTicket(t, t.legs[i]))
}
const followBtn = (t, kind, i) => (canFollow(t, kind, i) ? `<button class="btn sm" data-act="follow" data-kind="${kind}" data-i="${i}" aria-pressed="${!!(t.follow || {})[followKey(t, kind, i)]}">${ICON.bell} ${(t.follow || {})[followKey(t, kind, i)] ? 'Prix suivi (arrêter)' : 'Suivre le prix'}</button>` : '')
function followDue(t) {
  const f = t.follow || {}, out = [], ago = (k) => Date.now() - f[k].at
  t.legs.forEach((l, i) => {
    if (l.opt && f[railKey(l)] && railKey(l) in f && ago(railKey(l)) > 7 * DAY_MS) out.push({ kind: 'rail', i, k: railKey(l) })
    if (l.opt && canFollow(t, 'leg', i)) { const k = followKey(t, 'leg', i); if (f[k] && ago(k) > 7 * DAY_MS) out.push({ kind: 'leg', i, k }) }
  })
  t.stops.forEach((st, i) => { if (!canFollow(t, 'stay', i)) return; const k = followKey(t, 'stay', i), soon = cancOpen(st.stay) && Date.parse(st.stay.cancelUntil) - Date.now() < 3 * DAY_MS; if (f[k] && ago(k) > (soon ? 1 : 7) * DAY_MS) out.push({ kind: 'stay', i, k }) })
  return out
}
async function rtLow(t, i) { // aller-retour ou billet unique : le total « dès » de ce même aller, en une recherche
  const l = t.legs[i], o = l.opt, hh = hhOf(t)
  const list = o.rt.far ? await srcCached('multi', await multiParams(t, i, mateOf(t, i), hh), flightOffers, true) : o.source === 'Skyscanner' ? await skyFlights(l, hh, o.rt.ret, true) : await srcCached('aller', await flightParams(l, hh, o.rt.ret), flightOffers, true)
  const same = list.filter((x) => hm(x.dep) === o.dep && hm(x.arr) === o.arrMin && (x.changes || 0) === o.changes); return same.length ? Math.min(...same.map((x) => x.price)) : null
}
async function followOne(tripId, x) {
  const get = () => S.trips.find((y) => y.id === tripId), t = get(), item = itemOfKind(t, x.kind === 'stay' ? 'stay' : 'leg', x.i), name = x.kind === 'stay' ? item.name : `${CITIES[t.legs[x.i].from].n} → ${CITIES[t.legs[x.i].to].n}`
  const news = (tt, txt, good) => { tt.news = [{ id: uidNews(), txt, good, kind: x.kind === 'stay' ? 'stay' : 'leg', i: x.i }, ...(tt.news || [])].slice(0, 5) }
  const still = (tt) => tt && (tt.follow || {})[x.k] && (x.kind === 'rail' ? tt.legs[x.i] && railKey(tt.legs[x.i]) === x.k : itemOfKind(tt, x.kind, x.i) && followKey(tt, x.kind, x.i) === x.k)
  if (x.kind === 'rail') {
    const n = (await omioSearch(t.legs[x.i], hhOf(t), true)).filter((o) => o.mode === 'train').length, tt = get(); if (!still(tt)) return
    if (n) { delete tt.follow[x.k]; delete tt.legs[x.i].miss; news(tt, `Les trains ${name} sont en vente : cherchez-les maintenant.`, true) } else tt.follow[x.k].at = Date.now()
    return
  }
  const rt = x.kind === 'leg' && item.rt, now = rt ? await rtLow(t, x.i) : await priceNow(t, x.kind, x.i), tt = get(); if (!still(tt)) return
  tt.follow[x.k].at = Date.now()
  if (now == null) { news(tt, `${name} : l'offre suivie n'apparaît plus sur ${item.source}.`, false); return }
  const booked = x.kind === 'stay' && item.booked, was = rt ? item.rt.low : booked ? item.paid || item.total : priceOfItem(x.kind, item), v = rt ? now : priceOfItem(x.kind, now), d = v - was
  const big = Math.abs(d) >= Math.max(5, was * 0.02)
  if (booked) { // jamais modifié tout seul : c'est votre réservation
    if (d < 0 && big && tt.follow[x.k].said !== v) { tt.follow[x.k].said = v; news(tt, `${name} : ${euro(v)} aujourd'hui, au lieu de ${euro(was)}. Comparez la chambre et les conditions, réservez la nouvelle offre, puis annulez l'ancienne avant le ${fmtShort(cancDay(item))}.`, true) }
    return
  }
  if (rt) tt.legs[x.i].opt = Object.assign({}, tt.legs[x.i].opt, { rt: Object.assign({}, item.rt, { low: v }) }); else putPrice(tt, x.kind, x.i, now)
  if (big) news(tt, `${name} : ${d < 0 ? 'baisse' : 'hausse'} de ${euro(Math.abs(d))}, ${rt ? 'aller-retour dès ' : ''}${euro(v)} aujourd'hui.${rt ? ' Relancez la recherche pour voir les retours.' : ''}`, d < 0)
}
const uidNews = () => Math.random().toString(36).slice(2, 9)
let following = false
async function followRun() { // à l'ouverture : 5 vérifications au plus, jamais sur les 20 dernières recherches du mois
  if (following || !srcReady() || !navigator.onLine) return
  const list = S.trips.flatMap((t) => followDue(t).map((x) => ({ id: t.id, x }))).slice(0, 5); if (!list.length) return
  following = true
  try {
    await srcState(); if (SR.left != null && SR.left < 20) return
    for (const { id, x } of list) { try { await followOne(id, x) } catch (e) { if (e.stop) break } save(); refresh() }
  } finally { following = false; srcState() }
}
function newsHtml(t) {
  const list = (t ? [t] : S.trips).flatMap((x) => (x.news || []).map((n) => ({ n, t: x }))); if (!list.length) return ''
  return `<div class="news">${list.slice(0, 5).map(({ n, t: x }) => `<div class="banner ${n.good ? 'ok' : 'warn'}">${ICON.bell}<div><b>${n.good ? 'Bonne nouvelle' : 'À savoir'}${t ? '' : ' : ' + esc(tripTitle(x))}</b><small>${esc(n.txt)}</small><button class="btn sm" data-act="news-see" data-id="${x.id}" data-n="${n.id}">Voir</button> <button class="link sm" data-act="news-ok" data-id="${x.id}" data-n="${n.id}">Compris</button></div></div>`).join('')}</div>`
}
const newsDrop = (el) => { const t = S.trips.find((x) => x.id === el.dataset.id), n = t && (t.news || []).find((x) => x.id === el.dataset.n); if (n) { t.news = t.news.filter((x) => x !== n); save() } return { t, n } }
const followSet = (t, k) => { const f = Object.assign({}, t.follow), on = !f[k]; if (on) f[k] = { at: Date.now() }; else delete f[k]; t.follow = f; save(); render(); return on }

/* ---------- 9. Les recherches là où l'argent se joue (niveau Malin) ---------- */
// Même dépense qu'avant (une recherche de plus par logement), mais versée aux postes les plus chers.
function extrasPlan(t, legs, stays) {
  const real = (x) => (isReal(x) ? (x.total != null ? x.total : x.price) : Infinity)
  const posts = [...stays.map((i) => ({ kind: 'stay', i, max: 2, p: real(t.stops[i].stay) })), ...legs.filter((i) => { const l = t.legs[i], pl = legPlan(l); return pl.omio && pl.flight && !l.booked && !isRoundTicket(t, l) }).map((i) => ({ kind: 'leg', i, max: 1, p: real(t.legs[i].opt) }))].sort((a, b) => (a.p === b.p ? 0 : b.p - a.p))
  const total = posts.reduce((a, x) => a + (x.p < Infinity ? x.p : 0), 0); let left = stays.length
  return posts.map((x) => { const n = x.p < Math.max(80, total * 0.05) ? 0 : Math.min(left, x.max); left -= n; return Object.assign(x, { n }) }).filter((x) => x.n)
}
async function staysAndExtras(tripId, legs, stays, step) {
  const get = () => S.trips.find((x) => x.id === tripId), one = (i) => step(() => srcOne(tripId, 'stay', i, true))
  if (SR.level !== 'malin') return pool(stays.map(one), 4)
  SR.force = 'eco'
  try {
    await pool(stays.map(one), 4)
    if (SR.err || !get()) return
    const plan = extrasPlan(get(), legs, stays).map((x) => Object.assign(x, { key: followKey(get(), x.kind, x.i) }))
    LV.busy[tripId] = plan.length || 1
    for (const lv of ['complet', 'malin']) { // les sites déjà interrogés sont relus en mémoire, sans dépense
      SR.force = lv
      await pool(plan.filter((x) => (x.n === x.max ? 'complet' : 'malin') === lv).map((x) => step(() => { const t = get(), it = t && itemOfKind(t, x.kind, x.i); return it ? srcOne(tripId, x.kind, x.i, followKey(t, x.kind, x.i) === x.key) : null })), 4) // votre propre choix entre-temps est respecté
    }
  } finally { SR.force = '' }
}

Object.assign(ACTIONS, {
  cal: () => calLoad(R.tripId),
  full: (el) => fullPrice(R.tripId, Number(el.dataset.i)),
  follow: (el) => toast(followSet(trip(), followKey(trip(), el.dataset.kind, Number(el.dataset.i))) ? 'Prix suivi : vérifié une fois par semaine, à l\'ouverture de Wayline.' : 'Suivi arrêté.'),
  'follow-rail': (el) => toast(followSet(trip(), railKey(trip().legs[Number(el.dataset.i)])) ? 'Ouverture surveillée : vérifiée une fois par semaine, à l\'ouverture de Wayline.' : 'Surveillance arrêtée.'),
  'news-ok': (el) => { newsDrop(el); render() },
  'news-see': (el) => { const { t, n } = newsDrop(el); if (!t || !n) return render(); R.view = 'trip'; R.tripId = t.id; R.tab = 'panier'; if (itemOfKind(t, n.kind, n.i)) openSheet(n.kind, { i: n.i }); else render() },
})
setTimeout(followRun, 2500)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') followRun() })
