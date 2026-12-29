import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addMonths, daysInMonth, localToday, state, streak, tally, weekday, weekKeys, weekOfYear, yearKeys } from './stats.js';

const done = new Set(['2024-01-01', '2024-02-29', '2024-03-02']);

test('날짜 계산', () => {
  assert.equal(addDays('2024-02-28', 2), '2024-03-01');
  assert.equal(weekday('2026-12-29'), 1); // 화요일
  assert.deepEqual([weekKeys('2027-01-03')[0], weekKeys('2027-01-03')[6]], ['2026-12-28', '2027-01-03']);
  assert.deepEqual(['2026-01-01', '2026-01-04', '2026-01-05', '2026-12-27', '2026-12-29', '2027-01-01', '2027-01-04'].map(weekOfYear), [1, 1, 2, 52, 53, 1, 2]);
  assert.deepEqual([daysInMonth(2024, 2), daysInMonth(2026, 2)], [29, 28]);
  assert.deepEqual(addMonths(2026, 2, -5), [2025, 9]);
  assert.deepEqual(addMonths(2026, 12, 1), [2027, 1]);
  assert.equal(yearKeys(2024).length, 366);
  assert.equal(localToday(new Date(2026, 11, 29, 23, 59)), '2026-12-29');
  assert.equal(localToday(new Date(2026, 11, 30, 0, 0)), '2026-12-30');
});

test('오늘은 기록했을 때만 비율에 들어간다', () => {
  const keys = ['2024-02-29', '2024-03-01', '2024-03-02', '2024-03-03', '2024-03-04'];
  assert.equal(state(done, '2024-03-03', '2024-03-03', '2024-01-01'), 'open');
  assert.equal(state(done, '2024-03-04', '2024-03-03', '2024-01-01'), 'none');
  assert.equal(state(done, '2023-12-31', '2024-03-03', '2024-01-01'), 'none');
  assert.deepEqual(tally(done, keys, '2024-03-03', '2024-01-01'), { on: 2, past: 3, rate: 67 });
  assert.deepEqual(tally(done, keys, '2024-03-02', '2024-01-01'), { on: 2, past: 3, rate: 67 });
});

test('다짐이 깨질 위험이 있는 날', () => {
  const on = (...d) => new Set(d.map(x => `2026-12-${x}`));
  const s = d => streak(d, '2026-12-29', '2026-12-20');
  assert.deepEqual(s(on(20, 26, 27)), { rest: 1, first: false }); // 어제 쉼
  assert.deepEqual(s(on(20, 25, 26)), { rest: 2, first: false }); // 이틀째 쉼
  assert.deepEqual(s(on(20, 26, 28)), { rest: 0, first: true }); // 어제가 첫날
  assert.deepEqual(s(on(20, 27, 28)), { rest: 0, first: false }); // 이어 가는 중
  assert.deepEqual(streak(new Set(), '2026-12-29', '2026-12-29'), { rest: 0, first: false }); // 기록 없음
});
