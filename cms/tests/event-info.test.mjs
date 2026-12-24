import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { EventInfo } from '../collections/EventInfo.js';
import { EventInfoPhotos } from '../collections/EventInfoPhotos.js';
import { ANSWER_MAX_LENGTH, EVENT_INFO_TYPES, answeredCount, answersFromForm, answersProblem, eventInfoQuestions, eventInfoText } from '../lib/event-info.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const manager = { collection: 'users', id: 7, role: 'venue_manager', venues: ['manassas'], canEditEventInfo: true };
const editor = { collection: 'users', id: 3, role: 'editor' };
const own = { locationSlug: { in: ['manassas'] } };

describe('event info is private', () => {
  it('is closed to visitors and to venue managers without the switch', () => {
    for (const { access } of [EventInfo, EventInfoPhotos]) {
      for (const user of [null, { ...manager, canEditEventInfo: undefined }]) {
        for (const operation of ['create', 'read', 'update', 'delete']) expect(access[operation]({ req: { user } }), operation).toBe(false);
      }
      expect(access.read({ req: { user: manager } })).toEqual(own);
      expect(access.read({ req: { user: editor } })).toBe(true);
    }
    expect(EventInfo.access.update({ req: { user: manager } })).toEqual(own);
  });

  it('keeps a venue manager on their own venue', () => {
    for (const { hooks } of [EventInfo, EventInfoPhotos]) {
      const save = (data) => hooks.beforeChange.reduce((value, hook) => hook({ data: value, operation: 'create', req: { user: manager } }), data);
      expect(save({ locationSlug: 'manassas', page: 'birthdays' })).toMatchObject({ locationSlug: 'manassas' });
      expect(() => save({ locationSlug: 'dallas', page: 'birthdays' })).toThrow('venues assigned to you');
    }
  });

  it('is never read by the website build', () => {
    const files = ['scripts', 'src', 'functions'].flatMap((dir) =>
      fs.readdirSync(path.join(root, dir), { recursive: true }).map((name) => path.join(root, dir, String(name))),
    ).filter((file) => /\.(astro|cjs|js|mjs|ts)$/.test(file));
    expect(files.length).toBeGreaterThan(50);
    expect(files.filter((file) => /(api|lib|collections)\/event-info/.test(fs.readFileSync(file, 'utf8')))).toEqual([]);
  });

  it('needs permission for every photo', () => {
    const permission = EventInfoPhotos.fields.find((field) => field.name === 'permission');
    expect(permission.validate(false)).not.toBe(true);
    expect(permission.validate(true)).toBe(true);
  });
});

describe('event info answers', () => {
  it('gives every question in an event its own id', () => {
    for (const { value } of EVENT_INFO_TYPES) {
      const ids = eventInfoQuestions(value).map((question) => question.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('saves the form over stored answers, clears blanks and keeps retired questions', () => {
    const form = new FormData();
    form.set('answer:packages', ' Gold\r\nSilver ');
    form.set('answer:deposit', '');
    const answers = answersFromForm(form, 'birthdays', { deposit: '$50', retired: 'old', host: 'Yes' });
    expect(answers).toEqual({ host: 'Yes', packages: 'Gold\nSilver', retired: 'old' });
    expect(answeredCount('birthdays', answers)).toBe(2);
    const text = eventInfoText({ answers, page: 'birthdays', venue: 'Manassas' });
    expect(text).toContain('What birthday packages do you sell?\nGold\nSilver');
    expect(text).toContain('Not answered yet:');
  });

  it('refuses answers that are too long or not text', () => {
    expect(answersProblem({ packages: 'x'.repeat(ANSWER_MAX_LENGTH + 1) })).toBeTruthy();
    expect(answersProblem({ packages: 4 })).toBeTruthy();
    expect(answersProblem({ packages: 'ok' })).toBeNull();
  });
});
