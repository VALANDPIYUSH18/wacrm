import { describe, it, expect, vi, beforeEach } from 'vitest';
import { encrypt } from '@/lib/whatsapp/encryption';

const mockVoiceCallsUpdateEq2 = vi.fn().mockResolvedValue({ error: null });
const mockVoiceCallsUpdateEq1 = vi.fn().mockReturnValue({ eq: mockVoiceCallsUpdateEq2 });
const mockVoiceCallsUpdate = vi.fn().mockReturnValue({ eq: mockVoiceCallsUpdateEq1 });
const mockContactNotesInsert = vi.fn().mockResolvedValue({ error: null });

const contactUpdateEq2 = vi.fn().mockResolvedValue({ error: null });
const contactUpdateEq1 = vi.fn().mockReturnValue({ eq: contactUpdateEq2 });
const mockContactsUpdate = vi.fn().mockReturnValue({ eq: contactUpdateEq1 });

const contactSelectEq2 = vi.fn().mockReturnValue({
  maybeSingle: vi.fn().mockResolvedValue({ data: { lead_score: 20 } }),
});
const contactSelectEq1 = vi.fn().mockReturnValue({ eq: contactSelectEq2 });
const mockContactsSelect = vi.fn().mockReturnValue({ eq: contactSelectEq1 });

let currentConfigRow: Record<string, unknown> | null = null;
let currentCallRow: Record<string, unknown> | null = null;

vi.mock('@/lib/automations/admin-client', () => ({
  supabaseAdmin: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'voice_calls') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: currentCallRow }),
              order: vi.fn().mockReturnValue({
                limit: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({ data: currentCallRow }),
                }),
              }),
            }),
          }),
          update: mockVoiceCallsUpdate,
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'new-call-1' } }),
            }),
          }),
        };
      }
      if (table === 'voice_agent_configs') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: currentConfigRow }),
            }),
          }),
        };
      }
      if (table === 'contact_notes') {
        return { insert: mockContactNotesInsert };
      }
      if (table === 'contacts') {
        return {
          select: mockContactsSelect,
          update: mockContactsUpdate,
        };
      }
      return {};
    }),
  })),
}));

describe('AI Voice Calls Webhook Route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentConfigRow = null;
    currentCallRow = null;
  });

  it('returns 400 when accountId cannot be resolved', async () => {
    const { POST } = await import('./route');
    const req = new Request('http://localhost:3000/api/calls/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'completed' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it('fails closed with 401 when stored webhook secret fails decryption', async () => {
    currentConfigRow = {
      provider: 'bolna',
      webhook_secret_encrypted: 'corrupted-ciphertext-not-valid',
    };

    const { POST } = await import('./route');
    const req = new Request(
      'http://localhost:3000/api/calls/webhook?accountId=acct-1',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-voice-webhook-secret': 'anything',
        },
        body: JSON.stringify({ status: 'completed' }),
      }
    );

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('rejects mismatched webhook secret with 401', async () => {
    currentConfigRow = {
      provider: 'vapi',
      webhook_secret_encrypted: encrypt('expected-secret-123'),
    };

    const { POST } = await import('./route');
    const req = new Request(
      'http://localhost:3000/api/calls/webhook?accountId=acct-1',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-voice-webhook-secret': 'wrong-secret',
        },
        body: JSON.stringify({ status: 'completed' }),
      }
    );

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('updates call, logs note, and scopes contact lead_score update to accountId', async () => {
    currentConfigRow = {
      provider: 'vapi',
      webhook_secret_encrypted: encrypt('expected-secret-123'),
    };
    currentCallRow = {
      id: 'call-1',
      account_id: 'acct-1',
      contact_id: 'contact-1',
      initiated_by: 'user-1',
      external_call_id: null,
    };

    const { POST } = await import('./route');
    const req = new Request(
      'http://localhost:3000/api/calls/webhook?accountId=acct-1&callId=call-1',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-voice-webhook-secret': 'expected-secret-123',
        },
        body: JSON.stringify({
          status: 'completed',
          duration_seconds: 42,
          summary: 'Customer qualified and requested pricing.',
          outcome: 'qualified',
        }),
      }
    );

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockVoiceCallsUpdate).toHaveBeenCalled();
    expect(mockVoiceCallsUpdateEq1).toHaveBeenCalledWith('id', 'call-1');
    expect(mockVoiceCallsUpdateEq2).toHaveBeenCalledWith('account_id', 'acct-1');
    expect(mockContactNotesInsert).toHaveBeenCalledWith(
      expect.objectContaining({ account_id: 'acct-1', contact_id: 'contact-1' })
    );
    expect(contactSelectEq1).toHaveBeenCalledWith('id', 'contact-1');
    expect(contactSelectEq2).toHaveBeenCalledWith('account_id', 'acct-1');
    expect(contactUpdateEq1).toHaveBeenCalledWith('id', 'contact-1');
    expect(contactUpdateEq2).toHaveBeenCalledWith('account_id', 'acct-1');
  });
});
