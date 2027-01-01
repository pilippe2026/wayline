/* =====================================================================
   WAYLINE V2.3 – AIDES GRATUITES, ET CLAUDE POUR LA VENTE
   1. Idées d'itinéraires : un pays ou une envie (« Italie », « soleil ») donne des circuits prêts, sans IA.
   2. Invitation d'un testeur : un lien règle tout sur son appareil, avec une part limitée des recherches.
   3. Calendrier : le voyage entier dans un fichier .ics.
   4. Claude : lit les demandes libres et conseille. Éteint pendant la bêta ; s'allume dans le relais
      (secrets ANTHROPIC_KEY et IA=claude), sans rien changer dans l'application.
   Chargé après offers.js, avant cloud.js ; partage ses variables globales.
   ===================================================================== */
'use strict'

/* ---------- 1. Idées d'itinéraires ---------- */
const IDEAS = [
  [/italie/, 'Italie', ['rome,florence,venise', 'naples,amalfi,rome', 'palerme,catane']],
  [/espagne/, 'Espagne', ['barcelone,valence,madrid', 'seville,cordoue,grenade', 'bilbao,saint-sebastien']],
  [/andalousie/, 'Andalousie', ['seville,cordoue,grenade', 'malaga,grenade,seville']],
  [/portugal/, 'Portugal', ['lisbonne,porto', 'porto,lisbonne,faro', 'funchal']],
  [/grece/, 'Grèce', ['athenes,santorin', 'athenes,mykonos,santorin', 'heraklion']],
  [/sicile/, 'Sicile', ['palerme,catane']], [/crete/, 'Crète', ['heraklion']],
  [/croatie/, 'Croatie', ['split,dubrovnik', 'zagreb,zadar,split']],
  [/allemagne/, 'Allemagne', ['berlin,dresde', 'munich,heidelberg', 'hambourg,berlin']],
  [/autriche/, 'Autriche', ['vienne,salzbourg', 'innsbruck,salzbourg,vienne']],
  [/suisse/, 'Suisse', ['geneve,lausanne,interlaken', 'zurich,lucerne']],
  [/pays bas|hollande/, 'Pays-Bas', ['amsterdam,rotterdam', 'amsterdam,la haye']],
  [/belgique/, 'Belgique', ['bruxelles,bruges', 'gand,bruges,anvers']],
  [/angleterre|royaume uni/, 'Angleterre', ['londres,bath', 'londres,oxford,york']],
  [/ecosse/, 'Écosse', ['edimbourg,glasgow']], [/irlande/, 'Irlande', ['dublin,galway']],
  [/islande/, 'Islande', ['reykjavik']], [/norvege/, 'Norvège', ['oslo,bergen']],
  [/scandinavie/, 'Scandinavie', ['copenhague,stockholm', 'copenhague,oslo,stockholm']],
  [/laponie|finlande/, 'Finlande', ['helsinki,rovaniemi', 'rovaniemi']],
  [/pologne/, 'Pologne', ['cracovie,varsovie', 'gdansk,varsovie,cracovie']],
  [/pays baltes/, 'Pays baltes', ['vilnius,riga,tallinn']], [/europe centrale|europe de l est/, 'Europe centrale', ['prague,vienne,budapest']],
  [/turquie/, 'Turquie', ['istanbul,cappadoce', 'istanbul,antalya']],
  [/maroc/, 'Maroc', ['marrakech,essaouira', 'fes,casablanca,marrakech']], [/tunisie/, 'Tunisie', ['tunis,djerba']],
  [/egypte/, 'Égypte', ['le caire,louxor', 'le caire,louxor,hurghada']],
  [/japon/, 'Japon', ['tokyo,kyoto,osaka', 'tokyo,hakone,kyoto,hiroshima']],
  [/coree/, 'Corée du Sud', ['seoul,gyeongju,busan', 'seoul,busan,jeju']],
  [/thailande/, 'Thaïlande', ['bangkok,chiang mai,phuket', 'bangkok,koh samui']],
  [/viet ?nam/, 'Viêt Nam', ['hanoi,hoi an,ho chi minh', 'hanoi,baie d halong,hue,hoi an']],
  [/indonesie/, 'Indonésie', ['yogyakarta,bali']], [/inde/, 'Inde', ['delhi,agra,jaipur']], [/chine/, 'Chine', ['pekin,xian,shanghai']],
  [/canada/, 'Canada', ['montreal,quebec', 'toronto,ottawa,montreal,quebec']],
  [/etats unis|usa|amerique/, 'États-Unis', ['newyork,washington', 'san francisco,las vegas,los angeles', 'newyork,boston']],
  [/californie/, 'Californie', ['san francisco,los angeles,san diego']],
  [/mexique/, 'Mexique', ['mexico,oaxaca', 'cancun,tulum']], [/perou/, 'Pérou', ['lima,cusco']], [/argentine/, 'Argentine', ['buenos aires,ushuaia']],
  [/bresil/, 'Brésil', ['rio de janeiro,salvador']], [/australie/, 'Australie', ['sydney,melbourne', 'sydney,cairns']], [/nouvelle zelande/, 'Nouvelle-Zélande', ['auckland,wellington,queenstown']],
  [/france/, 'France', ['lyon,avignon,marseille', 'bordeaux,la rochelle', 'strasbourg,annecy']],
  [/soleil|plage|mer|chaleur|chaud/, 'Envie de soleil', ['las palmas', 'seville,malaga', 'marrakech,agadir']],
  [/neige|ski|montagnes?/, 'Envie de montagne', ['innsbruck,salzbourg', 'annecy', 'interlaken,zermatt']],
  [/romantique|amoureux/, 'À deux', ['venise,verone', 'prague', 'bruges']],
  [/capitales?|culture|musees?/, 'Villes et musées', ['prague,vienne,budapest', 'amsterdam,bruxelles', 'madrid']],
].map(([re, n, c]) => ({ re: new RegExp(` (?:(?:en|au|aux|a|du|de|des|d|la|le|les|l|vers|pour) )*(${re.source}) `), n, circuits: c.map((x) => x.split(',')) }))
const flat = (s) => ' ' + norm(String(s).normalize('NFC')).replace(/[^a-z0-9]/g, ' ') + ' ' // même longueur que le texte, à une espace près
function ideaOf(text) { const t = flat(text); return IDEAS.find((x) => x.re.test(t.replace(/ +/g, ' '))) || null }
const listTxt = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' puis ' + l[l.length - 1] : l[0])
function ideasHtml(text) {
  const x = ideaOf(text); if (!x) return ''
  return `<p class="parse-h">${esc(x.n)} : quel itinéraire ? <small>· modifiable ensuite</small></p>${x.circuits.map((c, i) => `<button class="pchip idea" data-act="idea" data-i="${i}">${ICON.route} ${c.map((k) => esc(CITIES[k].n)).join(' · ')}</button>`).join('')}`
}
Object.assign(ACTIONS, {
  idea: (el) => {
    const x = ideaOf(R.draft); if (!x) return
    const src = R.draft.normalize('NFC'), m = new RegExp(x.re.source.replace(/ /g, ' +')).exec(flat(src)), a = Math.max(0, m.index - 1), b = Math.min(src.length, m.index + m[0].length - 1)
    const rest = (src.slice(0, a) + ' ' + src.slice(b)).replace(/\s+/g, ' ').replace(/^[\s,;.:]+/, '').trim().replace(/^[A-ZÀ-Ý](?=[a-zà-ÿ])/, (c) => c.toLowerCase())
    R.draft = listTxt(x.circuits[Number(el.dataset.i)].map((k) => CITIES[k].n)) + (rest ? ', ' + rest : '')
    R.focusDescribe = true; render(); scheduleLookup()
  },
})

