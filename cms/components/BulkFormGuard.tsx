'use client';

import { useEffect } from 'react';

import { announcementRowError } from '../lib/announcement-checks';
import { labelFromTimes, resolveHoursLabel } from '../lib/hours-labels';

type Kind = 'announcements' | 'hours';

type FieldError = { input: HTMLElement; message: string };

const ERROR_CLASS = 'tm-field-error';

function clearErrors(form: HTMLFormElement) {
  form.querySelectorAll(`.${ERROR_CLASS}`).forEach((node) => node.remove());
  form.querySelectorAll('[aria-invalid="true"]').forEach((node) => {
    node.removeAttribute('aria-invalid');
    node.removeAttribute('aria-describedby');
  });
}

function openAncestors(element: HTMLElement) {
  let node: HTMLElement | null = element.parentElement;
  while (node) {
    if (node instanceof HTMLDetailsElement) node.open = true;
    node = node.parentElement;
  }
}

let counter = 0;

/** Mark one field invalid with a message right after it. Returns the field's id. */
function markField(input: HTMLElement, message: string): string {
  if (!input.id) {
    counter += 1;
    input.id = `field-${counter}-${Date.now().toString(36)}`;
  }
  const note = document.createElement('p');
  note.className = ERROR_CLASS;
  note.id = `${input.id}-error`;
  note.setAttribute('role', 'note');
  note.textContent = message;
  // Inline styles: this note is added by script into pages with their own CSS modules.
  Object.assign(note.style, {
    // Spans the whole row when the field sits in a grid of columns.
    gridColumn: '1 / -1',
    color: '#f5a59d',
    fontSize: '0.875rem',
    fontWeight: '650',
    lineHeight: '1.4',
    margin: '6px 0 0',
  });
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', note.id);
  (input.closest('label') ?? input).insertAdjacentElement('afterend', note);
  openAncestors(input);
  return input.id;
}

function showSummary(form: HTMLFormElement, errors: Array<FieldError & { id: string }>) {
  let summary = document.getElementById('form-errors-client');
  if (!summary) {
    summary = document.createElement('section');
    summary.id = 'form-errors-client';
    summary.setAttribute('role', 'alert');
    summary.tabIndex = -1;
    Object.assign(summary.style, {
      background: 'rgba(235, 90, 80, 0.12)',
      border: '1px solid rgba(235, 90, 80, 0.5)',
      borderRadius: '14px',
      color: '#f8f4ee',
      fontSize: '0.95rem',
      margin: '0 0 16px',
      padding: '14px 18px',
    });
    form.prepend(summary);
  }
  // A "saved" message from the last save would contradict this one.
  form.parentElement?.querySelectorAll('[role="status"]').forEach((node) => {
    if (node instanceof HTMLElement) node.hidden = true;
  });
  summary.replaceChildren();
  const title = document.createElement('strong');
  title.textContent =
    errors.length === 1 ? 'Nothing was saved yet. One entry needs fixing:' : `Nothing was saved yet. ${errors.length} entries need fixing:`;
  const list = document.createElement('ul');
  Object.assign(list.style, { margin: '8px 0 0', paddingLeft: '20px' });
  for (const error of errors.slice(0, 8)) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = `#${error.id}`;
    link.textContent = error.message;
    link.style.color = '#f5a59d';
    link.addEventListener('click', (event) => {
      event.preventDefault();
      error.input.focus();
    });
    item.append(link);
    list.append(item);
  }
  summary.append(title, list);
  summary.focus();
}

function value(form: HTMLFormElement, name: string): HTMLInputElement | null {
  const element = form.elements.namedItem(name);
  return element instanceof HTMLInputElement ? element : null;
}

