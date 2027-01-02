/* =====================================================================
   WAYLINE V2.0 – LES VRAIES OFFRES, SANS IA
   Avant : une IA (Gemini) lisait des pages web et recopiait les prix. Google a fermé cette recherche
   aux nouvelles clés gratuites, et une IA ne voit pas les prix du jour à vos dates.
   Maintenant : Wayline interroge directement les moteurs de réservation, avec vos dates et vos voyageurs :
     vols → Google Flights et Skyscanner (compagnies et agences) ; trains et cars → Omio (transporteurs européens) ;
     logements → Booking.com, Airbnb et Skyscanner Hôtels (plusieurs sites de réservation) ; secours : Google Hotels.
     La même offre vue sur plusieurs sites n'apparaît qu'une fois, au meilleur prix (V2.1).
   Les réponses sont des données structurées (prix, horaires, liens), jamais du texte interprété.
   L'accès passe par SerpApi (offre gratuite : 250 recherches par mois) et par le relais (dossier relais/),
   qui garde la clé. Chaque trajet ou logement est cherché séparément : un échec n'arrête pas les autres,
   et sa raison est affichée.
   Chargé après live.js, avant cloud.js ; partage ses variables globales.
   ===================================================================== */
'use strict'

const SRK = { url: 'wayline.src.url', code: 'wayline.src.code', wide: 'wayline.src.wide', level: 'wayline.src.niveau', left: 'wayline.src.reste', used: 'wayline.src.usage', cap: 'wayline.src.part', ia: 'wayline.src.ia', sky: 'wayline.src.sky' }
const month = () => todayIso().slice(0, 7)
const LEVELS = { eco: ['Économe', '1 site par élément'], malin: ['Malin', 'selon le montant'], complet: ['Complet', 'tous les sites'] }
const SR = {
  get url() { const u = LS.get(SRK.url).trim().replace(/\/+$/, ''); return u && !/^https?:\/\//i.test(u) ? 'https://' + u : u },
  get code() { return LS.get(SRK.code).trim() },
  // eco : un site par élément ; malin : deux sites là où ils se complètent ; complet : tous les sites. Presque plus de recherches gratuites : eco d'office.
  get choice() { const v = LS.get(SRK.level); return LEVELS[v] ? v : LS.get(SRK.wide) === '0' ? 'eco' : 'malin' },
  get level() { return SR.force || (SR.left != null && SR.left < 40 ? 'eco' : SR.choice) },
  get left() { const x = LS.json(SRK.left); return x && x.m === month() ? x.n : null },
  set left(n) { if (n != null) LS.set(SRK.left, JSON.stringify({ m: month(), n })) },
  get used() { const x = LS.json(SRK.used); return x && x.m === month() ? x.n : 0 },
  get cap() { return Number(LS.get(SRK.cap)) || 0 }, // part du quota accordée à un testeur invité
  force: '', err: '', msg: '', timeout: 75000,
}
const srcReady = () => !!(/^https:\/\/[^/\s]+\.[^/\s]+/i.test(SR.url) && SR.code)
const SRC_DEPLOY = 'https://deploy.workers.cloudflare.com/?url=https://github.com/pilippe2026/wayline'

/* ---------- Codes des villes ---------- */
// Aéroports (codes IATA) pour Google Flights ; plusieurs aéroports séparés par une virgule. Sans aéroport : le plus proche.
const GAIR = Object.fromEntries(`paris CDG,ORY|lyon LYS|marseille MRS|nice NCE|bordeaux BOD|lille LIL|nantes NTE|strasbourg SXB|toulouse TLS|montpellier MPL|londres LHR,LGW,STN,LTN,LCY|edimbourg EDI|amsterdam AMS|bruxelles BRU,CRL|bruges BRU|berlin BER|munich MUC|vienne VIE|prague PRG|budapest BUD|zurich ZRH|geneve GVA|copenhague CPH|stockholm ARN|lisbonne LIS|porto OPO|madrid MAD|barcelone BCN|seville SVQ|valence VLC|grenade GRX|rome FCO,CIA|florence FLR|venise VCE,TSF|milan MXP,LIN,BGY|naples NAP|bologne BLQ|turin TRN|athenes ATH|dubrovnik DBV|split SPU|cracovie KRK|marrakech RAK|tokyo HND,NRT|kyoto KIX,ITM|osaka KIX,ITM|hiroshima HIJ|newyork JFK,EWR,LGA|boston BOS|washington IAD,DCA,BWI|montreal YUL|bangkok BKK,DMK
rennes RNS|annecy GVA|avignon MRS|biarritz BIQ|la rochelle LRH|ajaccio AJA|monaco NCE|luxembourg LUX|anvers BRU|gand BRU|rotterdam RTM|la haye RTM,AMS|hambourg HAM|cologne CGN|francfort FRA|dresde DRS|heidelberg FRA|salzbourg SZG|innsbruck INN|bale BSL|lausanne GVA|lucerne ZRH|zermatt GVA|interlaken BRN,ZRH|oslo OSL|bergen BGO|helsinki HEL|rovaniemi RVN|reykjavik KEF|dublin DUB|galway SNN|manchester MAN|liverpool LPL,MAN|bath BRS|oxford LHR|glasgow GLA|york LBA|varsovie WAW,WMI|gdansk GDN|wroclaw WRO|bratislava BTS,VIE|ljubljana LJU|zagreb ZAG|zadar ZAD|belgrade BEG|sarajevo SJJ|kotor TIV|tirana TIA|skopje SKP|sofia SOF|bucarest OTP|brasov GHV|thessalonique SKG|santorin JTR|mykonos JMK|heraklion HER|corfou CFU|istanbul IST,SAW|cappadoce NAV,ASR|antalya AYT|nicosie LCA|malte MLA|palerme PMO|catane CTA|cagliari CAG|verone VRN|pise PSA|sienne FLR|genes GOA|come MXP|amalfi NAP|bari BRI|bilbao BIO|saint-sebastien EAS,BIQ|malaga AGP|cordoue SVQ|palma PMI|ibiza IBZ|tenerife TFS,TFN|las palmas LPA|saint-jacques SCQ|faro FAO|funchal FNC|ponta delgada PDL|sintra LIS|tallinn TLL|riga RIX|vilnius VNO
casablanca CMN|fes FEZ|agadir AGA|essaouira ESU|tanger TNG|tunis TUN|djerba DJE|alger ALG|le caire CAI|louxor LXR|hurghada HRG|dakar DSS|abidjan ABJ|nairobi NBO|zanzibar ZNZ|le cap CPT|johannesburg JNB|maurice MRU|la reunion RUN|antananarivo TNR|seychelles SEZ|dubai DXB|abou dabi AUH|doha DOH|mascate MCT|amman AMM|petra AMM|tel aviv TLV|jerusalem TLV|beyrouth BEY|seoul ICN,GMP|busan PUS|gyeongju PUS|jeju CJU|incheon ICN|sapporo CTS|nara KIX,ITM|kanazawa KMQ|fukuoka FUK|nagoya NGO|hakone HND|okinawa OKA|takayama NGO|pekin PEK,PKX|shanghai PVG,SHA|xian XIY|chengdu TFU,CTU|guilin KWL|hong kong HKG|macao MFM|taipei TPE,TSA|oulan-bator UBN|chiang mai CNX|phuket HKT|krabi KBV|koh samui USM|hanoi HAN|baie d halong HAN,HPH|ho chi minh SGN|hoi an DAD|hue HUI|siem reap SAI|phnom penh KTI|luang prabang LPQ|vientiane VTE|kuala lumpur KUL|penang PEN|langkawi LGK|singapour SIN|bali DPS|jakarta CGK|yogyakarta YIA|manille MNL|cebu CEB|palawan PPS|delhi DEL|mumbai BOM|jaipur JAI|agra DEL|goa GOI,GOX|varanasi VNS|udaipur UDR|kochi COK|bangalore BLR|katmandou KTM|colombo CMB|kandy CMB|male MLE|tachkent TAS|samarcande SKD
los angeles LAX|san francisco SFO,OAK|las vegas LAS|san diego SAN|seattle SEA|chicago ORD,MDW|miami MIA,FLL|orlando MCO|la nouvelle-orleans MSY|nashville BNA|philadelphie PHL|denver DEN|phoenix PHX|grand canyon FLG|honolulu HNL|austin AUS|quebec YQB|toronto YYZ|vancouver YVR|ottawa YOW|banff YYC|mexico MEX,NLU|cancun CUN|tulum TQO,CUN|oaxaca OAX|la havane HAV|punta cana PUJ|pointe-a-pitre PTP|fort-de-france FDF|san jose SJO|panama PTY|bogota BOG|carthagene CTG|medellin MDE|lima LIM|cusco CUZ|quito UIO|la paz LPB|santiago SCL|buenos aires EZE,AEP|ushuaia USH|rio de janeiro GIG,SDU|sao paulo GRU,CGH|salvador SSA|montevideo MVD|sydney SYD|melbourne MEL|brisbane BNE|cairns CNS|perth PER|auckland AKL|queenstown ZQN|wellington WLG|papeete PPT|noumea NOU|fidji NAN`
  .split(/[|\n]/).map((x) => { const i = x.lastIndexOf(' '); return [x.slice(0, i), x.slice(i + 1)] }))
// Villes d'Omio (trains, cars), relevées sur omio.com le 22/12/2026. Les autres sont demandées au relais.
const OMIO = { 'x-poitiers-fr': '379749', paris: '379727', lyon: '379604', marseille: '379620', nice: '379691', bordeaux: '379252', toulouse: '379922', lille: '379577', strasbourg: '379901', nantes: '379683', montpellier: '379668',
  londres: '380553', edimbourg: '380324', amsterdam: '393153', bruxelles: '369233', bruges: '367310', berlin: '376217', munich: '376946', vienne: '368571', prague: '375859', budapest: '383168', geneve: '373096', zurich: '373297',
  copenhague: '377541', stockholm: '406057', lisbonne: '398773', porto: '398868', madrid: '378655', barcelone: '378468', seville: '378797', valence: '378849', grenade: '378585',
  rome: '388498', florence: '388058', venise: '388743', milan: '388252', naples: '388317', bologne: '387787', turin: '388718', cracovie: '398202', varsovie: '398532', split: '383018', dubrovnik: '382982' }
// Noms anglais, pour retrouver la page du trajet sur omio.com.
const EN = { londres: 'london', edimbourg: 'edinburgh', bruxelles: 'brussels', vienne: 'vienna', geneve: 'geneva', copenhague: 'copenhagen', lisbonne: 'lisbon', barcelone: 'barcelona', valence: 'valencia', grenade: 'granada', venise: 'venice', bologne: 'bologna', athenes: 'athens', cracovie: 'krakow',
  anvers: 'antwerp', gand: 'ghent', 'la haye': 'the-hague', hambourg: 'hamburg', francfort: 'frankfurt', dresde: 'dresden', salzbourg: 'salzburg', bale: 'basel', varsovie: 'warsaw', bucarest: 'bucharest', thessalonique: 'thessaloniki', palerme: 'palermo', catane: 'catania', verone: 'verona', pise: 'pisa', sienne: 'siena', genes: 'genoa', come: 'como', 'saint-sebastien': 'san-sebastian', cordoue: 'cordoba', 'saint-jacques': 'santiago-de-compostela', newyork: 'new-york', philadelphie: 'philadelphia' }
const omioSlug = (k) => EN[k] || norm(CITIES[k].n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
function countryName(k) { const cc = CITIES[k].cc; try { return cc ? new Intl.DisplayNames(['fr'], { type: 'region' }).of(cc) : '' } catch (e) { return cc || '' } }
const placeQ = (k) => [CITIES[k].n, countryName(k)].filter(Boolean).join(', ')

/* ---------- Appel du relais ---------- */
// stop : la cause touche toutes les recherches (code, clé, quota) ; inutile de continuer.
class SrcError extends Error { constructor(m, stop) { super(m); this.stop = !!stop } }
async function srcGet(path, params) {
  const q = new URLSearchParams(params || {}).toString(), paid = path === '/offres'
  if (paid && SR.cap && SR.used >= SR.cap) throw new SrcError('votre part de recherches de testeur est utilisée pour ce mois', true)
  for (let a = 0; ; a++) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), SR.timeout)
    let r, d
    try {
      r = await fetch(SR.url + path + (q ? '?' + q : ''), { headers: { 'x-wayline-relais': SR.code }, signal: ctl.signal })
      d = await r.json().catch(() => null)
    } catch (e) {
      clearTimeout(tm)
      if (!navigator.onLine) throw new SrcError('pas de connexion internet', true)
      if (a < 1) continue
      if (e.name === 'AbortError') throw new SrcError('le site n\'a pas répondu à temps')
      // Quelque chose répond à cette adresse sans être le relais (par exemple l'application, installée par erreur) ?
      const alive = await fetch(SR.url + '/', { mode: 'no-cors', cache: 'no-store' }).then(() => true, () => false)
      throw new SrcError(alive ? 'une page répond à cette adresse, mais ce n\'est pas le relais' : 'aucun relais à cette adresse : vérifiez-la dans Réglages', true)
    }
    clearTimeout(tm)
    const e = d && d.error, msg = String((e && e.message) || (typeof e === 'string' ? e : '')), code = e && e.code
    if (code === 'code') throw new SrcError('code d\'accès au relais refusé : vérifiez-le dans Réglages', true)
    if (code === 'moteur') throw new SrcError('relais trop ancien : réinstallez-le depuis Réglages')
    if (code === 'config') throw new SrcError(msg, true)
    if (r.status === 401 || /invalid api key/i.test(msg)) throw new SrcError('clé SerpApi refusée : corrigez SERPAPI_KEY dans le relais', true)
    if (/run out of searches|searches? (limit|left)/i.test(msg)) throw new SrcError('les recherches gratuites du mois sont épuisées', true)
    if (r.status === 429) throw new SrcError('limite horaire de recherches atteinte : réessayez dans une heure', true)
    if (paid && r.headers.get('x-wayline-memoire') !== 'oui') LS.set(SRK.used, JSON.stringify({ m: month(), n: SR.used + 1 })) // ce que cet appareil a consommé
    if (/hasn't returned any results|no results|didn't return any/i.test(msg)) return {}
    if (!d && r.status < 500) throw new SrcError('une page répond à cette adresse, mais ce n\'est pas le relais', true) // le relais répond toujours en JSON
    if (r.status >= 500 && a < 1) continue
    if (!r.ok || !d || msg) throw new SrcError(msg ? 'refus du site : ' + msg.slice(0, 140) : 'le site a répondu une erreur (' + r.status + ')')
    return d
  }
}
async function srcCached(name, params, map, fresh, max = 40) { // on garde le résultat trié (pas la réponse brute, trop lourde) pendant 24 h
  const k = 'src:' + hash(name + SR.url + JSON.stringify(params)), hit = !fresh && cacheGet(k, KEEP_MS)
  if (hit) return hit
  const out = map(await srcGet('/offres', fresh ? Object.assign({ frais: 1 }, params) : params)).slice(0, max)
  if (out.length) cachePut(k, out)
  return out
}

