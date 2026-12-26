// Wayline V1.4 – test des recherches réelles : node tests/test_v14.js
// Simule l'API Claude (recherche web) et vérifie que les estimations sont remplacées par les offres trouvées.
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')
const PORT = 8796, ADDR = `http://127.0.0.1:${PORT}/`
let ok = 0, ko = 0
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
const calls = []
function fakeClaude(route) {
  const req = route.request(), h = req.headers(), body = JSON.parse(req.postData() || '{}'), prompt = body.messages[0].content
  calls.push({ h, body, relay: req.url().includes('relais.test') })
  const reply = (obj) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(obj) }], stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 200, server_tool_use: { web_search_requests: 2 } } }) })
  if (/sans faire de recherche/.test(prompt)) return reply({ ok: true })
  if (/^Trajet/.test(prompt)) return reply({ why: 'Le plus rapide pour une famille.', offers: [
    { mode: 'train', operator: 'Trenitalia', name: 'Frecciarossa 9541', dep: '09:15', arr: '10:47', arrDayOffset: 0, durationMin: 92, changes: 0, depStation: 'Roma Termini', arrStation: 'Firenze S.M.N.', price: 118, cancellable: true, url: 'https://www.trenitalia.com/offre', source: 'Trenitalia' },
    { mode: 'bus', operator: 'FlixBus', name: 'N 1234', dep: '08:00', arr: '11:30', price: 40, url: 'javascript:alert(1)', source: 'FlixBus' }] })
  if (/^Logement/.test(prompt)) return reply({ why: 'Grand appartement central.', offers: [
    { name: 'Appartamento Duomo', type: 'appartement', neighborhood: 'Centro storico', priceTotal: 640, pricePerNight: 160, rooms: 2, checkin: '15:00', checkinUntil: '21:00', checkout: '10:00', cancellable: true, rating: '9,1/10', url: 'https://www.booking.com/hotel/it/duomo.html', source: 'Booking.com' }] })
  return route.fulfill({ status: 400, body: '{}' })
}
;(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serveur.mjs'), String(PORT)], { stdio: 'ignore' })
  await new Promise((r) => setTimeout(r, 600))
  const browser = await chromium.launch()
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block' })
    await ctx.addInitScript(() => localStorage.setItem('wayline.ia.gap', '0')) // V1.8 : pas d'espacement des appels dans les tests (API simulée)
    await ctx.route('https://api.anthropic.com/**', fakeClaude)
    await ctx.route('https://relais.test/**', fakeClaude)
    const page = await ctx.newPage(), errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(ADDR); await page.waitForSelector('#app > *')
    check(await page.evaluate(() => VERSION) >= '1.4', 'VERSION >= 1.4')
    await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]')
    await page.click('[data-act="demo"]')
    check(/prix réels? à chercher/.test(await page.textContent('.live-b')), 'bannière : prix réels à chercher (V1.7 : plus d\'« estimés »)')
    await page.click('[data-act="live-trip"]')
    check(!!(await page.$('#lv-set')), 'sans configuration : ouvre les réglages des recherches réelles')
    check(await page.evaluate(() => LV.provider) === 'gemini', 'fournisseur par défaut pendant la bêta : Gemini')
    await page.evaluate(() => { R.open.ia = true; render() }) // section repliée depuis la V2.3
    await page.click('[data-act="live-prov"][data-v="claude"]')
    await page.fill('#lv-key', 'sk-ant-TEST'); await page.$eval('#lv-key', (e) => e.dispatchEvent(new Event('change', { bubbles: true })))
    await page.click('[data-act="live-test"]')
    await page.waitForFunction(() => /opérationnelles/.test(document.getElementById('lv-msg')?.textContent || ''))
    const c0 = calls[0]
    check(c0.h['x-api-key'] === 'sk-ant-TEST' && c0.h['anthropic-dangerous-direct-browser-access'] === 'true', 'clé envoyée seulement à Anthropic, accès navigateur déclaré')
    check(c0.body.model === 'claude-haiku-5-5' && c0.body.tools.some((t) => t.type === 'web_search_20260318'), '« Tester » : modèle éco (Haiku) et outil de recherche web')
    await page.evaluate(() => { R.view = 'trip'; R.tripId = S.trips[0].id; render() })
    await page.click('[data-act="live-trip"]')
    await page.waitForFunction(() => !document.querySelector('.live-b .spin') && S.trips[0].legs.filter((l) => l.real).length >= 1, null, { timeout: 15000 })
    await page.waitForFunction(() => !Object.keys(LV.busy).length, null, { timeout: 15000 })
    check(calls.slice(1).every((c) => c.body.model === 'claude-opus-5-6'), 'recherches demandées : modèle principal (Opus 5.6)')
    const t = await page.evaluate(() => S.trips[0])
    const leg = t.legs.find((l) => l.from === 'rome' && l.to === 'florence') || t.legs[1]
    check(leg.opt.real && leg.opt.label.includes('Frecciarossa') && leg.opt.price === 118 && leg.opt.dep === 555, 'trajet Rome → Florence remplacé par le vrai Frecciarossa 9h15, 118 €')
    check(leg.real.opts.length === 2 && leg.real.opts[1].url === null, 'lien non https refusé')
    const stays = t.stops.filter((s) => s.stay.real)
    check(stays.length >= 2 && stays[0].stay.name === 'Appartamento Duomo' && stays[0].stay.checkout === '10:00', 'logements non réservés remplacés par de vrais logements')
    check(t.stops.some((s) => s.stay.booked && !s.stay.real), 'le logement déjà réservé n’est pas touché')
    await page.click('[data-act="tab"][data-k="panier"]')
    const firstOffer = await page.getAttribute('.cart .ci a.offer', 'href')
    check(/trenitalia|booking/.test(firstOffer), 'Sécuriser : le premier lien ouvre directement l’offre réelle')
    check(/Offre réelle/.test(await page.textContent('.cart')), 'étiquette « Offre réelle »')
    const u = await page.evaluate(() => JSON.parse(localStorage.getItem('wayline.ia.use')))
    check(u && u.n >= 3 && u.eur > 0, `consommation comptée (${u && u.n} recherches, ${u && u.eur.toFixed(3)} €)`)
    await page.evaluate(() => { localStorage.removeItem('wayline.ia.key'); localStorage.setItem('wayline.ia.relay', 'https://relais.test'); localStorage.setItem('wayline.ia.code', 'CODE') })
    const n0 = calls.length
    await page.evaluate(() => searchLeg(S.trips[0].id, 0, false))
    const cr = calls[n0]
    check(cr && cr.relay && cr.h['x-wayline-relais'] === 'CODE' && !cr.h['x-api-key'], 'mode relais : aucune clé dans l’application')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } catch (e) { ko++; console.log('  ✗ ' + e.message) }
  await browser.close(); srv.kill()
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})()
