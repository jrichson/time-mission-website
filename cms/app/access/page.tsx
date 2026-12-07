import { redirect } from 'next/navigation';

import { CmsTopbar, PageIntro } from '../../components/CmsChrome';
import { isOwner, normalizeEmail } from '../../collections/Users.js';
import type { User } from '../../payload-types';
import { requireCmsUser } from '../../lib/cms-auth';
import { inviteState, resendInvite } from '../../lib/invite-resend.js';
import { LOCATION_DETAIL_OPTIONS } from '../../lib/location-details-options.js';
import { VENUE_AREAS, areaIsOn, venueAreaValues } from '../../lib/venue-areas';
import { VENUE_MANAGER_ROLE } from '../../lib/venue-scope.js';
import workspaceStyles from '../blog/blog.module.css';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

type InviteDoc = {
  createdAt?: string;
  deliveryMethod?: string | null;
  email?: string | null;
  errorMessage?: string | null;
  id: number | string;
  inviteLink?: string | null;
  linkCreatedAt?: string | null;
  role?: string | null;
  sentAt?: string | null;
  status?: string | null;
};

type PageProps = {
  searchParams: Promise<{
    status?: string;
  }>;
};

function formString(formData: FormData, name: string, maxLength = 320): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

const knownVenues = new Set<string>(LOCATION_DETAIL_OPTIONS.map((option) => option.value));
type UserRole = 'admin' | 'editor' | 'venue_manager';

function roleValue(value: string): UserRole {
  if (value === 'admin' || value === VENUE_MANAGER_ROLE) return value as UserRole;
  return 'editor';
}

// Only venue managers keep venues; any other role is saved with none.
function venueValues(formData: FormData, name: string, role: UserRole) {
  if (role !== VENUE_MANAGER_ROLE) return [];
  return formData
    .getAll(name)
    .map(String)
    .filter((venue) => knownVenues.has(venue)) as NonNullable<User['venues']>;
}

function VenueChecklist({ name, selected }: { name: string; selected?: string[] | null }) {
  const chosen = new Set(selected || []);
  return (
    <details className={styles.venueList}>
      <summary>{chosen.size ? `Venues: ${chosen.size} chosen` : 'Venues (venue managers only)'}</summary>
      <div>
        {LOCATION_DETAIL_OPTIONS.map((option) => (
          <label key={option.value}>
            <input defaultChecked={chosen.has(option.value)} name={name} type="checkbox" value={option.value} />
            <span>{option.label.replace('Time Mission ', '')}</span>
          </label>
        ))}
      </div>
    </details>
  );
}

async function createInvite(formData: FormData) {
  'use server';

  const { payload, user } = await requireCmsUser('/access');
  const owner = await isOwner({ req: { payload, user } });
  if (!owner) redirect('/access?status=forbidden');

  const email = normalizeEmail(formString(formData, 'email'));
  const role = roleValue(formString(formData, 'role', 20));
  const venues = venueValues(formData, 'venues', role);
  if (role === VENUE_MANAGER_ROLE && !venues.length) redirect('/access?status=venues-required');
  const deliveryMethod = formString(formData, 'deliveryMethod', 20) === 'link' ? 'link' : 'email';
  if (!email || !email.includes('@')) redirect('/access?status=invalid-email');

  await payload.create({
    collection: 'user-invites' as never,
    data: { deliveryMethod, email, role, venues } as never,
    overrideAccess: false,
    user,
  });
  redirect('/access?status=invite-created');
}

async function resendInviteAction(formData: FormData) {
  'use server';

  const { payload, user } = await requireCmsUser('/access');
  const owner = await isOwner({ req: { payload, user } });
  if (!owner) redirect('/access?status=forbidden');

  const inviteId = formString(formData, 'inviteId', 40);
  if (!inviteId) redirect('/access?status=invite-missing');
  try {
    await resendInvite({ inviteId, payload, user });
  } catch {
    redirect('/access?status=invite-missing');
  }
  redirect('/access?status=invite-resent');
}

function roleLabel(role: string | null | undefined): string {
  if (role === 'admin') return 'Admin';
  if (role === VENUE_MANAGER_ROLE) return 'Venue manager';
  return 'Editor';
}

function userKey(id: number | string, field: string): string {
  return `user:${id}:${field}`;
}


