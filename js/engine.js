// Wayline : moteur (dates, trajets simulés, logements simulés, cohérence, scénarios, saisie naturelle).
'use strict'

/* ---------- Outils ---------- */
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ')
function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
const rnd = (s) => (hash(s) % 10000) / 10000
const clone = (o) => JSON.parse(JSON.stringify(o))
const uid = () => Math.random().toString(36).slice(2, 9)

/* ---------- Dates (ISO AAAA-MM-JJ, calculées en UTC) ---------- */
const toDate = (iso) => new Date(iso + 'T00:00:00Z')
const toIso = (d) => d.toISOString().slice(0, 10)
const addDays = (iso, n) => { const d = toDate(iso); d.setUTCDate(d.getUTCDate() + n); return toIso(d) }
const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000)
const todayIso = () => { const d = new Date(); return toIso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))) }
const fmtDay = (iso) => { const d = toDate(iso); return `${DAYS_SHORT[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}` }
const fmtDayLong = (iso) => { const d = toDate(iso); return `${DAYS_LONG[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].replace('fevrier', 'février').replace('aout', 'août').replace('decembre', 'décembre')}` }
const fmtShort = (iso) => { const d = toDate(iso); return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}` }

/* ---------- Heures (minutes depuis minuit) ---------- */
const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
const fmtTime = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
const fmtDur = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h} h${m ? ' ' + String(m).padStart(2, '0') : ''}` : `${m} min` }
const fmtH = (hhmm) => { const [h, m] = hhmm.split(':'); return `${Number(h)} h${m !== '00' ? ' ' + m : ''}` }
const MODE_PHRASE = { train: 'le train de', avion: 'le vol de', bus: 'le car de', voiture: 'la voiture à' }
const euro = (n) => Math.round(n).toLocaleString('fr-FR') + ' €'
const signedEuro = (n) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(Math.round(n)).toLocaleString('fr-FR') + ' €'

/* ---------- Distances ---------- */
function dist(a, b) {
  const A = CITIES[a], B = CITIES[b], R = 6371, r = Math.PI / 180
  const dLat = (B.lat - A.lat) * r, dLon = (B.lon - A.lon) * r
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(A.lat * r) * Math.cos(B.lat * r) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(x))
}

/* ---------- Foyer ---------- */
function hhCounts(hh) {
  const kids = hh.children.map((c) => c.age)
  return { adults: hh.adults, kids, babies: kids.filter((a) => a < 2).length, persons: hh.adults + kids.filter((a) => a >= 2).length, total: hh.adults + kids.length, youngest: kids.length ? Math.min(...kids) : null }
}
const paxSig = (hh) => `${hh.adults}A-${hh.children.map((c) => c.age).sort((a, b) => a - b).join(',')}`
function hhLabel(hh) {
  const c = hhCounts(hh), parts = [`${c.adults} adulte${c.adults > 1 ? 's' : ''}`]
  if (c.kids.length) parts.push(`${c.kids.length} enfant${c.kids.length > 1 ? 's' : ''} (${c.kids.slice().sort((a, b) => a - b).map((a) => (a < 2 ? 'bébé' : a + ' ans')).join(', ')})`)
  return parts.join(', ')
}
function paxFactor(mode, hh) {
  if (mode === 'voiture') return Math.ceil(hhCounts(hh).total / 5)
  let f = hh.adults
  for (const c of hh.children) {
    const a = c.age
    if (mode === 'train') f += a < 4 ? 0 : a < 12 ? 0.5 : 0.75
    else if (mode === 'avion') f += a < 2 ? 0.1 : a < 12 ? 0.75 : 1
    else f += a < 4 ? 0 : a < 12 ? 0.5 : 0.8
  }
  return f
}

/* ---------- Prix selon la date ---------- */
function dateFactor(iso, seed) {
  const d = toDate(iso), dow = d.getUTCDay(), m = d.getUTCMonth()
  let f = 0.86 + rnd(iso + seed) * 0.34
  if (dow === 5 || dow === 0) f *= 1.12
  if (m === 6 || m === 7) f *= 1.22
  if (m === 11) f *= 1.1
  return f
}
function seasonFactor(iso) { const m = toDate(iso).getUTCMonth(); return m === 6 || m === 7 ? 1.3 : m === 11 || m === 3 || m === 4 ? 1.1 : 1 }

/* ---------- Gares ---------- */
function station(a, b) {
  if (a !== 'paris') return CITIES[a].st
  if (['londres', 'bruxelles', 'amsterdam', 'lille', 'bruges', 'edimbourg'].includes(b)) return 'Paris Nord'
  if (['strasbourg', 'munich', 'berlin', 'prague', 'vienne', 'budapest', 'cracovie', 'copenhague', 'stockholm'].includes(b)) return 'Paris Est'
  if (['bordeaux', 'toulouse', 'nantes', 'madrid', 'lisbonne', 'porto', 'seville', 'grenade'].includes(b)) return 'Paris Montparnasse'
  return 'Paris Gare de Lyon'
}

