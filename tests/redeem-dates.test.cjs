const assert = require('node:assert/strict');
const {test} = require('node:test');
const {mergeCodes} = require('../assets/redeem-ui.js');

const auto = Object.freeze({code:'Bonus77', rewards:'auto', type:'normal',
  expiresAt:'2027-01-15T00:00:00Z', postedAt:'2026-12-01T00:00:00Z'});
const manual = Object.freeze({code:' BONUS77 ', type:'special', rewards:'manual',
  expiresAt:null, postedAt:'2026-12-02T00:00:00Z'});

test('merge duplicates once and fill only missing expiry', () => {
  assert.deepEqual(mergeCodes([auto], [manual]), [
    {...manual, registeredAt:new Date(auto.postedAt).toISOString(), code:'BONUS77', expiresAt:auto.expiresAt}
  ]);
});
test('keep manual expiry and fill missing post date independently', () => {
  const expiry = '2027-02-15T00:00:00Z';
  const [item] = mergeCodes([auto], [{...manual, expiresAt:expiry, postedAt:null}]);
  assert.equal(item.expiresAt, expiry);
  assert.equal(item.postedAt, auto.postedAt);
});
test('no expiry inferred from another code or posting date', () => {
  const items = mergeCodes([auto], [{code:'Other77', postedAt:auto.postedAt}]);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], auto);
  assert.equal(items[1].expiresAt, null);
  assert.equal(mergeCodes([], [manual])[0].expiresAt, null);
  assert.equal(mergeCodes([{code:auto.code}], [manual])[0].expiresAt, null);
});
test('blank date inputs behave like missing dates', () => {
  const [item] = mergeCodes([auto], [{...manual, expiresAt:' ', postedAt:''}]);
  assert.equal(item.expiresAt, auto.expiresAt);
  assert.equal(item.postedAt, auto.postedAt);
});

const {activeOrder, isNewCode, byExpiry} = require('../assets/redeem-ui.js');
test('NEW for exactly 24 hours, expiry descending after NEW, unknown last', () => {
  const now=Date.parse('2026-12-27T00:00:00Z');
  const stamp=age=>new Date(now-age).toISOString();
  const codes=[
    {code:'SOON1',expiresAt:'2027-01-01',registeredAt:stamp(86400000)},
    {code:'LATER',expiresAt:'2027-02-06'},
    {code:'FRESH',expiresAt:'2026-12-28',registeredAt:stamp(86399999)},
    {code:'NODATE'},
    {code:'MIDDLE',expiresAt:'2027-02-01'}
  ];
  assert.ok(isNewCode(codes[2],now));
  assert.ok(!isNewCode(codes[2],now+1));
  assert.ok(!isNewCode(codes[0],now));
  assert.ok(!isNewCode({postedAt:stamp(-100)},now));
  assert.ok(!isNewCode({postedAt:stamp(10),expiresAt:stamp(1)},now));
  const order=cmp=>codes.slice().sort(cmp).map(item=>item.code);
  assert.deepEqual(order(activeOrder(now)),['FRESH','LATER','MIDDLE','SOON1','NODATE']);
  assert.deepEqual(order(activeOrder(now+1)),['LATER','MIDDLE','SOON1','FRESH','NODATE']);
  assert.deepEqual(order(byExpiry),order(activeOrder(now+1)));
});
