import { NextResponse } from 'next/server';
import { db, shifts, shiftCashierSessions, eq, and, sql, desc, count } from '@/lib/db';
import { Shift } from '@petshop/shared';
import { getDrawerId, type DrawerSlot } from '@/lib/services/branch-drawer-service';
import { getBranchDrawerCount } from '@/lib/services/pos-drawer-shift';

export const dynamic = 'force-dynamic';

// GET: active shift for a branch
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const branchId = parseInt(searchParams.get('branchId') || '');

    if (!branchId) {
      return NextResponse.json({ error: 'branchId is required' }, { status: 400 });
    }

    const activeShift = await db.query.shifts.findFirst({
      where: and(
        eq(shifts.branchId, branchId),
        eq(shifts.status, 'OPEN')
      ),
    });

    if (activeShift) {
      const sessions = await db
        .select({ cashierId: shiftCashierSessions.cashierId })
        .from(shiftCashierSessions)
        .where(
          and(
            eq(shiftCashierSessions.shiftId, activeShift.id),
            eq(shiftCashierSessions.status, 'ACTIVE')
          )
        );
      
      return NextResponse.json({
        ...activeShift,
        joinedCashierIds: sessions.map(s => s.cashierId)
      });
    }

    return NextResponse.json(null);
  } catch (error: any) {
    console.error('Active shift API error:', error);
    return NextResponse.json({ error: 'Failed to fetch active shift' }, { status: 500 });
  }
}

// POST: open new shift
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { branchId, openingCash, assignedCashiers, targetEndTime } = body;

    if (!branchId || !openingCash || !assignedCashiers) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Multi laci Tahap 2: kasir memilih laci yang dibuka (toko 1 laci = laci 1). Satu shift OPEN per laci;
    // toko 1 laci tetap menolak shift kedua di cabang (perilaku lama).
    const drawerCount = await getBranchDrawerCount(db, branchId);
    const drawerSlot: DrawerSlot = body.drawerSlot === 2 ? 2 : 1;
    if (drawerSlot > drawerCount) {
      return NextResponse.json({ error: 'Toko ini hanya memakai 1 laci' }, { status: 400 });
    }
    const moneyPlaceId = await getDrawerId(db, branchId, drawerSlot);

    const existingOpen = await db.query.shifts.findFirst({
      where: and(
        eq(shifts.status, 'OPEN'),
        drawerCount === 1 ? eq(shifts.branchId, branchId) : eq(shifts.moneyPlaceId, moneyPlaceId)
      ),
    });

    if (existingOpen) {
      return NextResponse.json(
        { error: drawerCount === 1 ? 'A shift is already open for this branch' : 'Laci ini sudah dibuka kasir lain — pilih Gabung' },
        { status: 400 }
      );
    }

    // Nomor shift = jumlah shift laci itu hari ini + 1 (estafet per laci).
    const countResult = await db
      .select({ count: count() })
      .from(shifts)
      .where(
        and(
          eq(shifts.moneyPlaceId, moneyPlaceId),
          sql`DATE(opened_at) = CURRENT_DATE`
        )
      );
    
    const shiftNumber = (Number(countResult[0]?.count) || 0) + 1;

    // Get current user ID (manager/owner opening the shift)
    // For now, assume it's provided in body or headers. Using assignedCashiers[0] as a placeholder if not found.
    // Ideally we have auth.
    const openedById = body.openedById || assignedCashiers[0];

    let targetDate = null;
    if (targetEndTime && targetEndTime.includes(':')) {
      const [hours, minutes] = targetEndTime.split(':').map(Number);
      targetDate = new Date();
      targetDate.setHours(hours, minutes, 0, 0);
    }

    const [newShift] = await db.insert(shifts).values({
      branchId,
      moneyPlaceId,
      openedById,
      shiftNumber,
      assignedCashiers,
      openingCash: openingCash.toString(),
      targetEndTime: targetDate,
      status: 'OPEN',
    }).returning();

    return NextResponse.json(newShift);
  } catch (error: any) {
    console.error('Open shift API error:', error);
    return NextResponse.json({ error: 'Failed to open new shift' }, { status: 500 });
  }
}
