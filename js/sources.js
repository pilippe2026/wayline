// Wayline : liens de recherche préremplis (vérifiés) et fiabilité des sites de réservation.
// Chaque lien ouvre directement la page de résultats avec les villes, la date et les voyageurs.
'use strict'

/* ---------- Fiabilité des sites ---------- */
// officiel : le transporteur ou l'hôtelier lui-même ; fiable : grande plateforme reconnue, service client joignable ;
// prudence : agence en ligne souvent critiquée (frais ajoutés, remboursements difficiles, correspondances non garanties) ;
// inconnu : site que Wayline ne connaît pas.
const TRUST_LV = {
  officiel: { n: 'Site officiel', rank: 0, k: 1, cls: 'ok' },
  fiable: { n: 'Site fiable', rank: 1, k: 1, cls: 'ok' },
  inconnu: { n: 'Site non vérifié', rank: 2, k: 1.10, cls: 'soft' },
  prudence: { n: 'Prudence', rank: 3, k: 1.15, cls: 'warn' },
}
const TRUST_SITES = [
  // Transporteurs (sites officiels)
  ['officiel', /(^|\.)(sncf-connect\.com|sncf\.com|ouigo\.com|ter\.sncf\.com|eurostar\.com|trenitalia\.com|italotreno\.(it|com)|renfe\.com|iryo\.eu|bahn\.(de|com)|sbb\.ch|cff\.ch|obb\.at|oebb\.at|ns\.nl|nsinternational\.com|b-europe\.com|sncb\.be|belgiantrain\.be|cp\.pt|cd\.cz|intercity\.pl|mav\.hu|sj\.se|dsb\.dk|vy\.no|nationalrail\.co\.uk|lner\.co\.uk|avanti(westcoast)?\.co\.uk|jrailpass\.com|jr-central\.co\.jp|smartex\.jp|amtrak\.com|viarail\.ca|flixbus\.[a-z.]+|global\.flixbus\.com|blablacarbus\.[a-z.]+|alsa\.(es|com)|airfrance\.[a-z.]+|klm\.[a-z.]+|transavia\.com|easyjet\.com|ryanair\.com|vueling\.com|iberia\.com|iberiaexpress\.com|volotea\.com|lufthansa\.com|eurowings\.com|swiss\.com|austrian\.com|brusselsairlines\.com|britishairways\.com|aerlingus\.com|tap(airportugal)?\.com|flytap\.com|ita-airways\.com|aegeanair\.com|wizzair\.com|norwegian\.com|flysas\.com|finnair\.com|lot\.com|turkishairlines\.com|emirates\.com|qatarairways\.com|ana\.co\.jp|jal\.co\.jp|delta\.com|united\.com|aa\.com|aircanada\.com|airtransat\.com|corsair\.fr|frenchbee\.com|airalgerie\.dz|royalairmaroc\.com|binter\.es|condor\.com|jet2\.com|accor\.com|all\.accor\.com|marriott\.com|hilton\.com|ihg\.com|hyatt\.com|bestwestern\.[a-z.]+|hotel-bb\.com|radissonhotels\.com|melia\.com|nh-hotels\.[a-z]+|premierinn\.com|campanile\.com|kyriad\.com|logishotels\.com)$/],
  // Grandes plateformes reconnues
  ['fiable', /(^|\.)(booking\.com|airbnb\.[a-z.]+|abritel\.fr|vrbo\.com|expedia\.[a-z.]+|hotels\.com|agoda\.com|hostelworld\.com|trip\.com|skyscanner\.[a-z.]+|kayak\.[a-z.]+|momondo\.[a-z.]+|google\.[a-z.]+|blablacar\.[a-z.]+|thetrainline\.com|trainline\.[a-z.]+|omio\.[a-z.]+|rome2rio\.com|liligo\.[a-z]+|directferries\.[a-z.]+|ferryhopper\.com|getyourguide\.[a-z.]+)$/],
  // Agences souvent critiquées : on ne les écarte pas, mais il faut un vrai écart de prix pour les préférer
  ['prudence', /(^|\.)(kiwi\.com|edreams\.[a-z.]+|opodo\.[a-z.]+|govoyages\.com|gotogate\.[a-z.]+|mytrip\.com|flightnetwork\.com|budgetair\.[a-z.]+|travelgenio\.[a-z.]+|bravofly\.[a-z.]+|rumbo\.[a-z.]+|lastminute\.com|vola\.[a-z]+|trip\.ru|fly\.com|cheapoair\.com|onetravel\.com|tripsta\.[a-z.]+|travel2be\.[a-z.]+|supersaver\.[a-z.]+|seat24\.[a-z.]+|airfasttickets\.com|kissandfly\.[a-z.]+)$/],
]
const TRUST_NAMES = [ // si l'adresse manque, on reconnaît le nom donné par la recherche
  ['officiel', /\b(sncf|ouigo|tgv|eurostar|trenitalia|italo|renfe|iryo|deutsche bahn|sbb|cff|öbb|obb|flixbus|alsa|air france|klm|transavia|easyjet|ryanair|vueling|iberia|volotea|lufthansa|eurowings|swiss|british airways|tap|ita airways|aegean|wizz|norwegian|amtrak|via rail|jr |accor|ibis|novotel|mercure|marriott|hilton|ihg|hyatt|best western|b&b hotels)\b/i],
  ['fiable', /\b(booking|airbnb|abritel|vrbo|expedia|hotels\.com|agoda|hostelworld|trip\.com|skyscanner|kayak|momondo|google|blablacar|trainline|omio|rome2rio|liligo|direct ?ferries|ferryhopper)\b/i],
  ['prudence', /\b(kiwi|edreams|opodo|go ?voyages|gotogate|mytrip|flightnetwork|budgetair|travelgenio|bravofly|rumbo|lastminute)\b/i],
]
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\d?\./, '') } catch (e) { return '' } }
function trustOf(url, source) {
  const h = hostOf(url || '')
  if (h) for (const [lvl, re] of TRUST_SITES) if (re.test(h)) return lvl
  const s = String(source || '')
  if (s) for (const [lvl, re] of TRUST_NAMES) if (re.test(s)) return lvl
  return 'inconnu'
}
// Prix corrigé par la fiabilité : un site « prudence » doit être plus de 15 % moins cher pour passer devant un site fiable.
const trustPrice = (price, lvl) => price * (TRUST_LV[lvl] || TRUST_LV.inconnu).k
function rankOffers(opts, priceOf, byPrice) {
  const p = (o) => { const v = priceOf(o); return v > 0 ? v : null }
  const idx = new Map(opts.map((o, n) => [o, n]))
  return opts.slice().sort((a, b) => {
    const ta = TRUST_LV[a.trust] || TRUST_LV.inconnu, tb = TRUST_LV[b.trust] || TRUST_LV.inconnu
    if (byPrice) {
      const pa = p(a), pb = p(b)
      if (pa != null && pb != null && pa !== pb) return trustPrice(pa, a.trust) - trustPrice(pb, b.trust)
      if ((pa == null) !== (pb == null)) return pa == null ? 1 : -1
    }
    if (ta.rank >= 3 || tb.rank >= 3) if (ta.rank !== tb.rank) return ta.rank - tb.rank // les sites « prudence » après les autres
    return idx.get(a) - idx.get(b) // sinon, l'ordre recommandé par la recherche
  })
}
const trustTag = (lvl) => { const t = TRUST_LV[lvl]; return t ? `<span class="tag ${t.cls}" title="${lvl === 'prudence' ? 'Agence souvent critiquée : vérifiez les frais, les bagages et les conditions de remboursement' : lvl === 'inconnu' ? 'Site que Wayline ne connaît pas : vérifiez les avis avant de payer' : 'Site reconnu'}">${t.n}</span>` : '' }

