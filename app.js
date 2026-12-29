import { addDays, addMonths, key, localToday, monthKeys, parts, state, streak, tally, weekday, weekKeys, weekOfYear, yearKeys } from './stats.js';
import { drawYear, makePdf } from './pdf.js';
import { connect, connected, days, hasPending, record, savedAt, sync } from './sync.js';

const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
const view = document.getElementById('view');
const tabs = document.getElementById('tabs');
const bar = document.getElementById('sync');

let done = days();
let today = localToday();
let tab = 'today';
let unit = 'week';
let at = today; // 통계에서 보고 있는 기간에 들어 있는 날짜
let pick = parts(today)[0];

const start = () => [...done, today].sort()[0]; // 첫 기록일
const data = () => ({ done, today, start: start() });
const count = keys => tally(done, keys, today, start());
const dots = keys => { const s = start(); return keys.map(k => `<i class="${state(done, k, today, s)}"></i>`).join(''); };
const short = k => parts(k).slice(1).join('/');
const spoken = keys => `운동한 날 ${keys.filter(k => done.has(k)).map(k => parts(k).slice(1).join('월 ') + '일').join(', ') || '없음'}`;
const years = () => { const a = parts(start())[0]; return Array.from({ length: parts(today)[0] - a + 1 }, (_, i) => a + i); };

const tenGrid = keys => `<div class="ten" role="img" aria-label="${spoken(keys)}">
  ${[...'0123456789'].map(n => `<b>${n}</b>`).join('')}<i></i>${dots(keys)}</div>`;

// 워드 표처럼 한 줄에 열흘씩, 줄 앞에 첫 날짜를 적는다.
const tenRows = keys => `<div class="tens" role="img" aria-label="${spoken(keys)}">
  ${keys.map((k, i) => i % 10 ? '' : `<b>${short(k)}</b>${dots(keys.slice(i, i + 10))}`).join('')}</div>`;

/* 오늘 */
// 오늘 운동하지 않으면 다짐이 깨지는 날에만 문구를 돌려준다.
function warning() {
  const { rest, first } = streak(done, today, start());
  if (rest === 1) return '어제 쉬었습니다.<br>오늘은 꼭 운동하는 날입니다';
  if (rest > 1) return `${rest}일 연속 쉬었습니다.<br>오늘 꼭 다시 시작하세요`;
  if (first) return '어제 시작했습니다.<br>오늘까지 이틀을 채우세요';
}

function renderToday() {
  const [y, m, d] = parts(today);
  const recent = Array.from({ length: 50 }, (_, i) => addDays(today, i - 49)); // 오늘까지 50일
  view.innerHTML = `<h1>${y}년 ${m}월 ${d}일<br>${DAYS[weekday(today)]}요일 (${weekOfYear(today)}주차)</h1>
    <button class="dish" aria-label="오늘 운동했음"><span></span></button>
    <p class="said" aria-live="polite"></p>
    <section></section>
    <div class="creed">
      <p>❤️ 일관된 하나하나의 주제, 그 주제들을<br>하나하나 해나가는 일관된 하루하루.</p>
      <p>❤️ 흐지부지 방지법 : 운동<br>하루까지 빼 먹는거 용서한다.<br>이틀 연속 빠지는 것은 절대 안된다.<br>운동 실행은 하루만 안되고,<br>무조건 최소 이틀 연속 실행한다.</p>
    </div>`;
  const dish = view.querySelector('.dish');
  const fill = () => {
    const on = done.has(today), n = count(recent).on, warn = !on && warning();
    dish.setAttribute('aria-pressed', on);
    view.querySelector('.said').innerHTML = on
      ? '<strong>오늘 운동했습니다</strong><span>잘못 눌렀으면 밤 12시 전에 다시 누르세요</span>'
      : warn ? `<strong class="warn">${warn}</strong>`
      : '<strong>오늘 운동했나요?</strong><span>운동했으면 밤 12시 전에 점을 누르세요</span>';
    view.querySelector('section').innerHTML =
      `<div class="row"><h2>지난 50일</h2><span>50일 중 ${n}일 운동 (${n * 2}%)</span></div>${tenRows(recent)}`;
  };
  dish.onclick = () => {
    if (rollOver()) return; // 자정이 지났으면 어제 화면에서 누른 것이므로 기록하지 않는다
    record(today, !done.has(today));
    done = days();
    fill();
    save();
  };
  fill();
}

