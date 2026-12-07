import { describe, expect, it, vi } from 'vitest';

import { INVITE_TOKEN_EXPIRATION_MS } from '../cms/collections/UserInvites.js';
import { inviteState, resendInvite } from '../cms/lib/invite-resend.js';

const NOW = Date.parse('2026-12-06T12:00:00Z');
const hoursAgo = (hours) => new Date(NOW - hours * 60 * 60 * 1000).toISOString();

describe('invite state', () => {
  it('shows a fresh setup link as ready and an old one as expired', () => {
    expect(inviteState({ status: 'link_created', linkCreatedAt: hoursAgo(2), inviteLink: 'https://cms/reset/x' }, NOW).key)
      .toBe('link_ready');
    expect(inviteState({ status: 'link_created', linkCreatedAt: hoursAgo(25), inviteLink: 'https://cms/reset/x' }, NOW).key)
      .toBe('link_expired');
    // The collection hides the link once it expires, so a missing link also reads as expired.
    expect(inviteState({ status: 'link_created', linkCreatedAt: hoursAgo(2), inviteLink: null }, NOW).key)
      .toBe('link_expired');
  });

  it('marks a setup email as expired after the token lifetime', () => {
    expect(INVITE_TOKEN_EXPIRATION_MS).toBe(24 * 60 * 60 * 1000);
    expect(inviteState({ status: 'sent', sentAt: hoursAgo(23) }, NOW)).toEqual({ key: 'email_sent', label: 'Email sent' });
    expect(inviteState({ status: 'sent', sentAt: hoursAgo(24) }, NOW)).toEqual({ key: 'email_expired', label: 'Email link expired' });
  });

  it('reports failed and pending invites', () => {
    expect(inviteState({ status: 'failed' }, NOW).key).toBe('failed');
    expect(inviteState({}, NOW).key).toBe('pending');
  });
});

function mockPayload({ invite, account }) {
  return {
    create: vi.fn().mockResolvedValue({ id: 'new-invite' }),
    delete: vi.fn().mockResolvedValue({ id: invite.id }),
    find: vi.fn().mockResolvedValue({ docs: account ? [account] : [] }),
    findByID: vi.fn().mockResolvedValue(invite),
  };
}

const owner = { collection: 'users', email: 'owner@example.com', id: 1 };

describe('resendInvite', () => {
  it('creates a new invite with the person\'s current access and removes the old one', async () => {
    const invite = { id: 7, email: 'Manager@Example.com', role: 'editor', venues: [], deliveryMethod: 'link' };
    const account = { id: 30, email: 'manager@example.com', role: 'venue_manager', venues: ['dallas'] };
    const payload = mockPayload({ invite, account });

    const created = await resendInvite({ inviteId: '7', payload, user: owner });

    expect(created).toEqual({ id: 'new-invite' });
    expect(payload.create).toHaveBeenCalledWith(expect.objectContaining({
      collection: 'user-invites',
      data: { deliveryMethod: 'link', email: 'manager@example.com', role: 'venue_manager', venues: ['dallas'] },
      overrideAccess: false,
      user: owner,
    }));
    expect(payload.delete).toHaveBeenCalledWith(expect.objectContaining({ collection: 'user-invites', id: 7, overrideAccess: false }));
    expect(payload.create.mock.invocationCallOrder[0]).toBeLessThan(payload.delete.mock.invocationCallOrder[0]);
  });

  it('uses the invite\'s own role and venues for someone without an account, and keeps email delivery', async () => {
    const invite = { id: 8, email: 'new@example.com', role: 'venue_manager', venues: ['houston'], deliveryMethod: 'email' };
    const payload = mockPayload({ invite });

    await resendInvite({ inviteId: '8', payload, user: owner });

    expect(payload.create.mock.calls[0][0].data).toEqual({
      deliveryMethod: 'email',
      email: 'new@example.com',
      role: 'venue_manager',
      venues: ['houston'],
    });
  });

  it('keeps the old invite when the new one cannot be created', async () => {
    const invite = { id: 9, email: 'x@example.com', role: 'editor', deliveryMethod: 'link' };
    const payload = mockPayload({ invite });
    payload.create.mockRejectedValue(new Error('validation'));

    await expect(resendInvite({ inviteId: '9', payload, user: owner })).rejects.toThrow('validation');
    expect(payload.delete).not.toHaveBeenCalled();
  });
});