/* ---------- Codes d'aéroport (Skyscanner) des villes intégrées ---------- */
// Code de ville quand il y a plusieurs aéroports (pari = tous les aéroports de Paris).
const AIRPORTS = { paris: 'pari', lyon: 'lys', marseille: 'mrs', nice: 'nce', bordeaux: 'bod', lille: 'lil', nantes: 'nte', strasbourg: 'sxb', toulouse: 'tls', montpellier: 'mpl',
  londres: 'lond', edimbourg: 'edi', amsterdam: 'ams', bruxelles: 'bru', berlin: 'ber', munich: 'muc', vienne: 'vie', prague: 'prg', budapest: 'bud', zurich: 'zrh', geneve: 'gva',
  copenhague: 'cph', stockholm: 'arn', lisbonne: 'lis', porto: 'opo', madrid: 'mad', barcelone: 'bcn', seville: 'svq', valence: 'vlc', grenade: 'grx', rome: 'rome', florence: 'flr',
  venise: 'vce', milan: 'mila', naples: 'nap', bologne: 'blq', turin: 'trn', athenes: 'ath', dubrovnik: 'dbv', split: 'spu', cracovie: 'krk', marrakech: 'rak', tokyo: 'tyoa',
  kyoto: 'kix', osaka: 'osaa', hiroshima: 'hij', newyork: 'nyca', boston: 'bos', washington: 'wasa', montreal: 'yul', bangkok: 'bkk' }
