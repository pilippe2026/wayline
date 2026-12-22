/* =====================================================================
   WAYLINE V2.0 – LES VRAIES OFFRES, SANS IA
   Avant : une IA (Gemini) lisait des pages web et recopiait les prix. Google a fermé cette recherche
   aux nouvelles clés gratuites, et une IA ne voit pas les prix du jour à vos dates.
   Maintenant : Wayline interroge directement les moteurs de réservation, avec vos dates et vos voyageurs :
     vols → Google Flights ; trains et cars → Omio ; logements → Booking.com (secours : Google Hotels).
   Les réponses sont des données structurées (prix, horaires, liens), jamais du texte interprété.
   L'accès passe par SerpApi (offre gratuite : 250 recherches par mois) et par le relais (dossier relais/),
   qui garde la clé. Chaque trajet ou logement est cherché séparément : un échec n'arrête pas les autres,
   et sa raison est affichée.
   Chargé après live.js, avant cloud.js ; partage ses variables globales.
   ===================================================================== */
'use strict'

const SRK = { url: 'wayline.src.url', code: 'wayline.src.code' }
const SR = {
  get url() { const u = LS.get(SRK.url).trim().replace(/\/+$/, ''); return u && !/^https?:\/\//i.test(u) ? 'https://' + u : u },
  get code() { return LS.get(SRK.code).trim() },
  err: '', msg: '', left: null, timeout: 75000,
}
const srcReady = () => !!(/^https:\/\/[^/\s]+\.[^/\s]+/i.test(SR.url) && SR.code)
const SRC_DEPLOY = 'https://deploy.workers.cloudflare.com/?url=https://github.com/pilippe2026/wayline/tree/main/relais'

/* ---------- Codes des villes ---------- */
// Aéroports (codes IATA) pour Google Flights ; plusieurs aéroports séparés par une virgule. Sans aéroport : le plus proche.
const GAIR = Object.fromEntries(`paris CDG,ORY|lyon LYS|marseille MRS|nice NCE|bordeaux BOD|lille LIL|nantes NTE|strasbourg SXB|toulouse TLS|montpellier MPL|londres LHR,LGW,STN,LTN,LCY|edimbourg EDI|amsterdam AMS|bruxelles BRU,CRL|bruges BRU|berlin BER|munich MUC|vienne VIE|prague PRG|budapest BUD|zurich ZRH|geneve GVA|copenhague CPH|stockholm ARN|lisbonne LIS|porto OPO|madrid MAD|barcelone BCN|seville SVQ|valence VLC|grenade GRX|rome FCO,CIA|florence FLR|venise VCE,TSF|milan MXP,LIN,BGY|naples NAP|bologne BLQ|turin TRN|athenes ATH|dubrovnik DBV|split SPU|cracovie KRK|marrakech RAK|tokyo HND,NRT|kyoto KIX,ITM|osaka KIX,ITM|hiroshima HIJ|newyork JFK,EWR,LGA|boston BOS|washington IAD,DCA,BWI|montreal YUL|bangkok BKK,DMK
rennes RNS|annecy GVA|avignon MRS|biarritz BIQ|la rochelle LRH|ajaccio AJA|monaco NCE|luxembourg LUX|anvers BRU|gand BRU|rotterdam RTM|la haye RTM,AMS|hambourg HAM|cologne CGN|francfort FRA|dresde DRS|heidelberg FRA|salzbourg SZG|innsbruck INN|bale BSL|lausanne GVA|lucerne ZRH|zermatt GVA|interlaken BRN,ZRH|oslo OSL|bergen BGO|helsinki HEL|rovaniemi RVN|reykjavik KEF|dublin DUB|galway SNN|manchester MAN|liverpool LPL,MAN|bath BRS|oxford LHR|glasgow GLA|york LBA|varsovie WAW,WMI|gdansk GDN|wroclaw WRO|bratislava BTS,VIE|ljubljana LJU|zagreb ZAG|zadar ZAD|belgrade BEG|sarajevo SJJ|kotor TIV|tirana TIA|skopje SKP|sofia SOF|bucarest OTP|brasov GHV|thessalonique SKG|santorin JTR|mykonos JMK|heraklion HER|corfou CFU|istanbul IST,SAW|cappadoce NAV,ASR|antalya AYT|nicosie LCA|malte MLA|palerme PMO|catane CTA|cagliari CAG|verone VRN|pise PSA|sienne FLR|genes GOA|come MXP|amalfi NAP|bari BRI|bilbao BIO|saint-sebastien EAS,BIQ|malaga AGP|cordoue SVQ|palma PMI|ibiza IBZ|tenerife TFS,TFN|las palmas LPA|saint-jacques SCQ|faro FAO|funchal FNC|ponta delgada PDL|sintra LIS|tallinn TLL|riga RIX|vilnius VNO
casablanca CMN|fes FEZ|agadir AGA|essaouira ESU|tanger TNG|tunis TUN|djerba DJE|alger ALG|le caire CAI|louxor LXR|hurghada HRG|dakar DSS|abidjan ABJ|nairobi NBO|zanzibar ZNZ|le cap CPT|johannesburg JNB|maurice MRU|la reunion RUN|antananarivo TNR|seychelles SEZ|dubai DXB|abou dabi AUH|doha DOH|mascate MCT|amman AMM|petra AMM|tel aviv TLV|jerusalem TLV|beyrouth BEY|seoul ICN,GMP|busan PUS|gyeongju PUS|jeju CJU|incheon ICN|sapporo CTS|nara KIX,ITM|kanazawa KMQ|fukuoka FUK|nagoya NGO|hakone HND|okinawa OKA|takayama NGO|pekin PEK,PKX|shanghai PVG,SHA|xian XIY|chengdu TFU,CTU|guilin KWL|hong kong HKG|macao MFM|taipei TPE,TSA|oulan-bator UBN|chiang mai CNX|phuket HKT|krabi KBV|koh samui USM|hanoi HAN|baie d halong HAN,HPH|ho chi minh SGN|hoi an DAD|hue HUI|siem reap SAI|phnom penh KTI|luang prabang LPQ|vientiane VTE|kuala lumpur KUL|penang PEN|langkawi LGK|singapour SIN|bali DPS|jakarta CGK|yogyakarta YIA|manille MNL|cebu CEB|palawan PPS|delhi DEL|mumbai BOM|jaipur JAI|agra DEL|goa GOI,GOX|varanasi VNS|udaipur UDR|kochi COK|bangalore BLR|katmandou KTM|colombo CMB|kandy CMB|male MLE|tachkent TAS|samarcande SKD
los angeles LAX|san francisco SFO,OAK|las vegas LAS|san diego SAN|seattle SEA|chicago ORD,MDW|miami MIA,FLL|orlando MCO|la nouvelle-orleans MSY|nashville BNA|philadelphie PHL|denver DEN|phoenix PHX|grand canyon FLG|honolulu HNL|austin AUS|quebec YQB|toronto YYZ|vancouver YVR|ottawa YOW|banff YYC|mexico MEX,NLU|cancun CUN|tulum TQO,CUN|oaxaca OAX|la havane HAV|punta cana PUJ|pointe-a-pitre PTP|fort-de-france FDF|san jose SJO|panama PTY|bogota BOG|carthagene CTG|medellin MDE|lima LIM|cusco CUZ|quito UIO|la paz LPB|santiago SCL|buenos aires EZE,AEP|ushuaia USH|rio de janeiro GIG,SDU|sao paulo GRU,CGH|salvador SSA|montevideo MVD|sydney SYD|melbourne MEL|brisbane BNE|cairns CNS|perth PER|auckland AKL|queenstown ZQN|wellington WLG|papeete PPT|noumea NOU|fidji NAN`
  .split(/[|\n]/).map((x) => { const i = x.lastIndexOf(' '); return [x.slice(0, i), x.slice(i + 1)] }))
// Villes d'Omio (trains, cars), relevées sur omio.com le 22/12/2026. Les autres sont demandées au relais.
const OMIO = { paris: '379727', lyon: '379604', marseille: '379620', nice: '379691', bordeaux: '379252', toulouse: '379922', lille: '379577', strasbourg: '379901', nantes: '379683', montpellier: '379668',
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
  const q = new URLSearchParams(params || {}).toString()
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
      throw e.name === 'AbortError' ? new SrcError('le site n\'a pas répondu à temps') : new SrcError('relais injoignable : vérifiez son adresse dans Réglages', true)
    }
    clearTimeout(tm)
    const e = d && d.error, msg = String((e && e.message) || (typeof e === 'string' ? e : '')), code = e && e.code
    if (code === 'code') throw new SrcError('code d\'accès au relais refusé : vérifiez-le dans Réglages', true)
    if (code === 'config') throw new SrcError(msg, true)
    if (r.status === 401 || /invalid api key/i.test(msg)) throw new SrcError('clé SerpApi refusée : corrigez SERPAPI_KEY dans le relais', true)
    if (/run out of searches|searches? (limit|left)/i.test(msg)) throw new SrcError('les recherches gratuites du mois sont épuisées', true)
    if (r.status === 429) throw new SrcError('limite horaire de recherches atteinte : réessayez dans une heure', true)
    if (/hasn't returned any results|no results|didn't return any/i.test(msg)) return {}
    if (r.status >= 500 && a < 1) continue
    if (!r.ok || !d || msg) throw new SrcError(msg ? 'refus du site : ' + msg.slice(0, 140) : 'le site a répondu une erreur (' + r.status + ')')
    return d
  }
}
async function srcCached(name, params, map, fresh) { // on garde le résultat trié (pas la réponse brute, trop lourde) pendant 6 h
  const k = 'src:' + hash(name + SR.url + JSON.stringify(params)), hit = !fresh && cacheGet(k)
  if (hit) return hit
  const out = map(await srcGet('/offres', params))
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
const dayOf = (s) => (/^\d{4}-\d{2}-\d{2}/.exec(String(s || '')) || [])[0], clockOf = (s) => (/\d{1,2}:\d{2}/.exec(String(s || '')) || [])[0]
function paxFlight(hh) { // Google Flights : adulte dès 12 ans, bébé de moins de 2 ans sur les genoux (un par adulte)
  const c = hhCounts(hh), teens = c.kids.filter((a) => a >= 12).length, kids = c.kids.filter((a) => a >= 2 && a < 12).length, lap = Math.min(c.babies, c.adults), seat = c.babies - lap
  if (c.total > 9) throw new SrcError('plus de 9 voyageurs : les sites demandent de réserver en plusieurs fois')
  const p = { adults: c.adults + teens }; if (kids) p.children = kids; if (lap) p.infants_on_lap = lap; if (seat) p.infants_in_seat = seat
  return p
}
function flightOffers(d) {
  const url = (d.search_metadata || {}).google_flights_url || null
  return [...(d.best_flights || []), ...(d.other_flights || [])].map((x) => {
    const f = x.flights || [], a = f[0], z = f[f.length - 1], price = money(x.price); if (!a || !z || !price) return null
    const A = a.departure_airport || {}, Z = z.arrival_airport || {}, lay = x.layovers || []
    return { mode: 'avion', operator: [...new Set(f.map((s) => s.airline).filter(Boolean))].join(' + '), name: f.map((s) => s.flight_number).filter(Boolean).join(' / '), dep: clockOf(A.time), arr: clockOf(Z.time),
      arrDayOffset: dayOf(A.time) && dayOf(Z.time) ? diffDays(dayOf(A.time), dayOf(Z.time)) : 0, durationMin: x.total_duration, changes: f.length - 1, conn: lay.length ? Math.min(...lay.map((l) => l.duration || 999)) : 0,
      depStation: `${A.name || ''} (${A.id || ''})`, arrStation: `${Z.name || ''} (${Z.id || ''})`, price, url, source: 'Google Flights', token: x.departure_token || null }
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
    return { name: x.name, type: x.type || '', neighborhood: x.location || '', priceTotal: Math.round(base + tax), cancellable: !!x.free_cancellation, score: x.rating || null, rating: x.rating ? `${String(x.rating).replace('.', ',')}/10${x.reviews ? ` (${x.reviews} avis)` : ''}` : '', url: x.link || null, source: 'Booking.com',
      note: [tax ? 'taxes comprises' : '', 'horaires d\'accueil à vérifier'].filter(Boolean).join(', ') }
  }).filter(Boolean)
}
function hotelOffers(d) {
  return (d.properties || []).map((x) => {
    const r = x.total_rate || {}, total = money(r.extracted_after_taxes_fees) || money(r.extracted_lowest) || money(r.extracted_display_price); if (!x.name || !total) return null
    const t24 = (s) => { const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(String(s || '')); return m ? `${String((Number(m[1]) % 12) + (/PM/i.test(m[3] || '') ? 12 : 0) || (m[3] ? 0 : Number(m[1]))).padStart(2, '0')}:${m[2]}` : null }
    return { name: x.name, type: x.type || '', neighborhood: '', priceTotal: Math.round(total), checkin: t24(x.check_in_time), checkout: t24(x.check_out_time), cancellable: !!x.free_cancellation, score: x.overall_rating ? x.overall_rating * 2 : null, rating: x.overall_rating ? `${String(x.overall_rating).replace('.', ',')}/5` : '', url: x.link || (d.search_metadata || {}).google_hotels_url || null, source: 'Google Hotels', note: 'horaires d\'accueil à vérifier' }
  }).filter(Boolean)
}

/* ---------- Choix des meilleures offres ---------- */
function legScore(o, hh) {
  const door = (o.durationMin || 0) + (o.mode === 'avion' ? 160 : 40), dep = hm(o.dep) || 0, arr = hm(o.arr) || 0
  if (S.prefs.priority === 'prix') return o.price
  if (S.prefs.priority === 'temps') return door + (o.price / Math.max(1, hhCounts(hh).persons)) * 0.1
  return door + o.changes * 90 + (o.changes && o.conn < 45 ? 60 : 0) + (dep < 420 ? 90 : 0) + (arr >= 1350 || arr < 360 ? 90 : 0) + (o.price / Math.max(1, hhCounts(hh).persons)) * 0.8
}
function bestLegs(list, hh) {
  const seen = new Set(), s = list.filter((o) => { const k = [o.mode, o.dep, o.arr, o.operator].join('|'); return !seen.has(k) && seen.add(k) }).sort((a, b) => legScore(a, hh) - legScore(b, hh))
  if (!s.length) return []
  const keep = new Set(s.slice(0, 5)); keep.add(s.reduce((a, b) => (b.price < a.price ? b : a)))
  for (const m of Object.keys(MODES)) s.filter((o) => o.mode === m).slice(0, 2).forEach((o) => keep.add(o)) // au moins deux choix par transport
  return s.filter((o) => keep.has(o))
}
function bestStays(list, tier) {
  const w = S.prefs.priority === 'prix' || tier === 'eco' ? 0.08 : tier === 'confort' ? 0.25 : 0.15
  const sc = (o) => o.priceTotal * (1 + Math.max(0, 9 - (o.score || 6.5)) * w)
  return list.slice().sort((a, b) => sc(a) - sc(b)).slice(0, 6)
}

/* ---------- Une recherche = un trajet ou un logement ---------- */
function checkDate(d) {
  if (d < todayIso()) throw new SrcError('la date est passée')
  if (diffDays(todayIso(), d) > 330) throw new SrcError('les prix ne sont publiés qu\'environ 11 mois à l\'avance')
}
async function airportsFor(k) {
  if (GAIR[k]) return GAIR[k]
  const c = CITIES[k]; if (c.gair) return c.gair
  const d = await srcGet('/offres', { engine: 'google_flights_autocomplete', q: placeQ(k), hl: 'fr', gl: 'fr' })
  const a = ((d.suggestions || []).find((s) => (s.airports || []).length) || {}).airports
  if (!a) throw new SrcError('aucun aéroport connu pour ' + c.n)
  return (c.gair = a.slice(0, 3).map((x) => x.id).join(','))
}
async function flightParams(l, hh, ret) {
  const [a, b] = await Promise.all([airportsFor(l.from), airportsFor(l.to)])
  if (a === b) throw new SrcError('pas de vol entre ces deux villes')
  return Object.assign({ engine: 'google_flights', departure_id: a, arrival_id: b, outbound_date: l.date, type: ret ? 1 : 2, currency: 'EUR', hl: 'fr', gl: 'fr' }, ret ? { return_date: ret } : {}, paxFlight(hh))
}
async function omioSearch(l, hh, fresh) {
  let ids = OMIO[l.from] && OMIO[l.to] ? { from: OMIO[l.from], to: OMIO[l.to] } : null
  if (!ids) ids = (await srcGet('/omio-ids', { de: omioSlug(l.from), vers: omioSlug(l.to) })).ids
  if (!ids) return []
  const c = hhCounts(hh); if (c.total > 9) throw new SrcError('plus de 9 voyageurs : les sites demandent de réserver en plusieurs fois')
  const p = { engine: 'omio', departure_id: ids.from, arrival_id: ids.to, outbound_date: l.date, adults: c.adults, hl: 'fr', currency: 'EUR' }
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
  const l = t.legs[i]; if (!l || l.booked || !S.prefs.modes.avion || legPlan(l).omio || dist(l.from, l.to) < 2500) return -1
  for (let j = t.legs.length - 1; j > i; j--) if (t.legs[j].from === l.to && t.legs[j].to === l.from && !t.legs[j].booked) return j
  return -1
}
const outboundOf = (t, j) => t.legs.findIndex((l, i) => i < j && l.opt && l.opt.real && l.opt.rt && l.opt.rt.token && l.opt.rt.ret === t.legs[j].date && l.date === l.opt.rt.out && l.from === t.legs[j].to && l.to === t.legs[j].from)
async function findLeg(t, i, hh, fresh) {
  const l = t.legs[i]; checkDate(l.date)
  const iata = { from: (GAIR[l.from] || '').slice(0, 3) || null, to: (GAIR[l.to] || '').slice(0, 3) || null }
  const out = outboundOf(t, i)
  if (out >= 0) { // retour d'un aller-retour : les retours possibles avec l'aller choisi
    const o = t.legs[out].opt, p = Object.assign(await flightParams(t.legs[out], hh, l.date), { departure_token: o.rt.token })
    const list = await srcCached('retour', p, flightOffers, fresh)
    return { iata, offers: bestLegs(list, hh).map((x) => Object.assign({}, x, { token: null, price: Math.max(1, x.price - o.price), note: `Aller-retour : ${euro(x.price)} au total, à réserver ensemble` })), why: 'Prix de l\'aller-retour, partagé entre l\'aller et le retour.' }
  }
  const j = returnOf(t, i)
  if (j >= 0) {
    checkDate(t.legs[j].date)
    const list = await srcCached('aller', await flightParams(l, hh, t.legs[j].date), flightOffers, fresh)
    return { iata, offers: bestLegs(list, hh).map((x) => Object.assign({}, x, { price: x.price / 2, note: `Aller-retour dès ${euro(x.price)} au total, à réserver ensemble`, rt: { token: x.token, out: l.date, ret: t.legs[j].date } })), why: 'Prix de l\'aller-retour, partagé entre l\'aller et le retour.' }
  }
  const plan = legPlan(l), jobs = []
  if (plan.omio) jobs.push(omioSearch(l, hh, fresh))
  if (plan.flight) jobs.push(flightParams(l, hh).then((p) => srcCached('vol', p, flightOffers, fresh)))
  if (!jobs.length) throw new SrcError('aucun des transports que vous acceptez ne dessert ce trajet')
  const res = await Promise.allSettled(jobs)
  let list = res.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])), fail = res.filter((r) => r.status === 'rejected').map((r) => r.reason)
  if (fail.some((e) => e.stop)) throw fail.find((e) => e.stop)
  list = list.filter((o) => S.prefs.modes[o.mode])
  if (!list.length && plan.backup) list = await srcCached('vol', await flightParams(l, hh), flightOffers, fresh)
  if (!list.length && fail.length) throw fail[0]
  return { iata, offers: bestLegs(list, hh), why: '' }
}
async function findStay(t, i, hh, fresh) {
  const s = t.stops[i].stay, c = hhCounts(hh), out = addDays(s.from, s.nights); checkDate(s.from)
  if (s.nights < 1) throw new SrcError('aucune nuit sur place')
  const base = { check_in_date: s.from, check_out_date: out, adults: c.adults, currency: 'EUR', hl: 'fr' }, rooms = Math.max(1, Math.min(c.adults, s.units || 1))
  if (c.kids.length) base.children = c.kids.length
  const bk = Object.assign({ engine: 'booking', q: placeQ(s.city), rooms, limit: 50 }, base, c.kids.length ? { children_ages: c.kids.join(',') } : {}, s.tier === 'eco' ? { sort_by: 'price' } : {})
  let list = [], fail = null
  try { list = await srcCached('booking', bk, bookingOffers, fresh) } catch (e) { if (e.stop) throw e; fail = e }
  if (!list.length) {
    const gh = Object.assign({ engine: 'google_hotels', q: placeQ(s.city), gl: 'fr' }, base, c.kids.length ? { children_ages: c.kids.map((a) => Math.max(1, a)).join(',') } : {})
    try { list = await srcCached('hotels', gh, hotelOffers, fresh) } catch (e) { throw fail || e }
  }
  return { offers: bestStays(list, s.tier).map((o) => Object.assign({ rooms }, o)), why: '' }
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
    else it.miss = { sig: before, why: kind === 'leg' ? 'aucune offre publiée pour ce jour' : 'aucun logement disponible à ces dates pour votre groupe' }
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
    // 2. Les logements, une fois les vraies heures d'arrivée connues (un vol de nuit décale la première nuit).
    const tt = get(); if (tt && !SR.err) { sync(tt, hhOf(tt)); save(); await pool(pending(tt).stays.map((i) => step(() => srcOne(tripId, 'stay', i, true))), 4) }
  } finally { delete LV.busy[tripId] }
  const tt = get(), miss = tt ? pending(tt).n : 0
  refresh()
  if (SR.err) toast('Recherche arrêtée : ' + SR.err + '.')
  else toast(miss ? `${p.n - miss > 0 ? 'Vraies offres trouvées. ' : ''}${miss} élément${miss > 1 ? 's' : ''} sans offre : la raison est indiquée.` : 'Vraies offres trouvées : vérifiez la frise puis « Réserver ».')
}
async function srcSingle(tripId, kind, i) { // boutons « Chercher » et « Relancer »
  SR.err = ''
  if (kind === 'leg') { const t = trip(), j = returnOf(t, i); if (outboundOf(t, i) < 0 && j >= 0) dropReal(t.legs[j]) }
  const ok = await srcOne(tripId, kind, i, false, true)
  if (!ok) { const t = S.trips.find((x) => x.id === tripId), it = t && (kind === 'leg' ? t.legs[i] : t.stops[i]); toast(it && it.miss ? 'Pas d\'offre : ' + it.miss.why + '.' : 'Recherche interrompue.') }
}
function dropReal(l) { if (l.booked || !l.opt) return; l.opt = Object.assign({}, l.opt, { real: false, rt: null }); delete l.real }

