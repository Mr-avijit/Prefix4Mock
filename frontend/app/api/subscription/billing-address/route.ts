// app/api/subscription/billing-address/route.ts
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = createAdminClient();
  try {
    const { data: address, error } = await db
      .from('billing_addresses')
      .select('*')
      .eq('user_id', user.id)
      .eq('is_default', true)
      .maybeSingle();

    if (error) throw error;

    // Also fetch user profile for name prefill
    const { data: profile } = await db
      .from('user_profiles')
      .select('display_name, first_name, last_name')
      .eq('user_id', user.id)
      .maybeSingle();

    const { data: userData } = await db
      .from('users')
      .select('email, phone')
      .eq('id', user.id)
      .maybeSingle();

    let fullName = '';
    if (profile?.display_name) {
      fullName = profile.display_name;
    } else if (profile?.first_name || profile?.last_name) {
      fullName = [profile.first_name, profile.last_name].filter(Boolean).join(' ');
    }

    return NextResponse.json({
      address: address || null,
      userInfo: {
        fullName,
        email: userData?.email || user.email || '',
        phone: userData?.phone || null,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = createAdminClient();
  try {
    const body = await req.json();
    const { street, locality, district_city, state, pincode } = body;

    if (!state || !pincode) {
      return NextResponse.json({
        error: 'State and pincode are required for billing address.',
      }, { status: 400 });
    }

    if (!/^\d{6}$/.test(pincode)) {
      return NextResponse.json({
        error: 'Pincode must be a 6-digit number.',
      }, { status: 400 });
    }

    const addressPayload = {
      user_id: user.id,
      street: street?.trim() || null,
      locality: locality?.trim() || null,
      district_city: district_city?.trim() || null,
      state: state.trim(),
      pincode: pincode.trim(),
      is_default: true,
      updated_at: new Date().toISOString(),
    };

    // Upsert: update if exists, insert if not
    const { data: existing } = await db
      .from('billing_addresses')
      .select('id')
      .eq('user_id', user.id)
      .eq('is_default', true)
      .maybeSingle();

    let savedAddress;
    if (existing?.id) {
      const { data, error } = await db
        .from('billing_addresses')
        .update(addressPayload)
        .eq('id', existing.id)
        .select()
        .single();
      if (error) throw error;
      savedAddress = data;
    } else {
      const { data, error } = await db
        .from('billing_addresses')
        .insert({ ...addressPayload, created_at: new Date().toISOString() })
        .select()
        .single();
      if (error) throw error;
      savedAddress = data;
    }

    return NextResponse.json({ success: true, address: savedAddress });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
