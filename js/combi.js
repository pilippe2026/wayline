/* =====================================================================
   WAYLINE V2.6 – TRAIN + AVION, DE BOUT EN BOUT
   Une ville sans grand aéroport (Poitiers) rejoint un long-courrier par un aéroport relié au rail :
     1. les vols sont cherchés au départ du grand aéroport du pays (Paris), pas seulement du petit aéroport voisin ;
     2. le vrai train (ou car) est cherché jusqu'à la gare de l'aéroport, sinon jusqu'au centre-ville ;
     3. seules les correspondances tenables sont proposées, avec un seul prix total, à l'aller comme au retour.
   Un trajet combiné est une offre comme une autre : mode « avion », plus parts = [train, vol] et feed = prix du train.
   Ici aussi, rien n'est inventé : sans train trouvé, le vol est proposé seul et le trajet manquant est signalé.
   Chargé après offers.js, door.js et prix.js ; partage leurs variables globales.
   ===================================================================== */
'use strict'

const HUBS = ['paris', 'amsterdam', 'francfort', 'munich', 'zurich', 'londres', 'madrid', 'rome', 'milan', 'vienne', 'copenhague']
// Gares situées dans un aéroport : numéro de lieu Omio (relevé sur omio.fr le 01/01/2027).
const AIR_RAIL = { CDG: '315042' }
const hubIds = (h) => GAIR[h].split(','), stCode = (s) => (/\(([A-Z]{3})\)/.exec(String(s || '')) || [])[1] || ''
const hubMemo = new Map()
// Grand aéroport à rejoindre en train pour aller de la ville k à l'autre ville ; null s'il n'y en a pas besoin.
function hubFor(k, other) {
  const id = k + '>' + other; if (hubMemo.has(id)) return hubMemo.get(id)
  const C = CITIES[k], O = CITIES[other]; let out = null
  if (C && O && C.r === 'eu' && !C.island && !C.noRail && !HUBS.includes(k)) {
    const near = GAIR[k] ? [] : airportsNear(C), own = !!GAIR[k] || near.some((a) => a.big && kmOf(a, C) < 120), d = dist(k, other), ids = GAIR[k] ? GAIR[k].split(',') : near.map((a) => a.id)
    if (own ? d >= 2500 : d >= 700) {
      const h = HUBS.map((x) => ({ x, d: dist(k, x), home: CITIES[x].cc === C.cc })).filter((x) => x.d < (x.home ? 750 : 450)).sort((a, b) => b.home - a.home || a.d - b.d)[0]
      if (h && h.x !== other && dist(h.x, other) > 500 && !hubIds(h.x).some((a) => ids.includes(a))) out = { k: h.x, only: !own }
    }
  }
  hubMemo.set(id, out); return out
}
const groundOk = () => S.prefs.modes.train || S.prefs.modes.bus
// Aéroports à interroger pour un côté du trajet : ceux de la ville, plus ceux du grand aéroport relié.
async function flyIds(k, other) {
  const own = await airportsFor(k), h = hubFor(k, other)
  return h ? [...new Set([...own.split(','), ...hubIds(h.k)])].join(',') : own
}
const flyCity = (k, other) => { const h = hubFor(k, other); return h && h.only ? h.k : k } // ville à donner aux sites qui cherchent par ville
const flightPart = (o) => (o.parts ? o.parts.find((p) => p.mode === 'avion') : null)
async function flyCode(l, side) { // l'aéroport du vol choisi, sinon le principal
  const k = side === 'a' ? l.from : l.to, h = hubFor(k, side === 'a' ? l.to : l.from), o = l.opt, p = flightPart(o)
  if (o.real) return stCode(p ? p[side === 'a' ? 'st1' : 'st2'] : side === 'a' ? o.depSt : o.arrSt) || airportCode('', h ? h.k : k)
  return h ? hubIds(h.k)[0] : (await airportsFor(k)).slice(0, 3)
}

