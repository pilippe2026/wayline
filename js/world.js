// Wayline : villes du monde entier (intégrées, utilisables hors ligne).
// [clé, nom, latitude, longitude, fuseau (h), pays (ISO), prix moyen d'une nuit d'hôtel pour 2 (€), autres noms]
'use strict'
const WORLD = [
  // Europe
  ['rennes', 'Rennes', 48.117, -1.678, 1, 'FR', 95], ['annecy', 'Annecy', 45.899, 6.129, 1, 'FR', 130], ['avignon', 'Avignon', 43.949, 4.806, 1, 'FR', 105],
  ['biarritz', 'Biarritz', 43.483, -1.559, 1, 'FR', 140], ['la rochelle', 'La Rochelle', 46.16, -1.151, 1, 'FR', 105], ['ajaccio', 'Ajaccio', 41.919, 8.738, 1, 'FR', 130, 'corse'],
  ['monaco', 'Monaco', 43.738, 7.425, 1, 'MC', 320], ['luxembourg', 'Luxembourg', 49.611, 6.13, 1, 'LU', 160],
  ['anvers', 'Anvers', 51.219, 4.402, 1, 'BE', 125, 'antwerpen,antwerp'], ['gand', 'Gand', 51.054, 3.717, 1, 'BE', 115, 'gent,ghent'],
  ['rotterdam', 'Rotterdam', 51.924, 4.478, 1, 'NL', 140], ['la haye', 'La Haye', 52.07, 4.3, 1, 'NL', 140, 'den haag,the hague'],
  ['hambourg', 'Hambourg', 53.551, 9.993, 1, 'DE', 140, 'hamburg'], ['cologne', 'Cologne', 50.938, 6.96, 1, 'DE', 125, 'koln'], ['francfort', 'Francfort', 50.11, 8.682, 1, 'DE', 140, 'frankfurt'],
  ['dresde', 'Dresde', 51.05, 13.738, 1, 'DE', 100, 'dresden'], ['heidelberg', 'Heidelberg', 49.398, 8.672, 1, 'DE', 120], ['salzbourg', 'Salzbourg', 47.809, 13.055, 1, 'AT', 140, 'salzburg'],
  ['innsbruck', 'Innsbruck', 47.269, 11.404, 1, 'AT', 130], ['bale', 'Bâle', 47.559, 7.589, 1, 'CH', 190, 'basel'], ['lausanne', 'Lausanne', 46.52, 6.633, 1, 'CH', 190], ['lucerne', 'Lucerne', 47.05, 8.31, 1, 'CH', 210, 'luzern'],
  ['zermatt', 'Zermatt', 46.02, 7.749, 1, 'CH', 260], ['interlaken', 'Interlaken', 46.686, 7.863, 1, 'CH', 200],
  ['oslo', 'Oslo', 59.914, 10.752, 1, 'NO', 170], ['bergen', 'Bergen', 60.391, 5.322, 1, 'NO', 160], ['helsinki', 'Helsinki', 60.17, 24.938, 2, 'FI', 140], ['rovaniemi', 'Rovaniemi', 66.503, 25.729, 2, 'FI', 170],
  ['reykjavik', 'Reykjavik', 64.146, -21.942, 0, 'IS', 210], ['dublin', 'Dublin', 53.35, -6.26, 0, 'IE', 180], ['galway', 'Galway', 53.27, -9.057, 0, 'IE', 140],
  ['manchester', 'Manchester', 53.481, -2.242, 0, 'GB', 130], ['liverpool', 'Liverpool', 53.408, -2.991, 0, 'GB', 120], ['bath', 'Bath', 51.381, -2.359, 0, 'GB', 160], ['oxford', 'Oxford', 51.752, -1.258, 0, 'GB', 170],
  ['glasgow', 'Glasgow', 55.864, -4.252, 0, 'GB', 120], ['york', 'York', 53.96, -1.087, 0, 'GB', 140],
  ['varsovie', 'Varsovie', 52.23, 21.012, 1, 'PL', 90, 'warszawa,warsaw'], ['gdansk', 'Gdańsk', 54.352, 18.646, 1, 'PL', 85], ['wroclaw', 'Wrocław', 51.108, 17.039, 1, 'PL', 75],
  ['bratislava', 'Bratislava', 48.149, 17.107, 1, 'SK', 85], ['ljubljana', 'Ljubljana', 46.057, 14.506, 1, 'SI', 110], ['zagreb', 'Zagreb', 45.815, 15.982, 1, 'HR', 95], ['zadar', 'Zadar', 44.119, 15.232, 1, 'HR', 110],
  ['belgrade', 'Belgrade', 44.787, 20.457, 1, 'RS', 80, 'beograd'], ['sarajevo', 'Sarajevo', 43.856, 18.413, 1, 'BA', 70], ['kotor', 'Kotor', 42.425, 18.771, 1, 'ME', 110],
  ['tirana', 'Tirana', 41.328, 19.818, 1, 'AL', 65], ['skopje', 'Skopje', 41.998, 21.425, 1, 'MK', 60], ['sofia', 'Sofia', 42.698, 23.322, 2, 'BG', 70], ['bucarest', 'Bucarest', 44.427, 26.103, 2, 'RO', 80, 'bucharest,bucuresti'],
  ['brasov', 'Brașov', 45.657, 25.601, 2, 'RO', 70], ['thessalonique', 'Thessalonique', 40.64, 22.944, 2, 'GR', 95, 'thessaloniki'], ['santorin', 'Santorin', 36.393, 25.461, 2, 'GR', 220, 'santorini'],
  ['mykonos', 'Mykonos', 37.446, 25.329, 2, 'GR', 250], ['heraklion', 'Héraklion', 35.339, 25.144, 2, 'GR', 110, 'heraklion,crete'], ['corfou', 'Corfou', 39.624, 19.922, 2, 'GR', 120, 'corfu'],
  ['istanbul', 'Istanbul', 41.008, 28.978, 3, 'TR', 110], ['cappadoce', 'Cappadoce', 38.643, 34.828, 3, 'TR', 120, 'goreme,cappadocia'], ['antalya', 'Antalya', 36.897, 30.713, 3, 'TR', 95],
  ['nicosie', 'Nicosie', 35.185, 33.382, 2, 'CY', 100], ['malte', 'La Valette', 35.899, 14.514, 1, 'MT', 130, 'malte,malta,valletta'],
  ['palerme', 'Palerme', 38.116, 13.361, 1, 'IT', 105, 'palermo,sicile'], ['catane', 'Catane', 37.502, 15.087, 1, 'IT', 100, 'catania'], ['cagliari', 'Cagliari', 39.224, 9.122, 1, 'IT', 110, 'sardaigne'],
  ['verone', 'Vérone', 45.438, 10.992, 1, 'IT', 130, 'verona'], ['pise', 'Pise', 43.716, 10.402, 1, 'IT', 110, 'pisa'], ['sienne', 'Sienne', 43.318, 11.331, 1, 'IT', 130, 'siena'], ['genes', 'Gênes', 44.405, 8.946, 1, 'IT', 110, 'genova,genoa'],
  ['come', 'Côme', 45.808, 9.085, 1, 'IT', 160, 'como,lac de come'], ['amalfi', 'Amalfi', 40.634, 14.603, 1, 'IT', 220, 'cote amalfitaine'], ['bari', 'Bari', 41.117, 16.872, 1, 'IT', 95],
  ['bilbao', 'Bilbao', 43.263, -2.935, 1, 'ES', 120], ['saint-sebastien', 'Saint-Sébastien', 43.318, -1.981, 1, 'ES', 170, 'san sebastian,donostia'], ['malaga', 'Malaga', 36.721, -4.421, 1, 'ES', 120],
  ['cordoue', 'Cordoue', 37.888, -4.779, 1, 'ES', 100, 'cordoba'], ['palma', 'Palma de Majorque', 39.57, 2.65, 1, 'ES', 150, 'majorque,mallorca'], ['ibiza', 'Ibiza', 38.907, 1.433, 1, 'ES', 200],
  ['tenerife', 'Tenerife', 28.291, -16.629, 0, 'ES', 130, 'canaries'], ['las palmas', 'Las Palmas', 28.124, -15.436, 0, 'ES', 110, 'gran canaria'], ['saint-jacques', 'Saint-Jacques-de-Compostelle', 42.878, -8.544, 1, 'ES', 95, 'santiago de compostela'],
  ['faro', 'Faro', 37.019, -7.93, 0, 'PT', 100, 'algarve'], ['funchal', 'Funchal', 32.65, -16.908, 0, 'PT', 120, 'madere,madeira'], ['ponta delgada', 'Ponta Delgada', 37.741, -25.668, -1, 'PT', 110, 'acores,azores'],
  ['sintra', 'Sintra', 38.8, -9.388, 0, 'PT', 130], ['tallinn', 'Tallinn', 59.437, 24.754, 2, 'EE', 100], ['riga', 'Riga', 56.95, 24.105, 2, 'LV', 85], ['vilnius', 'Vilnius', 54.687, 25.28, 2, 'LT', 80],
  // Afrique et Moyen-Orient
  ['casablanca', 'Casablanca', 33.573, -7.589, 1, 'MA', 90], ['fes', 'Fès', 34.033, -5.0, 1, 'MA', 80, 'fez'], ['agadir', 'Agadir', 30.428, -9.598, 1, 'MA', 90], ['essaouira', 'Essaouira', 31.513, -9.77, 1, 'MA', 85],
  ['tanger', 'Tanger', 35.759, -5.834, 1, 'MA', 80, 'tangier'], ['tunis', 'Tunis', 36.806, 10.181, 1, 'TN', 75], ['djerba', 'Djerba', 33.807, 10.845, 1, 'TN', 80], ['alger', 'Alger', 36.753, 3.059, 1, 'DZ', 85, 'algiers'],
  ['le caire', 'Le Caire', 30.044, 31.236, 2, 'EG', 80, 'caire,cairo'], ['louxor', 'Louxor', 25.687, 32.639, 2, 'EG', 70, 'luxor'], ['hurghada', 'Hurghada', 27.258, 33.812, 2, 'EG', 75],
  ['dakar', 'Dakar', 14.716, -17.467, 0, 'SN', 95], ['abidjan', 'Abidjan', 5.36, -4.008, 0, 'CI', 100], ['nairobi', 'Nairobi', -1.292, 36.822, 3, 'KE', 110], ['zanzibar', 'Zanzibar', -6.165, 39.202, 3, 'TZ', 110],
  ['le cap', 'Le Cap', -33.925, 18.424, 2, 'ZA', 110, 'cape town'], ['johannesburg', 'Johannesburg', -26.204, 28.047, 2, 'ZA', 90],
  ['maurice', 'Maurice', -20.162, 57.499, 4, 'MU', 160, 'ile maurice,mauritius,port louis'], ['la reunion', 'La Réunion', -20.882, 55.451, 4, 'RE', 110, 'ile de la reunion'],
  ['antananarivo', 'Antananarivo', -18.88, 47.508, 3, 'MG', 70, 'madagascar'], ['seychelles', 'Seychelles', -4.62, 55.452, 4, 'SC', 250, 'mahe'],
  ['dubai', 'Dubaï', 25.205, 55.27, 4, 'AE', 170, 'dubai'], ['abou dabi', 'Abou Dabi', 24.454, 54.377, 4, 'AE', 150, 'abu dhabi'], ['doha', 'Doha', 25.286, 51.534, 3, 'QA', 150],
  ['mascate', 'Mascate', 23.588, 58.383, 4, 'OM', 130, 'muscat'], ['amman', 'Amman', 31.954, 35.911, 3, 'JO', 100], ['petra', 'Pétra', 30.328, 35.444, 3, 'JO', 110, 'petra,wadi musa'],
  ['tel aviv', 'Tel Aviv', 32.085, 34.782, 2, 'IL', 220], ['jerusalem', 'Jérusalem', 31.768, 35.214, 2, 'IL', 190], ['beyrouth', 'Beyrouth', 33.894, 35.502, 2, 'LB', 110, 'beirut'],
  // Asie
  ['seoul', 'Séoul', 37.566, 126.978, 9, 'KR', 130, 'seoul'], ['busan', 'Busan', 35.18, 129.075, 9, 'KR', 110, 'pusan'], ['gyeongju', 'Gyeongju', 35.856, 129.225, 9, 'KR', 90],
  ['jeju', 'Jeju', 33.499, 126.531, 9, 'KR', 110], ['incheon', 'Incheon', 37.456, 126.705, 9, 'KR', 100],
  ['sapporo', 'Sapporo', 43.062, 141.354, 9, 'JP', 120], ['nara', 'Nara', 34.685, 135.805, 9, 'JP', 110], ['kanazawa', 'Kanazawa', 36.561, 136.656, 9, 'JP', 120], ['fukuoka', 'Fukuoka', 33.59, 130.402, 9, 'JP', 100],
  ['nagoya', 'Nagoya', 35.181, 136.906, 9, 'JP', 100], ['hakone', 'Hakone', 35.232, 139.107, 9, 'JP', 200], ['okinawa', 'Okinawa', 26.212, 127.681, 9, 'JP', 130, 'naha'], ['takayama', 'Takayama', 36.146, 137.252, 9, 'JP', 120],
  ['pekin', 'Pékin', 39.904, 116.407, 8, 'CN', 110, 'beijing'], ['shanghai', 'Shanghai', 31.23, 121.474, 8, 'CN', 120], ['xian', 'Xi\'an', 34.341, 108.94, 8, 'CN', 80, 'xi an'],
  ['chengdu', 'Chengdu', 30.573, 104.066, 8, 'CN', 80], ['guilin', 'Guilin', 25.274, 110.29, 8, 'CN', 70], ['hong kong', 'Hong Kong', 22.319, 114.169, 8, 'HK', 170], ['macao', 'Macao', 22.199, 113.544, 8, 'MO', 150, 'macau'],
  ['taipei', 'Taipei', 25.033, 121.565, 8, 'TW', 120], ['oulan-bator', 'Oulan-Bator', 47.886, 106.906, 8, 'MN', 80, 'ulaanbaatar'],
  ['chiang mai', 'Chiang Mai', 18.788, 98.985, 7, 'TH', 60], ['phuket', 'Phuket', 7.88, 98.392, 7, 'TH', 90], ['krabi', 'Krabi', 8.086, 98.906, 7, 'TH', 80], ['koh samui', 'Koh Samui', 9.512, 100.013, 7, 'TH', 110],
  ['hanoi', 'Hanoï', 21.028, 105.854, 7, 'VN', 60], ['ho chi minh', 'Hô Chi Minh-Ville', 10.823, 106.63, 7, 'VN', 65, 'saigon,ho chi minh ville'], ['hoi an', 'Hội An', 15.88, 108.338, 7, 'VN', 60, 'hoi an'],
  ['hue', 'Huế', 16.463, 107.59, 7, 'VN', 50], ['baie d halong', 'Baie d\'Hạ Long', 20.951, 107.08, 7, 'VN', 90, 'halong,ha long'], ['siem reap', 'Siem Reap', 13.367, 103.844, 7, 'KH', 60, 'angkor'],
  ['phnom penh', 'Phnom Penh', 11.556, 104.928, 7, 'KH', 60], ['luang prabang', 'Luang Prabang', 19.886, 102.135, 7, 'LA', 60], ['vientiane', 'Vientiane', 17.975, 102.633, 7, 'LA', 55],
  ['kuala lumpur', 'Kuala Lumpur', 3.139, 101.687, 8, 'MY', 80], ['penang', 'Penang', 5.416, 100.333, 8, 'MY', 70, 'george town'], ['langkawi', 'Langkawi', 6.35, 99.8, 8, 'MY', 90],
  ['singapour', 'Singapour', 1.352, 103.82, 8, 'SG', 200, 'singapore'], ['bali', 'Bali', -8.65, 115.216, 8, 'ID', 90, 'denpasar,ubud'], ['jakarta', 'Jakarta', -6.208, 106.846, 7, 'ID', 80],
  ['yogyakarta', 'Yogyakarta', -7.797, 110.371, 7, 'ID', 55], ['manille', 'Manille', 14.6, 120.984, 8, 'PH', 80, 'manila'], ['cebu', 'Cebu', 10.316, 123.885, 8, 'PH', 75], ['palawan', 'Palawan', 9.74, 118.735, 8, 'PH', 90, 'el nido,puerto princesa'],
  ['delhi', 'Delhi', 28.614, 77.209, 5.5, 'IN', 80, 'new delhi,new dehli,dehli'], ['mumbai', 'Mumbai', 19.076, 72.878, 5.5, 'IN', 100, 'bombay'], ['jaipur', 'Jaipur', 26.912, 75.787, 5.5, 'IN', 60],
  ['agra', 'Agra', 27.177, 78.008, 5.5, 'IN', 55], ['goa', 'Goa', 15.299, 74.124, 5.5, 'IN', 70], ['varanasi', 'Varanasi', 25.318, 82.974, 5.5, 'IN', 50, 'benares'], ['udaipur', 'Udaipur', 24.585, 73.712, 5.5, 'IN', 70],
  ['kochi', 'Kochi', 9.931, 76.267, 5.5, 'IN', 60, 'cochin,kerala'], ['bangalore', 'Bangalore', 12.972, 77.594, 5.5, 'IN', 80, 'bengaluru'], ['katmandou', 'Katmandou', 27.717, 85.324, 5.75, 'NP', 50, 'kathmandu'],
  ['colombo', 'Colombo', 6.927, 79.861, 5.5, 'LK', 80, 'sri lanka'], ['kandy', 'Kandy', 7.29, 80.634, 5.5, 'LK', 60], ['male', 'Malé', 4.175, 73.509, 5, 'MV', 250, 'maldives'],
  ['tachkent', 'Tachkent', 41.3, 69.24, 5, 'UZ', 70, 'tashkent'], ['samarcande', 'Samarcande', 39.654, 66.976, 5, 'UZ', 60, 'samarkand'],
  // Amériques
  ['los angeles', 'Los Angeles', 34.052, -118.244, -8, 'US', 220], ['san francisco', 'San Francisco', 37.775, -122.419, -8, 'US', 240], ['las vegas', 'Las Vegas', 36.17, -115.14, -8, 'US', 150],
  ['san diego', 'San Diego', 32.716, -117.161, -8, 'US', 200], ['seattle', 'Seattle', 47.606, -122.332, -8, 'US', 200], ['chicago', 'Chicago', 41.878, -87.63, -6, 'US', 200], ['miami', 'Miami', 25.762, -80.192, -5, 'US', 220],
  ['orlando', 'Orlando', 28.538, -81.379, -5, 'US', 160], ['la nouvelle-orleans', 'La Nouvelle-Orléans', 29.951, -90.072, -6, 'US', 180, 'nouvelle orleans,new orleans'], ['nashville', 'Nashville', 36.163, -86.781, -6, 'US', 200],
  ['philadelphie', 'Philadelphie', 39.953, -75.165, -5, 'US', 190, 'philadelphia'], ['denver', 'Denver', 39.739, -104.99, -7, 'US', 170], ['phoenix', 'Phoenix', 33.448, -112.074, -7, 'US', 150],
  ['grand canyon', 'Grand Canyon', 36.106, -112.113, -7, 'US', 200], ['honolulu', 'Honolulu', 21.307, -157.858, -10, 'US', 260, 'hawai,hawaii'], ['austin', 'Austin', 30.267, -97.743, -6, 'US', 180],
  ['quebec', 'Québec', 46.813, -71.208, -5, 'CA', 160], ['toronto', 'Toronto', 43.653, -79.383, -5, 'CA', 180], ['vancouver', 'Vancouver', 49.283, -123.121, -8, 'CA', 190], ['ottawa', 'Ottawa', 45.421, -75.697, -5, 'CA', 160],
  ['banff', 'Banff', 51.178, -115.571, -7, 'CA', 230], ['mexico', 'Mexico', 19.433, -99.133, -6, 'MX', 100, 'mexico city'], ['cancun', 'Cancún', 21.162, -86.851, -5, 'MX', 150, 'cancun'],
  ['tulum', 'Tulum', 20.211, -87.465, -5, 'MX', 160], ['oaxaca', 'Oaxaca', 17.073, -96.726, -6, 'MX', 80], ['la havane', 'La Havane', 23.113, -82.366, -5, 'CU', 90, 'havane,havana'],
  ['punta cana', 'Punta Cana', 18.582, -68.405, -4, 'DO', 150], ['pointe-a-pitre', 'Pointe-à-Pitre', 16.241, -61.533, -4, 'GP', 110, 'guadeloupe'], ['fort-de-france', 'Fort-de-France', 14.616, -61.059, -4, 'MQ', 110, 'martinique'],
  ['san jose', 'San José', 9.928, -84.091, -6, 'CR', 90, 'costa rica'], ['panama', 'Panama', 8.983, -79.517, -5, 'PA', 100], ['bogota', 'Bogota', 4.711, -74.072, -5, 'CO', 70], ['carthagene', 'Carthagène', 10.391, -75.479, -5, 'CO', 100, 'cartagena'],
  ['medellin', 'Medellín', 6.244, -75.581, -5, 'CO', 70], ['lima', 'Lima', -12.046, -77.043, -5, 'PE', 80], ['cusco', 'Cusco', -13.532, -71.968, -5, 'PE', 70, 'cuzco,machu picchu'], ['quito', 'Quito', -0.18, -78.468, -5, 'EC', 70],
  ['la paz', 'La Paz', -16.49, -68.119, -4, 'BO', 60], ['santiago', 'Santiago du Chili', -33.449, -70.669, -3, 'CL', 90, 'santiago de chile'], ['buenos aires', 'Buenos Aires', -34.604, -58.382, -3, 'AR', 80],
  ['ushuaia', 'Ushuaïa', -54.801, -68.303, -3, 'AR', 130], ['rio de janeiro', 'Rio de Janeiro', -22.907, -43.173, -3, 'BR', 110, 'rio'], ['sao paulo', 'São Paulo', -23.551, -46.633, -3, 'BR', 100],
  ['salvador', 'Salvador de Bahia', -12.971, -38.501, -3, 'BR', 80], ['montevideo', 'Montevideo', -34.901, -56.165, -3, 'UY', 90],
  // Océanie
  ['sydney', 'Sydney', -33.869, 151.209, 10, 'AU', 190], ['melbourne', 'Melbourne', -37.814, 144.963, 10, 'AU', 170], ['brisbane', 'Brisbane', -27.47, 153.026, 10, 'AU', 150], ['cairns', 'Cairns', -16.92, 145.771, 10, 'AU', 140],
  ['perth', 'Perth', -31.951, 115.861, 8, 'AU', 150], ['auckland', 'Auckland', -36.848, 174.763, 12, 'NZ', 150], ['queenstown', 'Queenstown', -45.031, 168.663, 12, 'NZ', 190], ['wellington', 'Wellington', -41.286, 174.776, 12, 'NZ', 140],
  ['papeete', 'Papeete', -17.551, -149.558, -10, 'PF', 220, 'tahiti,polynesie'], ['noumea', 'Nouméa', -22.276, 166.458, 11, 'NC', 150, 'nouvelle caledonie'], ['fidji', 'Fidji', -17.713, 178.065, 12, 'FJ', 170, 'fiji,nadi'],
]

