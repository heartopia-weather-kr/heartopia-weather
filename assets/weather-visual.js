// Display and share the change decisions stored in the annual forecast.
(function (root) {
  'use strict';
  function normalize(weather) {
    const value=weather.trim().toLowerCase();
    return /^rainbow(?:\s+\d+)?$/.test(value)?'rainbow':value;
  }
  function shareText(day, startHour = 0) {
    if(!Number.isInteger(startHour) || startHour<0 || startHour>23) throw new RangeError('시작 시간이 올바르지 않습니다.');
    if(!day || !/^\d{4}-\d{2}-\d{2}$/.test(day.startDate) || !Array.isArray(day.weather) || day.weather.length!==24) throw new Error('완전한 하루 예보가 필요합니다.');
    const date=new Date(day.startDate+'T12:00:00+09:00');
    if(Number.isNaN(date.getTime()))throw new Error('예보 날짜가 올바르지 않습니다.');
    const weekday=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',weekday:'short'}).format(date);
    const heading=`📅 ${date.getUTCMonth()+1}월 ${date.getUTCDate()}일 (${weekday}) 두근두근타운 날씨${day.provisional ? ' (예정)' : ''}`;
    const entries=[];
    day.weather.forEach((row,index)=>{
      const hour=index, time=String(hour).padStart(2,'0')+':00';
      if(!row || row.time!==time || typeof row.weather!=='string' || !row.weather.trim() || (row.weather!=='Unknown' && !root.WeatherCore.entry(row.weather)))throw new Error('시간별 예보 형식이 올바르지 않습니다.');
      if(hour<startHour)return;
      if(row.weather==='Unknown'){
        if(hour===startHour || day.weather[index-1]?.weather!=='Unknown') entries.push(time+' ? (대기)');
        return;
      }
      if(hour===startHour || row.changed || row.mark==='?'){
        const label=root.WeatherCore.name(row);
        entries.push(`${time} ${label}${row.regular?' [정기]':''}`);
      }
    });
    if(day.weather.slice(startHour).every(row=>row.weather==='Unknown'))return '';
    return heading+'\n\n'+entries.join('\n');
  }
  function monthlyShareText(annual, year, month, fromDate) {
    const prefix = year + '-' + String(month).padStart(2, '0') + '-';
    if (fromDate && prefix.slice(0, 7) < fromDate.slice(0, 7)) return {text:'', message:'지난 달이에요'};
    const periods = ['새벽', '오전', '오후', '밤'];
    const lines = [];
    let hasForecast = false;
    let hasProvisional = false;
    let hasNonProvisional = false;
    const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (let day = 1; day <= count; day++) {
      const date = prefix + String(day).padStart(2, '0');
      if (fromDate && date < fromDate) continue;
      const periodsByLabel = new Map();
      const forecast = annual?.days[date];
      const rows = forecast?.weather ?? [];
      for (const [hour, row] of rows.entries()) {
        if (row.weather === 'Unknown') continue;
        hasForecast = true;
        if (forecast.provisional) hasProvisional = true;
        else hasNonProvisional = true;
        const kind = normalize(row.weather);
        let label;
        if (/^(sunshower|(?:light |moderate |heavy |moon )?rain)$/.test(kind)) {
          label = '비';
        } else if (/^(?:(?:light|moderate|heavy) )?snow$/.test(kind)) {
          label = '눈';
        } else if (root.WeatherCore.special(row)) {
          label = /^aurora(?: [123])?$/.test(kind) ? '오로라' : root.WeatherCore.name(row);
        }
        if (!label) continue;
        if (!periodsByLabel.has(label)) periodsByLabel.set(label, new Set());
        periodsByLabel.get(label).add(periods[Math.floor(hour / 6)]);
      }
      if (periodsByLabel.size) {
        const summary = Array.from(periodsByLabel, ([label, matchingPeriods]) => '〔' + [...matchingPeriods].join('·') + '〕' + label);
        lines.push(month + '월 ' + day + '일  |  ' + summary.join('  ·  '));
      }
    }
    if (!hasForecast) return {text:'', message:'예보 대기 중'};
    if (!lines.length) return {text:'', message:'비·눈·특수 날씨 없음'};
    const suffix = hasProvisional ? (hasNonProvisional ? ' (예정 날씨 포함)' : ' (예정 날씨)') : '';
    return {text:[year + '년 ' + month + '월 날씨 요약' + suffix, ...lines].join('\n')};
  }
  root.WeatherVisual={normalize,shareText,monthlyShareText};
})(typeof window==='undefined'?globalThis:window);
