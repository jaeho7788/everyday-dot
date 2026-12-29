import test from 'node:test';
import assert from 'node:assert/strict';

// 깃허브 contents API와 localStorage를 흉내 낸다.
const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
const hub = { text: '', sha: 0, online: true, key: 'good', log: [], beforePut: null, status: 0 };
globalThis.fetch = async (url, { method = 'GET', headers, body }) => {
  if (!hub.online) throw new TypeError('Failed to fetch');
  const reply = (status, json) => ({ ok: status < 300, status, json: async () => json });
  if (hub.status) return reply(hub.status, {});
  if (headers.Authorization !== `Bearer ${hub.key}`) return reply(401, {});
  if (method === 'GET') return reply(200, { sha: String(hub.sha), content: btoa(hub.text).replace(/(.{60})/g, '$1\n') });
  await hub.beforePut?.();
  const { sha, content, message } = JSON.parse(body);
  if (sha !== String(hub.sha)) return reply(409, {});
  hub.text = atob(content); hub.sha++; hub.log.push(message);
  return reply(200, {});
};
const { connect, connected, days, hasPending, record, sync } = await import('./sync.js');
const remote = () => JSON.parse(hub.text);
const reset = (list = ['2024-01-01', '2026-12-28']) => {
  store.clear();
  Object.assign(hub, { text: JSON.stringify(list), sha: 1, online: true, key: 'good', log: [], beforePut: null, status: 0 });
};

test('새 휴대폰에서 키만 넣으면 기록이 돌아온다', async () => {
  reset();
  assert.equal(connected(), false);
  assert.deepEqual(await connect('good'), {});
  assert.equal(connected(), true);
  assert.deepEqual([...days()], ['2024-01-01', '2026-12-28']);
  assert.deepEqual(hub.log, ['휴대폰 연결']);
});

test('틀린 키는 보관하지 않는다', async () => {
  reset();
  assert.deepEqual(await connect('bad'), { error: 'key' });
  assert.equal(connected(), false);
});

test('누르면 저장되고, 취소도 저장된다', async () => {
  reset(); await connect('good');
  record('2026-12-29', true);
  assert.deepEqual(await sync(), { pushed: true });
  assert.ok(remote().includes('2026-12-29'));
  record('2026-12-29', false);
  await sync();
  assert.ok(!remote().includes('2026-12-29'));
  assert.deepEqual(hub.log.slice(1), ['2026-12-29 운동', '2026-12-29 운동 취소']);
  assert.deepEqual(await sync(), { pushed: false });
});

test('인터넷이 없으면 모아 두었다가 연결되면 올린다', async () => {
  reset(); await connect('good');
  hub.online = false;
  record('2026-12-29', true);
  assert.deepEqual(await sync(), { error: 'offline' });
  record('2026-12-30', true);
  await sync();
  assert.ok(hasPending() && days().has('2026-12-29'));
  hub.online = true;
  await sync();
  assert.ok(!hasPending());
  assert.deepEqual(remote(), ['2024-01-01', '2026-12-28', '2026-12-29', '2026-12-30']);
});

test('다른 곳에서 먼저 저장했어도 양쪽 기록이 모두 남는다', async () => {
  reset(); await connect('good');
  record('2026-12-29', true);
  hub.beforePut = () => { hub.beforePut = null; hub.text = JSON.stringify([...remote(), '2026-12-27']); hub.sha++; };
  await sync();
  assert.deepEqual(remote(), ['2024-01-01', '2026-12-27', '2026-12-28', '2026-12-29']);
  assert.ok(days().has('2026-12-27'));
});

test('저장하는 사이에 다시 눌러도 마지막에 누른 대로 남는다', async () => {
  reset(); await connect('good');
  record('2026-12-29', true);
  hub.beforePut = () => { hub.beforePut = null; record('2026-12-29', false); };
  await sync();
  assert.ok(!remote().includes('2026-12-29') && !days().has('2026-12-29') && !hasPending());
});

test('키가 만료되거나 깃허브가 멈춰도 휴대폰 기록은 그대로다', async () => {
  reset(); await connect('good');
  record('2026-12-29', true);
  hub.key = 'renewed';
  assert.deepEqual(await sync(), { error: 'key' });
  hub.status = 503;
  assert.deepEqual(await sync(), { error: 'server' });
  hub.status = 0;
  assert.ok(hasPending() && days().size === 3);
  await connect('renewed');
  assert.ok(remote().includes('2026-12-29') && !hasPending());
});

test('기록 파일이 깨졌으면 덮어쓰지 않는다', async () => {
  reset(); await connect('good');
  record('2026-12-29', true);
  hub.text = '{}';
  assert.deepEqual(await sync(), { error: 'broken' });
  assert.equal(hub.text, '{}');
  assert.equal(days().size, 3);
});
