// GET /api/figures: messages received through the website's forms, and how
// the website is doing on Google, for the editor's Visitors and listeners
// view. Google's part is kept for an hour so it isn't asked every time.

import { googleFigures, isGoogleSetUp } from '../lib/google.mjs';
import { formStore, refuseUnlessEditor, siteStore } from '../lib/store.mjs';

const HOUR_MS = 3600000;

async function google() {
  if (!isGoogleSetUp()) return { state: 'off' };
  const store = siteStore();
  const kept = await store.get('google-figures', { type: 'json' });
  if (kept && Date.now() - kept.at < HOUR_MS) return { state: 'on', ...kept };
  try {
    const fresh = { at: Date.now(), ...await googleFigures() };
    await store.setJSON('google-figures', fresh);
    return { state: 'on', ...fresh };
  } catch (error) {
    console.error('Could not read Google figures:', error.message);
    return kept ? { state: 'on', ...kept } : { state: 'problem' };
  }
}

// Each message is stored as date/form/number, with nothing from the message.
async function forms() {
  const counts = new Map();
  const { blobs } = await formStore().list();
  blobs.forEach(({ key }) => {
    const name = key.split('/').slice(0, 2).join('/');
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  return [...counts].map(([name, n]) => [...name.split('/').reverse(), n]);
}

export default async (req) => {
  const refused = refuseUnlessEditor(req);
  if (refused) return refused;
  const [formRows, googleRows] = await Promise.all([forms(), google()]);
  return Response.json({ forms: formRows, google: googleRows }, { headers: { 'Cache-Control': 'no-store' } });
};

export const config = {
  path: '/api/figures',
  method: 'GET',
};
