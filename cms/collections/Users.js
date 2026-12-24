import { LOCATION_DETAIL_OPTIONS } from '../lib/location-details-options.js';
import { isVenueManager, managedVenues } from '../lib/venue-scope.js';

export const USER_COLLECTION = 'users';
const isProduction = process.env.NODE_ENV === 'production';
const INVITE_TOKEN_EXPIRATION_MS = 1000 * 60 * 60 * 24;

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function ownerEmail() {
  return normalizeEmail(process.env.CMS_OWNER_EMAIL);
}

function userRole(user) {
  return user?.role;
}

export function isAdminOrEditor(user) {
  const role = userRole(user);
  return role === 'admin' || role === 'editor';
}

function isAdmin(user) {
  return userRole(user) === 'admin';
}

function isCMSUser(user) {
  if (!user || user.collection !== USER_COLLECTION) return false;
  return true;
}

function canAccessAdmin({ req: { user } }) {
  if (!isCMSUser(user)) return false;

  return isAdminOrEditor(user) || isVenueManager(user);
}

async function firstCmsUserId(req) {
  if (!req?.payload?.find) return null;

  try {
    const result = await req.payload.find({
      collection: USER_COLLECTION,
      depth: 0,
      limit: 1,
      overrideAccess: true,
      pagination: false,
      req,
      select: {
        id: true,
      },
      sort: 'createdAt',
    });

    return result.docs?.[0]?.id ?? null;
  } catch (error) {
    req.payload.logger?.error?.(
      `[users] failed to resolve bootstrap owner: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}

export async function isOwner({ req }) {
  const user = req?.user;
  if (!isCMSUser(user)) return false;

  const configuredOwnerEmail = ownerEmail();
  if (!configuredOwnerEmail) {
    const firstUserId = await firstCmsUserId(req);
    return firstUserId != null && String(user.id) === String(firstUserId);
  }

  return normalizeEmail(user.email) === configuredOwnerEmail;
}

// Deploy access is owner-granted per person. Admins and venue managers can
// hold it; editors cannot. A venue manager also needs at least one venue.
export async function canTriggerCmsDeploy(args) {
  const user = args?.req?.user;
  if (!isCMSUser(user)) return false;
  if (await isOwner(args)) return true;
  if (user.canDeploy !== true) return false;
  if (isAdmin(user)) return true;
  return isVenueManager(user) && managedVenues(user).length > 0;
}

function isSelf({ req: { user }, id }) {
  if (!isCMSUser(user) || id == null) return false;

  return String(user.id) === String(id);
}

async function readOwnerOrSelf(args) {
  if (await isOwner(args)) return true;
  if (!isCMSUser(args.req.user)) return false;
  if (args.id != null) return isSelf(args);

  return { id: { equals: args.req.user.id } };
}

async function updateOwnerOrSelf(args) {
  if (await isOwner(args)) return true;
  if (!isCMSUser(args.req.user)) return false;
  if (args.id != null) return isSelf(args);

  return { id: { equals: args.req.user.id } };
}

function escapeHTML(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function cmsResetURL(req, token) {
  const config = req.payload.config;
  const serverURL = config.serverURL || process.env.PAYLOAD_SERVER_URL || '';

  return `${serverURL.replace(/\/+$/, '')}/reset/${encodeURIComponent(token)}`;
}

function generatePasswordEmailHTML({ req, token, user }) {
  const resetURL = cmsResetURL(req, token);
  const email = escapeHTML(user.email);

  return `<!doctype html>
<html>
  <body style="font-family: Arial, sans-serif; line-height: 1.5; color: #111111;">
    <h1 style="font-size: 20px;">Set your Time Mission CMS password</h1>
    <p>Hello ${email},</p>
    <p>You have been invited to the Time Mission CMS, or a password reset was requested for your account.</p>
    <p><a href="${resetURL}">Set your password</a></p>
    <p>This link expires in 24 hours. If you were not expecting this email, you can ignore it.</p>
  </body>
</html>`;
}

function generatePasswordEmailSubject() {
  return 'Set your Time Mission CMS password';
}

// What each venue manager may change. Only the owner sets these. They have no
// effect on admins or editors.
const VENUE_MANAGER_SWITCHES = [
  {
    name: 'canEditHours',
    defaultValue: true,
    label: 'Can edit hours',
    description: 'Weekly and holiday hours for their venues.',
  },
  {
    name: 'canEditAnnouncements',
    defaultValue: true,
    label: 'Can edit announcements',
    description: 'Banners shown only on their venues.',
  },
  {
    name: 'canEditBlog',
    defaultValue: true,
    label: 'Can edit blog posts',
    description: 'Blog posts for their venues, and the images in them.',
  },
  {
    name: 'canEditBookingLinks',
    defaultValue: false,
    label: 'Can edit booking & waiver links',
    description: 'Ticket booking, checkout, gift card, waiver and external page links for their venues. Group inquiry links stay admin-only.',
  },
  {
    name: 'canEditLocalFacts',
    defaultValue: false,
    label: 'Can edit local facts',
    description: 'Where the venue is, parking, getting there, nearby towns and local tips, shown on the venue page.',
  },
  {
    name: 'canEditGroupPages',
    defaultValue: false,
    label: 'Can edit group pages',
    description: 'The intro, reasons to pick the venue and local questions on their group pages.',
  },
  {
    name: 'canEditEventInfo',
    defaultValue: false,
    label: 'Can fill in event info',
    description: 'Private answers and photos about their events, for Time Mission to write pages from. Changes nothing on the website.',
  },
];

export const Users = {
  slug: USER_COLLECTION,
  labels: {
    singular: 'User',
    plural: 'Users',
  },
  admin: {
    group: 'Access & Settings',
    useAsTitle: 'email',
  },
  access: {
    admin: canAccessAdmin,
    create: isOwner,
    read: readOwnerOrSelf,
    update: updateOwnerOrSelf,
    delete: isOwner,
    unlock: isOwner,
  },
  auth: {
    cookies: {
      sameSite: 'Lax',
      secure: isProduction,
    },
    lockTime: 10 * 60 * 1000,
    maxLoginAttempts: 5,
    tokenExpiration: 2 * 60 * 60,
    forgotPassword: {
      expiration: INVITE_TOKEN_EXPIRATION_MS,
      generateEmailHTML: generatePasswordEmailHTML,
      generateEmailSubject: generatePasswordEmailSubject,
    },
  },
  fields: [
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'editor',
      options: [
        { label: 'Admin', value: 'admin' },
        { label: 'Editor', value: 'editor' },
        { label: 'Venue manager', value: 'venue_manager' },
      ],
      access: {
        read: isOwner,
        update: isOwner,
      },
      admin: {
        position: 'sidebar',
        description:
          'Only the CMS owner can assign roles. Editors manage website content. Venue managers change only what the owner allows, for their venues only, and never page copy.',
      },
    },
    {
      name: 'canDeploy',
      type: 'checkbox',
      defaultValue: false,
      access: {
        read: isOwner,
        update: isOwner,
      },
      admin: {
        position: 'sidebar',
        condition: (data) => data?.role === 'admin' || data?.role === 'venue_manager',
        description:
          'Owner-granted permission to publish approved CMS changes to both public sites. Works for admins and venue managers, never editors. A deploy rebuilds the code that is already live, waits while venue changes need review, and is logged under Site deploys.',
      },
      label: 'Can trigger site deploy',
    },
    {
      name: 'venues',
      type: 'select',
      hasMany: true,
      options: LOCATION_DETAIL_OPTIONS,
      access: {
        read: isOwner,
        update: isOwner,
      },
      admin: {
        position: 'sidebar',
        condition: (data) => data?.role === 'venue_manager',
        description: 'Venue managers can change only these venues. With none selected they can change nothing.',
      },
      label: 'Managed venues',
    },
    ...VENUE_MANAGER_SWITCHES.map(({ defaultValue, description, label, name }) => ({
      name,
      type: 'checkbox',
      defaultValue,
      access: {
        read: isOwner,
        update: isOwner,
      },
      admin: {
        position: 'sidebar',
        condition: (data) => data?.role === 'venue_manager',
        description,
      },
      label,
    })),
  ],
};
