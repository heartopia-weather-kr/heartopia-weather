const assert=require('node:assert/strict');
require('../assets/weather-visual.js');
const V=globalThis.WeatherVisual;
require('../assets/weather-core.js');
const annual=require('../annual-weather.json');
const day=annual.days['2026-12-24'];
assert.equal(day.weather[0].regular,true);
assert.equal(day.weather[0].changed,true);
assert.equal(WeatherCore.calculate(day,0,23).changes,day.changes-1);
const output=V.monthlyShareText(annual,2026,12,'2026-12-27').text;
assert.ok(!output.includes('12월 26일'));
assert.match(output,/〔새벽·오전〕눈/);
assert.match(output,/〔밤〕유성우/);
for(const [before,after,changed] of [
 ['Rainbow 1','Rainbow 2',false],[' Aurora 1 ','aurora 2',true],
 ['Meteor Shower 1','Meteor Shower 3',true],['Moon Rainbow','Rainbow',true],
 ['Moon Rainbow','Moon Rainbow',false],['Sunny',' sunny ',false]
]){
 assert.equal(V.normalize(before)!==V.normalize(after),changed);
}