/* ---------- Assembler ---------- */
const atAirport = (st, code) => (/gaulle|cdg|roissy/i.test(st) ? code === 'CDG' : /a[ée]roport|airport|flughafen|schiphol/i.test(st))
function crossMin(st, code, h) { // de la gare à l'aérogare (ou l'inverse)
  if (atAirport(st, code)) return 15
  const a = AIR.get(code); return a ? guess(CITIES[h], a)[0].min + 10 : 75
}
const KEEP_MIN = (long) => (long ? { before: 150, after: 75 } : { before: 100, after: 50 }) // à l'aéroport avant le vol ; bagages et contrôles après
function bestFeed(F, list, side, code, h, hh, long) {
  const m = KEEP_MIN(long), n = Math.max(1, hhCounts(hh).persons), w = S.prefs.priority === 'prix' ? 0.02 : S.prefs.priority === 'temps' ? 0.5 : 0.15
  return list.filter((t) => (side === 'a' ? !t.arrOff && t.arr + crossMin(t.arrSt, code, h) + m.before <= F.dep : t.dep >= F.arrMin + m.after + crossMin(t.depSt, code, h)))
    .map((t) => ({ t, s: t.price / n + w * (side === 'a' ? F.dep - t.dep : t.dep - F.arrMin + t.dur) + t.changes * 15 })).sort((x, y) => x.s - y.s).map((x) => x.t)[0] || null
}
// Train avant, vol, train après : une seule durée, un seul départ, une seule arrivée.
function joinParts(a, F, b) {
  const part = (s, day) => ({ mode: s.mode, dep: day * 1440 + s.dep, arr: day * 1440 + s.arr, dur: s.dur, changes: s.changes, st1: s.depSt, st2: s.arrSt, label: s.label, price: s.mode === 'avion' ? null : s.price, url: s.url || null, source: s.source || '' })
  const parts = [a && part(a, 0), part(F, 0), b && part(b, F.arrOff)].filter(Boolean)
  let dur = parts[0].dur, conn = F.changes ? F.conn : 999
  for (let i = 1; i < parts.length; i++) { const wait = parts[i].dep - parts[i - 1].arr; conn = Math.min(conn, wait); dur += wait + parts[i].dur }
  const z = parts[parts.length - 1]
  return { parts, dur, conn, dep: parts[0].dep, arr: z.arr, arrOff: Math.floor(z.arr / 1440), arrMin: z.arr % 1440, changes: parts.reduce((s, p) => s + p.changes, parts.length - 1), depSt: parts[0].st1, arrSt: z.st2, feed: (a ? a.price : 0) + (b ? b.price : 0) }
}
const feedName = (...s) => (s.some((x) => x && x.mode === 'train') ? 'Train' : 'Car')

/* ---------- Horaires types (avant la recherche) ---------- */
const legBase = legOptions
legOptions = function (from, to, date, hh) {
  const base = legBase(from, to, date, hh), a = groundOk() && hubFor(from, to), b = groundOk() && hubFor(to, from); if (!a && !b) return base
  const long = dist(from, to) > 3000, out = [], rail = (x, y, d) => legBase(x, y, d, hh).filter((o) => ['train', 'bus'].includes(o.mode) && S.prefs.modes[o.mode])
  const fl = legBase(a ? a.k : from, b ? b.k : to, date, hh).filter((o) => o.mode === 'avion')
  for (const F of fl) {
    const ta = a && bestFeed(F, rail(from, a.k, date), 'a', hubIds(a.k)[0], a.k, hh, long), tb = b && bestFeed(F, rail(b.k, to, addDays(date, F.arrOff)), 'b', hubIds(b.k)[0], b.k, hh, long)
    if ((a && !ta) || (b && !tb)) continue
    const j = joinParts(ta, F, tb)
    out.push(Object.assign({}, F, j, { key: 'combi' + F.slot, door: j.dur + 160, price: F.price + j.feed, label: `${feedName(ta, tb)} + ${F.label.toLowerCase()}`, cancellable: false }))
  }
  const only = (a && a.only) || (b && b.only)
  return out.length ? [...out, ...base.filter((o) => o.mode !== 'avion' || !only)] : base
}

