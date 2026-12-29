// 날짜는 모두 'YYYY-MM-DD' 문자열로 다룬다. 문자열 비교가 곧 날짜 비교다.
const pad = n => String(n).padStart(2, '0');
const utc = k => Date.parse(k + 'T00:00Z');

export const key = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const parts = k => k.split('-').map(Number);
export const addDays = (k, n) => new Date(utc(k) + n * 864e5).toISOString().slice(0, 10);
export const weekday = k => (new Date(utc(k)).getUTCDay() + 6) % 7; // 월=0 … 일=6
// 1월 1일이 든 주가 1주차, 한 주는 월요일에 시작한다.
export const weekOfYear = k => {
  const first = k.slice(0, 4) + '-01-01';
  return Math.floor(((utc(k) - utc(first)) / 864e5 + weekday(first)) / 7) + 1;
};
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const localToday = (now = new Date()) => key(now.getFullYear(), now.getMonth() + 1, now.getDate());

export const weekKeys = k => Array.from({ length: 7 }, (_, i) => addDays(k, i - weekday(k)));
export const monthKeys = (y, m) => Array.from({ length: daysInMonth(y, m) }, (_, i) => key(y, m, i + 1));
export const yearKeys = y => Array.from({ length: 12 }, (_, i) => monthKeys(y, i + 1)).flat();
export const addMonths = (y, m, n) => {
  const t = y * 12 + (m - 1) + n;
  return [Math.floor(t / 12), (t % 12) + 1];
};

// on 운동함, off 안 함, open 오늘(아직 기록 전), none 아직 오지 않은 날이거나 기록 시작 전
export function state(done, k, today, start) {
  if (done.has(k)) return 'on';
  if (k === today) return 'open';
  return k > today || k < start ? 'none' : 'off';
}

// 흐지부지 방지법: 이틀 연속 쉬지 않기, 시작하면 최소 이틀 연속 하기.
// rest는 어제까지 연속으로 쉰 날 수, first는 어제가 운동 첫날이었는지.
export function streak(done, today, start) {
  const ago = n => addDays(today, -n);
  let rest = 0;
  while (ago(rest + 1) >= start && !done.has(ago(rest + 1))) rest++;
  return { rest, first: done.has(ago(1)) && !done.has(ago(2)) };
}

// 비율의 분모는 지나간 날. 오늘은 기록했을 때만 넣는다.
export function tally(done, keys, today, start) {
  const states = keys.map(k => state(done, k, today, start));
  const on = states.filter(s => s === 'on').length;
  const past = on + states.filter(s => s === 'off').length;
  return { on, past, rate: past ? Math.round((on / past) * 100) : 0 };
}
