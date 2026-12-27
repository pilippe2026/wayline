// Wayline V2.4 – foyers multiples, départ de n'importe quelle ville, porte à porte : node tests/test_v24.js
// Le vrai relais tourne ici ; SerpApi (dont Google Maps) et la recherche de villes sont simulés.
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const fs = require('fs'), path = require('path')
const PORT = 8824, ADDR = `http://127.0.0.1:${PORT}/`, RELAY = 'https://wayline-relais.test.workers.dev', CODE = 'code-test'
let ok = 0, ko = 0, calls = [], maps = 'ok'
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
globalThis.fetch = async (u) => {
  u = new URL(u); const p = Object.fromEntries(u.searchParams)
  if (u.pathname === '/account.json') return J({ total_searches_left: 200, searches_per_month: 250 })
  calls.push(p)
  if (p.engine === 'google_maps_directions') return maps === 'vide' ? J({ directions: [] }) : J({ // forme de la documentation SerpApi
    directions: [{ travel_mode: 'Driving', via: 'A1', distance: 31000, duration: 2400, trips: [] },
      { travel_mode: 'Transit', via: 'toutes les 10 min', start_time: '7:10 AM', end_time: '8:05 AM', distance: 30000, duration: 3300, cost: 13, currency: 'EUR', trips: [{ travel_mode: 'Walking', title: 'Marche', duration: 300 }, { travel_mode: 'Transit', title: 'RER <B>', start_stop: { name: 'Châtelet', time: '7:15 AM' }, end_stop: { name: 'Aéroport CDG 2' }, service_run_by: { name: 'RATP' } }] }],
    durations: [{ travel_mode: 'Driving', duration: 2400 }, { travel_mode: 'Transit', duration: 3300 }, { travel_mode: 'Walking', duration: 21000 }] })
  if (p.engine === 'google_flights') return J({ other_flights: [{ flights: [{ departure_airport: { name: 'Aéroport de Paris-Charles de Gaulle', id: 'CDG', time: `${p.outbound_date} 10:00` }, arrival_airport: { name: 'Fiumicino', id: 'FCO', time: `${p.outbound_date} 12:05` }, airline: 'Air Test', flight_number: 'AT 1' }], layovers: [], total_duration: 125, price: 120 }] })
  if (p.engine === 'booking') return J({ properties: [{ name: 'Hôtel Réel', rating: 8.6, reviews: 900, extracted_price: 500, link: 'https://www.booking.com/hotel/x.html' }] })
  if (p.engine === 'airbnb') return J({ organic_results: [] })
  return J({}, 404)
}
const VILLES = {
  chartres: [{ name: 'Chartres', latitude: 48.4469, longitude: 1.4892, country_code: 'FR', admin1: 'Centre-Val de Loire', admin2: 'Eure-et-Loir', timezone: 'Europe/Paris', feature_code: 'PPLA2' }],
  springfield: [['Illinois', 39.8, -89.64], ['Missouri', 37.21, -93.29]].map(([admin1, latitude, longitude]) => ({ name: 'Springfield', latitude, longitude, country_code: 'US', admin1, timezone: 'America/Chicago', feature_code: 'PPL' })),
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
    await ctx.route('https://geocoding-api.open-meteo.com/**', (x) => { const n = new URL(x.request().url()).searchParams.get('name').toLowerCase(); return x.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: (Object.entries(VILLES).find(([k]) => k.startsWith(n)) || [])[1] }) }) })
    const page = await ctx.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', (e) => errors.push(e.message))
    const shot = (n, full) => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}-${n}.png`, fullPage: !!full })
    await page.goto(ADDR); await page.waitForSelector('#app > *')
    // Première ouverture : ville de départ hors liste
    await page.click('[data-act="hh-add"][data-k="kid"]')
    await page.fill('#hh-home', 'Chartres'); await page.click('.cp-list button:has-text("Centre-Val de Loire"), .cp-list button:has-text("Eure-et-Loir")')
    check(await page.inputValue('#hh-home') === 'Chartres', 'ville de départ choisie dès la première ouverture, hors liste'); await shot('accueil', true)
    await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]')
    const near = await page.evaluate(() => { const k = homeOf(hhOf(null)); return { k, a: airportsNear(CITIES[k]).map((x) => x.id), n: AIR.size, ap: CITIES[k].ap } })
    check(near.a.includes('ORY') && near.a.includes('CDG') && near.n > 3000, `aéroports les plus proches de Chartres : ${near.a.join(', ')}`)
    // Homonymes
    await page.evaluate(() => openSheet('origin')); await page.fill('#draft-origin', 'Springfield'); await page.waitForSelector('.cp-list button:nth-of-type(2)'); await shot('homonymes')
    const two = await page.evaluate(() => { const a = R.cp.list.filter((x) => x.res).map((x) => geoCity(x.res)); return [new Set(a).size, a.map((k) => CITIES[k].lat)] })
    check(two[0] === 2 && two[1][0] !== two[1][1], 'deux villes du même nom restent distinctes, avec leur région')
    // Phrase : départ sans virgule
    const cand = await page.evaluate(() => ['Rome 4 jours en mai départ Mimizan', 'Lisbonne au départ de Aix en Provence en juin', 'départ La Bourboule pour Rome 3 jours', 'Rome 3 jours départ Paris'].map((x) => candidates(x).join()).join('|')); check(cand === 'mimizan|aix en provence|la bourboule|', 'ville de départ comprise dans la phrase, même inconnue et sans virgule (' + cand + ')')
    // Foyers : versions
    await page.evaluate(() => { R.sheet = null; render() }); await page.click('.hero .hh-pill'); await shot('foyers')
    await page.click('[data-act="hh-ver"][data-k="nokids"]'); await page.click('[data-act="hh-save"]')
    check(await page.evaluate(() => S.households.length === 2 && hhOf(null).name === 'Sans les enfants' && hhOf(null).children.length === 0 && homeOf(hhOf(null)).startsWith('x-chartres') && S.households[0].children.length === 1), '« Sans les enfants » créé en un geste, le foyer d\'origine est intact')
    await page.click('.hero .hh-pill'); await page.click('[data-act="hh-ver"][data-k="friends"]')
    await page.fill('#hh-home', 'Lyon'); await page.click('.cp-list button >> nth=0'); await page.click('[data-act="hh-save"]')
    await page.click('.hero .hh-pill'); await page.click('.hh-row >> nth=0 >> .hh-main')
    check(await page.evaluate(() => hhOf(null).name === 'Ma famille' && homeOf(S.households[2]) === 'lyon'), 'un foyer peut partir d\'une autre ville ; retour au premier en un geste')
    check(await page.evaluate(() => [draftHh('Rome entre amis 4 jours').name, draftHh('Rome 4 jours').name].join()) === 'Entre amis,Ma famille', 'foyer cité dans la phrase : choisi d\'office')
    // Voyage depuis Chartres
    await page.fill('#describe', 'Rome 3 jours le 12 mai'); await page.waitForSelector('.pchip:has-text("depuis Chartres")'); await shot('phrase', true)
    await page.click('[data-act="create"]'); await page.waitForFunction(() => R.view === 'trip')
    await page.evaluate(() => { const t = trip(); t.legs.forEach((l, i) => { l.opt = legOptions(l.from, l.to, l.date, hhOf(t)).find((o) => o.mode === 'avion') }); R.tab = 'frise'; commitTrip(t) })
    const est = await page.evaluate(() => { const p = doorPlan(trip(), 0), q = doorPlan(trip(), 1); return { from: p.a.from.n, to: p.a.to.q, km: p.a.sel.km, ok: p.leave < p.a.at && p.arrive > p.b.at, back: q.b.to.n, sum: totals(trip()).travel === p.total + q.total, html: document.querySelector('.doors').textContent } })
    check(est.from === 'Centre de Chartres' && est.km > 60 && est.ok && est.back === 'Centre de Chartres' && est.sum, `liaisons comptées sans aucune recherche (Chartres → ${est.to}, ${est.km} km)`)
    check(/≈/.test(est.html) && !/€/.test(est.html), 'durées estimées marquées ≈, aucun prix inventé'); await shot('frise', true)
    check(await page.evaluate(() => { const t = clone(trip()), x = checkTrip(t, hhOf(t), S.prefs, []).find((y) => y.key.startsWith('doorearly-0')); if (!x) return false; const d = t.legs[0].opt.dep; x.fixes[0].run(t); return t.legs[0].opt.dep > d && !checkTrip(t, hhOf(t), S.prefs, []).some((y) => y.key.startsWith('doorearly-0')) }), 'départ en pleine nuit signalé, vol plus tardif proposé')
    // Foyer d'un voyage
    await page.click('.t-sum .hh-pill'); await page.click('.hh-row:has-text("Entre amis") .hh-main')
    check(await page.evaluate(() => trip().origin === 'lyon' && hhOf(trip()).name === 'Entre amis' && hhOf(null).name === 'Ma famille'), 'foyer changé pour ce voyage seul : le départ suit')
    await page.click('#toast [data-undo]'); check(await page.evaluate(() => trip().origin.startsWith('x-chartres')), '« Annuler » rend le foyer et le départ d\'avant')
    await page.click('.t-sum .hh-pill'); await page.click('.hh-row.on [data-s="hh-edit"]'); await page.click('[data-act="hh-add"][data-k="adult"]'); await shot('version'); await page.click('[data-act="hh-save-as"]')
    check(await page.evaluate(() => hhOf(trip()).adults === 3 && /Rome/.test(hhOf(trip()).name) && S.households[0].adults === 2 && !document.querySelector('.sheet')), 'modification gardée pour ce voyage seulement')
    // Vraies liaisons
    await page.evaluate(([u, c]) => { LS.set(SRK.url, u); LS.set(SRK.code, c); const h = hhOf(trip()); h.addr = '5 rue du Test'; save() }, [RELAY, CODE])
    await page.evaluate(() => { trip().origin = 'paris'; hhOf(trip()).home = 'paris'; trip().hhId = hhOf(trip()).id; commitTrip(trip()) })
    const settle = () => page.waitForFunction(() => !Object.keys(LV.busy).length, null, { timeout: 20000 })
    await page.evaluate(() => searchTrip(trip().id)); await settle(); check(!calls.some((c) => c.engine === 'google_maps_directions'), 'la recherche des offres ne dépense rien pour les liaisons')
    calls = []; await page.evaluate(() => openSheet('leg', { i: 0 })); await page.click('.sheet [data-act="door-search"]'); await settle()
    const mc = calls.filter((c) => c.engine === 'google_maps_directions')
    check(mc.length === 2 && calls.length === 2 && /5 rue du Test, Paris/.test(mc.map((c) => c.start_addr).join()) && mc.some((c) => /\(CDG\)/.test(c.end_addr) && /^arrive_by:\d+$/.test(c.time)) && mc.some((c) => /Hôtel Réel, Rome/.test(c.end_addr) && /^depart_at:/.test(c.time)), 'deux recherches : domicile → aéroport (heure d\'arrivée), aéroport → hôtel (heure de départ)')
    const r = await page.evaluate(() => { const p = doorPlan(trip(), 0); return { w: p.a.opts.map((o) => o.way + o.min).join(), leave: p.leave, sel: p.a.sel.way, html: document.querySelector('.door').innerHTML, txt: document.querySelector('.door').textContent } })
    check(r.w === 'transit55,taxi40,auto50' && r.sel === 'transit' && r.leave === 600 - 120 - 55, 'transports, taxi et voiture comparés ; heure de départ juste (07:05)')
    check(/RER &lt;B&gt;/.test(r.html) && /13,00\s€ par adulte/.test(r.txt) && /toutes les 10 min/.test(r.txt) && /Partez à 07:05/.test(r.txt), 'ligne, tarif publié et fréquence affichés, texte du site neutralisé'); await shot('porte')
    if (process.env.SHOT) { await page.evaluate(() => { document.querySelector('.sheet').scrollTop = 520 }); await shot('porte2') }
    await page.click('.d-move >> nth=0 >> [data-key="taxi"]'); check(await page.evaluate(() => doorPlan(trip(), 0).leave) === 440, 'taxi choisi d\'un geste : départ à 07:20')
    calls = []; await page.evaluate(() => { const t = trip(); t.start = addDays(t.start, 1); commitTrip(t); t.start = addDays(t.start, -1); commitTrip(t) })
    check(await page.evaluate(() => !!doorPlan(trip(), 0).a.real) && !calls.length, 'date changée puis remise : les liaisons trouvées reviennent')
    const share = await page.evaluate(() => JSON.stringify(sharePayload(trip()))); check(!/rue du Test|"tr"/.test(share), 'lien de partage : jamais l\'adresse')
    check(!/rue du Test/.test(await page.evaluate(() => JSON.stringify(trip()))), 'l\'adresse n\'est pas recopiée dans le voyage')
    // Accueil fermé à l'arrivée réelle, puis panne
    const late = await page.evaluate(() => { const t = clone(trip()), s = t.stops[0].stay; s.untilKnown = true; s.until = '12:45'; return checkTrip(t, hhOf(t), S.prefs, []).filter((x) => x.key.startsWith('doorlate')).map((x) => x.title).join() })
    check(/accueil fermé à 12 h 45/.test(late), `alerte sur l'arrivée réelle au logement (${late})`)
    maps = 'vide'; await page.evaluate(() => { LS.del('wayline.ia.cache'); openSheet('leg', { i: 1 }) }); await page.click('.sheet [data-act="door-search"]'); await settle()
    check(/ne connaît pas de liaison/.test(await page.textContent('.door')) && await page.evaluate(() => doorPlan(trip(), 1).a.opts.length > 1), 'aucune réponse : dit clairement, l\'estimation reste')
    // Jour J, calendrier, réglages
    await page.evaluate(() => { R.sheet = null; R.tab = 'jour'; R.dayIdx = 0; render() }); await shot('jour', true)
    check(/Partez à 07:20/.test(await page.textContent('.d-day')) && await page.evaluate(() => /Partez à 07:20/.test(tripIcs(trip()).replace(/\r\n /g, ''))), 'Jour J et calendrier : heure de départ de chez vous')
    await page.evaluate(() => { R.sheet = { s: 'trip-set' }; render() }); await page.fill('#trip-origin', 'Séoul'); await page.click('.cp-list button >> nth=0')
    check(await page.evaluate(() => trip().origin === 'seoul' && doorPlan(trip(), 0).a.to.q === 'ICN airport' && !/undefined|NaN/.test(document.querySelector('#app').innerHTML)), 'départ de Séoul : aéroport et liaisons suivent')
    await page.evaluate(() => { R.sheet = null; R.view = 'settings'; render() }); await shot('reglages')
    check(await page.evaluate(() => { const bad = []; for (const k of Object.keys(CITIES)) for (const m of ['avion', 'train']) { const p = hubPlace({ mode: m }, k, m === 'avion' ? CITIES[k].ap : CITIES[k].st); if (/undefined|\?|NaN/.test(p.n + p.q) || (m === 'avion' && (p.lat == null || kmOf(p, CITIES[k]) > 320))) bad.push(k + ':' + p.n) } return bad.join() }) === '', 'chaque ville intégrée a un aéroport situé, à une distance plausible')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } finally { await browser.close(); srv.kill() }
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