// Un aller payé en aller-retour ne vaut que pour sa date de retour : si elle change, on le remet « à chercher ».
const syncBase = sync
sync = function (trip, hh, reprice) {
  const r = syncBase(trip, hh, reprice)
  trip.legs.forEach((l, i) => { if (l.opt && l.opt.real && l.opt.rt && !l.booked && !trip.legs.some((x, j) => j > i && x.from === l.to && x.to === l.from && x.date === l.opt.rt.ret)) dropReal(l) })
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
  const on = srcReady(), link = (u, n) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`
  return `<section id="src-set"><h2>Vraies offres <span class="beta">bêta</span></h2>
    <p class="hint">Wayline interroge directement Google Flights (vols), Omio (trains et cars) et Booking.com (logements), à vos dates et pour vos voyageurs. Gratuit : 250 recherches par mois, soit environ 25 à 40 voyages.</p>
    <details class="cl-how" ${on ? '' : 'open'}><summary>Mise en place (une seule fois, environ 5 minutes)</summary><ol class="hint">
      <li>Créez un compte gratuit sur ${link('https://serpapi.com/users/sign_up', 'serpapi.com')} et copiez votre clé (« Your Private API Key »).</li>
      <li>${link(SRC_DEPLOY, 'Installez le relais')} chez Cloudflare (gratuit). Collez la clé dans <b>SERPAPI_KEY</b> et inventez un code pour <b>RELAIS_CODE</b>.</li>
      <li>Copiez ici l'adresse obtenue (elle finit par workers.dev) et votre code, puis « Tester ».</li></ol></details>
    <label class="field"><span>Adresse du relais</span><input id="src-url" data-src="url" value="${esc(LS.get(SRK.url))}" placeholder="https://wayline-relais.mon-compte.workers.dev" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="url"></label>
    <label class="field"><span>Code d'accès (RELAIS_CODE)</span><input id="src-code" data-src="code" type="password" value="" placeholder="${SR.code ? 'enregistré sur cet appareil' : 'le code que vous avez choisi'}" autocomplete="off"></label>
    <label class="check"><input type="checkbox" id="src-auto" data-src="auto" ${LV.auto ? 'checked' : ''}> Chercher les vraies offres dès la création d'un voyage</label>
    <div class="row-btns"><button class="btn primary" data-act="src-test">Tester (3 recherches)</button>${SR.code ? '<button class="btn sm" data-act="src-forget">Oublier le code</button>' : ''}</div>
    <div class="hint src-msg" id="src-msg" aria-live="polite">${SR.msg}</div>
    <p class="hint">État : <b>${on ? 'activées' : 'pas encore activées'}</b>${on && SR.left != null ? ` · ${SR.left} recherches restantes ce mois-ci` : ''}.</p>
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
  SR.left = st.reste
  const d = addDays(todayIso(), 30), hh = { adults: 1, children: [] }, l = { from: 'paris', to: 'rome', date: d }
  const run = async (n, f, p) => { try { const o = await f(); return line(o.length, o.length ? `${n} : ${o.length} offre${o.length > 1 ? 's' : ''}, dès ${euro(Math.min(...o.map(p)))}` : `${n} : aucune offre reçue`) } catch (e) { return line(false, `${n} : ${e.message}`) } }
  const res = await Promise.all([
    run('Vols Paris → Rome', async () => flightOffers(await srcGet('/offres', await flightParams(l, hh))), (o) => o.price),
    run('Trains et cars Paris → Lyon', async () => omioSearch({ from: 'paris', to: 'lyon', date: d }, hh, true), (o) => o.price),
    run('Logements à Rome (2 nuits)', async () => bookingOffers(await srcGet('/offres', { engine: 'booking', q: placeQ('rome'), check_in_date: d, check_out_date: addDays(d, 2), adults: 1, rooms: 1, currency: 'EUR', hl: 'fr' })), (o) => o.priceTotal),
  ])
  if (SR.left != null) SR.left = Math.max(0, SR.left - 3)
  return res.join('')
}
Object.assign(ACTIONS, {
  'src-test': async () => {
    srcSave()
    if (!srcReady()) { SR.msg = '⚠ Renseignez l\'adresse du relais et le code.'; return render() }
    SR.msg = '<span class="spin"></span> Test en cours, jusqu\'à une minute…'; render()
    SR.msg = await srcTest(); render()
  },
  'src-forget': () => { if (!confirmInline('src-forget')) return; LS.del(SRK.code); SR.msg = 'Code effacé de cet appareil.'; render() },
})