/* ---------- Vraies offres ---------- */
async function omioCity(k, h) {
  if (OMIO[k]) return OMIO[k]
  const C = CITIES[k]; if (C.omio) return C.omio
  const ids = (await srcGet('/omio-ids', { de: omioSlug(k), vers: omioSlug(h) })).ids
  return (C.omio = ids ? ids.from : '')
}
// Vols bruts → trajets complets. Au plus deux recherches de train par côté.
async function feedFlights(l, hh, list, fresh) {
  const A = hubFor(l.from, l.to), B = hubFor(l.to, l.from); if ((!A && !B) || !list.length) return { list, why: '' }
  const own = async (k) => (await airportsFor(k)).split(','), ownA = A ? await own(l.from) : [], ownB = B ? await own(l.to) : [], long = dist(l.from, l.to) > 3000, errs = new Set()
  const rows = list.map((x) => {
    const ca = stCode(x.depStation), cb = stCode(x.arrStation)
    if ((A && ![...ownA, ...hubIds(A.k)].includes(ca)) || (B && ![...ownB, ...hubIds(B.k)].includes(cb))) return null // ni l'aéroport de la ville, ni le grand aéroport (Beauvais…)
    const na = A && !ownA.includes(ca) ? A.k : null, nb = B && !ownB.includes(cb) ? B.k : null, F = toLegOpt(x, 'f', { from: na || l.from, to: nb || l.to })
    return F && { x, F, a: na && { h: na, code: ca, t: null }, b: nb && { h: nb, code: cb, t: null } }
  }).filter(Boolean)
  for (const side of groundOk() ? ['a', 'b'] : []) {
    const todo = rows.filter((r) => r[side]); if (!todo.length) continue
    const city = side === 'a' ? l.from : l.to, h = todo[0][side].h, day = (r) => (side === 'a' ? l.date : addDays(l.date, r.F.arrOff))
    // Un vol trop matinal (ou une arrivée trop tardive) ne mérite pas une recherche de train.
    const ride = (dist(city, h) * 1.22 / 175) * 60, m = KEEP_MIN(long), may = todo.filter((r) => (side === 'a' ? r.F.dep >= 330 + ride + m.before : r.F.arrMin + m.after <= 1290)).sort((p, q) => legScore(p.x, hh) - legScore(q.x, hh))
    if (!may.length) continue
    const get = async (place, date) => {
      try {
        const c = await omioCity(city, h); if (!c || !place) return []
        const from = side === 'a' ? city : h, to = side === 'a' ? h : city
        return (await omioQuery(side === 'a' ? { from: c, to: place } : { from: place, to: c }, date, hh, fresh)).filter((o) => ['train', 'bus'].includes(o.mode) && S.prefs.modes[o.mode]).map((o, n) => toLegOpt(o, 't' + n, { from, to })).filter(Boolean)
      } catch (e) { errs.add(e.message); return [] }
    }
    const fill = (set, trains) => set.forEach((r) => { if (!r[side].t) r[side].t = bestFeed(r.F, trains, side, r[side].code, h, hh, long) })
    const date = day(may[0]), same = may.filter((r) => day(r) === date), direct = AIR_RAIL[same[0][side].code]
    if (direct) fill(same, await get(direct, date)) // la gare de l'aéroport d'abord : pas de traversée de la ville
    // Un vol bien plus court que ceux déjà reliés mérite aussi un train par le centre-ville.
    const done = same.filter((r) => r[side].t), quick = Math.min(...done.map((r) => r.F.dur))
    if (!direct || done.length < Math.min(2, same.length) || same.some((r) => !r[side].t && r.F.dur + 300 < quick)) fill(same, await get(OMIO[h] || await omioCity(h, city).catch(() => ''), date))
    const other = may.find((r) => day(r) !== date)
    if (other && !same.some((r) => r[side].t)) fill(may.filter((r) => day(r) === day(other)), await get(direct || OMIO[h], day(other)))
  }
  const fed = rows.filter((r) => (!r.a || r.a.t) && (!r.b || r.b.t)), lost = rows.length - fed.length
  const out = fed.map((r) => {
    if (!r.a && !r.b) return r.x
    const j = joinParts(r.a && r.a.t, r.F, r.b && r.b.t), x = r.x
    return Object.assign({}, x, { dep: fmtTime(j.dep), arr: fmtTime(j.arr), arrDayOffset: j.arrOff, durationMin: j.dur, changes: j.changes, conn: j.conn, depStation: j.depSt, arrStation: j.arrSt, operator: `${feedName(r.a && r.a.t, r.b && r.b.t)} + ${x.operator || 'vol'}`, price: x.price + j.feed, feed: j.feed, parts: j.parts, source: x.source + ' + Omio' })
  })
  const gapOf = (r) => [r.a && !r.a.t && `${CITIES[l.from].n} → ${CITIES[r.a.h].n}`, r.b && !r.b.t && `${CITIES[r.b.h].n} → ${CITIES[l.to].n}`].filter(Boolean).join(' et '), alone = (r) => { const g = gapOf(r); return Object.assign({}, r.x, { gap: g, note: [`${g} non compris dans ce prix`, r.x.note].filter(Boolean).join(' · ') }) }
  // Vol sans train le même jour, mais bien plus court que tous les trajets complets : montré aussi, jamais choisi d'office.
  const quick = Math.min(...out.map((o) => o.durationMin)), extra = out.length ? rows.filter((r) => !fed.includes(r) && r.F.dur + 600 < quick).sort((p, q) => legScore(p.x, hh) - legScore(q.x, hh))[0] : null
  if (extra) out.push(alone(extra))
  const n = (k) => CITIES[k].n, hop = A && rows.some((r) => r.a) ? `${n(l.from)} → ${n(A.k)}` : B ? `${n(B.k)} → ${n(l.to)}` : ''
  if (out.length) return { list: out, why: `${rows.some((r) => r.a || r.b) ? 'Trajets complets : train (Omio) et vol, correspondance comprise.' : ''}${lost ? ` ${lost} vol${lost > 1 ? 's' : ''} écarté${lost > 1 ? 's' : ''} : pas de train compatible le même jour.` : ''}`.trim() }
  const why = errs.size ? [...errs][0] : groundOk() ? 'aucun train compatible le même jour' : 'vous n\'acceptez ni le train ni le car'
  return { list: rows.map(alone), why: rows.length ? `${hop} à prévoir à part : ${why}.` : '' }
}
const ticketOnly = (o) => o.price - (o.feed || 0) // le billet d'avion seul, sans le train
const feedCost = (l) => (groundOk() ? (hubFor(l.from, l.to) ? 1 : 0) + (hubFor(l.to, l.from) ? 1 : 0) : 0)

