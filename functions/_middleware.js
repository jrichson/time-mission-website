// Runs in front of every page (see _routes.json in
// scripts/lib/static-pages-output.mjs; static assets are excluded). It passes
// the response through untouched, so _redirects and _headers still apply, and
// counts visits from named AI agents and crawlers
// (functions/_shared/agent-visits.mjs).
import { logAgentVisit } from './_shared/agent-visits.mjs';

export async function onRequest(context) {
  const response = await context.next();
  try {
    logAgentVisit(context, response);
  } catch (error) {
    console.error('agent visit log skipped', error);
  }
  return response;
}
