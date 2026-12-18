// Wayline V1.8 – limite de l'offre gratuite Gemini (« trop de recherches d'un coup ») : node tests/test_v18.js
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')
const PORT = 8798, ADDR = `http://127.0.0.1:${PORT}/`
let ok = 0, ko = 0
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
let posts = 0, prompts = []
const reply = (route, obj) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] }, finishReason: 'STOP' }], usageMetadata: {} }) })
function fakeGemini(route) {
  const r = route.request()
  if (r.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-2.5-flash-lite', supportedGenerationMethods: ['generateContent'] }] }) })
  posts++
  const prompt = JSON.parse(r.postData()).contents[0].parts[0].text; prompts.push(prompt)
  // Premier appel : la limite par minute de l'offre gratuite, avec le délai indiqué par Google.
  if (posts === 1) return route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: { code: 429, message: 'You exceeded your current quota. Quota exceeded for metric: generate_content_free_tier_requests, limit: 10 per minute.', details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier' }] }, { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '3s' }] } }) })
  const legs = [...prompt.matchAll(/- (L\d+) :/g)].map((m) => ({ id: m[1], offers: [{ mode: 'avion', operator: 'Air Test', name: 'AT1', dep: '10:00', arr: '06:00', arrDayOffset: 1, durationMin: 720, changes: 0, price: 2400, cancellable: true, url: 'https://www.skyscanner.fr/transport/vols/pari/sela/261229/', source: 'Skyscanner' }], why: 'x' }))
  const stays = [...prompt.matchAll(/- (S\d+) :/g)].map((m) => ({ id: m[1], offers: [{ name: 'Hôtel Test Séoul', type: 'hôtel', neighborhood: 'Myeongdong', priceTotal: 1300, rooms: 2, checkin: '15:00', checkinUntil: '24:00', checkout: '11:00', cancellable: true, url: 'https://www.booking.com/hotel/kr/test.html', source: 'Booking.com' }], why: 'y' }))
  return reply(route, { legs, stays })
}
;(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serveur.mjs'), String(PORT)], { stdio: 'ignore' })
  await new Promise((r) => setTimeout(r, 600))
  const browser = await chromium.launch()
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block' })
    await ctx.addInitScript(() => { localStorage.setItem('wayline.ia.gap', '0'); localStorage.setItem('wayline.ia.provider', 'gemini'); localStorage.setItem('wayline.ia.gkey', 'AIzaTEST0000000'); localStorage.setItem('wayline.ia.auto', '0') })
    await ctx.route('https://generativelanguage.googleapis.com/**', fakeGemini)
    const page = await ctx.newPage(), errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(ADDR); await page.waitForSelector('#app > *')
    await page.click('[data-act="hh-add"][data-k="kid"]'); await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]')
    await page.evaluate(() => { const p = parseTrip('Séoul 8 nuits du 29 décembre au 6 janvier, départ Paris'); const hh = hhOf(null), t = newTrip(p, 'paris'); t.hhId = hh.id; Object.assign(t, scenarios(t, hh, S.prefs)[0].trip, { id: t.id, created: t.created, hhId: hh.id }); S.trips.push(t); save(); R.view = 'trip'; R.tripId = t.id; R.tab = 'frise'; render() })
    posts = 0
    const n0 = await page.evaluate(() => pending(trip()).n)
    await page.click('[data-act="live-trip"]')
    await page.waitForSelector('#live-pause', { timeout: 8000 })
    check(/Pause demandée par Google/.test(await page.textContent('.live-b')), 'limite gratuite : pause annoncée avec un compte à rebours, pas une erreur')
    await page.waitForFunction(() => !LV.busy[trip().id], null, { timeout: 30000 })
    const res = await page.evaluate(() => ({ n: pending(trip()).n, k: knownPrice(trip()) }))
    check(n0 === 3 && res.n === 0 && res.k.done, `les ${n0} éléments ont une vraie offre après la reprise automatique`)
    check(posts === 2, `une seule recherche groupée pour tout le voyage (+ la tentative refusée) : ${posts} appels`)
    check(/- L0 :/.test(prompts[1]) && /- S0 :/.test(prompts[1]) && /- L1 :/.test(prompts[1]), 'la recherche groupée demande trajets et logement ensemble')
    check(/\d[\d\u00a0\u202f ]*€/.test(await page.textContent('.kpis')) && !/À chercher/.test(await page.textContent('.kpis')), 'le total affiche le vrai prix')
    // Deuxième clic pendant une recherche : pas de doublon
    const dup = await page.evaluate(async () => { const t = trip(); t.legs.forEach((l) => l.opt && delete l.opt.real); save(); LV.busy[t.id] = 1; const before = window.__n || 0; await searchTrip(t.id); return !!LV.busy[t.id] })
    check(dup, 'un deuxième « Chercher » pendant une recherche ne relance pas tout')
    // Quota du jour : on passe au modèle suivant au lieu d'attendre
    const dayCase = await page.evaluate(async () => { const r = await (async () => { const orig = window.fetch; window.fetch = async () => new Response(JSON.stringify({ error: { message: 'Quota exceeded for metric generate_content_free_tier_requests, limit: 250 per day', details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }), { status: 429 }); try { return await geminiCall('gemini-2.5-flash', 'test', 's', 'p') } finally { window.fetch = orig } })(); return r })
    check(dayCase.next && !dayCase.wait && /jour/.test(dayCase.err), 'quota du jour atteint : modèle suivant, message clair')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } finally { await browser.close(); srv.kill() }
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})()
