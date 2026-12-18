import { NextRequest, NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { transferInventory } from '@/lib/governance/service';

/**
 * POST /api/inventory/transfer
 * Transfer stock units between warehouse locations (agent+)
 */
export async function POST(request: NextRequest) {
  try {
    const { supabase, accountId, userId } = await requireRole('agent');
    const body = (await request.json().catch(() => null)) as {
      productId?: string;
      fromLocation?: string;
      toLocation?: string;
      quantity?: number;
    } | null;

    if (!body?.productId || !body.fromLocation || !body.toLocation || body.quantity === undefined) {
      return NextResponse.json(
        { error: 'productId, fromLocation, toLocation, and quantity are required' },
        { status: 400 }
      );
    }

    const result = await transferInventory(supabase, {
      accountId,
      actorId: userId,
      productId: String(body.productId),
      fromLocation: String(body.fromLocation),
      toLocation: String(body.toLocation),
      quantity: Number(body.quantity),
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error) {
      if (
        /insufficient stock/i.test(err.message) ||
        /must be different/i.test(err.message) ||
        /positive integer/i.test(err.message) ||
        /required/i.test(err.message)
      ) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
    }
    return toErrorResponse(err);
  }
}