// Pays → région. Les régions servent au train (réseaux reliés), au car, à la voiture et aux formalités.
const COUNTRY_REGION = (cc) => {
  if (['US', 'CA'].includes(cc)) return 'na'
  if (cc === 'JP') return 'jp'
  if (cc === 'KR') return 'kr'
  if (['CN', 'HK', 'MO'].includes(cc)) return 'cn'
  if (cc === 'IN') return 'in'
  if (['AU', 'NZ', 'PF', 'NC', 'FJ'].includes(cc)) return 'oc'
  if (['MX', 'CU', 'DO', 'GP', 'MQ', 'CR', 'PA', 'CO', 'PE', 'EC', 'BO', 'CL', 'AR', 'BR', 'UY', 'VE', 'GT'].includes(cc)) return 'am'
  if (['AE', 'QA', 'OM', 'JO', 'IL', 'LB', 'SA', 'BH', 'KW'].includes(cc)) return 'me'
  if (['MA', 'TN', 'DZ', 'EG', 'SN', 'CI', 'KE', 'TZ', 'ZA', 'MU', 'RE', 'MG', 'SC'].includes(cc) || /^(A[OG]|B[FIJW]|C[DFGMV]|E[RT]|G[AHMNQW]|L[RSY]|M[LRWZ]|N[AEG]|RW|S[DLOS]|T[DG]|UG|Z[MW])$/.test(cc)) return 'af'
  if (['TR', 'CY'].includes(cc)) return 'tr'
  if (['TH', 'VN', 'KH', 'LA', 'MY', 'SG', 'ID', 'PH', 'MM', 'TW', 'MN', 'NP', 'LK', 'MV', 'UZ', 'KZ', 'BD', 'PK', 'BT'].includes(cc)) return 'as'
  return 'eu'
}
// Destinations insulaires : pas de voiture ni de car depuis le continent.
const ISLANDS = new Set(['ajaccio', 'reykjavik', 'santorin', 'mykonos', 'heraklion', 'corfou', 'nicosie', 'malte', 'palerme', 'catane', 'cagliari', 'palma', 'ibiza', 'tenerife', 'las palmas', 'funchal', 'ponta delgada',
  'maurice', 'la reunion', 'antananarivo', 'seychelles', 'jeju', 'okinawa', 'bali', 'cebu', 'palawan', 'male', 'honolulu', 'la havane', 'punta cana', 'pointe-a-pitre', 'fort-de-france', 'papeete', 'noumea', 'fidji', 'taipei', 'hong kong', 'macao',
  'phuket', 'koh samui', 'langkawi', 'penang', 'singapour', 'jakarta', 'yogyakarta', 'manille', 'colombo', 'kandy', 'zanzibar', 'djerba', 'dublin', 'galway', 'auckland', 'queenstown', 'wellington'])

