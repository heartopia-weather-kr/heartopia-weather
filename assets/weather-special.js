(function (root) {
  'use strict';
  const types = ['전체', '무지개', '유성우', '오로라'];
  const time = hour => String(hour).padStart(2, '0') + ':00';
  const span = range => time(range.start) + '~' + time(range.end);
  const dateTitle = date => date.replaceAll('-', '.') + ' (' + '일월화수목금토'[new Date(date).getUTCDay()] + ')';

  // Use the actual hourly forecast. A break or midnight starts a new range.
  function collect(annual, now, filter = '전체', core = root.WeatherCore) {
    const results = [];
    for (const date of Object.keys(annual.days).sort()) {
      if (date < now.date) continue;
      const ranges = [];
      const rows = annual.days[date].weather;
      for (let hour = date === now.date ? now.hour : 0; hour < rows.length; hour++) {
        const row = rows[hour];
        if (row.weather === 'Unknown' || !core.special(row)) continue;
        if (filter !== '전체' && core.specialCategory(row) !== filter) continue;
        const label = core.name(row);
        const previous = ranges[ranges.length - 1];
        if (previous && previous.label === label && previous.end === hour) previous.end++;
        else ranges.push({label, start:hour, end:hour + 1, row});
      }
      if (ranges.length) results.push({date, ranges, ...(annual.days[date].provisional ? {provisional:true} : {})});
    }
    return results;
  }

  function shareText(days) {
    return days.map(day => dateTitle(day.date) + (day.provisional ? ' [예정]' : '') + ' ' +
      day.ranges.map(range => range.label + ' ' + span(range)).join(' · ')).join('\n');
  }

  function create({core, icon, el, openModal, writeClipboard, getAnnual}) {
    const get = id => document.getElementById('special-' + id);
    const dialog = get('dialog'), opener = get('open'), filters = get('filters');
    const copyAll = get('copy'), list = get('list'), feedback = get('feedback');
    let filter = '전체', stamp, source, days = [], timer;

    function notify(message) {
      clearTimeout(timer);
      feedback.textContent = message;
      if (message) timer = setTimeout(() => { feedback.textContent = ''; }, 2200);
    }

    async function copy(date) {
      refresh();
      const selected = date ? days.filter(day => day.date === date) : days;
      if (!selected.length) return notify('복사할 예보가 없어요');
      try {
        await writeClipboard(shareText(selected));
        notify(date ? '해당 날짜 복사 완료' : '검색 결과 복사 완료');
      } catch {
        notify('복사 실패');
      }
    }

    function card(day) {
      const item = el('section', 'special-day');
      const title = el('h3', '', dateTitle(day.date) + (day.provisional ? ' · 예정' : ''));
      const button = el('button', 'special-day-copy');
      button.type = 'button';
      button.setAttribute('aria-label', title.textContent + ' 특수 날씨 복사');
      button.append(get('copy-icon').content.cloneNode(true));
      button.addEventListener('click', () => copy(day.date));
      title.append(button);
      item.append(title);
      for (const range of day.ranges) {
        const line = el('div', 'special-range');
        line.append(icon(range.row), el('span', '', range.label), el('strong', '', span(range)));
        item.append(line);
      }
      return item;
    }

    function refresh(reset = false) {
      const annual = getAnnual();
      opener.disabled = !annual;
      if (!annual || (!dialog.open && !reset)) return;
      const now = core.kst();
      const key = now.date + '/' + now.hour + '/' + filter;
      if (!reset && source === annual && stamp === key) return;
      source = annual;
      stamp = key;
      notify('');
      days = collect(annual, now, filter, core);
      for (const button of filters.children) {
        button.setAttribute('aria-pressed', String(button.textContent === filter));
      }
      const last = Object.keys(annual.days).sort().pop();
      const pending = !last || last < now.date;
      get('summary').textContent = pending ? '예보 대기 중' :
        '오늘 ' + time(now.hour) + '부터 ' + last.replaceAll('-', '.') + '까지 (KST) · ' + days.length + '일';
      copyAll.disabled = !days.length;
      list.replaceChildren(...days.map(card));
      if (!days.length) list.append(el('p', 'special-empty', pending ?
        '아직 확인된 예보가 없어요.' : '이 기간에 해당하는 특수 날씨가 없어요.'));
      if (reset) list.scrollTop = 0;
    }

    for (const type of types) {
      const button = el('button', '', type);
      button.type = 'button';
      button.addEventListener('click', () => { filter = type; refresh(true); });
      filters.append(button);
    }
    opener.addEventListener('click', () => {
      filter = '전체';
      refresh(true);
      openModal(dialog.id, opener);
      list.scrollTop = 0;
    });
    copyAll.addEventListener('click', () => copy());
    return {refresh};
  }

  root.SpecialWeather = {create, collect, shareText};
})(typeof window === 'undefined' ? globalThis : window);
