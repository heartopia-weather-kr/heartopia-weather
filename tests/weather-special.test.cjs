const test = require('node:test');
const assert = require('node:assert/strict');
require('../assets/weather-core.js');
require('../assets/weather-special.js');
const {collect, shareText} = globalThis.SpecialWeather;
const forecast = (...slots) => ({weather:slots.map(weather => ({weather}))});
const annual = {days:{
  '2027-01-01': forecast('Meteor Shower 3', 'Meteor Shower 1', 'Unknown', 'Moon Rainbow', 'Rainbow'),
  '2026-12-31': forecast(...Array(18).fill('Sunny'), 'Meteor Shower 1', 'Meteor Shower 2',
    'Snow', 'Meteor Shower 3', 'Meteor Shower 3', 'Meteor Shower 2')
}};
const now = WeatherCore.kst(new Date('2026-12-31T10:45:00Z'));
test('KST current hour, gaps, midnight and numbered variants', () => {
  assert.equal(shareText(collect(annual, now)),
    '2026.12.31 (목) 유성우 19:00~20:00 · 유성우 21:00~24:00\n' +
    '2027.01.01 (금) 유성우 00:00~02:00 · 달 무지개 03:00~04:00 · 무지개 04:00~05:00');
});
test('only exact filtered results are copied, with no inferred dates', () => {
  assert.equal(shareText(collect(annual, now, '무지개')), '2027.01.01 (금) 무지개 04:00~05:00');
  assert.deepEqual(collect(annual, now, '오로라'), []);
  assert.deepEqual(collect(annual, {date:'2027-01-02', hour:0}), []);
  assert.equal(shareText(collect(annual, {date:'2027-01-01',hour:1}, '유성우')), '2027.01.01 (금) 유성우 01:00~02:00');
});
