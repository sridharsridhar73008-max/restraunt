import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const body = await req.json();
    const action = String(body?.action ?? 'create');
    const bookingDate = String(body?.booking_date ?? '').trim();
    const timeSlot = String(body?.time_slot ?? '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
      return jsonResponse(req, { error: 'Please pick a valid date.' }, 400);
    }
    if (!/^\d{2}:\d{2}$/.test(timeSlot)) {
      return jsonResponse(req, { error: 'Please pick a valid time slot.' }, 400);
    }

    const supabase = getSupabaseAdmin();

    // Public availability lookup (never returns guest names, phones, or qr_token!)
    if (action === 'availability') {
      const [tablesRes, bookedRes] = await Promise.all([
        supabase
          .from('tables')
          .select('id, table_number, label, zone, capacity')
          .eq('is_active', true)
          .order('table_number', { ascending: true }),
        supabase
          .from('bookings')
          .select('table_id')
          .eq('booking_date', bookingDate)
          .eq('time_slot', timeSlot)
          .in('status', ['pending', 'confirmed', 'seated']),
      ]);

      if (tablesRes.error) throw tablesRes.error;
      if (bookedRes.error) throw bookedRes.error;

      const occupiedIds = new Set((bookedRes.data ?? []).map((b) => b.table_id).filter(Boolean));
      const tables = (tablesRes.data ?? []).map((t) => ({
        id: t.id,
        table_number: t.table_number,
        label: t.label,
        zone: t.zone,
        capacity: t.capacity,
        is_booked: occupiedIds.has(t.id),
      }));

      return jsonResponse(req, { tables });
    }

    const guestCount = Math.floor(Number(body?.guest_count));
    const guestName = String(body?.guest_name ?? '').trim().slice(0, 100);
    const guestPhone = String(body?.guest_phone ?? '').trim().slice(0, 30);
    const specialRequest = String(body?.special_request ?? '').trim().slice(0, 300);
    const preferredTableNumber = body?.preferred_table_number
      ? Math.floor(Number(body.preferred_table_number))
      : null;

    if (!Number.isFinite(guestCount) || guestCount < 1 || guestCount > 20) {
      return jsonResponse(req, { error: 'Guest count must be between 1 and 20.' }, 400);
    }
    if (guestName.length < 2 || guestPhone.length < 7) {
      return jsonResponse(req, { error: 'Please provide your name and phone number.' }, 400);
    }

    // Fetch active tables that fit guestCount and check already-booked table IDs
    const [tablesRes, bookedRes] = await Promise.all([
      supabase
        .from('tables')
        .select('id, table_number, label, capacity')
        .eq('is_active', true)
        .gte('capacity', guestCount)
        .order('capacity', { ascending: true })
        .order('table_number', { ascending: true }),
      supabase
        .from('bookings')
        .select('table_id')
        .eq('booking_date', bookingDate)
        .eq('time_slot', timeSlot)
        .in('status', ['pending', 'confirmed', 'seated']),
    ]);

    if (tablesRes.error) throw tablesRes.error;
    if (bookedRes.error) throw bookedRes.error;

    const occupiedIds = new Set((bookedRes.data ?? []).map((b) => b.table_id).filter(Boolean));
    let availableTables = (tablesRes.data ?? []).filter((t) => !occupiedIds.has(t.id));

    if (preferredTableNumber && Number.isFinite(preferredTableNumber)) {
      const chosen = availableTables.find((t) => t.table_number === preferredTableNumber);
      if (!chosen) {
        return jsonResponse(
          req,
          {
            code: 'TABLE_TAKEN',
            error: `Table ${preferredTableNumber} is already booked or too small for ${guestCount} guests at that slot.`,
          },
          409,
        );
      }
      availableTables = [chosen];
    }

    if (availableTables.length === 0) {
      return jsonResponse(
        req,
        {
          code: 'SLOT_FULL',
          error: 'No tables are free for that time slot and party size. Please pick another slot.',
        },
        409,
      );
    }

    // Insert on chosen/best-fitting table (DB unique partial index prevents concurrent double-booking)
    let createdBooking = null;
    let assignedTable = availableTables[0];
    for (const candidate of availableTables) {
      const { data, error } = await supabase
        .from('bookings')
        .insert({
          table_id: candidate.id,
          booking_date: bookingDate,
          time_slot: timeSlot,
          guest_count: guestCount,
          guest_name: guestName,
          guest_phone: guestPhone,
          special_request: specialRequest,
          status: 'pending',
        })
        .select('id, confirmation_code, booking_date, time_slot, guest_count, status')
        .single();

      if (!error && data) {
        createdBooking = data;
        assignedTable = candidate;
        break;
      }
      // Unique violation (23505) => race lost, try next free table
      if (error && error.code !== '23505') {
        throw error;
      }
    }

    if (!createdBooking) {
      return jsonResponse(
        req,
        {
          code: 'SLOT_FULL',
          error: preferredTableNumber
            ? `Table ${preferredTableNumber} was just booked by another guest. Please pick another table or time.`
            : 'That slot was just booked by another guest. Please pick another time.',
        },
        409,
      );
    }

    return jsonResponse(
      req,
      {
        booking: {
          ...createdBooking,
          table_label: assignedTable.label,
        },
      },
      201,
    );
  } catch (err) {
    console.error('create-booking error:', err);
    return jsonResponse(req, { error: 'Could not create booking.' }, 500);
  }
});
