/* =====================================================================
   WAYLINE V2.4 – PORTE À PORTE
   Chaque trajet compte aussi ce qui l'entoure : de chez vous (ou du logement) à la gare ou à l'aéroport,
   puis de l'arrivée au logement. Wayline dit à quelle heure partir et à quelle heure vous serez vraiment arrivé.
     1. Tout de suite et sans rien dépenser : durées estimées d'après la distance, toujours marquées « ≈ »,
        et liens Google Maps et Rome2Rio préremplis. Jamais de prix estimé.
     2. À la demande : vraies liaisons de Google Maps (lignes, durées, tarif quand il est publié), une recherche
        par liaison, toutes les façons de faire dans la même réponse.
   Rangé dans l.tr = { a: avant le trajet, b: après } ; a et b = { pick, real: { sig, opts }, miss }.
   Chargé après offers.js, avant aide.js ; partage ses variables globales.
   ===================================================================== */
'use strict'

const WAYS = {
  transit: { n: 'Transports', long: 'Transports en commun', ic: 'bus' },
  taxi: { n: 'Taxi ou VTC', long: 'Taxi ou VTC', ic: 'voiture' },
  auto: { n: 'Votre voiture', long: 'Votre voiture ou un proche', ic: 'voiture' },
  walk: { n: 'À pied', long: 'À pied', ic: 'walk' },
}
/* ---------- Les lieux ---------- */
const cityPlace = (k) => ({ n: 'Centre de ' + CITIES[k].n, q: placeQ(k), lat: CITIES[k].lat, lon: CITIES[k].lon, center: true })
const airportCode = (st, k) => (/\(([A-Z]{3})\)/.exec(String(st || '')) || [])[1] || String(GAIR[k] || CITIES[k].gair || '').slice(0, 3) || (airportsNear(CITIES[k])[0] || {}).id || ''
function hubPlace(o, k, st) { // gare ou aéroport du trajet choisi
  if (o.mode === 'avion') {
    const id = airportCode(st, k), a = AIR.get(id), name = o.real ? String(st).replace(/\s*\([A-Z]{3}\)\s*$/, '') : ''
    return { n: name ? `${name} (${id})` : `Aéroport ${a ? a.city + ' ' : ''}(${id || '?'})`, q: name ? `${name} (${id})` : id ? id + ' airport' : CITIES[k].n + ' airport', lat: a && a.lat, lon: a && a.lon }
  }
  const name = String(st || '').replace(/^(.*) \((gare[^)]*)\)$/, '$2, $1')
  return { n: name.replace(/^gare/, 'Gare'), q: norm(name).includes(norm(CITIES[k].n)) ? name + ', ' + countryName(k) : `${name}, ${placeQ(k)}`, station: true }
}
function homePlace(t, hh) {
  if (hh.addr && t.origin === homeOf(hh)) return { n: 'Chez vous', q: norm(hh.addr).includes(norm(CITIES[t.origin].n)) ? hh.addr : `${hh.addr}, ${placeQ(t.origin)}`, lat: CITIES[t.origin].lat, lon: CITIES[t.origin].lon, home: true }
  return Object.assign(cityPlace(t.origin), { home: true })
}
function stayPlace(st) {
  const s = st.stay, c = cityPlace(st.city); if (!s) return c
  if (s.addr) return Object.assign(c, { n: s.name, q: s.addr, center: false })
  if (s.real && s.gps) return { n: s.name, q: `${s.gps.lat},${s.gps.lon}`, lat: s.gps.lat, lon: s.gps.lon }
  if (s.real && s.source !== 'Airbnb') return Object.assign(c, { n: s.name, q: `${s.name}, ${placeQ(st.city)}`, center: false }) // le nom d'une annonce Airbnb n'est pas une adresse
  return c
}
/* ---------- Durées estimées (gratuites) ---------- */
function guess(a, b, own) {
  const crow = a.lat != null && b.lat != null ? kmOf(a, b) : 2.5, km = Math.max(1, crow * 1.35), r5 = (x) => Math.max(5, Math.round(x / 5) * 5) // une gare est supposée en ville
  const out = [{ way: 'transit', min: r5(Math.min(12 + (km < 10 ? km * 3.2 : 32 + (km - 10) * 1.3), 90 + km * 0.42)) }, { way: 'taxi', min: r5(8 + (km < 10 ? km * 2.4 : 24 + (km - 10) * 0.9)) }]
  if (own) out.push({ way: 'auto', min: r5(8 + (km < 10 ? km * 2.4 : 24 + (km - 10) * 0.9)) + 10 })
  return out.map((o) => Object.assign(o, { key: o.way, km: Math.round(km) }))
}
/* ---------- Le plan d'un trajet ---------- */
const doorSig = (x, date) => String(hash([x.from.q, x.to.q, date].join('|'))) // empreinte : l'adresse elle-même n'est pas recopiée dans le voyage
function pickWay(opts, tr, hh, at) {
  const c = hhCounts(hh), by = (w) => opts.find((o) => o.way === w), kept = opts.find((o) => o.key === tr.pick) || opts.find((o) => o.way === String(tr.pick || '').replace(/\d+$/, ''))
  if (kept) return kept
  const walk = by('walk'), day = ((at % 1440) + 1440) % 1440
  if (walk && walk.min <= 12) return walk
  if (day < 330 || day > 1380 || (S.prefs.priority === 'confort' && c.youngest !== null && c.youngest < 4)) return by('taxi') || opts[0] // la nuit, ou avec un tout-petit
  if (S.prefs.priority === 'temps') return opts.filter((o) => o.way !== 'auto').sort((a, b) => a.min - b.min)[0]
  return by('transit') || by('taxi') || opts[0]
}
function doorPlan(t, i) {
  const l = t.legs[i], o = l && l.opt; if (!o || l.from === l.to || o.mode === 'voiture') return null
  const hh = hhOf(t), last = i >= t.stops.length, long = o.mode === 'avion' && dist(l.from, l.to) > 3000
  const P = o.parts, oa = P ? { mode: P[0].mode, real: o.real } : o, ob = P ? { mode: P[P.length - 1].mode, real: o.real } : o // trajet combiné : on rejoint la gare, pas l'aéroport
  const before = oa.mode === 'avion' ? (long ? 180 : 120) : 20, after = ob.mode === 'avion' ? (long ? 45 : 30) : 5
  const a = { side: 'a', from: i ? stayPlace(t.stops[i - 1]) : homePlace(t, hh), to: hubPlace(oa, l.from, o.depSt), at: o.dep - before }
  const b = { side: 'b', from: hubPlace(ob, l.to, o.arrSt), to: last ? homePlace(t, hh) : stayPlace(t.stops[i]), at: o.arr + after }
  for (const x of [a, b]) {
    x.tr = (l.tr || {})[x.side] || {}; x.sig = doorSig(x, l.date); x.real = x.tr.real && x.tr.real.sig === x.sig ? x.tr.real : null
    const own = !!(x.from.home || x.to.home), est = guess(x.from, x.to, own)
    // Google Maps donne la route en voiture : elle vaut pour le taxi et pour votre voiture.
    x.opts = x.real ? [...x.real.opts, ...(own ? x.real.opts.filter((y) => y.way === 'taxi').map((y) => ({ ...y, way: 'auto', key: 'auto', min: y.min + 10 })) : [])] : est
    x.sel = pickWay(x.opts, x.tr, hh, x.side === 'a' ? x.at - 45 : x.at)
  }
  const leave = a.at - a.sel.min, arrive = b.at + b.sel.min
  return { l, o, a, b, out: ob.mode, before, after, leave, arrive, total: o.dep - leave + o.dur + arrive - o.arr, sure: !!(a.real && b.real) }
}
const dayTag = (min) => { const d = Math.floor(min / 1440); return d < 0 ? ' la veille' : d ? ` (+${d} j)` : '' }
const clock = (min) => fmtTime(min) + dayTag(min)
const about = (p) => (p.sure && p.o.real ? '' : '≈ ')
const homeward = (t, i) => (i >= t.stops.length ? 'chez vous' : 'au logement')
// Une estimation s'arrondit à 5 minutes, toujours du côté prudent.
const leaveOf = (p) => (about(p) ? Math.floor(p.leave / 5) * 5 : p.leave), arriveOf = (p) => (about(p) ? Math.ceil(p.arrive / 5) * 5 : p.arrive), totalOf = (p) => (about(p) ? Math.round(p.total / 5) * 5 : p.total)
const doorLine = (t, i, p) => `Partez à ${about(p)}${clock(leaveOf(p))} · ${homeward(t, i)} vers ${clock(arriveOf(p))}`
function doorText(t, i) { const p = doorPlan(t, i); return p ? `${doorLine(t, i, p)}\nAvant : ${WAYS[p.a.sel.way].long}, ${p.a.real ? '' : '≈ '}${fmtDur(p.a.sel.min)}. Après : ${WAYS[p.b.sel.way].long}, ${p.b.real ? '' : '≈ '}${fmtDur(p.b.sel.min)}.\n` : '' }

