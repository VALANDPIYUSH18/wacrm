import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { verifyCronRequest } from './cron';

describe('verifyCronRequest', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.AUTOMATION_CRON_SECRET;
    delete process.env.CRON_SECRET;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('returns 503 when neither AUTOMATION_CRON_SECRET nor CRON_SECRET is set', () => {
    const req = new Request('http://localhost:3000/api/inbox/cron');
    const res = verifyCronRequest(req);
    expect(res?.status).toBe(503);
  });

  it('returns 401 when header/bearer tokens do not match', () => {
    process.env.AUTOMATION_CRON_SECRET = 'secret-a';
    const req = new Request('http://localhost:3000/api/inbox/cron', {
      headers: { authorization: 'Bearer wrong' },
    });
    const res = verifyCronRequest(req);
    expect(res?.status).toBe(401);
  });

  it('accepts x-cron-secret and Authorization Bearer tokens', () => {
    process.env.AUTOMATION_CRON_SECRET = 'secret-a';
    process.env.CRON_SECRET = 'secret-b';

    const req1 = new Request('http://localhost:3000/api/inbox/cron', {
      headers: { 'x-cron-secret': 'secret-a' },
    });
    expect(verifyCronRequest(req1)).toBeNull();

    const req2 = new Request('http://localhost:3000/api/inbox/cron', {
      headers: { authorization: 'Bearer secret-b' },
    });
    expect(verifyCronRequest(req2)).toBeNull();
  });
});
