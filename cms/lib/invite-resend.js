import { INVITE_TOKEN_EXPIRATION_MS, USER_INVITE_COLLECTION } from '../collections/UserInvites.js';
import { normalizeEmail, USER_COLLECTION } from '../collections/Users.js';

// What an invite row shows. Setup links and setup emails both stop working 24 hours
// after they were made, so an old one reads as expired. Any invite can be resent.
export function inviteState(invite, now = Date.now()) {
  const status = invite?.status || 'pending';
  const madeAt = status === 'link_created' ? invite?.linkCreatedAt : status === 'sent' ? invite?.sentAt : null;
  const made = madeAt ? new Date(madeAt).getTime() : NaN;
  const expired = Number.isFinite(made) ? now - made >= INVITE_TOKEN_EXPIRATION_MS : false;

  if (status === 'link_created') {
    return expired || !invite?.inviteLink
      ? { key: 'link_expired', label: 'Link expired' }
      : { key: 'link_ready', label: 'Link ready' };
  }
  if (status === 'sent') {
    return expired
      ? { key: 'email_expired', label: 'Email link expired' }
      : { key: 'email_sent', label: 'Email sent' };
  }
  if (status === 'failed') return { key: 'failed', label: 'Failed' };
  return { key: 'pending', label: 'Pending' };
}

// Resends an invite as a new one for the same person and delivery method, then removes
// the old row so the list keeps one invite per send. The new invite takes the person's
// current role and venues when they already have an account, so a resend never undoes
// access changes made since the first invite.
export async function resendInvite({ inviteId, payload, user }) {
  const invite = await payload.findByID({
    collection: USER_INVITE_COLLECTION,
    depth: 0,
    id: inviteId,
    overrideAccess: false,
    user,
  });
  const email = normalizeEmail(invite?.email);
  if (!email) throw new Error('This invite has no email address.');

  const existing = await payload.find({
    collection: USER_COLLECTION,
    depth: 0,
    limit: 1,
    overrideAccess: false,
    user,
    where: { email: { equals: email } },
  });
  const account = existing.docs?.[0];
  const role = account?.role || invite.role || 'editor';
  const venues = account ? account.venues || [] : invite.venues || [];

  const created = await payload.create({
    collection: USER_INVITE_COLLECTION,
    data: {
      deliveryMethod: invite.deliveryMethod === 'link' ? 'link' : 'email',
      email,
      role,
      venues,
    },
    overrideAccess: false,
    user,
  });

  await payload.delete({
    collection: USER_INVITE_COLLECTION,
    id: invite.id,
    overrideAccess: false,
    user,
  });

  return created;
}