/* ---------- Lecture des réponses ---------- */
function money(v) { // 1076.3 ; « 1 234,50 € » ; « $1,076.30 » ; « 1.234 € »
  if (typeof v === 'number') return isFinite(v) ? v : null
  let s = String(v == null ? '' : v).replace(/[^\d.,]/g, ''); if (!/\d/.test(s)) return null
  const m = /[.,](\d{1,2})$/.exec(s), dec = m ? m[1] : ''
  s = (m ? s.slice(0, m.index) : s).replace(/[.,]/g, '')
  return Number((s || '0') + (dec ? '.' + dec : ''))
}
const gpsOf = (x) => { const g = x.gps_coordinates || {}, a = Number(g.latitude), o = Number(g.longitude); return a && o ? { lat: a, lon: o } : null } // position du logement, pour les liaisons
const dayOf = (s) => (/^\d{4}-\d{2}-\d{2}/.exec(String(s || '')) || [])[0], clockOf = (s) => (/\d{1,2}:\d{2}/.exec(String(s || '')) || [])[0]
function paxFlight(hh) { // Google Flights : adulte dès 12 ans, bébé de moins de 2 ans sur les genoux (un par adulte)
  const c = hhCounts(hh), teens = c.kids.filter((a) => a >= 12).length, kids = c.kids.filter((a) => a >= 2 && a < 12).length, lap = Math.min(c.babies, c.adults), seat = c.babies - lap
  if (c.total > 9) throw new SrcError('plus de 9 voyageurs : les sites demandent de réserver en plusieurs fois')
  const p = { adults: c.adults + teens }; if (kids) p.children = kids; if (lap) p.infants_on_lap = lap; if (seat) p.infants_in_seat = seat
  return p
}
// Ce que Google dit du prix (bas, habituel, élevé) ; rien quand il ne se prononce pas.
function insOf(p) {
  if (!p) return null
  const r = p.typical_price_range || [], lo = money(r[0]), hi = money(r[1]), level = ['low', 'typical', 'high'].includes(p.price_level) ? p.price_level : null
  return level || (lo && hi) ? { level, low: money(p.lowest_price), lo: lo || null, hi: hi || null } : null
}
function flightOffers(d) {
  const url = (d.search_metadata || {}).google_flights_url || null, ins = insOf(d.price_insights)
  return [...(d.best_flights || []), ...(d.other_flights || [])].map((x) => {
    const f = x.flights || [], a = f[0], z = f[f.length - 1], price = money(x.price); if (!a || !z || !price) return null
    const A = a.departure_airport || {}, Z = z.arrival_airport || {}, lay = x.layovers || []
    return { mode: 'avion', operator: [...new Set(f.map((s) => s.airline).filter(Boolean))].join(' + '), name: f.map((s) => s.flight_number).filter(Boolean).join(' / '), dep: clockOf(A.time), arr: clockOf(Z.time),
      arrDayOffset: dayOf(A.time) && dayOf(Z.time) ? diffDays(dayOf(A.time), dayOf(Z.time)) : 0, durationMin: x.total_duration, changes: f.length - 1, conn: lay.length ? Math.min(...lay.map((l) => l.duration || 999)) : 0,
      depStation: `${A.name || ''} (${A.id || ''})`, arrStation: `${Z.name || ''} (${Z.id || ''})`, price, url, source: 'Google Flights', token: x.departure_token || null, book: x.booking_token || null, ins }
  }).filter(Boolean)
}
function omioOffers(d) {
  const out = [], MODE = { trains: 'train', buses: 'bus', flights: 'avion' }
  for (const k of Object.keys(MODE)) for (const x of d[k] || []) {
    const A = x.departure_station || {}, Z = x.arrival_station || {}, price = money(x.price)
    if (!price || x.car_pooling || x.alternative_route || !clockOf(A.time)) continue
    const seg = x.segments || [], lay = x.layovers || []
    out.push({ mode: MODE[k], operator: (x.companies || []).map((c) => c.name).filter(Boolean).join(' + ') || x.company || '', name: seg.map((s) => s.transport_id).filter(Boolean).join(' / '), dep: clockOf(A.time), arr: clockOf(Z.time),
      arrDayOffset: dayOf(A.time) && dayOf(Z.time) ? diffDays(dayOf(A.time), dayOf(Z.time)) : 0, durationMin: x.total_duration, changes: Math.max(0, (seg.length || 1) - 1), conn: lay.length ? Math.min(...lay.map((l) => l.duration || 999)) : 0,
      depStation: A.name, arrStation: Z.name, price, url: x.booking_link || null, source: 'Omio', note: x.tickets_left ? `Plus que ${x.tickets_left} place${x.tickets_left > 1 ? 's' : ''} à ce prix` : '' })
  }
  return out
}
function bookingOffers(d) {
  return (d.properties || []).map((x) => {
    const base = money(x.extracted_price != null ? x.extracted_price : x.price); if (x.sold_out || !x.name || !base) return null
    const tax = money(x.extracted_taxes_and_fees != null ? x.extracted_taxes_and_fees : x.taxes_and_fees) || 0
    return { name: x.name, type: x.type || '', neighborhood: x.location || '', priceTotal: Math.round(base + tax), gps: gpsOf(x), cancellable: !!x.free_cancellation && !(Date.parse(x.free_cancellation_until) < Date.now()), cancelUntil: Date.parse(x.free_cancellation_until) ? x.free_cancellation_until : null, noPrepay: x.no_prepayment === true, meal: x.meal_plan || '', taxIn: true, score: x.rating || null, rating: x.rating ? `${String(x.rating).replace('.', ',')}/10${x.reviews ? ` (${x.reviews} avis)` : ''}` : '', url: x.link || null, source: 'Booking.com',
      note: [tax ? 'taxes comprises' : '', 'horaires d\'accueil à vérifier'].filter(Boolean).join(', ') }
  }).filter(Boolean)
}
function hotelOffers(d) {
  return (d.properties || []).map((x) => {
    const r = x.total_rate || {}, total = money(r.extracted_after_taxes_fees) || money(r.extracted_lowest) || money(r.extracted_display_price); if (!x.name || !total) return null
    const t24 = (s) => { const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(String(s || '')); return m ? `${String((Number(m[1]) % 12) + (/PM/i.test(m[3] || '') ? 12 : 0) || (m[3] ? 0 : Number(m[1]))).padStart(2, '0')}:${m[2]}` : null }
    return { name: x.name, type: x.type || '', neighborhood: '', priceTotal: Math.round(total), gps: gpsOf(x), checkin: t24(x.check_in_time), checkout: t24(x.check_out_time), cancellable: !!x.free_cancellation, score: x.overall_rating ? x.overall_rating * 2 : null, rating: x.overall_rating ? `${String(x.overall_rating).replace('.', ',')}/5` : '', url: x.link || (d.search_metadata || {}).google_hotels_url || null, source: 'Google Hotels', note: 'horaires d\'accueil à vérifier' }
  }).filter(Boolean)
}