/* ---------- Affichage ---------- */
const optName = (o) => (o.parts ? [...new Set(o.parts.map((p) => MODES[p.mode].label))].join(' + ') : MODES[o.mode].label)
const optIcon = (o) => (o.parts ? `<span class="duo">${[...new Set(o.parts.map((p) => p.mode))].map(modeIcon).join('')}</span>` : modeIcon(o.mode))
const partLine = (o, p) => `${MODES[p.mode].label} ${fmtTime(p.dep)}${dayTag(p.dep)} ${p.st1} → ${fmtTime(p.arr)}${dayTag(p.arr)} ${p.st2}${o.real ? ` · ${euro(p.price == null ? ticketOnly(o) : p.price)}` : ''}`
const partsHtml = (o) => (o.parts ? `<ul class="parts">${o.parts.map((p) => `<li>${modeIcon(p.mode)}<span>${esc(partLine(o, p))}</span></li>`).join('')}</ul>` : '')
function partOffers(o) { // un lien par billet à acheter
  return o && o.real && o.parts ? o.parts.filter((p) => p.url).sort((a, b) => (b.mode === 'avion') - (a.mode === 'avion')).map((p) => ({ p: `${MODES[p.mode].label} : ${p.source}`, url: p.url, why: p.label, part: true })) : []
}
const comboNote = (t, l) => {
  const o = l.opt; if (!o || !o.parts) return ''
  const fr = o.parts.some((p) => p.mode === 'train') && [hubFor(l.from, l.to), hubFor(l.to, l.from)].some((h) => h && h.k === 'paris')
  return `<p class="hint">${ICON.info} Le train et le vol sont <b>deux billets séparés</b> : si le train est en retard, le vol n'attend pas. ${fr ? 'Certaines compagnies vendent aussi « Train + Air », un seul billet avec report sans frais selon ses conditions : comparez avant de payer.' : 'Gardez de la marge.'}</p>`
}