/* ---------- Trajets simulés ---------- */
function legOptions(from, to, date, hh) {
  const A = CITIES[from], B = CITIES[to], d = dist(from, to), out = [], pair = from + '>' + to
  if (!A || !B || from === to) return out
  const same = A.r === B.r, road = d * 1.22, tzShift = (B.tz - A.tz) * 60
  const push = (o) => {
    o.arr = o.dep + o.dur + tzShift
    o.arrOff = Math.floor(o.arr / 1440)
    o.arrMin = ((o.arr % 1440) + 1440) % 1440
    o.key = o.mode + o.slot
    out.push(o)
  }
  const slotF = (i, n) => (i === 0 ? 0.78 : i === n - 1 ? 0.84 : 1 + rnd(pair + i) * 0.18)
  const RAIL = { eu: 2000, jp: 2500, kr: 600, cn: 2600, in: 1700, na: 900 }
  const island = A.island || B.island, sameCc = A.cc && A.cc === B.cc
  const railOK = same && !A.noRail && !B.noRail && !island && RAIL[A.r] && d < RAIL[A.r]
  const cost = { eu: 1, na: 1.1, jp: 1.3, kr: 0.7, cn: 0.5, in: 0.2, as: 0.35, am: 0.6, af: 0.6, me: 0.9, tr: 0.5, oc: 1.2 }[A.r] || 1
  if (railOK) {
    const changes = ['jp', 'cn', 'kr'].includes(A.r) ? (d > 900 ? 1 : 0) : d > 1300 ? 2 : d > 680 ? 1 : 0, speed = { jp: 230, cn: 250, kr: 190, in: 65, na: 125 }[A.r] || (d > 150 ? 175 : 95)
    const slots = [410, 554, 758, 965, 1162]
    slots.forEach((s, i) => {
      const dep = s + Math.floor(rnd(pair + date + 't' + i) * 22) - 8
      const dur = Math.round((road / speed + 0.25 + changes * 0.6) * 60 + rnd(pair + 'td' + i) * 25)
      const base = (A.r === 'jp' ? 20 + d * 0.16 : (15 + d * 0.115) * cost) * dateFactor(date, pair + 't') * slotF(i, slots.length)
      push({ mode: 'train', slot: i, dep, dur, door: dur + 40, changes, conn: changes ? Math.round(14 + rnd(pair + date + 'c' + i) * 70) : 0,
        price: Math.round(base * paxFactor('train', hh)), label: A.r === 'in' ? (i === 4 ? 'Train de nuit' : 'Train express') : A.r === 'na' ? 'Train Amtrak / VIA Rail' : d > 150 ? 'Train grande vitesse' : 'Train régional',
        depSt: station(from, to), arrSt: station(to, from), cancellable: i > 0 && rnd(pair + 'x' + i) > 0.35 })
    })
  }
  if (A.ap && B.ap && (d > 350 || (island && d > 60) || (!out.length && d > 120))) {
    const long = d > 3000, changes = d > 9800 || (long && (A.custom || B.custom)) ? 1 : 0
    const slots = long ? [630, 825, 1330] : [425, 640, 920, 1215]
    slots.forEach((s, i) => {
      const dep = s + Math.floor(rnd(pair + date + 'a' + i) * 20) - 5
      const dur = Math.round((0.7 + d / (long ? 830 : 760) + changes * 2.2) * 60)
      const base = (long ? 360 + d * 0.045 : (42 + d * 0.075) * Math.max(0.6, cost)) * dateFactor(date, pair + 'a') * slotF(i, slots.length)
      push({ mode: 'avion', slot: i, dep, dur, door: dur + (long ? 210 : 160), changes, conn: changes ? 95 : 0,
        price: Math.round(base * paxFactor('avion', hh)), label: changes ? 'Vol avec escale' : 'Vol direct',
        depSt: A.ap, arrSt: B.ap, cancellable: long ? i === 1 : i === 1 && rnd(pair + 'ax') > 0.5 })
    })
  }
  if (same && !island && ['eu', 'tr', 'in', 'as', 'am', 'na', 'af', 'kr', 'me'].includes(A.r) && d < 1600 && (A.r === 'eu' || sameCc || d < 900)) {
    const changes = d > 700 ? 1 : 0, slots = [480, 810, 1365]
    slots.forEach((s, i) => {
      const dep = s + Math.floor(rnd(pair + date + 'b' + i) * 15)
      const dur = Math.round((road / 74 + changes * 0.7) * 60)
      push({ mode: 'bus', slot: i, dep, dur, door: dur + 25, changes, conn: changes ? Math.round(25 + rnd(pair + 'bc' + i) * 60) : 0,
        price: Math.round((8 + d * 0.05) * cost * dateFactor(date, pair + 'b') * paxFactor('bus', hh)), label: i === 2 ? 'Car de nuit' : 'Car longue distance',
        depSt: CITIES[from].n + ' (gare routière)', arrSt: CITIES[to].n + ' (gare routière)', cancellable: true })
    })
  }
  if (same && !island && ['eu', 'tr', 'na', 'oc', 'am', 'me'].includes(A.r) && d < 1500 && (A.r === 'eu' || sameCc)) {
    const h = road / 82, dur = Math.round((h + (h > 3.5 ? 0.6 : 0) + (h > 7 ? 0.6 : 0)) * 60)
    push({ mode: 'voiture', slot: 0, dep: 540, dur, door: dur, changes: 0, conn: 0, price: Math.round(road * 0.16 * paxFactor('voiture', hh)),
      label: 'Voiture (carburant et péages)', depSt: CITIES[from].n, arrSt: CITIES[to].n, cancellable: true })
  }
  return out
}

