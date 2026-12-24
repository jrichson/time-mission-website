import { NextResponse } from 'next/server';

import { currentCmsUser } from '../../../../lib/cms-auth';
import {
  EVENT_INFO_PHOTOS_COLLECTION,
  PHOTOS_PER_UPLOAD,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  cleanAnswer,
  eventInfoType,
  isEventInfoVenue,
} from '../../../../lib/event-info.js';

// A route instead of a server action, because server actions cap the upload size.
// The Location is relative so it stays on the address the browser is using.
function back(venue: string, page: string, status: string) {
  const query = new URLSearchParams({ event: page, status, venue });
  return new NextResponse(null, { headers: { Location: `/locations/event-info?${query}#photos` }, status: 303 });
}

export async function POST(request: Request) {
  const { payload, user } = await currentCmsUser();
  if (!user) return new NextResponse(null, { headers: { Location: '/login?redirect=/locations/event-info' }, status: 303 });

  const formData = await request.formData().catch(() => null);
  const venue = String(formData?.get('venue') ?? '');
  const page = String(formData?.get('event') ?? '');
  if (!formData || !isEventInfoVenue(venue) || !eventInfoType(page)) return back('', '', 'photo-failed');

  const files = formData.getAll('photos').filter((entry): entry is File => entry instanceof File && entry.size > 0);
  if (!files.length) return back(venue, page, 'photo-none');
  if (files.length > PHOTOS_PER_UPLOAD) return back(venue, page, 'photo-many');
  if (!formData.has('permission')) return back(venue, page, 'photo-permission');
  if (files.some((file) => !PHOTO_TYPES.includes(file.type) || file.size > PHOTO_MAX_BYTES)) {
    return back(venue, page, 'photo-type');
  }

  const caption = cleanAnswer(formData.get('caption')).slice(0, 240);
  try {
    for (const file of files) {
      await payload.create({
        collection: EVENT_INFO_PHOTOS_COLLECTION as never,
        data: { caption, locationSlug: venue, page, permission: true } as never,
        file: { data: Buffer.from(await file.arrayBuffer()), mimetype: file.type, name: file.name, size: file.size },
        overrideAccess: false,
        user,
      });
    }
  } catch (error) {
    payload.logger.error(`[event-info] photo upload failed: ${error instanceof Error ? error.message : String(error)}`);
    return back(venue, page, 'photo-failed');
  }
  return back(venue, page, 'photo-saved');
}
