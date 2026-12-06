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

## Running it locally

```
npm install
npm test
npx netlify-cli dev
```

`netlify dev` serves the site and functions at http://localhost:8888. To sign in to the editor locally, put `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` and `SESSION_SECRET` in a `.env` file (it's ignored by Git). See [docs/editor-setup.md](docs/editor-setup.md).

## How I use AI on this project

I built the first version myself in May 2026, using online tutorials, my class notes and some help from AI tools, and set up its hosting on Netlify and the two Cloudflare Workers.

I rebuilt it in October 2026. Claude Code assisted with coding the website. I worked out with Jim what he needed, made the design decisions, tested each change on the live site, committed and deployed it, and moved the live domain over to the new site.
