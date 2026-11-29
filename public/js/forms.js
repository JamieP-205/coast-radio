// Requests and feedback are sent to Netlify Forms, which emails them on.
// They're sent in the background so the music keeps playing.

import { jimIsLive } from './schedule.js';

// Song requests are only open while Jim is live. If a show ends while someone
// is typing, or has just sent one, the form stays so nothing disappears.
const requestForm = document.querySelector('form[name="song-request"]');
const requestsClosed = document.querySelector('[data-requests-closed]');
const otherWays = document.querySelector('[data-requests-open]');
let sending = false;

function updateRequests() {
  const open = jimIsLive();
  const inUse = [...requestForm.querySelectorAll('input:not([type="hidden"]), textarea')].some((box) => box.value)
    || requestForm.querySelector('[data-form-status]').textContent;
  requestsClosed.hidden = open;
  otherWays.hidden = !open;
  requestForm.hidden = !open && !inUse;
  requestForm.querySelector('[type="submit"]').disabled = !open || sending;
}

window.addEventListener('coast:live', updateRequests);
updateRequests();

document.querySelectorAll('[data-form]').forEach((form) => {
  const status = form.querySelector('[data-form-status]');
  const submit = form.querySelector('[type="submit"]');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form === requestForm) {
      if (!jimIsLive()) return;
      sending = true;
    }
    submit.disabled = true;
    status.classList.remove('is-error');
    status.textContent = 'Sending…';

    try {
      const response = await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(new FormData(form)).toString(),
      });
      if (!response.ok) throw new Error(response.statusText);
      form.reset();
      status.textContent = form.dataset.success;
      if (form === requestForm) window.dispatchEvent(new CustomEvent('coast:request-sent'));
    } catch {
      status.classList.add('is-error');
      status.textContent = "That didn't send. Please try again, or email coastradio@hotmail.com.";
    } finally {
      submit.disabled = false;
      if (form === requestForm) {
        sending = false;
        updateRequests();
      }
    }
  });
});
