const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const history = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../History.js'), 'utf8'), history);
const parse = rows => history.parse(JSON.stringify({type: 'a(udu)', data: [rows]}));
const plain = value => JSON.parse(JSON.stringify(value));
assert.deepEqual(plain(parse([[300, 70, 2], [100, 90, 1]])).map(p => p.time), [100, 300]);
assert.equal(parse([[0, 20, 2], [100, -1, 2], [100, 101, 2], [100, 80, 99], ['100', 80, 2], [100, 80, 1.5], null]).length, 0);
assert.throws(() => history.parse('broken'));
assert.throws(() => history.parse('{}'));
assert.deepEqual(plain(parse([])), []);
const points = parse([[100, 90, 2], [200, 0, 0], [300, 70, 2]]);
const groups = history.segments(points, 50, 400);
assert.deepEqual(plain(groups).map(g => g.length), [1, 1]);
assert.equal(history.segments(points, 250, 400).length, 1);
assert.equal(history.nearest(groups, 280).time, 300);
assert.equal(history.nearest([], 200), null);
assert.equal(history.stateLabel(1), 'Charging');
assert.equal(history.stateLabel(2), 'Discharging');
const rate = rows => history.parse(JSON.stringify({type: 'a(udu)', data: [rows]}), 'rate');
assert.equal(rate([[100, 125, 2], [130, -1, 2]]).length, 1);
const watts = rate([[100, 8, 2], [130, 12, 2], [160, 40, 1], [190, 9, 2], [500, 7, 2], [530, 0, 0], [560, 6, 2]]);
const powerGroups = history.powerSegments(watts, 0, 600);
assert.deepEqual(plain(powerGroups).map(g => g.map(p => p.time)), [[100, 130], [190], [500], [560]]);
assert.equal(history.powerCeiling(powerGroups), 15);
assert.equal(history.powerCeiling([]), 15);
assert.deepEqual(plain(history.powerOutliers(powerGroups, 15)), { count: 0, max: 0 });
// Cluster around ~5 W with a couple 40 W spikes stays on the fixed 15 W ceiling and reports outliers.
const spikedCluster = history.powerSegments(rate([
  [100, 4.2, 2], [160, 5.1, 2], [220, 4.8, 2], [280, 5.5, 2], [340, 6.0, 2],
  [400, 38.5, 2], [460, 5.2, 2], [520, 4.9, 2], [580, 41.2, 2], [640, 5.4, 2]
]), 0, 700, 60);
const spikedCeiling = history.powerCeiling(spikedCluster);
assert.equal(spikedCeiling, 15);
assert.deepEqual(plain(history.powerOutliers(spikedCluster, spikedCeiling)), { count: 2, max: 41.2 });
// Moderate bursts (9-11 W) alongside ~5 W stay inside 15 W while 40 W spikes are still clipped.
const burstyCluster = history.powerSegments(rate([
  [100, 4.5, 2], [160, 5.0, 2], [220, 5.2, 2], [280, 5.8, 2], [340, 6.1, 2],
  [400, 9.5, 2], [460, 11.0, 2], [520, 5.4, 2], [580, 40.0, 2], [640, 4.8, 2]
]), 0, 700, 60);
const burstyCeiling = history.powerCeiling(burstyCluster);
assert.equal(burstyCeiling, 15);
assert.deepEqual(plain(history.powerOutliers(burstyCluster, burstyCeiling)), { count: 1, max: 40 });
// Heavy workloads also stay pinned to the fixed 15 W ceiling and report all readings above 15 W as spikes.
const heavyLoad = history.powerSegments(rate([
  [100, 26, 2], [160, 28, 2], [220, 30, 2], [280, 32, 2], [340, 35, 2]
]), 0, 400, 60);
assert.equal(history.powerCeiling(heavyLoad), 15);
assert.deepEqual(plain(history.powerOutliers(heavyLoad, 15)), { count: 5, max: 35 });
// Zero readings with a single spike still stay at the fixed 15 W ceiling.
const zeroWithSpike = history.powerSegments(rate([
  [100, 0, 2], [160, 0, 2], [220, 0, 2], [280, 0, 2], [340, 40, 2]
]), 0, 400, 60);
assert.equal(history.powerCeiling(zeroWithSpike), 15);
assert.deepEqual(plain(history.powerOutliers(zeroWithSpike, 15)), { count: 1, max: 40 });
assert.equal(history.nearPower(powerGroups, 310), null);
assert.equal(history.nearPower(powerGroups, 128).value, 12);
assert.deepEqual(plain(history.powerSegments(rate([[100, 25, 1]]), 0, 200)), []);
assert.deepEqual(plain(history.powerSegments(rate([[100, 8, 2, false], [400, 10, 2, true]]), 0, 600, 300)).map(g => g.length), [1, 1]);
for (const interval of [300, 1800]) {
  const start = 100;
  const samples = rate([[start, 8, 2], [start + interval, 12, 2],
    [start + 2 * interval, 30, 1], [start + 3 * interval, 9, 2],
    [start + 6 * interval, 7, 2], [start + 7 * interval, 0, 0],
    [start + 8 * interval, 6, 2]]);
  const groups = history.powerSegments(samples, 0, start + 9 * interval, interval);
  assert.deepEqual(plain(groups).map(g => g.length), [2, 1, 1, 1]);
  assert.equal(history.nearPower(groups, start + interval / 2, interval).value, 8);
  assert.equal(history.nearPower(groups, start + 4.5 * interval, interval), null);
}
console.log('Battery history parsing, all-range gaps and hover selection passed.');