/* 통계 */
const heroOf = keys => {
  const t = count(keys);
  return `<p class="hero"><strong>${t.on}일</strong><span>${t.past ? `지나간 ${t.past}일의 ${t.rate}%` : '아직 지나간 날이 없습니다'}</span></p>`;
};
const line = (label, body, n, now) => `<div class="line${now ? ' now' : ''}"><span>${label}</span>${body}<em>${n}일</em></div>`;

const units = {
  week: {
    name: '일주일',
    move: n => addDays(at, n * 7),
    keys: weekKeys,
    title: k => { const w = weekKeys(k); const y = parts(w[0])[0]; return `${y === parts(today)[0] ? '' : `${y}년 `}${short(w[0])}~${short(w[6])}`; },
    body() {
      const keys = weekKeys(at);
      const past = [-4, -3, -2, -1, 0].map(n => weekKeys(addDays(at, n * 7))).filter(w => w[6] >= start());
      return `<div class="week" role="img" aria-label="${spoken(keys)}">${dots(keys)}${DAYS.map(d => `<b>${d}</b>`).join('')}</div>
        <section class="compare"><h2>지난 5주 비교</h2>
        ${past.map((w, i) => line(`${short(w[0])}~`, `<div class="week">${dots(w)}</div>`, count(w).on, i === past.length - 1)).join('')}</section>`;
    },
  },
  month: {
    name: '한 달',
    move: n => { const [y, m] = parts(at); return key(...addMonths(y, m, n), 1); },
    keys: k => monthKeys(...parts(k).slice(0, 2)),
    title: k => { const [y, m] = parts(k); return `${y}년 ${m}월`; },
    body() {
      const [y, m] = parts(at);
      const past = [-5, -4, -3, -2, -1, 0].map(n => addMonths(y, m, n)).filter(([a, b]) => monthKeys(a, b).at(-1) >= start());
      const row = ([a, b], i) => {
        const { on, past: gone } = count(monthKeys(a, b));
        const fill = monthKeys(a, b).map((_, j) => `<i class="${j < on ? 'on' : j < gone ? 'off' : 'none'}"></i>`).join('');
        return line(`${b}월`, `<div class="days">${fill}</div>`, on, i === past.length - 1);
      };
      return `${tenGrid(monthKeys(y, m))}
        <section class="compare"><h2>지난 6개월 비교</h2>${past.map(row).join('')}</section>`;
    },
  },
  year: {
    name: '일 년',
    move: n => key(parts(at)[0] + n, 1, 1),
    keys: k => yearKeys(parts(k)[0]),
    title: k => `${parts(k)[0]}년`,
    body() {
      const y = parts(at)[0];
      const ticks = Array.from({ length: 31 }, (_, i) => `<b>${[1, 10, 20, 30].includes(i + 1) ? i + 1 : ''}</b>`).join('');
      const months = Array.from({ length: 12 }, (_, i) => monthKeys(y, i + 1));
      const all = years();
      return `<div class="year"><div class="line ticks"><span></span><div class="days">${ticks}</div><em></em></div>
        ${months.map((k, i) => line(`${i + 1}월`, `<div class="days" role="img" aria-label="${spoken(k)}">${dots(k)}</div>`, count(k).on)).join('')}</div>
        <section class="compare"><h2>매년 비교</h2>
        ${all.map(a => { const n = count(yearKeys(a)).on; return line(`${a}년`, `<div class="track"><div class="bar" style="width:${n / 3.66}%"></div></div>`, n, a === y); }).join('')}</section>`;
    },
  },
};

