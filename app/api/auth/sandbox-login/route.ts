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
      return NextResponse.json({
        code: "SANDBOX_NOT_CONFIGURED",
        error: "Set SUPABASE_SANDBOX_EMAIL and SUPABASE_SANDBOX_PASSWORD in .env.local, then restart the app.",
      }, { status: 503 });
    }

    const auth = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await auth.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      return NextResponse.json({
        code: "SANDBOX_AUTH_FAILED",
        error: "Check that the configured Supabase user exists and that its password is correct.",
      }, { status: 503 });
    }

    const service = createServiceClient();
    const { data: profile, error: profileError } = await service
      .from("profiles")
      .select("organisation_id,role")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (!profile) {
      return NextResponse.json({
        code: "SANDBOX_ACCOUNT_MISCONFIGURED",
        error: "The configured user needs a profile with the viewer role in a sandbox organisation.",
      }, { status: 503 });
    }

    const { data: organisation, error: organisationError } = await service
      .from("organisations")
      .select("is_public_sandbox")
      .eq("id", profile.organisation_id)
      .maybeSingle();
    if (organisationError) throw new Error(organisationError.message);
    if (!isPublicSandboxViewer(profile, organisation)) {
      return NextResponse.json({
        code: "SANDBOX_ACCOUNT_MISCONFIGURED",
        error: "The configured user must have the viewer role and belong to an organisation marked as a public sandbox.",
      }, { status: 503 });
    }

    return NextResponse.json({ session: data.session });
  } catch (error) {
    console.error("Sandbox login failed", error instanceof Error ? error.message : String(error));
    return NextResponse.json({
      code: "SANDBOX_SERVICE_ERROR",
      error: "Check the Supabase server configuration and try again.",
    }, { status: 500 });
  }
}