/* ---------- Logements simulés ---------- */
function units(tier, hh) {
  const c = hhCounts(hh), kidsPlus = c.persons - c.adults
  if (tier === 'eco') return Math.max(Math.ceil(c.adults / 2), Math.ceil(c.persons / 3), kidsPlus > c.adults ? Math.ceil(kidsPlus) : 1)
  if (tier === 'std') return Math.max(Math.ceil(c.adults / 2), Math.ceil(c.persons / 4))
  return Math.max(1, Math.ceil(c.persons / 6))
}
function makeStay(city, tier, from, nights, hh) {
  const C = CITIES[city], T = TIERS[tier], c = hhCounts(hh), u = units(tier, hh)
  const q = C.q[hash(city + tier) % C.q.length]
  const fam = tier === 'std' && c.kids.length ? 1.3 : 1
  const night = Math.round(C.p * T.f * fam * u * seasonFactor(from) * (0.92 + rnd(city + tier + from) * 0.2))
  const n = Math.max(0, nights)
  return { tier, city, q, name: `${T.label} ${q}`, units: u, from, nights: n, priceNight: night, total: night * n,
    checkin: T.checkin, until: T.until, checkout: '11:00', cancellable: T.cancellable, booked: false }
}
const stayDates = (s) => Array.from({ length: s.nights }, (_, i) => addDays(s.from, i))

/* ---------- Voyage : étapes, trajets, calendrier ---------- */
function legEnds(trip) {
  const pts = [trip.origin, ...trip.stops.map((s) => s.city)]
  if (trip.roundTrip) pts.push(trip.origin)
  return pts.slice(0, -1).map((f, i) => ({ from: f, to: pts[i + 1] }))
}
function rebuildLegs(trip) {
  const old = trip.legs || []
  trip.legs = legEnds(trip).map(({ from, to }) => old.find((l) => l.from === from && l.to === to && !l._used && (l._used = true)) || { from, to, opt: null, date: null, booked: false })
  trip.legs.forEach((l) => delete l._used)
}
function sched(trip) {
  const offs = []; let o = 0
  trip.stops.forEach((s) => { offs.push(o); o += s.nights })
  return { offs, end: o }
}
const tripEnd = (trip) => addDays(trip.start, sched(trip).end)
const legExpectedDate = (trip, i) => { const s = sched(trip); return addDays(trip.start, i < trip.stops.length ? s.offs[i] : s.end) }
function expectedStay(trip, i) {
  const s = sched(trip), leg = trip.legs[i], off = leg && leg.opt && leg.date === legExpectedDate(trip, i) ? leg.opt.arrOff : 0
  return { from: addDays(trip.start, s.offs[i] + off), nights: trip.stops[i].nights - off }
}
function pickSame(opts, prev) {
  if (!opts.length) return null
  if (!prev) return opts[0]
  return opts.find((o) => o.key === prev.key) || opts.find((o) => o.mode === prev.mode) || opts[0]
}
// Recalcule tout ce qui n'est pas réservé (les éléments réservés restent fixes : c'est là que naissent les conflits).
function sync(trip, hh, reprice) {
  rebuildLegs(trip)
  trip.legs.forEach((l, i) => {
    const exp = legExpectedDate(trip, i)
    if (l.booked) return
    if (!l.opt || l.date !== exp || reprice) { l.opt = pickSame(legOptions(l.from, l.to, exp, hh), l.opt); l.date = exp }
  })
  trip.stops.forEach((st, i) => {
    if (!st.stay || st.stay.booked) return
    const e = expectedStay(trip, i)
    if (reprice || st.stay.from !== e.from || st.stay.nights !== e.nights) st.stay = makeStay(st.city, st.stay.tier, e.from, e.nights, hh)
  })
  return trip
}
function totals(trip) {
  let price = 0, travel = 0, changes = 0, canc = 0
  trip.legs.forEach((l) => { if (!l.opt) return; price += l.opt.price; travel += l.opt.door; changes += l.opt.changes; if (l.opt.cancellable) canc += l.opt.price })
  trip.stops.forEach((s) => { if (!s.stay) return; price += s.stay.total; if (s.stay.cancellable) canc += s.stay.total })
  ;(trip.extras || []).forEach((x) => (price += x.price))
  return { price, travel, changes, cancShare: price ? canc / price : 0 }
}

