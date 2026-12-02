// First fill of local facts for every venue except Manassas (already filled).
// Researched 2026-12-02 from landlord, transit-operator and news pages; see the PR for
// sources and the points each venue manager should confirm. The migration only writes
// fields that are still blank, so anything typed in the CMS is kept.
//
// US venues carry Spanish; EU venues carry Dutch, French and Spanish.

type Text = { en: string; es?: string; nl?: string; fr?: string };

export type LocalFactsFill = {
  locationSlug: string;
  landmark?: string;
  /** Set only where the stored flag is known to be wrong or the landmark is new. */
  landmarkIsInside?: boolean;
  where?: Text;
  parking?: Text;
  transit?: Text;
  goodFor?: Text;
  localTip?: Text;
  nearbyTowns?: string[];
};

export const LOCAL_FACTS_FILL: LocalFactsFill[] = [
  {
    locationSlug: 'mount-prospect',
    transit: {
      en: 'Randhurst Village is at Rand Road (US 12) and Elmhurst Road (IL 83). Pace Route 234 stops at Randhurst and links to the Mount Prospect Metra station.',
      es: 'Randhurst Village está en Rand Road (US 12) y Elmhurst Road (IL 83). La ruta 234 de Pace para en Randhurst y conecta con la estación de Metra de Mount Prospect.',
    },
    goodFor: {
      en: "Families, birthday parties, school trips and work teams from Chicago's northwest suburbs.",
      es: 'Familias, fiestas de cumpleaños, excursiones escolares y equipos de trabajo de los suburbios del noroeste de Chicago.',
    },
    nearbyTowns: ['Prospect Heights', 'Arlington Heights', 'Des Plaines', 'Wheeling', 'Palatine', 'Rolling Meadows', 'Elk Grove Village', 'Buffalo Grove', 'Glenview', 'Park Ridge', 'Niles', 'Northbrook'],
  },
  {
    locationSlug: 'orland-park',
    // The venue is its own building on the mall ring road, not inside the mall.
    landmarkIsInside: false,
    where: {
      en: 'In its own building on the ring road around Orland Square mall, between Sky Zone and Slick City.',
      es: 'En un edificio propio en la vía que rodea el centro comercial Orland Square, entre Sky Zone y Slick City.',
    },
    transit: {
      en: 'Orland Square is at La Grange Road (US 45) and 151st Street. Pace routes 364 and 379 serve the mall.',
      es: 'Orland Square está en La Grange Road (US 45) y la calle 151. Las rutas 364 y 379 de Pace dan servicio al centro comercial.',
    },
    goodFor: {
      en: "Families, birthday parties, school trips and work teams from Chicago's southwest suburbs.",
      es: 'Familias, fiestas de cumpleaños, excursiones escolares y equipos de trabajo de los suburbios del suroeste de Chicago.',
    },
    nearbyTowns: ['Orland Hills', 'Tinley Park', 'Palos Park', 'Palos Heights', 'Mokena', 'Homer Glen', 'Oak Forest', 'Palos Hills', 'Lockport', 'New Lenox', 'Frankfort', 'Hickory Hills'],
  },
  {
    locationSlug: 'houston',
    where: {
      en: "Suite 355 at Marq'E Entertainment Center, home to a Regal Edwards cinema, the Houston Improv and Dave & Buster's.",
      es: "Suite 355 en Marq'E Entertainment Center, donde también están un cine Regal Edwards, el Houston Improv y Dave & Buster's.",
    },
    transit: {
      en: "Marq'E is where Loop 610 meets the Katy Freeway (I-10). METRO's Northwest Transit Center is nearby on Old Katy Road.",
      es: "Marq'E está donde el Loop 610 se cruza con la Katy Freeway (I-10). El Northwest Transit Center de METRO está cerca, en Old Katy Road.",
    },
    goodFor: {
      en: 'Families, birthday parties, school trips and work teams from across Houston, including Memorial, Spring Branch and the Heights.',
      es: 'Familias, fiestas de cumpleaños, excursiones escolares y equipos de trabajo de todo Houston, incluidos Memorial, Spring Branch y the Heights.',
    },
    nearbyTowns: ['Spring Branch', 'Timbergrove', 'Memorial', 'Uptown', 'Hedwig Village', 'Garden Oaks', 'Oak Forest', 'The Heights', 'Bunker Hill Village', 'Piney Point Village', 'River Oaks', 'Bellaire'],
  },
  {
    locationSlug: 'dallas',
    where: {
      en: 'Suite 210 at Mockingbird Station, a center of restaurants, shops and the Angelika Film Center.',
      es: 'Suite 210 en Mockingbird Station, un centro con restaurantes, tiendas y el cine Angelika Film Center.',
    },
    parking: {
      en: 'Mockingbird Station offers free valet in front of Centre and The Finch, 11am to 10pm Monday to Friday and 11am to midnight on weekends.',
      es: 'Mockingbird Station ofrece valet gratuito frente a Centre y The Finch, de 11 a. m. a 10 p. m. de lunes a viernes y de 11 a. m. a medianoche los fines de semana.',
    },
    transit: {
      en: 'DART Red, Orange and Blue line trains stop at SMU/Mockingbird Station, next to the center. By car, take US-75 exit 3 for Mockingbird Lane.',
      es: 'Los trenes de las líneas Roja, Naranja y Azul de DART paran en SMU/Mockingbird Station, junto al centro. En auto, toma la salida 3 de la US-75 hacia Mockingbird Lane.',
    },
    goodFor: {
      en: 'Families, birthday parties, school trips and work teams from across Dallas, including SMU, University Park and Lakewood.',
      es: 'Familias, fiestas de cumpleaños, excursiones escolares y equipos de trabajo de todo Dallas, incluidos SMU, University Park y Lakewood.',
    },
    localTip: {
      en: 'Mockingbird Station has more than 35 restaurants, shops and entertainment venues, so it is easy to add a meal or a film.',
      es: 'Mockingbird Station tiene más de 35 restaurantes, tiendas y lugares de entretenimiento, así que es fácil sumar una comida o una película.',
    },
    nearbyTowns: ['University Park', 'Highland Park', 'Lower Greenville', 'M Streets', 'Lakewood', 'Uptown', 'Preston Hollow', 'East Dallas', 'Lake Highlands', 'Richardson', 'Addison', 'Garland'],
  },
  {
    locationSlug: 'nashville',
    landmark: 'Cummins Station',
    landmarkIsInside: true,
    where: {
      en: 'Inside Cummins Station, a historic building on 10th Avenue South in the Gulch.',
      es: 'Dentro de Cummins Station, un edificio histórico en 10th Avenue South, en the Gulch.',
    },
    transit: {
      en: 'Cummins Station is on 10th Avenue South, at the edge of downtown Nashville and the Gulch.',
      es: 'Cummins Station está en 10th Avenue South, entre el centro de Nashville y the Gulch.',
    },
    nearbyTowns: ['The Gulch', 'Downtown Nashville', 'Midtown', 'Music Row', 'Edgehill', '12South', 'Germantown', 'East Nashville', 'Belmont-Hillsboro', 'Sylvan Park', 'Berry Hill', 'Green Hills'],
  },
  {
    locationSlug: 'scottsdale',
    landmark: 'Sonora Village',
    landmarkIsInside: true,
    where: {
      en: 'At Sonora Village on Hayden Road, just south of Frank Lloyd Wright Boulevard.',
      es: 'En Sonora Village, en Hayden Road, justo al sur de Frank Lloyd Wright Boulevard.',
    },
    transit: {
      en: 'Sonora Village is on Hayden Road near the Loop 101 freeway in north Scottsdale.',
      es: 'Sonora Village está en Hayden Road, cerca de la autopista Loop 101, en el norte de Scottsdale.',
    },
    nearbyTowns: ['North Scottsdale', 'Kierland', 'Paradise Valley', 'Fountain Hills', 'Desert Ridge', 'Cave Creek', 'Carefree', 'Tempe', 'Mesa'],
  },
  {
    locationSlug: 'boston',
    landmark: 'Marketplace Center',
    landmarkIsInside: true,
    where: {
      en: 'At Marketplace Center, 200 State Street, next to Faneuil Hall Marketplace.',
      es: 'En Marketplace Center, 200 State Street, junto a Faneuil Hall Marketplace.',
    },
    transit: {
      en: 'The nearest MBTA stations are Aquarium on the Blue Line and State on the Blue and Orange Lines.',
      es: 'Las estaciones del MBTA más cercanas son Aquarium, en la línea Azul, y State, en las líneas Azul y Naranja.',
    },
    nearbyTowns: ['Financial District', 'North End', 'Government Center', 'Beacon Hill', 'West End', 'Seaport', 'Charlestown', 'East Boston', 'Back Bay', 'Cambridge', 'Somerville', 'Brookline'],
  },
  {
    locationSlug: 'west-nyack',
    where: {
      en: 'On Level 3 of Palisades Center in West Nyack, Rockland County.',
      es: 'En el nivel 3 de Palisades Center, en West Nyack, condado de Rockland.',
    },
    transit: {
      en: 'Palisades Center has direct access to the New York State Thruway, Route 303, Route 59 and the Palisades Interstate Parkway.',
      es: 'Palisades Center tiene acceso directo a la New York State Thruway, la Ruta 303, la Ruta 59 y la Palisades Interstate Parkway.',
    },
    goodFor: {
      en: 'Families, birthday parties, school trips and work teams from across Rockland County.',
      es: 'Familias, fiestas de cumpleaños, excursiones escolares y equipos de trabajo de todo el condado de Rockland.',
    },
    nearbyTowns: ['Nyack', 'Nanuet', 'Valley Cottage', 'Congers', 'Orangeburg', 'Blauvelt', 'Pearl River', 'New City', 'Tappan', 'Spring Valley', 'Suffern', 'Tarrytown'],
  },
  {
    locationSlug: 'lincoln',
    where: {
      en: 'Inside R1 Indoor Karting at 100 Higginson Ave, Lincoln.',
      es: 'Dentro de R1 Indoor Karting, en 100 Higginson Ave, Lincoln.',
    },
    goodFor: {
      en: 'Families, birthday parties, school trips and work teams from around northern Rhode Island.',
      es: 'Familias, fiestas de cumpleaños, excursiones escolares y equipos de trabajo del norte de Rhode Island.',
    },
    localTip: {
      en: 'R1 Indoor Karting has an order-at-the-counter restaurant in the same building, serving Mexican and American food.',
      es: 'R1 Indoor Karting tiene un restaurante en el mismo edificio donde se pide en el mostrador, con comida mexicana y estadounidense.',
    },
    nearbyTowns: ['Cumberland', 'Central Falls', 'Pawtucket', 'Smithfield', 'North Smithfield', 'Woonsocket', 'North Providence', 'Johnston', 'Providence', 'East Providence', 'Attleboro', 'Burrillville'],
  },
  {
    locationSlug: 'edison',
    where: {
      en: 'Inside Supercharged Entertainment at 987 US-1 in Edison.',
      es: 'Dentro de Supercharged Entertainment, en 987 US-1, Edison.',
    },
    transit: {
      en: 'Supercharged Entertainment is on Route 1 in Edison.',
      es: 'Supercharged Entertainment está en la Ruta 1, en Edison.',
    },
    goodFor: {
      en: 'Families, birthday parties, school trips and work teams from across Middlesex County.',
      es: 'Familias, fiestas de cumpleaños, excursiones escolares y equipos de trabajo de todo el condado de Middlesex.',
    },
    nearbyTowns: ['Metuchen', 'Highland Park', 'Woodbridge', 'Piscataway', 'New Brunswick', 'South Plainfield', 'Iselin', 'Colonia', 'Sayreville', 'Perth Amboy', 'East Brunswick', 'Plainfield'],
  },
  {
    locationSlug: 'philadelphia',
    where: {
      en: 'At 1530 Chestnut Street in Center City Philadelphia.',
      es: 'En 1530 Chestnut Street, en Center City, Filadelfia.',
    },
    goodFor: {
      en: 'Families, birthday parties, school trips and work teams from across Philadelphia.',
      es: 'Familias, fiestas de cumpleaños, excursiones escolares y equipos de trabajo de toda Filadelfia.',
    },
    nearbyTowns: ['Rittenhouse Square', 'Logan Square', 'Old City', 'Fairmount', 'Graduate Hospital', 'Society Hill', 'Northern Liberties', 'South Philadelphia', 'University City', 'Fishtown', 'Manayunk', 'Camden'],
  },
  {
    locationSlug: 'antwerp',
    where: {
      en: 'Inside Experience Factory, on the fourth floor above the B2Cars showroom. Lifts go straight up to the venue.',
      nl: 'In Experience Factory, op de vierde verdieping boven de showroom van B2Cars. Liften brengen je rechtstreeks naar boven.',
      fr: "Dans l'Experience Factory, au quatrième étage au-dessus du showroom B2Cars. Des ascenseurs y mènent directement.",
      es: 'Dentro de Experience Factory, en la cuarta planta sobre el showroom de B2Cars. Los ascensores suben directamente.',
    },
    parking: {
      en: 'Parking on site is free, most of it indoors. There is also parking for bicycles and motorbikes.',
      nl: 'Parkeren ter plaatse is gratis, grotendeels overdekt. Er is ook parking voor fietsen en motoren.',
      fr: 'Le parking sur place est gratuit et en grande partie couvert. Il y a aussi un parking pour vélos et motos.',
      es: 'El aparcamiento en el recinto es gratuito y en su mayoría cubierto. También hay aparcamiento para bicicletas y motos.',
    },
    transit: {
      en: 'Trams 1 and 6 and several buses stop at Antwerpen Luchtbal Kerk, opposite the building. Antwerpen-Luchtbal station is within walking distance, and E19 exit 1 Merksem is a few minutes away.',
      nl: 'Tram 1 en 6 en verschillende bussen stoppen aan Antwerpen Luchtbal Kerk, recht tegenover het gebouw. Station Antwerpen-Luchtbal ligt op wandelafstand en afrit 1 Merksem (E19) op enkele minuten.',
      fr: "Les trams 1 et 6 et plusieurs bus s'arrêtent à Antwerpen Luchtbal Kerk, en face du bâtiment. La gare d'Antwerpen-Luchtbal est accessible à pied et la sortie 1 Merksem (E19) est à quelques minutes.",
      es: 'Los tranvías 1 y 6 y varios autobuses paran en Antwerpen Luchtbal Kerk, frente al edificio. La estación Antwerpen-Luchtbal está a poca distancia a pie y la salida 1 Merksem de la E19, a pocos minutos.',
    },
    goodFor: {
      en: 'Families, birthday parties, school trips and team outings from Antwerp and the surrounding municipalities.',
      nl: 'Gezinnen, verjaardagsfeestjes, schooluitstappen en teamuitjes uit Antwerpen en omliggende gemeenten.',
      fr: "Familles, anniversaires, sorties scolaires et sorties d'équipe venant d'Anvers et des communes voisines.",
      es: 'Familias, cumpleaños, excursiones escolares y salidas de equipo desde Amberes y los municipios cercanos.',
    },
    localTip: {
      en: "The venue is outside Antwerp's low emission zone (LEZ), so you can drive in without registering your car.",
      nl: 'De locatie ligt buiten de Antwerpse lage-emissiezone (LEZ), dus je hoeft je wagen niet te registreren.',
      fr: "Le site se trouve en dehors de la zone de basses émissions (LEZ) d'Anvers : aucun enregistrement n'est nécessaire.",
      es: 'El recinto está fuera de la zona de bajas emisiones (LEZ) de Amberes, así que no necesitas registrar tu coche.',
    },
    nearbyTowns: ['Merksem', 'Ekeren', 'Schoten', 'Deurne', 'Brasschaat', 'Kapellen', 'Wijnegem', 'Stabroek', 'Borgerhout', 'Brecht', 'Schilde', 'Zoersel'],
  },
  {
    locationSlug: 'brussels',
    landmark: 'Terminal 1, Brussels Expo',
    landmarkIsInside: true,
    where: {
      en: 'Inside Terminal 1, the former Palais 1 of Brussels Expo on the Heysel site.',
      nl: 'In Terminal 1, het vroegere Paleis 1 van Brussels Expo op de Heizel.',
      fr: 'Au Terminal 1, ancien Palais 1 de Brussels Expo, sur le site du Heysel.',
      es: 'En Terminal 1, el antiguo Palacio 1 de Brussels Expo, en el recinto de Heysel.',
    },
    transit: {
      en: 'Metro line 6 and tram 7 stop at Heysel. By car, take Ring R0 exit 7A and follow the Expo signs.',
      nl: 'Metro 6 en tram 7 stoppen aan Heizel. Met de wagen neem je afrit 7A van de Ring R0 en volg je de borden Expo.',
      fr: 'Le métro 6 et le tram 7 s\'arrêtent à Heysel. En voiture, prenez la sortie 7A du Ring R0 et suivez « Expo ».',
      es: 'El metro 6 y el tranvía 7 paran en Heysel. En coche, toma la salida 7A del Ring R0 y sigue las señales Expo.',
    },
    goodFor: {
      en: 'Families, birthday parties, school trips and team outings from Brussels and the surrounding municipalities.',
      nl: 'Gezinnen, verjaardagsfeestjes, schooluitstappen en teamuitjes uit Brussel en omliggende gemeenten.',
      fr: "Familles, anniversaires, sorties scolaires et sorties d'équipe venant de Bruxelles et des communes voisines.",
      es: 'Familias, cumpleaños, excursiones escolares y salidas de equipo desde Bruselas y los municipios cercanos.',
    },
    nearbyTowns: ['Jette', 'Strombeek-Bever', 'Wemmel', 'Grimbergen', 'Ganshoren', 'Koekelberg', 'Vilvoorde', 'Molenbeek-Saint-Jean', 'Schaerbeek', 'Berchem-Sainte-Agathe', 'Machelen'],
  },
  {
    locationSlug: 'eindhoven',
    goodFor: {
      en: 'Families, birthday parties, school trips and team outings from Eindhoven and the wider Brainport region.',
      nl: 'Gezinnen, kinderfeestjes, schoolreisjes en teamuitjes uit Eindhoven en de rest van de regio Brainport.',
      fr: "Familles, anniversaires, sorties scolaires et sorties d'équipe venant d'Eindhoven et de la région de Brainport.",
      es: 'Familias, cumpleaños, excursiones escolares y salidas de equipo desde Eindhoven y la región de Brainport.',
    },
    nearbyTowns: ['Veldhoven', 'Son en Breugel', 'Nuenen', 'Best', 'Geldrop', 'Waalre', 'Mierlo', 'Oirschot', 'Helmond', 'Valkenswaard', 'Heeze', 'Oisterwijk'],
  },
];
