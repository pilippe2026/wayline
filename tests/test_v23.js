// Wayline V2.3 – deuxième critique corrigée : node tests/test_v23.js
// Le vrai relais tourne ici, avec une mémoire partagée simulée ; SerpApi et l'API Claude sont simulés.
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const fs = require('fs'), path = require('path')
const PORT = 8823, ADDR = `http://127.0.0.1:${PORT}/`, RELAY = 'https://wayline-relais.test.workers.dev', CODE = 'code-test'
let ok = 0, ko = 0, calls = [], ia = [], price = 0, claudeStop = 'end_turn'
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
const plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const shelf = new Map()
globalThis.caches = { default: { match: async (k) => { const x = shelf.get(k.url); return x && new Response(x) }, put: async (k, r) => { shelf.set(k.url, await r.text()) } } }
globalThis.fetch = async (u, o) => {
  u = new URL(u); const p = Object.fromEntries(u.searchParams)
  if (u.hostname === 'api.anthropic.com') {
    const b = JSON.parse(o.body); ia.push({ b, h: o.headers })
    const lecture = 'stops' in b.output_config.format.schema.properties
    return J({ stop_reason: claudeStop, usage: { input_tokens: 700, output_tokens: 200 }, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(lecture ? { origin: null, stops: [{ city: 'Séville', country: 'Espagne', nights: 4 }, { city: 'Cordoue', country: 'Espagne', nights: 2 }], start: null, totalNights: 6, oneWay: false } : { conseils: ['Réservez le train en premier.', '<b>Test</b>'] }) }] })
  }
  if (u.hostname === 'www.omio.com') return new Response(`<meta content="${Buffer.from('connection_page.com.train.111111.222222').toString('base64')}">`)
  if (u.pathname === '/account.json') return J({ total_searches_left: 200, searches_per_month: 250 })
  calls.push(p)
  const fl = (d, dep, arr, pr, x) => ({ flights: [{ departure_airport: { id: 'CDG', time: `${d} ${dep}` }, arrival_airport: { id: 'FCO', time: `${d} ${arr}` }, airline: 'Air Test', flight_number: 'AT ' + pr }], layovers: [], total_duration: 125, price: pr, ...x })
  if (p.engine === 'google_flights') return J({ other_flights: p.departure_token ? [fl(p.return_date, '13:00', '15:10', 320 + price)] : [fl(p.outbound_date, '10:00', '12:05', 160 + price, { departure_token: 'T' }), fl(p.outbound_date, '16:00', '18:05', 120 + price, { departure_token: 'T2' })] })
  if (p.engine === 'omio') { const st = (n, t) => ({ name: n, time: `${p.outbound_date} ${t}` }); return J({ trains: [{ departure_station: st('Gare A', '09:10'), arrival_station: st('Gare B', '11:00'), total_duration: 110, company: 'Rail Test', segments: [{ transport_id: 'RT 1' }], price: 88 + price }], buses: [], flights: [] }) }
  if (p.engine === 'booking') return J({ properties: [{ name: 'Hôtel Réel', rating: 8.6, reviews: 900, extracted_price: 500 + price, link: 'https://www.booking.com/hotel/x.html' }, { name: 'Petit Prix', rating: 7.1, reviews: 90, extracted_price: 300 + price, link: 'https://www.booking.com/hotel/y.html' }] })
  if (p.engine === 'airbnb') return J({ organic_results: [{ name: 'Loft clair', extracted_price: 450, rating: 4.9, bedrooms: 2, link: 'https://www.airbnb.fr/rooms/1' }] })
  if (p.engine === 'skyscanner_autocomplete') return J({ suggestions: [{ name: p.q, id: '1', type: 'city' }] })
  if (p.engine === 'skyscanner_flights') return J({ itineraries: [] })
  if (p.engine === 'skyscanner_hotels') return J({ properties: [{ name: 'Hotel Sky', rating: 4.2, offers: [{ partner: 'Agoda', link: 'https://www.skyscanner.fr/h', total_rate: { extracted_lowest: 480 } }] }] })
  return J({}, 404)
}
;(async () => {
  const relay = (await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(__dirname, '..', 'relais', 'index.js'))).toString('base64'))).default
  const env = { SERPAPI_KEY: 'KEY', RELAIS_CODE: CODE, ORIGINE: ADDR }, H = { 'x-wayline-relais': CODE }
  const get = (p) => relay.fetch(new Request(RELAY + p, { headers: H }), env), post = (p, b) => relay.fetch(new Request(RELAY + p, { method: 'POST', headers: H, body: typeof b === 'string' ? b : JSON.stringify(b) }), env)
  // Relais : mémoire partagée
  const Q = '/offres?engine=booking&q=Rome&check_in_date=2027-05-01'
  await get(Q); let r = await get('/offres?check_in_date=2027-05-01&q=Rome&engine=booking')
  check(calls.length === 1 && r.headers.get('x-wayline-memoire') === 'oui' && (await r.json()).properties.length === 2, 'relais : même recherche refaite, rien de dépensé')
  await get(Q + '&frais=1'); check(calls.length === 2 && !('frais' in calls[1]), 'relais : « revérifier » interroge vraiment le site')
  await get('/offres?engine=google_hotels&q=x'); await get('/offres?engine=google_hotels&q=x')
  check(calls.length === 4 && ![...shelf.keys()].some((k) => /KEY/.test(k)), 'relais : un échec n\'est jamais gardé, la clé non plus')
  // Relais : Claude éteint, puis protégé
  check((await post('/ia', { tache: 'lecture' })).status === 404 && !ia.length, 'Claude éteint : aucun appel possible')
  env.ANTHROPIC_KEY = 'SK'; check((await post('/ia', { tache: 'lecture' })).status === 404 && !ia.length, 'Claude : une clé seule ne suffit pas à l\'allumer')
  env.IA = 'claude'
  check((await post('/ia', { tache: 'constructor' })).status === 400 && (await post('/ia', 'x'.repeat(20001))).status === 413 && (await post('/anthropic/v1/messages', { model: 'claude-opus-5-6', max_tokens: 99999 })).status === 400 && (await post('/anthropic/v1/messages', { model: 'autre', max_tokens: 10 })).status === 400 && !ia.length, 'Claude allumé : le code d\'accès ne donne pas un usage libre de la clé')
  claudeStop = 'refusal'; check((await post('/ia', { tache: 'lecture' })).status === 502, 'Claude : réponse refusée ou coupée, erreur propre'); claudeStop = 'end_turn'
  delete env.IA; ia = []
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serveur.mjs'), String(PORT)], { stdio: 'ignore' })
  await new Promise((s) => setTimeout(s, 600))
  const browser = await chromium.launch()
  try {
    const open = async (hash) => {
      const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', acceptDownloads: true })
      await ctx.route(RELAY + '/**', async (route) => { const q = route.request(), s = await relay.fetch(new Request(q.url(), { method: q.method(), headers: q.headers(), body: q.postData() || undefined }), env); await route.fulfill({ status: s.status, headers: Object.fromEntries(s.headers), body: await s.text() }) })
      await ctx.route('https://geocoding-api.open-meteo.com/**', (x) => x.fulfill({ status: 200, body: '{}' }))
      const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(ADDR + (hash || '')); await page.waitForSelector('#app > *'); return page
    }
    const errors = [], page = await open(), shot = (n) => process.env.SHOT && page.screenshot({ path: process.env.SHOT + '-' + n + '.png', fullPage: true })
    await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]')
    // Phrases
    const T = await page.evaluate(() => ({ b: parseTrip('Rome 4 jours budget 800 euros').budget, d: parseTrip('Rome du 12/05 au 18/05').start.slice(5), v: new Date(parseTrip('Londres vendredi prochain 3 jours').start + 'T00:00:00Z').getUTCDay(), g: parseTrip('Rome 4 jours').dateGuessed, all: IDEAS.every((x) => x.circuits.every((c) => c.every((k) => CITIES[k]))), no: ['Rome 4 jours en mai', 'Marseille en mars', 'Mexico puis Cancun', 'Montréal'].map((s) => ideaOf(s)).filter(Boolean).length }))
    check(T.b && T.b.v === 800 && T.d === '05-12' && T.v === 5 && T.g, 'budget, 12/05 et « vendredi prochain » lus dans la phrase')
    check(T.all && !T.no, 'idées d\'itinéraires : villes toutes connues, jamais proposées à tort')
    await page.fill('#describe', 'Deux semaines en Italie en juin, départ Lyon'); await page.waitForSelector('[data-act="idea"]'); await shot('idees')
    await page.click('[data-act="idea"]')
    const d = await page.evaluate(() => ({ t: R.draft, p: parseTrip(R.draft) }))
    check(/^Rome, Florence puis Venise/.test(d.t) && !/Italie/.test(d.t) && d.p.stops.join() === 'rome,florence,venise' && d.p.origin === 'lyon' && d.p.start.slice(5, 7) === '06', `« Italie » : itinéraire en un geste (${d.t})`)
    // Invitation reçue sur un appareil neuf
    await page.evaluate(([u, c]) => { LS.set(SRK.url, u); LS.set(SRK.code, c) }, [RELAY, CODE])
    const link = await page.evaluate(() => inviteUrl()), guest = await open('#' + link.split('#')[1])
    check(await guest.evaluate(() => !srcReady() && !/invitation/.test(location.href)) && /wayline-relais\.test\.workers\.dev/.test(await guest.textContent('.sheet')), 'invitation : rien d\'activé sans accord, serveur nommé, code retiré de l\'adresse')
    if (process.env.SHOT) await guest.screenshot({ path: process.env.SHOT + '-invite.png' })
    await guest.click('[data-act="invite-ok"]')
    check(await guest.evaluate(() => srcReady() && SR.cap === 40), 'invitation acceptée : vraies offres actives, part limitée')
    const bad = await open('#invitation=abc'); check(await bad.evaluate(() => !srcReady()), 'invitation abîmée : ignorée')
    // Date devinée : aucune recherche
    calls = []; await page.fill('#describe', 'Rome 3 jours'); await page.click('[data-act="create"]'); await page.waitForSelector('[data-act="date-ok"]')
    await page.waitForTimeout(300); check(!calls.length, 'sans date donnée : aucune recherche dépensée, la date est demandée')
    // Voyage complet, niveau Malin
    const settle = () => page.waitForFunction(() => !Object.keys(LV.busy).length, null, { timeout: 30000 })
    await page.evaluate(() => { R.view = 'home'; R.draft = 'Rome, Florence puis Venise, 10 jours en mai, départ Paris'; render() }); await page.click('[data-act="create"]')
    await page.waitForFunction(() => R.view === 'trip' && trip().stops.length === 3 && !Object.keys(LV.busy).length && trip().stops[2].stay.real, null, { timeout: 30000 })
    const ids = calls.filter((c) => /autocomplete/.test(c.engine)).length, n = calls.length - ids; check(n <= 12 && ids <= 1, `voyage de 3 villes : ${n} recherches (21 avant), plus ${ids} pour identifier une ville la première fois`)
    const st = () => page.evaluate(() => ({ p: pending(trip()).n, w: trip().stops.map((s) => s.nights).join() })), s0 = await st()
    check(s0.p === 0, 'toutes les offres trouvées'); await shot('voyage')
    calls = []; await page.evaluate(() => { const t = trip(); t.stops[1].nights++; commitTrip(t) }); await settle()
    await page.evaluate(() => { const t = trip(); t.stops[1].nights--; commitTrip(t) }); await settle()
    const s1 = await st(); check(s1.p === 0 && s1.w === s0.w, 'une nuit ajoutée puis retirée : toutes les vraies offres reviennent')
    calls = []; await page.evaluate(() => { R.tab = 'scenarios'; render() }); await shot('scenarios')
    check(await page.evaluate(() => { const s = scenarios(trip(), hhOf(trip()), S.prefs), id = (x) => x.trip.legs.map((l) => l.opt.key).join() + x.trip.stops.map((y) => y.stay.name).join(); return new Set(s.map(id)).size === document.querySelectorAll('.cards .card').length }), 'deux scénarios identiques sont réunis, pas présentés comme un choix')
    const other = await page.$('[data-act="choose"]')
    if (other) { await other.click(); await settle(); check((await st()).p === 0 && !calls.length, 'autre scénario choisi : composé d\'offres réelles, sans nouvelle recherche')
      await page.click('#toast [data-undo]'); check((await st()).w === s0.w, 'bouton « Annuler » : le voyage d\'avant revient') } else check(false, 'un autre scénario est proposé')
    // Revérifier
    price = 40; calls = []; await page.evaluate(() => { R.sheet = { s: 'stay', i: 0 }; render() }); await shot('logement'); await page.evaluate(() => { R.sheet = null; R.tab = 'panier'; render() }); await shot('reserver')
    const before = await page.evaluate(() => trip().stops[0].stay.total), src = await page.evaluate(() => trip().stops[0].stay.source)
    await page.click('[data-act="recheck"][data-kind="stay"][data-i="0"]'); await settle(); const after = await page.evaluate(() => trip().stops[0].stay.total)
    check(calls.length === 1 && after === before + (src === 'Booking.com' ? 40 : 0), 'revérifier un prix : une seule recherche, le nouveau montant s\'affiche'); price = 0
    // Réservation et calendrier
    await page.evaluate(() => { const s = trip().stops[0].stay; s.booked = true; s.ref = 'ABC123'; s.addr = 'Via Roma 1; Rome'; save(); R.sheet = null; R.tab = 'jour'; render() }); await shot('jour')
    check(/ABC123/.test(await page.textContent('#app')), 'jour J : numéro de réservation affiché')
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="ics"]')]), ics = fs.readFileSync(await dl.path(), 'utf8')
    check((ics.match(/BEGIN:VEVENT/g) || []).length === 7 && /ABC123/.test(ics) && /Via Roma 1\\; Rome/.test(ics) && ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75) && !/undefined|NaN/.test(ics), 'calendrier : 4 trajets et 3 logements, fichier conforme')
    check(!/ABC123/.test(await page.evaluate(() => JSON.stringify(sharePayload(trip())))), 'lien de partage : sans numéro de réservation')
    // Claude : invisible, puis allumé par le relais seul
    check(!(await page.evaluate(() => { R.tab = 'scenarios'; render(); return !!document.querySelector('[data-act="advice"]') })) && !ia.length, 'bêta : aucun bouton Claude, aucun appel')
    env.IA = 'claude'; await page.evaluate(() => srcState()); await page.waitForSelector('[data-act="advice"]')
    await page.click('[data-act="advice"]'); await page.waitForSelector('.advice li'); await shot('conseil')
    const q = ia[0], sent = JSON.stringify(q.b.messages)
    check(q.b.model === 'claude-opus-5-6' && q.b.output_config.format.type === 'json_schema' && !('thinking' in q.b) && !/ABC123|Via Roma/.test(sent) && /Hôtel/.test(sent) && !(await page.$('.advice li b')), 'Claude allumé : conseil affiché, ni réservation ni adresse envoyées')
    const who = await page.evaluate(() => S.households.flatMap((h) => (h.members || []).map((m) => m.name)).filter((x) => x && x.length > 2)); check(!who.some((x) => sent.includes(x)), 'Claude : aucun prénom envoyé')
    await page.evaluate(() => { R.view = 'home'; R.draft = 'on veut voir le sud de l\'Andalousie tranquillement en avril'; render() }); await page.click('[data-act="create"]')
    await page.waitForFunction(() => R.view === 'trip' && trip().stops[0].city === 'seville'); check(await page.evaluate(() => trip().stops.map((s) => s.city + s.nights).join()) === 'seville4,cordoue2', 'Claude allumé : demande libre comprise')
    await settle(); await page.evaluate(() => { R.view = 'settings'; render() }); await shot('reglages')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } finally { await browser.close(); srv.kill() }
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