/* ---------- Le temps de transport et les alertes tiennent compte des liaisons ---------- */
const totalsBase = totals
totals = function (t) {
  const r = totalsBase(t)
  t.legs.forEach((l, i) => { const p = doorPlan(t, i); if (p) r.travel += p.total - l.opt.door })
  return r
}
const checkBase = checkTrip
checkTrip = function (t, hh, prefs, ignored) {
  const out = checkBase(t, hh, prefs, ignored), add = (x) => { if (!ignored || !ignored.includes(x.key)) out.push(x) }
  t.legs.forEach((l, i) => {
    const p = l.date === legExpectedDate(t, i) && doorPlan(t, i); if (!p) return
    const o = l.opt, st = i < t.stops.length && t.stops[i].stay, has = (k) => out.some((x) => x.where.t === 'leg' && x.where.i === i && x.key.startsWith(k))
    if (st && (!st.real || st.untilKnown) && st.until !== '24:00' && o.arr < 1440 && o.arr <= toMin(st.until) && p.arrive > toMin(st.until) && !has('late-')) {
      const quick = p.b.opts.filter((x) => p.b.at + x.min <= toMin(st.until)).sort((x, y) => x.min - y.min)[0]
      add({ key: `doorlate-${i}-${o.key}`, level: 'warn', where: { t: 'leg', i }, title: `Au logement vers ${clock(arriveOf(p))}, accueil fermé à ${fmtH(st.until)}`,
        why: `Vous arrivez à ${fmtTime(o.arrMin)} (${o.arrSt}), mais il faut encore sortir et rejoindre « ${st.name} » : ${p.b.real ? '' : 'environ '}${fmtDur(p.arrive - o.arr)}. Prévenez l'accueil.`,
        fixes: quick ? [{ label: `Prendre plutôt : ${WAYS[quick.way].long.toLowerCase()} (${fmtDur(quick.min)})`, run: (x) => setWay(x, i, 'b', quick.key) }] : [] })
    }
    if (p.leave < 270 && !has('early-')) {
      const found = realLegOpts(l, l.date), later = acceptedOpts(found.length ? found : legOptions(l.from, l.to, l.date, hh), prefs).filter((x) => x.mode === o.mode && x.dep >= o.dep + 330 - p.leave && x.arrOff === 0 && (!st || (st.real && !st.untilKnown) || x.arr <= toMin(st.until) - 60)).sort((x, y) => x.dep - y.dep)[0]
      const fixes = later && !l.booked && !isRoundTicket(t, l) ? [{ label: `Partir plus tard : ${MODES[later.mode].label.toLowerCase()} de ${fmtTime(later.dep)}`, run: (x) => { x.legs[i].opt = later } }] : []
      if (p.a.sel.way === 'transit') fixes.push({ label: 'Prévoir un taxi', run: (x) => setWay(x, i, 'a', 'taxi') })
      add({ key: `doorearly-${i}-${o.key}`, level: 'warn', where: { t: 'leg', i }, title: `Départ vers ${clock(leaveOf(p))} pour ce trajet`,
      why: `Pour être à temps à ${o.depSt}, il faut partir en pleine nuit : peu de transports en commun circulent. Réservez un taxi la veille, ou choisissez un départ plus tard.`, fixes })
    }
  })
  return out
}
function setWay(t, i, side, key) { const l = t.legs[i]; l.tr = Object.assign({}, l.tr, { [side]: Object.assign({}, (l.tr || {})[side], { pick: key }) }) }

