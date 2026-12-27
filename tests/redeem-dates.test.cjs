const assert = require('node:assert/strict');
const {test} = require('node:test');
const {mergeCodes} = require('../assets/redeem-ui.js');

const auto = Object.freeze({code:'Bonus77', rewards:'auto', type:'normal',
  expiresAt:'2027-01-15T00:00:00Z', postedAt:'2026-12-01T00:00:00Z'});
const manual = Object.freeze({code:' BONUS77 ', type:'special', rewards:'manual',
  expiresAt:null, postedAt:'2026-12-02T00:00:00Z'});

test('merge duplicates once and fill only missing expiry', () => {
  assert.deepEqual(mergeCodes([auto], [manual]), [
    {...manual, code:'BONUS77', expiresAt:auto.expiresAt}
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