/* ---------- Trajet trop long : le raccourcir d'un geste ---------- */
// Durée de référence si ce vol est anormalement long, sinon 0.
const USUAL = new Map()
function usualDur(l, hh) { // durée habituelle sur cette distance, d'après les horaires types (gratuit)
  const k = [l.from, l.to, l.date, JSON.stringify(S.prefs.modes)].join('|')
  if (!USUAL.has(k)) USUAL.set(k, Math.min(...legOptions(l.from, l.to, l.date, hh).filter((x) => x.mode === 'avion').map((x) => x.dur)))
  return USUAL.get(k)
}
function slowOf(t, i, hh) {
  const l = t.legs[i], o = l.opt; if (!o || !o.real || l.booked || o.mode !== 'avion' || l.from === l.to) return 0
  const found = (x) => [x.opt && x.opt.real ? x.opt : null, ...(x.real && x.real.date === x.date ? x.real.opts : [])].filter(Boolean), ref = Math.min(...t.legs.filter((x) => x === l || (x.from === l.to && x.to === l.from)).flatMap(found).map((x) => x.dur))
  if (o.dur >= Math.max(ref * 1.5, ref + 360)) return ref
  const u = usualDur(l, hh); return isFinite(u) && o.dur >= Math.max(u * 1.8, u + 480) ? u : 0
}
// Trajets à revoir ensemble : les deux moitiés d'un même billet, sinon le seul trajet trop long.
const fastLegs = (t, i) => { const m = mateOf(t, i); return m >= 0 && isRoundTicket(t, t.legs[i]) ? (t.legs[m].booked ? [] : [Math.min(i, m), Math.max(i, m)]) : [i] }
function fastCost(t, i) {
  const idx = fastLegs(t, i), feed = idx.reduce((n, k) => n + feedCost(t.legs[k]), 0), rt = idx.length > 1 && returnOf(t, idx[0]) === idx[1]
  return (rt ? 3 + (wantSky(false) ? 1 : 0) : 0) + idx.length + feed
}
const FAST = {} // recherches en cours, par voyage et par trajet
function fasterBtn(x) {
  const t = S.trips.find((y) => y.id === x.t); if (!x.more || x.tried || !t || !srcReady() || !fastLegs(t, x.i).length) return ''
  if (FAST[x.t + ':' + x.i]) return '<p class="hint"><span class="spin"></span> Recherche d\'un trajet plus court…</p>'
  return `<div class="fixes"><button class="btn fix primary" data-act="faster" data-i="${x.i}">Trouver un trajet plus court</button></div><small class="cost">${fastCost(t, x.i)} recherches environ, moins si c'est déjà en mémoire</small>`
}
// 1. l'aller-retour, jugé sur la durée des deux sens ; 2. à défaut, des allers simples. Le voyage ne change que si c'est nettement mieux.
async function faster(tripId, i) {
  const t = S.trips.find((x) => x.id === tripId), id = tripId + ':' + i; if (!t || FAST[id] || LV.busy[tripId]) return
  const hh = hhOf(t), idx = fastLegs(t, i), old = t.legs[i].opt, sig = (x) => JSON.stringify([x.origin, x.start, x.hhId, paxSig(hhOf(x)), x.stops.map((s) => [s.city, s.nights, s.stay && s.stay.name, s.stay && s.stay.booked]), x.legs.map((l) => [l.date, l.booked, l.opt && l.opt.key, l.opt && l.opt.price])]), was = sig(t)
  const sum = (x, f) => idx.reduce((n, k) => n + f(x.legs[k].opt), 0), bad = (x) => checkTrip(x, hh, S.prefs, []).filter((y) => y.level === 'bad').length, errs = []; if (!idx.length) return
  const attempt = async (solo) => {
    const w = clone(t)
    idx.forEach((k) => { const l = w.legs[k]; delete l.solo; dropReal(l); delete l.miss; if (solo) l.solo = true })
    for (const k of idx) { const r = await findLeg(w, k, hh, false); if (!applyLeg(w, k, r, true, hh)) return null }
    sync(w, hh)
    const o = w.legs[i].opt
    return o && o.real && !o.noPrice && !o.gap && o.dur + 180 <= old.dur && sum(w, (x) => x.dur) + 180 <= sum(t, (x) => x.dur) && !idx.some((k) => slowOf(w, k, hh) || w.legs[k].opt.gap) && bad(w) <= bad(t) ? w : null
  }
  FAST[id] = true; SR.err = ''; refresh()
  let w = null
  try {
    QUICK = { off: Object.fromEntries(idx.filter((k) => k < t.stops.length).map((k) => [k, t.legs[k].opt.arrOff])) }
    for (const solo of idx.length > 1 && returnOf(t, idx[0]) === idx[1] ? [false, true] : [true]) {
      try { w = await attempt(solo) } catch (e) { errs.push(e); if (e.stop) break }
      if (w) break
    }
  } finally { QUICK = null; delete FAST[id] }
  const tt = S.trips.find((x) => x.id === tripId)
  if (!tt || sig(tt) !== was) { refresh(); return toast('Le voyage a changé pendant la recherche : rien n\'a été remplacé.') }
  if (w) {
    const d = Math.round(sum(w, (x) => x.price) - sum(tt, (x) => x.price)), door = (x) => fmtDur((doorPlan(x, i) || { total: x.legs[i].opt.dur }).total), txt = `${door(w)} au lieu de ${door(tt)}` // porte à porte, comme dans l'alerte
    tt.legs = w.legs; tt.stops = w.stops; commitTrip(tt)
    toast(`Trajet raccourci : ${txt}, ${d ? `${euro(Math.abs(d))} de ${d > 0 ? 'plus' : 'moins'}` : 'même prix'}.`)
  } else if (errs.length) { refresh(); toast('Recherche impossible : ' + errs[0].message + '. Rien n\'a changé.') }
  else { tt.legs[i].tried = { at: new Date().toISOString(), date: tt.legs[i].date, key: old.key }; save(); refresh(); toast('Rien de nettement plus court ce jour-là. Votre trajet est gardé.') }
  srcState()
}
Object.assign(ACTIONS, { faster: (el) => faster(R.tripId, Number(el.dataset.i)) })