// Skyscanner : prix total du groupe ; en aller-retour, chaque résultat contient déjà son retour (back).
function skyOffers(d) {
  return (d.itineraries || []).map((x) => {
    const sell = (x.booking_options || []).map((b) => ({ agent: b.agent || '', link: b.link, price: money(b.price) })).filter((b) => b.price).sort((a, b) => trustPrice(a.price, trustOf('', a.agent)) - trustPrice(b.price, trustOf('', b.agent)))[0]
    const price = sell ? sell.price : money(x.price); if (!price || x.self_transfer === true) return null
    const leg = (l) => {
      const A = (l || {}).departure_airport || {}, Z = (l || {}).arrival_airport || {}, lay = (l || {}).layovers || []; if (!clockOf(A.time) || !clockOf(Z.time)) return null
      return { mode: 'avion', operator: (l.airlines || []).map((a) => a.name).filter(Boolean).join(' + '), name: (l.flights || []).map((f) => f.flight_number).filter(Boolean).join(' / '), dep: clockOf(A.time), arr: clockOf(Z.time), arrDayOffset: l.days_offset != null ? Number(l.days_offset) || 0 : diffDays(dayOf(A.time), dayOf(Z.time)),
        durationMin: l.duration, changes: typeof l.stops === 'number' ? l.stops : lay.length, conn: lay.length ? Math.min(...lay.map((y) => y.duration || 999)) : 0, depStation: `${A.name || ''} (${A.id || ''})`, arrStation: `${Z.name || ''} (${Z.id || ''})`,
        price, url: (sell && sell.link) || (d.search_metadata || {}).skyscanner_flights_url || null, source: 'Skyscanner', agent: sell ? sell.agent : '', note: sell && sell.agent ? 'Vendu par ' + sell.agent : '' }
    }
    const out = leg((x.legs || [])[0]); if (!out) return null
    if ((x.legs || []).length > 1) { out.back = leg(x.legs[1]); if (!out.back) return null }
    return out
  }).filter(Boolean)
}
function airbnbOffers(d) {
  return (d.organic_results || []).map((x) => {
    const total = money(x.extracted_price != null ? x.extracted_price : x.price); if (!total || !(x.name || x.title)) return null
    return { name: x.name || x.title, type: x.name && x.title ? x.title : '', neighborhood: x.bedrooms ? `${x.bedrooms} chambre${x.bedrooms > 1 ? 's' : ''}` : '', priceTotal: Math.round(total), gps: gpsOf(x), cancellable: !!x.free_cancellation, score: x.rating ? x.rating * 2 : null, rating: x.rating ? `${String(x.rating).replace('.', ',')}/5${x.reviews ? ` (${x.reviews} avis)` : ''}` : '', url: x.link || null, source: 'Airbnb', note: 'horaires d\'accueil à vérifier', rooms: 1 }
  }).filter(Boolean)
}
function skyHotelOffers(d) {
  const tot = (r) => (r ? money(r.extracted_with_taxes_fees) || money(r.extracted_lowest) : null)
  return (d.properties || []).map((x) => {
    const sell = (x.offers || []).map((o) => ({ partner: o.partner || '', link: o.link, price: tot(o.total_rate) })).filter((o) => o.price).sort((a, b) => trustPrice(a.price, trustOf('', a.partner)) - trustPrice(b.price, trustOf('', b.partner)))[0]
    const price = sell ? sell.price : tot(x.total_rate); if (!x.name || !price) return null
    return { name: x.name, type: 'hôtel', neighborhood: x.location || '', priceTotal: Math.round(price), gps: gpsOf(x), cancellable: false, score: x.rating ? x.rating * 2 : null, rating: x.rating ? `${String(x.rating).replace('.', ',')}/5` : '', url: (sell && sell.link) || x.link || null, source: 'Skyscanner', agent: sell ? sell.partner : '', note: [sell && sell.partner ? 'réservation sur ' + sell.partner : '', 'horaires d\'accueil à vérifier'].filter(Boolean).join(', ') }
  }).filter(Boolean)
}