/* ---------- Moteur de cohérence ---------- */
function acceptedOpts(opts, prefs) {
  const ok = opts.filter((o) => prefs.modes[o.mode])
  return ok.length ? ok : opts
}
function checkTrip(trip, hh, prefs, ignored) {
  const out = [], c = hhCounts(hh), young = c.youngest !== null && c.youngest < 6 ? c.youngest : null, kids = c.kids.length > 0
  const sig = paxSig(hh)
  const add = (o) => { if (!ignored || !ignored.includes(o.key)) out.push(o) }
  const legLabel = (l) => `${MODES[l.opt.mode].label.toLowerCase()} ${CITIES[l.from].n} → ${CITIES[l.to].n}`

  trip.stops.forEach((st, i) => {
    const C = CITIES[st.city], e = expectedStay(trip, i)
    if (e.nights <= 0) {
      add({ key: `short-${i}`, level: 'bad', where: { t: 'stop', i }, title: `Étape à ${C.n} trop courte`, why: `Avec l'heure d'arrivée, vous ne passez aucune nuit à ${C.n}.`,
        fixes: [{ label: 'Ajouter une nuit à cette étape', run: (t) => { t.stops[i].nights++ } }] })
      return
    }
    if (!st.stay) {
      const fixes = ['confort', 'std', 'eco'].map((tier) => { const s = makeStay(st.city, tier, e.from, e.nights, hh); return { label: `${TIERS[tier].long} à ${C.n} (${euro(s.total)})`, run: (t) => { t.stops[i].stay = s } } })
      add({ key: `nostay-${i}`, level: 'bad', where: { t: 'stop', i }, title: `Pas de logement à ${C.n}`, why: `Vous dormez ${e.nights} nuit${e.nights > 1 ? 's' : ''} à ${C.n} à partir du ${fmtShort(e.from)}, sans logement prévu.`, fixes })
      return
    }
    const s = st.stay, want = Array.from({ length: e.nights }, (_, k) => addDays(e.from, k)), have = stayDates(s)
    const missing = want.filter((d) => !have.includes(d)), extra = have.filter((d) => !want.includes(d))
    const fit = makeStay(st.city, s.tier, e.from, e.nights, hh)
    const adjust = { label: `Ajuster le logement du ${fmtShort(e.from)} au ${fmtShort(addDays(e.from, e.nights))} (${signedEuro(fit.total - s.total)})`,
      run: (t) => { const k = t.stops[i].stay; t.stops[i].stay = Object.assign(fit, { name: k.name, q: k.q }) } }
    if (missing.length) {
      const fixes = [adjust]
      const tail = missing.every((d) => d >= addDays(s.from, s.nights))
      if (tail && st.nights - missing.length >= 1) fixes.push({ label: `Raccourcir l'étape à ${st.nights - missing.length} nuit${st.nights - missing.length > 1 ? 's' : ''}`, run: (t) => { t.stops[i].nights -= missing.length } })
      add({ key: `gap-${i}-${missing.join()}`, level: 'bad', where: { t: 'stay', i }, title: `${missing.length > 1 ? missing.length + ' nuits' : 'Une nuit'} sans logement à ${C.n}`,
        why: `${s.booked ? 'Votre logement réservé' : 'Votre logement'} couvre du ${fmtShort(s.from)} au ${fmtShort(addDays(s.from, s.nights))}, mais vous êtes à ${C.n} du ${fmtShort(e.from)} au ${fmtShort(addDays(e.from, e.nights))}. Nuit${missing.length > 1 ? 's' : ''} non couverte${missing.length > 1 ? 's' : ''} : ${missing.map(fmtDay).join(', ')}.${s.booked ? (s.cancellable ? ' La réservation est modifiable sans frais.' : ' Attention : la réservation n\'est pas annulable.') : ''}`, fixes })
    } else if (extra.length) {
      add({ key: `extra-${i}-${extra.join()}`, level: 'warn', where: { t: 'stay', i }, title: `Logement payé pour ${extra.length > 1 ? extra.length + ' nuits inutilisées' : 'une nuit inutilisée'} à ${C.n}`,
        why: `Le logement court jusqu'au ${fmtShort(addDays(s.from, s.nights))} alors que vous quittez ${C.n} le ${fmtShort(addDays(e.from, e.nights))}.`, fixes: [adjust] })
    }
    if (s.booked && s.paxSig && s.paxSig !== sig) {
      add({ key: `pax-${i}-${sig}`, level: 'bad', where: { t: 'stay', i }, title: `Logement de ${C.n} réservé pour un autre foyer`, why: `La réservation a été faite pour ${s.paxLabel}. Le foyer du voyage compte maintenant ${hhLabel(hh)}.`,
        fixes: [{ label: 'Refaire la réservation pour ce foyer', run: (t) => { t.stops[i].stay.booked = false; t.stops[i].stay.paxSig = null } }] })
    }
  })

  trip.legs.forEach((l, i) => {
    if (!l.opt) {
      add({ key: `noleg-${i}`, level: 'bad', where: { t: 'leg', i }, title: `Aucun trajet trouvé ${CITIES[l.from].n} → ${CITIES[l.to].n}`, why: 'Aucun mode de transport estimé ne relie ces deux villes.', fixes: [] })
      return
    }
    const o = l.opt, exp = legExpectedDate(trip, i), name = legLabel(l)
    const opts = acceptedOpts(legOptions(l.from, l.to, exp, hh), prefs)
    const alt = (filter, sort) => opts.filter(filter).sort(sort || ((a, b) => a.price - b.price))[0]
    const take = (x) => ({ label: `Prendre ${x.mode === o.mode ? 'le départ de ' + fmtTime(x.dep) : MODE_PHRASE[x.mode] + ' ' + fmtTime(x.dep)} (arrivée ${fmtTime(x.arrMin)}, ${signedEuro(x.price - o.price)})`,
      run: (t) => { t.legs[i].opt = x; t.legs[i].date = exp; t.legs[i].booked = false } })
    if (l.date !== exp) {
      const same = pickSame(legOptions(l.from, l.to, exp, hh), o)
      add({ key: `date-${i}-${l.date}`, level: 'bad', where: { t: 'leg', i }, title: `Le ${name} part le mauvais jour`,
        why: `${l.booked ? 'Votre billet réservé' : 'Ce trajet'} part le ${fmtDay(l.date)}, mais vous quittez ${CITIES[l.from].n} le ${fmtDay(exp)}.${l.booked ? (o.cancellable ? ' Le billet est échangeable.' : ' Le billet n\'est pas échangeable : un nouveau billet sera nécessaire.') : ''}`,
        fixes: same ? [{ label: `Prendre le même trajet le ${fmtShort(exp)} (${euro(same.price)})`, run: (t) => { t.legs[i].opt = same; t.legs[i].date = exp; t.legs[i].booked = false } }] : [] })
      return
    }
    if (l.booked && l.paxSig && l.paxSig !== sig) {
      add({ key: `paxl-${i}-${sig}`, level: 'bad', where: { t: 'leg', i }, title: `Billets du ${name} pour un autre foyer`, why: `Les billets ont été pris pour ${l.paxLabel}. Le foyer compte maintenant ${hhLabel(hh)}.`,
        fixes: [{ label: 'Reprendre des billets pour ce foyer', run: (t) => { t.legs[i].booked = false; t.legs[i].paxSig = null } }] })
    }
    const st = i < trip.stops.length ? trip.stops[i].stay : null
    if (st && !(o.arrOff > 0 && CITIES[l.from].far !== CITIES[l.to].far)) {
      const until = toMin(st.until)
      if (o.arr > until - 1 + o.arrOff * 0 && (o.arrOff > 0 || o.arrMin > until)) {
        const fixes = []
        const x = alt((a) => a.arrOff === 0 && a.arrMin <= until - 45)
        if (x) fixes.push(take(x))
        if (st.tier !== 'std') fixes.push({ label: `Passer à un hôtel avec réception 24 h/24 (${signedEuro(makeStay(st.city, 'std', st.from, st.nights, hh).total - st.total)})`, run: (t) => { const k = t.stops[i].stay; t.stops[i].stay = makeStay(k.city, 'std', k.from, k.nights, hh) } })
        add({ key: `late-${i}-${o.key}`, level: 'bad', where: { t: 'leg', i }, title: `Arrivée ${fmtTime(o.arrMin)}${o.arrOff ? ' le lendemain' : ''}, accueil fermé à ${fmtH(st.until)}`,
          why: `Le ${name} arrive à ${fmtTime(o.arrMin)} (${o.arrSt}). Votre ${st.name.toLowerCase()} accueille jusqu'à ${st.until} : sans arrangement, pas de remise des clés.`, fixes })
        return
      }
    }
    if (young !== null && (o.arrMin > 21 * 60 || (o.arrOff > 0 && o.arrMin < 6 * 60)) && !(CITIES[l.to].far || CITIES[l.from].far)) {
      const x = alt((a) => a.arrOff === 0 && a.arrMin <= 19 * 60 + 30)
      add({ key: `kidlate-${i}-${o.key}`, level: 'warn', where: { t: 'leg', i }, title: `Arrivée à ${fmtTime(o.arrMin)} avec un enfant de ${young < 2 ? 'moins de 2' : young} ans`,
        why: `Arriver après 21 h avec un jeune enfant rend la soirée difficile, surtout après ${fmtDur(o.door)} de trajet.`, fixes: x ? [take(x)] : [] })
    }
    if (young !== null && o.door > 300 && o.mode !== 'avion') {
      const x = alt((a) => a.door < o.door - 60 && a.arrMin <= 21 * 60 && a.arrOff === 0, (a, b) => a.door - b.door)
      add({ key: `kidlong-${i}-${o.key}`, level: 'warn', where: { t: 'leg', i }, title: `${fmtDur(o.door)} de trajet avec un enfant de ${young < 2 ? 'moins de 2' : young} ans`,
        why: `Au-delà de 5 heures porte-à-porte, le trajet devient long pour un jeune enfant. Le ${name} compte ${o.changes ? o.changes + ' changement' + (o.changes > 1 ? 's' : '') : 'aucun changement'}.`,
        fixes: x ? [take(x)] : [] })
    }
    if (o.changes && o.conn < 30 && o.mode !== 'avion') {
      const x = alt((a) => a.mode === o.mode ? a.conn >= 45 || !a.changes : false) || alt((a) => !a.changes || a.conn >= 45)
      add({ key: `conn-${i}-${o.key}`, level: 'warn', where: { t: 'leg', i }, title: `Correspondance de ${o.conn} min seulement`,
        why: `Le ${name} prévoit un changement avec ${o.conn} minutes pour changer de quai${kids ? ', avec les enfants et les bagages' : ''}. En cas de retard, le train suivant n'est pas garanti.`, fixes: x ? [take(x)] : [] })
    }
    if (o.mode === 'avion' && o.arrMin >= 23 * 60 && !o.arrOff) {
      const x = alt((a) => a.arrMin < 22 * 60 && a.arrOff === 0)
      const taxi = 55 + 15 * Math.max(0, Math.ceil(c.total / 4) - 1)
      add({ key: `night-${i}-${o.key}`, level: 'warn', where: { t: 'leg', i }, title: `Arrivée à ${fmtTime(o.arrMin)} à l'aéroport`,
        why: `Après 23 h, les transports en commun depuis ${o.arrSt} se raréfient : prévoyez un taxi (environ ${taxi} €).`,
        fixes: [...(x ? [take(x)] : []), { label: `Ajouter le taxi au budget (${taxi} €)`, run: (t) => { (t.extras = t.extras || []).push({ id: uid(), label: `Taxi ${o.arrSt} → logement`, price: taxi, leg: i }); (t.ignored = t.ignored || []).push(`night-${i}-${o.key}`) } }] })
    }
    if (kids && o.dep < 7 * 60 && o.mode !== 'voiture') {
      const x = alt((a) => a.dep >= 8 * 60 && a.arrOff === 0 && (!st || a.arrMin <= toMin(st.until) - 30))
      add({ key: `early-${i}-${o.key}`, level: 'warn', where: { t: 'leg', i }, title: `Départ à ${fmtTime(o.dep)} avec des enfants`,
        why: `Il faut être à ${o.depSt} vers ${fmtTime(o.dep - (o.mode === 'avion' ? 120 : 25))} : réveil très tôt pour toute la famille.`, fixes: x ? [take(x)] : [] })
    }
  })

  const origin = CITIES[trip.origin], seen = new Set()
  trip.stops.forEach((st, i) => {
    const C = CITIES[st.city], dt = C.tz - origin.tz
    if (Math.abs(dt) >= 4 && !seen.has('tz' + C.tz)) {
      seen.add('tz' + C.tz)
      add({ key: `tz-${C.tz}`, level: 'info', where: { t: 'stop', i }, title: `Décalage horaire de ${dt > 0 ? '+' : '−'}${Math.abs(dt)} h à ${C.n}`, why: `Prévoyez une première journée calme${kids ? ', surtout pour les enfants' : ''} : les horaires affichés sont à l'heure locale.`, fixes: [] })
    }
    const f = formalites(C.cc, origin.cc)
    if (f && !seen.has('f' + C.cc)) {
      seen.add('f' + C.cc)
      add({ key: `form-${C.cc}`, level: 'info', where: { t: 'stop', i }, title: `Formalités : ${COUNTRY_FR[C.cc] || C.n}`, why: f, fixes: [] })
    }
  })
  return out
}