const iataOk = (s) => /^[a-z]{3,4}$/i.test(String(s || ''))
function airportOf(key, leg, side) {
  const hub = leg && hubFor(key, side === 'from' ? leg.to : leg.from); if (hub && hub.only) return AIRPORTS[hub.k] || hubIds(hub.k)[0].toLowerCase() // petite ville : vols depuis le grand aéroport relié
  const fromAi = leg && leg.iata && leg.iata[side]
  const near = !AIRPORTS[key] && !iataOk(fromAi) && CITIES[key] && CITIES[key].custom ? airportsNear(CITIES[key])[0] : null
  return AIRPORTS[key] || (iataOk(fromAi) ? String(fromAi).toLowerCase() : near ? near.id.toLowerCase() : null)
}

/* ---------- Liens préremplis ---------- */
// Vérifiés le 17/12/2026 : ils ouvrent la page de résultats avec trajet, date et voyageurs.
const yymmdd = (d) => d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10)
function legLinks(t, hh, i) {
  const enc = encodeURIComponent, c = hhCounts(hh), l = t.legs[i], A = CITIES[l.from], B = CITIES[l.to], m = (l.opt && l.opt.mode) || 'train'
  const out = []
  const sky = () => {
    const a = airportOf(l.from, l, 'from'), b = airportOf(l.to, l, 'to')
    if (!a || !b || A.ap === null || B.ap === null) return null
    const kids = c.kids.length ? '&childrenv2=' + c.kids.map((x) => Math.max(0, Math.min(17, x))).join('|') : ''
    return { p: 'Skyscanner', trust: 'fiable', why: 'compare les compagnies et les agences', url: `https://www.skyscanner.fr/transport/vols/${a}/${b}/${yymmdd(l.date)}/?adultsv2=${c.adults}${kids}&cabinclass=economy&rtn=0&preferdirects=false` }
  }
  const bla = () => (A.r === B.r && !A.island && !B.island && ['eu', 'af', 'tr'].includes(A.r))
    ? { p: 'BlaBlaCar', trust: 'fiable', why: 'trains, cars et covoiturage avec les prix', url: `https://www.blablacar.fr/search?fn=${enc(A.n)}&tn=${enc(B.n)}&fc=${A.lat}%2C${A.lon}&tc=${B.lat}%2C${B.lon}&db=${l.date}&seats=${Math.max(1, Math.min(8, c.persons))}&search_origin=SEARCH` }
    : null
  const r2r = { p: 'Rome2Rio', trust: 'fiable', why: 'toutes les façons de faire ce trajet', url: `https://www.rome2rio.com/fr/map/${enc(A.n)}/${enc(B.n)}` }
  if (m === 'avion') out.push(sky(), bla(), r2r)
  else if (m === 'voiture') out.push({ p: 'Google Maps', trust: 'fiable', why: 'itinéraire en voiture', url: `https://www.google.com/maps/dir/?api=1&origin=${enc(A.n)}&destination=${enc(B.n)}&travelmode=driving` }, bla())
  else out.push(bla(), sky(), r2r)
  return out.filter(Boolean)
}
function stayLinks(t, hh, i) {
  const enc = encodeURIComponent, c = hhCounts(hh), s = t.stops[i].stay, city = CITIES[s.city].n, out = addDays(s.from, s.nights)
  const booking = { p: 'Booking.com', trust: 'fiable', why: 'hôtels et appartements, souvent annulables', url: `https://www.booking.com/searchresults.fr.html?ss=${enc(city)}&checkin=${s.from}&checkout=${out}&group_adults=${c.adults}&no_rooms=${s.units}&group_children=${c.kids.length}${c.kids.map((a) => '&age=' + a).join('')}&lang=fr&selected_currency=EUR` }
  const airbnb = { p: 'Airbnb', trust: 'fiable', why: 'logements entiers pour les familles', url: `https://www.airbnb.fr/s/${enc(city)}/homes?checkin=${s.from}&checkout=${out}&adults=${c.adults}&children=${c.kids.filter((a) => a >= 2).length}&infants=${c.babies}` }
  return s.tier === 'confort' ? [airbnb, booking] : [booking, airbnb]
}
// Une adresse trouvée par l'IA qui mène à l'accueil d'un site (sans la recherche) est remplacée par le lien prérempli du même site.
function isHomeUrl(u) {
  try { const x = new URL(u); return x.pathname.replace(/\/(fr|fr-fr|en|index\.html?)?\/?$/i, '') === '' && !x.search } catch (e) { return true }
}
function fixUrl(url, links) {
  if (!url) return null
  if (!isHomeUrl(url)) return url
  const h = hostOf(url), same = links.find((x) => { const lh = hostOf(x.url); return lh && (lh === h || lh.split('.').slice(-2).join('.') === h.split('.').slice(-2).join('.')) })
  return same ? same.url : null
}
