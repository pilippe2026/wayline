// Wayline V1.3 – test de la bêta connectée : node tests/test_v13.js
// Démarre le serveur local, simule l'API GitHub (dépôt privé en mémoire) et fait dialoguer deux appareils.
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const path = require('path')
const PORT = 8797, ADDR = `http://127.0.0.1:${PORT}/`
let ok = 0, ko = 0
const check = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m) } else { ko++; console.log('  ✗ ' + m) } }

// --- Faux GitHub : un seul fichier wayline-data/core.json, sha = compteur ---
const GH = { file: null, sha: 0, puts: 0, private: true }
async function fakeGitHub(route) {
  const req = route.request(), u = new URL(req.url()), p = u.pathname, json = (s, b) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) })
  if (req.headers().authorization !== 'Bearer github_pat_TEST') return json(401, { message: 'Bad credentials' })
  if (p === '/repos/moi/wayline-data') return json(200, { default_branch: 'main', private: GH.private })
  if (p === '/repos/moi/wayline-data/contents/wayline-data/core.json') {
    if (req.method() === 'GET') return GH.file ? json(200, { sha: 's' + GH.sha, content: GH.file, git_url: 'x' }) : json(404, { message: 'Not Found' })
    if (req.method() === 'PUT') {
      const b = JSON.parse(req.postData())
      if (GH.file && b.sha !== 's' + GH.sha) return json(409, { message: 'sha mismatch' })
      GH.file = b.content; GH.sha++; GH.puts++; GH.lastMsg = b.message
      return json(200, { content: { sha: 's' + GH.sha } })
    }
  }
  return json(404, { message: 'Not Found' })
}

async function device(browser, name) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' })
  await ctx.route('https://api.github.com/**', fakeGitHub)
  await ctx.route('https://geocoding-api.open-meteo.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"results":[]}' }))
  const page = await ctx.newPage(), errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(ADDR)
  await page.waitForSelector('#app > *')
  page.errors = errors; page.name = name
  return page
}
const act = (page, a) => page.click(`[data-act="${a}"]`)
async function connect(page, dev) {
  if (!(await page.$('#cl-owner'))) await act(page, 'go-settings'); await page.evaluate(() => { R.open.cloud = true; render() }) // section repliée depuis la V2.3
  await page.fill('#cl-owner', 'moi'); await page.fill('#cl-token', 'github_pat_TEST'); await page.fill('#cl-device', dev)
  await page.$eval('#cl-device', (e) => e.dispatchEvent(new Event('change', { bubbles: true })))
  await act(page, 'cloud-test')
  await page.waitForFunction(() => /Connexion réussie/.test(document.getElementById('cl-msg')?.textContent || ''))
}
const idle = (page) => page.waitForFunction(() => !CL.busy && !CL.dirty, null, { timeout: 10000 })

