(function () {
  var CFG = window.Q84 || {};

  // Form service replies 200 with success "false" when it rejects a submission
  // Web3Forms wants its access key and its own field names; FormSubmit takes the data as it is
  function formBody(data) {
    if (!CFG.web3formsKey) return data;
    var b = { access_key: CFG.web3formsKey, from_name: 'Q84 Digital website', subject: data._subject || 'Website form', replyto: data.email };
    Object.keys(data).forEach(function (k) { if (k !== '_subject' && k !== '_template' && k !== '_captcha') b[k] = data[k]; });
    return b;
  }
  window.q84PostForm = function (data, ms) { return postForm(data, ms); };
  function sentOk(r) {
    if (!r.ok) throw new Error();
    return r.json().then(function (j) { if (String(j.success) === 'false') throw new Error(); });
  }
  // Send a form to the form service, but never wait forever: give up after `ms` and let the caller fall back
  function postForm(data, ms) {
    data = formBody(data);
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 20000);
    return Promise.race([
      fetch(CFG.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(data), signal: ctrl ? ctrl.signal : undefined }).then(sentOk),
      new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, (ms || 20000) + 500); })
    ]).then(function (v) { clearTimeout(timer); return v; }, function (e) { clearTimeout(timer); throw e; });
  }
  // When sending fails, show a message plus a ready-made email so the request isn't lost
  function failWithEmail(statusEl, text, subject, body) {
    statusEl.hidden = false;
    statusEl.textContent = text + ' ';
    var a = document.createElement('a');
    a.href = 'mailto:' + CFG.email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    a.textContent = 'Send it by email instead';
    statusEl.appendChild(a);
    statusEl.appendChild(document.createTextNode(' (opens your email app with your details filled in).'));
  }

  // Header is clear at the top of the page and solid after scrolling
  var bar = document.querySelector('body>header');
  if (bar) {
    var setBar = function () { bar.classList.toggle('at-top', window.scrollY < 40); };
    window.addEventListener('scroll', setBar, { passive: true });
    setBar();
    setTimeout(function () { bar.classList.add('ready'); }, 300);
  }

  // Mobile menu
  var menu = document.getElementById('navLinks');
  var btn = document.getElementById('menuBtn');
  if (btn && menu) {
    btn.addEventListener('click', function () {
      var open = menu.classList.toggle('open');
      btn.setAttribute('aria-expanded', open);
    });
  }

  // Dropdowns: one open at a time, close on outside click or Escape
  var dds = [].slice.call(document.querySelectorAll('.dd'));
  dds.forEach(function (d) {
    d.addEventListener('toggle', function () {
      if (d.open) dds.forEach(function (o) { if (o !== d) o.open = false; });
    });
  });
  document.addEventListener('click', function (e) {
    dds.forEach(function (d) { if (!d.contains(e.target)) d.open = false; });
  });

  // Desktop with a mouse: open on hover, close shortly after the pointer leaves
  var hoverMq = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1181px)');
  dds.forEach(function (d) {
    var timer, byHover = false;
    d.addEventListener('mouseenter', function () {
      if (!hoverMq.matches) return;
      clearTimeout(timer);
      if (!d.open) { byHover = true; d.open = true; }
    });
    d.addEventListener('mouseleave', function () {
      if (!hoverMq.matches) return;
      clearTimeout(timer);
      timer = setTimeout(function () { d.open = false; byHover = false; }, 200);
    });
    // A click right after a hover-open keeps the menu open instead of closing it
    d.querySelector('summary').addEventListener('click', function (e) {
      if (hoverMq.matches && byHover && d.open) { e.preventDefault(); byHover = false; }
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    dds.forEach(function (d) {
      if (d.open) { d.open = false; d.querySelector('summary').focus(); }
    });
  });

  // Tab groups (product tour, industries): each tablist works on its own
  [].forEach.call(document.querySelectorAll('[role="tablist"]'), function (list) {
    var tabs = [].slice.call(list.querySelectorAll('[role="tab"]'));
    function selectTab(t, focus) {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute('aria-selected', on);
        x.tabIndex = on ? 0 : -1;
        document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) t.focus();
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { selectTab(t); });
      t.addEventListener('keydown', function (e) {
        var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
        if (j === null) return;
        e.preventDefault();
        selectTab(tabs[(j + tabs.length) % tabs.length], true);
      });
    });
  });

  // In-page section menu: fade an edge (and show an arrow) where tabs are scrolled out of view
  [].forEach.call(document.querySelectorAll('.subnav-links'), function (box) {
    function edges() {
      var max = box.scrollWidth - box.clientWidth;
      box.classList.toggle('more-left', box.scrollLeft > 2);
      box.classList.toggle('more-right', box.scrollLeft < max - 2);
    }
    box.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges);
    edges();
  });
  // In-page section menu: highlight the section in view
  var sub = document.querySelector('.subnav');
  if (sub && 'IntersectionObserver' in window) {
    var links = [].slice.call(sub.querySelectorAll('a[href^="#"]'));
    var map = {};
    links.forEach(function (a) { var el = document.getElementById(a.getAttribute('href').slice(1)); if (el) map[el.id] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) { a.removeAttribute('aria-current'); });
        var a = map[en.target.id], box = sub.querySelector('.subnav-links');
        if (a) { a.setAttribute('aria-current', 'true'); if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' }); }
      });
    }, { rootMargin: '-35% 0px -60% 0px' });
    Object.keys(map).forEach(function (id) { io.observe(document.getElementById(id)); });
  }

  // Real screenshots replace the example screens once the files exist in /images
  // (fetched only when a screenshot comes near the viewport, so they don't weigh on the first load)
  var shots = document.querySelectorAll('[data-shot]');
  function loadShot(fig) {
    if (fig.dataset.shotLoaded) return;
    fig.dataset.shotLoaded = '1';
    var img = new Image();
    img.onload = function () {
      img.alt = fig.getAttribute('data-alt') || '';
      img.loading = 'lazy';
      fig.querySelector('.shot-body').replaceWith(img);
      var tag = fig.querySelector('.shot-bar span');
      if (tag) tag.textContent = '';
    };
    img.src = fig.getAttribute('data-shot');
  }
  if ('IntersectionObserver' in window) {
    var shotIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        // load every screenshot in the same tour together, so switching tabs never shows a placeholder
        var group = en.target.closest('section') || document;
        [].forEach.call(group.querySelectorAll('[data-shot]'), function (f) { loadShot(f); shotIO.unobserve(f); });
      });
    }, { rootMargin: '600px 0px' });
    [].forEach.call(shots, function (fig) { shotIO.observe(fig); });
  } else {
    [].forEach.call(shots, loadShot);
  }
  // Click-to-play video: the player loads only when the visitor asks for it
  [].forEach.call(document.querySelectorAll('.video-poster'), function (b) {
    b.addEventListener('click', function () {
      var yt = b.getAttribute('data-youtube');
      if (yt) {
        var f = document.createElement('iframe');
        f.src = 'https://www.youtube-nocookie.com/embed/' + yt + '?autoplay=1&rel=0&modestbranding=1';
        f.title = b.getAttribute('data-title') || 'Video';
        f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
        f.allowFullscreen = true;
        f.referrerPolicy = 'strict-origin-when-cross-origin';
        f.className = 'yt-frame';
        b.replaceWith(f);
        if (window.gtag) gtag('event', 'video_start', { video: yt });
        return;
      }
      var v = document.createElement('video');
      v.src = b.getAttribute('data-video');
      v.controls = true; v.autoplay = true; v.playsInline = true;
      v.style.cssText = 'width:100%;aspect-ratio:16/9;border-radius:16px;background:#000';
      b.replaceWith(v);
      if (window.gtag) gtag('event', 'video_start', { video: 'walkthrough' });
    });
  });

  // Consultation form
  var form = document.getElementById('contactForm');
  if (form) {
    var rules = {
      name: function (v) { return v.length > 0; },
      email: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); },
      company: function (v) { return v.length > 0; }
    };
    function check(id) {
      var v = document.getElementById('f-' + id).value.trim();
      var ok = rules[id](v);
      document.getElementById('e-' + id).hidden = ok;
      return ok;
    }
    Object.keys(rules).forEach(function (id) {
      var el = document.getElementById('f-' + id);
      el.addEventListener('blur', function () { if (el.value) check(id); });
      el.addEventListener('input', function () { document.getElementById('e-' + id).hidden = true; });
    });
    var status = document.getElementById('formStatus');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var bad = Object.keys(rules).filter(function (id) { return !check(id); });
      if (bad.length) { document.getElementById('f-' + bad[0]).focus(); return; }
      if (form.querySelector('[name="_gotcha"]').value) return; // spam trap

      var data = {
        name: form.elements['name'].value.trim(),
        email: form.elements['email'].value.trim(),
        company: form.elements['company'].value.trim(),
        topic: form.elements['topic'].value,
        message: form.elements['message'].value.trim(),
        _subject: 'Website message: ' + form.elements['company'].value.trim(),
        _template: 'table'
      };
      var submit = form.querySelector('button[type="submit"]');

      if (CFG.formEndpoint) {
        submit.disabled = true;
        submit.textContent = 'Sending…';
        postForm(data).then(function () {
          form.hidden = true;
          document.getElementById('sent').hidden = false;
          if (window.gtag) gtag('event', 'generate_lead', { form: 'consultation' });
          if (window.clarity) clarity('event', 'contact_form_sent');
        }).catch(function () {
          submit.disabled = false;
          submit.textContent = 'Send message';
          failWithEmail(status, 'Sorry, your message didn’t go through.', 'Website message: ' + data.company,
            'Name: ' + data.name + '\nCompany: ' + data.company + '\nEmail: ' + data.email + '\nLooking for: ' + data.topic + '\n\n' + data.message);
        });
      } else {
        // No form service connected yet: hand the message to the visitor's email app
        var body = 'Name: ' + data.name + '\nCompany: ' + data.company + '\nEmail: ' + data.email +
          '\nLooking for: ' + data.topic + '\n\n' + data.message;
        location.href = 'mailto:' + CFG.email + '?subject=' + encodeURIComponent('Consultation request: ' + data.company) +
          '&body=' + encodeURIComponent(body);
        status.hidden = false;
        status.textContent = 'Your email app should open with the message ready to send. If it doesn’t, email ' + CFG.email + '.';
        if (window.gtag) gtag('event', 'generate_lead', { form: 'consultation_email' });
        if (window.clarity) clarity('event', 'contact_form_sent');
      }
    });
  }

  // ---- Appointment scheduler (request a time) ----
  if (CFG.scheduler && CFG.scheduler.start) {
    var S = CFG.scheduler;
    var BTZ = S.timezone || 'America/Los_Angeles';
    var SLOT = S.slot_minutes || 30;
    var visitorTZ = (Intl.DateTimeFormat().resolvedOptions().timeZone) || 'your time zone';

    function partsIn(date, tz) {
      var f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      var o = {};
      f.formatToParts(date).forEach(function (p) { o[p.type] = +p.value; });
      return o;
    }
    function offsetMin(date, tz) {
      var p = partsIn(date, tz);
      return (Date.UTC(p.year, p.month - 1, p.day, p.hour === 24 ? 0 : p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000) / 60000;
    }
    function zoned(y, m, d, h, mi, tz) {
      var guess = Date.UTC(y, m - 1, d, h, mi);
      var off = offsetMin(new Date(guess), tz);
      var t = guess - off * 60000;
      var off2 = offsetMin(new Date(t), tz);
      if (off2 !== off) t = guess - off2 * 60000;
      return new Date(t);
    }
    function hm(str) { var a = str.split(':'); return [+a[0], +a[1]]; }

    var start = hm(S.start || '08:00'), end = hm(S.end || '16:00');
    // No same-day bookings: the first bookable day is min_days_ahead days after today (business time zone).
    // min_notice_hours adds an optional rolling minimum on top (0 = off).
    var DAYS_AHEAD = S.min_days_ahead != null ? S.min_days_ahead : 1;
    var earliest = Date.now() + (S.min_notice_hours || 0) * 3600000;
    var today = partsIn(new Date(), BTZ);
    var MONTHS = Math.max(1, S.months_ahead || 3);
    var avail = {};
    var lastMonth = new Date(Date.UTC(today.year, today.month + MONTHS, 1));
    for (var i = DAYS_AHEAD; i < 400; i++) {
      var dUTC = new Date(Date.UTC(today.year, today.month - 1, today.day + i, 12));
      if (dUTC >= lastMonth) break;
      var y = dUTC.getUTCFullYear(), m = dUTC.getUTCMonth() + 1, d = dUTC.getUTCDate();
      if ((S.weekdays || [1, 2, 3, 4, 5]).indexOf(dUTC.getUTCDay()) === -1) continue;
      if ((S.blocked_dates || []).indexOf(dUTC.toISOString().slice(0, 10)) !== -1) continue;
      var slots = [];
      for (var t = start[0] * 60 + start[1]; t + SLOT <= end[0] * 60 + end[1]; t += SLOT) {
        var at = zoned(y, m, d, Math.floor(t / 60), t % 60, BTZ);
        if (at.getTime() >= earliest) slots.push(at);
      }
      if (slots.length) avail[y + '-' + m + '-' + d] = { label: dUTC, slots: slots };
    }
    var keys = Object.keys(avail);
    var firstKey = keys.length ? keys[0].split('-') : [today.year, today.month];
    var monthList = [];
    for (var k = 0; k < MONTHS; k++) {
      var md = new Date(Date.UTC(+firstKey[0], +firstKey[1] - 1 + k, 1, 12));
      monthList.push({ y: md.getUTCFullYear(), m: md.getUTCMonth() + 1, label: md });
    }
    var endKey = new Date(Date.UTC(monthList[MONTHS - 1].y, monthList[MONTHS - 1].m, 1));
    keys.forEach(function (key) { if (avail[key].label >= endKey) delete avail[key]; });

    // Closing section: show the next few open times on every page
    var nextEl = document.getElementById('nextSlots');
    if (nextEl) {
      var upcoming = [];
      Object.keys(avail).some(function (key) {
        var sl = avail[key].slots;
        upcoming.push(sl[Math.min(2, sl.length - 1)]);
        return upcoming.length >= 3;
      });
      if (upcoming.length) {
        nextEl.innerHTML = '';
        upcoming.forEach(function (at) {
          var a = document.createElement('a');
          a.className = 'next-slot';
          a.rel = 'nofollow'; // dated ?slot= links are booking shortcuts, not pages to crawl
          a.href = nextEl.getAttribute('data-contact') + '?slot=' + encodeURIComponent(at.toISOString()) + '#schedule';
          var day = document.createElement('span');
          day.textContent = at.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
          var time = document.createElement('strong');
          time.textContent = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
          a.appendChild(day); a.appendChild(time);
          a.setAttribute('aria-label', 'Request ' + at.toLocaleString([], { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }));
          nextEl.appendChild(a);
        });
      }
    }

    var schedEl = document.getElementById('days');
    if (schedEl) {

    var tzNote = document.getElementById('tzNote');
    if (tzNote) tzNote.textContent = 'Times are shown in your time zone (' + visitorTZ.replace(/_/g, ' ') + ').';

    var slotsEl = document.getElementById('slots');
    var bookForm = document.getElementById('bookForm');
    var picked = document.getElementById('picked');
    var chosen = null;
    var timeFmt = { hour: 'numeric', minute: '2-digit' };
    var longFmt = { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' };

    function pressed(group, btn) {
      [].forEach.call(group.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', b === btn); });
    }
    function pick(at, btn) {
      chosen = at;
      pressed(slotsEl, btn);
      var biz = at.toLocaleString('en-US', { timeZone: BTZ, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
      picked.innerHTML = '';
      var strong = document.createElement('strong');
      strong.textContent = at.toLocaleString([], longFmt);
      picked.appendChild(document.createTextNode('Requested time: '));
      picked.appendChild(strong);
      picked.appendChild(document.createTextNode(' (' + SLOT + ' minutes, ' + biz + ')'));
      bookForm.hidden = false;
      document.getElementById('b-name').focus({ preventScroll: true });
      bookForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    var grid = document.getElementById('calGrid');
    var monthSel = document.getElementById('calMonth');
    var prevBtn = document.getElementById('calPrev'), nextBtn = document.getElementById('calNext');
    var slotsTitle = document.getElementById('slotsTitle');
    var monthIdx = 0, selectedKey = null;

    monthList.forEach(function (mo, i) {
      var o = document.createElement('option');
      o.value = i;
      o.textContent = mo.label.toLocaleDateString([], { month: 'long', year: 'numeric', timeZone: 'UTC' });
      monthSel.appendChild(o);
    });

    function noTimes(msg) {
      slotsEl.innerHTML = '';
      var p = document.createElement('p'); p.className = 'hint'; p.textContent = msg;
      slotsEl.appendChild(p);
      slotsTitle.textContent = 'Choose a time';
    }
    function selectDay(key) {
      selectedKey = key;
      var day = avail[key];
      [].forEach.call(grid.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-key') === key); });
      bookForm.hidden = true; chosen = null;
      slotsTitle.textContent = day.label.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
      slotsEl.innerHTML = '';
      day.slots.forEach(function (at) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'slot'; b.setAttribute('aria-pressed', 'false');
        b.textContent = at.toLocaleTimeString([], timeFmt);
        b.addEventListener('click', function () { pick(at, b); });
        slotsEl.appendChild(b);
      });
    }
    function renderMonth(idx) {
      monthIdx = idx;
      monthSel.value = idx;
      prevBtn.classList.toggle('is-off', idx === 0);
      nextBtn.classList.toggle('is-off', idx === monthList.length - 1);
      prevBtn.tabIndex = idx === 0 ? -1 : 0;
      nextBtn.tabIndex = idx === monthList.length - 1 ? -1 : 0;
      var mo = monthList[idx];
      var first = new Date(Date.UTC(mo.y, mo.m - 1, 1)).getUTCDay();
      var count = new Date(Date.UTC(mo.y, mo.m, 0)).getUTCDate();
      grid.innerHTML = '';
      for (var e = 0; e < first; e++) { var sp = document.createElement('span'); sp.className = 'cal-blank'; grid.appendChild(sp); }
      var firstAvail = null;
      for (var dd = 1; dd <= count; dd++) {
        var key = mo.y + '-' + mo.m + '-' + dd;
        if (avail[key]) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'cal-day'; b.textContent = dd;
          b.setAttribute('data-key', key);
          b.setAttribute('aria-pressed', 'false');
          b.setAttribute('aria-label', avail[key].label.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }) + ', ' + avail[key].slots.length + ' times available');
          (function (k2) { b.addEventListener('click', function () { selectDay(k2); }); })(key);
          grid.appendChild(b);
          if (!firstAvail) firstAvail = key;
        } else {
          var off = document.createElement('span'); off.className = 'cal-off'; off.textContent = dd;
          off.setAttribute('aria-hidden', 'true');
          grid.appendChild(off);
        }
      }
      if (selectedKey && grid.querySelector('[data-key="' + selectedKey + '"]')) selectDay(selectedKey);
      else if (firstAvail) selectDay(firstAvail);
      else noTimes('No open times this month. Try the next month, or send a message below.');
    }
    prevBtn.addEventListener('click', function () { if (monthIdx > 0) renderMonth(monthIdx - 1); });
    nextBtn.addEventListener('click', function () { if (monthIdx < monthList.length - 1) renderMonth(monthIdx + 1); });
    monthSel.addEventListener('change', function () { renderMonth(+monthSel.value); });

    var startIdx = 0;
    for (var q = 0; q < monthList.length; q++) {
      var mq = monthList[q], has = false;
      for (var key2 in avail) { if (key2.indexOf(mq.y + '-' + mq.m + '-') === 0) { has = true; break; } }
      if (has) { startIdx = q; break; }
    }
    if (Object.keys(avail).length) renderMonth(startIdx);
    else { renderMonth(0); noTimes('No times are open right now. Send a message below and we’ll find a time.'); }

    // A time chosen in the closing section arrives as ?slot=ISO: open that day and time
    var wanted = new URLSearchParams(location.search).get('slot');
    if (wanted) {
      var wt = Date.parse(wanted);
      Object.keys(avail).some(function (key) {
        var idx = -1;
        avail[key].slots.some(function (at, n) { if (at.getTime() === wt) { idx = n; return true; } return false; });
        if (idx === -1) return false;
        var parts = key.split('-');
        for (var mi = 0; mi < monthList.length; mi++) {
          if (monthList[mi].y === +parts[0] && monthList[mi].m === +parts[1]) { selectedKey = key; renderMonth(mi); break; }
        }
        var btn = slotsEl.querySelectorAll('button')[idx];
        if (btn) btn.click();
        return true;
      });
    }

    document.getElementById('changeTime').addEventListener('click', function () {
      bookForm.hidden = true; chosen = null;
      [].forEach.call(slotsEl.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', 'false'); });
      slotsEl.querySelector('button') && slotsEl.querySelector('button').focus();
    });

    var bRules = {
      name: function (v) { return v.length > 0; },
      email: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); },
      company: function (v) { return v.length > 0; }
    };
    function bCheck(id) {
      var ok = bRules[id](document.getElementById('b-' + id).value.trim());
      document.getElementById('be-' + id).hidden = ok;
      return ok;
    }
    Object.keys(bRules).forEach(function (id) {
      var el = document.getElementById('b-' + id);
      el.addEventListener('blur', function () { if (el.value) bCheck(id); });
      el.addEventListener('input', function () { document.getElementById('be-' + id).hidden = true; });
    });

    var bStatus = document.getElementById('bookStatus');
    function done(text) {
      bookForm.hidden = true;
      document.getElementById('schedPick').hidden = true;
      var sent = document.getElementById('bookSent');
      document.getElementById('bookSentText').textContent = text;
      sent.hidden = false; sent.focus();
    }
    bookForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!chosen) return;
      var bad = Object.keys(bRules).filter(function (id) { return !bCheck(id); });
      if (bad.length) { document.getElementById('b-' + bad[0]).focus(); return; }
      if (bookForm.querySelector('[name="_gotcha"]').value) return;
      var when = chosen.toLocaleString([], longFmt);
      var pacific = chosen.toLocaleString('en-US', { timeZone: BTZ, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
      var data = {
        type: 'assessment_request',
        name: bookForm.elements['name'].value.trim(), email: bookForm.elements['email'].value.trim(), company: bookForm.elements['company'].value.trim(),
        notes: bookForm.elements['notes'].value.trim(), requested_time_utc: chosen.toISOString(),
        requested_time_pacific: pacific, visitor_time_zone: visitorTZ,
        _subject: 'ERP assessment request: ' + bookForm.elements['company'].value.trim() + ' (' + pacific + ')',
        _template: 'table'
      };
      var submit = bookForm.querySelector('button[type="submit"]');
      if (CFG.formEndpoint) {
        submit.disabled = true; submit.textContent = 'Sending…';
        postForm(data).then(function () {
            done('Thank you, ' + data.name.split(' ')[0] + '. We’ve received your request for a free ERP readiness assessment on ' + when + ' (your time). ' +
              'You’ll receive a calendar invitation at ' + data.email + ' within 24 hours. ' +
              'If you don’t see it, please check your spam folder or contact us at ' + CFG.email + '.');
            if (window.gtag) gtag('event', 'generate_lead', { form: 'scheduler' });
            if (window.clarity) clarity('event', 'assessment_requested');
          })
          .catch(function () {
            submit.disabled = false; submit.textContent = 'Request this time';
            failWithEmail(bStatus, 'Sorry, your request didn’t go through.', 'ERP assessment request: ' + data.company,
              'Requested time: ' + pacific + ' (' + when + ' in ' + visitorTZ + ')\nName: ' + data.name + '\nCompany: ' + data.company + '\nEmail: ' + data.email + '\n\n' + data.notes);
          });
      } else {
        var body = 'Requested time: ' + pacific + ' (' + when + ' in ' + visitorTZ + ')\nName: ' + data.name +
          '\nCompany: ' + data.company + '\nEmail: ' + data.email + '\n\n' + data.notes;
        location.href = 'mailto:' + CFG.email + '?subject=' + encodeURIComponent('ERP assessment request: ' + data.company) + '&body=' + encodeURIComponent(body);
        done('Your email app should open with your request for ' + when + ' ready to send. Once it’s sent, we’ll confirm with a calendar invite. If your email app didn’t open, email ' + CFG.email + '.');
        if (window.gtag) gtag('event', 'generate_lead', { form: 'scheduler_email' });
        if (window.clarity) clarity('event', 'assessment_requested');
      }
    });
  }

  }
  // Placeholder social links: do nothing until real URLs are set
  [].forEach.call(document.querySelectorAll('[data-placeholder]'), function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); });
  });

  // Booking link clicks count as conversions
  [].forEach.call(document.querySelectorAll('[data-booking]'), function (a) {
    a.addEventListener('click', function () {
      if (window.gtag) gtag('event', 'generate_lead', { form: 'calendar_booking' });
      if (window.clarity) clarity('event', 'assessment_requested');
    });
  });

  // License cost calculator (Microsoft list prices per user per month: US in USD, Canada in CAD)
  var calc = document.getElementById('calc');
  if (calc) {
    var PRICE_LIST = { usd: { essentials: 80, premium: 110, team: 8 }, cad: { essentials: 108.5, premium: 149.2, team: 10.9 } };
    var isCad = function () { return document.documentElement.classList.contains('cad'); };
    var PRICES = PRICE_LIST.usd;
    var fmt = function (n) {
      n = Math.round(n * 100) / 100;
      var cents = n % 1 !== 0;
      return (isCad() ? 'CA$' : '$') + n.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 });
    };
    function num(id) { var v = parseInt(document.getElementById(id).value, 10); return isNaN(v) || v < 0 ? 0 : Math.min(v, 999); }
    function update() {
      PRICES = isCad() ? PRICE_LIST.cad : PRICE_LIST.usd;
      var plan = calc.querySelector('[name="plan"]:checked').value;
      var full = num('c-full'), team = num('c-team');
      var monthly = full * PRICES[plan] + team * PRICES.team;
      document.getElementById('o-monthly').textContent = fmt(monthly);
      document.getElementById('o-annual').textContent = fmt(monthly * 12);
      document.getElementById('o-full').textContent = full + ' × ' + fmt(PRICES[plan]) + ' = ' + fmt(full * PRICES[plan]);
      document.getElementById('o-team').textContent = team + ' × ' + fmt(PRICES.team) + ' = ' + fmt(team * PRICES.team);

      // Project size from scope drivers
      var score = 0, drivers = [];
      var companies = num('c-companies');
      if (full > 15) { score += 2; drivers.push('More than 15 full users'); } else if (full > 5) { score += 1; }
      if (companies > 1) { score += companies > 3 ? 2 : 1; drivers.push(companies + ' companies to set up'); }
      [].forEach.call(calc.querySelectorAll('[name="mod"]:checked'), function (m) {
        score += +m.getAttribute('data-w'); drivers.push(m.getAttribute('data-label'));
      });
      var src = calc.querySelector('[name="from"]').value;
      if (src === 'other-erp' || src === 'nav') { score += 2; drivers.push('Migration from ' + calc.querySelector('[name="from"] option:checked').textContent); }
      else if (src !== 'none') { score += 1; }
      var ints = num('c-int');
      if (ints) { score += ints > 2 ? 3 : ints; drivers.push(ints + ' integration' + (ints > 1 ? 's' : '')); }
      var size = score <= 3 ? 'Focused' : score <= 7 ? 'Standard' : 'Complex';
      var desc = {
        Focused: 'Mostly standard setup with a straightforward data move. Typically 2 to 3 months.',
        Standard: 'Several areas to configure plus migration or an integration. Typically 3 to 6 months.',
        Complex: 'Multiple companies, operations modules or integrations. Typically 6 months or more, often phased.'
      };
      document.getElementById('o-size').textContent = size;
      document.getElementById('o-size-desc').textContent = desc[size];
      var ul = document.getElementById('o-drivers');
      ul.innerHTML = '';
      (drivers.length ? drivers : ['Standard finance and sales setup']).forEach(function (d) {
        var li = document.createElement('li'); li.textContent = d; ul.appendChild(li);
      });
      if (plan === 'essentials' && calc.querySelector('[data-premium]:checked')) {
        document.getElementById('o-hint').hidden = false;
      } else {
        document.getElementById('o-hint').hidden = true;
      }
    }
    calc.addEventListener('input', update);
    calc.addEventListener('change', update);
    document.addEventListener('q84:currency', update);
    update();
  }
})();