/* ---------- Scénarios ---------- */
const STRATS = {
  cheap: { title: 'Le moins cher', tier: () => 'eco' },
  fast: { title: 'Le plus rapide', tier: () => 'std' },
  calm: { title: 'Le plus reposant', tier: (hh) => (hhCounts(hh).persons > 2 ? 'confort' : 'std') },
}
function scoreOpt(o, strat, hh, until) {
  const c = hhCounts(hh), young = c.youngest !== null && c.youngest < 6
  if (strat === 'cheap') return o.price + o.door * 0.02
  if (strat === 'fast') return o.door + o.price * 0.02 + (o.arrOff || o.arrMin > until ? 400 : 0)
  let s = o.door * 0.6 + o.changes * 90 + o.price * 0.18
  if (o.dep < 8 * 60) s += 150
  if (o.arrOff || o.arrMin > until - 45) s += 2000
  if (o.arrMin > 20 * 60) s += young ? 400 : 150
  if (young && o.door > 300) s += 300
  if (o.changes && o.conn < 35) s += 200
  if (o.cancellable) s -= 40
  if (o.mode === 'bus') s += 150
  if (o.mode === 'voiture') s += o.door * 0.3
  return s
}
function buildScenario(trip, hh, prefs, strat) {
  const t = clone(trip)
  rebuildLegs(t)
  const tier = STRATS[strat].tier(hh)
  t.stops.forEach((st) => { if (!st.stay || !st.stay.booked) st.stay = { tier, city: st.city, from: t.start, nights: 0 } })
  t.legs.forEach((l, i) => {
    if (l.booked) return
    const date = legExpectedDate(t, i), until = i < t.stops.length ? toMin(TIERS[(t.stops[i].stay || {}).tier || tier].until) : 1440
    const opts = acceptedOpts(legOptions(l.from, l.to, date, hh), prefs)
    l.opt = opts.sort((a, b) => scoreOpt(a, strat, hh, until) - scoreOpt(b, strat, hh, until))[0] || null
    l.date = date
  })
  t.stops.forEach((st, i) => { if (!st.stay.booked) { const e = expectedStay(t, i); st.stay = makeStay(st.city, st.stay.tier, e.from, e.nights, hh) } })
  t.strategy = strat
  t.extras = (t.extras || []).filter((x) => t.legs[x.leg] && t.legs[x.leg].booked)
  return t
}
function scenarios(trip, hh, prefs) {
  const order = { prix: ['cheap', 'calm', 'fast'], temps: ['fast', 'calm', 'cheap'], confort: ['calm', 'fast', 'cheap'] }[prefs.priority] || ['calm', 'cheap', 'fast']
  const list = order.map((k) => {
    const t = buildScenario(trip, hh, prefs, k), iss = checkTrip(t, hh, prefs, [])
    return { key: k, title: STRATS[k].title, trip: t, tot: totals(t), bad: iss.filter((x) => x.level === 'bad').length, warn: iss.filter((x) => x.level === 'warn').length, issues: iss }
  })
  const rec = list.find((s) => !s.bad) || list[0]
  rec.recommended = true
  list.forEach((s) => (s.why = whyText(s, hh, prefs, list)))
  return list
}
function modesSummary(t) {
  const m = {}
  t.legs.forEach((l) => l.opt && (m[l.opt.mode] = (m[l.opt.mode] || 0) + 1))
  const w = { train: ['train', 'trains'], avion: ['vol', 'vols'], bus: ['trajet en car', 'trajets en car'], voiture: ['trajet en voiture', 'trajets en voiture'] }
  return Object.entries(m).map(([k, n]) => `${n} ${w[k][n > 1 ? 1 : 0]}`).join(', ')
}
function whyText(s, hh, prefs, list) {
  const c = hhCounts(hh), cheapest = Math.min(...list.map((x) => x.tot.price)), fastest = Math.min(...list.map((x) => x.tot.travel))
  const cmp = s.tot.price > cheapest ? ` ${euro(s.tot.price - cheapest)} de plus que le moins cher.` : ''
  if (s.key === 'cheap') return `Le prix le plus bas pour ${hhLabel(hh)} : ${modesSummary(s.trip)}, studios non annulables.${s.bad + s.warn ? ` À vérifier : ${s.bad + s.warn} point${s.bad + s.warn > 1 ? 's' : ''} sur la frise.` : ''}`
  if (s.key === 'fast') return `Le moins de temps en transport : ${fmtDur(s.tot.travel)} porte-à-porte au total (${modesSummary(s.trip)}), hôtels avec réception 24 h/24.${cmp}`
  return `Le moins de fatigue${c.kids.length ? ' pour les enfants' : ''} : ${s.tot.changes ? s.tot.changes + ' changement' + (s.tot.changes > 1 ? 's' : '') : 'aucun changement'}, arrivées avant la fermeture de l'accueil, ${c.persons > 2 ? 'appartements 2 chambres' : 'hôtels'} annulables.${s.tot.travel > fastest ? ` ${fmtDur(s.tot.travel - fastest)} de transport en plus que le plus rapide.` : ''}${cmp}`
}

