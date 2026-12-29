// 원본은 비공개 저장소의 records.json(운동한 날짜 목록)이다.
// 휴대폰에는 그 사본과, 아직 올리지 못한 변경(pending)만 둔다.
const FILE = 'https://api.github.com/repos/jaeho7788/everyday-dot-data/contents/records.json';
const DAYS = 'everyday-dot', PENDING = 'everyday-dot.pending', KEY = 'everyday-dot.key', SAVED = 'everyday-dot.saved';

const read = (k, fallback) => JSON.parse(localStorage.getItem(k)) ?? fallback;
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

export const days = () => new Set(read(DAYS, []));
export const connected = () => !!read(KEY);
export const savedAt = () => read(SAVED);
export const hasPending = () => Object.keys(read(PENDING, {})).length > 0;

// code: offline 연결 안 됨, server 깃허브 오류, key 키가 틀리거나 만료됨,
//       denied 저장소를 열 수 없음, conflict 다른 기기가 먼저 저장함, broken 기록 파일이 깨짐
class SyncError extends Error {
  constructor(code) { super(code); this.code = code; }
}

async function call(key, init) {
  let r;
  try {
    r = await fetch(FILE, {
      ...init,
      cache: 'no-store',
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    });
  } catch {
    throw new SyncError('offline');
  }
  if (r.ok) return r.json();
  throw new SyncError({ 401: 'key', 403: 'denied', 404: 'denied', 409: 'conflict', 422: 'conflict' }[r.status] ?? 'server');
}

async function pull(key) {
  const { sha, content } = await call(key);
  let list;
  try { list = JSON.parse(atob(content)); } catch { throw new SyncError('broken'); }
  if (!Array.isArray(list) || !list.every(d => /^\d{4}-\d{2}-\d{2}$/.test(d))) throw new SyncError('broken');
  return { sha, set: new Set(list) };
}

const push = (key, sha, set, message) => call(key, {
  method: 'PUT',
  body: JSON.stringify({ message, sha, content: btoa(`[\n${[...set].sort().map(d => `"${d}"`).join(',\n')}\n]\n`) }),
});

const apply = (set, changes) => Object.entries(changes).forEach(([d, on]) => on ? set.add(d) : set.delete(d));

// 내려받아 pending을 얹고, 달라진 것이 있으면 올린다. 올린 것이 있으면 true.
async function exchange(key, note = '') {
  for (let tries = 0; ; tries++) {
    const sent = read(PENDING, {});
    const { sha, set } = await pull(key);
    const message = Object.entries(sent).filter(([d, on]) => set.has(d) !== on)
      .map(([d, on]) => `${d} ${on ? '운동' : '운동 취소'}`).join(', ') || note;
    apply(set, sent);
    if (message) {
      try {
        await push(key, sha, set, message);
      } catch (e) {
        if (e.code === 'conflict' && tries < 3) continue;
        throw e;
      }
    }
    const left = read(PENDING, {}); // 올리는 사이에 다시 누른 것은 남겨 다음에 올린다
    for (const d in sent) if (left[d] === sent[d]) delete left[d];
    apply(set, left);
    write(PENDING, left);
    write(DAYS, [...set].sort());
    write(SAVED, Date.now());
    return !!message;
  }
}

let running = null;
export function sync() {
  running ??= (async () => {
    try {
      let pushed = false;
      do pushed = await exchange(read(KEY)) || pushed; while (hasPending());
      return { pushed };
    } catch (e) {
      if (!e.code) throw e;
      return { error: e.code };
    } finally {
      running = null;
    }
  })();
  return running;
}

export function record(day, on) {
  const set = days();
  apply(set, { [day]: on });
  write(DAYS, [...set].sort());
  write(PENDING, { ...read(PENDING, {}), [day]: on });
}

// 읽기와 쓰기가 모두 되는 키인지 실제로 한 번 저장해 보고 나서 키를 보관한다.
export async function connect(key) {
  try {
    await exchange(key, '휴대폰 연결');
    write(KEY, key);
    return {};
  } catch (e) {
    if (!e.code) throw e;
    return { error: e.code };
  }
}
