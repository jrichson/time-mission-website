'use client';

import { useEffect } from 'react';

// Adds a live "42 / 160" count under every field on the page that has a
// maxLength, so editors see how much room is left while they type. Fields with
// data-line-limit count their lines instead ("3 / 12 towns"). The count uses the
// same rule as the save check: runs of spaces count as one, ends trimmed.

const COUNT_CLASS = 'tm-char-count';

function cleanLength(value: string): number {
  return value.replace(/\s+/g, ' ').trim().length;
}

function lineCount(value: string): number {
  return value.split(/[\n,]/).filter((line) => line.trim()).length;
}

function attach(field: HTMLInputElement | HTMLTextAreaElement, index: number): () => void {
  const lineLimit = Number(field.dataset.lineLimit) || 0;
  const limit = lineLimit || field.maxLength;
  if (!limit || limit < 0) return () => {};
  const unit = field.dataset.lineUnit || '';

  const counter = document.createElement('span');
  counter.className = COUNT_CLASS;
  counter.id = `${COUNT_CLASS}-${index}`;
  field.after(counter);
  const describedBy = field.getAttribute('aria-describedby');
  field.setAttribute('aria-describedby', describedBy ? `${describedBy} ${counter.id}` : counter.id);

  const update = () => {
    const used = lineLimit ? lineCount(field.value) : cleanLength(field.value);
    counter.textContent = `${used} / ${limit}${unit ? ` ${unit}` : ''}`;
    counter.dataset.state = used > limit ? 'over' : used >= limit * 0.9 ? 'near' : '';
  };
  update();
  field.addEventListener('input', update);
  return () => {
    field.removeEventListener('input', update);
    counter.remove();
    if (describedBy) field.setAttribute('aria-describedby', describedBy);
    else field.removeAttribute('aria-describedby');
  };
}

export function CharCounters() {
  useEffect(() => {
    const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'main textarea[maxlength], main input[type="text"][maxlength], main input:not([type])[maxlength], main [data-line-limit]',
    );
    const cleanups = Array.from(fields).map((field, index) => attach(field, index));
    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);
  return null;
}