/* ---------- Dates souples (± 2 jours) ---------- */
function flexPrices(trip, hh) {
  if (trip.legs.some((l) => l.booked) || trip.stops.some((s) => s.stay && s.stay.booked)) return null
  return [-2, -1, 0, 1, 2].map((k) => {
    const t = clone(trip)
    t.start = addDays(trip.start, k)
    t.legs.forEach((l) => (l.date = null))
    sync(t, hh, true)
    return { k, start: t.start, price: totals(t).price }
  })
}

/* ---------- Saisie naturelle ---------- */
function buildAliases() {
  const list = []
  for (const [k, c] of Object.entries(CITIES)) [c.n, k, ...(c.a || [])].forEach((a) => list.push({ k, a: normCity(a) }))
  return list.filter((x) => x.a.length > 1).sort((x, y) => y.a.length - x.a.length)
}
const normCity = (s) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim()
let ALIASES = buildAliases()
function resolveCity(name) { const n = normCity(name); const f = ALIASES.find((x) => x.a === n); return f ? f.k : null }
function findCities(text) {
  const t = ' ' + norm(text).replace(/[^a-z0-9]+/g, ' ') + ' ', found = []
  const taken = new Array(t.length).fill(false)
  for (const { k, a } of ALIASES) {
    let idx = t.indexOf(' ' + a + ' ')
    while (idx >= 0) {
      if (!taken[idx + 1]) { found.push({ k, pos: idx }); for (let j = idx + 1; j <= idx + a.length; j++) taken[j] = true }
      idx = t.indexOf(' ' + a + ' ', idx + 1)
    }
  }
  return { t, found: found.sort((a, b) => a.pos - b.pos) }
}
function parseTrip(text, today) {
  today = today || todayIso()
  const { t, found } = findCities(text)
  let origin = null
  const om = t.match(/ (depart|depuis|partant|part|au depart|en partant|from) (de |d |du )?/)
  if (om) {
    const after = om.index + om[0].length - 1
    const f = found.find((x) => x.pos >= after - 1 && x.pos <= after + 1)
    if (f) origin = f.k
  }
  const stops = []
  found.forEach((f) => { if (f.k !== origin || (origin && stops.length && f.pos < (om ? om.index : 0))) { if (stops[stops.length - 1] !== f.k && f.k !== origin) stops.push(f.k) } })
  const num = (w) => (/^\d+$/.test(w) ? Number(w) : NUMBER_WORDS[w])
  let nights = null, perStop = null
  let m = t.match(/ (\d+|[a-z]+) (jours|jour|j) /)
  if (m && num(m[1])) nights = Math.max(1, num(m[1]) - 1)
  m = t.match(/ (\d+|[a-z]+) nuits? /)
  if (m && num(m[1])) nights = num(m[1])
  m = t.match(/ (\d+|[a-z]+) semaines? /)
  if (m && num(m[1])) nights = num(m[1]) * 7
  else if (/ une semaine | 1 semaine /.test(t)) nights = 7
  if (/ week end | weekend /.test(t) && nights === null) nights = 2
  m = t.match(/ (\d+|[a-z]+) (nuits?|jours?) (chacune|par ville|par etape|a chaque|chaque)/)
  if (m && num(m[1])) { perStop = num(m[1]); nights = null }
  // Date de départ
  const ty = toDate(today), y0 = ty.getUTCFullYear()
  let start = null
  const ym = t.match(/ (20\d\d) /), yearGiven = ym ? Number(ym[1]) : null
  const monthIdx = (w) => MONTHS.indexOf(w)
  m = t.match(/ (?:le |du )?(\d{1,2}|1er) (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) /)
  let day = null, mon = null
  if (m) { day = parseInt(m[1]); mon = monthIdx(m[2]) }
  else {
    m = t.match(/ (debut|mi|fin|en|courant|pour|a) (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) /) || t.match(/ (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) /)
    if (m) { const w = m.length > 2 ? m[1] : 'en'; mon = monthIdx(m.length > 2 ? m[2] : m[1]); day = w === 'debut' ? 3 : w === 'mi' ? 14 : w === 'fin' ? 24 : 10 }
  }
  if (mon !== null) {
    let y = yearGiven || y0
    let d = toIso(new Date(Date.UTC(y, mon, day)))
    if (!yearGiven && d <= today) d = toIso(new Date(Date.UTC(y + 1, mon, day)))
    start = d
  } else if (/ demain /.test(t)) start = addDays(today, 1)
  else if ((m = t.match(/ dans (\d+|[a-z]+) (jours|semaines|mois) /)) && num(m[1])) start = addDays(today, num(m[1]) * (m[2] === 'jours' ? 1 : m[2] === 'semaines' ? 7 : 30))
  const dateGuessed = !start
  if (!start) start = addDays(today, 30)
  const n = stops.length
  let split = []
  if (n) {
    if (perStop) split = stops.map(() => perStop)
    else if (nights) { const base = Math.floor(nights / n), r = nights - base * n; split = stops.map((_, i) => Math.max(1, base + (i < r ? 1 : 0))) }
    else split = stops.map(() => 3)
  }
  return { origin, stops, nights: split, start, dateGuessed, roundTrip: !/ aller simple | sans retour /.test(t) }
}

function newTrip(parsed, defaultOrigin) {
  const trip = { id: uid(), created: Date.now(), origin: parsed.origin || defaultOrigin || 'paris', start: parsed.start, roundTrip: parsed.roundTrip !== false,
    stops: parsed.stops.map((k, i) => ({ id: uid(), city: k, nights: parsed.nights[i] || 2, stay: null })), legs: [], extras: [], ignored: [], strategy: null, hhId: null }
  rebuildLegs(trip)
  return trip
}
const tripTitle = (t) => t.stops.map((s) => CITIES[s.city].n).join(' · ') || 'Nouveau voyage'