function renderStats() {
  const u = units[unit];
  const arrow = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  view.innerHTML = `<div class="seg">${Object.entries(units).map(([id, x]) => `<button data-unit="${id}" aria-pressed="${id === unit}">${x.name}</button>`).join('')}</div>
    <div class="period">
      <button data-move="-1" aria-label="이전" ${u.keys(at)[0] <= start() ? 'disabled' : ''}>${arrow('M15 5l-7 7 7 7')}</button>
      <h1>${u.title(at)}</h1>
      <button data-move="1" aria-label="다음" ${u.keys(at).at(-1) >= today ? 'disabled' : ''}>${arrow('M9 5l7 7-7 7')}</button>
    </div>
    ${heroOf(u.keys(at))}${u.body()}
    <p class="key"><span><i class="on"></i>운동한 날</span><span><i class="off"></i>하지 않은 날</span><span><i class="open"></i>오늘, 기록 전</span></p>
    <div class="creed">
      <p>향기나는 남자가 되자</p>
      <p>살아라~ 오늘이 마지막 날인 것처럼.</p>
      <p>오늘 기회를 놓친 것이 무엇일까?<br>고민하고 왜 일까를 생각해서 정리</p>
      <p>쌓아놓지 말아라~</p>
    </div>`;
  view.querySelectorAll('[data-unit]').forEach(b => b.onclick = () => { unit = b.dataset.unit; at = today; renderStats(); });
  view.querySelectorAll('[data-move]').forEach(b => b.onclick = () => { at = u.move(+b.dataset.move); renderStats(); });
}