const CITY_GROUPS = { gb: ['londres', 'edimbourg', 'manchester', 'liverpool', 'bath', 'oxford', 'glasgow', 'york'] }

// Ville hors liste : son aéroport est le plus proche qui a des vols réguliers (aucun à moins de 500 km : pas d'avion).
function airLabel(c) { const a = airportsNear(c)[0]; return a ? `${a.city} (${a.id})` : null }
function addCity(key, c) {
  if (CITIES[key]) return
  const r = COUNTRY_REGION(c.cc)
  CITIES[key] = { n: c.n, lat: c.lat, lon: c.lon, r, cc: c.cc, tz: c.tz, p: c.p || 110, st: c.n + ' (gare centrale)', ap: c.ap === null ? null : c.custom ? airLabel(c) : c.n + ' (aéroport)', q: c.q || ['Centre-ville'],
    a: c.a || [], far: !['eu', 'af', 'tr'].includes(r) || c.cc === 'RE' || c.cc === 'MU' || c.cc === 'SC' || c.cc === 'MG', island: ISLANDS.has(key) || !!c.island, noRail: !!c.noRail, custom: !!c.custom }
}
WORLD.forEach(([k, n, lat, lon, tz, cc, p, a]) => { if (lat !== undefined) addCity(k, { n, lat, lon, tz, cc, p, a: a ? a.split(',') : [] }) })
// Compléter les villes d'origine (pays, île)
const CC_OF = { paris: 'FR', lyon: 'FR', marseille: 'FR', nice: 'FR', bordeaux: 'FR', lille: 'FR', nantes: 'FR', strasbourg: 'FR', toulouse: 'FR', montpellier: 'FR', londres: 'GB', edimbourg: 'GB', amsterdam: 'NL', bruxelles: 'BE', bruges: 'BE',
  berlin: 'DE', munich: 'DE', vienne: 'AT', prague: 'CZ', budapest: 'HU', zurich: 'CH', geneve: 'CH', copenhague: 'DK', stockholm: 'SE', lisbonne: 'PT', porto: 'PT', madrid: 'ES', barcelone: 'ES', seville: 'ES', valence: 'ES', grenade: 'ES',
  rome: 'IT', florence: 'IT', venise: 'IT', milan: 'IT', naples: 'IT', bologne: 'IT', turin: 'IT', athenes: 'GR', dubrovnik: 'HR', split: 'HR', cracovie: 'PL', marrakech: 'MA', tokyo: 'JP', kyoto: 'JP', osaka: 'JP', hiroshima: 'JP',
  newyork: 'US', boston: 'US', washington: 'US', montreal: 'CA', bangkok: 'TH' }
