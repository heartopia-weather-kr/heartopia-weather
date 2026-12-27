/* Redeem-code UI is isolated from weather calculations and forecasts. */
(() => {
  'use strict';
  const normalized = value => String(value || '').trim().toLowerCase();
  const dateOrNull = value => typeof value === 'string' && value.trim() ? value : null;
  const validDate = value => value == null || (typeof value === 'string' &&
    (!value.trim() || Number.isFinite(Date.parse(value))));
  const registered = item => Date.parse(item.registeredAt || item.postedAt);
  const expiry = item => item.expiresAt ? Date.parse(item.expiresAt) : NaN;
  const isExpired = (item, now) => Number.isFinite(expiry(item)) && expiry(item) <= now;
  function isNewCode(item, now) {
    const age = now - registered(item);
    return age >= 0 && age < 24 * 3600000 && !isExpired(item, now);
  }
  function byExpiry(a, b) {
    const until = item => Number.isFinite(expiry(item)) ? expiry(item) : -Infinity;
    return until(b) - until(a) || (registered(b) || 0) - (registered(a) || 0)
      || normalized(a.code).localeCompare(normalized(b.code));
  }
  function activeOrder(now) {
    return (a, b) => {
      const fresh = isNewCode(a, now);
      return Number(isNewCode(b, now)) - Number(fresh)
        || (fresh && registered(b) - registered(a)) || byExpiry(a, b);
    };
  }
  function mergeCodes(automatic, manual) {
    const byCode = new Map();
    for (const item of automatic) {
      byCode.set(normalized(item.code), {...item, code:item.code.trim()});
    }
    const automaticByCode = new Map(byCode);
    for (const item of manual) {
      const key = normalized(item.code);
      const fallback = automaticByCode.get(key);
      const first = [item, fallback].filter(Boolean).map(registered).filter(Number.isFinite);
      const original = first.length ? {registeredAt:new Date(Math.min(...first)).toISOString()} : {};
      byCode.set(key, {
        ...item, ...original, code:item.code.trim(), type:item.type === 'normal' ? 'normal' : 'special',
        expiresAt:dateOrNull(item.expiresAt) ?? dateOrNull(fallback?.expiresAt),
        postedAt:dateOrNull(item.postedAt) ?? dateOrNull(fallback?.postedAt)
      });
    }
    return [...byCode.values()];
  }
  if (typeof document === 'undefined' && typeof module !== 'undefined') {
    module.exports = {mergeCodes, isNewCode, activeOrder, byExpiry};
    return;
  }
  const button = document.getElementById('redeem-open');
  const dialog = document.getElementById('redeem-dialog');
  const list = document.getElementById('redeem-active');
  const usedList = document.getElementById('redeem-used');
  const usedToggle = document.getElementById('redeem-used-toggle');
  const expired = document.getElementById('redeem-expired');
  const expiredToggle = document.getElementById('redeem-expired-toggle');
  const dot = document.getElementById('redeem-dot');
  const message = document.getElementById('redeem-message');
  if (!button || !dialog) return;
  const storageKey = 'heartopia-redeem-seen-v1';
  const usedStorageKey = 'heartopia-redeem-used-v1';
  let used;
  let codes = [], seen = new Set(), loaded = false;
  const copiedUntil = new Map();
  let automaticCache = [], manualCache = [];
  let lastSignature = '';
  const signatureAt = now => codes.map(item => isExpired(item, now) ? 'x' : isNewCode(item, now) ? 'n' : '-').join('');
  const isUnseen = item => !seen.has(normalized(item.code));
  const timeText = (item, now) => {
    const until = expiry(item) - now;
    if (!Number.isFinite(until)) return '만료일 미확인';
    if (until <= 0) return '만료';
    const date = new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(expiry(item)));
    if (until > 72 * 3600000) return '만료: ' + date + ' (KST)';
    if (until >= 24 * 3600000) return '만료 임박 · D-' + Math.ceil(until / 86400000) + ' · ' + date + ' (KST)';
    if (until >= 3600000) return '만료 임박 · ' + Math.floor(until / 3600000) + '시간 ' + Math.floor(until % 3600000 / 60000) + '분 남음';
    return '만료 임박 · ' + Math.floor(until / 60000) + '분 ' + Math.floor(until % 60000 / 1000) + '초 남음';
  };
  function loadCodes(key) {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(stored)) return new Set(stored.filter(x => typeof x === 'string').map(normalized));
    } catch { /* Storage can be unavailable in private browsing. */ }
    return new Set();
  }
  function saveCodes(key, entries) {
    try { localStorage.setItem(key, JSON.stringify([...entries])); } catch {}
  }
  seen = loadCodes(storageKey);
  used = loadCodes(usedStorageKey);
  const isUsed = item => used.has(normalized(item.code));
  const available = now => codes.filter(x => !isExpired(x, now));
  const confirmedAvailable = now => available(now).filter(x => !isUsed(x) && Number.isFinite(expiry(x)));
  const updateDot = () => {
    dot.hidden = !loaded || !confirmedAvailable(Date.now()).some(item=>isUnseen(item) && isNewCode(item,Date.now()));
    button.setAttribute('aria-label', dot.hidden ? '리딤코드 열기' : '새 리딤코드 있음, 리딤코드 열기');
  };
  const node = (tag, cls, value) => {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (value !== undefined) element.textContent = value;
    return element;
  };
  const render = () => {
    const now = Date.now();
    const active = available(now).filter(item => !isUsed(item)).sort(activeOrder(now));
    const completed = available(now).filter(isUsed).sort(byExpiry);
    const old = codes.filter(x => isExpired(x, now)).sort(byExpiry);
    lastSignature = signatureAt(now);
    list.replaceChildren(); usedList.replaceChildren(); expired.replaceChildren();
    const build = (item, target, isNew) => {
      const card = node('article','redeem-code');
      const head = node('div','redeem-code-head');
      const name = node('strong','redeem-code-name',item.code);
      head.append(name);
      if (item.type === 'special') head.append(node('span','redeem-special','🎁 특별'));
      if (isNew) head.append(node('span','redeem-new','NEW'));
      const copy = node('button','redeem-copy','복사');
      copy.type = 'button'; copy.setAttribute('aria-label',item.code + ' 복사');
      if ((copiedUntil.get(normalized(item.code)) || 0) > Date.now()) copy.textContent = '✓ 복사됨';
      copy.addEventListener('click',async () => {
        try {
          await navigator.clipboard.writeText(item.code);
          copiedUntil.set(normalized(item.code),Date.now()+2000);
          copy.textContent = '✓ 복사됨';
          clearTimeout(copy._reset);
          copy._reset = setTimeout(() => { if (copy.isConnected) copy.textContent = '복사'; },2000);
        } catch { copy.textContent = '복사 실패'; copy._reset = setTimeout(() => { if(copy.isConnected) copy.textContent = '복사'; },2000); }
      });
      const actions = node('div','redeem-code-actions');
      actions.append(copy);
      head.append(actions);
      card.append(head);
      if (item.rewards) card.append(node('p','redeem-rewards',item.rewards.replace(/,(?!\d{3}(?!\d))\s*/g,' · ')));
      const expiryLabel = node('p','redeem-expiry',timeText(item,now));
      expiryLabel.dataset.code = normalized(item.code);
      card.append(expiryLabel);
      if (target !== expired) {
        const completed = isUsed(item);
        const action = node('button','redeem-copy redeem-usage',completed ? '완료 취소' : '사용 완료');
        action.type = 'button';
        action.setAttribute('aria-label',item.code + ' ' + action.textContent);
        action.addEventListener('click',() => {
          const key = normalized(item.code);
          if (completed) used.delete(key);
          else used.add(key);
          saveCodes(usedStorageKey, used);
          render();
          usedToggle.focus({preventScroll:true});
        });
        actions.append(action);
      }
      target.append(card);
    };
    active.forEach(item => build(item,list,isNewCode(item,now)));
    completed.forEach(item => build(item,usedList,false));
    old.forEach(item => build(item,expired,false));
    if (!active.length) list.append(node('p','redeem-empty','현재 표시할 사용 가능 코드가 없어요.'));
    if (!completed.length) usedList.append(node('p','redeem-empty','사용 완료한 코드가 없어요.'));
    document.getElementById('redeem-used-count').textContent = String(completed.length);
    if (!old.length) expired.append(node('p','redeem-empty','만료된 코드가 없어요.'));
    document.getElementById('redeem-active-count').textContent = String(active.length);
    document.getElementById('redeem-expired-count').textContent = String(old.length);
    updateDot();
  };
  // Only validated dates can be used to fill missing manual dates.
  // A malformed or unavailable source never hides valid entries from the other source.
  const validEntries = data => {
    if (!data || !Array.isArray(data.codes)) throw new Error('Invalid redeem JSON');
    return data.codes.filter(item => item && typeof item.code === 'string' &&
      /^[a-zA-Z0-9_-]{5,40}$/.test(item.code.trim()) &&
      validDate(item.expiresAt) &&
      (item.rewards == null || typeof item.rewards === 'string') &&
      validDate(item.postedAt) && validDate(item.registeredAt));
  };
  const readSource = async path => {
    const response = await fetch(path + '?t=' + Date.now(),{cache:'no-store'});
    if (!response.ok) throw new Error(path + ': HTTP ' + response.status);
    return validEntries(await response.json());
  };
  async function load() {
    const results = await Promise.allSettled([
      readSource('redeem-codes.json'),
      readSource('manual-redeem-codes.json')
    ]);
    const [automatic, manual] = results;
    if (automatic.status === 'rejected' && manual.status === 'rejected') {
      if (!loaded) {
        message.textContent = '리딤코드 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
        message.hidden = false;
      }
      return false;
    }
    // Keep the last successfully loaded data from a source that temporarily fails.
    // Separate source caches prevent a transient network error from losing its codes.
    if (automatic.status === 'fulfilled') automaticCache = automatic.value;
    if (manual.status === 'fulfilled') manualCache = manual.value;
    codes = mergeCodes(automaticCache, manualCache);
    loaded = true;
    const partial = automatic.status === 'rejected' || manual.status === 'rejected';
    message.textContent = partial ? '일부 리딤코드 정보를 불러오지 못했어요. 잠시 후 다시 확인해 주세요.' : '';
    message.hidden = !partial;
    updateDot();
    if (dialog.open) render();
    return true;
  }
  button.addEventListener('click',async () => {
    if (document.querySelector('dialog[open]')) return;
    if (!loaded) await load();
    if (loaded) {
      usedList.hidden = true;
      usedToggle.setAttribute('aria-expanded','false');
      render();
      const now = Date.now();
      for (const item of available(now)) {
        if (!isUsed(item) && isNewCode(item,now)) seen.add(normalized(item.code));
      }
      saveCodes(storageKey,seen); updateDot();
    } else { list.replaceChildren(); usedList.replaceChildren(); expired.replaceChildren(); }
    dialog.showModal();
  });
  document.getElementById('redeem-close').addEventListener('click',() => dialog.close());
  dialog.addEventListener('click',event => {
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close',() => {
    button.focus({preventScroll:true});
  });
  for (const [toggle, section] of [[usedToggle, usedList], [expiredToggle, expired]]) {
    toggle.addEventListener('click',() => {
      section.hidden = !section.hidden;
      toggle.setAttribute('aria-expanded',String(!section.hidden));
    });
  }
  load();
  setInterval(() => {
    if (!loaded) return;
    updateDot();
    if (!dialog.open) return;
    const now = Date.now();
    if (signatureAt(now) !== lastSignature) { render(); return; }
    dialog.querySelectorAll('.redeem-expiry[data-code]').forEach(label => {
      const item = codes.find(x => normalized(x.code) === label.dataset.code);
      if (item) label.textContent = timeText(item,now);
    });
  },1000);
  setInterval(() => { if (!dialog.open) load(); },60000);
})();