/* ---------- Plusieurs sites à la fois ---------- */
// Tous les sites sont interrogés en même temps ; celui qui échoue est nommé, les autres comptent quand même.
async function compare(sites) {
  const res = await Promise.allSettled(sites.map((s) => s.run())), bad = res.map((r, i) => (r.status === 'rejected' ? { n: sites[i].n, e: r.reason } : null)).filter(Boolean), list = res.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
  const stop = bad.find((x) => x.e.stop); if (stop && !list.length) throw stop.e
  const good = sites.filter((s, i) => res[i].status === 'fulfilled').map((s) => s.n)
  return { list, bad, why: good.length ? `Comparé sur ${good.join(', ')}.${bad.length ? ' ' + bad.map((x) => `${x.n} : ${x.e.message}.`).join(' ') : ''}` : '' }
}
// Même offre sur plusieurs sites : on garde la moins chère et on dit ce que demandent les autres.
function mergeSame(list, keyOf, priceOf) {
  const m = new Map()
  for (const o of list) { const k = keyOf(o); if (!m.has(k)) m.set(k, []); m.get(k).push(o) }
  return [...m.values()].map((g) => {
    g.sort((a, b) => priceOf(a) - priceOf(b)); const best = g[0], seen = new Set([best.source]), also = g.filter((o) => !seen.has(o.source) && seen.add(o.source))
    return also.length ? Object.assign({}, best, { note: [best.note, 'aussi sur ' + also.map((o) => `${o.source} : ${euro(priceOf(o))}`).join(', ')].filter(Boolean).join(' · ') }) : best
  })
}
const skyWait = {}
const skyId = (k) => skyWait[k] || (skyWait[k] = skyId0(k).finally(() => { delete skyWait[k] }))
async function skyId0(k) { // numéro de ville Skyscanner : demandé une seule fois par ville, puis gardé sur l'appareil
  const m = LS.json(SRK.sky) || {}; if (m[k]) return m[k]
  const d = await srcGet('/offres', { engine: 'skyscanner_autocomplete', q: CITIES[k].n, hl: 'fr-FR', gl: 'fr' }), s = (d.suggestions || []).filter((x) => x.id), cc = CITIES[k].cc
  const hit = s.find((x) => x.type === 'city' && (!cc || !x.country_code || x.country_code === cc)) || s.find((x) => cc && x.country_code === cc)
  if (!hit) throw new SrcError(CITIES[k].n + ' y est inconnue')
  LS.set(SRK.sky, JSON.stringify(Object.assign(LS.json(SRK.sky) || {}, { [k]: String(hit.id) }))); return String(hit.id)
}
async function skyFlights(l, hh, ret, fresh) {
  const c = hhCounts(hh), adults = c.adults + c.kids.filter((a) => a > 17).length, kids = c.kids.filter((a) => a <= 17); if (adults > 8 || kids.length > 8) throw new SrcError('trop de voyageurs')
  const [a, b] = await Promise.all([skyId(flyCity(l.from, l.to)), skyId(flyCity(l.to, l.from))]), p = { engine: 'skyscanner_flights', departure_id: a, arrival_id: b, outbound_date: l.date, adults, currency: 'EUR', gl: 'fr', hl: 'fr-FR' }
  if (ret) p.return_date = ret
  if (kids.length) p.children_ages = kids.join(',')
  return srcCached('sky', p, skyOffers, fresh)
}

/* ---------- Choix des meilleures offres ---------- */
let QUICK = null // « Trouver un trajet plus court » : la durée passe avant la priorité habituelle
function legScore(o, hh) {
  const door = (o.durationMin || 0) + (o.mode === 'avion' ? 160 : 40), dep = hm(o.dep) || 0, arr = hm(o.arr) || 0
  // Train manquant : ce vol passe après les trajets complets. À prix égal, le plus court d'abord.
  const pr = QUICK ? 'confort' : S.prefs.priority
  if (pr === 'prix') return o.price + door * 0.02 + (o.gap ? 5000 : 0)
  if (pr === 'temps') return door + (o.gap ? 5000 : 0) + (o.price / Math.max(1, hhCounts(hh).persons)) * 0.1
  return door + (o.gap ? 5000 : 0) + o.changes * 90 + (o.changes && o.conn < 45 ? 60 : 0) + (dep < 420 ? 90 : 0) + (arr >= 1350 || arr < 360 ? 90 : 0) + (o.price / Math.max(1, hhCounts(hh).persons)) * 0.8
}
// Aller-retour : on juge les deux sens. Retour pas encore connu : supposé aussi long que l'aller.
function tripScore(o, hh, l) {
  const b = o.back, h = b && l && groundOk() && hubFor(l.from, l.to), late = h && hubIds(h.k).includes(stCode(b.arrStation)) && hm(b.arr) > 1215 // arrivée trop tardive pour rentrer en train le soir même
  return legScore(o, hh) + (b ? legScore(b, hh) + (late ? 400 : 0) : legScore(Object.assign({}, o, { gap: '' }), hh))
}
// Même aller, plusieurs retours (Skyscanner) : un seul aller proposé, avec ses retours possibles du meilleur au moins bon.
function foldBacks(list, hh, l) {
  const m = new Map(), out = []
  for (const o of list) { if (!o.back) { out.push(o); continue } const k = [o.dep, o.arr, o.arrDayOffset, o.name || o.operator].join('|'); if (!m.has(k)) m.set(k, []); m.get(k).push(o) }
  for (const g of m.values()) { g.sort((a, b) => tripScore(a, hh, l) - tripScore(b, hh, l)); const keep = new Set(g.slice(0, 4)); keep.add(g.reduce((a, b) => (b.price < a.price ? b : a))); out.push(Object.assign({}, g[0], { backs: [...keep].map((x) => x.back) })) }
  return out
}
// Même nuit d'arrivée que le trajet remplacé, si possible : le logement reste valable.
const nightGap = (o, i) => (QUICK && QUICK.off[i] != null && (o.arrDayOffset || 0) !== QUICK.off[i] ? 600 : 0)
function bestLegs(list, hh, score = legScore) {
  const s = mergeSame(list, (o) => [o.mode, o.dep, o.arr, o.changes, o.parts ? o.name : norm(o.operator).slice(0, 4), o.back ? o.back.dep : ''].join('|'), (o) => o.price).sort((a, b) => score(a, hh) - score(b, hh))
  if (!s.length) return []
  const ins = (list.find((o) => o.ins) || {}).ins // l'avis de Google sur ce trajet vaut pour tous les vols, quel que soit le site
  s.forEach((o, i) => { if (o.mode === 'avion' && ins) s[i] = Object.assign({}, o, { ins: Object.assign({}, ins, { p: ticketOnly(o) }) }) })
  const keep = new Set(s.slice(0, 5)); keep.add(s.reduce((a, b) => (b.price < a.price ? b : a)))
  for (const m of Object.keys(MODES)) s.filter((o) => o.mode === m).slice(0, 2).forEach((o) => keep.add(o)) // au moins deux choix par transport
  return s.filter((o) => keep.has(o))
}
function bestStays(list, tier) {
  const w = S.prefs.priority === 'prix' || tier === 'eco' ? 0.08 : tier === 'confort' ? 0.25 : 0.15
  const sc = (o) => o.priceTotal * (1 + Math.max(0, 9 - (o.score || 6.5)) * w)
  const s = mergeSame(list, (o) => norm(o.name).replace(/\b(hotel|the|le|la)\b/g, '').replace(/[^a-z0-9]+/g, ''), (o) => o.priceTotal).sort((a, b) => sc(a) - sc(b)), keep = new Set(s.slice(0, 6))
  for (const src of new Set(s.map((o) => o.source))) s.filter((o) => o.source === src).slice(0, 2).forEach((o) => keep.add(o)) // au moins deux choix par site
  return s.filter((o) => keep.has(o))
}

