// Wayline V2.0 – vraies offres sans IA : node tests/test_v20.js
// Le vrai code du relais (relais/index.js) tourne ici ; seuls SerpApi et Omio sont simulés, au format de leur documentation.
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const fs = require('fs'), path = require('path')
const PORT = 8800, ADDR = `http://127.0.0.1:${PORT}/`, RELAY = 'https://wayline-relais.test.workers.dev', CODE = 'code-test'
let ok = 0, ko = 0
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
let calls = [], mode = 'ok'
const plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const flight = (d, dep, off, arr, dur, price, n, extra) => ({ flights: Array.from({ length: n }, (_, k) => ({ departure_airport: { name: 'A', id: 'CDG', time: `${d} ${dep}` }, arrival_airport: { name: 'B', id: 'ICN', time: `${plus(d, off)} ${arr}` }, airline: 'Air Test', flight_number: 'AT ' + (price + k) })), layovers: n > 1 ? [{ duration: 95 }] : [], total_duration: dur, price, ...extra })
globalThis.fetch = async (u) => { // les sites, vus du relais
  u = new URL(u); const p = Object.fromEntries(u.searchParams)
  if (u.hostname === 'www.omio.com') return new Response(`<meta content="${Buffer.from('connection_page.com.train.111111.222222').toString('base64')}">`)
  if (u.pathname === '/account.json') return J({ total_searches_left: 247, searches_per_month: 250, account_email: 'secret@example.com', api_key: 'KEY' })
  calls.push(p)
  if (mode === 'key') return J({ error: 'Invalid API key. Your API key should be here: https://serpapi.com/manage-api-key' }, 401)
  if (mode === 'quota') return J({ error: 'Your account has run out of searches.' }, 429)
  if (mode === 'crash') return J({}, 500)
  if (p.engine === 'google_flights') {
    const md = { google_flights_url: 'https://www.google.com/travel/flights?tfs=x' }
    if (p.departure_token) return J({ search_metadata: md, other_flights: [flight(p.return_date, '13:00', 0, '18:30', 870, 1500, 1), flight(p.return_date, '23:00', 1, '06:00', 900, 1450, 2)] })
    if (p.type === '1') return J({ search_metadata: md, best_flights: [flight(p.outbound_date, '13:00', 1, '08:30', 690, 1400, 1, { departure_token: 'TOK1' }), flight(p.outbound_date, '20:00', 1, '19:00', 900, 1200, 2, { departure_token: 'TOK2' })] })
    return J({ search_metadata: md, other_flights: [flight(p.outbound_date, '10:00', 0, '12:05', 125, 180, 1)] })
  }
  if (p.engine === 'omio') {
    if (mode === 'notrain') return J({ error: "Omio hasn't returned any results for this query." })
    const st = (n, t) => ({ name: n, id: '1', time: `${p.outbound_date} ${t}` })
    return J({ trains: [{ departure_station: st('Gare A', '09:10'), arrival_station: st('Gare B', '11:00'), total_duration: 110, company: 'Rail Test', segments: [{ transport_id: 'RT 1' }], price: 88.4, booking_link: 'https://www.omio.com/x' }],
      buses: [{ departure_station: st('Car A', '09:00'), arrival_station: st('Car B', '14:00'), total_duration: 300, company: 'Car Test', segments: [{}], price: 30 }, { car_pooling: true, departure_station: st('x', '09:00'), arrival_station: st('y', '10:00'), price: 5, total_duration: 60 }], flights: [], ferries: [] })
  }
  if (p.engine === 'booking') {
    if (mode === 'nobooking') return J({}, 500)
    return J({ properties: [{ name: 'Complet', price: '€ 10', extracted_price: 10, sold_out: true }, { name: 'Hôtel Réel', type: 'Hotel', location: 'Centre', rating: 8.6, reviews: 900, price: '€ 1,076.30', extracted_price: 1076.3, taxes_and_fees: '€ 20.70', free_cancellation: true, link: 'https://www.booking.com/hotel/x.html?checkin=1' }] })
  }
  if (mode === 'nosky' && /^skyscanner_(f|h)/.test(p.engine)) return J({}, 500)
  if (p.engine === 'skyscanner_autocomplete') return J({ suggestions: [{ name: p.q, id: '27539733', type: 'city' }] })
  if (p.engine === 'skyscanner_flights') {
    const leg = (d, dep, off, arr) => ({ departure_airport: { name: 'A', id: 'CDG', time: `${d} ${dep}` }, arrival_airport: { name: 'B', id: 'ICN', time: `${plus(d, off)} ${arr}` }, duration: 700, stops: 0, days_offset: off, airlines: [{ name: 'Air Test' }], flights: [{ flight_number: 'AT9' }], layovers: [] })
    return J({ itineraries: [{ price: 990, legs: p.return_date ? [leg(p.outbound_date, '09:00', 1, '05:00'), leg(p.return_date, '12:00', 0, '18:00')] : [leg(p.outbound_date, '10:00', 0, '12:05')], booking_options: [{ agent: 'Gotogate', price: p.return_date ? 985 : 170, link: 'https://www.skyscanner.fr/g' }, { agent: 'Air France', price: p.return_date ? 990 : 172, link: 'https://www.skyscanner.fr/a' }] }] })
  }
  if (p.engine === 'airbnb') return J({ organic_results: [{ title: 'Appartement', name: 'Loft clair', extracted_price: 1300, rating: 4.9, bedrooms: 2, free_cancellation: true, link: 'https://www.airbnb.fr/rooms/1?check_in=x' }] })
  if (p.engine === 'skyscanner_hotels') return J({ properties: [{ name: 'Hotel Reel', rating: 4.2, total_rate: { extracted_lowest: 1200 }, offers: [{ partner: 'Agoda', link: 'https://www.skyscanner.fr/h', total_rate: { extracted_lowest: 1100, extracted_with_taxes_fees: 1150 } }] }] })
  if (p.engine === 'google_hotels') return J({ properties: [{ name: 'Hôtel Secours', type: 'hotel', check_in_time: '3:00 PM', check_out_time: '11:00 AM', overall_rating: 4.3, total_rate: { extracted_lowest: 400 }, link: 'https://hotel.example/x' }] })
  return J({}, 404)
}
;(async () => {
  const relay = (await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(__dirname, '..', 'relais', 'index.js'))).toString('base64'))).default
  const env = { SERPAPI_KEY: 'KEY', RELAIS_CODE: CODE, ORIGINE: ADDR }
  const ask = (p, h = {}) => relay.fetch(new Request(RELAY + p, { headers: { origin: ADDR.slice(0, -1), ...h } }), env)
  check((await ask('/offres?engine=omio')).status === 403, 'relais : refusé sans le code')
  check((await relay.fetch(new Request(RELAY + '/etat'), { SERPAPI_KEY: 'KEY' })).status === 500, 'relais : jamais ouvert à tous si le code n\'a pas été choisi')
  check((await ask('/offres?engine=google', { 'x-wayline-relais': CODE })).status === 400, 'relais : seulement les sources de voyage')
  const acc = await (await relay.fetch(new Request(RELAY + '/'), { SERPAPI_KEY: 'KEY' })).text()
  check(/✔ SERPAPI_KEY/.test(acc) && /MANQUE : RELAIS_CODE/.test(acc) && !/KEY'|: KEY\b/.test(acc), 'relais : ouvert dans un navigateur, il dit ce qui manque')
  const etat = await (await ask('/etat', { 'x-wayline-relais': CODE })).text()
  check(/247/.test(etat) && !/KEY|secret@/.test(etat), 'relais : dit les recherches restantes, ne laisse sortir ni clé ni e-mail')
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serveur.mjs'), String(PORT)], { stdio: 'ignore' })
  await new Promise((r) => setTimeout(r, 600))
  const browser = await chromium.launch()
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } })
    await ctx.route(RELAY + '/**', async (route) => { const r = route.request(), res = await relay.fetch(new Request(r.url(), { method: r.method(), headers: r.headers() }), env); await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() }) })
    const page = await ctx.newPage(), errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(ADDR); await page.waitForSelector('#app > *')
    await page.evaluate(() => { localStorage.setItem('wayline.src.niveau', 'complet'); R.open.src = true }) // tous les sites à la fois
    await page.click('[data-act="hh-add"][data-k="kid"]'); await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]')
    // Réglages : adresse, code, vrai test des trois sources
    await page.evaluate(() => { R.view = 'settings'; render() })
    await page.fill('#src-url', RELAY.replace('https://', '') + '/'); await page.fill('#src-code', 'faux'); await page.click('[data-act="src-test"]')
    await page.waitForFunction(() => /code d'accès au relais refusé/.test(document.getElementById('src-msg').textContent))
    check(true, '« Tester » : mauvais code expliqué')
    await ctx.route('https://pas-le-relais.test/**', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/html', 'access-control-allow-origin': /ouvert/.test(r.request().url()) ? '*' : 'https://autre.test' }, body: '<title>Wayline</title>' }))
    for (const u of ['https://pas-le-relais.test', 'https://pas-le-relais.test/ouvert']) { // lecture bloquée par le navigateur (le cas réel), puis page lisible
      await page.fill('#src-url', u); await page.click('[data-act="src-test"]')
      await page.waitForFunction(() => /ce n'est pas le relais/.test(document.getElementById('src-msg').textContent), null, { timeout: 8000 })
    }
    check(true, 'une autre page à l\'adresse du relais : dit clairement, au lieu de « injoignable »')
    await page.fill('#src-url', RELAY)
    await page.fill('#src-code', CODE); await page.click('[data-act="src-test"]')
    await page.waitForFunction(() => (document.getElementById('src-msg').textContent.match(/✔/g) || []).length === 6)
    check(/247 recherches restantes/.test(await page.textContent('#src-set')), '« Tester » : les 6 sites vérifiés un par un, recherches restantes affichées')
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-reglages.png', fullPage: false })
    const mk = (txt) => page.evaluate((s) => { SR.err = ''; localStorage.removeItem('wayline.ia.cache'); const p = parseTrip(s), hh = hhOf(null), t = newTrip(p, 'paris'); t.hhId = hh.id; Object.assign(t, scenarios(t, hh, S.prefs)[0].trip, { id: t.id, created: t.created, hhId: hh.id }); S.trips.push(t); save(); R.view = 'trip'; R.tripId = t.id; R.tab = 'frise'; render() }, txt)
    const run = async () => { calls = []; await page.click('[data-act="live-trip"]'); await page.waitForFunction(() => LV.busy[trip().id] === undefined && !Object.keys(LV.busy).length, null, { timeout: 30000 }) }
    const D = (n) => plus(new Date().toISOString().slice(0, 10), n), fr = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' })
    // V2.1 : plusieurs sites comparés
    await mk(`Séoul 8 nuits du ${fr(D(50))} au ${fr(D(58))}, départ Paris`); await run()
    let m = await page.evaluate(() => ({ n: pending(trip()).n, t: trip() }))
    check(m.n === 0 && ['google_flights', 'skyscanner_flights', 'booking', 'airbnb', 'skyscanner_hotels'].every((e) => calls.some((c) => c.engine === e)), 'vols et logements cherchés sur plusieurs sites à la fois')
    check(m.t.legs[0].real.opts.some((o) => o.source === 'Skyscanner' && /Vendu par Air France/.test(o.note)) && m.t.legs[0].real.opts.some((o) => o.source === 'Google Flights') && /Google Flights, Skyscanner/.test(m.t.legs[0].real.why), 'vols des deux sites côte à côte, vendeur fiable préféré à une agence à peine moins chère')
    const st = m.t.stops[0].real.opts, reel = st.filter((o) => /r[ée]el/i.test(o.name))
    check(reel.length === 1 && reel[0].total === 1097 && /aussi sur Skyscanner : 1.150 €/.test(reel[0].note) && st.some((o) => o.source === 'Airbnb' && o.total === 1300), 'même hôtel sur deux sites : une seule ligne, au meilleur prix ; Airbnb présent')
    await page.evaluate(() => { const l = trip().legs[0], n = l.real.opts.findIndex((o) => o.source === 'Skyscanner'); if (l.opt.source !== 'Skyscanner') { R.sheet = { s: 'leg', i: 0 }; render(); document.querySelector(`[data-act="live-pick-leg"][data-n="${n}"]`).click() } })
    await page.waitForFunction(() => trip().legs[1].opt.real && !Object.keys(LV.busy).length)
    check(await page.evaluate(() => trip().legs[0].opt.price + trip().legs[1].opt.price) === 990, 'aller-retour Skyscanner : retour repris du même billet, total juste')
    if (process.env.SHOT) { await page.evaluate(() => { R.sheet = { s: 'stay', i: 0 }; render() }); await page.screenshot({ path: process.env.SHOT + '-sites.png' }) }
    await page.evaluate(() => { R.sheet = null; render() })
    mode = 'nosky'; await mk(`Rome 3 nuits le ${fr(D(51))}, départ Paris`); await run(); mode = 'ok'
    check(await page.evaluate(() => pending(trip()).n === 0 && /Skyscanner : le site a répondu une erreur/.test(trip().legs[0].real.why)), 'un site en panne : les autres suffisent, et c\'est dit')
    // La suite vérifie le mode économe (un seul site par élément)
    await page.evaluate(() => localStorage.setItem('wayline.src.niveau', 'eco'))
    // Long-courrier : le cas qui échouait
    await mk(`Séoul 8 nuits du ${fr(D(40))} au ${fr(D(48))}, départ Paris`); await run()
    let r = await page.evaluate(() => ({ n: pending(trip()).n, k: knownPrice(trip()), t: trip(), e: expectedStay(trip(), 0) }))
    check(r.n === 0 && r.k.done, 'Paris → Séoul → Paris : les 3 éléments ont une vraie offre')
    check(calls.filter((c) => c.engine === 'google_flights').length === 2 && calls.some((c) => c.type === '1' && c.return_date) && calls.some((c) => c.departure_token), 'long-courrier cherché en aller-retour (2 recherches)')
    const total = r.t.legs[0].opt.price + r.t.legs[1].opt.price
    check(total === 1500 || total === 1450, `total des vols = prix de l'aller-retour, sans double compte (${total} €)`)
    check(r.t.stops[0].stay.real && r.t.stops[0].stay.from === r.e.from && r.t.stops[0].stay.nights === r.e.nights && r.t.stops[0].stay.total === 1097, 'logement cherché à la vraie date d\'arrivée, conservé, taxes comprises')
    const bk = calls.find((c) => c.engine === 'booking')
    check(bk.children === '1' && bk.children_ages && /Séoul, Corée du Sud/.test(bk.q) && !calls.some((c) => c.api_key !== 'KEY'), 'enfants, âges et pays transmis')
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-voyage.png' })
    // Même recherche refaite : mémoire
    const share = await page.evaluate(() => JSON.stringify(sharePayload(trip()))); check(!/TOK/.test(share), 'le lien de partage reste court (sans jeton)')
    // Changer d'aller relance le retour
    calls = []
    await page.evaluate(() => { const l = trip().legs[0], n = l.real.opts.findIndex((o) => o.key !== l.opt.key); R.sheet = { s: 'leg', i: 0 }; render(); document.querySelector(`[data-act="live-pick-leg"][data-n="${n}"]`).click() })
    await page.waitForFunction(() => trip().legs[1].opt.real && !Object.keys(LV.busy).length)
    check(await page.evaluate(() => [1500, 1450].includes(trip().legs[0].opt.price + trip().legs[1].opt.price)), 'autre aller choisi : retour recherché et total juste')
    await page.evaluate(() => { const t = trip(); R.sheet = null; t.stops[0].nights++; commitTrip(t) })
    check(await page.evaluate(() => !trip().legs[0].opt.real && !trip().legs[1].opt.real), 'date de retour changée : l\'aller-retour redevient « à chercher », pas de prix périmé')
    // Europe : trains et cars
    await mk(`Lyon 2 nuits puis Marseille 2 nuits le ${fr(D(30))}, départ Paris`); await run()
    r = await page.evaluate(() => ({ n: pending(trip()).n, t: trip() }))
    check(r.n === 0 && calls.filter((c) => c.engine === 'omio').length === 3 && r.t.legs.every((l) => !l.real.opts.some((o) => o.price === 5)), 'circuit en train : tout trouvé, covoiturage écarté')
    check(calls.length === 5, `au plus juste : 5 recherches pour 5 éléments (${calls.length})`)
    // Une source en panne n'arrête pas les autres
    mode = 'notrain'; await page.evaluate(() => { S.prefs.modes.avion = false }); await mk(`Lyon 2 nuits le ${fr(D(31))}, départ Paris`); await run()
    r = await page.evaluate(() => ({ p: pending(trip()), html: document.querySelector('.live-b').textContent }))
    check(r.p.legs.length === 2 && !r.p.stays.length && /Paris → Lyon : aucune offre publiée/.test(r.html), 'pas de train ce jour-là : logement trouvé quand même, raison affichée')
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-raison.png' })
    mode = 'nobooking'; await page.evaluate(() => { S.prefs.modes.avion = true }); await mk(`Lyon 2 nuits le ${fr(D(32))}, départ Paris`); await run()
    check(await page.evaluate(() => trip().stops[0].stay.name === 'Hôtel Secours' && trip().stops[0].stay.checkin === '15:00'), 'Booking.com en panne : Google Hotels prend le relais')
    for (const [m, re] of [['key', /clé SerpApi refusée/], ['quota', /épuisées/]]) {
      mode = m; await mk(`Nice 2 nuits le ${fr(D(33))}, départ Paris`); await run()
      check(re.test(await page.textContent('.live-b')) && calls.length <= 4, `${m === 'key' ? 'clé refusée' : 'quota épuisé'} : arrêt immédiat et raison affichée (${calls.length} appels)`)
    }
    mode = 'crash'; await mk(`Nice 2 nuits le ${fr(D(34))}, départ Paris`); await run()
    check(/erreur \(500\)/.test(await page.textContent('.live-b')), 'sites en panne : la recherche se termine et le dit')
    mode = 'ok'; await run()
    check(await page.evaluate(() => pending(trip()).n === 0 && !missList(trip()).length), 'relancer après une panne : tout est trouvé')
    // Toutes les villes intégrées ont un aéroport ; montants lus dans tous les formats
    check(await page.evaluate(() => Object.keys(CITIES).filter((k) => !CITIES[k].custom && !/^[A-Z]{3}(,[A-Z]{3})*$/.test(GAIR[k] || '')).join()) === '', 'un aéroport pour chacune des villes intégrées')
    check(await page.evaluate(() => [money('$1,076.30'), money('1 234,50 €'), money('1.234 €'), money('€ 88'), money('')].join('|')) === '1076.3|1234.5|1234|88|', 'montants lus dans tous les formats')
    // Clé Gemini gratuite récente : message clair, sans attente
    const g = await page.evaluate(async () => { localStorage.setItem('wayline.ia.gap', '0'); localStorage.setItem('wayline.ia.gkey', 'AIzaNEUVE'); const orig = window.fetch, t0 = Date.now(); window.fetch = async (u) => /models\?/.test(u) ? new Response('{}', { status: 500 }) : /2\.5/.test(u) ? new Response(JSON.stringify({ error: { message: 'This model models/gemini-2.5-flash is no longer available to new users.' } }), { status: 404 }) : new Response(JSON.stringify({ error: { message: 'You exceeded your current quota. Quota exceeded for metric: search_grounding, limit: 0' } }), { status: 429 }); try { await claudeWeb('trajet', 's', 'p'); return '' } catch (e) { return e.message + (Date.now() - t0 < 5000 ? ' [rapide]' : '') } finally { window.fetch = orig } })
    check(/n'autorise plus la recherche gratuite.*\[rapide\]/.test(g), 'clé Gemini sans droit de recherche : dit tout de suite, sans attente inutile')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } finally { await browser.close(); srv.kill() }
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