/* ---------- 2. Inviter un testeur ---------- */
const INVITE_CAP = 40
const inviteUrl = () => location.origin + location.pathname + '#invitation=' + b64u(new TextEncoder().encode(JSON.stringify({ u: SR.url, c: SR.code, n: INVITE_CAP })))
function inviteSheet(sh) {
  if (sh.s === 'invite') return `<p>Envoyez ce lien à une personne de confiance : les vraies offres s'activent chez elle, sans compte ni réglage.</p>
    <label class="field"><span>Lien d'invitation</span><input id="share-url" readonly value="${esc(R.shareUrl || '')}"></label>
    <button class="btn primary big wide" data-act="copy-share">Copier le lien</button>
    <p class="hint">${ICON.info} Ses recherches comptent dans votre quota gratuit, jusqu'à ${INVITE_CAP} par mois et par appareil. Le lien contient votre code d'accès : ne le publiez pas. Pour couper tous les accès, changez RELAIS_CODE dans Cloudflare.</p>`
  return `<p>On vous invite à tester les vraies offres de Wayline : vols, trains et logements à vos dates.</p>
    <p class="hint">Vos villes, vos dates et l'âge des voyageurs seront envoyés à <b>${esc(hostOf(sh.inv.u))}</b>, le serveur de la personne qui vous invite. N'acceptez que si vous la connaissez.</p>
    <button class="btn primary big wide" data-act="invite-ok">Activer</button><button class="btn wide" data-act="close-sheet">Pas maintenant</button>`
}
function receiveInvite(code) {
  history.replaceState(null, '', location.pathname + location.search)
  try {
    const d = JSON.parse(new TextDecoder().decode(unb64u(code)))
    if (!/^https:\/\/[^/\s]+\.[^/\s]+$/i.test(d.u) || typeof d.c !== 'string' || !d.c) throw 0
    R.sheet = { s: 'invited', inv: { u: d.u, c: d.c, n: Math.max(1, Math.min(250, Number(d.n) || INVITE_CAP)) } }; render()
  } catch (e) { toast('Cette invitation est incomplète.') }
}
Object.assign(ACTIONS, {
  invite: () => { R.shareUrl = inviteUrl(); openSheet('invite') },
  'invite-ok': () => {
    const v = R.sheet.inv; LS.set(SRK.url, v.u); LS.set(SRK.code, v.c); LS.set(SRK.cap, String(v.n))
    R.sheet = null; render(); toast('Vraies offres activées.'); srcState()
  },
})

