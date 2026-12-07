import { isAdminOrEditor, isOwner, USER_COLLECTION } from './Users.js';

export const CMS_DEPLOY_COLLECTION = 'cms-deploys';

// The owner, admins and editors can read the log. The CMS writes every entry
// itself (with overrideAccess), so nobody can add, change or delete one.
async function readDeployLog(args) {
  if (await isOwner(args)) return true;
  return isAdminOrEditor(args?.req?.user);
}

const never = () => false;

export const CmsDeploys = {
  slug: CMS_DEPLOY_COLLECTION,
  labels: {
    singular: 'Site deploy',
    plural: 'Site deploys',
  },
  admin: {
    group: 'Access & Settings',
    useAsTitle: 'email',
    defaultColumns: ['createdAt', 'email', 'role', 'status', 'liveCommits'],
    description:
      'Every site deploy started from the CMS: who started it, when, and which released code it rebuilt. The CMS writes these entries; they cannot be edited.',
  },
  access: {
    read: readDeployLog,
    create: never,
    update: never,
    delete: never,
  },
  fields: [
    {
      name: 'requestedBy',
      type: 'relationship',
      relationTo: USER_COLLECTION,
      label: 'Started by',
    },
    {
      name: 'email',
      type: 'text',
      required: true,
      label: 'Email',
    },
    {
      name: 'role',
      type: 'text',
      label: 'Role',
    },
    {
      name: 'status',
      type: 'text',
      required: true,
      label: 'Request status',
      admin: {
        description: 'requested, triggered, failed or not_configured. Open /deploy to see whether the build went live.',
      },
    },
    {
      name: 'target',
      type: 'text',
      label: 'Sites',
    },
    {
      name: 'liveCommits',
      type: 'text',
      label: 'Released code rebuilt',
      admin: {
        description: 'The commit each live site was serving when the deploy started. The deploy rebuilds that commit with the current CMS content.',
      },
    },
    {
      name: 'message',
      type: 'text',
      label: 'Message',
    },
  ],
};
