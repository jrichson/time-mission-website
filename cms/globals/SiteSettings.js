import { isAdminOrEditor, isOwner, USER_COLLECTION } from '../collections/Users.js';

import { SITE_SETTINGS_SLUG } from '../lib/site-settings.js';

export { SITE_SETTINGS_SLUG };

function isAdmin(user) {
  return Boolean(user) && user.collection === USER_COLLECTION && user.role === 'admin';
}

// Admins (and the owner) turn site-wide features on and off. Everyone, including
// the public site build, can read the switches.
async function canChangeSettings(args) {
  if (await isOwner(args)) return true;
  return isAdmin(args?.req?.user);
}

function recordChanger({ data, req }) {
  if (req?.user?.collection === USER_COLLECTION) return { ...data, lastChangedBy: req.user.id };
  return data;
}

export const SiteSettings = {
  slug: SITE_SETTINGS_SLUG,
  label: 'Site settings',
  admin: {
    group: 'Access & Settings',
    description: 'Website-wide switches. Changes take effect at the next deploy or release.',
  },
  access: {
    read: () => true,
    update: canChangeSettings,
  },
  hooks: {
    beforeChange: [recordChanger],
  },
  fields: [
    {
      name: 'showLocalFacts',
      type: 'checkbox',
      defaultValue: false,
      label: 'Show local facts on the website',
      admin: {
        description:
          'Off: venue pages ignore local facts and look as they did before local facts existed. On: venue pages show the "Visiting" section, the parking and getting-here questions, and use nearby towns and landmarks in search data.',
      },
    },
    {
      name: 'lastChangedBy',
      type: 'relationship',
      relationTo: USER_COLLECTION,
      label: 'Last changed by',
      access: {
        read: ({ req }) => isAdminOrEditor(req?.user),
        update: () => false,
      },
      admin: { readOnly: true },
    },
  ],
};
