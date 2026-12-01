'use server';

import config from '@payload-config';
import { redirect } from 'next/navigation';
import { getPayload } from 'payload';

import { requestPasswordReset } from '../../lib/password-reset';

export async function forgotPassword(formData: FormData) {
  const value = formData.get('email');
  const email = typeof value === 'string' ? value : '';
  if (!email.trim()) redirect('/forgot?error=required');

  const payload = await getPayload({ config });
  await requestPasswordReset(payload, email);
  // Same answer whether or not the address has an account.
  redirect('/forgot?sent=1');
}
