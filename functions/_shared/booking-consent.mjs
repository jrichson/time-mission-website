// The browser never selects a visitor ID, run, or lifetime.
const proofFormat = /^[a-f0-9]{64}$/;

export async function proofHash(proof) {
  if (typeof proof !== 'string' || !proofFormat.test(proof)) return null;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

// The approved US default is a policy basis, not a record of an affirmative click.
export async function issueGrant(db, approval, grantedAt, expires) {
  if (!Number.isSafeInteger(grantedAt) || !Number.isSafeInteger(expires)) return null;
  const visitor = crypto.randomUUID();
  const proof = (crypto.randomUUID() + crypto.randomUUID()).replaceAll('-', '');
  const row = await db.prepare(`INSERT INTO phl_grant(visitor, proof_hash, approval, granted_at, expires)
    SELECT ?, ?, approval, ?, ? FROM phl_run
    WHERE approval = ? AND stopped = 0 AND starts <= ? AND ? <= unixepoch()
      AND unixepoch() < ? AND ? <= ends RETURNING visitor`)
    .bind(visitor, await proofHash(proof), grantedAt, expires, approval, grantedAt, grantedAt, expires, expires).first();
  return row ? { visitor, proof, expires } : null;
}