for (const [k, cc] of Object.entries(CC_OF)) { if (CITIES[k]) { CITIES[k].cc = cc; CITIES[k].r = COUNTRY_REGION(cc); if (k === 'marrakech') CITIES[k].far = false } }

// Formalités (voyageurs partant de France). Simplifié : à vérifier sur diplomatie.gouv.fr avant le départ.
const NO_FORMALITY = new Set(['FR', 'BE', 'NL', 'LU', 'DE', 'AT', 'CH', 'IT', 'ES', 'PT', 'GR', 'MT', 'SI', 'HR', 'SK', 'CZ', 'PL', 'HU', 'DK', 'SE', 'NO', 'FI', 'IS', 'EE', 'LV', 'LT', 'LI', 'MC', 'IE', 'CY', 'RO', 'BG', 'GP', 'MQ', 'RE', 'PF', 'NC'])
const COUNTRY_FR = { US: 'États-Unis', CA: 'Canada', GB: 'Royaume-Uni', JP: 'Japon', KR: 'Corée du Sud', CN: 'Chine', HK: 'Hong Kong', MO: 'Macao', TW: 'Taïwan', TH: 'Thaïlande', VN: 'Viêt Nam', KH: 'Cambodge', LA: 'Laos',
  MY: 'Malaisie', SG: 'Singapour', ID: 'Indonésie', PH: 'Philippines', IN: 'Inde', NP: 'Népal', LK: 'Sri Lanka', MV: 'Maldives', UZ: 'Ouzbékistan', MN: 'Mongolie', AE: 'Émirats arabes unis', QA: 'Qatar', OM: 'Oman', JO: 'Jordanie',
  IL: 'Israël', LB: 'Liban', TR: 'Turquie', MA: 'Maroc', TN: 'Tunisie', DZ: 'Algérie', EG: 'Égypte', SN: 'Sénégal', CI: 'Côte d\'Ivoire', KE: 'Kenya', TZ: 'Tanzanie', ZA: 'Afrique du Sud', MU: 'Maurice', MG: 'Madagascar', SC: 'Seychelles',
  MX: 'Mexique', CU: 'Cuba', DO: 'République dominicaine', CR: 'Costa Rica', PA: 'Panama', CO: 'Colombie', PE: 'Pérou', EC: 'Équateur', BO: 'Bolivie', CL: 'Chili', AR: 'Argentine', BR: 'Brésil', UY: 'Uruguay',
  AU: 'Australie', NZ: 'Nouvelle-Zélande', FJ: 'Fidji', RS: 'Serbie', BA: 'Bosnie-Herzégovine', ME: 'Monténégro', AL: 'Albanie', MK: 'Macédoine du Nord' }