async function saveUserPermissions(formData: FormData) {
  'use server';

  const { payload, user } = await requireCmsUser('/access');
  const owner = await isOwner({ req: { payload, user } });
  if (!owner) redirect('/access?status=forbidden');

  const ids = formData.getAll('userId').map(String).filter(Boolean);
  for (const id of ids) {
    const role = roleValue(formString(formData, userKey(id, 'role'), 20));
    await payload.update({
      collection: 'users',
      data: {
        // Admins and venue managers can be allowed to deploy; editors cannot.
        canDeploy: role !== 'editor' && formData.has(userKey(id, 'canDeploy')),
        role,
        venues: venueValues(formData, userKey(id, 'venues'), role),
        ...venueAreaValues(formData, id, role),
      },
      id,
      overrideAccess: false,
      user,
    });
  }
  redirect('/access?status=users-saved');
}

function notice(status: string | undefined): { error?: boolean; text: string } | null {
  const messages: Record<string, { error?: boolean; text: string }> = {
    forbidden: { error: true, text: 'Only the CMS owner can change access.' },
    'invalid-email': { error: true, text: 'Enter a valid email address.' },
    'invite-created': { text: 'Invite created. Its setup link or email status is listed below.' },
    'invite-missing': { error: true, text: 'That invite no longer exists. Refresh the page and try again.' },
    'invite-resent': { text: 'Invite resent. The new setup link or email status is at the top of the list.' },
    'users-saved': { text: 'Changes saved.' },
    'venues-required': { error: true, text: 'Choose at least one venue for a venue manager.' },
  };
  return status ? messages[status] || null : null;
}

export const metadata = {
  title: 'People and access - Time Mission CMS',
};

