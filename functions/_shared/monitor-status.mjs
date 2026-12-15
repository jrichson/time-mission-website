import registry from './provider-monitor.json' with { type: 'json' };

// The daily monitor posts one entry per check and device (54 in Dec 2026).
// Leave room to add checks without the report being refused.
const MONITOR_MAX_CHECKS = 150;
const MONITOR_BODY_LIMIT = 49152;

export async function readBoundedJson(request, limit = 16384) {
  if (!request.body) throw new Error('empty');
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); throw new Error('too large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

export async function monitorStatus({ request, env }) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const supplied = request.headers.get('authorization') || '';
  if (!env.TM_MONITOR_TOKEN || supplied !== 'Bearer ' + env.TM_MONITOR_TOKEN) return new Response(null, { status: 401 });
  let payload;
  try { payload = await readBoundedJson(request, MONITOR_BODY_LIMIT); } catch { return new Response(null, { status: 400 }); }
  if (!Array.isArray(payload.checks) || !payload.checks.length || payload.checks.length > MONITOR_MAX_CHECKS || payload.checks.some(check => typeof check.id !== 'string' || check.id.length > 150 || !['passed', 'failed'].includes(check.status))) return new Response(null, { status: 400 });
  if (!/^https:\/\/github\.com\/jrichson\/time-mission-website\/actions\/runs\/\d+$/.test(payload.runUrl || '')) return new Response(null, { status: 400 });
  const db = env.FORM_SUBMISSIONS_DB;
  if (!db || !env.FORM_EMAIL_API_KEY || !env.FORM_FROM_EMAIL) return new Response(null, { status: 503 });
  try {
    const failures = payload.checks.filter(check => check.status === 'failed').map(check => check.id).sort();
    // `signals` held CSP report clusters; visitor CSP reporting is off, so it is always empty.
    // It stays in the fingerprint so the stored one still matches and no extra email goes out.
    const fingerprint = JSON.stringify({ failures, signals: [] });
    const previous = await db.prepare('SELECT fingerprint FROM provider_monitor_state WHERE id=1').first();
    const healthy = !failures.length;
    const shouldEmail = payload.activation === true || (previous ? previous.fingerprint !== fingerprint : !healthy);
    if (shouldEmail) {
      const subject = payload.activation === true ? 'Time Mission monitoring is active' : healthy ? 'Time Mission monitoring recovered' : 'Time Mission forms / booking alert';
      const text = [subject, '', healthy ? 'All live-provider checks passed.' : 'The daily monitoring check found:', ...failures.map(id => '- Failed check: ' + id), '', 'Details: ' + payload.runUrl, '', 'Checks run once daily independently of ChatGPT. No signup or purchase is submitted.'].join('\n');
      const sent = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: 'Bearer ' + env.FORM_EMAIL_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': 'tm-monitor-' + payload.runUrl.split('/').pop() },
        body: JSON.stringify({ from: env.FORM_FROM_EMAIL, to: [registry.alertRecipient], subject, text }),
      });
      if (!sent.ok) return new Response('Email delivery failed', { status: 502 });
    }
    await db.prepare(`INSERT INTO provider_monitor_state(id, fingerprint, checked_at) VALUES(1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET fingerprint=excluded.fingerprint, checked_at=excluded.checked_at`).bind(fingerprint, new Date().toISOString()).run();
    return Response.json({ healthy, emailed: shouldEmail, failedChecks: failures.length });
  } catch { return new Response('Monitoring storage unavailable', { status: 503 }); }
}
