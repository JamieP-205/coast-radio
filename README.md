# Coast Internet Radio

[Portfolio case study](https://jamieparr.dev/projects/coast-internet-radio/)

[![Tests](https://github.com/JamieP-205/coast-radio/actions/workflows/test.yml/badge.svg)](https://github.com/JamieP-205/coast-radio/actions/workflows/test.yml)

The website for Coast Internet Radio, a small internet radio station in Newry run by Jim Parr, playing country, Irish country and classic hits 24 hours a day.

![The homepage: a large amber Listen live button beside a photo of Jim Parr at the microphone, with the song playing now, its album cover and what's up next underneath.](docs/homepage.webp)

## Status

Live at [coastinternetradio.com](https://coastinternetradio.com). Jim can change the words, photos, colours, home page layout, announcements, news and show times himself at `/admin/`, without touching any code.

## How it's built

Plain HTML, CSS and JavaScript, with no framework, hosted on Netlify. The station's audio stream and track information come from two Cloudflare Workers that serve them over HTTPS.

The editor uses Netlify Functions for sign-in, saving and publishing, and Netlify Blobs to store Jim's changes and photos. The website is built with Jim's words already in the page, so it still works if the functions are down; anything he has published is laid on top.

```mermaid
flowchart LR
    listener["Listener's browser"] --> site["Website<br/>(Netlify)"]
    site -->|audio| stream["Stream Worker<br/>(Cloudflare)"]
    site -->|now playing| tracks["Track info Worker<br/>(Cloudflare)"]
    site -->|"songs played, visit counts"| history["History Worker<br/>(Cloudflare)"]
    site -->|album covers| itunes["iTunes Search API"]
    site -->|"GET /api/content"| functions["Netlify Functions"]
    jim["Jim in /admin/"] -->|"sign in, draft, publish, undo"| functions
    functions <--> blobs[("Netlify Blobs<br/>changes and photos")]
    site -->|request and contact forms| forms["Netlify Forms"]
    forms -->|email| station["Station inbox"]
```

```
public/              The website and the editor (/admin/), served as they are
netlify/functions/   One small function for each /api/ address
netlify/lib/         Sign-in, storage and the checks every change passes
scripts/             npm run hash-password, for setting the editor password
tests/               Unit tests, and checks that the page, the editor and the forms still agree, run with npm test
docs/                How to set up and use the editor, and the design notes
design/              The source of the link-preview picture
```

The reasons behind the colours, type, layout and motion are in [docs/design.md](docs/design.md).

## Decisions and trade-offs

- **No framework or bundler.** The site is one `index.html` plus small JavaScript files served as they are, so there is nothing to upgrade and a page loads only what it uses. `scripts/build-pages.mjs` makes each page's own address from `index.html` at deploy time, and tests check that the pages, the editor and the server agree, which is the job components would otherwise do.
- **The page works without the functions.** The HTML holds a complete copy of the station's text. `/api/content` lays Jim's published changes on top, so the site still reads correctly if the functions or Blobs are down.
- **Published content is cached at Netlify's edge.** `/api/content` is cached for up to five minutes and purged by cache tag on every publish, so listeners rarely run a function.
- **Publish keeps history.** Each publish stores the version it replaced (the last 10), which is what Undo restores.
- **The audio stream goes through a Worker.** The station's stream is plain HTTP, so a Cloudflare Worker serves it over HTTPS and the player works on the secure site.
- **Strict Content-Security-Policy.** `public/_headers` allows no inline scripts, styles or handlers, and only the hosts listed. A test checks every page and script against it.
- **Editor security.** The password is stored only as a scrypt hash, the session is a signed `HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to `/api`, changes are refused from other origins, and repeated wrong sign-ins are slowed and paused. Uploaded photos are checked by their file signature and size, not just their type.
- **Privacy.** Form submissions are counted by form and day only. Visit counts use no cookies and send nothing that identifies the visitor.

## What the tests cover

`npm test` runs 64 tests with Node's built-in test runner. They run in GitHub Actions on every push and pull request, and Netlify's build runs them again before a deploy, so a failing change never goes live.

| File | What it checks |
|---|---|
| `tests/auth.test.mjs` | Password hashing, session tokens that can't be extended or re-signed, same-origin checks |
| `tests/handlers.test.mjs` | Sign-in, lockout after wrong tries, and that publishing needs a session from the same site |
| `tests/content.test.mjs` | Validation of everything the editor can save: lengths, links, photo sources, show times, layout |
| `tests/site.test.mjs` | The pages, editor and server agree on every field; forms match Netlify; pages follow the CSP; every local file and allowed host exists |
| `tests/shared.test.mjs` | Show-time wording, the live switch, and the player's retry back-off when the stream drops |
| `tests/upload.test.mjs` | Photo uploads are accepted or refused by their real file type |
| `tests/figures.test.mjs` | The editor's visitor figures need a session and survive a Google outage |

## Running it locally

```
npm install
npm test
npx netlify-cli dev
```

`netlify dev` serves the site and functions at http://localhost:8888. To sign in to the editor locally, put `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` and `SESSION_SECRET` in a `.env` file (it's ignored by Git). See [docs/editor-setup.md](docs/editor-setup.md).

## How I use AI on this project

I wrote the first version in May 2026, using online tutorials, my class notes and some help from AI tools, and set up its hosting on Netlify and the two Cloudflare Workers.

I rebuilt it in October 2026. I used Claude Code as part of my development workflow for the rebuild. I worked out with Jim what he needed, made the design decisions, tested each change on the live site, committed and deployed it, and moved the live domain over to the new site.
