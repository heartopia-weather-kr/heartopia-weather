(function (root) {
  'use strict';

  const periods = ['00~05시', '06~11시', '12~17시', '18~23시'];
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  const pad = number => String(number).padStart(2, '0');
  const shiftMonth = (year, month, offset) => new Date(Date.UTC(year, month - 1 + offset, 1));

  function create({core, icon, writeClipboard, summaryText}) {
    const get = id => document.getElementById(id);
    const view = get('calendar-view');
    const yearButton = get('calendar-year');
    const monthButton = get('calendar-month');
    const prev = get('calendar-prev');
    const next = get('calendar-next');
    const copy = get('calendar-copy');
    const copyLabel = get('calendar-copy-text');
    let copyTimer;
    let annual;
    let today = core.kst().date;
    let [year, month] = today.split('-').map(Number);
    let firstYear;
    let mode = 'days';

    function node(tag, className, text) {
      const element = document.createElement(tag);
      element.className = className;
      if (text) element.textContent = text;
      return element;
    }

    function renderDays() {
      const datePrefix = year + '-' + pad(month) + '-';
      const grid = node('div', 'calendar-grid');
      for (const weekday of weekdays) grid.append(node('span', 'calendar-weekday', weekday));
      const offset = shiftMonth(year, month, 0).getUTCDay();
      for (let i = 0; i < offset; i++) grid.append(node('span', 'calendar-blank'));
      const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
      for (let day = 1; day <= count; day++) {
        const date = datePrefix + pad(day);
        const dayCell = node('div', 'calendar-day');
        if (date === today) dayCell.setAttribute('aria-current', 'date');
        dayCell.append(node('span', 'calendar-number', String(day)));
        const slots = node('div', 'calendar-slots');
        const rows = annual?.days[date]?.weather;
        const names = periods.map((label, index) => {
          const block = rows?.slice(index * 6, index * 6 + 6);
          const representative = core.representative(block);
          const known = representative && representative.weather !== 'Unknown';
          const name = known ? core.name(representative) : '?';
          const slot = node('span', 'calendar-slot');
          slot.title = label + ' ' + name;
          slot.setAttribute('aria-hidden', 'true');
          slot.append(known ? icon(representative) : node('span', 'calendar-unknown', '?'));
          slots.append(slot);
          return slot.title;
        });
        dayCell.setAttribute('role', 'group');
        dayCell.setAttribute('aria-label', day + '일 · ' + names.join(', '));
        dayCell.append(slots);
        grid.append(dayCell);
      }
      view.replaceChildren(grid);
      if (Object.entries(annual?.days ?? {}).some(([date, forecast]) => date.startsWith(datePrefix) && forecast.provisional)) {
        view.append(node('p', 'calendar-provisional', '예정 날씨는 게임 업데이트에 따라 변경될 수 있습니다.'));
      }
    }

    function renderChoices() {
      const isYear = mode === 'years';
      const choices = node('div', 'calendar-choices');
      for (let i = 0; i < 12; i++) {
        const value = isYear ? firstYear + i : i + 1;
        const selected = value === (isYear ? year : month);
        const button = node('button', 'calendar-choice', value + (isYear ? '년' : '월'));
        button.type = 'button';
        if (selected) button.setAttribute('aria-current', isYear ? 'true' : 'date');
        button.addEventListener('click', () => {
          if (isYear) {
            year = value;
            mode = 'months';
            render();
            view.querySelector('[aria-current]')?.focus();
          } else {
            month = value;
            mode = 'days';
            render();
            monthButton.focus();
          }
        });
        choices.append(button);
      }
      view.replaceChildren(choices);
    }

    function render() {
      yearButton.textContent = mode === 'years' ? firstYear + '–' + (firstYear + 11) + '년' : year + '년';
      monthButton.textContent = month + '월';
      yearButton.setAttribute('aria-expanded', String(mode === 'years'));
      monthButton.setAttribute('aria-expanded', String(mode === 'months'));
      const unit = {days:'달', months:'해', years:'12년'}[mode];
      prev.setAttribute('aria-label', '이전 ' + unit);
      next.setAttribute('aria-label', '다음 ' + unit);
      copy.disabled = mode !== 'days' || !annual;
      if (mode === 'days') renderDays();
      else renderChoices();
    }

    function navigate(offset) {
      if (mode === 'years') firstYear += 12 * offset;
      else if (mode === 'months') year += offset;
      else {
        const date = shiftMonth(year, month, offset);
        year = date.getUTCFullYear();
        month = date.getUTCMonth() + 1;
      }
      render();
    }

    copy.addEventListener('click', async () => {
      clearTimeout(copyTimer);
      try {
        const {text, message} = summaryText(annual, year, month, core.kst().date);
        if (text) await writeClipboard(text);
        copyLabel.textContent = message || '복사 완료 ✓';
      } catch {
        copyLabel.textContent = '복사 실패';
      }
      copyTimer = setTimeout(() => { copyLabel.textContent = ''; }, 2000);
    });

    yearButton.addEventListener('click', () => {
      firstYear = Math.floor(year / 12) * 12;
      mode = mode === 'years' ? 'days' : 'years';
      render();
    });
    monthButton.addEventListener('click', () => {
      mode = mode === 'months' ? 'days' : 'months';
      render();
    });
    prev.addEventListener('click', () => navigate(-1));
    next.addEventListener('click', () => navigate(1));
    render();

    return {
      update(data, date) {
        if (annual === data && today === date) return;
        const showingToday = year + '-' + pad(month) === today.slice(0, 7);
        annual = data;
        copy.disabled = mode !== 'days';
        today = date;
        if (showingToday && mode === 'days') [year, month] = today.split('-').map(Number);
        if (mode === 'days') renderDays();
      }
    };
  }

  root.WeatherCalendar = {create};
})(window);
