// Show times, and whether Jim is live or the 24-hour playlist is on.

import { DAYS, formatHour, liveSwitchMode } from './shared.js';

// Jim live, or the 24-hour playlist. Worked out from the show times table so
// the times are only written down once. Times are UK time, wherever the
// listener is. Jim can also switch it by hand from the editor, for a show
// that isn't on the list or one he can't do.

const onAirTags = document.querySelectorAll('[data-on-air]');
const nextShowTexts = document.querySelectorAll('[data-next-show]');
const showsTable = document.querySelector('[data-shows]');

function readShows() {
  return [...showsTable.querySelectorAll('[data-day]')].map((row) => ({
    row,
    day: Number(row.dataset.day),
    start: Number(row.dataset.start),
    end: Number(row.dataset.end),
  }));
}

let shows = readShows();
let liveOverride = { mode: 'auto' };
let wasLive = false;

// What the stream says is on. Jim's studio sends "Live - Now On Air" while he
// is broadcasting and "REPEAT SHOW" during repeats, so the sign is right even
// when he starts late, runs over or does a show that isn't on the list. Until
// the first check comes back, or if the checks stop working, the show times
// are used instead.
const LIVE_TITLE = /^live\s*-\s*now on air/i;
const REPEAT_TITLE = /\d{6}\s+REP\w*\s+SHOW/i;
const LIVE_GRACE_MS = 3 * 60 * 1000;
let streamHeardAt = 0;
let liveSeenAt = 0;
let repeatOn = false;

// UK time is GMT, or BST (an hour ahead) from 1am GMT on the last Sunday of
// March until 1am GMT on the last Sunday of October. It's worked out here
// rather than with the browser's time zones, which are slow to load and
// would hold up the page as it opens.
function lastSundayAt1am(year, month) {
  const date = new Date(Date.UTC(year, month + 1, 0, 1));
  date.setUTCDate(date.getUTCDate() - date.getUTCDay());
  return date.getTime();
}

function ukNow() {
  const time = Date.now();
  const year = new Date(time).getUTCFullYear();
  const summer = time >= lastSundayAt1am(year, 2) && time < lastSundayAt1am(year, 9);
  const uk = new Date(time + (summer ? 3600000 : 0));
  return { day: uk.getUTCDay(), minutes: uk.getUTCHours() * 60 + uk.getUTCMinutes() };
}

function nextShowMessage(now, notToday = false) {
  for (let ahead = notToday ? 1 : 0; ahead < 8; ahead += 1) {
    const day = (now.day + ahead) % 7;
    const next = shows.find((show) => show.day === day && (ahead > 0 || show.start * 60 > now.minutes));
    if (next) {
      const when = ahead === 0 ? 'Today' : ahead === 1 ? 'Tomorrow' : DAYS[day];
      return `Next live show: ${when} at ${formatHour(next.start)}.`;
    }
  }
  return 'See the show times.';
}

function liveMessage(now, { isLive, isRepeat, slot, override }) {
  if (isLive) return slot ? `Jim is live now, until ${formatHour(slot.end)}.` : 'Jim is live now.';
  if (override === 'off') return `No live show today. ${nextShowMessage(now, true)}`;
  if (slot) return `Jim is due on at ${formatHour(slot.start)}.`;
  if (isRepeat) return `A repeat of Jim's show. ${nextShowMessage(now)}`;
  return nextShowMessage(now);
}

function updateLiveShow() {
  const now = ukNow();
  const override = liveSwitchMode(liveOverride);
  const slot = override === 'off' ? undefined : shows.find((show) => show.day === now.day
    && now.minutes >= show.start * 60 && now.minutes < show.end * 60);
  const streamKnown = Date.now() - streamHeardAt < LIVE_GRACE_MS;
  const streamLive = Date.now() - liveSeenAt < LIVE_GRACE_MS;
  const isLive = override === 'on' || (streamKnown ? streamLive : Boolean(slot));
  const isRepeat = !isLive && streamKnown && repeatOn;
  const live = isLive ? slot : undefined;

  shows.forEach((show) => {
    show.row.classList.toggle('is-today', show.day === now.day && show !== live);
    show.row.classList.toggle('is-live', show === live);
  });

  onAirTags.forEach((tag) => {
    tag.textContent = isLive ? 'Jim is live' : isRepeat ? 'Repeat show' : '24-hour playlist';
    tag.classList.toggle('is-live', isLive);
  });

  // The sign flickers on when Jim goes live, and only then.
  if (isLive && !wasLive) {
    onAirTags.forEach((tag) => tag.classList.add('is-lighting'));
    setTimeout(() => {
      onAirTags.forEach((tag) => tag.classList.remove('is-lighting'));
    }, 1000);
  }
  wasLive = isLive;

  const message = liveMessage(now, { isLive, isRepeat, slot, override });
  nextShowTexts.forEach((text) => {
    text.textContent = message;
  });

  // Song requests are only open while Jim is live.
  window.dispatchEvent(new CustomEvent('coast:live'));
}

export function jimIsLive() {
  return wasLive;
}

window.addEventListener('coast:on-air', ({ detail: title }) => {
  if (!title) return;
  streamHeardAt = Date.now();
  repeatOn = REPEAT_TITLE.test(title);
  if (LIVE_TITLE.test(title)) liveSeenAt = Date.now();
  // A repeat starting means Jim has finished, so there's no need to wait.
  if (repeatOn) liveSeenAt = 0;
  updateLiveShow();
});

updateLiveShow();
setInterval(updateLiveShow, 60000);

// For the editor's content: the show times as they are now, and changing
// them or the live switch.

export function showTimes() {
  return shows.map(({ day, start, end }) => ({ day, start, end }));
}

export function setShowTimes(list) {
  // Monday first, like a printed schedule.
  const weekOrder = (day) => (day + 6) % 7;
  const rows = [...list]
    .sort((a, b) => weekOrder(a.day) - weekOrder(b.day) || a.start - b.start)
    .map(({ day, start, end }) => {
      const row = document.createElement('tr');
      Object.assign(row.dataset, { day, start, end });
      const dayCell = document.createElement('th');
      dayCell.scope = 'row';
      dayCell.textContent = DAYS[day];
      const timeCell = document.createElement('td');
      timeCell.textContent = `${formatHour(start)} to ${formatHour(end)}`;
      row.append(dayCell, timeCell);
      return row;
    });
  showsTable.replaceChildren(...rows);
  shows = readShows();
  updateLiveShow();
}

export function setLiveSwitch(live) {
  liveOverride = live || { mode: 'auto' };
  updateLiveShow();
}