/* ---------- Une recherche = un trajet ou un logement ---------- */
function checkDate(d) {
  if (d < todayIso()) throw new SrcError('la date est passée')
  if (diffDays(todayIso(), d) > 330) throw new SrcError('les prix ne sont publiés qu\'environ 11 mois à l\'avance')
}
async function airportsFor(k) {
  if (GAIR[k]) return GAIR[k]
  const c = CITIES[k]; if (c.gair) return c.gair
  const near = airportsNear(c); if (near.length) return (c.gair = near.map((a) => a.id).join(',')) // sans dépenser de recherche
  const d = await srcGet('/offres', { engine: 'google_flights_autocomplete', q: placeQ(k), hl: 'fr', gl: 'fr' })
  const a = ((d.suggestions || []).find((s) => (s.airports || []).length) || {}).airports
  if (!a) throw new SrcError('aucun aéroport connu pour ' + c.n)
  return (c.gair = a.slice(0, 3).map((x) => x.id).join(','))
}
async function flightParams(l, hh, ret) {
  const [a, b] = await Promise.all([flyIds(l.from, l.to), flyIds(l.to, l.from)])
  if (a === b) throw new SrcError('pas de vol entre ces deux villes')
  return Object.assign({ engine: 'google_flights', departure_id: a, arrival_id: b, outbound_date: l.date, type: ret ? 1 : 2, currency: 'EUR', hl: 'fr', gl: 'fr' }, ret ? { return_date: ret } : {}, paxFlight(hh))
}
async function omioSearch(l, hh, fresh) {
  let ids = OMIO[l.from] && OMIO[l.to] ? { from: OMIO[l.from], to: OMIO[l.to] } : null
  if (!ids) ids = (await srcGet('/omio-ids', { de: omioSlug(l.from), vers: omioSlug(l.to) })).ids
  return ids ? omioQuery(ids, l.date, hh, fresh) : []
}
async function omioQuery(ids, date, hh, fresh) {
  const c = hhCounts(hh); if (c.total > 9) throw new SrcError('plus de 9 voyageurs : les sites demandent de réserver en plusieurs fois')
  const p = { engine: 'omio', departure_id: ids.from, arrival_id: ids.to, outbound_date: date, adults: c.adults, hl: 'fr', currency: 'EUR' }
  if (c.kids.length) p.youth_ages = c.kids.join(',')
  return srcCached('omio', p, (d) => omioOffers(d), fresh)
}
// Quels sites interroger pour ce trajet, au plus juste : chaque site interrogé consomme une recherche.
function legPlan(l) {
  const A = CITIES[l.from], B = CITIES[l.to], d = dist(l.from, l.to), m = S.prefs.modes
  const land = A.r === B.r && !A.island && !B.island && d < 1500 && (m.train || m.bus), fly = m.avion && (d > 250 || !land)
  return { omio: land, flight: fly && (!land || d >= 700), backup: fly && land && d < 700 }
}
// Long-courrier : un aller-retour coûte souvent bien moins que deux allers simples. On le cherche donc comme tel.
function returnOf(t, i) {
  const l = t.legs[i]; if (!l || l.booked || l.solo || !S.prefs.modes.avion || legPlan(l).omio || dist(l.from, l.to) < 2500) return -1
  for (let j = t.legs.length - 1; j > i; j--) if (t.legs[j].from === l.to && t.legs[j].to === l.from && !t.legs[j].booked && !t.legs[j].solo) return j
  return -1
}
const outboundOf = (t, j) => t.legs.findIndex((l, i) => i < j && l.opt && l.opt.real && l.opt.rt && (l.opt.rt.token || l.opt.rt.back) && l.opt.rt.ret === t.legs[j].date && l.date === l.opt.rt.out && l.from === t.legs[j].to && l.to === t.legs[j].from)
const wantSky = (land) => SR.level === 'complet' || (SR.level === 'malin' && !land)
// Combien de recherches coûtera ce qui reste à trouver (au plus : ce qui est déjà en mémoire ne coûte rien).
function costOf(t) {
  const p = pending(t), stay = { eco: 1, malin: 2, complet: 3 }[SR.level], pair = openPair(t)
  let n = p.stays.length * stay + (pair && pair.some((i) => p.legs.includes(i)) ? 2 : 0)
  p.legs.forEach((i) => { const l = t.legs[i], pl = legPlan(l); n += pl.flight ? feedCost(l) : 0; if (outboundOf(t, i) >= 0 || p.legs.some((k) => k < i && returnOf(t, k) === i)) { n++; return } n += returnOf(t, i) >= 0 ? 1 + (wantSky(false) ? 1 : 0) : (pl.omio ? 1 : 0) + (pl.flight ? 1 + (wantSky(pl.omio) ? 1 : 0) : 0) })
  return n
}
const costTxt = (t) => `Environ ${costOf(t)} recherche${costOf(t) > 1 ? 's' : ''}${SR.left != null ? ` sur les ${SR.left} qui restent ce mois-ci` : ''}`
async function findLeg(t, i, hh, fresh, only) {
  const l = t.legs[i]; checkDate(l.date)
  const iata = { from: (GAIR[l.from] || '').slice(0, 3) || null, to: (GAIR[l.to] || '').slice(0, 3) || null }
  const out = outboundOf(t, i)
  if (out >= 0) { // retour d'un aller-retour : les retours possibles avec l'aller choisi
    const o = t.legs[out].opt
    const half = ticketOnly(o), fin = (x) => Object.assign({}, x, { token: null, ins: null, half: true, price: Math.max(1, x.price - half), note: [`Aller-retour : ${euro(ticketOnly(x))} au total${x.feed ? ' pour les vols' : ''}, à réserver ensemble`, x.note].filter(Boolean).join(' · ') })
    if (o.rt.back) { const backs = o.rt.backs || [o.rt.back], f = await feedFlights(l, hh, backs, fresh); return { iata, offers: bestLegs(f.list.length ? f.list : backs, hh).map(fin), why: `${backs.length > 1 ? 'Retours possibles avec l\'aller choisi.' : 'Retour compris dans le billet aller-retour choisi.'} ` + f.why } }
    const p = Object.assign(await flightParams(t.legs[out], hh, l.date), { departure_token: o.rt.token })
    const f = await feedFlights(l, hh, await srcCached('retour', p, flightOffers, fresh), fresh)
    return { iata, offers: bestLegs(f.list, hh).map(fin), why: ('Prix de l\'aller-retour, partagé entre l\'aller et le retour. ' + f.why).trim() }
  }
  const j = returnOf(t, i)
  if (j >= 0) {
    checkDate(t.legs[j].date)
    const ret = t.legs[j].date, sites = [{ n: 'Google Flights', run: async () => srcCached('aller', await flightParams(l, hh, ret), flightOffers, fresh) }]
    if (wantSky(false)) sites.push({ n: 'Skyscanner', run: () => skyFlights(l, hh, ret, fresh) })
    const { list, bad, why } = await compare(sites)
    if (!list.length && bad.length) throw bad[0].e
    const f = await feedFlights(l, hh, foldBacks(list, hh, l), fresh)
    return { iata, offers: bestLegs(f.list, hh, (x) => tripScore(x, hh, l) + nightGap(x, i)).map((x) => Object.assign({}, x, { price: ticketOnly(x) / 2 + (x.feed || 0), note: [`Aller-retour ${x.back ? '' : 'dès '}${euro(ticketOnly(x))} au total${x.feed ? ' pour les vols' : ''}, à réserver ensemble`, x.note].filter(Boolean).join(' · '), back: null, backs: null, rt: { token: x.token, back: x.back || null, backs: x.backs || null, out: l.date, ret, low: ticketOnly(x) } })), why: (why + ' Prix de l\'aller-retour, partagé entre l\'aller et le retour. ' + f.why).trim() }
  }
  const plan = legPlan(l), jobs = []
  const google = { n: 'Google Flights', run: async () => srcCached('vol', await flightParams(l, hh), flightOffers, fresh) }
  if (plan.omio) jobs.push({ n: 'Omio', run: () => omioSearch(l, hh, fresh) })
  if (plan.flight) { jobs.push(google); if (wantSky(plan.omio) && !QUICK) jobs.push({ n: 'Skyscanner', run: () => skyFlights(l, hh, null, fresh) }) }
  if (only) { // revérifier une offre : on n'interroge que son site
    const all = [{ n: 'Omio', run: () => omioSearch(l, hh, fresh) }, google, { n: 'Skyscanner', run: () => skyFlights(l, hh, null, fresh) }], one = all.find((x) => x.n === only)
    return { iata, offers: one ? await one.run() : [], why: '' }
  }
  if (!jobs.length) throw new SrcError('aucun des transports que vous acceptez ne dessert ce trajet')
  let { list, bad, why } = await compare(jobs)
  list = list.filter((o) => S.prefs.modes[o.mode])
  if (!list.length && plan.backup) { list = await google.run(); why = 'Comparé sur Omio, Google Flights.' }
  if (!list.length && bad.length) throw bad[0].e
  const f = plan.flight ? await feedFlights(l, hh, list.filter((o) => o.mode === 'avion'), fresh) : null
  if (f) { list = [...list.filter((o) => o.mode !== 'avion'), ...f.list]; why = (why + ' ' + f.why).trim() }
  return { iata, offers: bestLegs(list, hh, (x) => legScore(x, hh) + nightGap(x, i)), why }
}
async function findStay(t, i, hh, fresh, only) {
  const s = t.stops[i].stay, c = hhCounts(hh), out = addDays(s.from, s.nights); checkDate(s.from)
  if (s.nights < 1) throw new SrcError('aucune nuit sur place')
  const base = { check_in_date: s.from, check_out_date: out, adults: c.adults, currency: 'EUR', hl: 'fr' }, rooms = Math.max(1, Math.min(c.adults, s.units || 1))
  if (c.kids.length) base.children = c.kids.length
  const bk = Object.assign({ engine: 'booking', q: placeQ(s.city), rooms, limit: 50 }, base, c.kids.length ? { children_ages: c.kids.join(',') } : {}, s.tier === 'eco' ? { sort_by: 'price' } : {})
  const sites = [{ n: 'Booking.com', run: () => srcCached('booking', bk, bookingOffers, fresh) }]
  if (SR.level !== 'eco' || only) {
    const teens = c.kids.filter((a) => a >= 13).length, kids = c.kids.filter((a) => a >= 2 && a < 13).length // Airbnb : adulte dès 13 ans, bébé avant 2 ans
    sites.push({ n: 'Airbnb', run: () => srcCached('airbnb', Object.assign({ engine: 'airbnb', airbnb_domain: 'airbnb.fr', q: placeQ(s.city), check_in_date: s.from, check_out_date: out, currency: 'EUR', adults: c.adults + teens }, kids ? { children: kids } : {}, c.babies ? { infants: c.babies } : {}), airbnbOffers, fresh) })
    if (SR.level === 'complet' || only) sites.push({ n: 'Skyscanner Hôtels', run: async () => srcCached('skyh', Object.assign({ engine: 'skyscanner_hotels', entity_id: await skyId(s.city), check_in_date: s.from, check_out_date: out, currency: 'EUR', gl: 'fr', hl: 'fr-FR', adults: c.adults, rooms }, c.kids.length ? { children_ages: c.kids.join(',') } : {}), skyHotelOffers, fresh) })
  }
  if (only) { const one = sites.find((x) => x.n.startsWith(only)); return { offers: one ? (await one.run()).map((o) => Object.assign({ rooms }, o)) : [], why: '' } }
  let { list, bad, why } = await compare(sites)
  if (!list.length) {
    const gh = Object.assign({ engine: 'google_hotels', q: placeQ(s.city), gl: 'fr' }, base, c.kids.length ? { children_ages: c.kids.map((a) => Math.max(1, a)).join(',') } : {})
    try { list = await srcCached('hotels', gh, hotelOffers, fresh) } catch (e) { throw bad.length ? bad[0].e : e }
    why = 'Trouvé sur Google Hotels.'
  }
  return { offers: bestStays(list, s.tier).map((o) => Object.assign({ rooms }, o)), why }
}

