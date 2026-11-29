// Wayline : données simulées (villes, gares, aéroports, quartiers, prix de base).
// Les prix, horaires et logements de cette version sont SIMULÉS : ils servent à tester l'expérience.
'use strict'

// r = région (eu, jp, na, as, af) ; tz = décalage horaire approximatif ; p = prix moyen d'une nuit d'hôtel (2 adultes)
// st = gare principale ; ap = aéroport (null = pas d'aéroport) ; noRail = pas de train depuis le reste de la région
const CITIES = {
  paris: { n: 'Paris', lat: 48.857, lon: 2.352, r: 'eu', tz: 1, p: 165, st: 'Paris Gare de Lyon', ap: 'Paris-Charles de Gaulle', q: ['Le Marais', 'Montmartre', 'Saint-Germain'] },
  lyon: { n: 'Lyon', lat: 45.764, lon: 4.836, r: 'eu', tz: 1, p: 115, st: 'Lyon Part-Dieu', ap: 'Lyon Saint-Exupéry', q: ['Presqu\'île', 'Vieux Lyon', 'Croix-Rousse'] },
  marseille: { n: 'Marseille', lat: 43.296, lon: 5.37, r: 'eu', tz: 1, p: 110, st: 'Marseille Saint-Charles', ap: 'Marseille Provence', q: ['Vieux-Port', 'Le Panier'] },
  nice: { n: 'Nice', lat: 43.71, lon: 7.262, r: 'eu', tz: 1, p: 140, st: 'Nice Ville', ap: 'Nice Côte d\'Azur', q: ['Vieux Nice', 'Carré d\'Or'] },
  bordeaux: { n: 'Bordeaux', lat: 44.838, lon: -0.579, r: 'eu', tz: 1, p: 115, st: 'Bordeaux Saint-Jean', ap: 'Bordeaux-Mérignac', q: ['Chartrons', 'Saint-Pierre'] },
  lille: { n: 'Lille', lat: 50.629, lon: 3.057, r: 'eu', tz: 1, p: 100, st: 'Lille Europe', ap: 'Lille-Lesquin', q: ['Vieux-Lille', 'Wazemmes'] },
  nantes: { n: 'Nantes', lat: 47.218, lon: -1.554, r: 'eu', tz: 1, p: 95, st: 'Nantes', ap: 'Nantes Atlantique', q: ['Bouffay', 'Île de Nantes'] },
  strasbourg: { n: 'Strasbourg', lat: 48.573, lon: 7.752, r: 'eu', tz: 1, p: 105, st: 'Strasbourg', ap: 'Strasbourg-Entzheim', q: ['Petite France', 'Krutenau'] },
  toulouse: { n: 'Toulouse', lat: 43.605, lon: 1.444, r: 'eu', tz: 1, p: 100, st: 'Toulouse Matabiau', ap: 'Toulouse-Blagnac', q: ['Capitole', 'Saint-Cyprien'] },
  montpellier: { n: 'Montpellier', lat: 43.611, lon: 3.877, r: 'eu', tz: 1, p: 95, st: 'Montpellier Saint-Roch', ap: 'Montpellier Méditerranée', q: ['Écusson', 'Antigone'] },
  londres: { n: 'Londres', lat: 51.507, lon: -0.128, r: 'eu', tz: 0, p: 210, st: 'London St Pancras', ap: 'London Heathrow', q: ['Covent Garden', 'South Bank', 'Camden'], a: ['london'] },
  edimbourg: { n: 'Édimbourg', lat: 55.953, lon: -3.189, r: 'eu', tz: 0, p: 160, st: 'Edinburgh Waverley', ap: 'Edinburgh Airport', q: ['Old Town', 'Leith'], a: ['edinburgh'] },
  amsterdam: { n: 'Amsterdam', lat: 52.368, lon: 4.904, r: 'eu', tz: 1, p: 190, st: 'Amsterdam Centraal', ap: 'Amsterdam Schiphol', q: ['Jordaan', 'De Pijp'] },
  bruxelles: { n: 'Bruxelles', lat: 50.85, lon: 4.352, r: 'eu', tz: 1, p: 130, st: 'Bruxelles-Midi', ap: 'Brussels Airport', q: ['Sablon', 'Saint-Gilles'], a: ['brussels'] },
  bruges: { n: 'Bruges', lat: 51.209, lon: 3.225, r: 'eu', tz: 1, p: 135, st: 'Brugge', ap: null, q: ['Centre historique'] },
  berlin: { n: 'Berlin', lat: 52.52, lon: 13.405, r: 'eu', tz: 1, p: 120, st: 'Berlin Hbf', ap: 'Berlin Brandenburg', q: ['Mitte', 'Kreuzberg', 'Prenzlauer Berg'] },
  munich: { n: 'Munich', lat: 48.135, lon: 11.582, r: 'eu', tz: 1, p: 150, st: 'München Hbf', ap: 'Munich Airport', q: ['Altstadt', 'Schwabing'], a: ['munchen'] },
  vienne: { n: 'Vienne', lat: 48.208, lon: 16.373, r: 'eu', tz: 1, p: 135, st: 'Wien Hbf', ap: 'Vienna International', q: ['Innere Stadt', 'Neubau'], a: ['vienna', 'wien'] },
  prague: { n: 'Prague', lat: 50.075, lon: 14.438, r: 'eu', tz: 1, p: 105, st: 'Praha hlavní nádraží', ap: 'Prague Václav Havel', q: ['Malá Strana', 'Vinohrady'] },
  budapest: { n: 'Budapest', lat: 47.498, lon: 19.04, r: 'eu', tz: 1, p: 95, st: 'Budapest-Keleti', ap: 'Budapest Ferenc Liszt', q: ['Belváros', 'Buda'] },
  zurich: { n: 'Zurich', lat: 47.377, lon: 8.54, r: 'eu', tz: 1, p: 220, st: 'Zürich HB', ap: 'Zurich Airport', q: ['Altstadt', 'Seefeld'] },
  geneve: { n: 'Genève', lat: 46.204, lon: 6.143, r: 'eu', tz: 1, p: 210, st: 'Genève Cornavin', ap: 'Genève Aéroport', q: ['Vieille-Ville', 'Pâquis'] },
  copenhague: { n: 'Copenhague', lat: 55.676, lon: 12.568, r: 'eu', tz: 1, p: 190, st: 'København H', ap: 'Copenhagen Kastrup', q: ['Nyhavn', 'Vesterbro'] },
  stockholm: { n: 'Stockholm', lat: 59.329, lon: 18.069, r: 'eu', tz: 1, p: 170, st: 'Stockholm Central', ap: 'Stockholm Arlanda', q: ['Gamla Stan', 'Södermalm'] },
  lisbonne: { n: 'Lisbonne', lat: 38.722, lon: -9.139, r: 'eu', tz: 0, p: 140, st: 'Lisboa Santa Apolónia', ap: 'Lisboa Humberto Delgado', q: ['Alfama', 'Chiado', 'Príncipe Real'], a: ['lisbon', 'lisboa'] },
  porto: { n: 'Porto', lat: 41.158, lon: -8.629, r: 'eu', tz: 0, p: 115, st: 'Porto Campanhã', ap: 'Porto Francisco Sá Carneiro', q: ['Ribeira', 'Cedofeita'] },
  madrid: { n: 'Madrid', lat: 40.417, lon: -3.704, r: 'eu', tz: 1, p: 135, st: 'Madrid Puerta de Atocha', ap: 'Madrid-Barajas', q: ['Malasaña', 'La Latina', 'Retiro'] },
  barcelone: { n: 'Barcelone', lat: 41.385, lon: 2.173, r: 'eu', tz: 1, p: 165, st: 'Barcelona Sants', ap: 'Barcelona El Prat', q: ['Eixample', 'Gràcia', 'Born'], a: ['barcelona'] },
  seville: { n: 'Séville', lat: 37.389, lon: -5.984, r: 'eu', tz: 1, p: 120, st: 'Sevilla Santa Justa', ap: 'Sevilla', q: ['Santa Cruz', 'Triana'], a: ['sevilla'] },
  valence: { n: 'Valence', lat: 39.47, lon: -0.376, r: 'eu', tz: 1, p: 110, st: 'València Joaquín Sorolla', ap: 'Valencia', q: ['Ciutat Vella', 'Ruzafa'], a: ['valencia'] },
  grenade: { n: 'Grenade', lat: 37.177, lon: -3.598, r: 'eu', tz: 1, p: 100, st: 'Granada', ap: 'Granada-Jaén', q: ['Albaicín', 'Realejo'], a: ['granada'] },
  rome: { n: 'Rome', lat: 41.903, lon: 12.496, r: 'eu', tz: 1, p: 160, st: 'Roma Termini', ap: 'Roma Fiumicino', q: ['Trastevere', 'Monti', 'Prati'], a: ['roma'] },
  florence: { n: 'Florence', lat: 43.77, lon: 11.255, r: 'eu', tz: 1, p: 155, st: 'Firenze Santa Maria Novella', ap: 'Firenze Peretola', q: ['Oltrarno', 'Santa Croce'], a: ['firenze'] },
  venise: { n: 'Venise', lat: 45.441, lon: 12.316, r: 'eu', tz: 1, p: 190, st: 'Venezia Santa Lucia', ap: 'Venezia Marco Polo', q: ['Cannaregio', 'Dorsoduro', 'Castello'], a: ['venezia', 'venice'] },
  milan: { n: 'Milan', lat: 45.464, lon: 9.19, r: 'eu', tz: 1, p: 160, st: 'Milano Centrale', ap: 'Milano Malpensa', q: ['Brera', 'Navigli'], a: ['milano'] },
  naples: { n: 'Naples', lat: 40.852, lon: 14.268, r: 'eu', tz: 1, p: 110, st: 'Napoli Centrale', ap: 'Napoli Capodichino', q: ['Centro Storico', 'Chiaia'], a: ['napoli'] },
  bologne: { n: 'Bologne', lat: 44.494, lon: 11.343, r: 'eu', tz: 1, p: 125, st: 'Bologna Centrale', ap: 'Bologna Marconi', q: ['Centro', 'Santo Stefano'], a: ['bologna'] },
  turin: { n: 'Turin', lat: 45.07, lon: 7.687, r: 'eu', tz: 1, p: 110, st: 'Torino Porta Nuova', ap: 'Torino Caselle', q: ['Centro', 'Vanchiglia'], a: ['torino'] },
  athenes: { n: 'Athènes', lat: 37.984, lon: 23.728, r: 'eu', tz: 2, p: 120, st: 'Athína Larissis', ap: 'Athènes Elefthérios-Venizélos', q: ['Plaka', 'Koukaki'], noRail: true, a: ['athens'] },
  dubrovnik: { n: 'Dubrovnik', lat: 42.65, lon: 18.094, r: 'eu', tz: 1, p: 150, st: 'Dubrovnik (gare routière)', ap: 'Dubrovnik', q: ['Vieille ville', 'Lapad'], noRail: true },
  split: { n: 'Split', lat: 43.508, lon: 16.44, r: 'eu', tz: 1, p: 120, st: 'Split', ap: 'Split', q: ['Palais de Dioclétien', 'Varoš'] },
  cracovie: { n: 'Cracovie', lat: 50.065, lon: 19.945, r: 'eu', tz: 1, p: 85, st: 'Kraków Główny', ap: 'Kraków Balice', q: ['Stare Miasto', 'Kazimierz'], a: ['krakow'] },
  marrakech: { n: 'Marrakech', lat: 31.63, lon: -7.99, r: 'af', tz: 1, p: 95, st: 'Marrakech', ap: 'Marrakech-Ménara', q: ['Médina', 'Guéliz'], noRail: true },
  tokyo: { n: 'Tokyo', lat: 35.68, lon: 139.76, r: 'jp', tz: 9, p: 170, st: 'Tokyo Station', ap: 'Tokyo Haneda', q: ['Asakusa', 'Shinjuku', 'Ginza'], far: true },
  kyoto: { n: 'Kyoto', lat: 35.01, lon: 135.768, r: 'jp', tz: 9, p: 160, st: 'Kyoto Station', ap: null, q: ['Gion', 'Higashiyama'], far: true },
  osaka: { n: 'Osaka', lat: 34.694, lon: 135.502, r: 'jp', tz: 9, p: 130, st: 'Shin-Osaka', ap: 'Osaka Kansai', q: ['Namba', 'Umeda'], far: true },
  hiroshima: { n: 'Hiroshima', lat: 34.385, lon: 132.455, r: 'jp', tz: 9, p: 110, st: 'Hiroshima Station', ap: 'Hiroshima Airport', q: ['Naka-ku'], far: true },
  newyork: { n: 'New York', lat: 40.713, lon: -74.006, r: 'na', tz: -5, p: 260, st: 'New York Penn Station', ap: 'New York JFK', q: ['Manhattan', 'Brooklyn'], a: ['new york', 'ny'], far: true },
  boston: { n: 'Boston', lat: 42.36, lon: -71.059, r: 'na', tz: -5, p: 230, st: 'Boston South Station', ap: 'Boston Logan', q: ['Back Bay', 'North End'], far: true },
  washington: { n: 'Washington', lat: 38.907, lon: -77.037, r: 'na', tz: -5, p: 220, st: 'Washington Union Station', ap: 'Washington Dulles', q: ['Georgetown', 'Dupont Circle'], far: true },
  montreal: { n: 'Montréal', lat: 45.502, lon: -73.567, r: 'na', tz: -5, p: 170, st: 'Montréal Gare Centrale', ap: 'Montréal-Trudeau', q: ['Vieux-Montréal', 'Plateau'], far: true },
  bangkok: { n: 'Bangkok', lat: 13.756, lon: 100.502, r: 'as', tz: 7, p: 75, st: 'Krung Thep Aphiwat', ap: 'Bangkok Suvarnabhumi', q: ['Sukhumvit', 'Riverside'], noRail: true, far: true },
}