/* Track checklist downloads */
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('[data-download]');
  if (a && window.gtag) gtag('event', 'file_download', { file_name: a.getAttribute('data-download'), link_url: a.href });
});

/* Gated downloads: ask for contact details first, send them to the form inbox, then download.
   Each link sets its own wording and required fields:
   data-download="id"  data-gate-title  data-gate-hint  data-gate-button  data-gate-require="name,company" */
(function () {
  var CFG = window.Q84 || {};
  var dlg = document.getElementById('dlGate');
  if (!dlg || typeof dlg.showModal !== 'function') return;
  var form = document.getElementById('dlForm'), done = document.getElementById('dlDone');
  var email = document.getElementById('dl-email'), err = document.getElementById('dl-e-email');
  var title = document.getElementById('dlGateTitle'), hint = document.getElementById('dlGateHint');
  var submit = document.getElementById('dlSubmit'), doneLink = document.getElementById('dlDoneLink');
  var DEF = { title: title.textContent, hint: hint.textContent, button: submit.textContent };
  // Remember the visitor's details only to pre-fill the form next time; every download is still sent to the form inbox
  var KEY = 'q84_checklist_details', cur = null;
  function remembered() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } }
  function startDownload(href) {
    var a = document.createElement('a'); a.href = href; a.download = ''; document.body.appendChild(a); a.click(); a.remove();
  }
  function field(n) { return form.elements[n]; }
  function setRequired(list) {
    ['name', 'company'].forEach(function (n) {
      var req = list.indexOf(n) >= 0, f = field(n);
      f.required = req;
      f.closest('.field').querySelector('[data-opt]').hidden = req;
      document.getElementById('dl-e-' + n).hidden = true;
    });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-download]');
    if (!a) return;
    e.preventDefault();
    var d = a.dataset;
    cur = { href: a.href, id: d.download, title: d.gateTitle || DEF.title, button: d.gateButton || DEF.button,
            require: (d.gateRequire || '').split(',').filter(Boolean) };
    title.textContent = cur.title; hint.textContent = d.gateHint || DEF.hint; submit.textContent = cur.button;
    doneLink.href = cur.href;
    setRequired(cur.require);
    var r = remembered();
    if (r.email && !email.value) email.value = r.email;
    if (r.name && !field('name').value) field('name').value = r.name;
    if (r.company && !field('company').value) field('company').value = r.company;
    form.hidden = false; done.hidden = true; err.hidden = true;
    dlg.showModal();
    var first = !email.value ? email : cur.require.map(field).filter(function (f) { return !f.value.trim(); })[0];
    (first || submit).focus();
  });
  function close() { dlg.close(); }
  document.getElementById('dlClose').addEventListener('click', close);
  document.getElementById('dlDoneClose').addEventListener('click', close);
  dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
  // Clear a field's error as soon as the visitor fixes it
  form.addEventListener('input', function (e) {
    var n = e.target.name, m = n === 'email' ? err : document.getElementById('dl-e-' + n);
    if (m && e.target.value.trim()) m.hidden = true;
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!cur) return;
    var v = email.value.trim(), bad = null;
    var okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
    err.hidden = okEmail; if (!okEmail) bad = email;
    cur.require.forEach(function (n) {
      var empty = !field(n).value.trim();
      document.getElementById('dl-e-' + n).hidden = !empty;
      if (empty && !bad) bad = field(n);
    });
    if (bad) { bad.focus(); return; }
    if (field('_gotcha').value) return;
    var name = field('name').value.trim(), company = field('company').value.trim();
    var checklist = cur.id === 'erp-readiness-checklist';
    var label = cur.title.replace(/^Get (the )?/, '');
    var data = {
      type: checklist ? 'checklist_download' : 'download_' + cur.id, file: label, email: v,
      name: name, company: company, page: location.pathname,
      _subject: (checklist ? 'Checklist download: ' : 'Download (' + label + '): ') + v + (company ? ' (' + company + ')' : ''),
      _template: 'table'
    };
    submit.disabled = true; submit.textContent = 'Preparing your download…';
    var dl = cur;
    function finish() {
      try { localStorage.setItem(KEY, JSON.stringify({ email: v, name: name, company: company })); localStorage.removeItem('q84_checklist_email'); } catch (x) {}
      submit.disabled = false; submit.textContent = dl.button;
      form.hidden = true; done.hidden = false;
      startDownload(dl.href || CFG.checklistPdf || '/downloads/q84-erp-readiness-checklist.pdf');
      if (window.gtag) gtag('event', 'generate_lead', { form: checklist ? 'checklist_download' : 'download_' + dl.id });
      if (window.clarity) clarity('event', checklist ? 'checklist_download' : 'download_' + dl.id);
    }
    if (!CFG.formEndpoint) { finish(); return; }
    // Never block the download if the form service is slow or down
    var fired = false;
    function once() { if (!fired) { fired = true; clearTimeout(t); finish(); } }
    var t = setTimeout(once, 6000);
    (window.q84PostForm ? window.q84PostForm(data, 6000) : Promise.reject()).then(once, once);
  });
})();