/* ---------- Recherche d'un élément, puis de tout le voyage ---------- */
async function srcOne(tripId, kind, i, apply, fresh) {
  const get = () => S.trips.find((x) => x.id === tripId), t = get(), item = t && (kind === 'leg' ? t.legs[i] : t.stops[i]); if (!item || (kind === 'stay' && !item.stay)) return false
  const hh = hhOf(t), k = `${tripId}:${kind}:${i}`, sig = () => { const y = get(), z = y && (kind === 'leg' ? y.legs[i] : y.stops[i]); return z ? (kind === 'leg' ? [z.from, z.to, z.date] : z.stay ? [z.city, z.stay.from, z.stay.nights] : []).join('|') : '' }
  const before = sig(); LV.busy[k] = true; refresh()
  try {
    const res = kind === 'leg' ? await findLeg(t, i, hh, fresh) : await findStay(t, i, hh, fresh)
    if (sig() !== before) return false // le voyage a changé pendant la recherche : ce résultat ne correspond plus
    const tt = get(), it = kind === 'leg' ? tt.legs[i] : tt.stops[i]
    const n = res.offers.length ? (kind === 'leg' ? applyLeg(tt, i, res, apply, hh) : applyStay(tt, i, res, apply, hh)) : 0
    if (n) delete it.miss
    else it.miss = { sig: before, why: kind === 'leg' ? railNote(it) || 'aucune offre publiée pour ce jour' : 'aucun logement disponible à ces dates pour votre groupe' }
    SR.err = ''; save(); return n > 0
  } catch (e) {
    const tt = get(), it = tt && (kind === 'leg' ? tt.legs[i] : tt.stops[i])
    if (it && sig() === before) it.miss = { sig: before, why: e.message }
    if (e.stop) SR.err = e.message
    save(); return false
  } finally { delete LV.busy[k]; refresh() }
}
async function pool(jobs, size) { let n = 0; await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, async () => { while (n < jobs.length && !SR.err) await jobs[n++]() })) }
async function srcTrip(tripId) {
  const get = () => S.trips.find((x) => x.id === tripId), step = (f) => async () => { await f(); LV.busy[tripId] = Math.max(1, (LV.busy[tripId] || 1) - 1); refresh() }
  const p = pending(get()); SR.err = ''; LV.busy[tripId] = p.n; refresh()
  try {
    // 1. Les trajets ; le retour d'un aller-retour attend le choix de l'aller.
    const t = get(), later = new Set(p.legs.map((i) => returnOf(t, i)).filter((j) => j >= 0 && p.legs.includes(j)))
    await pool(p.legs.filter((i) => !later.has(i)).map((i) => step(() => srcOne(tripId, 'leg', i, true))), 4)
    await pool([...later].map((i) => step(() => srcOne(tripId, 'leg', i, true))), 2)
    if (!SR.err && get()) await multiTrip(tripId, p.legs) // arrivée et départ par deux villes lointaines : un seul billet est souvent moins cher
    // 2. Les logements, une fois les vraies heures d'arrivée connues (un vol de nuit décale la première nuit).
    const tt = get(); if (tt && !SR.err) { sync(tt, hhOf(tt)); save(); await staysAndExtras(tripId, p.legs, pending(tt).stays, step) }
  } finally { delete LV.busy[tripId] }
  const tt = get(), miss = tt ? pending(tt).n : 0
  srcState() // recherches restantes (appel gratuit)
  refresh()
  if (SR.err) toast('Recherche arrêtée : ' + SR.err + '.')
  else toast(miss ? `${p.n - miss > 0 ? 'Vraies offres trouvées. ' : ''}${miss} élément${miss > 1 ? 's' : ''} sans offre : la raison est indiquée.` : 'Vraies offres trouvées : vérifiez la frise puis « Réserver ».')
}
async function srcState() { try { const st = await srcGet('/etat'); SR.left = st.reste; LS.set(SRK.ia, st.ia ? '1' : '0'); if (R.view === 'settings' || R.view === 'trip') refresh() } catch (e) {} }
// « Comparer sur tous les sites » : seuls les sites pas encore interrogés consomment une recherche.
const moreHtml = (kind, t, i) => (srcReady() && SR.level !== 'complet' && !(kind === 'leg' && (t.legs[i].booked || isRoundTicket(t, t.legs[i]) || !legPlan(t.legs[i]).flight || wantSky(legPlan(t.legs[i]).omio))) && !(kind === 'stay' && t.stops[i].stay.booked) ? `<button class="btn sm" data-act="src-more" data-kind="${kind}" data-i="${i}">Comparer sur tous les sites</button>` : '')
async function srcMore(tripId, kind, i) {
  SR.err = ''; SR.force = 'complet'
  try { const ok = await srcOne(tripId, kind, i, false, false); toast(ok ? 'Tous les sites sont comparés.' : 'Pas d\'autre offre.') } finally { SR.force = ''; srcState() }
}
/* Revérifier le prix de l'offre retenue : une seule recherche, sur son propre site. */
const siteOf = (x) => (x.source === 'Skyscanner' ? 'Skyscanner' : ['Omio', 'Google Flights', 'Booking.com', 'Airbnb'].includes(x.source) ? x.source : '')
const canRecheck = (t, kind, i) => { const x = kind === 'leg' ? t.legs[i].opt : t.stops[i].stay; return srcReady() && !!siteOf(x) && !(kind === 'leg' && isRoundTicket(t, t.legs[i])) }
// Prix d'aujourd'hui de la même offre, sur son propre site (une recherche) ; null si elle n'y est plus.
async function priceNow(t, kind, i) {
  const hh = hhOf(t), old = kind === 'leg' ? t.legs[i].opt : t.stops[i].stay
  const res = kind === 'leg' ? await findLeg(t, i, hh, true, siteOf(old)) : await findStay(t, i, hh, true, siteOf(old))
  const same = (o) => (kind === 'leg' ? o && o.mode === old.mode && o.dep === old.dep && o.arrMin === old.arrMin && o.arrOff === old.arrOff : o && norm(o.name) === norm(old.name))
  const val = (o) => (kind === 'leg' ? o.price : o.total)
  const gi = kind === 'leg' && (res.offers.find((o) => o.ins) || {}).ins
  const now = res.offers.map((o, k) => (kind === 'leg' ? toLegOpt(o, k, t.legs[i]) : toStay(o, t.stops[i], hh))).filter(same).sort((a, b) => val(a) - val(b))[0] || null
  if (now && gi) now.ins = Object.assign({}, gi, { p: now.price })
  return now
}
const priceOfItem = (kind, x) => (kind === 'leg' ? x.base || x.price : x.total)
// Nouveau prix posé sur l'offre retenue ; le détail (vendeur, bagages) valait pour l'ancien prix.
function putPrice(t, kind, i, now) {
  const cur = kind === 'leg' ? t.legs[i].opt : t.stops[i].stay, was = priceOfItem(kind, cur), d = priceOfItem(kind, now) - was, upd = { checked: new Date().toISOString(), before: d ? was : null, url: now.url || cur.url }
  if (kind === 'leg') t.legs[i].opt = Object.assign({}, cur, upd, { price: now.price, base: null, det: null, book: now.book || cur.book, ins: now.ins || null })
  else t.stops[i].stay = Object.assign({}, cur, upd, { total: now.total, priceNight: now.priceNight, cancellable: now.cancellable, cancelUntil: now.cancelUntil || null })
  return d
}
async function recheck(tripId, kind, i) {
  const t = S.trips.find((x) => x.id === tripId), old = kind === 'leg' ? t.legs[i].opt : t.stops[i].stay, busy = `${tripId}:${kind}:${i}`
  if (LV.busy[busy]) return
  LV.busy[busy] = true; toast('Vérification du prix…')
  try {
    const now = await priceNow(t, kind, i)
    const tt = S.trips.find((x) => x.id === tripId), cur = tt && (kind === 'leg' ? tt.legs[i] && tt.legs[i].opt : tt.stops[i] && tt.stops[i].stay); if (!cur || cur.key !== old.key || cur.name !== old.name) return
    if (!now) { toast('Cette offre n\'apparaît plus : choisissez-en une autre.'); openSheet(kind, { i }); return }
    const d = putPrice(tt, kind, i, now)
    save(); render(); toast(d ? `Le prix a ${d < 0 ? 'baissé' : 'augmenté'} de ${euro(Math.abs(d))}.` : 'Prix inchangé.')
  } catch (e) { toast('Vérification impossible : ' + e.message + '.') } finally { delete LV.busy[busy]; srcState() }
}
async function srcSingle(tripId, kind, i) { // boutons « Chercher » et « Relancer »
  SR.err = ''
  if (kind === 'leg') { const t = trip(), j = returnOf(t, i); if (outboundOf(t, i) < 0 && j >= 0) dropReal(t.legs[j]) }
  const ok = await srcOne(tripId, kind, i, false, true)
  if (!ok) { const t = S.trips.find((x) => x.id === tripId), it = t && (kind === 'leg' ? t.legs[i] : t.stops[i]); toast(it && it.miss ? 'Pas d\'offre : ' + it.miss.why + '.' : 'Recherche interrompue.') }
}
function dropReal(l) { if (l.booked || !l.opt) return; l.opt = Object.assign({}, l.opt, { real: false, rt: null }); delete l.real; delete l.solo }