/* 출력 */
function renderPrint() {
  const all = years(), whole = pick === 'all';
  const options = [...all].reverse().map(y => [y, `${y}년`]).concat([['all', '전체']]);
  view.innerHTML = `<h1>A4 PDF로 저장</h1>
    <div class="pick">${options.map(([v, t]) => `<button data-pick="${v}" aria-pressed="${v === pick}">${t}</button>`).join('')}</div>
    <canvas class="sheet" role="img" aria-label="PDF 미리보기"></canvas>
    <button class="save">PDF 저장</button><p class="note" aria-live="polite">A4 ${whole ? all.length : 1}쪽</p>
    <section class="vault"><h2>기록 보관</h2><p>${savedText()}</p><button class="plain">접속 키 바꾸기</button></section>`;
  view.querySelector('.plain').onclick = renderConnect;
  drawYear(view.querySelector('canvas'), whole ? all.at(-1) : pick, data());
  view.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { pick = b.dataset.pick === 'all' ? 'all' : +b.dataset.pick; renderPrint(); });
  const save = view.querySelector('.save'), note = view.querySelector('.note');
  save.onclick = async () => {
    save.disabled = true;
    note.textContent = 'PDF를 만들고 있습니다';
    const blob = await makePdf(whole ? all : [pick], data());
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `everyday-dot_${whole ? `${all[0]}-${all.at(-1)}` : pick}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    save.disabled = false;
    note.textContent = `${a.download} 파일로 저장했습니다`;
  };
}

/* 깃허브 연결 */
const KEY_PAGE = 'https://github.com/settings/personal-access-tokens/new?name=Everyday+dot&description=Everyday+dot+records&expires_in=366&contents=write';
const PROBLEM = {
  offline: '인터넷에 연결되지 않았습니다. 연결을 확인하고 다시 누르세요.',
  server: '깃허브가 응답하지 않습니다. 잠시 뒤에 다시 누르세요.',
  conflict: '깃허브가 응답하지 않습니다. 잠시 뒤에 다시 누르세요.',
  key: '맞지 않는 키입니다. 새로 만든 키를 빠짐없이 복사했는지 확인하세요.',
  denied: '이 키로는 기록 저장소를 열 수 없습니다. 2번에서 everyday-dot-data를 골랐는지 확인하세요.',
  broken: '저장소의 기록 파일을 읽을 수 없습니다. 기록을 지키려고 연결을 멈췄습니다.',
};

function renderConnect() {
  bar.hidden = true;
  tabs.hidden = !connected();
  view.className = 'connect';
  view.innerHTML = `<h1>${connected() ? '접속 키 바꾸기' : '기록 불러오기'}</h1>
    <p>깃허브 접속 키를 넣으면 지금까지의 운동 기록을 불러오고, 앞으로의 기록도 자동으로 저장합니다.</p>
    <ol>
      <li>깃허브에서 키를 만듭니다.<a class="plain" href="${KEY_PAGE}" target="_blank" rel="noopener">키 만들기 화면 열기</a></li>
      <li>Repository access에서 <b>Only select repositories</b>를 고르고 <b>everyday-dot-data</b>를 선택합니다.</li>
      <li>맨 아래 <b>Generate token</b>을 누르고, 나온 키를 복사합니다.</li>
      <li>키를 아래에 붙여 넣습니다.</li>
    </ol>
    <form><input type="password" aria-label="깃허브 접속 키" placeholder="github_pat_…" autocomplete="off" autocapitalize="off" spellcheck="false">
      <button class="save">연결</button><p class="note" aria-live="polite"></p></form>`;
  const input = view.querySelector('input'), button = view.querySelector('.save'), note = view.querySelector('.note');
  view.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const key = input.value.trim();
    if (!/^github_pat_\w+$/.test(key)) { note.textContent = 'github_pat_으로 시작하는 키를 붙여 넣으세요.'; return; }
    button.disabled = true;
    note.textContent = '기록을 불러오고 있습니다';
    const { error } = await connect(key);
    button.disabled = false;
    if (error) { note.textContent = PROBLEM[error]; return; }
    navigator.storage?.persist?.();
    done = days();
    tab = 'today';
    render();
    say(`기록 ${done.size}일을 불러왔습니다`);
  };
}

const savedText = () => {
  const t = new Date(savedAt());
  const at = `${t.getMonth() + 1}월 ${t.getDate()}일 ${t.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}`;
  return hasPending() ? `아직 올리지 못한 기록이 있습니다. 마지막 저장은 ${at}입니다.` : `${at}에 깃허브와 맞췄습니다.`;
};

let hush;
function say(text, { stay = false, rekey = false } = {}) {
  clearTimeout(hush);
  bar.innerHTML = `<span>${text}</span>${rekey ? '<button>새 키 넣기</button>' : ''}`;
  bar.hidden = false;
  if (rekey) bar.querySelector('button').onclick = renderConnect;
  if (!stay) hush = setTimeout(() => { bar.hidden = true; }, 2500);
}

async function save() {
  const { pushed, error } = await sync();
  if (!tabs.hidden && view.className !== 'connect') {
    const now = days();
    const changed = now.size !== done.size || [...now].some(d => !done.has(d));
    done = now;
    if (changed) render();
  }
  if (pushed) say('깃허브에 저장했습니다');
  else if (error === 'key') say('접속 키가 만료되었습니다', { stay: true, rekey: true });
  else if (error === 'denied') say('기록 저장소를 열 수 없습니다', { stay: true, rekey: true });
  else if (error === 'broken') say('저장소의 기록 파일을 읽을 수 없어 저장을 멈췄습니다', { stay: true });
  else if (error && hasPending()) say('휴대폰에 저장했습니다. 인터넷이 연결되면 깃허브에 올립니다');
  else if (!error) bar.hidden = true;
}

/* 공통 */
const screens = { today: renderToday, stats: renderStats, print: renderPrint };
function render() {
  tabs.hidden = false;
  tabs.querySelectorAll('button').forEach(b => b.toggleAttribute('aria-current', b.dataset.tab === tab));
  view.className = tab;
  screens[tab]();
  scrollTo(0, 0);
}
function rollOver() {
  if (localToday() === today) return false;
  today = at = localToday();
  render();
  return true;
}
tabs.querySelectorAll('button').forEach(b => b.onclick = () => { tab = b.dataset.tab; at = today; render(); });
// 앱을 다시 열거나 인터넷이 돌아오면 날짜를 확인하고 깃허브와 맞춘다.
function wake() {
  if (document.hidden || !connected() || view.className === 'connect') return;
  rollOver();
  save();
}
document.addEventListener('visibilitychange', wake);
addEventListener('online', wake);
if (location.hostname !== 'localhost') navigator.serviceWorker?.register('sw.js'); // 개발 중에는 고친 파일이 바로 보이게 둔다

if (connected()) { render(); save(); } else renderConnect();
