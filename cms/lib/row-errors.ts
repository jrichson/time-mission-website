// Bulk forms save many rows at once. When one row is wrong, the page reopens
// that row and points at the exact field instead of a general error.

export type RowError = {
  /** The form field path within the row, e.g. "hours.mon.label" or "title". */
  field: string;
  message: string;
  /** The record id ("new" for an unsaved announcement). */
  row: string;
};

const MAX_MESSAGE = 240;

export function rowErrorQuery(error: RowError): string {
  const params = new URLSearchParams({
    field: error.field,
    message: error.message.slice(0, MAX_MESSAGE),
    row: error.row,
    status: 'invalid',
  });
  return params.toString();
}

const FIELD = /^[\w.-]{0,120}$/;
const ROW = /^[\w-]{1,40}$/;

/** Read a row error back from the page's search params; ignores anything malformed. */
export function rowErrorFromParams(params: {
  field?: string;
  message?: string;
  row?: string;
  status?: string;
}): RowError | null {
  if (params.status !== 'invalid' || !params.row || !ROW.test(params.row)) return null;
  const field = params.field && FIELD.test(params.field) ? params.field : '';
  const message = (params.message || '').slice(0, MAX_MESSAGE) || 'Check this entry and try again.';
  return { field, message, row: params.row };
}

/** The first field error inside a Payload ValidationError, if there is one. */
export function firstPayloadError(error: unknown): { message: string; path: string } | null {
  const data = (error as { data?: { errors?: Array<{ message?: unknown; path?: unknown }> } } | null)?.data;
  const first = Array.isArray(data?.errors) ? data.errors[0] : null;
  if (!first || typeof first.path !== 'string') return null;
  return {
    message: typeof first.message === 'string' && first.message ? first.message : 'Check this field.',
    path: first.path,
  };
}

/** A stable element id for a field, used by the error summary link. */
export function fieldElementId(prefix: string, row: string, field: string): string {
  return `${prefix}-${row}-${field}`.replace(/[^\w-]/g, '-');
}