// Un aller payé en aller-retour ne vaut que pour sa date de retour : si elle change, on le remet « à chercher ».
const syncBase = sync
// Mémoire des vraies offres du voyage : changer une nuit puis revenir en arrière ne perd plus rien et ne coûte rien.
const MEM = new Map()
const legK = (t, l, hh) => ['L', t.id, paxSig(hh), l.from, l.to, l.date].join('|'), stayK = (t, st, hh) => ['S', t.id, paxSig(hh), st.city, st.stay.from, st.stay.nights].join('|')
sync = function (trip, hh, reprice) {
  if (trip.estimate) return syncBase(trip, hh, reprice)
  const was = new Map(), put = (k, v) => { if (MEM.size > 400) MEM.delete(MEM.keys().next().value); MEM.set(k, v) }
  const sigOk = (trip.memSig || paxSig(hh)) === paxSig(hh) // les prix trouvés valent pour le foyer d'alors
  ;(trip.legs || []).forEach((l) => { was.set(l, l.opt); if (sigOk && l.opt && l.opt.real && !l.booked && !isRoundTicket(trip, l)) put(legK(trip, l, hh), { opt: l.opt, real: l.real }) })
  trip.stops.forEach((st) => { was.set(st, st.stay); if (sigOk && st.stay && st.stay.real && !st.stay.booked) put(stayK(trip, st, hh), { stay: st.stay, real: st.real }) })
  trip.memSig = paxSig(hh)
  let r = syncBase(trip, hh, reprice), back = false
  trip.legs.forEach((l) => { const m = l.opt && l.opt !== was.get(l) && !l.booked && MEM.get(legK(trip, l, hh)); if (m) { l.opt = m.opt; l.real = m.real; back = true } })
  if (back) r = syncBase(trip, hh, false)
  trip.stops.forEach((st) => { const m = st.stay && st.stay !== was.get(st) && !st.stay.booked && MEM.get(stayK(trip, st, hh)); if (m) { st.stay = Object.assign({}, m.stay); st.real = m.real } })
  trip.legs.forEach((l, i) => { if (l.opt && l.opt.real && l.opt.rt && !l.booked && !trip.legs.some((x, j) => j > i && x.from === l.to && x.to === l.from && x.date === l.opt.rt.ret) && !l.opt.rt.far) dropReal(l) })
  keepPairs(trip)
  return r
}
// Raisons des éléments restés sans offre, tant qu'elles concernent encore le même jour et la même ville.
function missList(t) {
  const p = pending(t)
  return [...p.legs.map((i) => { const l = t.legs[i]; return l.miss && l.miss.sig === [l.from, l.to, l.date].join('|') ? { n: `${CITIES[l.from].n} → ${CITIES[l.to].n}`, why: l.miss.why } : null }),
    ...p.stays.map((i) => { const s = t.stops[i]; return s.miss && s.miss.sig === [s.city, s.stay.from, s.stay.nights].join('|') ? { n: `Logement à ${CITIES[s.city].n}`, why: s.miss.why } : null })].filter(Boolean)
}
function missHtml(t) { const m = missList(t); return m.length ? `<ul class="miss">${m.map((x) => `<li><b>${esc(x.n)}</b> : ${esc(x.why)}</li>`).join('')}</ul>` : '' }

