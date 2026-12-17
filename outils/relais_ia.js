/* =====================================================================
   WAYLINE – SERVEUR RELAIS DES RECHERCHES RÉELLES (V1.4, même modèle que ScaniBook)
   À quoi ça sert : pour les bêta-testeurs et la version publique, la clé API Claude ne doit
   pas être dans l'application. Ce petit serveur la garde et transmet les recherches de Wayline.
   Dans l'application : Réglages › Recherches réelles › « Serveur relais » (adresse) et code d'accès.
   Déploiement (Cloudflare Workers, offre gratuite) :
     1. Créer un Worker, coller ce fichier.
     2. Variables secrètes : ANTHROPIC_KEY (clé Claude), RELAIS_CODE (le code d'accès saisi dans
        l'application), ORIGINE (https://pilippe2026.github.io).
     3. Facultatif : un espace KV « QUOTA » et MAX_JOUR pour limiter les recherches par jour et par code.
   Route : /anthropic/v1/messages → api.anthropic.com
   ===================================================================== */
export default {
  async fetch(req, env) {
    const origin = env.ORIGINE || '*'
    const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type, anthropic-version, x-wayline-relais', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
    const json = (status, message) => new Response(JSON.stringify({ error: { message } }), { status, headers: { ...cors, 'content-type': 'application/json' } })
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
    if (req.method !== 'POST') return json(405, 'POST seulement')
    const code = req.headers.get('x-wayline-relais') || ''
    if (env.RELAIS_CODE && code !== env.RELAIS_CODE) return json(403, 'Code d’accès au relais refusé')
    if (new URL(req.url).pathname !== '/anthropic/v1/messages') return json(404, 'Route inconnue')
    if (env.QUOTA && env.MAX_JOUR) { // plafond de recherches par jour et par code
      const k = new Date().toISOString().slice(0, 10) + ':' + code, n = +(await env.QUOTA.get(k) || 0)
      if (n >= +env.MAX_JOUR) return json(429, 'Quota journalier de recherches atteint')
      await env.QUOTA.put(k, String(n + 1), { expirationTtl: 172800 })
    }
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', body: await req.text(),
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_KEY, 'anthropic-version': req.headers.get('anthropic-version') || '2026-10-21' },
    })
    return new Response(r.body, { status: r.status, headers: { ...cors, 'content-type': 'application/json' } })
  },
}
