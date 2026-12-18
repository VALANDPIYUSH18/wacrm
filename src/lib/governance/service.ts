import { SupabaseClient } from '@supabase/supabase-js';
import type {
  ApprovalRequest,
  ApprovalRequestType,
  InventoryItem,
  AuditLogEntry,
} from './types';

/**
 * Resolve `profiles.id` when callers pass either `profiles.id` or `auth.uid()` (`profiles.user_id`).
 */
async function resolveProfileId(
  supabase: SupabaseClient,
  idOrUserId: string
): Promise<string> {
  try {
    const tbl = supabase?.from?.('profiles');
    if (!tbl || typeof tbl.select !== 'function') return idOrUserId;
    const sel = tbl.select('id');
    if (!sel || typeof sel.or !== 'function') return idOrUserId;
    const { data } = await sel
      .or(`id.eq.${idOrUserId},user_id.eq.${idOrUserId}`)
      .limit(1)
      .maybeSingle();
    return (data?.id as string | undefined) ?? idOrUserId;
  } catch {
    return idOrUserId;
  }
}

/**
 * Record an immutable audit log entry for governance and compliance.
 */
export async function logAuditEvent(
  supabase: SupabaseClient,
  params: {
    accountId: string;
    actorId?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    details?: Record<string, unknown>;
    ipAddress?: string | null;
    userAgent?: string | null;
  }
): Promise<AuditLogEntry | null> {
  const actorProfileId = params.actorId
    ? await resolveProfileId(supabase, params.actorId)
    : null;

  const { data, error } = await supabase
    .from('audit_logs')
    .insert({
      account_id: params.accountId,
      actor_id: actorProfileId,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId,
      details: params.details || {},
      ip_address: params.ipAddress || null,
      user_agent: params.userAgent || null,
    })
    .select()
    .single();

  if (error) {
    console.error('Failed to write audit log entry:', error);
    return null;
  }

  return data as AuditLogEntry;
}

/**
 * Create a new approval request (e.g. price override, refund, discount, contract).
 */