/* ---------- Alertes ---------- */
const checkCombi = checkTrip
checkTrip = function (t, hh, prefs, ignored) {
  const out = checkCombi(t, hh, prefs, ignored), add = (x) => { if (!ignored || !ignored.includes(x.key)) out.push(x) }
  t.legs.forEach((l, i) => { if (l.opt && l.opt.gap && !l.booked) add({ key: `gap-leg-${i}-${l.opt.key}`, level: 'warn', where: { t: 'leg', i }, title: `${l.opt.gap} : à prévoir`, why: `Ce vol part ou arrive par un grand aéroport. Aucun train compatible n'a été trouvé : ajoutez ${l.opt.gap} et son prix.`, fixes: [] }) })
  // Trajet bien plus long que l'autre sens, que les autres offres trouvées ou que d'habitude : on le dit, avec mieux si on l'a.
  t.legs.forEach((l, i) => {
    const o = l.opt, s = slowOf(t, i, hh); if (!s) return
    const ticket = isRoundTicket(t, l), best = realLegOpts(l, l.date).filter((x) => prefs.modes[x.mode] && x.dur + 180 < o.dur && (!ticket || (o.half && x.half))).sort((a, b) => !!a.gap - !!b.gap || scoreOpt(a, 'calm', hh, 1440) - scoreOpt(b, 'calm', hh, 1440))[0]
    const tried = l.tried && l.tried.date === l.date && l.tried.key === o.key ? l.tried : null, p = doorPlan(t, i)
    add({ key: `slow-${i}-${o.key}`, level: 'warn', slow: true, i, t: t.id, more: !best || !!best.gap, tried: !!tried, where: { t: 'leg', i }, title: `${CITIES[l.from].n} → ${CITIES[l.to].n} : ${fmtDur(p ? p.total : o.dur)}, c'est très long`,
      why: `${fmtDur(Math.round((o.dur - s) / 30) * 30)} de plus qu'un trajet comparable. ${best ? 'Une offre déjà trouvée est bien plus courte.' : tried ? `Cherché le ${new Date(tried.at).toLocaleDateString('fr-FR')} : rien de nettement plus court ce jour-là. Un autre jour de départ peut aider.` : srcReady() ? 'Wayline peut en chercher un plus court et le poser à votre place, prix compris.' : 'Activez les vraies offres dans Réglages pour en chercher un plus court.'}`,
      fixes: best ? [{ label: `Prendre ${fmtTime(best.dep)} → ${fmtTime(best.arrMin)}, ${fmtDur(best.dur)}${best.gap ? ', train à prévoir' : ''}${best.price === o.price ? '' : `, ${euro(Math.abs(best.price - o.price))} de ${best.price > o.price ? 'plus' : 'moins'}`}`, run: (x) => { x.legs[i].opt = Object.assign({}, best) } }] : [] })
  })
  // Ville de départ prise pour une étape (voyages créés avant la V2.6, ou phrase ambiguë).
  const st = t.stops[0]
  if (canStartFrom(t) && !st.said && CITIES[st.city].cc === CITIES[t.origin].cc && dist(st.city, t.stops[1].city) > 2500) {
    const A = CITIES[st.city].n, B = CITIES[t.stops[1].city].n, n = st.nights + t.stops[1].nights
    add({ key: 'home-' + st.city, level: 'warn', where: { t: 'stop', i: 0 }, title: `${A} : étape ou ville de départ ?`, why: `Wayline a prévu ${st.nights} nuit${st.nights > 1 ? 's' : ''} à ${A} avant ${B}, en partant de ${CITIES[t.origin].n}. Si vous partez de ${A}, corrigez ici : ces nuits passent à ${B}.`,
      fixes: [{ label: `Je pars de ${A} (${n} nuits à ${B})`, run: (x) => startFrom(x, st.city) }] })
  }
  return out
}
function canStartFrom(t) { const s = t.stops[0]; return t.stops.length > 1 && s.city !== t.origin && t.stops[1].city !== s.city && !t.legs.some((l) => l.booked) && !(s.stay && s.stay.booked) && !(t.stops[1].stay && t.stops[1].stay.booked) }
// La première étape devient la ville de départ ; les dates du voyage ne changent pas.
function startFrom(t, k) {
  if (t.stops[0] && t.stops[0].city === k && canStartFrom(t)) { const s = t.stops.shift(); t.stops[0].nights += s.nights; t.strategy = null }
  t.origin = k
}
if (R.view === 'home' && S.trips.length) render()
