// Wayline V1.5 – recherches réelles avec Google Gemini (bêta) : node tests/test_v15.js
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')
const PORT = 8794, ADDR = `http://127.0.0.1:${PORT}/`
let ok = 0, ko = 0
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
const calls = []
let billing = true
function fakeGemini(route) {
  const req = route.request(), body = JSON.parse(req.postData() || '{}'), prompt = body.contents[0].parts[0].text
  calls.push({ url: req.url(), h: req.headers(), body })
  if (!billing && !/gemini-2\.5/.test(req.url())) return route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Quota exceeded: google search grounding is not available in the free tier for this model' } }) })
  const reply = (obj) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: '```json\n' + JSON.stringify(obj) + '\n```' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 4000, candidatesTokenCount: 800 } }) })
  if (/sans faire de recherche/.test(prompt)) return reply({ ok: true })
  if (/^Trajet/.test(prompt)) return reply({ why: 'Direct.', offers: [{ mode: 'train', operator: 'Italo', name: 'Italo 9915', dep: '10:20', arr: '11:56', durationMin: 96, changes: 0, price: 96, cancellable: true, url: 'https://www.italotreno.com/x', source: 'Italo' }] })
  return reply({ why: 'Central.', offers: [{ name: 'Hotel Centrale', type: 'hôtel', neighborhood: 'Centre', priceTotal: 500, rooms: 2, cancellable: true, url: 'https://www.booking.com/x', source: 'Booking.com' }] })
}
;(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serveur.mjs'), String(PORT)], { stdio: 'ignore' })
  await new Promise((r) => setTimeout(r, 600))
  const browser = await chromium.launch()
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block' })
    await ctx.route('https://generativelanguage.googleapis.com/**', fakeGemini)
    await ctx.route('https://relais.test/**', fakeGemini)
    const page = await ctx.newPage(), errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(ADDR); await page.waitForSelector('#app > *')
    check(await page.evaluate(() => VERSION) >= '1.5', 'VERSION >= 1.5')
    await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]'); await page.click('[data-act="demo"]')
    await page.click('[data-act="live-trip"]')
    check(/Google Gemini/.test(await page.textContent('#lv-set .seg .on')), 'Gemini sélectionné par défaut')
    await page.fill('#lv-gkey', 'AIzaTEST')
    billing = false // clé gratuite, comme ScaniBook
    await page.click('[data-act="live-test"]')
    await page.waitForFunction(() => /opérationnelles \(Gemini\)/.test(document.getElementById('lv-msg')?.textContent || ''))
    const c = calls[calls.length - 1]
    check(/models\/gemini-2\.5-flash:generateContent$/.test(c.url) && c.h['x-goog-api-key'] === 'AIzaTEST', 'clé gratuite : Gemini 2.5 Flash par défaut, clé envoyée seulement à Google')
    await page.selectOption('#lv-model', 'gemini-3.5-flash-lite'); await page.$eval('#lv-model', (e) => e.dispatchEvent(new Event('change', { bubbles: true })))
    await page.click('[data-act="live-test"]')
    await page.waitForFunction(() => /Gemini 2\.5/.test(document.getElementById('lv-msg')?.textContent || ''))
    check(true, 'clé gratuite + modèle Gemini 3 : message clair pour revenir à Gemini 2.5')
    await page.selectOption('#lv-model', 'gemini-2.5-flash'); await page.$eval('#lv-model', (e) => e.dispatchEvent(new Event('change', { bubbles: true })))
    check(c.body.tools && c.body.tools[0].google_search && !('generationConfig' in c.body && 'temperature' in c.body.generationConfig), 'recherche Google activée, pas de température (dépréciée)')
    await page.evaluate(() => { R.view = 'trip'; R.tripId = S.trips[0].id; render() })
    await page.click('[data-act="live-trip"]')
    await page.waitForFunction(() => !Object.keys(LV.busy).length && S.trips[0].legs.some((l) => l.real), null, { timeout: 15000 })
    const t = await page.evaluate(() => S.trips[0])
    check(t.legs.some((l) => l.opt.real && l.opt.label.includes('Italo')) && t.stops.some((s) => s.stay.real && s.stay.name === 'Hotel Centrale'), 'trajets et logements remplacés par les offres trouvées avec Gemini')
    const u = await page.evaluate(() => JSON.parse(localStorage.getItem('wayline.ia.use')))
    check(u && u.eur === 0 && u.free >= 3, `offre gratuite : 0 € (${u && u.free} recherches gratuites)`)
    await page.evaluate(() => { localStorage.removeItem('wayline.ia.gkey'); localStorage.setItem('wayline.ia.relay', 'https://relais.test'); localStorage.setItem('wayline.ia.code', 'CODE') })
    const n0 = calls.length
    await page.evaluate(() => searchLeg(S.trips[0].id, 0, false))
    const cr = calls[n0]
    check(cr && cr.url.startsWith('https://relais.test/gemini/models/') && cr.h['x-wayline-relais'] === 'CODE' && !cr.h['x-goog-api-key'], 'mode relais Gemini : aucune clé dans l’application')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } catch (e) { ko++; console.log('  ✗ ' + e.message) }
  await browser.close(); srv.kill()
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})()