/* ---------- Réglages ---------- */
function srcSettingsHtml() {
  const on = srcReady(), link = (u, n) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`, setup = !on || R.open.src || /⚠|spin/.test(SR.msg)
  const forced = SR.level !== SR.choice
  return `<section id="src-set"><h2>Vraies offres <span class="beta">bêta</span></h2>
    <p class="hint">Wayline interroge Google Flights et Skyscanner (vols), Omio (trains et cars), Booking.com, Airbnb et Skyscanner Hôtels (logements), à vos dates et pour vos voyageurs.</p>
    <p>État : <b>${on ? 'activées' : 'pas encore activées'}</b>${on && SR.left != null ? ` · ${SR.left} recherches restantes ce mois-ci` : ''}${on && SR.cap ? ` · votre part : ${SR.used}/${SR.cap}` : ''}.</p>
    <h3>Étendue de chaque recherche</h3>
    <div class="seg">${Object.entries(LEVELS).map(([k, [n, d]]) => `<button class="${SR.choice === k ? 'on' : ''}" data-act="src-level" data-v="${k}"><b>${n}</b><small>${d}</small></button>`).join('')}</div>
    <p class="hint">${forced ? '<b>Moins de 40 recherches restantes : Wayline passe en « Économe » jusqu\'au mois prochain.</b> ' : ''}Chaque site interrogé compte pour une recherche. Pour 3 villes en Europe : environ 9 en Économe, 12 en Malin, une vingtaine en Complet. En Malin, Wayline compare tous les sites là où la dépense est forte et un seul pour un petit montant. Une offre déjà trouvée est gardée 24 h.</p>
    <label class="check"><input type="checkbox" id="src-auto" data-src="auto" ${LV.auto ? 'checked' : ''}> Chercher les vraies offres dès la création d'un voyage</label>
    ${on && !SR.cap ? '<button class="btn wide" data-act="invite">Inviter un testeur</button>' : ''}
    <details class="cl-how" data-keep="src" ${setup ? 'open' : ''}><summary>${on ? 'Connexion (relais)' : 'Mise en place (une seule fois, environ 5 minutes)'}</summary><ol class="hint">
      <li>Créez un compte gratuit sur ${link('https://serpapi.com/users/sign_up', 'serpapi.com')} et copiez votre clé (« Your Private API Key »).</li>
      <li>${link(SRC_DEPLOY, 'Installez le relais')} chez Cloudflare (gratuit). Collez la clé dans <b>SERPAPI_KEY</b> et inventez un code pour <b>RELAIS_CODE</b>.</li>
      <li>Copiez ici l'adresse obtenue (elle finit par workers.dev) et votre code, puis « Tester ».</li></ol>
    <label class="field"><span>Adresse du relais</span><input id="src-url" data-src="url" value="${esc(LS.get(SRK.url))}" placeholder="https://wayline.mon-compte.workers.dev" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="url"></label>
    <label class="field"><span>Code d'accès (RELAIS_CODE)</span><input id="src-code" data-src="code" type="password" value="" placeholder="${SR.code ? 'enregistré sur cet appareil' : 'le code que vous avez choisi'}" autocomplete="off"></label>
    <div class="row-btns"><button class="btn primary" data-act="src-test">Tester chaque site (6 à 8 recherches)</button>${SR.code ? '<button class="btn sm" data-act="src-forget">Oublier le code</button>' : ''}</div></details>
    <div class="hint src-msg" id="src-msg" aria-live="polite">${SR.msg}</div>
  </section>`
}
function srcSave() {
  const v = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : null }
  const url = v('src-url'), code = v('src-code'), auto = document.getElementById('src-auto')
  if (url != null) LS.set(SRK.url, url)
  if (code) LS.set(SRK.code, code)
  if (auto) LS.set(LVK.auto, auto.checked ? '1' : '0')
}
root.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.src) srcSave() })
async function srcTest() { // une vraie recherche de chaque sorte, avec son résultat : on voit tout de suite ce qui marche
  const line = (ok, s) => `<div>${ok ? '✔' : '⚠'} ${esc(s)}</div>`
  let st
  try { st = await srcGet('/etat') } catch (e) { return line(false, 'Relais : ' + e.message) }
  if (!st.offres) return line(false, st.cle === 'refusee' ? 'Relais joint, mais la clé SerpApi est refusée : corrigez SERPAPI_KEY.' : 'Relais joint, mais SERPAPI_KEY n\'y est pas enregistrée.')
  const old = !(st.relais >= 3) ? line(false, 'Relais à mettre à jour (étape 2 ci-dessus) pour ajouter Skyscanner et Airbnb.') : ''
  const d = addDays(todayIso(), 30), hh = { adults: 1, children: [] }, l = { from: 'paris', to: 'rome', date: d }
  const run = async (n, f, p) => { try { const o = await f(); return line(o.length, o.length ? `${n} : ${o.length} offre${o.length > 1 ? 's' : ''}, dès ${euro(Math.min(...o.map(p)))}` : `${n} : aucune offre reçue`) } catch (e) { return line(false, `${n} : ${e.message}`) } }
  const res = await Promise.all([
    run('Google Flights, Paris → Rome', async () => flightOffers(await srcGet('/offres', await flightParams(l, hh))), (o) => o.price),
    run('Omio, trains et cars Paris → Lyon', async () => omioSearch({ from: 'paris', to: 'lyon', date: d }, hh, true), (o) => o.price),
    ...(old ? [] : [run('Skyscanner, Paris → Rome', () => skyFlights(l, hh, null, true), (o) => o.price)]),
    run('Booking.com, 2 nuits à Rome', async () => bookingOffers(await srcGet('/offres', { engine: 'booking', q: placeQ('rome'), check_in_date: d, check_out_date: addDays(d, 2), adults: 1, rooms: 1, currency: 'EUR', hl: 'fr' })), (o) => o.priceTotal),
    ...(old ? [] : [run('Airbnb, 2 nuits à Rome', async () => airbnbOffers(await srcGet('/offres', { engine: 'airbnb', airbnb_domain: 'airbnb.fr', q: placeQ('rome'), check_in_date: d, check_out_date: addDays(d, 2), currency: 'EUR', adults: 1 })), (o) => o.priceTotal),
      run('Skyscanner Hôtels, 2 nuits à Rome', async () => skyHotelOffers(await srcGet('/offres', { engine: 'skyscanner_hotels', entity_id: await skyId('rome'), check_in_date: d, check_out_date: addDays(d, 2), currency: 'EUR', gl: 'fr', hl: 'fr-FR', adults: 1, rooms: 1 })), (o) => o.priceTotal)]),
  ])
  await srcState()
  return old + res.join('')
}
Object.assign(ACTIONS, {
  'src-level': (el) => { LS.set(SRK.level, el.dataset.v); render() },
  'src-more': (el) => srcMore(R.tripId, el.dataset.kind, Number(el.dataset.i)),
  recheck: (el) => recheck(R.tripId, el.dataset.kind, Number(el.dataset.i)),
  'src-test': async () => {
    srcSave()
    if (!srcReady()) { SR.msg = '⚠ Renseignez l\'adresse du relais et le code.'; return render() }
    SR.msg = '<span class="spin"></span> Test en cours, jusqu\'à une minute…'; render()
    SR.msg = await srcTest(); render()
  },
  'src-forget': () => { if (!confirmInline('src-forget')) return; LS.del(SRK.code); SR.msg = 'Code effacé de cet appareil.'; render() },
})