/* ---------- Vraies liaisons (Google Maps, par le relais) ---------- */
const clock24 = (s) => { const m = /(\d{1,2})[:h](\d{2})\s*([AP])?/i.exec(String(s || '')); return m ? `${String((Number(m[1]) % (m[3] ? 12 : 24)) + (/p/i.test(m[3] || '') ? 12 : 0)).padStart(2, '0')}:${m[2]}` : '' }
function mapsWays(d) {
  const kind = (m) => (/driv|voiture/i.test(m) ? 'taxi' : /transit|transport/i.test(m) ? 'transit' : /walk|pied/i.test(m) ? 'walk' : '')
  const all = (d.directions || []).map((x) => {
    const way = kind(x.travel_mode), min = Math.round(Number(x.duration) / 60); if (!way || !(min > 0)) return null
    const rides = (x.trips || []).filter((y) => way === 'transit' && kind(y.travel_mode) === 'transit')
    return { way, min, km: x.distance ? Math.round(x.distance / 1000) : null, cost: way === 'transit' && Number(x.cost) > 0 ? Number(x.cost) : null, cur: x.currency || '', freq: way === 'transit' && /\d/.test(x.via || '') ? String(x.via) : '', via: way === 'taxi' ? String(x.via || '') : '',
      rides: rides.slice(0, 5).map((y) => ({ n: String(y.title || ''), from: String((y.start_stop || {}).name || ''), to: String((y.end_stop || {}).name || ''), at: clock24((y.start_stop || {}).time), by: String((y.service_run_by || {}).name || '') })) }
  }).filter(Boolean)
  for (const x of d.durations || []) { const way = kind(x.travel_mode), min = Math.round(Number(x.duration) / 60); if (way && min > 0 && !all.some((y) => y.way === way)) all.push({ way, min, km: null, rides: [] }) }
  const seen = new Set(), pick = (w, n) => all.filter((x) => x.way === w).sort((a, b) => a.min - b.min).filter((x) => { const k = w + x.rides.map((r) => r.n).join(); return !seen.has(k) && seen.add(k) }).slice(0, n)
  return [...pick('transit', 3), ...pick('taxi', 1), ...pick('walk', 1).filter((x) => x.min <= 40)].map((x, n, l) => ({ ...x, key: x.way + (l.slice(0, n).filter((y) => y.way === x.way).length || '') }))
}
// Heure à demander : les horaires des lignes ne sont publiés que quelques semaines à l'avance, on prend sinon le même jour de semaine, bientôt.
function mapsTime(k, date, min) {
  const far = diffDays(todayIso(), date), d = far > 21 ? addDays(date, -7 * Math.ceil((far - 21) / 7)) : date, C = CITIES[k], md = d.slice(5)
  const summer = !C.custom && ((C.r === 'eu' && !['IS', 'RU', 'BY', 'GE', 'AM', 'AZ'].includes(C.cc) && md > '03-28' && md < '10-28') || (['US', 'CA'].includes(C.cc) && k !== 'honolulu' && md > '03-10' && md < '11-03')) ? 1 : 0
  return Math.round(toDate(d).getTime() / 1000 + (min - (C.tz + summer) * 60) * 60)
}
async function doorSide(tripId, i, side) {
  const p = doorPlan(S.trips.find((x) => x.id === tripId), i); if (!p) return
  const x = p[side], l = p.l, put = (v) => { // le voyage a pu changer pendant la recherche
    const t = S.trips.find((y) => y.id === tripId), q = t && doorPlan(t, i); if (!q || q[side].sig !== x.sig) return
    q.l.tr = Object.assign({}, q.l.tr, { [side]: Object.assign({}, (q.l.tr || {})[side], v) })
  }
  try {
    checkDate(l.date)
    const opts = await srcCached('liaison', { engine: 'google_maps_directions', start_addr: x.from.q, end_addr: x.to.q, travel_mode: 6, distance_unit: 0, hl: 'fr', time: side === 'a' ? 'arrive_by:' + mapsTime(l.from, l.date, x.at) : 'depart_at:' + mapsTime(l.to, l.date, x.at) }, mapsWays)
    put(opts.length ? { real: { sig: x.sig, at: new Date().toISOString(), opts }, miss: null } : { miss: { sig: x.sig, why: 'Google Maps ne connaît pas de liaison ici' } })
  } catch (e) { put({ miss: { sig: x.sig, why: e.message } }); if (e.stop) SR.err = e.message }
}
const doorTodo = (t, only) => t.legs.flatMap((l, i) => { const p = (only == null || only === i) && doorPlan(t, i); return p ? ['a', 'b'].filter((s) => !p[s].real).map((s) => ({ i, s })) : [] })
async function doorSearch(tripId, only) {
  const t = S.trips.find((x) => x.id === tripId), k = tripId + ':door', todo = doorTodo(t, only); if (LV.busy[k] || !todo.length) return
  LV.busy[k] = todo.length; SR.err = ''; refresh()
  try { await pool(todo.map((x) => async () => { await doorSide(tripId, x.i, x.s); LV.busy[k]--; save(); refresh() }), 3) } finally { delete LV.busy[k] }
  const tt = S.trips.find((x) => x.id === tripId), left = tt ? doorTodo(tt, only).length : 0
  srcState(); refresh()
  toast(SR.err ? 'Recherche arrêtée : ' + SR.err + '.' : left ? `${left} liaison${left > 1 ? 's' : ''} sans réponse : la durée estimée reste affichée.` : 'Vraies liaisons trouvées.')
}