;(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serveur.mjs'), String(PORT)], { stdio: 'ignore' })
  await new Promise((r) => setTimeout(r, 600))
  const browser = await chromium.launch()
  try {
    console.log('Appareil A (Mac) : premier lancement')
    const A = await device(browser, 'A')
    check(await A.evaluate(() => VERSION) >= '1.3', 'VERSION >= 1.3')
    await act(A, 'ob-next'); await act(A, 'ob-done')
    check(/V\d+\.\d+ · bêta/.test(await A.textContent('.beta')), 'mention « bêta » dans l’en-tête')
    check(!(await A.$('#cl-pill')), 'pas de pastille nuage tant que la synchro n’est pas configurée')
    await act(A, 'demo')
    await act(A, 'home'); await act(A, 'go-settings')
    check(!!(await A.$('#cl-sync')) && !!(await A.$('#cl-priv')), 'Réglages : sections Synchronisation et Confidentialité')
    await connect(A, 'Mac')
    await idle(A)
    check(GH.puts === 1 && /WAYLINE · Mac · .* · 1 voyage/.test(GH.lastMsg), 'premier envoi automatique vers le dépôt privé')
    await act(A, 'home')
    check(!!(await A.$('#cl-pill[data-st="ok"]')), 'pastille nuage « synchronisé » dans l’en-tête')

    console.log('Appareil B (iPhone) : récupère les voyages')
    const B = await device(browser, 'B')
    await act(B, 'ob-skip'); await act(B, 'go-settings')
    await connect(B, 'iPhone')
    await idle(B)
    const tb = await B.evaluate(() => S.trips.map((t) => t.id)), ta = await A.evaluate(() => S.trips.map((t) => t.id))
    check(tb.length === 1 && tb[0] === ta[0], 'le voyage du Mac arrive sur l’iPhone')
    check(await B.evaluate(() => S.households.length) === 1, 'le foyer arrive aussi')

    console.log('Modifications des deux côtés, puis fusion')
    await A.evaluate(() => { S.trips[0].stops[0].nights += 1; sync(S.trips[0], hhOf(S.trips[0])); save(); return cloudPush() })
    await idle(A)
    await B.evaluate(() => { S.prefs.pace = 'intense'; save() })
    await B.evaluate(() => cloudPush()); await idle(B)
    const nA = await A.evaluate(() => S.trips[0].stops[0].nights), nB = await B.evaluate(() => S.trips[0].stops[0].nights)
    check(nA === nB, `fusion : la nuit ajoutée sur le Mac est sur l’iPhone (${nA} = ${nB})`)
    check(await B.evaluate(() => S.prefs.pace) === 'intense', 'fusion : le réglage de l’iPhone est conservé')
    check(await B.evaluate(() => !!localStorage.getItem('wayline.restore')), 'point de restauration créé avant la fusion')
    await A.evaluate(() => cloudNow()); await idle(A)
    check(await A.evaluate(() => S.prefs.pace) === 'intense', 'le Mac récupère ensuite le réglage de l’iPhone')

    console.log('Suppression d’un côté')
    await B.evaluate(() => { S.trips = []; save(); return cloudPush() }); await idle(B)
    await A.evaluate(() => cloudNow()); await idle(A)
    check(await A.evaluate(() => S.trips.length) === 0, 'voyage supprimé sur l’iPhone : supprimé sur le Mac')

    console.log('Jeton refusé, déconnexion, sécurité')
    await B.evaluate(() => { localStorage.setItem('wayline.gh.token', 'mauvais'); CL.branch = null; return cloudNow() })
    await B.waitForFunction(() => !!CL.err)
    check(/Jeton GitHub refusé/.test(await B.evaluate(() => CL.err)), 'message clair si le jeton est refusé')
    await B.evaluate(() => { R.view = 'settings'; render() })
    await act(B, 'cloud-forget'); await act(B, 'cloud-forget')
    check(await B.evaluate(() => !localStorage.getItem('wayline.gh.token') && !cloudOn()), '« Oublier le jeton » efface le jeton')
    GH.private = false
    await A.evaluate(() => { R.view = 'settings'; render() })
    await A.click('[data-act="cloud-test"]')
    await A.waitForFunction(() => /PUBLIC/.test(document.getElementById('cl-info')?.textContent || ''))
    check(true, 'alerte si le dépôt de données est public')
    check(![...A.errors, ...B.errors].some((e) => /Content Security Policy|Refused/.test(e)), 'aucune violation de la politique de sécurité')
    check(!A.errors.filter((e) => !/401|404|Failed to load resource/.test(e)).length && !B.errors.filter((e) => !/401|404|Failed to load resource/.test(e)).length, 'aucune erreur JavaScript' + (A.errors.length + B.errors.length ? ' (' + [...A.errors, ...B.errors].join(' | ').slice(0, 300) + ')' : ''))
  } catch (e) { ko++; console.log('  ✗ ' + e.message) }
  await browser.close(); srv.kill()
  console.log(`\n${ok} réussis, ${ko} échoué(s)`)
  process.exit(ko ? 1 : 0)
})()
