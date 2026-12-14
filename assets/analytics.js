(() => {
  'use strict';
  const id = document.querySelector('meta[name="ga-measurement-id"]')?.content;
  if (!/^G-[A-Z0-9]+$/.test(id || '')) return;
  const key = 'trail-notes-analytics-consent-v1';
  const maxAge = 180 * 86400000;
  const dialog = document.querySelector('#analytics-dialog');
  const prompt = document.querySelector('#analytics-prompt');
  const status = document.querySelector('#analytics-status');
  const forcedOff = new URL(location.href).searchParams.get('analytics') === 'off';
  let qa = new URL(location.href).searchParams.get('qa') === 'analytics';
  try {
    const qaKey = 'trail-notes-analytics-qa-v1';
    qa = qa || sessionStorage.getItem(qaKey) === 'true';
    if (qa) sessionStorage.setItem(qaKey, 'true');
  } catch {}
  let allowed = false;
  let loaded = false;
  if (qa) document.querySelectorAll('a[href]').forEach(link => {
    const url = new URL(link.href, location.href);
    if (url.origin === location.origin) {
      url.searchParams.set('qa', 'analytics'); url.searchParams.set('ads', 'off'); link.href = url.href;
    }
  });
  function markLinksOff() {
    document.querySelectorAll('a[href]').forEach(link => {
      const url = new URL(link.href, location.href);
      if (url.origin === location.origin) {
        url.searchParams.set('analytics', 'off'); link.href = url.href;
      }
    });
  }
  function message(text) { if (status) status.textContent = text; }
  function save(value) {
    const record = JSON.stringify({ allowed: value, at: Date.now() });
    try { localStorage.setItem(key, record); return localStorage.getItem(key) === record; }
    catch { return false; }
  }
  function off() {
    allowed = false;
    window['ga-disable-' + id] = true;
    markLinksOff();
    const url = new URL(location.href); url.searchParams.set('analytics', 'off');
    if (loaded) location.replace(url.href);
    else history.replaceState(history.state, '', url.href);
  }
  function event(name, params = {}) {
    if (!allowed || !loaded) return;
    window.gtag('event', name, params);
  }
  function start() {
    if (!allowed || loaded) return;
    loaded = true;
    window['ga-disable-' + id] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    window.gtag('js', new Date());
    let referrer = '';
    try { referrer = new URL(document.referrer).origin; } catch {}
    window.gtag('config', id, {
      send_page_view: true, page_location: location.origin + location.pathname,
      page_referrer: referrer, allow_google_signals: false,
      allow_ad_personalization_signals: false,
      ...(qa ? { debug_mode: true, traffic_type: 'internal' } : {})
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    script.addEventListener('error', () => message('Analytics is unavailable. All guides and tools still work.'), { once: true });
    document.head.append(script);
    const guide = location.pathname.match(/\/guides\/([^/]+)\/$/)?.[1];
    if (guide) {
      event('guide_open', { guide_slug: guide });
      const end = document.querySelector('article .sources');
      if (end && 'IntersectionObserver' in window) {
        const observer = new IntersectionObserver(entries => {
          if (entries.some(e => e.isIntersecting)) {
            event('guide_sources_reached', { guide_slug: guide }); observer.disconnect();
          }
        });
        observer.observe(end);
      }
    }
  }
  function choose(value) {
    if (!save(value)) {
      off(); message('Your choice could not be saved. Analytics is off for this visit.');
      return;
    }
    allowed = value;
    if (prompt) prompt.hidden = true;
    if (value) {
      const url = new URL(location.href); url.searchParams.delete('analytics');
      history.replaceState(history.state, '', url.href);
      document.querySelectorAll('a[href]').forEach(link => {
        const target = new URL(link.href, location.href);
        if (target.origin === location.origin) { target.searchParams.delete('analytics'); link.href = target.href; }
      });
      start();
    } else off();
    message(value ? 'Analytics: allowed.' : 'Analytics: off.');
    dialog?.close();
  }
  document.querySelectorAll('[data-analytics-preferences]').forEach(b => b.addEventListener('click', () => {
    message(allowed ? 'Analytics: allowed.' : 'Analytics: off.'); dialog?.showModal();
  }));
  document.querySelectorAll('[data-analytics-allow]').forEach(b => b.addEventListener('click', () => choose(true)));
  document.querySelectorAll('[data-analytics-reject]').forEach(b => b.addEventListener('click', () => choose(false)));
  document.querySelector('[data-analytics-close]')?.addEventListener('click', () => dialog.close());
  document.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return;
    const link = e.target.closest('a[href]');
    if (link) {
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin && link.closest('.sources')) event('official_source_open', { source_host: url.hostname });
      if (url.origin === location.origin && url.pathname.endsWith('/trip-planner/')) event('planner_open');
    }
    if (e.target.closest('#export-plan')) event('planner_export');
  });
  try {
    if (forcedOff) {
      // A failed withdrawal must never revalidate an older allow record.
      save(false);
      markLinksOff();
    } else {
    const raw = localStorage.getItem(key);
    const record = JSON.parse(raw || 'null');
    if (record && typeof record.allowed === 'boolean' && Number.isFinite(record.at)
      && Date.now() >= record.at && Date.now() - record.at < maxAge) {
      // Verify writable storage without renewing the original choice's expiry.
      localStorage.setItem(key, raw);
      allowed = !forcedOff && record.allowed && localStorage.getItem(key) === raw;
      if (prompt) prompt.hidden = true;
    }
    }
  } catch {}
  if (forcedOff && prompt) prompt.hidden = true;
  start();
})();
