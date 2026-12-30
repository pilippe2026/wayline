// Wayline V2.5 – le bon prix, sûr et complet : node tests/test_v25.js
// Le vrai relais tourne ici ; SerpApi est simulé d'après sa documentation.
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const fs = require('fs'), path = require('path')
const PORT = 8825, ADDR = `http://127.0.0.1:${PORT}/`, RELAY = 'https://wayline-relais.test.workers.dev', CODE = 'code-test'
let ok = 0, ko = 0, calls = [], multi = 1000, hotel = 500, trains = true, vendeurs = 'ok', low = 900
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
const D = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const LIMITE = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 19) + 'Z'
const fl = (d, dep, arr, price, x) => ({ flights: [{ departure_airport: { name: 'Départ', id: 'CDG', time: `${d} ${dep}` }, arrival_airport: { name: 'Arrivée', id: 'FCO', time: `${d} ${arr}` }, airline: 'Air Test', flight_number: 'AT ' + dep }], layovers: [], total_duration: 125, price, ...x })
globalThis.fetch = async (u) => {
  u = new URL(u); const p = Object.fromEntries(u.searchParams)
  if (u.hostname === 'www.omio.com') return new Response(`<meta content="${Buffer.from('connection_page.com.train.111111.222222').toString('base64')}">`)
  if (u.pathname === '/account.json') return J({ total_searches_left: 200, searches_per_month: 250 })
  calls.push(p)
  if (p.engine === 'google_flights_calendar') { const out = []; for (let t = Date.parse(p.date_range_start); t <= Date.parse(p.date_range_end); t += 864e5) { const d = new Date(t).toISOString().slice(0, 10); if (d !== D(45)) out.push({ outbound_date: d, price: d === D(52) || d === D(55) ? 100 : 200 }) } return J({ prices: out }) }
  if (p.engine === 'google_flights') {
    const ins = { price_insights: { lowest_price: 160, price_level: 'low', typical_price_range: [180, 300] } }
    if (p.booking_token) return vendeurs === 'vide' ? J({ booking_options: [] }) : vendeurs === 'separes'
      ? J({ booking_options: [{ separate_tickets: true, departing: { book_with: 'Air A', airline: true, price: 80, baggage_prices: ['1 bagage cabine'] }, returning: { book_with: 'Air B', airline: true, price: 90, extensions: ['Non remboursable'] } }] })
      : J({ booking_options: [{ together: { book_with: 'Gotogate', price: 160 } }, { together: { book_with: 'Air <Test>', airline: true, price: 165, option_title: 'Éco', extensions: ['Échange payant'], baggage_prices: ['1 bagage cabine gratuit', '1er bagage en soute : 35 €'] } }] })
    if (p.type === '3') { const s = JSON.parse(p.multi_city_json); return J(p.departure_token ? { other_flights: [fl(s[1].date, '11:00', '18:00', multi, { booking_token: 'BM' })] } : { other_flights: [fl(s[0].date, '09:00', '20:00', multi, { departure_token: 'TM' })] }) }
    if (p.type === '1') return J({ other_flights: p.departure_token ? [fl(p.return_date, '12:00', '19:00', 950, { booking_token: 'BR' })] : [fl(p.outbound_date, '08:00', '21:00', low, { departure_token: 'TR' })] })
    const far = /NRT|HND|KIX|ITM/.test(p.departure_id + p.arrival_id)
    return J({ ...(far ? {} : ins), other_flights: [fl(p.outbound_date, '10:00', far ? '21:00' : '12:05', far ? 800 : 160, { booking_token: 'BO' }), fl(p.outbound_date, '15:00', far ? '23:00' : '17:05', far ? 990 : 400, { booking_token: 'BO2' })] })
  }
  if (p.engine === 'omio') { const st = (n, t) => ({ name: n, time: `${p.outbound_date} ${t}` }), x = (c) => ({ departure_station: st('Gare A', '09:10'), arrival_station: st('Gare B', '11:00'), total_duration: 110, company: c, segments: [{}], price: 40 }); return J({ trains: trains ? [x('Rail')] : [], buses: trains ? [] : [x('Car')], flights: [] }) }
  if (p.engine === 'booking') return J({ properties: [{ name: 'Hôtel Réel', rating: 8.9, reviews: 900, extracted_price: /Osaka/.test(p.q) ? 60 : hotel, link: 'https://www.booking.com/hotel/x.html', free_cancellation: true, free_cancellation_until: LIMITE, no_prepayment: true }] })
  if (p.engine === 'airbnb') return J({ organic_results: [] })
  if (p.engine === 'skyscanner_autocomplete') return J({ suggestions: [{ name: p.q, id: '1', type: 'city' }] })
  if (p.engine === 'skyscanner_flights') return J({ itineraries: [] })
  if (p.engine === 'skyscanner_hotels') return J({ properties: [] })
  return J({}, 404)
}
;(async () => {
  const relay = (await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(__dirname, '..', 'relais', 'index.js'))).toString('base64'))).default
  const env = { SERPAPI_KEY: 'KEY', RELAIS_CODE: CODE, ORIGINE: ADDR }
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serveur.mjs'), String(PORT)], { stdio: 'ignore' })
  await new Promise((s) => setTimeout(s, 600))
  const browser = await chromium.launch()
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), errors = []
    await ctx.route(RELAY + '/**', async (route) => { const q = route.request(), s = await relay.fetch(new Request(q.url(), { method: q.method(), headers: q.headers() }), env); await route.fulfill({ status: s.status, headers: Object.fromEntries(s.headers), body: await s.text() }) })
    await ctx.route('https://geocoding-api.open-meteo.com/**', (x) => x.fulfill({ status: 200, body: '{}' }))
    const page = await ctx.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', (e) => errors.push(e.message))
    const shot = (n, full) => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}-${n}.png`, fullPage: !!full })
    await page.goto(ADDR); await page.waitForSelector('#app > *'); await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]')
    await page.evaluate(([u, c]) => { LS.set(SRK.url, u); LS.set(SRK.code, c) }, [RELAY, CODE])
    const settle = () => page.waitForFunction(() => !Object.keys(LV.busy).length && !Object.values(CAL).some((c) => c.busy) && !following, null, { timeout: 20000 })
    const mk = async (stops, n, start, plane) => { calls = []; await page.evaluate(([s, k, d, a]) => { SR.err = ''; LS.del('wayline.ia.cache'); const t = newTrip({ stops: s, nights: s.map(() => k), start: d }, 'paris'); t.hhId = hhOf(null).id; S.trips.push(t); if (a) S.prefs.modes = { train: false, bus: false, avion: true, voiture: false }; else S.prefs.modes = { train: true, bus: true, avion: true, voiture: false }; Object.assign(t, scenarios(t, hhOf(t), S.prefs)[0].trip, { id: t.id, created: t.created, hhId: t.hhId }); R.view = 'trip'; R.tripId = t.id; R.tab = 'frise'; R.sheet = null; commitTrip(t) }, [stops, n, start, plane]); await page.evaluate(() => searchTrip(trip().id)); await settle() }
    // 1, 2, 4 : verdict, annulation, fiche
    await mk(['rome'], 3, D(50), true)
    check(await page.evaluate(() => pending(trip()).n === 0 && insLevel(trip().legs[0].opt) === 'low' && trip().legs[0].real.opts.some((o) => insLevel(o) === 'high')), 'verdict : prix bas à 160 €, prix élevé à 400 € (d\'habitude 180 à 300 €)')
    await page.evaluate(() => openSheet('leg', { i: 0 })); let txt = await page.textContent('.sheet'); await shot('trajet', true)
    check(/bon moment pour réserver/.test(txt) && /pas indiqué par Google Flights/.test(txt) && /souvent en supplément, à vérifier/.test(txt), 'fiche du vol : vendeur et bagages inconnus dits « à vérifier »')
    await page.evaluate(() => openSheet('stay', { i: 0 })); txt = await page.textContent('.sheet'); await shot('hotel')
    check(/annulation gratuite jusqu'au \d+/.test(txt) && /sans payer d'avance/.test(txt), 'hôtel : date limite d\'annulation et paiement affichés')
    const ics = await page.evaluate(() => tripIcs(trip()).replace(/\r\n /g, '')); check(/Dernier moment pour annuler sans frais/.test(ics) && /TRIGGER:-P2D/.test(ics) && (ics.match(/BEGIN:VALARM/g) || []).length === 1, 'calendrier : rappel deux jours avant la date limite')
    // 5 : calendrier des prix
    await page.evaluate(() => { R.sheet = null; render() }); calls = []; await page.click('[data-act="cal"]'); await settle(); await shot('calendrier', true)
    check(calls.length === 2 && calls.every((c) => c.engine === 'google_flights_calendar' && c.type === '2' && c.adults) && calls[0].departure_id === 'CDG', 'calendrier : une recherche par vol')
    const cal = await page.evaluate(() => ({ n: document.querySelectorAll('.cal-g button').length, none: document.querySelectorAll('.cal-g .none').length, t: document.querySelector('.cal').textContent, best: [...document.querySelectorAll('.cal-g .best')].map((b) => b.dataset.k).join() }))
    check(cal.n > 50 && cal.none >= 1 && cal.best === '2' && /200\s€ de moins/.test(cal.t), 'total de tous les vols pour chaque jour, le moins cher en vert, jour sans prix laissé vide')
    const st0 = await page.evaluate(() => trip().start); calls = []; await page.click('.cal-g .best')
    check(await page.evaluate((s) => diffDays(s, trip().start) === 2 && !!document.querySelector('.cal-g .cur'), st0) && !calls.length, 'un jour touché : tout le voyage se décale, le calendrier reste')
    await page.click('#toast [data-undo]')
    // 6 : prix complet
    calls = []; await page.evaluate(() => { R.tab = 'panier'; render() }); await page.click('[data-act="full"][data-i="0"]'); await settle()
    const f = await page.evaluate(() => { openSheet('leg', { i: 0 }); const o = trip().legs[0].opt; return { p: o.price, a: o.agent, h: document.querySelector('.sheet').innerHTML, sh: JSON.stringify(sharePayload(trip())) } }); await shot('vendeurs', true)
    check(calls.length === 1 && calls[0].booking_token === 'BO' && f.p === 165 && f.a === 'Air <Test>' && /1er bagage en soute/.test(f.h) && /Gotogate/.test(f.h) && /Air &lt;Test&gt;/.test(f.h), 'prix complet : compagnie conseillée à 5 € près, bagages et vendeurs affichés, texte neutralisé')
    check(!/"book"|"det"|BO2/.test(f.sh), 'lien de partage : ni jeton ni détail')
    await page.evaluate(() => recheck(trip().id, 'leg', 0)); await settle(); check(await page.evaluate(() => { const o = trip().legs[0].opt; return o.price === 160 && !o.det && !o.before }), 'revérifier ensuite : pas de fausse baisse, le détail est à redemander')
    vendeurs = 'separes'; await page.evaluate(() => fullPrice(trip().id, 0)); check(await page.evaluate(() => { const o = trip().legs[0].opt; return o.price === 170 && o.det.sep && /deux billets séparés/.test(proofHtml(trip(), 'leg', 0)) }), 'billets séparés : total juste et signalés')
    vendeurs = 'vide'; await page.evaluate(() => fullPrice(trip().id, 1)); check(await page.evaluate(() => trip().legs[1].opt.price === 160 && !trip().legs[1].opt.det), 'aucun vendeur indiqué : rien n\'est inventé'); vendeurs = 'ok'
    // 8 : suivi
    await page.evaluate(() => { R.sheet = null; R.tab = 'panier'; render() }); await page.click('[data-act="follow"][data-kind="stay"]')
    const age = (n) => page.evaluate((d) => { Object.values(trip().follow).forEach((x) => { x.at = Date.now() - d * 864e5 }); save() }, n), run = async () => { calls = []; await page.evaluate(() => followRun()); await settle() }
    await age(2); await run(); check(!calls.length, 'prix suivi : rien de dépensé avant une semaine')
    hotel = 440; await age(8); await run(); check(calls.length === 1 && await page.evaluate(() => trip().stops[0].stay.total === 440 && /baisse de 60/.test(trip().news[0].txt)), 'une semaine après : une recherche, baisse de 60 € annoncée'); await shot('nouvelle')
    await run(); check(!calls.length, 'pas de nouvelle vérification tout de suite')
    await page.evaluate(() => { const s = trip().stops[0].stay; s.booked = true; s.paid = 440; commitTrip(trip()) }); hotel = 400; await age(8); await run()
    check(await page.evaluate(() => { const s = trip().stops[0].stay; return s.total === 440 && s.paid === 440 && s.booked && /annulez l'ancienne avant le/.test(trip().news[0].txt) }), 'hôtel réservé annulable : baisse signalée, la réservation n\'est pas touchée')
    await page.evaluate(() => { trip().stops[0].stay.cancelUntil = new Date(Date.now() - 1000).toISOString(); save() }); await age(8); await run(); check(!calls.length, 'date limite passée : le suivi s\'arrête')
    await page.evaluate(() => { R.view = 'home'; render() }); await page.click('[data-act="news-see"]'); check(await page.evaluate(() => R.view === 'trip' && !!document.querySelector('.sheet')), 'la nouvelle ouvre l\'élément concerné')
    // 7 : billet unique
    hotel = 500; await mk(['tokyo', 'osaka'], 4, D(60), false)
    let m = await page.evaluate(() => { const t = trip(), a = t.legs[0], b = t.legs[t.legs.length - 1]; return { sum: a.opt.price + b.opt.price, far: a.opt.rt && a.opt.rt.far, pair: !!b.opt.pair, why: a.real.why, n: pending(t).n, k: knownPrice(t).done } })
    check(m.sum === 1000 && m.far === 'osaka' && m.pair && m.n === 0 && m.k && /600\s€ de moins que deux allers simples/.test(m.why), 'Tokyo puis Osaka : billet unique à 1 000 € choisi contre 1 600 €')
    const mc = calls.filter((c) => c.type === '3'); check(mc.length === 2 && JSON.parse(mc[0].multi_city_json)[1].departure_id.includes('KIX'), 'deux recherches pour le comparer')
    calls = []; await page.evaluate(() => fullPrice(trip().id, 0)); check(calls.length === 1 && calls[0].booking_token === 'BM' && calls[0].type === '3', 'prix complet du billet unique : le bon jeton')
    await page.evaluate(() => { const l = trip().legs[0], n = l.real.opts.findIndex((o) => !o.rt); R.sheet = { s: 'leg', i: 0 }; render(); document.querySelector(`[data-act="live-pick-leg"][data-n="${n}"]`).click() })
    check(await page.evaluate(() => { const t = trip(), b = t.legs[t.legs.length - 1]; return !t.legs[0].opt.rt && !b.opt.pair && b.opt.price === 800 }), 'aller simple préféré : le retour redevient un aller simple, au bon prix')
    await page.evaluate(() => { R.sheet = { s: 'leg', i: 0 }; render(); document.querySelector('[data-act="live-pick-leg"][data-n="0"]').click() }); check(await page.evaluate(() => { const t = trip(); return t.legs[0].opt.price + t.legs[t.legs.length - 1].opt.price }) === 1000, 'billet unique repris d\'un geste, les deux moitiés ensemble')
    check(await page.evaluate(() => scenarios(trip(), hhOf(trip()), S.prefs).every((s) => s.trip.legs[0].opt.price + s.trip.legs[s.trip.legs.length - 1].opt.price === 1000)), 'scénarios : le billet unique reste entier')
    await page.evaluate(() => { const t = trip(); t.stops[1].nights++; commitTrip(t) }); check(await page.evaluate(() => !trip().legs[0].opt.rt), 'date de retour changée : plus de demi-billet')
    // 9 : dépense
    multi = 1590; await mk(['tokyo', 'osaka'], 4, D(60), false); m = await page.evaluate(() => ({ r: !!trip().legs[0].opt.rt, w: trip().legs[0].real.why }))
    check(!m.r && /pas plus avantageux/.test(m.w), 'billet unique à peine moins cher : non retenu, et c\'est dit')
    const by = (e) => calls.filter((c) => c.engine === e).length; check(by('airbnb') === 1 && by('skyscanner_hotels') === 1 && by('booking') === 2, 'Malin : tous les sites pour l\'hôtel à 500 €, un seul pour celui à 60 €')
    // Aller-retour lointain : calendrier et suivi
    await mk(['tokyo'], 8, D(60), false); calls = []; await page.click('[data-act="cal"]'); await settle(); check(calls.length === 1 && calls[0].type === '1' && Number(calls[0].round_trip_days) >= 8, 'aller-retour lointain : une seule recherche de calendrier, à la bonne durée')
    await page.evaluate(() => { followSet(trip(), followKey(trip(), 'leg', 0)) }); low = 700; await age(8); await run(); check(calls.length === 1 && await page.evaluate(() => /baisse de 200.*aller-retour dès 700/.test(trip().news[0].txt.replace(/\s/g, ' '))), 'aller-retour suivi : une recherche, baisse annoncée')
    // 3 : trains pas encore en vente
    trains = false; await page.evaluate((d) => { RAIL.fin = d }, D(40)); await mk(['lyon'], 2, D(60), false)
    check(/pas encore en vente pour ce jour : ventes ouvertes jusqu'au \d+/.test(await page.textContent('.rail')), 'TGV après la fin des ventes : « pas encore en vente »'); await shot('train', true)
    await page.click('[data-act="follow-rail"]'); trains = true; await age(8); await run(); check(await page.evaluate(() => /sont en vente/.test(trip().news[0].txt) && !Object.keys(trip().follow).length), 'ouverture des ventes surveillée puis annoncée')
    await mk(['lyon'], 2, D(30), false); check(!(await page.$('.rail')), 'train trouvé : aucun message')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } finally { await browser.close(); srv.kill() }
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
