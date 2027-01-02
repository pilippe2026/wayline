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
  return { tier, city, q, name: `${T.label} · ${q}`, units: u, from, nights: n, priceNight: night, total: night * n,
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
    if (!l.opt || l.date !== exp || reprice) { l.opt = pickSame(legOptions(l.from, l.to, exp, hh), l.opt); l.date = exp; delete l.solo }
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
        why: `${s.booked ? 'Votre logement réservé' : 'Votre logement'} couvre du ${fmtShort(s.from)} au ${fmtShort(addDays(s.from, s.nights))}, mais vous êtes à ${C.n} du ${fmtShort(e.from)} au ${fmtShort(addDays(e.from, e.nights))}. Nuit${missing.length > 1 ? 's' : ''} non couverte${missing.length > 1 ? 's' : ''} : ${missing.map(fmtDay).join(', ')}.${s.booked ? (s.cancellable ? ' La réservation est annulable.' : s.real ? ' Vérifiez les conditions d\'annulation.' : ' Attention : la réservation n\'est pas annulable.') : ''}`, fixes })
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
    if (l.from === l.to) return // même ville : pas de trajet à prévoir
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
        why: `${l.booked ? 'Votre billet réservé' : 'Ce trajet'} part le ${fmtDay(l.date)}, mais vous quittez ${CITIES[l.from].n} le ${fmtDay(exp)}.${l.booked ? (o.cancellable ? ' Le billet est échangeable.' : o.real ? ' Vérifiez les conditions d\'échange.' : ' Le billet n\'est pas échangeable : un nouveau billet sera nécessaire.') : ''}`,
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
      // Vraie offre dont le site ne donne pas l'heure limite d'accueil : on prévient, sans inventer de conflit.
      const guess = st.real && !st.untilKnown, late = o.arrOff > 0 ? o.arrMin < 6 * 60 : o.arrMin >= 21 * 60
      if (guess && late) {
        add({ key: `latecheck-${i}-${o.key}`, level: 'warn', where: { t: 'leg', i }, title: `Arrivée à ${fmtTime(o.arrMin)} : prévenez votre logement`,
          why: `Le ${name} arrive tard et le site ne précise pas jusqu'à quelle heure « ${st.name} » accueille. Vérifiez avant de payer.`, fixes: [] })
      }
      if (!guess && o.arr > until - 1 && (o.arrOff > 0 || o.arrMin > until)) {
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
      add({ key: `night-${i}-${o.key}`, level: 'warn', where: { t: 'leg', i }, title: `Arrivée à ${fmtTime(o.arrMin)} à l'aéroport`,
        why: `Après 23 h, les transports en commun depuis ${o.arrSt} se raréfient : prévoyez un taxi.`,
        fixes: [...(x ? [take(x)] : []), { label: 'Prévoir un taxi jusqu\'au logement', run: (t) => { const l = t.legs[i]; l.tr = Object.assign({}, l.tr, { b: Object.assign({}, (l.tr || {}).b, { pick: 'taxi' }) }); (t.ignored = t.ignored || []).push(`night-${i}-${o.key}`) } }] })
    }
    if (kids && o.dep < 7 * 60 && o.mode !== 'voiture') {
      const x = alt((a) => a.dep >= 8 * 60 && a.arrOff === 0 && (!st || a.arrMin <= toMin(st.until) - 30))
      add({ key: `early-${i}-${o.key}`, level: 'warn', where: { t: 'leg', i }, title: `Départ à ${fmtTime(o.dep)} avec des enfants`,
        why: `Il faut être à ${o.depSt} vers ${fmtTime(o.dep - (o.mode === 'avion' && !o.parts ? 120 : 25))} : réveil très tôt pour toute la famille.`, fixes: x ? [take(x)] : [] })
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
function scoreOpt(o, strat, hh, until) { return scoreBase(o, strat, hh, until) + (o.gap ? 5000 : 0) }
function scoreBase(o, strat, hh, until) {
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
// Vraies offres déjà trouvées pour ce trajet ou ce logement, si elles concernent encore les bonnes dates.
const realLegOpts = (l, date) => (l.real && l.real.date === date ? l.real.opts.filter((o) => !o.noPrice && !o.pair && !(o.rt && o.rt.far)) : [])
const realStayOpts = (st, e) => (st.real && st.real.from === e.from && st.real.nights === e.nights ? st.real.opts.filter((o) => !o.noPrice) : [])
const score10 = (s) => { const m = /^(\d+(?:[.,]\d+)?)\s*\/\s*(5|10)/.exec(String(s.rating || '')); return m ? Number(m[1].replace(',', '.')) * (m[2] === '5' ? 2 : 1) : 7 }
function pickRealStay(opts, strat) {
  const min = Math.min(...opts.map((o) => o.total)), val = (o) => (strat === 'cheap' ? o.total : strat === 'calm' ? o.total / min - score10(o) * 0.55 : o.total / min - score10(o) * 0.25) + (o.trust === 'prudence' ? (strat === 'cheap' ? o.total * 0.15 : 0.5) : 0)
  return opts.slice().sort((a, b) => val(a) - val(b))[0]
}
// Aller et retour d'un même billet : indissociables, on les garde tels quels dans chaque scénario.
const isRoundTicket = (t, l) => !!(l.opt && l.opt.real && (l.opt.rt || l.opt.pair || t.legs.some((x) => x !== l && x.opt && x.opt.real && x.opt.rt && x.opt.rt.ret === l.date && x.from === l.to && x.to === l.from)))
function buildScenario(trip, hh, prefs, strat) {
  const t = clone(trip)
  rebuildLegs(t)
  const tier = STRATS[strat].tier(hh)
  t.stops.forEach((st) => { if (!st.stay || !st.stay.booked) st.stay = { tier, city: st.city, from: t.start, nights: 0 } })
  t.legs.forEach((l, i) => {
    if (l.booked) return
    const date = legExpectedDate(t, i), until = i < t.stops.length ? toMin(TIERS[(t.stops[i].stay || {}).tier || tier].until) : 1440
    if (l.date === date && isRoundTicket(trip, trip.legs[i] || l)) {
      // L'aller du billet reste ; son retour peut varier parmi ceux qui vont avec cet aller.
      const backs = l.opt.half ? acceptedOpts(realLegOpts(l, date).filter((o) => o.half), prefs) : []
      if (backs.length > 1) l.opt = backs.slice().sort((a, b) => scoreOpt(a, strat, hh, until) - scoreOpt(b, strat, hh, until))[0]
      return
    }
    // Les scénarios se composent des vraies offres dès qu'elles sont là : aucune recherche de plus, et des prix comparables.
    const off = trip.legs[i] && trip.legs[i].opt ? trip.legs[i].opt.arrOff : 0, found = acceptedOpts(realLegOpts(l, date), prefs), sameNight = found.filter((o) => o.arrOff === off)
    const opts = sameNight.length ? sameNight : found.length ? found : acceptedOpts(legOptions(l.from, l.to, date, hh), prefs)
    l.opt = opts.slice().sort((a, b) => scoreOpt(a, strat, hh, until) - scoreOpt(b, strat, hh, until))[0] || null
    l.date = date
  })
  t.stops.forEach((st, i) => { if (!st.stay.booked) { const e = expectedStay(t, i), found = realStayOpts(st, e); st.stay = found.length ? Object.assign({}, pickRealStay(found, strat)) : makeStay(st.city, st.stay.tier, e.from, e.nights, hh) } })
  t.strategy = strat
  t.extras = (t.extras || []).filter((x) => t.legs[x.leg] && t.legs[x.leg].booked)
  return t
}
// Un choix moins bon ou égal partout (prix, durée, changements, alertes, note des logements) n'est jamais recommandé.
const stayScore = (t) => { const r = t.stops.filter((s) => s.stay && s.stay.real && s.stay.rating).map((s) => score10(s.stay)); return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0 }
function beats(a, b) {
  const A = [a.tot.price, a.tot.travel, a.tot.changes, a.bad, a.warn, -stayScore(a.trip)], B = [b.tot.price, b.tot.travel, b.tot.changes, b.bad, b.warn, -stayScore(b.trip)]
  return A.every((x, i) => x <= B[i]) && A.some((x, i) => x < B[i])
}
function recommend(list) {
  const ok = list.filter((s) => !s.bad), rec = ok.find((s) => !(s.trip.stops.every((x) => x.stay && x.stay.real) && ok.some((o) => o !== s && beats(o, s))))
  list.forEach((s) => (s.recommended = s === rec))
}
function scenarios(trip, hh, prefs) {
  const order = { prix: ['cheap', 'calm', 'fast'], temps: ['fast', 'calm', 'cheap'], confort: ['calm', 'fast', 'cheap'] }[prefs.priority] || ['calm', 'cheap', 'fast']
  const list = order.map((k) => {
    const t = buildScenario(trip, hh, prefs, k), iss = checkTrip(t, hh, prefs, [])
    return { key: k, title: STRATS[k].title, trip: t, tot: totals(t), bad: iss.filter((x) => x.level === 'bad').length, warn: iss.filter((x) => x.level === 'warn').length, issues: iss }
  })
  // Jamais de recommandation pour un scénario qui garde un conflit.
  recommend(list)
  list.forEach((s) => (s.why = whyText(s, hh, prefs, list)))
  return list
}
function modesSummary(t) {
  const m = {}
  t.legs.forEach((l) => l.opt && (l.opt.parts || [l.opt]).forEach((p) => (m[p.mode] = (m[p.mode] || 0) + 1)))
  const w = { train: ['train', 'trains'], avion: ['vol', 'vols'], bus: ['trajet en car', 'trajets en car'], voiture: ['trajet en voiture', 'trajets en voiture'] }
  return Object.entries(m).map(([k, n]) => `${n} ${w[k][n > 1 ? 1 : 0]}`).join(', ')
}
function whyText(s, hh, prefs, list) {
  const c = hhCounts(hh), cheapest = Math.min(...list.map((x) => x.tot.price)), fastest = Math.min(...list.map((x) => x.tot.travel))
  const cmp = s.tot.price > cheapest ? ` ${euro(s.tot.price - cheapest)} de plus que le moins cher.` : ''
  if (s.trip.stops.some((x) => x.stay && x.stay.real)) { // vraies offres : on décrit ce qui est réellement choisi
    const head = { cheap: 'Les offres les moins chères parmi celles trouvées', fast: `Le moins de temps en transport : ${fmtDur(s.tot.travel)} porte-à-porte`, calm: 'Les trajets les plus simples et les logements les mieux notés, sans oublier le prix' }[s.key]
    return `${head} (${modesSummary(s.trip)}). Logements : ${s.trip.stops.map((x) => (x.stay ? x.stay.name + (x.stay.rating ? ', ' + x.stay.rating : '') : '')).filter(Boolean).join(' ; ')}.`
  }
  if (s.key === 'cheap') return `Le prix le plus bas pour ${hhLabel(hh)} : ${modesSummary(s.trip)}, studios non annulables.${s.bad + s.warn ? ` À vérifier : ${s.bad + s.warn} point${s.bad + s.warn > 1 ? 's' : ''} sur la frise.` : ''}`
  if (s.key === 'fast') return `Le moins de temps en transport : ${fmtDur(s.tot.travel)} porte-à-porte au total (${modesSummary(s.trip)}), hôtels avec réception 24 h/24.${cmp}`
  return `Le moins de fatigue${c.kids.length ? ' pour les enfants' : ''} : ${s.tot.changes ? s.tot.changes + ' changement' + (s.tot.changes > 1 ? 's' : '') : 'aucun changement'}, arrivées avant la fermeture de l'accueil, ${c.persons > 2 ? 'appartements 2 chambres' : 'hôtels'} annulables.${s.tot.travel > fastest ? ` ${fmtDur(s.tot.travel - fastest)} de transport en plus que le plus rapide.` : ''}${cmp}`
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
  // « | » marque la ponctuation (virgule, point…) : utile pour savoir à quelle ville se rattache « 3 nuits ».
  const t = ' ' + norm(text).replace(/[,;:!?\n()]|\.(?!\d)/g, ' | ').replace(/[^a-z0-9|]+/g, ' ').replace(/ +/g, ' ').trim() + ' ', found = []
  const taken = new Array(t.length).fill(false)
  for (const { k, a } of ALIASES) {
    let idx = t.indexOf(' ' + a + ' ')
    while (idx >= 0) {
      if (!taken[idx + 1]) { found.push({ k, pos: idx, end: idx + 1 + a.length }); for (let j = idx + 1; j <= idx + a.length; j++) taken[j] = true }
      idx = t.indexOf(' ' + a + ' ', idx + 1)
    }
  }
  return { t, found: found.sort((a, b) => a.pos - b.pos) }
}
/* Fêtes et vacances : date de départ proposée (et durée habituelle si rien n'est précisé). */
function easterIso(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1
  return toIso(new Date(Date.UTC(y, mo - 1, da)))
}
const satBefore = (iso) => addDays(iso, -((toDate(iso).getUTCDay() + 1) % 7)) // samedi précédent (ou le jour même)
const HOLIDAYS = [
  { re: / (nouvel an|reveillon|saint sylvestre|jour de l an) /, label: 'Nouvel An', at: (y) => ({ start: `${y}-12-29`, nights: 4 }) },
  { re: / (noel|fetes de fin d annee|fetes de fin d an|vacances de fin d annee) /, label: 'Noël', at: (y) => ({ start: `${y}-12-21`, nights: 7 }) },
  { re: / (vacances de paques|vacances de printemps|vacances d avril|paques) /, label: 'Pâques', at: (y) => ({ start: satBefore(addDays(easterIso(y), -1)), nights: 7 }) },
  { re: / (pont de l ascension|ascension) /, label: 'l\'Ascension', at: (y) => ({ start: addDays(easterIso(y), 39), nights: 3 }) },
  { re: / (pentecote) /, label: 'la Pentecôte', at: (y) => ({ start: addDays(easterIso(y), 48), nights: 2 }) },
  { re: / (toussaint) /, label: 'la Toussaint', at: (y) => ({ start: satBefore(`${y}-10-24`), nights: 7 }) },
  { re: / (vacances d hiver|vacances de fevrier|vacances de ski) /, label: 'les vacances d\'hiver', at: (y) => ({ start: satBefore(`${y}-02-14`), nights: 7 }) },
  { re: / (grandes vacances|vacances d ete|cet ete|l ete prochain|en ete|pendant l ete) /, label: 'l\'été', at: (y) => ({ start: satBefore(`${y}-07-11`), nights: null }) },
]
const MONTH_RE = '(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)'
// « 12/05 » ou « 12/05/2027 » → « 12 mai » (jour/mois, à la française).
const DMY = (s) => String(s).replace(/(^|[^\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/g, (all, p, d, m, y) => (Number(d) >= 1 && Number(d) <= 31 && Number(m) >= 1 && Number(m) <= 12 ? `${p}${Number(d)} ${MONTHS[Number(m) - 1]}${y ? ' ' + (y.length === 2 ? '20' + y : y) : ''}` : all))
// « budget 1 500 € », « moins de 800 euros », « 400 € par personne ».
function parseBudget(text) {
  const t = norm(text).replace(/[\u00a0\u202f]/g, ' ')
  const m = /(\d{1,3}(?:[ .]\d{3})+|\d{2,6}) ?(?:€|euros?\b|eur\b)/.exec(t) || /budget (?:total |max(?:imum|i)? |de |d |environ |autour de |: ?)*(\d{1,3}(?:[ .]\d{3})+|\d{3,6})(?! ?(?:jours?|nuits?|semaines?))/.exec(t)
  if (!m) return null
  const v = Number(m[1].replace(/[ .]/g, '')); if (!(v >= 30)) return null
  const each = /^ ?(?:par (?:personne|tete|pers)|\/ ?pers|chacun|p\.? ?p)/.test(t.slice(m.index + m[0].length))
  return { v, each }
}
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
// opt.home : ville habituelle (lève les doutes) ; opt.origin : départ choisi à la main.
function parseTrip(text, today, opt = {}) {
  today = today || todayIso()
  const budget = parseBudget(text)
  text = DMY(text)
  const { t, found } = findCities(text)
  const num = (w) => (/^\d+$/.test(w) ? Number(w) : NUMBER_WORDS[w])
  const NUM = '(\\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente)'
  // Ville de départ : « départ / depuis / en partant de X », « retour (à) X », phrase qui commence par « De X », ou boucle X … X.
  let origin = null
  const om = t.match(/ (au depart de|au depart d|en partant de|en partant d|depart de|depart d|depart|depuis|partant de|partant d|on part de|je pars de|nous partons de|from) /)
  if (om) { const after = om.index + om[0].length - 1; const f = found.find((x) => x.pos === after); if (f) origin = f.k }
  if (!origin) { const rm = t.match(/ (retour|rentree|on rentre|rentrer|rentre) (a |au |sur |vers |en |a la maison a )?/); if (rm) { const after = rm.index + rm[0].length - 1; const f = found.find((x) => x.pos === after); if (f) origin = f.k } }
  if (!origin && found.length > 1 && /^ (de|d) $/.test(t.slice(0, found[0].pos + 1)) ) origin = found[0].k
  if (!origin && found.length > 2 && found[0].k === found[found.length - 1].k) origin = found[0].k
  // « (aller) de Poitiers à Séoul », « Poitiers vers Séoul » ; « Poitiers, Séoul » : la première ville, proche de chez vous et sans durée, est le départ d'un voyage lointain.
  if (!origin && found.length > 1 && found[0].k !== found[1].k) {
    const [f, g] = found, mid = t.slice(f.end, g.pos + 1), pre = t.slice(0, f.pos + 1)
    const timed = new RegExp(`^ (?:pendant |pour |durant |sur )?${NUM} (?:nuits?|jours?|j|semaines?) `).test(mid) || new RegExp(` ${NUM} (?:nuits?|jours?|semaines?) (?:a |au |en |sur |dans )?$`).test(pre)
    const to = /^ (?:\| )?(?:a|au|aux|en|vers|jusqu a|jusqu au|direction|pour) $/.test(mid) && !/ (?:a|au|aux|en|dans|visiter|visite|sur) $/.test(pre)
    const H = CITIES[opt.home], near = H && CITIES[f.k].cc && CITIES[f.k].cc === H.cc && dist(f.k, g.k) > 2500 && !/ (?:puis|et|ensuite|apres|avant) /.test(mid)
    if (!timed && (to || near)) origin = f.k
  }
  if (opt.origin && found.some((f) => f.k !== opt.origin)) origin = opt.origin
  const occ = found.filter((f) => f.k !== origin)
  // Étapes (sans doublons consécutifs) et nuits précisées pour chacune : « Lyon 3 nuits », « 3 nuits à Lyon », « New York 5 jours ».
  const stops = [], explicit = [], used = []
  const said = occ.length > 1 && (/ (?:puis|et|ensuite|apres|avant) /.test(t.slice(occ[0].end, occ[1].pos + 1))) // enchaînement dit clairement : c'est bien une étape
  occ.forEach((f, j) => {
    const prevEnd = j ? occ[j - 1].end : (found.filter((x) => x.pos < f.pos).pop() || { end: 0 }).end
    const nextPos = j < occ.length - 1 ? occ[j + 1].pos : (found.find((x) => x.pos > f.pos) || { pos: t.length - 1 }).pos
    const after = t.slice(f.end, nextPos + 1), before = t.slice(prevEnd, f.pos + 1)
    let n = null, span = null
    let m = after.match(new RegExp(`^ (?:pendant |pour |durant |sur )?${NUM} (nuits?|jours?|j|semaines?) `))
    if (m) span = [f.end, f.end + m[0].length - 1]
    else {
      m = before.match(new RegExp(` ${NUM} (nuits?|jours?|semaines?) (?:a |au |aux |en |sur |dans |chez |de visite a )?$`))
      if (m) span = [prevEnd + m.index, f.pos]
    }
    if (m && num(m[1])) { const v = num(m[1]); n = /^nuit/.test(m[2]) ? v : /^semaine/.test(m[2]) ? v * 7 : Math.max(1, v - 1) }
    if (stops[stops.length - 1] === f.k) { if (n) explicit[explicit.length - 1] = n; if (span) used.push(span); return }
    stops.push(f.k); explicit.push(n); if (span) used.push(span)
  })
  // « Rome, Florence puis Venise 10 jours » : un seul nombre en jours/semaines, collé à la dernière ville = durée totale du voyage.
  if (stops.length > 1 && explicit.filter((x) => x).length === 1 && explicit[explicit.length - 1] && /^ (?:pendant |pour |durant |sur )?\S+ (jours?|j|semaines?) /.test(t.slice(occ[occ.length - 1].end))) {
    explicit[explicit.length - 1] = null; used.pop()
  }
  // Le reste du texte (sans les nombres déjà rattachés à une ville) donne la durée totale.
  let rest = t
  used.forEach(([a, b]) => { rest = rest.slice(0, a) + ' '.repeat(Math.max(0, b - a)) + rest.slice(b) })
  rest = ' ' + rest.replace(/ +/g, ' ').trim() + ' '
  let nights = null, perStop = null, m
  m = rest.match(new RegExp(` ${NUM} (jours|jour|j) `)); if (m && num(m[1])) nights = Math.max(1, num(m[1]) - 1)
  m = rest.match(new RegExp(` ${NUM} nuits? `)); if (m && num(m[1])) nights = num(m[1])
  m = rest.match(new RegExp(` ${NUM} semaines? `)); if (m && num(m[1])) nights = num(m[1]) * 7
  else if (/ une semaine | 1 semaine /.test(rest)) nights = 7
  if (/ (long )?week ?end /.test(rest) && nights === null) nights = / long week ?end /.test(rest) ? 3 : 2
  m = rest.match(new RegExp(` ${NUM} (nuits?|jours?) (chacune|chacun|par ville|par etape|a chaque|chaque|dans chaque|partout)`))
  if (m && num(m[1])) { perStop = /^nuit/.test(m[2]) ? num(m[1]) : Math.max(1, num(m[1]) - 1); nights = null }
  // Date de départ
  const y0 = toDate(today).getUTCFullYear()
  const ym = t.match(/ (20\d\d) /), yearGiven = ym ? Number(ym[1]) : null
  const monthIdx = (w) => MONTHS.indexOf(w)
  const future = (mon, day) => { let y = yearGiven || y0, d = toIso(new Date(Date.UTC(y, mon, day))); if (!yearGiven && d <= today) d = toIso(new Date(Date.UTC(y + 1, mon, day))); return d }
  const dayNum = (w) => (w === '1er' ? 1 : parseInt(w))
  let start = null, dateLabel = null, rangeNights = null, holidayNights = null
  // Plage : « du 3 au 10 août », « du 28 juillet au 4 août », « entre le 3 et le 10 août », « 3-10 août »
  m = t.match(new RegExp(` (?:du |entre le |entre |de )?(\\d{1,2}|1er)(?: ${MONTH_RE})?(?: 20\\d\\d)? (?:au|et le|jusqu au|a) (\\d{1,2}|1er) ${MONTH_RE} `))
  if (m && (m[2] || /(du|entre|au|jusqu)/.test(m[0]))) {
    const d1 = dayNum(m[1]), d2 = dayNum(m[3]), mon2 = monthIdx(m[4])
    let mon1 = m[2] ? monthIdx(m[2]) : (d1 > d2 ? (mon2 + 11) % 12 : mon2)
    if (d1 >= 1 && d1 <= 31 && d2 >= 1 && d2 <= 31) {
      start = future(mon1, d1)
      let end = toIso(new Date(Date.UTC(toDate(start).getUTCFullYear() + (mon2 < mon1 ? 1 : 0), mon2, d2)))
      rangeNights = diffDays(start, end)
      if (rangeNights < 1 || rangeNights > 120) rangeNights = null
    }
  }
  if (!start) {
    m = t.match(new RegExp(` (?:le |du |a partir du |des le )?(\\d{1,2}|1er) ${MONTH_RE} `))
    if (m) start = future(monthIdx(m[2]), dayNum(m[1]))
  }
  if (!start) {
    const h = HOLIDAYS.find((x) => x.re.test(t))
    if (h) { let r = h.at(yearGiven || y0); if (!yearGiven && r.start <= today) r = h.at(y0 + 1); start = r.start; holidayNights = r.nights; dateLabel = h.label }
  }
  if (!start) {
    m = t.match(new RegExp(` (debut|mi|fin|en|courant|pour|a|au mois de|mois de) ${MONTH_RE} `)) || t.match(new RegExp(` ${MONTH_RE} `))
    if (m) { const w = m.length > 2 ? m[1] : 'en'; const day = w === 'debut' ? 3 : w === 'mi' ? 14 : w === 'fin' ? 24 : 10; start = future(monthIdx(m.length > 2 ? m[2] : m[1]), day) }
  }
  if (!start) {
    const dow = toDate(today).getUTCDay()
    const wd = t.match(new RegExp(` (${WEEKDAYS.join('|')}) `))
    if (/ apres demain /.test(t)) start = addDays(today, 2)
    else if (/ demain /.test(t)) start = addDays(today, 1)
    else if (/ (ce|le|un|en) (long )?week ?end( prochain)? /.test(t) || / (long )?week ?end /.test(t)) start = addDays(today, ((6 - dow + 7) % 7) || 7) // samedi qui vient
    else if (/ (la )?semaine prochaine /.test(t)) start = addDays(today, ((8 - dow) % 7) || 7)
    else if (/ (le )?mois prochain /.test(t)) { const d = toDate(today); start = toIso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) }
    else if (wd) start = addDays(today, ((WEEKDAYS.indexOf(wd[1]) - dow + 7) % 7) || 7) // « vendredi prochain »
    else if ((m = t.match(new RegExp(` dans ${NUM} (jours?|semaines?|mois) `))) && num(m[1])) start = addDays(today, num(m[1]) * (/^jour/.test(m[2]) ? 1 : /^semaine/.test(m[2]) ? 7 : 30))
  }
  const dateGuessed = !start
  if (!start) start = addDays(today, 30)
  if (rangeNights) { nights = rangeNights; perStop = null }
  if (nights === null && perStop === null && holidayNights) nights = holidayNights
  // Répartition : nuits précisées gardées, le reste du total réparti sur les autres étapes.
  const n = stops.length
  let split = []
  if (n) {
    if (perStop) split = stops.map((_, i) => explicit[i] || perStop)
    else {
      const free = explicit.map((x, i) => (x ? null : i)).filter((x) => x !== null)
      const given = explicit.reduce((a, b) => a + (b || 0), 0)
      split = explicit.slice()
      if (free.length) {
        if (nights && nights - given >= free.length) { const left = nights - given, base = Math.floor(left / free.length), r = left - base * free.length; free.forEach((i, k) => (split[i] = base + (k < r ? 1 : 0))) }
        else if (nights && !given) { const base = Math.floor(nights / n), r = nights - base * n; free.forEach((i, k) => (split[i] = Math.max(1, base + (k < r ? 1 : 0)))) }
        else free.forEach((i) => (split[i] = 3))
      }
    }
  }
  return { origin, stops, said: said || !!explicit[0], nights: split, explicit: explicit.map((x) => !!x), start, dateGuessed, dateLabel, budget, roundTrip: !/ aller simple | sans retour | one way /.test(t) }
}

function newTrip(parsed, defaultOrigin) {
  const trip = { id: uid(), created: Date.now(), origin: parsed.origin || defaultOrigin || 'paris', start: parsed.start, roundTrip: parsed.roundTrip !== false,
    stops: parsed.stops.map((k, i) => ({ id: uid(), city: k, nights: parsed.nights[i] || 2, stay: null })), legs: [], extras: [], ignored: [], strategy: null, hhId: null }
  if (parsed.dateGuessed) trip.dateGuessed = true
  if (parsed.said && trip.stops[0]) trip.stops[0].said = true
  rebuildLegs(trip)
  return trip
}
const tripTitle = (t) => t.stops.map((s) => CITIES[s.city].n).join(' · ') || 'Nouveau voyage'