/* ---------- 3. Calendrier (.ics) ---------- */
function tripIcs(t) {
  const e = (s) => String(s).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n'), d = (iso) => iso.replace(/-/g, ''), at = (iso, min) => d(iso) + 'T' + fmtTime(min).replace(':', '') + '00' // heures locales de chaque ville
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wayline//FR', 'CALSCALE:GREGORIAN']
  const ev = (id, lines) => out.push('BEGIN:VEVENT', `UID:${t.id}-${id}@wayline`, 'DTSTAMP:' + stamp, ...lines.filter(Boolean), 'END:VEVENT')
  const state = (x, real) => (x.booked ? 'Réservé' + (x.ref ? ', n° ' + x.ref : '') : real ? 'Pas encore réservé' : 'Horaires indicatifs, pas encore réservé')
  t.legs.forEach((l, i) => {
    const o = l.opt; if (!o || l.from === l.to) return
    const a = at(l.date, o.dep), b = at(addDays(l.date, o.arrOff), o.arrMin)
    ev('t' + i, ['DTSTART:' + a, b > a ? 'DTEND:' + b : '', 'SUMMARY:' + e(`${optName(o)} ${CITIES[l.from].n} → ${CITIES[l.to].n}`), 'LOCATION:' + e(o.depSt), 'DESCRIPTION:' + e(`${o.label}\n${(o.parts || []).map((p) => partLine(Object.assign({}, o, { real: false }), p) + '\n').join('')}Arrivée ${fmtTime(o.arrMin)}, ${o.arrSt} (heure locale)\n${doorText(t, i)}${state(l, o.real)}`)])
  })
  t.stops.forEach((st, i) => {
    const s = st.stay; if (!s || s.nights < 1) return
    ev('l' + i, ['DTSTART;VALUE=DATE:' + d(s.from), 'DTEND;VALUE=DATE:' + d(addDays(s.from, s.nights)), 'SUMMARY:' + e(`${s.name}, ${CITIES[st.city].n}`), s.addr ? 'LOCATION:' + e(s.addr) : '', 'DESCRIPTION:' + e(`Arrivée : ${stayHours(s)}\nDépart : ${stayOut(s)}\n${state(s, s.real)}`), 'TRANSP:TRANSPARENT'])
    const c = s.cancellable && Date.parse(s.cancelUntil) // dernier moment pour annuler sans frais, rappelé deux jours avant
    if (c && c > Date.now()) { const z = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''); ev('a' + i, ['DTSTART:' + z(c - 36e5), 'DTEND:' + z(c), 'SUMMARY:' + e(`Dernier moment pour annuler sans frais : ${s.name}`), 'DESCRIPTION:' + e('Revérifiez le prix dans Wayline avant cette date. Date à confirmer sur votre réservation.'), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(`Annulation gratuite bientôt terminée : ${s.name}`), 'TRIGGER:-P2D', 'END:VALARM']) }
  })
  out.push('END:VCALENDAR')
  const enc = new TextEncoder()
  return out.flatMap((line) => { // lignes de 75 octets au plus (norme iCalendar)
    const r = []; let cur = '', n = 0
    for (const ch of line) { const w = enc.encode(ch).length; if (n + w > 74) { r.push(cur); cur = ' '; n = 1 } cur += ch; n += w }
    r.push(cur); return r
  }).join('\r\n') + '\r\n'
}
ACTIONS.ics = () => {
  const t = trip(), a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([tripIcs(t)], { type: 'text/calendar' })); a.download = 'voyage-wayline.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