/* ---------- Affichage ---------- */
function doorLinks(x) {
  const e = encodeURIComponent, g = (m) => `https://www.google.com/maps/dir/?api=1&origin=${e(x.from.q)}&destination=${e(x.to.q)}&travelmode=${m}`, gps = (q) => /^-?[\d.]+,-?[\d.]+$/.test(q)
  return [{ p: 'Google Maps', url: g(x.sel.way === 'transit' ? 'transit' : x.sel.way === 'walk' ? 'walking' : 'driving'), why: 'itinéraire et horaires' }, ...(gps(x.from.q) || gps(x.to.q) ? [] : [{ p: 'Rome2Rio', url: `https://www.rome2rio.com/fr/map/${e(x.from.q)}/${e(x.to.q)}`, why: 'toutes les façons de faire, avec les tarifs habituels' }])]
}
const costTxtOf = (o) => (o.cost ? o.cost.toLocaleString('fr-FR', o.cur ? { style: 'currency', currency: /^[A-Z]{3}$/.test(o.cur) ? o.cur : 'EUR' } : {}) + ' par adulte' : '')
function wayDetail(x) {
  const o = x.sel
  if (o.rides && o.rides.length) return `<ul class="rides">${o.rides.map((r) => `<li><b>${esc(r.n)}</b> ${esc(r.from)}${r.to ? ' → ' + esc(r.to) : ''}</li>`).join('')}</ul>${[costTxtOf(o), o.freq].filter(Boolean).length ? `<small>${esc([costTxtOf(o), o.freq].filter(Boolean).join(' · '))}</small>` : ''}`
  if (o.way === 'taxi' && x.real) return `<small>${o.km ? o.km + ' km' : ''}${o.via ? ' par ' + esc(o.via) : ''}. Prix à voir avec le taxi ou l'application de VTC.</small>`
  if (o.way === 'auto') return '<small>10 min comptées pour se garer. Pensez au prix du parking.</small>'
  return ''
}
function doorStep(t, i, p, side) {
  const x = p[side], miss = x.tr.miss && x.tr.miss.sig === x.sig && !x.real ? x.tr.miss.why : ''
  return `<li class="d-move"><div class="ways" role="group" aria-label="De ${esc(x.from.n)} à ${esc(x.to.n)}">${x.opts.map((o) => `<button class="way ${o.key === x.sel.key ? 'on' : ''}" aria-pressed="${o.key === x.sel.key}" data-act="door-pick" data-i="${i}" data-side="${side}" data-key="${o.key}">${ICON[WAYS[o.way].ic]}<span>${o.rides && o.rides.length ? esc(o.rides.map((r) => r.n).join(' + ')) : WAYS[o.way].n}<small>${x.real ? '' : '≈ '}${fmtDur(o.min)}</small></span></button>`).join('')}</div>
    ${wayDetail(x)}${miss ? `<small class="d-miss">Pas de vraie liaison : ${esc(miss)}.</small>` : ''}
    <div class="d-links">${doorLinks(x).map((y) => `<a href="${esc(y.url)}" target="_blank" rel="noopener" title="${esc(y.why)}">${ICON.link} ${y.p}</a>`).join('')}</div></li>`
}
const doorBtn = (t, i) => {
  const n = doorTodo(t, i).length, k = LV.busy[t.id + ':door']
  if (k) return `<p class="hint"><span class="spin"></span> Recherche des vraies liaisons… (${k})</p>`
  if (!n) return `<p class="hint">${ICON.check} Durées données par Google Maps. Les horaires des lignes se confirment quelques jours avant.</p>`
  if (!srcReady()) return '<p class="hint">Durées estimées d\'après la distance. Les liens ouvrent le vrai itinéraire.</p>'
  return `<button class="btn wide" data-act="door-search" ${i == null ? '' : `data-i="${i}"`}>${ICON.spark} Chercher ${n > 1 ? 'les vraies liaisons' : 'la vraie liaison'}</button><small class="cost">${n} recherche${n > 1 ? 's' : ''} au plus${SR.left != null ? ` sur les ${SR.left} qui restent ce mois-ci` : ''}</small>`
}
function doorHtml(t, i) {
  const p = doorPlan(t, i), l = t.legs[i], hh = hhOf(t), own = i === 0 || i >= t.stops.length; if (!p) return l.opt && l.opt.mode === 'voiture' ? '<p class="hint">En voiture, vous allez de porte à porte : aucune liaison à prévoir.</p>' : ''
  const row = (time, title, sub) => `<li class="d-stop"><time>${fmtTime(time)}${dayTag(time) ? `<small>${dayTag(time).trim()}</small>` : ''}</time><div><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></li>`
  return `<section class="door"><h3>Porte à porte</h3>
    <p class="d-sum"><b>${doorLine(t, i, p)}</b><small>${about(p)}${fmtDur(totalOf(p))} en tout${p.sure ? '' : ', liaisons estimées (≈)'}</small></p>
    <ol class="d-line">${row(leaveOf(p), p.a.from.home ? 'Départ : ' + (p.a.from.center ? p.a.from.n : 'chez vous') : p.a.from.n)}${doorStep(t, i, p, 'a')}
      ${row(p.a.at, p.a.to.n, `${fmtDur(p.before)} avant le départ`)}
      ${l.opt.parts ? l.opt.parts.map((x, n, all) => (n ? `<li class="d-move"><small>Correspondance : ${fmtDur(x.dep - all[n - 1].arr)}${atAirport(all[n - 1].st2 + ' ', stCode(x.st1)) || atAirport(x.st1, stCode(all[n - 1].st2)) ? '' : ', changement de gare ou d\'aéroport compris'}</small></li>` : '') + row(x.dep, `${MODES[x.mode].label} de ${fmtTime(x.dep)}`, `${x.st1} → ${x.st2}, ${fmtDur(x.dur)}, arrivée ${clock(x.arr)}`)).join('') : row(l.opt.dep, `${MODES[l.opt.mode].label} de ${fmtTime(l.opt.dep)}`, `${fmtDur(l.opt.dur)}, arrivée ${clock(l.opt.arr)}${l.opt.arrOff || CITIES[l.from].tz !== CITIES[l.to].tz ? ' heure locale' : ''}`)}
      ${row(p.b.at, p.b.from.n, p.out === 'avion' ? `${fmtDur(p.after)} pour les bagages et la sortie` : 'descente et sortie')}${doorStep(t, i, p, 'b')}
      ${row(arriveOf(p), p.b.to.home ? 'Arrivée : ' + (p.b.to.center ? p.b.to.n : 'chez vous') : p.b.to.n)}</ol>
    ${comboNote(t, l)}${own && !hh.addr && t.origin === homeOf(hh) ? `<button class="link sm" data-act="sheet" data-s="hh-edit" data-id="${hh.id}">Partir de mon adresse exacte</button>` : ''}
    ${doorBtn(t, i)}</section>`
}
function doorListHtml(t) {
  const list = t.legs.map((l, i) => ({ l, i, p: doorPlan(t, i) })).filter((x) => x.p); if (!list.length) return ''
  return `<section class="flex doors"><div class="flex-h"><b>Porte à porte</b><small>liaisons comprises</small></div>
    ${list.map(({ l, i, p }) => `<button class="d-row" data-act="sheet" data-s="leg" data-i="${i}"><span class="d-ic">${ICON[WAYS[p.a.sel.way].ic]}${optIcon(l.opt)}${ICON[WAYS[p.b.sel.way].ic]}</span><span><b>${esc(CITIES[l.from].n)} → ${esc(CITIES[l.to].n)}</b><small>${fmtShort(l.date)} · ${doorLine(t, i, p)}</small></span><span class="d-tot">${about(p)}${fmtDur(totalOf(p))}</span></button>`).join('')}
    ${doorBtn(t)}</section>`
}
function doorDayHtml(t, i) { // Jour J : l'essentiel, puis les liens pour y aller
  const p = doorPlan(t, i); if (!p) return ''
  const line = (x) => `<li><b>${x.side === 'a' ? 'Avant' : 'Après'}</b> ${esc(x.sel.rides && x.sel.rides.length ? x.sel.rides.map((r) => r.n).join(' + ') : WAYS[x.sel.way].long)}, ${x.real ? '' : '≈ '}${fmtDur(x.sel.min)} jusqu'à ${esc(x.to.n)} <a href="${esc(doorLinks(x)[0].url)}" target="_blank" rel="noopener">Itinéraire</a></li>`
  return `<div class="d-day"><b>${doorLine(t, i, p)}</b><ul>${line(p.a)}${line(p.b)}</ul></div>`
}
Object.assign(ACTIONS, {
  'door-pick': (el) => { const t = trip(); setWay(t, Number(el.dataset.i), el.dataset.side, el.dataset.key); save(); render() },
  'door-search': (el) => doorSearch(R.tripId, el.dataset.i != null ? Number(el.dataset.i) : null),
})
if (R.view === 'home' && S.trips.length) render() // l'accueil déjà affiché reprend les alertes avec les liaisons
