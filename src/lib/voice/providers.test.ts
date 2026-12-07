import { describe, expect, it } from 'vitest';
import {
  buildOutboundProviderRequest,
  extractExternalCallId,
  inferCallOutcome,
  isValidVoiceProvider,
  normalizeCallStatus,
  normalizeE164Phone,
  verifyVoiceWebhookSecret,
} from './providers';

describe('voice provider helpers', () => {
  it('validates supported providers', () => {
    expect(isValidVoiceProvider('bolna')).toBe(true);
    expect(isValidVoiceProvider('vapi')).toBe(true);
    expect(isValidVoiceProvider('retell')).toBe(true);
    expect(isValidVoiceProvider('twilio')).toBe(true);
    expect(isValidVoiceProvider('unknown')).toBe(false);
  });

  it('normalizes phone numbers to E.164', () => {
    expect(normalizeE164Phone('98765 43210')).toBe('+919876543210');
    expect(normalizeE164Phone('+1 (415) 555-0199')).toBe('+14155550199');
    expect(normalizeE164Phone('919876543210')).toBe('+919876543210');
    expect(normalizeE164Phone('')).toBe('');
  });

  it('maps provider call statuses into DB statuses', () => {
    expect(normalizeCallStatus('queued')).toBe('queued');
    expect(normalizeCallStatus('dialing')).toBe('ringing');
    expect(normalizeCallStatus('call-started')).toBe('in_progress');
    expect(normalizeCallStatus('call_ended')).toBe('completed');
    expect(normalizeCallStatus('busy')).toBe('no_answer');
    expect(normalizeCallStatus('error')).toBe('failed');
  });

  it('infers call outcome from explicit value or transcript keywords', () => {
    expect(inferCallOutcome('qualified', 'anything')).toBe('qualified');
    expect(inferCallOutcome(null, 'Customer confirmed order and said send invoice')).toBe('qualified');
    expect(inferCallOutcome(null, 'Customer is busy right now, call back tomorrow')).toBe('callback');
    expect(inferCallOutcome(null, 'Line went to voicemail')).toBe('voicemail');
    expect(inferCallOutcome(null, 'Not interested, stop calling')).toBe('not_interested');
    expect(inferCallOutcome(null, 'Said interested, please send WhatsApp pricing')).toBe('interested');
    expect(inferCallOutcome(null, 'Hello there')).toBeNull();
  });

  it('builds valid Bolna and Twilio outbound payloads', () => {
    const bolnaReq = buildOutboundProviderRequest({
      provider: 'bolna',
      apiKey: 'bn_test_key',
      agentOrAssistantId: 'agent_123',
      toNumber: '9876543210',
      callerIdNumber: '+918000000001',
      webhookUrl: 'https://example.com/api/calls/webhook',
      metadata: { crm_call_id: 'call_1' },
    });
    expect(bolnaReq.url).toBe('https://api.bolna.ai/call');
    expect(bolnaReq.headers.Authorization).toBe('Bearer bn_test_key');
    expect(JSON.parse(bolnaReq.bodyString)).toMatchObject({
      agent_id: 'agent_123',
      recipient_phone_number: '+919876543210',
      from_phone_number: '+918000000001',
    });

    const twilioReq = buildOutboundProviderRequest({
      provider: 'twilio',
      apiKey: 'auth_tok',
      agentOrAssistantId: 'AC12345',
      toNumber: '+14155550100',
      callerIdNumber: '+14155550199',
      webhookUrl: 'https://example.com/api/calls/webhook',
    });
    expect(twilioReq.url).toContain('/Accounts/AC12345/Calls.json');
    expect(twilioReq.headers.Authorization).toMatch(/^Basic /);
    expect(twilioReq.bodyString).toContain('To=%2B14155550100');
  });

  it('extracts external call id across providers', () => {
    expect(extractExternalCallId('bolna', { execution_id: 'exec_99' })).toBe('exec_99');
    expect(extractExternalCallId('vapi', { id: 'call_vapi_1' })).toBe('call_vapi_1');
    expect(extractExternalCallId('retell', { call_id: 'ret_77' })).toBe('ret_77');
    expect(extractExternalCallId('twilio', { sid: 'CA123' })).toBe('CA123');
    expect(extractExternalCallId('bolna', {})).toBeNull();
  });

  it('verifies webhook secret with constant-time compare', () => {
    expect(verifyVoiceWebhookSecret('my-secret-123', 'my-secret-123')).toBe(true);
    expect(verifyVoiceWebhookSecret('my-secret-123', 'my-secret-999')).toBe(false);
    expect(verifyVoiceWebhookSecret('my-secret-123', null)).toBe(false);
  });
});
