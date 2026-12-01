// Checks for one announcement row, shared by the browser and the server action.

export type AnnouncementRowInput = {
  endsAt: string;
  linkUrl: string;
  message: string;
  startsAt: string;
  title: string;
};

export type AnnouncementRowProblem = {
  field: 'endsAt' | 'linkUrl' | 'message' | 'title';
  message: string;
};

/** A same-site path like /manassas, or a credential-free https:// URL. "" when unsafe. */
export function safeAnnouncementLink(value: string): string {
  if (!value || value.length > 2048 || /[<>"'\\\s]/.test(value)) return '';
  if (/^\/$|^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(value)) {
    return value;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : '';
  } catch {
    return '';
  }
}

/** The first problem with a row, or null. An untouched "new" row is skipped. */
export function announcementRowError(id: string, input: AnnouncementRowInput): AnnouncementRowProblem | null {
  const title = input.title.trim();
  const message = input.message.trim();
  const linkUrl = input.linkUrl.trim();
  if (id === 'new' && !title && !message) return null;
  const name = title ? `“${title}”` : id === 'new' ? 'The new announcement' : 'This announcement';
  if (!title) return { field: 'title', message: `${name} needs a name.` };
  if (!message) return { field: 'message', message: `${name} needs a message to show on the website.` };
  if (linkUrl && !safeAnnouncementLink(linkUrl)) {
    return { field: 'linkUrl', message: `${name}: use a page on this site (like /manassas) or a full https:// link.` };
  }
  const start = input.startsAt.trim();
  const end = input.endsAt.trim();
  if (start && end && end < start) {
    return { field: 'endsAt', message: `${name}: the end date must be on or after the start date.` };
  }
  return null;
}

/** True when an announcement's end date has passed. */
export function announcementHasEnded(endsAt: string | null | undefined, now = new Date()): boolean {
  if (!endsAt) return false;
  const end = new Date(endsAt);
  return Number.isFinite(end.getTime()) && end.getTime() < now.getTime();
}
