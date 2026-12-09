import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface ServerContext {
  supabase: SupabaseClient;
  organisationId: string;
  userId: string | null;
}

export function createServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    throw new Error("Supabase server environment variables are not configured");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getServerContext(request: Request): Promise<ServerContext> {
  const service = createServiceClient();
  const authorization = request.headers.get("authorization");

  if (authorization?.startsWith("Bearer ")) {
    const token = authorization.slice("Bearer ".length).trim();
    const { data, error } = await service.auth.getUser(token);
    if (error || !data.user) throw new Error("Invalid or missing authenticated user");

    const { data: profile, error: profileError } = await service
      .from("profiles")
      .select("organisation_id")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (profileError || !profile) throw new Error("User is not assigned to an organisation");

    return { supabase: service, organisationId: profile.organisation_id, userId: data.user.id };
  }

  const { data: demoProfile, error } = await service
    .from("profiles")
    .select("organisation_id,user_id")
    .eq("role", "owner")
    .limit(1)
    .maybeSingle();
  if (error || !demoProfile) throw new Error("No demo organisation profile is configured");

  return { supabase: service, organisationId: demoProfile.organisation_id, userId: demoProfile.user_id };
}
