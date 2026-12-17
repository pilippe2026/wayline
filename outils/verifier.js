// Wayline – garde-fou de version (sans navigateur) : node outils/verifier.js
// Échoue si VERSION (js/app.js), les ?v= de index.html, CACHE et PRECACHE de sw.js, et NOUVEAUTES ne concordent pas.
'use strict'
const fs = require('fs'), path = require('path')
const dir = path.join(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(dir, f), 'utf8')
const err = []
const V = (/const VERSION = '([\d.]+)'/.exec(rd('js/app.js')) || [])[1]
if (!V) err.push('VERSION introuvable dans js/app.js')
const idx = rd('index.html'), sw = rd('sw.js')
const vs = [...idx.matchAll(/\?v=([\d.]+)/g)].map((m) => m[1])
if (!vs.length || vs.some((x) => x !== V + '.0')) err.push(`index.html : tous les ?v= doivent valoir ${V}.0 (trouvé : ${[...new Set(vs)].join(', ')})`)
if (!new RegExp(`const CACHE = 'wayline-${V.replace('.', '\\.')}\\.0-`).test(sw)) err.push(`sw.js : CACHE doit commencer par wayline-${V}.0-`)
const pre = JSON.parse((/const PRECACHE = (\[.*?\])/s.exec(sw) || [])[1] || '[]')
for (const m of idx.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)) if (!pre.includes(m[1])) err.push(`sw.js : ${m[1]} (index.html) manque dans PRECACHE`)
for (const f of pre) { const p = f.split('?')[0]; if (p !== './' && !fs.existsSync(path.join(dir, p))) err.push(`sw.js : ${p} n'existe pas`) }
if (!fs.existsSync(path.join(dir, `NOUVEAUTES_V${V}.txt`))) err.push(`NOUVEAUTES_V${V}.txt manquant`)
for (const f of ['LISEZMOI.txt', 'INSTALLER_SUR_IPHONE_IPAD_MAC.txt', 'serveur.ps1', 'Lancer_Wayline.command']) if (!rd(f).includes('V' + V)) err.push(`${f} ne mentionne pas la V${V}`)
if (/<script>(?!\s*<\/script>)/.test(idx) || / on[a-z]+="/.test(idx)) err.push('index.html : script ou attribut on…= écrit dans la page (interdit par la politique de sécurité)')
for (const f of fs.readdirSync(path.join(dir, 'js'))) if (/\son(click|error|load|change|input)=/.test(rd('js/' + f))) err.push(`js/${f} : attribut on…= interdit par la politique de sécurité`)
if (err.length) { console.error('✗ Garde-fou :\n - ' + err.join('\n - ')); process.exit(1) }
console.log(`✓ Garde-fou : version ${V} cohérente (${pre.length} fichiers hors ligne).`)