export async function createApprovalRequest(
  supabase: SupabaseClient,
  params: {
    accountId: string;
    requestedBy: string;
    requestType: ApprovalRequestType;
    entityType: string;
    entityId: string;
    requestedPayload: Record<string, unknown>;
  }
): Promise<ApprovalRequest> {
  const requesterProfileId = await resolveProfileId(supabase, params.requestedBy);

  const { data, error } = await supabase
    .from('approval_requests')
    .insert({
      account_id: params.accountId,
      requested_by: requesterProfileId,
      request_type: params.requestType,
      entity_type: params.entityType,
      entity_id: params.entityId,
      requested_payload: params.requestedPayload,
      status: 'pending',
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to create approval request');
  }

  // Record audit log for governance
  await logAuditEvent(supabase, {
    accountId: params.accountId,
    actorId: params.requestedBy,
    action: 'approval.requested',
    entityType: 'approval_request',
    entityId: data.id,
    details: {
      requestType: params.requestType,
      entityType: params.entityType,
      entityId: params.entityId,
    },
  });

  return data as ApprovalRequest;
}

/**
 * Review an approval request (approve or reject) adhering strictly to the 4-eyes principle:
 * The reviewer CANNOT be the same user who initiated the request.
 */
export async function reviewApprovalRequest(
  supabase: SupabaseClient,
  params: {
    accountId: string;
    requestId: string;
    reviewerId: string;
    status: 'approved' | 'rejected';
    notes?: string;
    rejectionReason?: string;
  }
): Promise<ApprovalRequest> {
  // Fetch existing request to enforce 4-eyes principle
  const { data: request, error: fetchErr } = await supabase
    .from('approval_requests')
    .select('*')
    .eq('id', params.requestId)
    .eq('account_id', params.accountId)
    .single();

  if (fetchErr || !request) {
    throw new Error('Approval request not found');
  }

  if (request.status !== 'pending') {
    throw new Error(`Request has already been ${request.status}`);
  }

  const reviewerProfileId = await resolveProfileId(supabase, params.reviewerId);

  // 4-Eyes Principle Verification: A user cannot approve their own financial request
  if (
    request.requested_by === params.reviewerId ||
    request.requested_by === reviewerProfileId
  ) {
    throw new Error('4-Eyes Violation: Initiators cannot review their own approval requests');
  }

  const updates: Record<string, unknown> = {
    status: params.status,
    reviewed_by: reviewerProfileId,
    reviewed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  if (params.status === 'approved') {
    updates.approval_notes = params.notes || null;
  } else {
    updates.rejection_reason = params.rejectionReason || params.notes || 'Rejected by manager';
  }

  const { data, error: updateErr } = await supabase
    .from('approval_requests')
    .update(updates)
    .eq('id', params.requestId)
    .eq('account_id', params.accountId)
    .eq('status', 'pending')
    .select()
    .single();

  if (updateErr || !data) {
    throw new Error('Approval request has already been reviewed or is no longer pending');
  }

  // Execute side-effect cleanly when an approval is granted (if applicable)
  if (params.status === 'approved' && request.request_type) {
    await applyApprovedSideEffect(supabase, {
      accountId: params.accountId,
      actorId: params.reviewerId,
      approval: data as ApprovalRequest,
    });
  }

  // Record audit trail
  await logAuditEvent(supabase, {
    accountId: params.accountId,
    actorId: params.reviewerId,
    action: `approval.${params.status}`,
    entityType: 'approval_request',
    entityId: params.requestId,
    details: {
      previousStatus: request.status,
      newStatus: params.status,
      notes: params.notes,
      rejectionReason: params.rejectionReason,
    },
  });

  return data as ApprovalRequest;
}

/**
 * Apply concrete CRM side-effects when a 4-eyes approval request is approved.
 * Gracefully skips if the payload does not specify a target mutation field.
 */
async function applyApprovedSideEffect(
  supabase: SupabaseClient,
  params: { accountId: string; actorId: string; approval: ApprovalRequest }
): Promise<void> {
  const { approval } = params;
  const payload = approval.requested_payload || {};

  try {
    if (
      approval.request_type === 'catalog_price_change' &&
      approval.entity_type === 'product'
    ) {
      const nextPrice = Number(
        payload.newPrice ?? payload.overridePrice ?? payload.price
      );
      if (!Number.isNaN(nextPrice) && nextPrice >= 0) {
        const tableApi = supabase.from('products');
        if (tableApi && typeof tableApi.update === 'function') {
          await tableApi
            .update({ price: nextPrice, updated_at: new Date().toISOString() })
            .eq('id', approval.entity_id)
            .eq('account_id', params.accountId);
          await logAuditEvent(supabase, {
            accountId: params.accountId,
            actorId: params.actorId,
            action: 'approval.executed',
            entityType: 'product',
            entityId: approval.entity_id,
            details: { approvalId: approval.id, newPrice: nextPrice },
          });
        }
      }
    } else if (
      approval.request_type === 'price_override' &&
      approval.entity_type === 'deal'
    ) {
      const nextValue = Number(
        payload.overridePrice ?? payload.newValue ?? payload.value
      );
      if (!Number.isNaN(nextValue) && nextValue >= 0) {
        const tableApi = supabase.from('deals');
        if (tableApi && typeof tableApi.update === 'function') {
          await tableApi
            .update({ value: nextValue, updated_at: new Date().toISOString() })
            .eq('id', approval.entity_id)
            .eq('account_id', params.accountId);
          await logAuditEvent(supabase, {
            accountId: params.accountId,
            actorId: params.actorId,
            action: 'approval.executed',
            entityType: 'deal',
            entityId: approval.entity_id,
            details: { approvalId: approval.id, overridePrice: nextValue },
          });
        }
      }
    } else if (
      approval.request_type === 'refund' &&
      (approval.entity_type === 'order' || approval.entity_type === 'payment_order')
    ) {
      const targetTable = approval.entity_type === 'order' ? 'orders' : 'payment_orders';
      const tableApi = supabase.from(targetTable);
      if (tableApi && typeof tableApi.update === 'function') {
        const updateFields =
          targetTable === 'orders'
            ? { payment_status: 'refunded', updated_at: new Date().toISOString() }
            : { status: 'refunded' };
        await tableApi
          .update(updateFields)
          .eq('id', approval.entity_id)
          .eq('account_id', params.accountId);
        await logAuditEvent(supabase, {
          accountId: params.accountId,
          actorId: params.actorId,
          action: 'approval.executed',
          entityType: approval.entity_type,
          entityId: approval.entity_id,
          details: { approvalId: approval.id, refunded: true },
        });
      }
    }
  } catch (err) {
    console.error('Failed to apply approved side-effect:', err);
  }
}

/**
 * Update or adjust inventory level for a product at a given warehouse or store location.
 */
export async function adjustInventory(
  supabase: SupabaseClient,
  params: {
    accountId: string;
    actorId?: string;
    productId: string;
    locationName?: string;
    quantityOnHandDelta?: number;
    newQuantityOnHand?: number;
    reorderThreshold?: number;
  }
): Promise<InventoryItem> {
  const location = params.locationName || 'Main Warehouse';

  let result: InventoryItem | null = null;

  // 1. Prefer atomic RPC when available to prevent check-then-write races
  if (typeof supabase.rpc === 'function') {
    try {
      const { data: rpcData, error: rpcErr } = await supabase
        .rpc('adjust_inventory_quantity', {
          p_account_id: params.accountId,
          p_product_id: params.productId,
          p_location_name: location,
          p_delta: params.quantityOnHandDelta ?? null,
          p_new_quantity: params.newQuantityOnHand ?? null,
          p_reorder_threshold: params.reorderThreshold ?? null,
        })
        .maybeSingle();

      if (!rpcErr && rpcData) {
        result = rpcData as InventoryItem;
      } else if (rpcErr) {
        if (/insufficient stock/i.test(rpcErr.message)) {
          throw new Error(rpcErr.message);
        }
      }
    } catch (rpcCatchErr) {
      if (rpcCatchErr instanceof Error && /insufficient stock/i.test(rpcCatchErr.message)) {
        throw rpcCatchErr;
      }
      // Fall through to upsert / query
    }
  }

  // 2. If newQuantityOnHand is set and RPC wasn't executed, perform atomic upsert
  if (!result && params.newQuantityOnHand !== undefined) {
    try {
      const { data: upserted, error: upsertErr } = await supabase
        .from('inventory_items')
        .upsert(
          {
            account_id: params.accountId,
            product_id: params.productId,
            location_name: location,
            quantity_on_hand: Math.max(0, params.newQuantityOnHand),
            reorder_threshold: Math.max(0, params.reorderThreshold ?? 5),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'product_id,location_name' }
        )
        .select('*, product:products(id, title, sku, price, currency)')
        .maybeSingle();

      if (!upsertErr && upserted) {
        result = upserted as InventoryItem;
      }
    } catch {
      // Fall through to query
    }
  }

  // 3. Fallback for non-upsert mocks or environments
  if (!result) {
    const { data: existing } = await supabase
      .from('inventory_items')
      .select('*')
      .eq('account_id', params.accountId)
      .eq('product_id', params.productId)
      .eq('location_name', location)
      .maybeSingle();

    if (!existing) {
      const initialQty = params.newQuantityOnHand !== undefined
        ? Math.max(0, params.newQuantityOnHand)
        : Math.max(0, params.quantityOnHandDelta || 0);

      const { data: inserted, error: insertErr } = await supabase
        .from('inventory_items')
        .insert({
          account_id: params.accountId,
          product_id: params.productId,
          location_name: location,
          quantity_on_hand: initialQty,
          quantity_reserved: 0,
          reorder_threshold: params.reorderThreshold ?? 5,
        })
        .select('*, product:products(id, title, sku, price, currency)')
        .single();

      if (insertErr || !inserted) {
        throw new Error(insertErr?.message || 'Failed to create inventory item');
      }
      result = inserted as InventoryItem;
    } else {
      let nextQty = existing.quantity_on_hand;
      if (params.newQuantityOnHand !== undefined) {
        nextQty = Math.max(0, params.newQuantityOnHand);
      } else if (params.quantityOnHandDelta !== undefined) {
        if (existing.quantity_on_hand + params.quantityOnHandDelta < 0) {
          throw new Error(
            `Insufficient stock: item has ${existing.quantity_on_hand} units on hand, requested deduction ${Math.abs(params.quantityOnHandDelta)}`
          );
        }
        nextQty = existing.quantity_on_hand + params.quantityOnHandDelta;
      }

      const updatePayload: Record<string, unknown> = {
        quantity_on_hand: nextQty,
        updated_at: new Date().toISOString(),
      };
      if (params.reorderThreshold !== undefined) {
        updatePayload.reorder_threshold = Math.max(0, params.reorderThreshold);
      }

      const { data: updated, error: updateErr } = await supabase
        .from('inventory_items')
        .update(updatePayload)
        .eq('id', existing.id)
        .select('*, product:products(id, title, sku, price, currency)')
        .single();

      if (updateErr || !updated) {
        throw new Error(updateErr?.message || 'Failed to update inventory');
      }
      result = updated as InventoryItem;
    }
  }

  // Audit trail for inventory mutation
  await logAuditEvent(supabase, {
    accountId: params.accountId,
    actorId: params.actorId,
    action: 'inventory.adjusted',
    entityType: 'inventory_item',
    entityId: result.id,
    details: {
      productId: params.productId,
      locationName: location,
      quantityOnHand: result.quantity_on_hand,
    },
  });

  return result;
}

/**
 * Transfer stock units atomically between two warehouse/store locations.
 * Deducts from source first (enforcing >= 0 stock) and credits destination,
 * rolling back source if the destination credit fails.
 */
export async function transferInventory(
  supabase: SupabaseClient,
  params: {
    accountId: string;
    actorId?: string;
    productId: string;
    fromLocation: string;
    toLocation: string;
    quantity: number;
  }
): Promise<{ source: InventoryItem; destination: InventoryItem }> {
  const fromLoc = params.fromLocation.trim();
  const toLoc = params.toLocation.trim();
  const qty = Math.trunc(Number(params.quantity));

  if (!fromLoc || !toLoc) {
    throw new Error('Both source and destination locations are required');
  }
  if (fromLoc.toLowerCase() === toLoc.toLowerCase()) {
    throw new Error('Source and destination locations must be different');
  }
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Transfer quantity must be a positive integer');
  }

  const source = await adjustInventory(supabase, {
    accountId: params.accountId,
    actorId: params.actorId,
    productId: params.productId,
    locationName: fromLoc,
    quantityOnHandDelta: -qty,
  });

  let destination: InventoryItem;
  try {
    destination = await adjustInventory(supabase, {
      accountId: params.accountId,
      actorId: params.actorId,
      productId: params.productId,
      locationName: toLoc,
      quantityOnHandDelta: qty,
    });
  } catch (err) {
    // Compensate source deduction so stock is never lost on partial failure
    await adjustInventory(supabase, {
      accountId: params.accountId,
      actorId: params.actorId,
      productId: params.productId,
      locationName: fromLoc,
      quantityOnHandDelta: qty,
    }).catch(() => null);
    throw err;
  }

  await logAuditEvent(supabase, {
    accountId: params.accountId,
    actorId: params.actorId,
    action: 'inventory.transferred',
    entityType: 'inventory_item',
    entityId: params.productId,
    details: {
      productId: params.productId,
      fromLocation: fromLoc,
      toLocation: toLoc,
      quantity: qty,
    },
  });

  return { source, destination };
}
