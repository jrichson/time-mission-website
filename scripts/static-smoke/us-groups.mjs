// Moved from tests/smoke/site-groups-commerce.spec.js: these read only what the build wrote
// into the group pages and inquiry forms, so they need no browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, attr, page, text } from './dom.mjs';

const expectedGroupTypes = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'src/data/site/groups.json'), 'utf8'))
  .items.map((item) => item.id);

function isInside(el, ancestor) {
  for (let node = el._parentElement; node; node = node._parentElement) if (node === ancestor) return true;
  return false;
}

function only(built, selector) {
  const found = built.$$(selector);
  assert.equal(found.length, 1, `${built.route}: one ${selector}`);
  return found[0];
}

export const checks = [
  {
    name: 'the shared inquiry design keeps the specialist phone for locations configured with it',
    profile: 'us',
    run() {
      const inquiry = page('/groups/inquire/manassas/corporate');
      assert.ok(text(inquiry.$('body')).includes('Rather talk it through?'), 'page says "Rather talk it through?"');
      const phone = only(inquiry, '[data-tm-analytics-cta="group_form_phone"]');
      assert.equal(attr(phone, 'href'), 'tel:+18137735250');
      assert.ok(text(phone).includes('813-773-5250'), 'phone link shows 813-773-5250');
    },
  },
  {
    name: 'group event cards expose ticket booking and group inquiry triggers',
    profile: 'us',
    run() {
      const groups = page('/groups');
      const within = (card, selector) => groups.$$(selector).filter((el) => isInside(el, card));
      const cards = groups.$$('.event-type-card').map((card) => {
        const ticket = within(card, '.event-type-actions .btn-tickets')[0];
        const inquiry = within(card, '.event-type-actions .ghost')[0];
        return {
          actionKinds: within(card, '.event-type-actions a').map((action) => attr(action, 'data-tm-booking-kind') || ''),
          ticketIsTrigger: attr(ticket, 'data-tm-booking-trigger') !== null,
          ticketKind: attr(ticket, 'data-tm-booking-kind') || '',
          inquiryIsTrigger: attr(inquiry, 'data-tm-booking-trigger') !== null,
          inquiryKind: attr(inquiry, 'data-tm-booking-kind') || '',
          groupType: attr(inquiry, 'data-tm-group-type') || '',
          ticketGroupType: attr(ticket, 'data-tm-group-type') || '',
        };
      });

      assert.deepEqual(cards.map((card) => card.groupType), expectedGroupTypes);
      for (const card of cards) {
        // Date night books regular tickets first; its inquiry is for double dates and groups.
        const isDateNight = card.groupType === 'date-night';
        const label = `${card.groupType} card`;
        assert.deepEqual(card.actionKinds, isDateNight ? ['tickets', 'groups'] : ['groups', 'group-tickets'], `${label} action kinds`);
        assert.equal(card.ticketIsTrigger, true, `${label} ticket is a booking trigger`);
        assert.equal(card.ticketKind, isDateNight ? 'tickets' : 'group-tickets', `${label} ticket kind`);
        assert.equal(card.ticketGroupType, card.groupType, `${label} ticket group type`);
        assert.equal(card.inquiryIsTrigger, true, `${label} inquiry is a booking trigger`);
        assert.equal(card.inquiryKind, 'groups', `${label} inquiry kind`);
      }

      const customEventCta = only(groups, '.event-info-body .btn-link[data-tm-booking-kind="groups"]');
      assert.ok(text(customEventCta).includes('Plan Your Event'), 'custom event CTA says Plan Your Event');
      assert.ok(!attr(customEventCta, 'data-tm-group-type'), 'custom event CTA has no group type');
    },
  },
  {
    name: 'Mount Prospect submits the exact Pipedrive location option',
    profile: 'us',
    run() {
      // The browser test used groupFormUrl('mount-prospect', 'corporate') from data/locations.json.
      const locations = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data/locations.json'), 'utf8')).locations;
      const route = locations.find((location) => location.id === 'mount-prospect')?.groupFormUrls?.corporate || '';
      assert.ok(route.startsWith('/'), `Mount Prospect corporate form is an on-site page (${route})`);
      assert.equal(attr(only(page(route), '[name="q21_location"]'), 'value'), 'Mt Prospect');
    },
  },
  {
    name: 'date night leads with regular tickets and keeps the group inquiry second',
    profile: 'us',
    run() {
      const dateNight = page('/groups/date-night');
      const kinds = dateNight.$$('main [data-tm-booking-kind]').slice(0, 2).map((node) => attr(node, 'data-tm-booking-kind'));
      assert.deepEqual(kinds, ['tickets', 'groups']);
      assert.ok(text(dateNight.$('main [data-tm-booking-kind="groups"]')).includes('Double Dates'), 'first group inquiry mentions Double Dates');
    },
  },
];
