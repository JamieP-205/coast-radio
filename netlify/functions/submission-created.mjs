// Netlify runs this, by its name, after a form message passes the spam check.
// Only the form and the day are kept: never the message or who sent it.

import { randomUUID } from 'node:crypto';
import { formStore } from '../lib/store.mjs';

const FORMS = new Set(['song-request', 'feedback']);

export default async (req) => {
  const { payload } = await req.json();
  if (!FORMS.has(payload?.form_name)) return;
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
  await formStore().set(`${date}/${payload.form_name}/${randomUUID()}`, '1');
};
