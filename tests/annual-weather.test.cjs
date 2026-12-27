const assert=require('node:assert/strict');
const release=require('../annual-weather.json');
const annual={...release,days:Object.fromEntries(Object.entries(release.days).filter(([key])=>key.startsWith('2026-')))};
require('../assets/weather-core.js');
require('../assets/weather-visual.js');
const C=WeatherCore;
assert.equal(C.validateAnnual(annual),annual);
assert.throws(()=>C.validateAnnual({...annual,unknownWeather:[]}),/24시간/);
const build=iso=>C.annualWindow(annual,C.kst(new Date(iso)).date);

for(const [before,after] of [['2026-11-25','2026-11-26'],['2026-11-30','2026-12-01'],['2026-12-31','2027-01-01']]){
  const old=build(before+'T14:59:00Z');
  const next=build(before+'T15:00:00Z');
  assert.equal(old.days[0].startDate,before);
  assert.equal(old.days[1].startDate,after);
  assert.equal(next.days[0].startDate,after);
  assert.equal(next.days.length,9);
  assert.equal(next.basisDate,old.basisDate);
  assert.deepEqual(next.days[0],old.days[1]);
}
const future=build('2026-12-31T15:00:00Z').days[0];
assert.equal(future.changeRate,null);
assert.ok(future.weather.every(row=>C.name(row)==='?'&&row.mark==='?'));
assert.throws(()=>C.calculate(future,0,1),/데이터/);
assert.equal(WeatherVisual.shareText(future),'');
const days={...annual.days};
delete days['2026-11-26'];
assert.equal(C.annualWindow({...annual,days},'2026-11-26').days[0].changeRate,null);
assert.throws(()=>C.annualWindow({...annual,days:{'2026-11-26':days['2026-11-27']}},'2026-11-26'),/날짜/);
assert.throws(()=>C.annualWindow({...annual,basisDate:'2026-02-30'},'2026-11-26'),/연간/);

const source = structuredClone(release);
C.validateAnnual(release);
assert.deepEqual(release,source,'validation must not rewrite the forecast');
let intervals=0;
for(const [key,day] of Object.entries(release.days)){
  const groups=[0,0,0,0];
  for(const [hour,row] of day.weather.entries()){
    const known=row.weather!=='Unknown';
    if(known)assert.ok(C.entry(row.weather),key);
    const regular=known && hour%6===0;
    const previous=day.weather[hour-1];
    const comparable=known && (regular || previous?.weather!=='Unknown');
    const expected=comparable && (regular || WeatherVisual.normalize(previous.weather)!==WeatherVisual.normalize(row.weather));
    assert.equal(row.regular,regular,key+' '+hour);
    assert.equal(row.changed,expected,key+' '+hour);
    assert.equal(row.mark,comparable?(expected?'⭕':'❌'):'?',key);
    groups[Math.floor(hour/6)]+=Number(expected);
  }
  assert.equal(day.changes,groups.reduce((a,b)=>a+b,0),key);
  if(day.weather.some(r=>r.mark==='?')){assert.equal(day.changeRate,null);continue;}
  const rate=Math.round(day.changes*1000/24)/10;
  assert.equal(day.changeRate,rate,key);
  assert.equal(day.status,rate<=25?'🟢 안정적':rate<=50?'🟡 보통':rate<=75?'🟠 변화 많음':'🔴 매우 잦음',key);
  for(let start=0;start<23;start++){
    let count=0;
    for(let end=start+1;end<24;end++){
      count+=Number(day.weather[end].changed);
      const result=C.calculate(day,start,end);
      assert.equal(result.changes,count,key);
      assert.equal(result.rate,(count*100/(end-start)).toFixed(1),key);
      intervals++;
    }
  }
  assert.match(WeatherVisual.shareText(day),/00:00 .+ \[정기\]/);
}
console.log('PASS: intervals checked',intervals);
