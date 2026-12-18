import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adjustInventory, transferInventory, reviewApprovalRequest } from './service';

describe('Phase 3: Inventory and Order Safety', () => {
  it('throws an error when stock is insufficient and RPC reports error', async () => {
    const mockSupabase = {
      rpc: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({
          data: null,
          error: { message: 'Insufficient stock: item has 0 units on hand, requested deduction 1' },
        }),
      }),
      from: vi.fn().mockReturnValue({
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    await expect(
      adjustInventory(mockSupabase, {
        accountId: '00000000-0000-0000-0000-000000000001',
        productId: '00000000-0000-0000-0000-000000000002',
        quantityOnHandDelta: -1,
      })
    ).rejects.toThrow(/insufficient stock/i);
  });

  it('successfully returns updated item when stock is sufficient', async () => {
    const mockItem = {
      id: 'inv-1',
      account_id: 'acc-1',
      product_id: 'prod-1',
      location_name: 'Main Warehouse',
      quantity_on_hand: 5,
      quantity_reserved: 0,
      reorder_threshold: 2,
    };

    const mockSupabase = {
      rpc: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({
          data: mockItem,
          error: null,
        }),
      }),
      from: vi.fn().mockReturnValue({
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({ data: { id: 'audit-1' }, error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const result = await adjustInventory(mockSupabase, {
      accountId: 'acc-1',
      productId: 'prod-1',
      quantityOnHandDelta: -1,
    });

    expect(result.quantity_on_hand).toBe(5);
  });

  it('rejects deduction in fallback path when delta exceeds current stock', async () => {
    const mockSupabase = {
      rpc: null, // force fallback path
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { id: 'inv-1', quantity_on_hand: 1, reorder_threshold: 5 },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    await expect(
      adjustInventory(mockSupabase, {
        accountId: 'acc-1',
        productId: 'prod-1',
        quantityOnHandDelta: -2,
      })
    ).rejects.toThrow(/insufficient stock/i);
  });

  it('transfers inventory atomically between source and destination locations', async () => {
    const mockRpc = vi
      .fn()
      .mockReturnValueOnce({
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            id: 'inv-src',
            account_id: 'acc-1',
            product_id: 'prod-1',
            location_name: 'Main Warehouse',
            quantity_on_hand: 7,
            reorder_threshold: 2,
          },
          error: null,
        }),
      })
      .mockReturnValueOnce({
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            id: 'inv-dst',
            account_id: 'acc-1',
            product_id: 'prod-1',
            location_name: 'Surat Branch',
            quantity_on_hand: 3,
            reorder_threshold: 2,
          },
          error: null,
        }),
      });

    const mockSupabase = {
      rpc: mockRpc,
      from: vi.fn().mockReturnValue({
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({ data: { id: 'audit-tx' }, error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const { source, destination } = await transferInventory(mockSupabase, {
      accountId: 'acc-1',
      actorId: 'usr-1',
      productId: 'prod-1',
      fromLocation: 'Main Warehouse',
      toLocation: 'Surat Branch',
      quantity: 3,
    });

    expect(source.quantity_on_hand).toBe(7);
    expect(destination.quantity_on_hand).toBe(3);
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  it('rejects inventory transfer when source and destination are identical', async () => {
    const mockSupabase = {} as SupabaseClient;
    await expect(
      transferInventory(mockSupabase, {
        accountId: 'acc-1',
        productId: 'prod-1',
        fromLocation: 'Main Warehouse',
        toLocation: 'main warehouse',
        quantity: 2,
      })
    ).rejects.toThrow(/must be different/i);
  });

  it('executes catalog_price_change update when manager approves request', async () => {
    const mockExisting = {
      id: 'req-price',
      account_id: 'acc-1',
      request_type: 'catalog_price_change',
      entity_type: 'product',
      entity_id: 'prod-1',
      requested_by: 'usr-agent',
      status: 'pending',
      requested_payload: { newPrice: 499 },
    };

    const productUpdateEq2 = vi.fn().mockResolvedValue({ error: null });
    const productUpdateEq1 = vi.fn().mockReturnValue({ eq: productUpdateEq2 });
    const productUpdate = vi.fn().mockReturnValue({ eq: productUpdateEq1 });

    const mockSupabase = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'approval_requests') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({ data: mockExisting, error: null }),
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    select: vi.fn().mockReturnValue({
                      single: vi.fn().mockResolvedValue({
                        data: { ...mockExisting, status: 'approved', reviewed_by: 'usr-mgr' },
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'products') {
          return { update: productUpdate };
        }
        if (table === 'audit_logs') {
          return {
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: { id: 'aud-exec' }, error: null }),
              }),
            }),
          };
        }
        return {};
      }),
    } as unknown as SupabaseClient;

    const approved = await reviewApprovalRequest(mockSupabase, {
      accountId: 'acc-1',
      requestId: 'req-price',
      reviewerId: 'usr-mgr',
      status: 'approved',
    });

    expect(approved.status).toBe('approved');
    expect(productUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ price: 499 })
    );
  });
});
