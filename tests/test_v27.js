// Wayline V2.7 – retours sensés, trajets trop longs signalés, recommandation justifiée : node tests/test_v27.js
// Le vrai relais tourne ici ; SerpApi, Omio et la recherche de villes sont simulés d'après leur documentation.
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const fs = require('fs'), path = require('path')
const PORT = 8827, ADDR = `http://127.0.0.1:${PORT}/`, RELAY = 'https://wayline-relais.test.workers.dev', CODE = 'code-test'
let ok = 0, ko = 0, calls = [], trains = 'cdg', sky = 'tous'
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
const plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), D = (n) => plus(new Date().toISOString().slice(0, 10), n)
const GF = { google_flights_url: 'https://www.google.com/travel/flights?tfs=x' }
const AP = { CDG: 'Aéroport de Paris-Charles de Gaulle', ORY: 'Aéroport de Paris-Orly', ICN: 'Incheon', KIX: 'Kansai', NRT: 'Narita', BVA: 'Beauvais' }
const fl = (d, a, dep, b, off, arr, dur, price, x) => ({ flights: [{ departure_airport: { name: AP[a], id: a, time: `${d} ${dep}` }, arrival_airport: { name: AP[b], id: b, time: `${plus(d, off)} ${arr}` }, airline: 'Air Test', flight_number: 'AT ' + dep }], layovers: [], total_duration: dur, price, ...x })
const dear = 3000 // Google plus cher : Skyscanner est retenu
globalThis.fetch = async (u) => {
  u = new URL(u); const p = Object.fromEntries(u.searchParams)
  if (u.hostname === 'www.omio.com') return new Response(`<meta content="${Buffer.from('connection_page.com.train.111111.379727').toString('base64')}">`)
  if (u.pathname === '/account.json') return J({ total_searches_left: 200, searches_per_month: 250 })
  calls.push(p)
  if (p.engine === 'google_flights') {
    if (!p.departure_token) return J({ search_metadata: GF, other_flights: [fl(p.outbound_date, 'CDG', '12:00', 'ICN', 1, '07:20', 680, dear, { departure_token: 'T' })] })
    const far = (s) => ['ICN', 'NRT', 'KIX'].find((x) => String(s).includes(x))
    if (p.type === '3') { const s = JSON.parse(p.multi_city_json); return J({ other_flights: p.departure_token ? [fl(s[1].date, far(s[1].departure_id), '10:00', 'CDG', 0, '15:30', 870, 900, { booking_token: 'BM' })] : [fl(s[0].date, 'CDG', '13:10', far(s[0].arrival_id), 1, '08:30', 680, 900, { departure_token: 'TM' })] }) }
    if (p.departure_token) return J({ search_metadata: GF, other_flights: [fl(p.return_date, 'ICN', '10:00', 'CDG', 0, '15:30', 810, 980, { booking_token: 'B1' }), fl(p.return_date, 'ICN', '18:00', 'CDG', 0, '23:30', 810, 930, { booking_token: 'B2' })] })
    const out = far(p.arrival_id), x = p.type === '1' ? { departure_token: 'T' } : {}
    return J({ search_metadata: GF, other_flights: out ? [fl(p.outbound_date, 'CDG', '08:00', out, 1, '03:20', 680, 700, x), fl(p.outbound_date, 'CDG', '13:10', out, 1, '08:30', 680, 900, x), fl(p.outbound_date, 'CDG', '21:00', out, 1, '16:20', 680, 940, x), fl(p.outbound_date, 'BVA', '14:00', out, 1, '09:20', 680, 300, x)]
      : [fl(p.outbound_date, far(p.departure_id), '10:00', 'CDG', 0, '15:30', 870, 800)] })
  }
  if (p.engine === 'omio') {
    const st = (n, t) => ({ name: n, time: `${p.outbound_date} ${t}` }), cdg = [p.departure_id, p.arrival_id].includes('315042'), N = cdg ? 'Aéroport Charles de Gaulle 2 TGV' : 'Paris Montparnasse'
    const go = (a, b, dep, arr, dur, price) => ({ departure_station: st(a, dep), arrival_station: st(b, arr), total_duration: dur, company: 'SNCF', segments: [{ transport_id: 'TGV ' + dep }], price, booking_link: 'https://www.omio.com/' + dep })
    if (trains === 'aucun' || (cdg && trains === 'paris')) return J({ error: "Omio hasn't returned any results for this query." })
    return J({ trains: p.arrival_id === '379749' ? [go(N, 'Poitiers', '16:05', '18:25', 140, 30), go(N, 'Poitiers', '18:20', '20:50', 150, 45)] : [go('Poitiers', N, '07:30', '09:58', 148, 60), go('Poitiers', N, '10:50', '13:20', 150, 20)], buses: [], flights: [] })
  }
  if (p.engine === 'skyscanner_autocomplete') return J({ suggestions: [{ id: /s[ée]oul/i.test(p.q) ? '222' : '111', type: 'city' }] })
  if (p.engine === 'skyscanner_flights') {
    const leg = (d, a, dep, b, off, arr, dur, stops, n) => ({ departure_airport: { name: AP[a], id: a, time: `${d} ${dep}` }, arrival_airport: { name: AP[b], id: b, time: `${plus(d, off)} ${arr}` }, days_offset: off, duration: dur, stops, layovers: stops ? [{ duration: 1100 }] : [], airlines: [{ name: 'Trinity' }], flights: [{ flight_number: n }] })
    const out = leg(p.outbound_date, 'CDG', '13:10', 'ICN', 1, '08:30', 680, 0, 'TW 402'), it = (price, back) => ({ price, legs: [out, back], booking_options: [] })
    const slow = it(600, leg(p.return_date, 'ICN', '10:00', 'CDG', 1, '12:30', 2070, 1, 'TW 1')), good = it(700, leg(p.return_date, 'ICN', '09:00', 'CDG', 0, '14:30', 870, 0, 'TW 401')), late = it(620, leg(p.return_date, 'ICN', '17:00', 'CDG', 0, '22:30', 870, 0, 'TW 403'))
    return J({ itineraries: sky === 'lent' ? [slow] : [slow, good, late] })
  }
  if (p.engine === 'booking') return J({ properties: [{ name: 'Hôtel Réel', rating: 8.9, reviews: 900, extracted_price: 500, link: 'https://www.booking.com/hotel/x.html' }] })
  if (p.engine === 'airbnb') return J({ organic_results: [] })
  return J({}, 404)
}
;(async () => {
  const relay = (await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(__dirname, '..', 'relais', 'index.js'))).toString('base64'))).default
  const env = { SERPAPI_KEY: 'KEY', RELAIS_CODE: CODE, ORIGINE: ADDR }
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serveur.mjs'), String(PORT)], { stdio: 'ignore' })
  await new Promise((s) => setTimeout(s, 600))
  const browser = await chromium.launch()
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SHOT ? 2 : 1, reducedMotion: 'reduce' }), errors = []
    await ctx.route(RELAY + '/**', async (route) => { const q = route.request(), s = await relay.fetch(new Request(q.url(), { method: q.method(), headers: q.headers() }), env); await route.fulfill({ status: s.status, headers: Object.fromEntries(s.headers), body: await s.text() }) })
    await ctx.route('https://geocoding-api.open-meteo.com/**', (x) => x.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(/poitiers/i.test(x.request().url()) ? { results: [{ name: 'Poitiers', latitude: 46.58261, longitude: 0.34348, population: 85960, country_code: 'FR', admin1: 'Nouvelle-Aquitaine', timezone: 'Europe/Paris', feature_code: 'PPLA2' }] } : {}) }))
    const page = await ctx.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', (e) => errors.push(e.message))
    const shot = (n, full) => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}-${n}.png`, fullPage: !!full })
    const settle = () => page.waitForFunction(() => !Object.keys(LV.busy).length, null, { timeout: 20000 })
    await page.goto(ADDR); await page.waitForSelector('#app > *'); await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]')
    await page.evaluate(([u, c]) => { LS.set(SRK.url, u); LS.set(SRK.code, c); S.prefs.priority = 'confort'; draftParse('Poitiers Séoul du 23 janvier au 6 février') }, [RELAY, CODE])
    await page.fill('#describe', 'Poitiers Séoul 14 nuits'); await page.waitForSelector('.pchip:has-text("depuis Poitiers")')
    const go = async () => { await page.evaluate((d) => { LS.del('wayline.ia.cache'); MEM.clear(); SR.force = 'malin'; const t = newTrip({ origin: 'x-poitiers-fr', stops: ['seoul'], nights: [14], start: d }, 'paris'); t.hhId = hhOf(null).id; S.trips.push(t); Object.assign(t, scenarios(t, hhOf(t), S.prefs)[0].trip, { id: t.id, created: t.created, hhId: t.hhId }); R.view = 'trip'; R.tripId = t.id; R.tab = 'frise'; commitTrip(t); return searchTrip(t.id) }, D(22)); await settle() }
    const state = () => page.evaluate(() => ({ o: fmtTime(trip().legs[0].opt.parts[1].dep), src: trip().legs[0].opt.source, outs: trip().legs[0].real.opts.length, b: fmtTime(trip().legs[1].opt.dep), dur: trip().legs[1].opt.dur, n: trip().legs[1].real.opts.length, sum: trip().legs.reduce((a, l) => a + ticketOnly(l.opt), 0), slow: issuesOf(trip()).filter((x) => x.key.startsWith('slow-')).map((x) => x.title + ' / ' + x.why + ' / ' + x.fixes.map((f) => f.label).join()) }))
    // 1. Le retour compte autant que l'aller
    await go(); const a = await state()
    check(a.o === '13:10' && /Skyscanner/.test(a.src) && a.b === '09:00' && a.sum === 700, `retour direct retenu (${a.b}, ${a.dur} min, vols ${a.sum} €), pas le retour de 34 h à 600 €`)
    check(a.outs === 1 && !a.slow.length, `un seul aller par vol, aucune alerte`)
    // 2. Retour lent choisi à la main : signalé, et corrigeable d'un geste
    await page.evaluate(() => { const l = trip().legs[1]; l.opt = Object.assign({}, l.opt, { key: 'lent', dur: 2290, door: 2450, arrOff: 1, price: l.opt.price - 100 }); l.real.opts.push(l.opt); commitTrip(trip()) }); const b = await state()
    check(b.slow.length === 1 && /Séoul → Poitiers/.test(b.slow[0]) && /Prendre 09:00/.test(b.slow[0]) && /100 € de plus|€ de plus/.test(b.slow[0]), 'retour trop long signalé : ' + b.slow[0])
    await shot('lent', true)
    const sc = await page.evaluate(() => { const t = trip(); return scenarios(t, hhOf(t), S.prefs).map((s) => s.key + ':' + s.trip.legs[1].opt.dur + ':' + s.trip.legs[0].opt.key).join('|') })
    check(/calm:1[01]\d\d:/.test(sc) && /fast:1[01]\d\d:/.test(sc), 'les choix proposent le retour court, avec le même aller (' + sc + ')')
    await page.evaluate(() => issuesOf(trip()).find((x) => x.key.startsWith('slow-')).fixes[0].run(trip())); const c = await state()
    check(c.b === '09:00' && c.sum === 700 && !c.slow.length, 'corrigé : prix total exact, plus d\'alerte')
    // 3. Seul un retour lent existe : il est dit, sans fausse solution
    sky = 'lent'; await page.evaluate(() => { S.trips = [] }); await go(); const d = await state()
    check(d.slow.length === 1 && /peut en chercher un plus court/.test(d.slow[0]) && d.slow[0].endsWith('/ '), 'aucun mieux trouvé : alerte avec la marche à suivre')
    sky = 'tous'; await page.evaluate(() => { S.trips = [] }); await go()
    // 4. Recommandation : jamais un choix moins bon partout ; la note du logement est montrée
    const r = await page.evaluate(() => {
      const t = trip(), H = (name, total, rating) => Object.assign({}, trip().stops[0].stay, { name, total, rating, real: true, noPrice: false, source: 'Booking.com', gps: null })
      const two = (x, y) => { const l = [[x, 'calm'], [y, 'fast']].map(([s, key]) => { const q = clone(t); q.stops[0].stay = s; return { key, title: key, trip: q, tot: totals(q), bad: 0, warn: 0 } }); recommend(l); return l.find((z) => z.recommended).key }
      const res = [two(H('A', 499, '8/10'), H('B', 335, '8/10')), two(H('A', 499, '9,4/10'), H('B', 335, '8/10'))].join()
      const st = t.stops[0]; st.real = { from: st.stay.from, nights: st.stay.nights, at: new Date().toISOString(), why: '', opts: [H('Calme', 499, '9,9/10'), H('Simple', 335, '7/10')] }; st.stay = st.real.opts[1]; t.strategy = 'fast'; R.tab = 'scenarios'; commitTrip(t)
      return { res, html: document.querySelector('.tripv').textContent }
    }); await shot('choix', true)
    check(r.res === 'fast,calm', 'moins bon partout : pas recommandé ; mieux noté : recommandé (' + r.res + ')')
    check(/Note du logement/.test(r.html) && /9,9\/10/.test(r.html) && /dont logement/.test(r.html) && /porte à porte/.test(r.html), 'le tableau montre le prix et la note du logement')
    check(/Les trajets sont les mêmes/.test(r.html), 'trajets identiques : c\'est dit')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } finally { await browser.close(); srv.kill() }
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
