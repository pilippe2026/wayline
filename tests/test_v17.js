// Wayline V1.7 – corrections issues de la critique : node tests/test_v17.js
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')
const vm = require('vm')
const PORT = 8797, ADDR = `http://127.0.0.1:${PORT}/`
let ok = 0, ko = 0
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }

// 1. Compréhension de la phrase (moteur seul, date du jour fixée)
const ctx = { console }
vm.createContext(ctx)
for (const f of ['data', 'world', 'engine']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), ctx)
const P = (s) => vm.runInContext(`parseTrip(${JSON.stringify(s)}, '2026-12-17')`, ctx)
let p = P('Paris, Lyon 3 nuits, Marseille 4 nuits puis Barcelone en juillet, retour Paris')
check(p.origin === 'paris' && p.stops.join() === 'lyon,marseille,barcelone', '« retour Paris » : Paris est le départ, pas une étape')
check(p.nights[0] === 3 && p.nights[1] === 4, 'nuits par ville (« Lyon 3 nuits, Marseille 4 nuits »)')
p = P('3 nuits à Lyon puis 4 nuits à Marseille, départ Paris le 12 juillet')
check(p.nights.join() === '3,4' && p.start === '2027-07-12', '« 3 nuits à Lyon puis 4 nuits à Marseille »')
p = P('Lisbonne et Porto du 3 au 10 août')
check(p.start === '2027-08-03' && p.nights[0] + p.nights[1] === 7, '« du 3 au 10 août » : départ le 3, 7 nuits')
p = P('Londres et Édimbourg du 28 juillet au 4 août')
check(p.start === '2027-07-28' && p.nights[0] + p.nights[1] === 7, '« du 28 juillet au 4 août »')
p = P('New York 5 jours puis Montréal')
check(p.nights[0] === 4, '« New York 5 jours » = 4 nuits à New York')
p = P('Rome, Florence puis Venise, 10 jours fin juillet, départ Paris')
check(p.nights.reduce((a, b) => a + b) === 9 && p.start === '2027-07-24', 'durée totale répartie (exemple historique inchangé)')
p = P('Rome, Florence puis Venise 10 jours')
check(p.nights.join() === '3,3,3', '« … Venise 10 jours » = durée totale, pas 9 nuits à Venise')
p = P('Barcelone pour Noël')
check(p.start === '2026-12-21' && !p.dateGuessed && p.dateLabel === 'Noël', 'Noël compris')
p = P('Tokyo et Kyoto pendant les vacances de Pâques')
check(p.start === '2027-03-27' && !p.dateGuessed, 'Pâques compris (départ le samedi 27 mars 2027, veille de Pâques)')
p = P('Prague et Vienne, 3 nuits chacune, à la Toussaint')
check(p.nights.join() === '3,3' && p.start.startsWith('2027-10-'), 'Toussaint et « 3 nuits chacune »')
p = P('De Lyon à Nice puis Gênes, une semaine en juin')
check(p.origin === 'lyon' && p.stops.join() === 'nice,genes', '« De Lyon à Nice… » : Lyon est le départ')
p = P('Amsterdam ce week-end')
check(p.start === '2026-12-19' && p.nights[0] === 2, '« ce week-end » = samedi qui vient, 2 nuits')

