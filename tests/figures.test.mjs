// The figures function, with a local copy of Netlify Blobs and made-up
// replies from Google. Nothing here reaches Google or the real website.

import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { BlobsServer } from '@netlify/blobs/server';
import { makeSessionToken, SESSION_COOKIE } from '../netlify/lib/auth.mjs';
import figures from '../netlify/functions/figures.mjs';
import submissionCreated from '../netlify/functions/submission-created.mjs';

const SITE = 'https://coast.example';
const SECRET = 'b'.repeat(64);
const realFetch = globalThis.fetch;
let server;
let folder;
let asked = [];
let googleWorks = true;

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'coast-figures-'));
  server = new BlobsServer({ directory: folder, token: 'test-token' });
  const { port } = await server.start();
  const url = `http://localhost:${port}`;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({
    siteID: 'test-site', token: 'test-token', edgeURL: url, uncachedEdgeURL: url,
  })).toString('base64');
  process.env.SESSION_SECRET = SECRET;
  // Netlify has the real ones when it runs these tests.
  delete process.env.GOOGLE_SERVICE_EMAIL;
  delete process.env.GOOGLE_SERVICE_KEY;

  globalThis.fetch = async (input, options) => {
    const address = String(input?.url ?? input);
    if (!address.includes('googleapis.com')) return realFetch(input, options);
    asked.push(address);
    if (!googleWorks) return new Response('', { status: 403 });
    if (address.endsWith('/token')) return Response.json({ access_token: 'made-up' });
    if (address.endsWith('index:inspect')) {
      const { inspectionUrl } = JSON.parse(options.body);
      return Response.json({ inspectionResult: { indexStatusResult: { verdict: inspectionUrl.endsWith('.com/') ? 'PASS' : 'NEUTRAL' } } });
    }
    const row = (key) => ({ keys: [key], clicks: 1, impressions: 4, ctr: 0.25, position: 2.5 });
    const { dimensions } = JSON.parse(options.body);
    return Response.json(dimensions[0] === 'hour'
      ? { rows: [row(new Date(Date.now() - 3600000).toISOString()), row(new Date(Date.now() - 30 * 3600000).toISOString())] }
      : { rows: [row('2026-11-29')] });
  };
});

after(async () => {
  globalThis.fetch = realFetch;
  await server.stop();
  await rm(folder, { recursive: true, force: true });
});

const request = (signedIn) => new Request(`${SITE}/api/figures`, {
  headers: signedIn ? { cookie: `${SESSION_COOKIE}=${makeSessionToken(SECRET)}` } : {},
});
const submission = (form) => new Request(`${SITE}/`, {
  method: 'POST', body: JSON.stringify({ payload: { form_name: form, data: { message: 'private words' } } }),
});

test('figures need a session', async () => {
  assert.equal((await figures(request(false))).status, 401);
});

test('messages are counted by form, and Google is off until it is set up', async () => {
  await submissionCreated(submission('feedback'));
  await submissionCreated(submission('feedback'));
  await submissionCreated(submission('something-else'));
  const data = await (await figures(request(true))).json();
  assert.equal(data.forms.length, 1);
  assert.deepEqual([data.forms[0][0], data.forms[0][2]], ['feedback', 2]);
  assert.match(data.forms[0][1], /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(data.google, { state: 'off' });
  assert.equal(asked.length, 0);
});

test('a problem at Google is reported without breaking the rest', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env.GOOGLE_SERVICE_EMAIL = 'reader@example.iam.gserviceaccount.com';
  process.env.GOOGLE_SERVICE_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' }).replace(/\n/g, '\\n');
  googleWorks = false;
  const data = await (await figures(request(true))).json();
  assert.deepEqual(data.google, { state: 'problem' });
  assert.equal(data.forms[0][2], 2);
  googleWorks = true;
});

test('Google figures are read once an hour', async () => {
  asked = [];
  const { google } = await (await figures(request(true))).json();
  assert.equal(google.state, 'on');
  assert.deepEqual(google.days, [['2026-11-29', 1, 4, 2.5]]);
  assert.equal(google.last24.length, 1);
  assert.deepEqual(google.pages.filter(([, indexed]) => indexed), [['home', true]]);
  assert.equal(google.pages.length, 7);
  assert.ok(asked.length > 0);
  asked = [];
  await figures(request(true));
  assert.equal(asked.length, 0);
});
