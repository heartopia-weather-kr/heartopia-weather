/* Display-only comparison. Never use this for change counts or calculator results. */
(function (root) {
  'use strict';
  function normalize(weather) {
    const value=weather.trim().toLowerCase();
    // Same special/variant comparison as weather.py, without forced six-hour changes.
    return /^rainbow(?:\s+\d+)?$/.test(value)?'rainbow':value;
  }
  function actualChange(days,gameDate,hour) {
    const day=days.find(item=>item.startDate===gameDate);
    if(!day || !Number.isInteger(hour) || hour<0 || hour>23)return false;
    const index=hour, row=day.weather[index];
    let previous=day.weather[index-1];
    if(index===0){
      const date=new Date(gameDate+'T00:00:00Z');date.setUTCDate(date.getUTCDate()-1);
      previous=days.find(item=>item.startDate===date.toISOString().slice(0,10))?.weather[23];
    }
    return Boolean(row && previous && row.weather!=='Unknown' && previous.weather!=='Unknown' && normalize(row.weather)!==normalize(previous.weather));
  }
  function shareText(day, startHour = 0) {
    if(!Number.isInteger(startHour) || startHour<0 || startHour>23) throw new RangeError('시작 시간이 올바르지 않습니다.');
    if(!day || !/^\d{4}-\d{2}-\d{2}$/.test(day.startDate) || !Array.isArray(day.weather) || day.weather.length!==24) throw new Error('완전한 하루 예보가 필요합니다.');
    const date=new Date(day.startDate+'T12:00:00+09:00');
    if(Number.isNaN(date.getTime()))throw new Error('예보 날짜가 올바르지 않습니다.');
    const weekday=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',weekday:'short'}).format(date);
    const heading=`📅 ${date.getUTCMonth()+1}월 ${date.getUTCDate()}일 (${weekday}) 두근두근타운 날씨`;
    const entries=[];
    day.weather.forEach((row,index)=>{
      const hour=index, time=String(hour).padStart(2,'0')+':00';
      if(!row || row.time!==time || typeof row.weather!=='string' || !row.weather.trim() || (row.weather!=='Unknown' && !root.WeatherCore.entry(row.weather)))throw new Error('시간별 예보 형식이 올바르지 않습니다.');
      if(hour<startHour)return;
      const regular=hour%6===0;
      const changed=index>0 && row.weather!=='Unknown' && day.weather[index-1].weather!=='Unknown' && normalize(row.weather)!==normalize(day.weather[index-1].weather);
      if(hour===startHour || regular || changed){
        const label=root.WeatherCore.name(row);
        entries.push(`${time} ${label}${regular?' [정기]':''}`);
      }
    });
    return heading+'\n\n'+entries.join('\n');
  }
  function monthlyShareText(annual, year, month, fromDate) {
    const prefix = year + '-' + String(month).padStart(2, '0') + '-';
    if (fromDate && prefix.slice(0, 7) < fromDate.slice(0, 7)) return {text:'', message:'지난 달이에요'};
    const periods = ['새벽', '오전', '오후', '밤'];
    const lines = [];
    let hasForecast = false;
    const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (let day = 1; day <= count; day++) {
      const date = prefix + String(day).padStart(2, '0');
      if (fromDate && date < fromDate) continue;
      const periodsByLabel = new Map();
      const rows = annual?.days[date]?.weather ?? [];
      for (const [hour, row] of rows.entries()) {
        if (row.weather === 'Unknown') continue;
        hasForecast = true;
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
    if (!hasForecast) return {text:'', message:'예보 없음'};
    if (!lines.length) return {text:'', message:'비·눈·특수 날씨 없음'};
    return {text:[year + '년 ' + month + '월 날씨 요약', ...lines].join('\n')};
  }
  root.WeatherVisual={normalize,actualChange,shareText,monthlyShareText};
})(typeof window==='undefined'?globalThis:window);
