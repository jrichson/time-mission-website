// The photos a group page can use as its hero: shots of real groups and the venue,
// each in every size the page needs (480, 800 and 1200 webp, a jpg, and sometimes a
// larger webp). Venue managers choose from this list; they cannot upload. To add a
// venue's own photo, add its files under assets/photos and an entry here; the CMS
// stores the value as text, so no database change is needed.
export const GROUP_PAGE_PHOTOS = [
  {
    "value": "tm-groups",
    "label": "Birthday party",
    "alt": "Birthday party at Time Mission",
    "base": "/assets/photos/TM-Groups",
    "width": 1920,
    "height": 1280,
    "large": "/assets/photos/TM-Groups.webp 1920w"
  },
  {
    "value": "birthday-kids-ball-pit",
    "label": "Kids on the giant balls",
    "alt": "Kids climbing across giant exercise balls at Time Mission",
    "base": "/assets/photos/groups/birthday-kids-ball-pit",
    "width": 1600,
    "height": 1280,
    "large": null
  },
  {
    "value": "corporate-events",
    "label": "Corporate team",
    "alt": "Corporate team event at Time Mission",
    "base": "/assets/photos/groups/corporate-events",
    "width": 1920,
    "height": 1536,
    "large": "/assets/photos/groups/corporate-events-1600.webp 1600w"
  },
  {
    "value": "corporate-team-big-bang",
    "label": "Coworkers in Big Bang",
    "alt": "Coworkers getting ready to throw balls in the Big Bang room at Time Mission",
    "base": "/assets/photos/groups/corporate-team-big-bang",
    "width": 1600,
    "height": 1280,
    "large": null
  },
  {
    "value": "field-trips",
    "label": "School field trip",
    "alt": "School field trip at Time Mission",
    "base": "/assets/photos/groups/field-trips",
    "width": 1920,
    "height": 1280,
    "large": "/assets/photos/groups/field-trips-1600.webp 1600w"
  },
  {
    "value": "field-trip-pirates-attack",
    "label": "Kids in Pirates Attack",
    "alt": "Kids firing cannons at a pirate ship in the Pirates Attack room at Time Mission",
    "base": "/assets/photos/groups/field-trip-pirates-attack",
    "width": 1600,
    "height": 1280,
    "large": null
  },
  {
    "value": "holiday-parties",
    "label": "Holiday party",
    "alt": "Holiday party at Time Mission",
    "base": "/assets/photos/groups/holiday-parties",
    "width": 1920,
    "height": 1281,
    "large": "/assets/photos/groups/holiday-parties-1600.webp 1600w"
  },
  {
    "value": "holiday-party-magma-mayhem",
    "label": "Friends in Magma Mayhem",
    "alt": "Friends jumping across the light-up floor in the Magma Mayhem room at Time Mission",
    "base": "/assets/photos/groups/holiday-party-magma-mayhem",
    "width": 1600,
    "height": 1280,
    "large": null
  },
  {
    "value": "bachelor-bachelorette",
    "label": "Bachelorette party",
    "alt": "Bachelorette party at Time Mission",
    "base": "/assets/photos/groups/bachelor-bachelorette",
    "width": 1920,
    "height": 1281,
    "large": "/assets/photos/groups/bachelor-bachelorette-1600.webp 1600w"
  },
  {
    "value": "bachelorette-artificial-intelligence",
    "label": "Friends in Artificial Intelligence",
    "alt": "Two friends pointing at glowing light cubes in the Artificial Intelligence room at Time Mission",
    "base": "/assets/photos/groups/bachelorette-artificial-intelligence",
    "width": 1600,
    "height": 1280,
    "large": null
  },
  {
    "value": "private-event-egyptian-tomb",
    "label": "Friends in Egyptian Tomb",
    "alt": "Friends searching for hieroglyph clues in the Egyptian Tomb room at Time Mission",
    "base": "/assets/photos/groups/private-event-egyptian-tomb",
    "width": 1600,
    "height": 1280,
    "large": null
  },
  {
    "value": "group-orbital-relay",
    "label": "Friends in Orbital Relay",
    "alt": "Friends solving a neon puzzle in the Orbital Relay room at Time Mission",
    "base": "/assets/photos/groups/group-orbital-relay",
    "width": 1920,
    "height": 1280,
    "large": null
  },
  {
    "value": "time-mission-0024",
    "label": "Venue set for a private event",
    "alt": "Time Mission venue set up for a private event",
    "base": "/assets/photos/venue/_Time-Mission_0024",
    "width": 1920,
    "height": 1280,
    "large": "/assets/photos/venue/_Time-Mission_0024.webp 1920w"
  },
  {
    "value": "time-mission-0042",
    "label": "Group competing",
    "alt": "Group competing at Time Mission",
    "base": "/assets/photos/venue/_Time-Mission_0042",
    "width": 1920,
    "height": 1280,
    "large": "/assets/photos/venue/_Time-Mission_0042.webp 1920w"
  },
  {
    "value": "time-mission-0078",
    "label": "The venue",
    "alt": "Time Mission venue",
    "base": "/assets/photos/venue/_Time-Mission_0078",
    "width": 1920,
    "height": 1280,
    "large": "/assets/photos/venue/_Time-Mission_0078.webp 1920w"
  },
  {
    "value": "time-mission-0321",
    "label": "Players in a challenge room",
    "alt": "Players in a Time Mission challenge room",
    "base": "/assets/photos/experiences/_Time-Mission_0321",
    "width": 1600,
    "height": 1067,
    "large": "/assets/photos/experiences/_Time-Mission_0321.webp 1920w"
  },
  {
    "value": "time-mission-0450",
    "label": "Players having fun",
    "alt": "Players having fun at Time Mission",
    "base": "/assets/photos/experiences/_Time-Mission_0450",
    "width": 1600,
    "height": 1067,
    "large": "/assets/photos/experiences/_Time-Mission_0450.webp 1920w"
  },
  {
    "value": "time-mission-magma-mayhem-1",
    "label": "Magma Mayhem room",
    "alt": "The Magma Mayhem room at Time Mission",
    "base": "/assets/photos/experiences/Time-Mission-Magma-Mayhem-1",
    "width": 1600,
    "height": 1067,
    "large": "/assets/photos/experiences/Time-Mission-Magma-Mayhem-1.webp 1920w"
  }
];

const byValue = new Map(GROUP_PAGE_PHOTOS.map((photo) => [photo.value, photo]));

export function groupPagePhoto(value) {
  return byValue.get(String(value || '')) ?? null;
}

export const GROUP_PAGE_PHOTO_OPTIONS = GROUP_PAGE_PHOTOS.map(({ label, value }) => ({ label, value }));
