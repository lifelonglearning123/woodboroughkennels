/* ------------------------------------------------------------------
   Woodborough Gardens Kennels — contact form

   Posts the enquiry to /api/enquiry, which forwards it to the
   GoHighLevel inbound webhook. The webhook URL lives server-side in
   api/enquiry.js, not in this file.
   ------------------------------------------------------------------ */
(function () {
  'use strict';

  var ENDPOINT = '/api/enquiry';

  var FIELDS = [
    'first_name', 'surname', 'email', 'phone', 'dog_name', 'breed',
    'service', 'from_date', 'to_date', 'notes', 'returning', 'company'
  ];

  var FALLBACK = 'Sorry, that didn\u2019t send. Please email woodborough@yahoo.co.uk or call 07912 615 229.';

  var form = document.querySelector('[data-ghl-form]');
  if (!form) return;

  var button = form.querySelector('[type="submit"]');
  var status = form.querySelector('[data-ghl-status]');
  var buttonLabel = button ? button.textContent : 'Send enquiry';

  /* ---- UK dates ----
     <input type="date"> displays in the visitor's browser locale, so a
     US-English browser shows mm/dd/yyyy. Put a dd/mm/yyyy text box in
     front of it and keep the native input as the calendar popup and the
     submitted value (always ISO yyyy-mm-dd). Without JS the native
     input still works. */
  function toIso(text) {
    var m = /^(\d{1,2})[\/.\-\s](\d{1,2})[\/.\-\s](\d{4}|\d{2})$/.exec(text);
    if (!m) return '';
    var d = +m[1], mo = +m[2], y = +m[3];
    if (y < 100) y += 2000;
    var date = new Date(Date.UTC(y, mo - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return '';
    return date.toISOString().slice(0, 10);
  }

  function toUk(iso) {
    return iso ? iso.split('-').reverse().join('/') : '';
  }

  function ukDate(native) {
    var wrap = document.createElement('div');
    wrap.className = 'uk-date';

    var text = document.createElement('input');
    text.type = 'text';
    text.placeholder = 'DD/MM/YYYY';
    text.maxLength = 10;
    text.autocomplete = 'off';
    text.value = toUk(native.value);

    native.parentNode.insertBefore(wrap, native);
    wrap.appendChild(text);
    wrap.appendChild(native);
    native.tabIndex = -1;
    native.setAttribute('aria-hidden', 'true');

    if (typeof native.showPicker === 'function') {
      var open = document.createElement('button');
      open.type = 'button';
      open.className = 'uk-date__open';
      open.setAttribute('aria-label', 'Open calendar');
      open.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
      open.addEventListener('click', function () {
        try { native.showPicker(); } catch (e) { text.focus(); }
      });
      wrap.appendChild(open);
    }

    text.addEventListener('input', function (event) {
      /* Add the slashes while typing digits; leave deletions alone. */
      if (!/^delete/.test(event.inputType || '') && /^(\d{2}|\d{2}\/\d{2})$/.test(text.value)) {
        text.value += '/';
      }
      /* 25012027 pasted or autofilled in one go. */
      text.value = text.value.replace(/^(\d{2})(\d{2})(\d{4})$/, '$1/$2/$3');
      var value = text.value.trim();
      native.value = toIso(value);
      text.setCustomValidity(value && !native.value ? 'Please enter the date as day/month/year, e.g. 25/01/2027.' : '');
    });

    /* 5/1/27 becomes 05/01/2027 once they leave the box. */
    text.addEventListener('blur', function () {
      if (native.value) text.value = toUk(native.value);
    });

    native.addEventListener('change', function () {
      text.value = toUk(native.value);
      text.setCustomValidity('');
    });

    form.addEventListener('reset', function () { text.setCustomValidity(''); });
  }

  Array.prototype.forEach.call(form.querySelectorAll('input[type="date"]'), ukDate);

  function collect() {
    var data = {};
    FIELDS.forEach(function (name) {
      var el = form.elements[name];
      if (!el) return;
      data[name] = (el.type === 'checkbox') ? el.checked : (el.value || '').trim();
    });
    return data;
  }

  function say(message, tone) {
    if (!status) return;
    status.textContent = message;
    status.className = 'form-status is-' + tone;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (button) {
      button.disabled = true;
      button.textContent = 'Sending…';
    }
    say('Sending your enquiry…', 'pending');

    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(collect())
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          return { ok: res.ok, status: res.status, body: body };
        });
      })
      .then(function (res) {
        if (res.ok) {
          form.reset();
          say('Thank you — your enquiry is with reception. We reply within 48 hours, often sooner.', 'ok');
          return;
        }
        console.error('[enquiry] Failed:', res.status, res.body);
        say(res.body && res.body.error ? res.body.error : FALLBACK, 'error');
      })
      .catch(function (err) {
        console.error('[enquiry] Network error:', err);
        say(FALLBACK, 'error');
      })
      .then(function () {
        if (button) {
          button.disabled = false;
          button.textContent = buttonLabel;
        }
      });
  });
})();