export default async function AccessPage({ searchParams }: PageProps) {
  const [{ payload, user }, query] = await Promise.all([
    requireCmsUser('/access'),
    searchParams,
  ]);
  const owner = await isOwner({ req: { payload, user } });
  const [usersResult, inviteResult] = await Promise.all([
    payload.find({
      collection: 'users',
      depth: 0,
      limit: 100,
      overrideAccess: false,
      sort: 'email',
      user,
    }),
    owner
      ? payload.find({
          collection: 'user-invites' as never,
          depth: 0,
          limit: 50,
          overrideAccess: false,
          sort: '-createdAt',
          user,
        })
      : Promise.resolve({ docs: [] }),
  ]);
  const users = usersResult.docs as User[];
  const invites = inviteResult.docs as unknown as InviteDoc[];
  const message = notice(query.status);

  return (
    <main className={workspaceStyles.shell}>
      <CmsTopbar crumbs={[{ label: 'People and access' }]} user={user} />

      <PageIntro fact={{ label: 'You are', value: owner ? 'Owner' : roleLabel(user.role) }} title="People and access">
        {owner
          ? 'Invite people, choose what each person can do, and decide who can publish changes to the website.'
          : 'Everyone who can sign in to the CMS. Only the owner can change this.'}
      </PageIntro>

      <section className={workspaceStyles.workspace}>
        {message ? (
          <p className={message.error ? styles.error : styles.success} role={message.error ? 'alert' : 'status'}>
            {message.text}
          </p>
        ) : null}

        {owner ? (
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2>Invite someone</h2>
              </div>
              <p>If invite emails aren&apos;t set up, choose &quot;Create a setup link&quot; and send the link yourself.</p>
            </div>
            <form action={createInvite} className={styles.inviteForm}>
              <label>
                <span>Email address</span>
                <input autoComplete="email" name="email" required type="email" />
              </label>
              <label>
                <span>Role</span>
                <select defaultValue="editor" name="role">
                  <option value="editor">Editor</option>
                  <option value="admin">Admin</option>
                  <option value="venue_manager">Venue manager</option>
                </select>
              </label>
              <VenueChecklist name="venues" />
              <label>
                <span>Delivery</span>
                <select defaultValue="link" name="deliveryMethod">
                  <option value="link">Create a setup link</option>
                  <option value="email">Send setup email</option>
                </select>
              </label>
              <button type="submit">Create invite</button>
            </form>
          </section>
        ) : null}

        {owner && invites.length ? (
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2>Recent invitations</h2>
              </div>
              <p>Setup links and emails expire after 24 hours. Use Resend to send a fresh one with the person&apos;s current access.</p>
            </div>
            <div className={styles.inviteList}>
              {invites.map((invite) => {
                const state = inviteState(invite);
                const expired = state.key === 'link_expired' || state.key === 'email_expired';
                return (
                  <div className={styles.inviteRow} key={invite.id}>
                    <div>
                      <strong>{invite.email}</strong>
                      <span>
                        {roleLabel(invite.role)} · {invite.deliveryMethod === 'link' ? 'Setup link' : 'Email'}
                      </span>
                    </div>
                    <span className={styles.status} data-state={expired || state.key === 'failed' ? 'attention' : undefined}>
                      {state.label}
                    </span>
                    {state.key === 'link_ready' && invite.inviteLink ? (
                      <input aria-label={`Setup link for ${invite.email}`} readOnly value={invite.inviteLink} />
                    ) : (
                      <small>
                        {state.key === 'failed'
                          ? invite.errorMessage || 'The invite could not be sent.'
                          : expired
                            ? 'This link no longer works. Resend to make a new one.'
                            : state.key === 'email_sent'
                              ? 'Email sent'
                              : 'No setup link yet'}
                      </small>
                    )}
                    <form action={resendInviteAction}>
                      <input name="inviteId" type="hidden" value={String(invite.id)} />
                      <button
                        aria-label={`Resend invite to ${invite.email}`}
                        className={styles.resend}
                        data-primary={expired || state.key === 'failed' ? 'true' : undefined}
                        type="submit"
                      >
                        {invite.deliveryMethod === 'link' ? 'New link' : 'Resend email'}
                      </button>
                    </form>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2>People</h2>
            </div>
            <p>
              Editors change any content. Venue managers change only what you tick, for their venues, and you
              review every change. They can never change page copy. Tick Can deploy to let an admin or venue manager
              publish approved changes; editors can&apos;t deploy.
            </p>
          </div>
          <form action={saveUserPermissions}>
            <div className={styles.userList}>
              {users.map((cmsUser) => (
                <div className={styles.userRow} key={cmsUser.id}>
                  <input name="userId" type="hidden" value={String(cmsUser.id)} />
                  <div>
                    <strong>{cmsUser.email}</strong>
                    <span>{String(cmsUser.id) === String(user.id) ? 'You' : roleLabel(cmsUser.role)}</span>
                  </div>
                  {owner ? (
                    <>
                      <label>
                        <span>Role</span>
                        <select defaultValue={cmsUser.role} name={userKey(cmsUser.id, 'role')}>
                          <option value="editor">Editor</option>
                          <option value="admin">Admin</option>
                          <option value="venue_manager">Venue manager</option>
                        </select>
                      </label>
                      <VenueChecklist name={userKey(cmsUser.id, 'venues')} selected={cmsUser.venues} />
                      {String(cmsUser.id) === String(user.id) ? (
                        <span className={styles.deployCheck}>Owner: can always deploy</span>
                      ) : (
                        <label className={styles.deployCheck}>
                          <input
                            defaultChecked={cmsUser.canDeploy === true && cmsUser.role !== 'editor'}
                            name={userKey(cmsUser.id, 'canDeploy')}
                            type="checkbox"
                          />
                          <span>Can deploy</span>
                        </label>
                      )}
                    </>
                  ) : (
                    <span className={styles.status}>{roleLabel(cmsUser.role)}</span>
                  )}
                  {owner && cmsUser.role === VENUE_MANAGER_ROLE ? (
                    <fieldset className={styles.areaChecks}>
                      <legend>Can change</legend>
                      <input name={userKey(cmsUser.id, 'areas')} type="hidden" value="1" />
                      {VENUE_AREAS.map((area) => (
                        <label key={area.field}>
                          <input
                            defaultChecked={areaIsOn(cmsUser, area)}
                            name={userKey(cmsUser.id, area.field)}
                            type="checkbox"
                          />
                          <span>{area.label}</span>
                        </label>
                      ))}
                    </fieldset>
                  ) : null}
                </div>
              ))}
            </div>
            {owner ? <button className={styles.saveUsers} type="submit">Save changes</button> : null}
          </form>
        </section>
      </section>
    </main>
  );
}
