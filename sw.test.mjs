import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

test('앱 파일을 고쳤으면 sw.js의 VERSION도 바뀌어 있다', () => {
  const sw = readFileSync('sw.js', 'utf8');
  const files = [...sw.match(/FILES = \[(.*?)\]/s)[1].matchAll(/'(.+?)'/g)].map(m => m[1] === './' ? 'index.html' : m[1]);
  const hash = createHash('sha256');
  files.forEach(f => hash.update(readFileSync(f)));
  assert.equal(sw.match(/VERSION = '(.+?)'/)[1], hash.digest('hex').slice(0, 8));
});
