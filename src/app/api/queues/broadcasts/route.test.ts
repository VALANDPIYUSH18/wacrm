import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockVerifyCronRequest = vi.fn();
const mockDeliverBroadcastBatch = vi.fn();

vi.mock('@/lib/auth/cron', () => ({
  verifyCronRequest: (...args: unknown[]) => mockVerifyCronRequest(...args),
}));

vi.mock('@/lib/automations/admin-client', () => ({
  supabaseAdmin: vi.fn(() => ({})),
}));

vi.mock('@/lib/whatsapp/broadcast-core', () => ({
  deliverBroadcastBatch: (...args: unknown[]) => mockDeliverBroadcastBatch(...args),
}));

import { POST } from './route';

describe('POST /api/queues/broadcasts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVerifyCronRequest.mockReturnValue(null);
  });

  it('returns 400 when broadcastId is missing', async () => {
    const res = await POST(
      new Request('http://localhost:3000/api/queues/broadcasts', {
        method: 'POST',
        body: JSON.stringify({}),
      })
    );
    expect(res.status).toBe(400);
  });

  it('delivers batch and returns progress', async () => {
    mockDeliverBroadcastBatch.mockResolvedValue({
      processed: 200,
      sent: 198,
      remaining: 800,
      completed: false,
    });
    const res = await POST(
      new Request('http://localhost:3000/api/queues/broadcasts', {
        method: 'POST',
        body: JSON.stringify({ broadcastId: 'bc-1', batchSize: 200 }),
      })
    );
    expect(res.status).toBe(200);
    expect(mockDeliverBroadcastBatch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ broadcastId: 'bc-1', batchSize: 200 })
    );
  });
});
