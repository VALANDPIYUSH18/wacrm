import { describe, expect, it } from 'vitest';
import {
  computeSlaDueAt,
  DEFAULT_BUSINESS_HOURS,
  getSlaBadge,
  isWithinBusinessHours,
  pickNextAgent,
} from './routing';

describe('routing helpers', () => {
  it('picks agents in round-robin order preferring online users', () => {
    const eligible = ['u1', 'u2', 'u3'];
    expect(
      pickNextAgent({
        strategy: 'round_robin',
        eligibleUserIds: eligible,
        onlineUserIds: ['u1', 'u3'],
        lastAssignedUserId: 'u1',
      })
    ).toBe('u3');

    // Wraps back to u1 when u3 was last
    expect(
      pickNextAgent({
        strategy: 'round_robin',
        eligibleUserIds: eligible,
        onlineUserIds: ['u1', 'u3'],
        lastAssignedUserId: 'u3',
      })
    ).toBe('u1');
  });

  it('falls back to all eligible agents when nobody is online', () => {
    expect(
      pickNextAgent({
        strategy: 'round_robin',
        eligibleUserIds: ['u2', 'u1'],
        onlineUserIds: [],
        lastAssignedUserId: 'u1',
      })
    ).toBe('u2');
  });

  it('picks the least-busy agent based on open conversation counts', () => {
    expect(
      pickNextAgent({
        strategy: 'least_busy',
        eligibleUserIds: ['u1', 'u2', 'u3'],
        onlineUserIds: ['u1', 'u2', 'u3'],
        openCountsByUserId: { u1: 5, u2: 1, u3: 3 },
      })
    ).toBe('u2');
  });

  it('evaluates business hours in the configured timezone', () => {
    // 2026-12-07 is a Monday. 10:00 UTC = 15:30 IST (inside 09:00-18:00)
    const mondayMorningUtc = new Date('2026-12-07T10:00:00Z');
    expect(
      isWithinBusinessHours(
        {
          business_hours_enabled: true,
          timezone: 'Asia/Kolkata',
          business_hours: DEFAULT_BUSINESS_HOURS,
        },
        mondayMorningUtc
      )
    ).toBe(true);

    // 2026-12-06 is a Sunday (disabled in defaults)
    const sundayUtc = new Date('2026-12-06T10:00:00Z');
    expect(
      isWithinBusinessHours(
        {
          business_hours_enabled: true,
          timezone: 'Asia/Kolkata',
          business_hours: DEFAULT_BUSINESS_HOURS,
        },
        sundayUtc
      )
    ).toBe(false);
  });

  it('computes SLA due timestamps and formats badge states', () => {
    const now = new Date('2026-12-07T10:00:00Z');
    const due = computeSlaDueAt(now, 15)!;
    expect(due).toBe('2026-12-07T10:15:00.000Z');

    expect(getSlaBadge(due, null, 'open', now.getTime())).toEqual({
      state: 'ok',
      label: 'SLA 15m',
    });
    expect(getSlaBadge(due, null, 'open', now.getTime() + 12 * 60_000)).toEqual({
      state: 'warning',
      label: 'SLA 3m',
    });
    expect(getSlaBadge(due, null, 'open', now.getTime() + 25 * 60_000)).toEqual({
      state: 'breached',
      label: 'SLA -10m',
    });
    // Cleared once agent replies or conversation closes
    expect(getSlaBadge(due, '2026-12-07T10:05:00Z', 'open', now.getTime())).toBeNull();
    expect(getSlaBadge(due, null, 'closed', now.getTime())).toBeNull();
  });
});
