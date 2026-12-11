export class MemoryStore {
  #values = new Map();
  async get(key) {
    const row = this.#values.get(key);
    if (!row) return null;
    if (row.expires < Date.now()) {
      this.#values.delete(key);
      return null;
    }
    return structuredClone(row.value);
  }
  async set(key, value, seconds) {
    this.#values.set(key, {
      value: structuredClone(value),
      expires: Date.now() + seconds * 1000,
    });
  }
  async take(key) {
    const row = this.#values.get(key);
    this.#values.delete(key);
    return row && row.expires >= Date.now() ? structuredClone(row.value) : null;
  }
  async del(key) {
    this.#values.delete(key);
  }
  async rate(key, limit) {
    const now = Date.now(),
      row = this.#values.get(key),
      count = row && row.expires >= now ? row.value + 1 : 1;
    this.#values.set(key, {
      value: count,
      expires: row && row.expires >= now ? row.expires : now + 60000,
    });
    return count <= limit;
  }
}
export async function createStore() {
  if (!process.env.REDIS_URL) {
    if (process.env.NODE_ENV === 'production')
      throw Error('REDIS_URL is required in production');
    return new MemoryStore();
  }
  if (process.env.NODE_ENV === 'production') {
    const uri = new URL(process.env.REDIS_URL);
    if (
      uri.protocol !== 'rediss:' &&
      !['localhost', '127.0.0.1'].includes(uri.hostname)
    )
      throw Error('Use Redis TLS outside loopback in production');
    if (!process.env.REDIS_PREFIX)
      throw Error('REDIS_PREFIX is required in production');
  }
  const { createClient } = await import('redis');
  const client = createClient({ url: process.env.REDIS_URL });
  client.on('error', () =>
    console.error('Redis unavailable; requests fail closed')
  );
  await client.connect();
  const prefix = process.env.REDIS_PREFIX || 'smartbook-sample:';
  return {
    async get(key) {
      const value = await client.get(prefix + key);
      return value === null ? null : JSON.parse(value);
    },
    async set(key, value, seconds) {
      await client.set(prefix + key, JSON.stringify(value), { EX: seconds });
    },
    async take(key) {
      const value = await client.getDel(prefix + key);
      return value === null ? null : JSON.parse(value);
    },
    async del(key) {
      await client.del(prefix + key);
    },
    async rate(key, limit) {
      const count = await client.eval(
        "local n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('EXPIRE',KEYS[1],60) end;return n",
        { keys: [prefix + key], arguments: [] }
      );
      return Number(count) <= limit;
    },
    async close() {
      await client.quit();
    },
  };
}
