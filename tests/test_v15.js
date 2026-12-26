// Wayline V1.5 – recherches réelles avec Google Gemini, choix des modèles comme ScaniBook : node tests/test_v15.js
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')
const PORT = 8794, ADDR = `http://127.0.0.1:${PORT}/`
let ok = 0, ko = 0
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
const calls = []
const FREE_KEY = 'AIzaFREE', PAID_KEY = 'AIzaPAID'
function fakeGemini(route) {
  const req = route.request(), u = req.url()
  if (req.method() === 'GET' && /\/models\?/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ models: [
    'gemini-2.5-flash-lite', 'gemini-3.8-flash', 'gemini-embedding-002', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.6-flash', 'gemini-3.8-flash-preview-tts'].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: n.includes('embedding') ? ['embedContent'] : ['generateContent'] })) }) })
  const body = JSON.parse(req.postData() || '{}'), prompt = body.contents[0].parts[0].text, model = /models\/([^:]+):/.exec(u)[1]
  const key = req.headers()['x-goog-api-key'] || (u.startsWith('https://relais.test') ? FREE_KEY : '')
  calls.push({ url: u, model, h: req.headers(), body })
  if (key === FREE_KEY && /^gemini-3/.test(model)) return route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Grounding with Google Search is not available in the free tier for this model.' } }) })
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
    await ctx.addInitScript(() => localStorage.setItem('wayline.ia.gap', '0')) // V1.8 : pas d'espacement des appels dans les tests (API simulée)
    await ctx.route('https://generativelanguage.googleapis.com/**', fakeGemini)
    await ctx.route('https://relais.test/**', fakeGemini)
    const page = await ctx.newPage(), errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(ADDR); await page.waitForSelector('#app > *')
    check(await page.evaluate(() => VERSION) >= '1.5', 'VERSION >= 1.5')
    check(await page.evaluate(() => GDEF.join(',')) === 'gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite,gemini-2.5-flash,gemini-2.5-flash-lite', 'liste par défaut identique à ScaniBook')
    await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]'); await page.click('[data-act="demo"]')
    await page.click('[data-act="live-trip"]')
    await page.evaluate(() => { R.open.ia = true; render() }) // section repliée depuis la V2.3
    check(/Google Gemini/.test(await page.textContent('#lv-set .seg .on')), 'Gemini sélectionné par défaut')
    await page.fill('#lv-gkey', FREE_KEY); await page.$eval('#lv-gkey', (e) => e.dispatchEvent(new Event('change', { bubbles: true })))
    await page.click('[data-act="live-test"]')
    await page.waitForFunction(() => /opérationnelles \(Gemini\)/.test(document.getElementById('lv-msg')?.textContent || ''))
    check(await page.evaluate(() => GM.list.join(',')) === 'gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite,gemini-2.5-flash,gemini-2.5-flash-lite', 'liste mise à jour depuis les modèles proposés par Google (sans embedding ni TTS)')
    const tested = calls.filter((c) => /ok/.test(JSON.stringify(c.body)) && /sans faire/.test(c.body.contents[0].parts[0].text)).map((c) => c.model)
    check(tested[0] === 'gemini-3.5-flash-lite' && tested[tested.length - 1] === 'gemini-2.5-flash-lite', `« Tester » utilise le modèle éco, puis le suivant moins cher s'il est refusé (${tested.join(' → ')})`)
    check(calls.every((c) => !c.body.generationConfig || !('temperature' in c.body.generationConfig)) && calls.filter((c) => c.body.tools).every((c) => c.body.tools[0].google_search), 'recherche Google toujours activée, pas de température')
    await page.evaluate(() => { R.view = 'trip'; R.tripId = S.trips[0].id; render() })
    const n0 = calls.length
    await page.click('[data-act="live-trip"]')
    await page.waitForFunction(() => !Object.keys(LV.busy).length && S.trips[0].legs.some((l) => l.real), null, { timeout: 20000 })
    const chain = calls.slice(n0).map((c) => c.model)
    check(chain[0] === 'gemini-3.8-flash' && chain.includes('gemini-2.5-flash'), `modèle principal : le plus récent d'abord, puis le suivant (${[...new Set(chain)].join(' → ')})`)
    check(await page.evaluate(() => localStorage.getItem('wayline.ia.gmodel')) === 'gemini-2.5-flash', 'clé gratuite : principal figé sur gemini-2.5-flash, le premier qui accepte la recherche')
    check(chain.slice(4).every((m) => m === 'gemini-2.5-flash'), 'ensuite, plus d’essais inutiles sur les modèles refusés')
    const t = await page.evaluate(() => S.trips[0])
    check(t.legs.some((l) => l.opt.real && l.opt.label.includes('Italo')) && t.stops.some((s) => s.stay.real && s.stay.name === 'Hotel Centrale'), 'trajets et logements remplacés par les offres trouvées avec Gemini')
    // Clé avec facturation : les Gemini 3 acceptent la recherche ; un modèle plus récent est signalé, pas imposé.
    await page.evaluate((k) => { localStorage.setItem('wayline.ia.gkey', k); localStorage.removeItem('wayline.ia.gmodel'); localStorage.setItem('wayline.ia.models', JSON.stringify({ t: Date.now(), k: k.slice(-6), list: ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'] })) }, PAID_KEY)
    await page.evaluate(() => searchLeg(S.trips[0].id, 0, false))
    check(await page.evaluate(() => localStorage.getItem('wayline.ia.gmodel')) === 'gemini-3.6-flash', 'nouvelle clé : principal = le plus récent de sa liste (3.6-flash), figé')
    await page.evaluate((k) => localStorage.setItem('wayline.ia.models', JSON.stringify({ t: Date.now(), k: k.slice(-6), list: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'] })), PAID_KEY)
    await page.evaluate(() => { R.view = 'settings'; render() })
    check(await page.evaluate(() => mainModel()) === 'gemini-3.6-flash' && /plus récent est disponible : gemini-3\.8-flash/.test(await page.textContent('#lv-set')), 'Gemini 3.8 sorti : signalé dans les réglages, sans changement automatique')
    await page.click('[data-act="live-newer"]')
    check(await page.evaluate(() => mainModel()) === 'gemini-3.8-flash', '« Utiliser » adopte le nouveau modèle')
    await page.selectOption('#lv-eco', 'main'); await page.$eval('#lv-eco', (e) => e.dispatchEvent(new Event('change', { bubbles: true })))
    check(await page.evaluate(() => ecoModel() === mainModel()), 'modèle éco réglable (« le même que le principal »)')
    await page.evaluate(() => { localStorage.removeItem('wayline.ia.gkey'); localStorage.setItem('wayline.ia.relay', 'https://relais.test'); localStorage.setItem('wayline.ia.code', 'CODE'); localStorage.removeItem('wayline.ia.gmodel') })
    const n1 = calls.length
    await page.evaluate(() => searchLeg(S.trips[0].id, 0, false))
    const cr = calls[n1]
    check(cr && cr.url.startsWith('https://relais.test/gemini/models/') && cr.h['x-wayline-relais'] === 'CODE' && !cr.h['x-goog-api-key'], 'mode relais Gemini : aucune clé dans l’application')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } catch (e) { ko++; console.log('  ✗ ' + e.message) }
  await browser.close(); srv.kill()
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})()
