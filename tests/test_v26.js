// Wayline V2.6 – ville de départ comprise, trajets combinés train + avion : node tests/test_v26.js
// Le vrai relais tourne ici ; SerpApi, Omio et la recherche de villes sont simulés d'après leur documentation.
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const fs = require('fs'), path = require('path')
const PORT = 8826, ADDR = `http://127.0.0.1:${PORT}/`, RELAY = 'https://wayline-relais.test.workers.dev', CODE = 'code-test'
let ok = 0, ko = 0, calls = [], trains = 'cdg'
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
const plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), D = (n) => plus(new Date().toISOString().slice(0, 10), n)
const GF = { google_flights_url: 'https://www.google.com/travel/flights?tfs=x' }
const AP = { CDG: 'Aéroport de Paris-Charles de Gaulle', ORY: 'Aéroport de Paris-Orly', ICN: 'Incheon', KIX: 'Kansai', NRT: 'Narita', BVA: 'Beauvais' }
const fl = (d, a, dep, b, off, arr, dur, price, x) => ({ flights: [{ departure_airport: { name: AP[a], id: a, time: `${d} ${dep}` }, arrival_airport: { name: AP[b], id: b, time: `${plus(d, off)} ${arr}` }, airline: 'Air Test', flight_number: 'AT ' + dep }], layovers: [], total_duration: dur, price, ...x })
globalThis.fetch = async (u) => {
  u = new URL(u); const p = Object.fromEntries(u.searchParams)
  if (u.hostname === 'www.omio.com') return new Response(`<meta content="${Buffer.from('connection_page.com.train.111111.379727').toString('base64')}">`)
  if (u.pathname === '/account.json') return J({ total_searches_left: 200, searches_per_month: 250 })
  calls.push(p)
  if (p.engine === 'google_flights') {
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
    // 1. Ville de départ (foyer à Paris)
    await page.fill('#describe', 'Poitiers Séoul du 23 janvier au 6 février'); await page.waitForSelector('.pchip:has-text("depuis Poitiers")'); await shot('phrase')
    const o = await page.evaluate(() => ['Poitiers Séoul du 23 janvier au 6 février', 'Poitiers, Séoul 14 nuits', 'Je veux aller de Poitiers à Séoul en mai', 'Poitiers vers Rome 4 jours', 'Lyon 3 nuits, Séoul 7 nuits', 'Lyon puis Séoul', 'Lisbonne, Porto', 'New York, Tokyo', 'Trois jours à Lyon', 'Poitiers puis Séoul, départ Paris'].map((s) => { const p = parseTrip(s, null, { home: 'paris' }); return (p.origin || '-') + ':' + p.stops.join('+') + ':' + p.nights.join('+') }))
    check(o[0] === 'x-poitiers-fr:seoul:14' && o[1] === o[0] && o[2].startsWith('x-poitiers-fr:seoul') && o[3].startsWith('x-poitiers-fr:rome'), 'Poitiers compris comme départ : ' + o.slice(0, 4).join(' | '))
    check(o[4] === '-:lyon+seoul:3+7' && o[5].startsWith('-:lyon+seoul') && o[6].startsWith('-:lisbonne+porto') && o[7].startsWith('-:newyork+tokyo') && o[8].startsWith('-:lyon') && o[9].startsWith('paris:x-poitiers-fr+seoul'), 'les vraies étapes restent des étapes')
    const forced = await page.evaluate(() => { R.adj = null; draftParse('Lyon puis Séoul 14 nuits'); R.adj.origin = 'lyon'; const p = draftParse('Lyon puis Séoul 14 nuits'); R.adj = null; return p.stops.join() + p.nights.join() })
    check(forced === 'seoul14', 'départ choisi à la main : plus compté comme étape')
    const cand = await page.evaluate(() => ['Chartres Séoul 10 jours', 'je veux aller de Chartres à Séoul', 'de Paris à Chartres 3 jours', 'Rome avec mes parents 4 jours', '3 jours à Rome', 'Séoul 10 jours, départ Chartres'].map((x) => candidates(x).join('+')).join('|'))
    check(cand === 'chartres|chartres|chartres|||chartres', 'ville inconnue collée à une ville connue : reconnue (' + cand + ')')
    // 2. Voyage déjà créé avec l'erreur (Paris → Poitiers 7 nuits → Séoul 7 nuits)
    await page.evaluate((d) => { const t = newTrip({ origin: 'paris', stops: ['x-poitiers-fr', 'seoul'], nights: [7, 7], start: d }, 'paris'); t.hhId = hhOf(null).id; S.trips.push(t); Object.assign(t, scenarios(t, hhOf(t), S.prefs)[0].trip, { id: t.id, created: t.created, hhId: t.hhId }); R.view = 'trip'; R.tripId = t.id; R.tab = 'frise'; commitTrip(t) }, D(22))
    check(/Poitiers : étape ou ville de départ/.test(await page.textContent('.t-body > .issue >> nth=0')), 'voyage existant : la question est posée en haut de la frise'); await shot('question')
    await page.click('.t-body > .issue [data-act="fix"]')
    const t1 = await page.evaluate(() => { const t = trip(); return { o: t.origin, s: t.stops.map((x) => x.city + x.nights).join(), end: diffDays(t.start, tripEnd(t)), q: issuesOf(t).some((x) => x.key.startsWith('home-')), est: t.legs.map((l) => l.opt.parts.map((p) => p.mode).join('+') + ':' + l.opt.depSt).join('|') } })
    check(t1.o === 'x-poitiers-fr' && t1.s === 'seoul14' && t1.end === 14 && !t1.q, 'corrigé d\'un geste : départ Poitiers, 14 nuits à Séoul, mêmes dates')
    check(/^train\+avion:Poitiers/.test(t1.est) && /\|avion\+train:/.test(t1.est), 'avant la recherche, l\'horaire type est déjà train + avion (' + t1.est + ')')
    // 3. Recherche : aller-retour, train jusqu'à la gare de l'aéroport
    await page.evaluate(([u, c]) => { LS.set(SRK.url, u); LS.set(SRK.code, c) }, [RELAY, CODE])
    calls = []; const cost = await page.evaluate(() => { SR.force = 'eco'; return costOf(trip()) }); await page.evaluate(() => searchTrip(trip().id)); await settle()
    const g = calls.find((c) => c.engine === 'google_flights'), om = calls.filter((c) => c.engine === 'omio')
    check(/PIS/.test(g.departure_id) && /CDG,ORY/.test(g.departure_id) && g.type === '1', `vols demandés depuis ${g.departure_id}, en aller-retour`)
    check(om.length === 2 && om[0].departure_id === '379749' && om[0].arrival_id === '315042' && calls.length === cost, `trains cherchés vers la gare de l'aéroport (${calls.length} recherches, ${cost} annoncées)`)
    const r = await page.evaluate(() => trip().legs.map((l) => ({ dep: fmtTime(l.opt.dep), arr: fmtTime(l.opt.arrMin), off: l.opt.arrOff, dur: l.opt.dur, price: l.opt.price, feed: l.opt.feed, real: l.opt.real, n: l.real.opts.length, why: l.real.why, all: l.real.opts.map((x) => x.parts.map((p) => fmtTime(p.dep)).join('>')).join() })))
    check(r[0].dep === '07:30' && r[0].arr === '08:30' && r[0].off === 1 && r[0].dur === 340 + 680, `aller : ${r[0].dep} Poitiers → ${r[0].arr} (+1) Séoul, ${r[0].dur} min en tout`)
    check(/10:50>21:00/.test(r[0].all) && !/>08:00|>14:00/.test(r[0].all) && /1 vol écarté/.test(r[0].why), 'vol de 08:00 et vol de Beauvais écartés ; le vol du soir prend un train plus tardif')
    check(r[1].arr === '20:50' && r[1].n === 1, 'retour : train de 18:20 après 15:30 (celui de 16:05 est trop juste), arrivée tardive de 23:30 écartée')
    check(r[0].price + r[1].price === 980 + 60 + 45 && r[0].feed === 60 && r[1].feed === 45, `prix total exact : ${r[0].price + r[1].price} € (vols 980 + trains 105)`)
    const ui = await page.evaluate(() => { R.tab = 'frise'; openSheet('leg', { i: 0 }); return document.querySelector('.sheet').textContent }); await shot('trajet'); if (process.env.SHOT) { await page.evaluate(() => { document.querySelector('.sheet').scrollTop = 700 }); await shot('trajet2') }
    check(/Train 07:30 Poitiers → 09:58 Aéroport Charles de Gaulle 2 TGV · 60/.test(ui) && /deux billets séparés/.test(ui) && /Correspondance : 3 h 12/.test(ui) && /train compris/.test(ui), 'détail lisible : train, correspondance, vol, billets séparés')
    check(await page.evaluate(() => { const p = doorPlan(trip(), 0), q = doorPlan(trip(), 1); return /^Poitiers/.test(p.a.to.n) && p.a.sel.min < 40 && /ICN/.test(p.b.from.n) && /^Poitiers/.test(q.b.from.n) }), 'porte à porte : de chez vous à la gare de Poitiers')
    await page.evaluate(() => { R.sheet = null; render() }); await shot('frise', true)
    await page.evaluate(() => { R.tab = 'panier'; render() }); await shot('reserver', true)
    check(await page.evaluate(() => { const c = [...document.querySelectorAll('.ci')].find((x) => /Poitiers → Séoul/.test(x.textContent)); return [...c.querySelectorAll('a.btn')].slice(0, 2).map((a) => a.textContent.trim()).join('|') }) === 'Avion : Google Flights|Train : Omio', 'un lien par billet à acheter')
    await page.evaluate(() => { R.tab = 'scenarios'; render() }); await shot('choix', true)
    check(await page.evaluate(() => scenarios(trip(), hhOf(trip()), S.prefs).every((s) => s.trip.legs.every((l) => l.opt.real && l.opt.parts))) && /BEGIN:VEVENT/.test(await page.evaluate(() => tripIcs(trip()))), 'scénarios et calendrier gardent le trajet combiné')
    // 4. Pas de train à l'aéroport, puis aucun train
    const again = () => page.evaluate(() => { LS.del('wayline.ia.cache'); trip().legs.forEach(dropReal); MEM.clear(); return searchTrip(trip().id) })
    trains = 'paris'; await again(); await settle()
    const q = await page.evaluate(() => trip().legs.map((l) => l.opt.parts && l.opt.parts.map((p) => fmtTime(p.dep)).join('>')).join('|'))
    check(q === '10:50>21:00|null' || q === '07:30>21:00|10:00>18:20' || q === '10:50>21:00|10:00>18:20', 'train par Montparnasse : temps de traversée de Paris compté (' + q + ')')
    trains = 'aucun'; await again(); await settle()
    const z = await page.evaluate(() => ({ gap: trip().legs.map((l) => l.opt.gap).join('|'), iss: issuesOf(trip()).filter((x) => x.key.startsWith('gap-leg')).length, p: trip().legs.reduce((a, l) => a + l.opt.price, 0) }))
    check(z.gap === 'Poitiers → Paris|Paris → Poitiers' && z.iss === 2, 'aucun train : le vol reste proposé, le trajet manquant est signalé')
    // 5. Arriver à Tokyo, repartir d'Osaka : un seul billet, avec les trains
    trains = 'cdg'; await page.evaluate((d) => { LS.del('wayline.ia.cache'); const t = newTrip({ origin: 'x-poitiers-fr', stops: ['tokyo', 'osaka'], nights: [4, 4], start: d }, 'paris'); t.hhId = hhOf(null).id; S.trips.push(t); Object.assign(t, scenarios(t, hhOf(t), S.prefs)[0].trip, { id: t.id, created: t.created, hhId: t.hhId }); R.tripId = t.id; commitTrip(t); return searchTrip(t.id) }, D(40)); await settle()
    const m = await page.evaluate(() => { const a = trip().legs[0].opt, b = trip().legs[2].opt; return [a.price + b.price, a.feed, b.feed, !!(a.rt && a.rt.far), !!b.pair].join() })
    check(m === '1005,60,45,true,true', 'billet unique lointain + trains : ' + m)
    // 6. Grandes villes : rien ne change
    check(await page.evaluate(() => !hubFor('paris', 'seoul') && !hubFor('lyon', 'rome') && hubFor('lyon', 'seoul').k === 'paris' && !hubFor('lyon', 'seoul').only && hubFor('x-poitiers-fr', 'rome').only && !hubFor('x-poitiers-fr', 'bordeaux') && !hubFor('seoul', 'paris')), 'Paris inchangé, Lyon → Rome inchangé, Lyon → Séoul comparé aussi depuis Paris')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } finally { await browser.close(); srv.kill() }
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