/* ---------- 4. Claude (éteint pendant la bêta) ---------- */
function iaOn() { return srcReady() && LS.get(SRK.ia) === '1' } // dit par le relais, voir relais/index.js
async function iaCall(tache, donnees) {
  const r = await fetch(SR.url + '/ia', { method: 'POST', headers: { 'content-type': 'application/json', 'x-wayline-relais': SR.code }, body: JSON.stringify({ tache, donnees }) })
  const d = await r.json().catch(() => null)
  if (!r.ok || !d || !d.resultat) throw new Error((d && d.error && d.error.message) || 'Claude ne répond pas')
  return d.resultat
}
// Ce que Claude reçoit pour conseiller : le voyage, sans nom, sans numéro de réservation ni adresse.
function adviceData(t) {
  const hh = hhOf(t), c = hhCounts(hh), leg = (o) => ({ transport: o.mode, depart: fmtTime(o.dep), arrivee: fmtTime(o.arrMin), jours: o.arrOff, duree: fmtDur(o.dur), changements: o.changes, prix: isReal(o) ? o.price : null }), stay = (s) => ({ nom: s.name, note: s.rating || null, prix: isReal(s) ? s.total : null, annulable: s.cancellable || null })
  return { voyageurs: { adultes: c.adults, ages_enfants: c.kids }, priorite: S.prefs.priority, rythme: S.prefs.pace, budget: t.budget || null,
    trajets: t.legs.filter((l) => l.opt).map((l) => ({ de: CITIES[l.from].n, a: CITIES[l.to].n, date: l.date, reserve: !!l.booked, choisi: leg(l.opt), autres: realLegOpts(l, l.date).filter((o) => o.key !== l.opt.key).slice(0, 4).map(leg) })),
    logements: t.stops.filter((s) => s.stay).map((s) => ({ ville: CITIES[s.city].n, arrivee: s.stay.from, nuits: s.stay.nights, reserve: !!s.stay.booked, choisi: stay(s.stay), autres: realStayOpts(s, s.stay).filter((o) => o.name !== s.stay.name).slice(0, 4).map(stay) })),
    alertes: issuesOf(t).filter((x) => x.level !== 'info').map((x) => x.title) }
}
function adviceHtml(t) {
  if (!iaOn()) return ''
  const a = R.advice && R.advice.id === t.id ? R.advice : null
  return `<div class="advice"><button class="btn wide" data-act="advice" ${a && a.busy ? 'disabled' : ''}>${ICON.spark} ${a && a.busy ? 'Claude étudie votre voyage…' : 'Demander l\'avis de Claude'}</button>${a && a.list ? `<ul>${a.list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="hint">Conseil rédigé par une IA à partir des offres affichées : vérifiez avant de réserver.</p>` : ''}</div>`
}
ACTIONS.advice = async () => {
  const t = trip(); R.advice = { id: t.id, busy: true }; render()
  try { const r = await iaCall('conseil', adviceData(t)); R.advice = { id: t.id, list: (r.conseils || []).slice(0, 4).map(String) } } catch (e) { R.advice = null; toast(e.message + '.') }
  refresh()
}

if (location.hash.startsWith('#invitation=')) receiveInvite(location.hash.slice(12))
