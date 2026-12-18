// Wayline V1.9 – recherches plus rapides : node tests/test_v19.js
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')
const PORT = 8799, ADDR = `http://127.0.0.1:${PORT}/`
let ok = 0, ko = 0
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
const bodies = []
const reply = (route, obj) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] }, finishReason: 'STOP' }], usageMetadata: {} }) })
function fakeGemini(route) {
  const r = route.request()
  if (r.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-2.5-flash-lite', supportedGenerationMethods: ['generateContent'] }] }) })
  const body = JSON.parse(r.postData()), prompt = body.contents[0].parts[0].text; bodies.push({ url: r.url(), body, prompt })
  if (/^Aujourd/.test(prompt)) return reply(route, { origin: 'Paris', stops: [{ city: 'Lyon', nights: 3 }], start: '2027-04-17', totalNights: null, oneWay: false })
  const legs = [...prompt.matchAll(/- (L\d+) :/g)].map((m) => ({ id: m[1], offers: [{ mode: 'train', operator: 'SNCF', name: 'TGV', dep: '09:00', arr: '11:00', price: 120, cancellable: true, url: 'https://www.sncf-connect.com/app/home/search?x=1', source: 'SNCF Connect' }] }))
  const stays = [...prompt.matchAll(/- (S\d+) :/g)].map((m) => ({ id: m[1], offers: [{ name: 'Hôtel Test', type: 'hôtel', neighborhood: 'Presqu\'île', priceTotal: 300, url: 'https://www.booking.com/hotel/fr/test.html', source: 'Booking.com' }] }))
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
    check(await page.evaluate(() => VERSION) >= '1.9', 'VERSION >= 1.9')
    await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]')
    // 1. Phrase claire : pas d'appel à l'IA, création immédiate
    await page.fill('#describe', 'Lyon 3 nuits du 12 au 15 juin, départ Paris')
    const t0 = Date.now(); await page.click('[data-act="create"]'); await page.waitForSelector('.tripv')
    check(!bodies.some((b) => /^Aujourd/.test(b.prompt)), 'phrase claire : pas de relecture par l\'IA')
    check(Date.now() - t0 < 3000, `voyage ouvert tout de suite (${Date.now() - t0} ms)`)
    // Phrase ambiguë : relue par l'IA
    await page.click('[data-act="home"]'); await page.fill('#describe', 'Lyon pendant les vacances de printemps zone C')
    await page.click('[data-act="create"]'); await page.waitForSelector('.tripv')
    check(bodies.some((b) => /^Aujourd/.test(b.prompt)), 'phrase ambiguë (vacances, zone) : relue par l\'IA')
    // 2. Pas de réflexion avec Gemini 2.5 Flash
    bodies.length = 0
    await page.click('[data-act="live-trip"]'); await page.waitForFunction(() => !LV.busy[trip().id], null, { timeout: 20000 })
    const b = bodies.find((x) => /- L0 :/.test(x.prompt))
    check(b && /gemini-2\.5-flash/.test(b.url) && b.body.generationConfig && b.body.generationConfig.thinkingConfig.thinkingBudget === 0, 'recherche sans « réflexion » (thinkingBudget 0)')
    check(await page.evaluate(() => pending(trip()).n) === 0, 'vraies offres appliquées')
    // 3. Mémoire 6 h : même recherche = aucun nouvel appel
    const n1 = bodies.length
    await page.evaluate(() => { const t = trip(); t.legs.forEach((l) => l.opt && delete l.opt.real); t.stops.forEach((s) => delete s.stay.real); save() })
    await page.evaluate(() => searchTrip(trip().id)); await page.waitForFunction(() => !LV.busy[trip().id])
    check(bodies.length === n1 && await page.evaluate(() => pending(trip()).n) === 0, 'même recherche dans les 6 h : réponse immédiate, aucun appel')
    // « Relancer » : recherche neuve
    await page.evaluate(() => openSheet('leg', { i: 0 })); await page.waitForSelector('[data-act="live-leg"]')
    await page.click('[data-act="live-leg"]'); await page.waitForFunction(() => !Object.keys(LV.busy).length)
    check(bodies.length === n1 + 1, '« Relancer » fait une vraie nouvelle recherche')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } finally { await browser.close(); srv.kill() }
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})()