/* Currency switch (USD / CAD). Detection runs in <head>; this handles the buttons. */
(function () {
  var root = document.documentElement;
  function sync() {
    var cad = root.classList.contains('cad');
    [].forEach.call(document.querySelectorAll('[data-set-cur]'), function (b) {
      b.setAttribute('aria-pressed', String((b.getAttribute('data-set-cur') === 'cad') === cad));
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-set-cur]');
    if (!b) return;
    var c = b.getAttribute('data-set-cur');
    root.classList.toggle('cad', c === 'cad');
    try { localStorage.setItem('q84_currency', c); } catch (err) {}
    sync();
    document.dispatchEvent(new Event('q84:currency'));
  });
  sync();
})();

/* NAV path quiz: sums each answer's score (+ upgrade, - re-implement) and explains the strongest reasons */
(function () {
  var f = document.getElementById('navQuiz');
  if (!f) return;
  var names = [];
  [].forEach.call(f.querySelectorAll('fieldset input'), function (i) { if (names.indexOf(i.name) < 0) names.push(i.name); });
  var $ = function (id) { return document.getElementById(id); };
  var PATHS = {
    up: ['Technical upgrade', 'Bring your NAV database, setup and history forward, and rewrite your customizations as AL extensions. It goes through Business Central on-premises, then Microsoft’s cloud migration.'],
    re: ['Re-implementation', 'Set Business Central up fresh around how you work now, using standard features first, and migrate master data, open items and summary history. NAV stays read-only for lookups.'],
    either: ['Either path could work', 'Your answers point both ways. An object analysis of your NAV database usually settles it: it shows how much custom code you carry and what each path would cost.']
  };
  function update() {
    var score = 0, n = 0, unsure = 0, why = [];
    names.forEach(function (nm) {
      var c = f.querySelector('input[name="' + nm + '"]:checked');
      if (!c) return;
      n++;
      var u = +c.dataset.u;
      score += u;
      if (c.hasAttribute('data-unsure')) unsure++;
      if (c.dataset.why) why.push([u, c.dataset.why]);
    });
    $('nq-count').textContent = n;
    var show = n >= 3;
    $('nq-empty').hidden = show;
    $('nq-result').hidden = !show;
    if (!show) return;
    var key = score >= 4 ? 'up' : score <= -3 ? 're' : 'either';
    $('nq-kicker').textContent = n < names.length ? 'Early result: answer all ' + names.length + ' for a firmer one' : 'Recommended path';
    $('nq-title').textContent = PATHS[key][0];
    $('nq-text').textContent = PATHS[key][1];
    // reasons that agree with the result first, strongest first; for "either", the strongest on each side
    why.sort(function (a, b) { return Math.abs(b[0]) - Math.abs(a[0]); });
    var pick = key === 'either' ? why : why.filter(function (w) { return key === 'up' ? w[0] > 0 : w[0] < 0; });
    $('nq-why').innerHTML = '';
    pick.slice(0, 3).forEach(function (w) { var li = document.createElement('li'); li.textContent = w[1]; $('nq-why').appendChild(li); });
    $('nq-why').hidden = !pick.length;
    $('nq-note').hidden = unsure < 2;
    var pct = Math.max(4, Math.min(96, 50 + score * 4));
    $('nq-dot').style.left = pct + '%';
  }
  f.addEventListener('change', update);
  update();
})();
