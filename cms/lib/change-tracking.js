// Edit history for venue-facing content: who saved each version, and who may
// read that history. Payload versions keep a snapshot per save; the review
// queue compares them to show before and after.
import { isVenueManager } from './venue-scope.js';

export const VERSION_HISTORY = { maxPerDoc: 50 };

function isCmsUser(user) {
  return Boolean(user) && user.collection === 'users';
}

// History can show other venues' changes, so it is for admins and editors.
export function canReadHistory({ req }) {
  const user = req?.user;
  return isCmsUser(user) && !isVenueManager(user) && (user.role === 'admin' || user.role === 'editor');
}

export const EDITED_BY_FIELD = {
  name: 'lastEditedBy',
  type: 'relationship',
  relationTo: 'users',
  label: 'Last changed by',
  // Set by stampEditor on every save; nobody can write it directly.
  access: {
    create: () => false,
    read: ({ req }) => isCmsUser(req?.user),
    update: () => false,
  },
  admin: {
    position: 'sidebar',
    readOnly: true,
  },
};

// Records saved before history was turned on have no versions. Before their
// first change, save the current state as a version (dated when it was last
// saved) so the review queue has a "before" and revert has somewhere to go.
export function ensureBaselineVersion(collectionSlug) {
  return async function saveBaselineVersion({ data, operation, originalDoc, req }) {
    if (operation !== 'update' || originalDoc?.id == null || !req?.payload?.db?.createVersion) return data;

    const existing = await req.payload.countVersions({
      collection: collectionSlug,
      overrideAccess: true,
      req,
      where: { parent: { equals: originalDoc.id } },
    });
    if (existing.totalDocs > 0) return data;

    const savedAt = originalDoc.updatedAt || originalDoc.createdAt || new Date(0).toISOString();
    await req.payload.db.createVersion({
      autosave: false,
      collectionSlug,
      createdAt: savedAt,
      parent: originalDoc.id,
      req,
      returning: false,
      updatedAt: savedAt,
      versionData: originalDoc,
    });
    return data;
  };
}

export function stampEditor({ data, req }) {
  const user = req?.user;
  if (!isCmsUser(user) || user.id == null) return data;

  return { ...data, lastEditedBy: user.id };
}