// Each hours row is the set of inputs named <prefix>.open / .close / .label.
function hoursErrors(form: HTMLFormElement): FieldError[] {
  const errors: FieldError[] = [];
  const prefixes = new Set<string>();
  for (const element of Array.from(form.elements)) {
    if (!(element instanceof HTMLInputElement)) continue;
    const match = /^(location:[^:]+:(?:hours\.\w+|special\.\d+))\.(open|close|label)$/.exec(element.name);
    if (match) prefixes.add(match[1]);
  }
  for (const prefix of prefixes) {
    const open = value(form, `${prefix}.open`);
    const close = value(form, `${prefix}.close`);
    const label = value(form, `${prefix}.label`);
    if (!open || !close || !label) continue;
    const isSpecial = prefix.includes(':special.');
    if (isSpecial && value(form, `${prefix}.remove`)?.checked) continue;
    const date = isSpecial ? value(form, `${prefix}.date`) : null;
    const name = isSpecial ? value(form, `${prefix}.name`) : null;
    const anyValue = [open, close, label, date, name].some((input) => input && input.value.trim());
    if (isSpecial && !anyValue) continue;
    const day = isSpecial ? '' : `${prefix.split('.').pop()?.replace(/^\w/, (c) => c.toUpperCase())}: `;

    const resolved = resolveHoursLabel(
      { close: close.value, label: label.value, open: open.value },
      { close: close.defaultValue, label: label.defaultValue, open: open.defaultValue },
    );
    const target = resolved.error ? { close, label, open }[resolved.error.field] : null;
    if (resolved.error && target) {
      errors.push({ input: target, message: `${day}${resolved.error.message}` });
      continue;
    }
    if (isSpecial && date && !date.value) {
      errors.push({ input: date, message: 'Add the date for this holiday row.' });
      continue;
    }
    if (isSpecial && !resolved.label) {
      errors.push({ input: label, message: 'Add opening and closing times, or write Closed.' });
    }
  }
  return errors;
}

function announcementErrors(form: HTMLFormElement): FieldError[] {
  const errors: FieldError[] = [];
  const ids = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="announcementId"]')).map((input) => input.value);
  for (const id of ids) {
    const get = (field: string) => value(form, `announcement:${id}:${field}`);
    if (get('remove')?.checked) continue;
    const problem = announcementRowError(id, {
      endsAt: get('endsAt')?.value ?? '',
      linkUrl: get('linkUrl')?.value ?? '',
      message: get('message')?.value ?? '',
      startsAt: get('startsAt')?.value ?? '',
      title: get('title')?.value ?? '',
    });
    const input = problem ? get(problem.field) : null;
    if (problem && input) errors.push({ input, message: problem.message });
  }
  return errors;
}

/** Native checks (required, pattern, url) on every field, shown our way instead of as browser bubbles. */
function nativeErrors(form: HTMLFormElement, known: Set<HTMLElement>): FieldError[] {
  const errors: FieldError[] = [];
  for (const element of Array.from(form.elements)) {
    if (!(element instanceof HTMLInputElement || element instanceof HTMLSelectElement)) continue;
    if (known.has(element) || element.checkValidity()) continue;
    const label = element.closest('label')?.querySelector('span')?.textContent?.trim();
    errors.push({ input: element, message: `${label ? `${label}: ` : ''}${element.validationMessage}` });
  }
  return errors;
}

/**
 * Checks a bulk form before it is sent, so a mistake is pointed out at the exact
 * field and nothing typed is lost. The server repeats every check.
 */
export function BulkFormGuard({
  errorFieldName,
  errorMessage,
  errorTargetId,
  formId,
  kind,
}: {
  errorFieldName?: string;
  errorMessage?: string;
  errorTargetId?: string;
  formId: string;
  kind: Kind;
}) {
  useEffect(() => {
    const form = document.getElementById(formId);
    if (!(form instanceof HTMLFormElement)) return undefined;

    // A server-side error arrives in the URL: point at its field.
    if (errorFieldName && errorMessage) {
      const named = form.elements.namedItem(errorFieldName);
      const field = named instanceof RadioNodeList ? named[0] : named;
      if (field instanceof HTMLElement) {
        if (errorTargetId) field.id = errorTargetId;
        markField(field, errorMessage);
        field.scrollIntoView({ block: 'center' });
      }
    }

    const onSubmit = (event: SubmitEvent) => {
      clearErrors(form);
      document.getElementById('form-errors-client')?.remove();
      const found = kind === 'hours' ? hoursErrors(form) : announcementErrors(form);
      const all = [...found, ...nativeErrors(form, new Set(found.map((error) => error.input)))];
      if (!all.length) return;
      event.preventDefault();
      const marked = all.map((error) => ({ ...error, id: markField(error.input, error.message) }));
      showSummary(form, marked);
    };

    // Keep each hours label's placeholder showing what the times will produce.
    const onInput = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) return;
      const match = /^(.*)\.(open|close)$/.exec(target.name);
      if (!match) return;
      const open = value(form, `${match[1]}.open`);
      const close = value(form, `${match[1]}.close`);
      const label = value(form, `${match[1]}.label`);
      if (open && close && label) label.placeholder = labelFromTimes(open.value, close.value) || 'Closed';
    };

    form.addEventListener('submit', onSubmit);
    if (kind === 'hours') form.addEventListener('input', onInput);
    return () => {
      form.removeEventListener('submit', onSubmit);
      form.removeEventListener('input', onInput);
    };
  }, [errorFieldName, errorMessage, errorTargetId, formId, kind]);

  return null;
}