;(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serveur.mjs'), String(PORT)], { stdio: 'ignore' })
  await new Promise((r) => setTimeout(r, 600))
  const browser = await chromium.launch()
  try {
    const c = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } })
    const page = await c.newPage(), errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(ADDR); await page.waitForSelector('#app > *')
    check(await page.evaluate(() => VERSION) >= '1.7', 'VERSION >= 1.7')
    await page.click('[data-act="hh-add"][data-k="kid"]')
    check(!/\d/.test(await page.evaluate(() => hhPills(S.households[0] || { name: 'x', adults: 2, children: [{ age: 6 }] }).match(/<span class="pills"[^]*?<\/span>/)[0])), 'pastilles du foyer sans chiffre (l\'âge est écrit en clair)')
    await page.click('[data-act="ob-next"]'); await page.click('[data-act="ob-done"]')
    // 2. Puces modifiables avant la construction
    await page.fill('#describe', 'Lyon puis Marseille, 6 nuits en juin, départ Paris')
    await page.waitForSelector('[data-act="adj-n"]')
    await page.click('[data-act="adj-n"][data-i="0"][data-d="1"]')
    check(/4 nuits/.test(await page.textContent('.pchip.stop')), 'une puce « nuits » se corrige d\'un geste')
    await page.click('[data-act="create"]'); await page.waitForSelector('.tripv')
    check(await page.evaluate(() => trip().stops[0].nights) === 4, 'la correction est reprise dans le voyage')
    // 3. Pas de montant inventé tant que rien n'est cherché
    const txt = await page.textContent('.tripv')
    check(!/\d[\d  ]* €/.test(txt), 'aucun montant en euros affiché sans vraie offre (onglet Choix)')
    for (const k of ['frise', 'panier']) { await page.click(`[data-act="tab"][data-k="${k}"]`); check(!/\d[\d  ]* €/.test(await page.textContent('.tripv')), `aucun montant estimé dans l'onglet ${k}`) }
    check(/À chercher/.test(await page.textContent('.kpis')), 'total : « À chercher »')
    // Vraies offres trouvées : le scénario choisi (onglet Choix) et le total s'affichent en vrais euros
    await page.evaluate(() => { const t = trip(); t.legs.forEach((l) => l.opt && Object.assign(l.opt, { real: true })); t.stops.forEach((s) => Object.assign(s.stay, { real: true })); save(); R.tab = 'scenarios'; render() })
    check(/\d[\d\u00a0\u202f ]*€/.test(await page.textContent('.card.cur .c-price')) && /€/.test(await page.textContent('.kpis')), 'avec les vraies offres, le scénario choisi et le total s\'affichent en vrais euros')
    await page.evaluate(() => { const t = trip(); t.legs.forEach((l) => l.opt && delete l.opt.real); t.stops.forEach((s) => delete s.stay.real); save(); render() })
    // 4. Jamais de recommandation pour un scénario en conflit
    const rec = await page.evaluate(() => { const t = clone(trip()); t.stops[0].stay.booked = true; t.stops[0].stay.from = addDays(t.start, 20); return scenarios(t, hhOf(t), S.prefs).map((s) => ({ bad: s.bad, rec: !!s.recommended })) })
    check(rec.every((s) => !(s.rec && s.bad)), 'aucun scénario en conflit n\'est « recommandé »')
    // 5. Partage par lien
    await page.click('[data-act="share"]'); await page.waitForSelector('#share-url')
    const url = await page.inputValue('#share-url')
    check(/#voyage=/.test(url) && url.length < 4000, 'lien de partage court (' + url.length + ' caractères)')
    const c2 = await browser.newContext({ serviceWorkers: 'block' }), p2 = await c2.newPage()
    p2.on('pageerror', (e) => errors.push('2 : ' + e.message))
    await p2.goto(url); await p2.waitForSelector('.tripv')
    const got = await p2.evaluate(() => ({ title: tripTitle(trip()), n: S.trips.length, hh: hhLabel(hhOf(trip())), hash: location.hash }))
    check(got.title === 'Lyon · Marseille' && got.n === 1 && /1 enfant/.test(got.hh) && !got.hash, 'le lien ouvre une copie du voyage et des voyageurs chez le destinataire')
    // 6. Lecture par l'IA quand les recherches réelles sont activées
    const c3 = await browser.newContext({ serviceWorkers: 'block' })
    await c3.addInitScript(() => localStorage.setItem('wayline.ia.gap', '0'))
    await c3.route('https://generativelanguage.googleapis.com/**', (route) => {
      const r = route.request()
      if (r.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }] }) })
      const prompt = JSON.parse(r.postData()).contents[0].parts[0].text
      const o = /^Aujourd/.test(prompt) ? { origin: 'Paris', stops: [{ city: 'Lyon', nights: 2 }, { city: 'Nice', nights: 5 }], start: '2027-04-17', totalNights: null, oneWay: false } : { offers: [] }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] }, finishReason: 'STOP' }], usageMetadata: {} }) })
    })
    const p3 = await c3.newPage()
    await p3.goto(ADDR); await p3.waitForSelector('#app > *')
    await p3.evaluate(() => { localStorage.setItem('wayline.ia.provider', 'gemini'); localStorage.setItem('wayline.ia.gkey', 'AIzaTEST000000') })
    await p3.reload(); await p3.waitForSelector('#app > *')
    await p3.click('[data-act="ob-next"]'); await p3.click('[data-act="ob-done"]')
    await p3.evaluate(() => { LV.auto = false })
    await p3.fill('#describe', 'Lyon et Nice pendant les vacances de printemps zone C')
    await p3.click('[data-act="create"]'); await p3.waitForSelector('.tripv', { timeout: 15000 })
    const t3 = await p3.evaluate(() => ({ n: trip().stops.map((s) => s.nights).join(), start: trip().start }))
    check(t3.n === '2,5' && t3.start === '2027-04-17', 'phrase relue par l\'IA (dates de vacances, nuits par ville)')
    check(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''))
  } finally { await browser.close(); srv.kill() }
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})()
