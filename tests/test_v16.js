// Wayline V1.6 – liens préremplis, fiabilité des sites et classement des offres : node tests/test_v16.js
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')
const PORT = 8796, ADDR = `http://127.0.0.1:${PORT}/`
let ok = 0, ko = 0
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }
const reply = (route, obj) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50 } }) })
const prompts = []
function fakeGemini(route) {
  const req = route.request()
  if (req.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }] }) })
  const body = JSON.parse(req.postData() || '{}'), prompt = body.contents[0].parts[0].text
  prompts.push({ sys: JSON.stringify(body.systemInstruction || ''), prompt })
  if (/^Trajet/.test(prompt)) return reply(route, { why: 'x', iata: { from: 'zzz', to: 'yyy' }, offers: [
    { mode: 'train', operator: 'Inconnu', name: 'T1', dep: '08:00', arr: '10:00', price: 80, url: 'https://www.billets-pas-chers.example/offre/1', source: 'Billets pas chers' },
    { mode: 'train', operator: 'SNCF', name: 'TGV 1', dep: '09:00', arr: '11:00', price: 100, url: 'https://www.sncf-connect.com/', source: 'SNCF Connect' },
    { mode: 'avion', operator: 'Kiwi', name: 'Vol K', dep: '07:00', arr: '09:00', price: 90, url: 'https://www.kiwi.com/fr/booking?x=1', source: 'Kiwi.com' },
    { mode: 'train', operator: 'Trainline', name: 'TGV 2', dep: '12:00', arr: '14:00', price: 110, url: 'https://www.thetrainline.com/book/results?x=1', source: 'Trainline' },
  ] })
  return reply(route, { why: 'y', offers: [
    { name: 'Hôtel A', priceTotal: 400, url: 'https://www.booking.com/', source: 'Booking.com' },
    { name: 'Hôtel B', priceTotal: 380, url: 'https://www.edreams.fr/hotel/b', source: 'eDreams' },
  ] })
}
;(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serveur.mjs'), String(PORT)], { stdio: 'ignore' })
  await new Promise((r) => setTimeout(r, 600))
  const browser = await chromium.launch()
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block' })
    await ctx.addInitScript(() => localStorage.setItem('wayline.ia.gap', '0')) // V1.8 : pas d'espacement des appels dans les tests (API simulée)
    await ctx.route('https://generativelanguage.googleapis.com/**', fakeGemini)
    const page = await ctx.newPage(), errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(ADDR); await page.waitForSelector('#app > *')
    check(await page.evaluate(() => VERSION) >= '1.6', 'VERSION >= 1.6')
    await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]'); await page.click('[data-act="demo"]')
    // Liens préremplis
    const L = await page.evaluate(() => {
      const t = S.trips[0], hh = hhOf(t), i = t.legs.findIndex((l) => CITIES[l.from].r === 'eu' && CITIES[l.to].r === 'eu')
      const l = t.legs[i], save = l.opt.mode
      l.opt.mode = 'avion'; const air = legLinks(t, hh, i)
      l.opt.mode = 'train'; const train = legLinks(t, hh, i)
      l.opt.mode = save
      const k = t.stops.findIndex((s) => s.stay)
      return { air, train, stay: stayLinks(t, hh, k), l, A: CITIES[l.from], B: CITIES[l.to], c: hhCounts(hh), st: t.stops[k].stay }
    })
    const ymd = L.l.date.slice(2).replace(/-/g, '')
    const sky = L.air.find((x) => x.p === 'Skyscanner')
    check(L.air[0].p === 'Skyscanner' && /^https:\/\/www\.skyscanner\.fr\/transport\/vols\/[a-z]{3,4}\/[a-z]{3,4}\//.test(sky.url) && sky.url.includes('/' + ymd + '/') && sky.url.includes('adultsv2=' + L.c.adults) && sky.url.includes('rtn=0'), 'vol : Skyscanner en premier, trajet + date + adultes ' + sky.url)
    check(!L.c.kids.length || sky.url.includes('childrenv2=' + L.c.kids.join('|')), 'vol : âges des enfants transmis')
    const bla = L.train[0]
    check(bla.p === 'BlaBlaCar' && bla.url.includes('db=' + L.l.date) && bla.url.includes('fn=' + encodeURIComponent(L.A.n)) && bla.url.includes('tn=' + encodeURIComponent(L.B.n)) && /seats=\d/.test(bla.url), 'train/car : BlaBlaCar en premier, villes + date + places ' + bla.url)
    check(![...L.air, ...L.train].some((x) => /google\.com\/travel\/flights|thetrainline\.com\/fr$/.test(x.url)), 'plus de lien Google Vols vide ni de page d’accueil Trainline')
    check(L.stay.some((x) => x.p === 'Booking.com' && x.url.includes('checkin=' + L.st.from) && x.url.includes('group_adults=' + L.c.adults)) && L.stay.some((x) => x.p === 'Airbnb'), 'logement : Booking.com et Airbnb préremplis')
    // Fiabilité
    const T = await page.evaluate(() => [trustOf('https://www.sncf-connect.com/x'), trustOf('https://www.booking.com/x'), trustOf('https://www.kiwi.com/fr/'), trustOf('https://inconnu.example/'), trustOf('', 'Air France'), trustOf('', 'eDreams')])
    check(T.join(',') === 'officiel,fiable,prudence,inconnu,officiel,prudence', 'niveaux de fiabilité : ' + T.join(','))
    check(await page.evaluate(() => [isHomeUrl('https://www.sncf-connect.com/'), isHomeUrl('https://www.booking.com/fr/'), isHomeUrl('https://www.booking.com/hotel/fr/x.html'), isHomeUrl('https://www.airbnb.fr/?x=1')].join(',')) === 'true,true,false,false', 'détection des pages d’accueil')
    // Recherche réelle, priorité au prix
    await page.evaluate(() => { localStorage.setItem('wayline.ia.provider', 'gemini'); localStorage.setItem('wayline.ia.gkey', 'AIzaTEST'); S.prefs.priority = 'prix'; S.prefs.modes.avion = true; save() })
    await page.reload(); await page.waitForSelector('#app > *')
    const R1 = await page.evaluate(async () => {
      const t = S.trips[0], i = t.legs.findIndex((l) => CITIES[l.from].r === 'eu' && CITIES[l.to].r === 'eu')
      await searchLeg(t.id, i, false); await searchStay(t.id, t.stops.findIndex((s) => s.stay), false)
      const tt = S.trips[0], l = tt.legs[i], st = tt.stops[tt.stops.findIndex((s) => s.stay)]
      return { legs: l.real.opts.map((o) => [o.label, o.trust, o.price, o.url, !!o.bestPrice]), stays: st.real.opts.map((o) => [o.name, o.trust, o.total, o.url, !!o.bestPrice]), iata: l.iata }
    })
    console.log('    ' + JSON.stringify(R1.legs))
    check(R1.legs[0][0].includes('T1') && R1.legs[0][1] === 'inconnu', 'site non vérifié 20 % moins cher : passe devant (80 × 1,10 < 100)')
    check(R1.legs.findIndex((x) => x[0].includes('Vol K')) > R1.legs.findIndex((x) => x[0].includes('TGV 1')), 'Kiwi (prudence) 10 % moins cher : reste derrière le site officiel')
    const sn = R1.legs.find((x) => x[0].includes('TGV 1'))
    check(sn[1] === 'officiel' && sn[3] === null, 'page d’accueil SNCF Connect sans recherche : lien retiré (pas de lien trompeur)')
    check(sn[4] === true && R1.legs.filter((x) => x[4]).length === 1, '« Meilleur prix fiable » sur l’offre officielle la moins chère')
    check(R1.legs.find((x) => x[0].includes('TGV 2'))[3].startsWith('https://www.thetrainline.com/book/results'), 'lien précis de l’IA conservé')
    check(R1.iata && R1.iata.from === 'zzz', 'codes d’aéroport renvoyés par l’IA conservés pour Skyscanner')
    check(R1.stays[0][0] === 'Hôtel A' && R1.stays[0][3] && R1.stays[0][3].includes('checkin='), 'logement : accueil Booking.com remplacé par la recherche préremplie ; eDreams 5 % moins cher reste derrière')
    check(/officiels des transporteurs/.test(prompts[0].sys) && /Jamais la page d'accueil/.test(prompts[0].sys) && /"iata"/.test(prompts.find((p) => /^Trajet/.test(p.prompt)).prompt), 'consignes à l’IA : sites fiables, liens précis, codes IATA')
    // Affichage
    await page.evaluate(() => { const t = S.trips[0]; R.view = 'trip'; R.tripId = t.id; R.sheet = { s: 'leg', i: t.legs.findIndex((l) => l.real) }; render() })
    const html = await page.content()
    check(/Site officiel/.test(html) && /Prudence/.test(html) && /Meilleur prix fiable/.test(html), 'étiquettes de fiabilité affichées dans la fiche du trajet')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } catch (e) { ko++; console.log('  ✗ ' + e.message) }
  await browser.close(); srv.kill()
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})()