const FORMALITY_TEXT = {
  US: 'Passeport et autorisation ESTA pour chaque voyageur, enfants et bébés compris, à demander avant le départ.',
  CA: 'Passeport et autorisation de voyage électronique (AVE) pour chaque voyageur arrivant en avion.',
  GB: 'Passeport et autorisation de voyage électronique britannique (ETA) pour chaque voyageur, enfants compris.',
  AU: 'Passeport et visa électronique (eVisitor) pour chaque voyageur, à demander avant le départ.',
  NZ: 'Passeport et autorisation NZeTA pour chaque voyageur, à demander avant le départ.',
  KR: 'Passeport valide pour chaque voyageur ; vérifiez si une autorisation K-ETA est demandée à la date du voyage.',
  IN: 'Passeport et visa (e-Visa possible) pour chaque voyageur, enfants compris.',
  CN: 'Passeport valide ; vérifiez les règles de visa en vigueur à la date du voyage.',
}
function formalites(cc, from) {
  if (!cc || cc === from || (NO_FORMALITY.has(cc) && NO_FORMALITY.has(from || 'FR'))) return null
  return FORMALITY_TEXT[cc] || `Passeport valide pour chaque voyageur, y compris les enfants ; vérifiez s'il faut un visa sur diplomatie.gouv.fr.`
}
