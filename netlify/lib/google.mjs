// Reads how the website is doing on Google from Search Console, using a
// service account that can only read. Its email and private key are kept in
// Netlify as GOOGLE_SERVICE_EMAIL and GOOGLE_SERVICE_KEY.

import { createSign } from 'node:crypto';

const PROPERTY = 'https://coastinternetradio.com/';
const PAGES = ['', 'shows', 'songs', 'about', 'requests', 'help', 'privacy'];
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const QUERY_URL = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(PROPERTY)}/searchAnalytics/query`;
const INSPECT_URL = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';
const DAY_MS = 86400000;

export function isGoogleSetUp() {
  return Boolean(process.env.GOOGLE_SERVICE_EMAIL && process.env.GOOGLE_SERVICE_KEY);
}

async function ask(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`${new URL(url).hostname} answered ${response.status}`);
  return response.json();
}

async function signInToGoogle(now) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const issued = Math.floor(now / 1000);
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
    iss: process.env.GOOGLE_SERVICE_EMAIL, scope: SCOPE, aud: TOKEN_URL, iat: issued, exp: issued + 600,
  })}`;
  // Google's key file writes its line breaks as \n, and they are pasted that way.
  const key = process.env.GOOGLE_SERVICE_KEY.replace(/\\n/g, '\n');
  const signature = createSign('RSA-SHA256').update(unsigned).sign(key, 'base64url');
  const { access_token: token } = await ask(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
  });
  return token;
}

const pacificDate = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(ms);

// Rows of [date or time, clicks, impressions, position].
export async function googleFigures(now = Date.now()) {
  const token = await signInToGoogle(now);
  const post = (url, body) => ask(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const rowsOf = ({ rows = [] }) => rows.map(({ keys, clicks, impressions, position }) => [keys[0], clicks, impressions, position]);

  const [daily, hourly, pages] = await Promise.all([
    post(QUERY_URL, { startDate: pacificDate(now - 480 * DAY_MS), endDate: pacificDate(now), dimensions: ['date'], dataState: 'all' }),
    post(QUERY_URL, { startDate: pacificDate(now - 2 * DAY_MS), endDate: pacificDate(now), dimensions: ['hour'], dataState: 'hourly_all' }),
    // One page that can't be checked shouldn't hide the rest.
    Promise.all(PAGES.map(async (page) => {
      try {
        const { inspectionResult } = await post(INSPECT_URL, { inspectionUrl: PROPERTY + page, siteUrl: PROPERTY, languageCode: 'en-GB' });
        return [page || 'home', inspectionResult.indexStatusResult.verdict === 'PASS'];
      } catch (error) {
        console.error(`Could not check ${page || 'home'} on Google:`, error.message);
        return [page || 'home', null];
      }
    })),
  ]);

  return {
    days: rowsOf(daily),
    last24: rowsOf(hourly).filter(([time]) => Date.parse(time) >= now - DAY_MS),
    firstIncompleteHour: hourly.metadata?.first_incomplete_hour ?? null,
    pages,
  };
}