const FORMALITES = {
  jp: 'Japon : passeport valide pour toute la durée du séjour ; vérifiez les règles d\'entrée en vigueur avant le départ.',
  na: 'États-Unis / Canada : passeport et autorisation électronique de voyage (ESTA ou AVE) pour chaque voyageur, enfants compris.',
  as: 'Thaïlande : passeport valide au moins 6 mois ; vérifiez les règles d\'entrée en vigueur.',
  af: 'Maroc : passeport valide pour chaque voyageur, y compris les enfants.',
}

const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre']
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const DAYS_SHORT = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']
const DAYS_LONG = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const NUMBER_WORDS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30 }

// Formules de logement (simulées)
const TIERS = {
  eco: { label: 'Studio', long: 'Studio économique', cap: 2, capKid: 1, f: 0.7, checkin: '15:00', until: '20:00', cancellable: false, perks: 'Accueil sur place de 15 h à 20 h' },
  std: { label: 'Hôtel', long: 'Hôtel, chambre familiale', cap: 2, capKid: 2, f: 1, checkin: '15:00', until: '24:00', cancellable: true, perks: 'Réception 24 h/24, petit-déjeuner possible' },
  confort: { label: 'Appartement', long: 'Appartement 2 chambres', cap: 4, capKid: 2, f: 1.3, checkin: '16:00', until: '22:00', cancellable: true, perks: 'Cuisine, lave-linge, lit bébé sur demande' },
}

const MODES = {
  train: { label: 'Train', short: 'Train' },
  avion: { label: 'Avion', short: 'Vol' },
  bus: { label: 'Car', short: 'Car' },
  voiture: { label: 'Voiture', short: 'Voiture' },
}
