// Event info: what a venue tells Time Mission about hosting one kind of event.
// It is private source material. The website build never reads it, nothing here
// changes a page, and it needs no approval or deploy. Time Mission reads the
// answers and writes the pages.
//
// Answers are stored as one JSON object keyed by question id, so adding, rewording
// or removing a question is an edit to this file and needs no migration. Keep an id
// once it is in use: the stored answers are filed under it.
import { LOCATION_DETAIL_OPTIONS } from './location-details-options.js';

export const EVENT_INFO_COLLECTION = 'event-info';
export const EVENT_INFO_PHOTOS_COLLECTION = 'event-info-photos';
export const ANSWER_MAX_LENGTH = 3000;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_MAX_BYTES = 12 * 1024 * 1024;
export const PHOTOS_PER_UPLOAD = 10;

export const EVENT_INFO_TYPES = [
  {
    value: 'birthdays',
    label: 'Birthday parties',
    sections: [
      {
        title: 'Packages and price',
        questions: [
          { id: 'packages', label: 'What birthday packages do you sell?', hint: 'For each one: name, price, how many guests it covers, how long it lasts and everything included.' },
          { id: 'partySize', label: 'What is the smallest and largest party you take?', hint: 'Include the price for extra guests, and whether parents who only watch need a ticket.' },
          { id: 'addOns', label: 'What can families add, and what does it cost?', hint: 'For example: extra play time, pizza, gift bags, a private room.' },
        ],
      },
      {
        title: 'How a party runs',
        questions: [
          { id: 'schedule', label: 'Walk us through a party from arrival to goodbye', hint: 'Rough times help: check-in, briefing, playing, food and cake, leaving.' },
          { id: 'host', label: 'Who looks after the party?', hint: 'Is there a host? What do they do, and what do the parents need to do?' },
          { id: 'ages', label: 'Which ages does it work best for here?', hint: 'Include any age or height rules, and when an adult has to play with the kids.' },
        ],
      },
      {
        title: 'Food and cake',
        questions: [
          { id: 'outsideFood', label: 'Can families bring their own food, drinks and cake?', hint: 'Include anything not allowed, any fee, and whether there is a fridge or candles are fine.' },
          { id: 'foodOnSite', label: 'What food and drink can they buy from you?', hint: 'Menu items and prices if you have them. Say so if there is none.' },
          { id: 'foodNearby', label: 'Where do parties eat nearby?', hint: 'Names of places within a short walk, and any that you have a deal with.' },
        ],
      },
      {
        title: 'The space',
        questions: [
          { id: 'partySpace', label: 'Where does the party sit?', hint: 'Private room, reserved tables or shared area? How many people does it seat?' },
          { id: 'spaceTime', label: 'How long do they have the space?', hint: 'Can they come early to set up?' },
          { id: 'decorations', label: 'What decorations are allowed?', hint: 'For example: balloons yes, confetti no. Say what you provide, such as tables or plates.' },
        ],
      },
      {
        title: 'Booking',
        questions: [
          { id: 'busyTimes', label: 'When are parties busiest, and when is it quiet?', hint: 'Days and times. How far ahead should a Saturday party book?' },
          { id: 'deposit', label: 'What are your deposit, cancellation and date change rules?', hint: 'Amounts and deadlines.' },
        ],
      },
      {
        title: 'What makes your venue different',
        questions: [
          { id: 'parentQuestions', label: 'What do parents ask you most, and what do you tell them?', hint: 'Three or more real questions with your real answers.' },
          { id: 'different', label: 'What do birthday families like about your venue that others may not have?', hint: 'Specific things: a room kids love, the arcade next door, easy parking by the door.' },
          { id: 'whereFrom', label: 'Which towns, schools or clubs do your birthday parties come from?', hint: 'The ones you see most often.' },
          { id: 'reviews', label: 'Paste one or two real birthday reviews', hint: 'Copy the exact words, the name shown, and a link to the review.' },
        ],
      },
    ],
  },
];

const VENUES = new Set(LOCATION_DETAIL_OPTIONS.map((option) => option.value));

export function eventInfoType(value) {
  return EVENT_INFO_TYPES.find((type) => type.value === value) ?? null;
}

export function eventInfoQuestions(value) {
  return (eventInfoType(value)?.sections ?? []).flatMap((section) => section.questions);
}

export function isEventInfoVenue(slug) {
  return VENUES.has(slug);
}

export function eventInfoKey(slug, page) {
  return `${slug}/${page}`;
}

export function cleanAnswer(value) {
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
}

/** A problem with a stored answers object, or null. */
export function answersProblem(answers) {
  if (answers == null) return null;
  if (typeof answers !== 'object' || Array.isArray(answers)) return 'Answers must be a list of questions and text.';
  for (const answer of Object.values(answers)) {
    if (typeof answer !== 'string') return 'Each answer must be text.';
    if (answer.length > ANSWER_MAX_LENGTH) return `Keep each answer to ${ANSWER_MAX_LENGTH} characters.`;
  }
  return null;
}

/**
 * The answers to save: what is on the form over what is stored, so an answer to a
 * question that has since been removed is kept.
 */
export function answersFromForm(formData, page, stored) {
  const answers = { ...(stored && typeof stored === 'object' ? stored : {}) };
  for (const { id } of eventInfoQuestions(page)) {
    if (!formData.has(`answer:${id}`)) continue;
    const answer = cleanAnswer(formData.get(`answer:${id}`));
    if (answer) answers[id] = answer;
    else delete answers[id];
  }
  return answers;
}

export function answeredCount(page, answers) {
  return eventInfoQuestions(page).filter(({ id }) => cleanAnswer(answers?.[id])).length;
}

/** Every answered question as plain text, for copying into a brief. */
export function eventInfoText({ venue, page, answers }) {
  const type = eventInfoType(page);
  if (!type) return '';
  const parts = [`${venue}: ${type.label}`];
  const missing = [];
  for (const section of type.sections) {
    for (const { id, label } of section.questions) {
      const answer = cleanAnswer(answers?.[id]);
      if (answer) parts.push(`${label}\n${answer}`);
      else missing.push(label);
    }
  }
  if (missing.length) parts.push(`Not answered yet:\n${missing.map((label) => `- ${label}`).join('\n')}`);
  return parts.join('\n\n');
}
