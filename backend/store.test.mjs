import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from './store.mjs';
test('one-use flow and session storage', async () => {
  const s = new MemoryStore();
  await s.set('flow', { state: 'expected' }, 60);
  assert.deepEqual(await s.take('flow'), { state: 'expected' });
  assert.equal(await s.take('flow'), null);
  await s.set('expired', { secret: true }, -1);
  assert.equal(await s.get('expired'), null);
  await s.set('session', { user: 'user' }, 60);
  await s.del('session');
  assert.equal(await s.get('session'), null);
});
