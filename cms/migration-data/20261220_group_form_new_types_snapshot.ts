// The five group types added in December 2026: their inquiry routes at the seven venues
// with on-site Jotform inquiries, their site_pages rows, and Corporate's new title.
export const GROUP_FORM_NEW_TYPES_SNAPSHOT = {
  "groupFormUrls": [
    {
      "slug": "manassas",
      "urls": {
        "team-building": "/groups/inquire/manassas/team-building",
        "youth-groups": "/groups/inquire/manassas/youth-groups",
        "family-gatherings": "/groups/inquire/manassas/family-gatherings",
        "date-night": "/groups/inquire/manassas/date-night",
        "bus-tours": "/groups/inquire/manassas/bus-tours"
      }
    },
    {
      "slug": "mount-prospect",
      "urls": {
        "team-building": "/groups/inquire/mount-prospect/team-building",
        "youth-groups": "/groups/inquire/mount-prospect/youth-groups",
        "family-gatherings": "/groups/inquire/mount-prospect/family-gatherings",
        "date-night": "/groups/inquire/mount-prospect/date-night",
        "bus-tours": "/groups/inquire/mount-prospect/bus-tours"
      }
    },
    {
      "slug": "orland-park",
      "urls": {
        "team-building": "/groups/inquire/orland-park/team-building",
        "youth-groups": "/groups/inquire/orland-park/youth-groups",
        "family-gatherings": "/groups/inquire/orland-park/family-gatherings",
        "date-night": "/groups/inquire/orland-park/date-night",
        "bus-tours": "/groups/inquire/orland-park/bus-tours"
      }
    },
    {
      "slug": "houston",
      "urls": {
        "team-building": "/groups/inquire/houston/team-building",
        "youth-groups": "/groups/inquire/houston/youth-groups",
        "family-gatherings": "/groups/inquire/houston/family-gatherings",
        "date-night": "/groups/inquire/houston/date-night",
        "bus-tours": "/groups/inquire/houston/bus-tours"
      }
    },
    {
      "slug": "philadelphia",
      "urls": {
        "team-building": "/groups/inquire/philadelphia/team-building",
        "youth-groups": "/groups/inquire/philadelphia/youth-groups",
        "family-gatherings": "/groups/inquire/philadelphia/family-gatherings",
        "date-night": "/groups/inquire/philadelphia/date-night",
        "bus-tours": "/groups/inquire/philadelphia/bus-tours"
      }
    },
    {
      "slug": "dallas",
      "urls": {
        "team-building": "/groups/inquire/dallas/team-building",
        "youth-groups": "/groups/inquire/dallas/youth-groups",
        "family-gatherings": "/groups/inquire/dallas/family-gatherings",
        "date-night": "/groups/inquire/dallas/date-night",
        "bus-tours": "/groups/inquire/dallas/bus-tours"
      }
    },
    {
      "slug": "nashville",
      "urls": {
        "team-building": "/groups/inquire/nashville/team-building",
        "youth-groups": "/groups/inquire/nashville/youth-groups",
        "family-gatherings": "/groups/inquire/nashville/family-gatherings",
        "date-night": "/groups/inquire/nashville/date-night",
        "bus-tours": "/groups/inquire/nashville/bus-tours"
      }
    }
  ],
  "pages": [
    {
      'path': '/groups/team-building',
      "title": "Company Team Building Activities | Time Mission",
      "metaTitle": "Company Team Building Activities | Time Mission",
      "metaDescription": "Team building your crew will actually enjoy. Time Mission's 25+ collaborative missions boost morale, communication, and problem-solving. Plan your team's session.",
      "robots": "index,follow",
      "ogImage": "/assets/photos/groups/team-building.jpg",
      "twitterImage": "/assets/photos/groups/team-building.jpg"
    },
    {
      'path': '/groups/youth-groups',
      "title": "Youth Groups, Camps & Sports Team Activities | Time Mission",
      "metaTitle": "Youth Groups, Camps & Sports Team Activities | Time Mission",
      "metaDescription": "Youth groups, camps, church groups, and sports teams take on 25+ interactive missions at Time Mission. Conquer challenges, build bonds, and keep every kid moving.",
      "robots": "index,follow",
      "ogImage": "/assets/photos/groups/youth-groups.jpg",
      "twitterImage": "/assets/photos/groups/youth-groups.jpg"
    },
    {
      'path': '/groups/family-gatherings',
      "title": "Family Reunions & Gatherings | Time Mission",
      "metaTitle": "Family Reunions & Gatherings | Time Mission",
      "metaDescription": "Plan a family reunion or get-together at Time Mission. Grandparents, parents, and kids team up across 25+ interactive missions. Everyone plays together.",
      "robots": "index,follow",
      "ogImage": "/assets/photos/groups/family-gatherings.jpg",
      "twitterImage": "/assets/photos/groups/family-gatherings.jpg"
    },
    {
      'path': '/groups/date-night',
      "title": "Fun Date Night Ideas | Time Mission",
      "metaTitle": "Fun Date Night Ideas | Time Mission",
      "metaDescription": "Skip the usual dinner and drinks. Time Mission's 25+ interactive missions make date night a team challenge for couples and double dates. Book your tickets.",
      "robots": "index,follow",
      "ogImage": "/assets/photos/groups/date-night.jpg",
      "twitterImage": "/assets/photos/groups/date-night.jpg"
    },
    {
      'path': '/groups/bus-tours',
      "title": "Bus Tour Group Activities | Time Mission",
      "metaTitle": "Bus Tour Group Activities | Time Mission",
      "metaDescription": "Tired of boring bus tour stops? Time Mission splits tour groups into teams for 25+ interactive missions, an active stop for ages 6 to 106. Plan your group's visit.",
      "robots": "index,follow",
      "ogImage": "/assets/photos/groups/bus-tours.jpg",
      "twitterImage": "/assets/photos/groups/bus-tours.jpg"
    }
  ],
  "corporatePage": {
    'path': '/groups/corporate',
    "title": "Corporate Events, Offsites & Buyouts | Time Mission",
    "metaTitle": "Corporate Events, Offsites & Buyouts | Time Mission",
    "metaDescription": "Offsites, company events, and full-venue buyouts at Time Mission. 25+ interactive missions, head-to-head scoring, and an event your team will actually show up for.",
    "robots": "index,follow",
    "ogImage": "/assets/photos/groups/corporate-events.jpg",
    "twitterImage": "/assets/photos/groups/corporate-events.jpg"
  },
  "previousCorporate": {
    "title": "Corporate Events & Team Outings | Time Mission",
    "metaDescription": "Team outings, offsites, and corporate events at Time Mission. 25+ interactive missions, head-to-head scoring, and a session your team will actually show up for."
  }
} as const;
