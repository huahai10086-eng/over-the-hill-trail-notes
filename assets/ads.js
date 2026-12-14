(() => {
  'use strict';

  const storageKey = 'trail-notes-ad-consent-v1';
  const maxAge = 180 * 24 * 60 * 60 * 1000;
  const dialog = document.querySelector('#ad-preferences-dialog');
  const status = document.querySelector('#ad-preferences-status');
  const state = document.querySelector('#ad-consent-state');
  const frame = document.querySelector('#ad-frame');
  const template = document.querySelector('#adsterra-tag');
  let allowed = false;
  let loaded = frame?.dataset.adLoaded === 'true';

  function announce(message) {
    if (status) status.textContent = message;
    if (state) state.textContent = allowed ? 'Advertising: allowed.' : 'Advertising: off.';
  }

  function savePreference(value) {
    const record = JSON.stringify({ allowed: value, at: Date.now() });
    try {
      localStorage.setItem(storageKey, record);
      return localStorage.getItem(storageKey) === record;
    } catch {
      return false;
    }
  }

  function offUrl() {
    const url = new URL(window.location.href);
    url.searchParams.set('ads', 'off');
    return url;
  }

  function failClosed() {
    allowed = false;
    if (frame) frame.hidden = true;
    announce('Your preference could not be saved. Ads are off for this visit. You can keep using the site.');
    const url = offUrl();
    if (loaded) {
      // Hiding an ad does not stop code that has already executed.
      window.location.replace(url.href);
      return;
    }
    try {
      // Keep a refresh from reviving an older stored permission.
      window.history.replaceState(window.history.state, '', url.href);
    } catch {
      window.location.replace(url.href);
    }
  }

  function hasRoomForAd() {
    const container = frame?.parentElement;
    if (!container) return false;
    const style = window.getComputedStyle(container);
    const available = container.clientWidth
      - (parseFloat(style.paddingLeft) || 0)
      - (parseFloat(style.paddingRight) || 0);
    return available >= 300;
  }

  function tryLoadAd() {
    if (!allowed || loaded || !frame || !template || !hasRoomForAd()) return;
    const tags = [...template.content.querySelectorAll('script')];
    if (tags.length !== 2) {
      announce('Your preference is saved, but the ad placement is unavailable. The rest of the site still works.');
      return;
    }

    // Fresh script elements execute; every supplied attribute and the inline
    // code are copied unchanged, in the original tag order.
    const scripts = tags.map(tag => {
      const script = document.createElement('script');
      for (const attribute of tag.attributes) {
        script.setAttribute(attribute.name, attribute.value);
      }
      script.textContent = tag.textContent;
      if (script.hasAttribute('src')) {
        script.addEventListener('error', () => {
          const message = 'Advertising is unavailable. You can keep using the site.';
          frame.hidden = true;
          announce(message);
          if (state) state.textContent = message;
        }, { once: true });
      }
      return script;
    });
    loaded = true;
    frame.dataset.adLoaded = 'true';
    window.removeEventListener('resize', tryLoadAd);
    frame.hidden = false;
    for (const script of scripts) frame.append(script);
  }

  function allowAds() {
    if (!savePreference(true)) {
      failClosed();
      return;
    }
    const url = new URL(window.location.href);
    if (url.searchParams.getAll('ads').includes('off')) {
      url.searchParams.delete('ads');
      try {
        window.history.replaceState(window.history.state, '', url.href);
      } catch {
        // The fresh navigation will read the successfully saved permission.
        window.location.replace(url.href);
        return;
      }
    }
    allowed = true;
    announce('Advertising allowed for 180 days in this browser. You can withdraw permission here at any time.');
    tryLoadAd();
  }

  function rejectAds() {
    allowed = false;
    if (!savePreference(false)) {
      failClosed();
      return;
    }
    announce('Advertising is off. Your preference has been saved.');
    if (loaded) {
      window.location.reload();
    } else if (frame) {
      frame.hidden = true;
    }
  }

  function onButtons(selector, action) {
    document.querySelectorAll(selector).forEach(button => {
      button.addEventListener('click', event => {
        event.preventDefault();
        action();
      });
    });
  }

  onButtons('[data-ad-preferences]', () => {
    if (dialog && !dialog.open) dialog.showModal();
  });
  onButtons('[data-ad-allow]', allowAds);
  onButtons('[data-ad-reject]', rejectAds);
  onButtons('[data-ad-close]', () => dialog?.close());
  // Do not intercept the native dialog's Escape/cancel behavior.
  window.addEventListener('resize', tryLoadAd);

  const forcedOff = new URL(window.location.href).searchParams.getAll('ads').includes('off');
  if (forcedOff) {
    // Never read or apply an older allow while handling a fail-closed reload.
    if (savePreference(false)) {
      announce('Advertising is off. Your preference has been saved.');
    } else {
      announce('Advertising is off for this visit. Browser storage is unavailable, so this preference could not be saved.');
    }
  } else {
    try {
      const record = localStorage.getItem(storageKey);
      const saved = JSON.parse(record || 'null');
      const now = Date.now();
      const valid = saved && typeof saved.allowed === 'boolean'
        && typeof saved.at === 'number' && Number.isFinite(saved.at)
        && saved.at > 0 && saved.at <= now && now - saved.at < maxAge;
      if (valid && saved.allowed) {
        // A readable old permission must not survive failed withdrawal writes
        // on a subsequent page. Verify storage without renewing consent.
        localStorage.setItem(storageKey, record);
        if (localStorage.getItem(storageKey) !== record) {
          throw new Error('Advertising preference could not be verified');
        }
      }
      allowed = Boolean(valid && saved.allowed);
      announce(allowed
        ? 'Advertising is allowed in this browser. You can withdraw permission at any time.'
        : 'Advertising is off. Choose Allow only if you want to load third-party ads.');
    } catch {
      allowed = false;
      announce('Advertising is off because your saved preference could not be verified. The rest of the site still works.');
    }
  }

  if (frame && !loaded) frame.hidden = true;
  tryLoadAd();
})();
