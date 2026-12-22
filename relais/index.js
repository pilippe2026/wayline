/* =====================================================================
   WAYLINE – LE RELAIS DES VRAIES OFFRES (V2.2)
   À quoi ça sert : la source des prix (SerpApi) refuse les appels venant directement d'une page web,
   et sa clé ne doit jamais se trouver dans l'application. Ce petit serveur gratuit (Cloudflare Workers)
   garde la clé et transmet les recherches de Wayline, rien d'autre. Il n'enregistre rien.
   Installation en un clic : bouton « Installer le relais » dans Wayline (Réglages › Vraies offres).
   Installation à la main : créer un Worker, coller ce fichier, ajouter les secrets ci-dessous.
     SERPAPI_KEY   (obligatoire) clé SerpApi, offre gratuite de 250 recherches par mois
     RELAIS_CODE   (obligatoire) code d'accès, à saisir aussi dans Wayline : sans lui, n'importe qui viderait votre quota
     ORIGINE       (facultatif) adresse autorisée ; par défaut https://pilippe2026.github.io
     GEMINI_KEY, ANTHROPIC_KEY (facultatif) ancienne recherche par IA
   Routes : GET /etat ; GET /offres?engine=… ; GET /omio-ids?de=paris&vers=lyon ;
            POST /gemini/models/<modèle>:generateContent ; POST /anthropic/v1/messages
   ===================================================================== */
const ENGINES = new Set(['google_flights', 'google_flights_autocomplete', 'omio', 'booking', 'google_hotels',
  'skyscanner_autocomplete', 'skyscanner_flights', 'skyscanner_hotels', 'airbnb', 'vrbo', 'expedia_flights', 'expedia_hotels'])
const REFUSED = new Set(['api_key', 'async', 'output', 'zero_trace'])
const HOME = 'https://pilippe2026.github.io'

export default {
  async fetch(req, env) {
    const allowed = String(env.ORIGINE || HOME).split(',').map((x) => x.trim().replace(/\/+$/, '')), from = req.headers.get('origin') || ''
    const cors = { 'Access-Control-Allow-Origin': allowed.includes(from) ? from : allowed[0], 'Access-Control-Allow-Headers': 'content-type, anthropic-version, x-wayline-relais', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
    const json = (status, o) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'content-type': 'application/json' } })
    const err = (status, code, message) => json(status, { error: { code, message } })
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
    const home = new URL(req.url)
    if (req.method === 'GET' && home.pathname === '/' && !req.headers.get('x-wayline-relais')) { // ouvert dans Safari : dit ce qui manque, jamais les valeurs
      const li = (n) => `${env[n] ? '✔' : '✘ MANQUE :'} ${n}`
      return new Response(`Relais Wayline en marche.\n${li('SERPAPI_KEY')}\n${li('RELAIS_CODE')}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })
    }
    if (!env.RELAIS_CODE) return err(500, 'config', 'RELAIS_CODE manque dans les secrets du relais')
    if ((req.headers.get('x-wayline-relais') || '') !== String(env.RELAIS_CODE).trim()) return err(403, 'code', 'Code d’accès au relais refusé')
    const url = new URL(req.url), path = url.pathname.replace(/\/+$/, ''), key = String(env.SERPAPI_KEY || '').trim()
    try {
      if (req.method === 'GET') {
        if (path === '/etat') return json(200, { relais: 3, offres: !!key, gemini: !!env.GEMINI_KEY, claude: !!env.ANTHROPIC_KEY, ...(key ? await account(key) : {}) })
        if (path === '/omio-ids') return json(200, { ids: await omioIds(url.searchParams.get('de'), url.searchParams.get('vers')) })
        if (path !== '/offres') return err(404, 'route', 'Route inconnue')
        if (!key) return err(500, 'config', 'SERPAPI_KEY manque dans les secrets du relais')
        const q = new URLSearchParams()
        for (const [k, v] of url.searchParams) if (/^[a-z_]{1,40}$/.test(k) && !REFUSED.has(k)) q.set(k, v.slice(0, 2000))
        if (!ENGINES.has(q.get('engine'))) return err(400, 'moteur', 'Source inconnue')
        q.set('api_key', key)
        const r = await fetch('https://serpapi.com/search.json?' + q)
        return new Response(r.body, { status: r.status, headers: { ...cors, 'content-type': 'application/json' } })
      }
      if (req.method !== 'POST') return err(405, 'methode', 'GET ou POST seulement')
      let target, headers = { 'content-type': 'application/json' }
      if (path === '/anthropic/v1/messages' && env.ANTHROPIC_KEY) {
        target = 'https://api.anthropic.com/v1/messages'
        headers['x-api-key'] = env.ANTHROPIC_KEY; headers['anthropic-version'] = req.headers.get('anthropic-version') || '2023-06-01'
      } else if (/^\/gemini\/models\/[\w.-]+:generateContent$/.test(path) && env.GEMINI_KEY) {
        target = 'https://generativelanguage.googleapis.com/v1beta' + path.slice('/gemini'.length)
        headers['x-goog-api-key'] = env.GEMINI_KEY
      } else return err(404, 'route', 'Route inconnue ou clé absente du relais')
      const r = await fetch(target, { method: 'POST', body: await req.text(), headers })
      return new Response(r.body, { status: r.status, headers: { ...cors, 'content-type': 'application/json' } })
    } catch (e) { return err(502, 'reseau', 'La source des prix ne répond pas') }
  },
}

// Recherches restantes ce mois-ci (appel gratuit). Seuls ces champs sortent du relais, jamais la clé ni l'adresse e-mail du compte.
async function account(key) {
  try {
    const r = await fetch('https://serpapi.com/account.json?api_key=' + encodeURIComponent(key))
    if (r.status === 401) return { offres: false, cle: 'refusee' }
    const d = await r.json(), left = d.total_searches_left != null ? d.total_searches_left : d.plan_searches_left
    return { reste: left != null ? left : null, parMois: d.searches_per_month != null ? d.searches_per_month : null }
  } catch (e) { return { reste: null } }
}

// Numéros de ville d'Omio (trains et cars) pour les villes que Wayline ne connaît pas déjà : lus sur la page publique du trajet.
async function omioIds(a, b) {
  if (![a, b].every((x) => /^[a-z][a-z0-9-]{1,40}$/.test(x || ''))) return null
  for (const mode of ['trains', 'buses']) {
    const r = await fetch(`https://www.omio.com/${mode}/${a}/${b}`, { headers: { accept: 'text/html', 'accept-language': 'en' } })
    if (!r.ok) continue
    const h = await r.text()
    for (const m of h.matchAll(/Y29ubmVjdGlvbl9wYWdl[A-Za-z0-9+/=]*/g)) { // « connection_page.com.train.379727.379604 » en base64
      try { const x = /\.(\d{4,8})\.(\d{4,8})$/.exec(atob(m[0])); if (x) return { from: x[1], to: x[2] } } catch (e) {}
    }
    const f = /departure_fk\D{1,30}(\d{4,8})/.exec(h), t = /arrival_fk\D{1,30}(\d{4,8})/.exec(h)
    if (f && t) return { from: f[1], to: t[1] }
  }
  return null
}
