'use strict';

const GROUP_TYPES = Object.freeze({
  birthdays: true,
  corporate: true,
  'team-building': true,
  holidays: true,
  'field-trips': true,
  'youth-groups': true,
  'private-events': true,
  'bachelor-ette': true,
  'family-gatherings': true,
  'date-night': true,
  'bus-tours': true,
});

const GROUP_TYPE_IDS = Object.freeze(Object.keys(GROUP_TYPES));

module.exports = { GROUP_TYPES, GROUP_TYPE_IDS };
