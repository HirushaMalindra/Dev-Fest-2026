import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isPublicSandboxViewer, createServiceClient } from "../../../../src/lib/db/server";

export async function POST() {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    const email = process.env.SUPABASE_SANDBOX_EMAIL?.trim();
    const password = process.env.SUPABASE_SANDBOX_PASSWORD;
    if (!url || !anonKey || !email || !password) {
      return NextResponse.json({ error: "The read-only workspace is not configured." }, { status: 503 });
    }

    const auth = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await auth.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      return NextResponse.json({ error: "The read-only workspace is temporarily unavailable." }, { status: 503 });
    }

    const service = createServiceClient();
    const { data: profile, error: profileError } = await service
      .from("profiles")
      .select("organisation_id,role")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (!profile) return NextResponse.json({ error: "The sandbox account is not configured correctly." }, { status: 503 });

    const { data: organisation, error: organisationError } = await service
      .from("organisations")
      .select("is_public_sandbox")
      .eq("id", profile.organisation_id)
      .maybeSingle();
    if (organisationError) throw new Error(organisationError.message);
    if (!isPublicSandboxViewer(profile, organisation)) {
      return NextResponse.json({ error: "The sandbox account is not configured correctly." }, { status: 503 });
    }

    return NextResponse.json({ session: data.session });
  } catch (error) {
    console.error("Sandbox login failed", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: "The read-only workspace is temporarily unavailable." }, { status: 500 });
  }
}
