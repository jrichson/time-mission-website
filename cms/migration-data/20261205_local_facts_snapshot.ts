// Local facts seeded from data/locations.json (localFacts, landmark, containedIn) and the
// matching translations in src/data/site/page-i18n.json, so the CMS starts with exactly
// what the site showed. One record per venue; venues without facts start empty.
export const LOCAL_FACTS_SNAPSHOT = [
  {
    "locationSlug": "mount-prospect",
    "landmark": "Randhurst Village",
    "landmarkIsInside": true,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "philadelphia",
    "landmark": "Center City",
    "landmarkIsInside": false,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "west-nyack",
    "landmark": "Palisades Center",
    "landmarkIsInside": true,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "lincoln",
    "landmark": "R1 Indoor Karting",
    "landmarkIsInside": true,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "manassas",
    "landmark": "Manassas Mall",
    "landmarkIsInside": true,
    "facts": {
      "where": "Inside Manassas Mall, 8300 Sudley Rd, Suite A2, Manassas, VA 20109.",
      "parking": "Parking is free in the Manassas Mall lots. The mall has bus parking and easy drop-off for school and tour buses.",
      "transit": "The mall is on Sudley Road, close to I-66, Route 28 and the Prince William Parkway.",
      "goodFor": "Guests come from across Northern Virginia: Prince William County and nearby Fairfax and Loudoun, including Manassas Park, Gainesville, Bristow, Centreville, Haymarket and Woodbridge."
    },
    "translations": {
      "es": {
        "where": "Dentro de Manassas Mall, 8300 Sudley Rd, Suite A2, Manassas, VA 20109.",
        "parking": "El estacionamiento es gratuito en los estacionamientos de Manassas Mall. El centro comercial tiene estacionamiento para autobuses y una zona cómoda para dejar pasajeros, tanto para autobuses escolares como turísticos.",
        "transit": "El centro comercial está en Sudley Road, cerca de la I-66, la Ruta 28 y Prince William Parkway.",
        "goodFor": "Nuestros visitantes llegan de todo el norte de Virginia: el condado de Prince William y los cercanos Fairfax y Loudoun, incluidos Manassas Park, Gainesville, Bristow, Centreville, Haymarket y Woodbridge."
      }
    },
    "nearbyTowns": [
      "Manassas",
      "Manassas Park",
      "Prince William County",
      "Fairfax County",
      "Loudoun County",
      "Northern Virginia"
    ]
  },
  {
    "locationSlug": "houston",
    "landmark": "Marq'E",
    "landmarkIsInside": true,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "antwerp",
    "landmark": null,
    "landmarkIsInside": false,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "orland-park",
    "landmark": "Orland Square",
    "landmarkIsInside": true,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "brussels",
    "landmark": null,
    "landmarkIsInside": false,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "eindhoven",
    "landmark": null,
    "landmarkIsInside": false,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "dallas",
    "landmark": "Mockingbird Station",
    "landmarkIsInside": true,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "nashville",
    "landmark": null,
    "landmarkIsInside": false,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "boston",
    "landmark": null,
    "landmarkIsInside": false,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "edison",
    "landmark": "Supercharged Entertainment",
    "landmarkIsInside": true,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  },
  {
    "locationSlug": "scottsdale",
    "landmark": null,
    "landmarkIsInside": false,
    "facts": {},
    "translations": {},
    "nearbyTowns": []
  }
] as const;
