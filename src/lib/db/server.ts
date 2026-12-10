import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ZodError } from "zod";
import { organisationRoleSchema, type OrganisationRole } from "./types";

export interface ServerContext {
  supabase: SupabaseClient;
  organisationId: string;
  userId: string;
  role: OrganisationRole;
}

export interface RequestActor {
  supabase: SupabaseClient;
  userId: string;
  email: string | null;
}

export type AccessLevel = "read" | "write" | "owner";

export class RequestAuthError extends Error {
  constructor(message: string, readonly status: 401 | 403) {
    super(message);
    this.name = "RequestAuthError";
  }
}

export function getRequestErrorStatus(error: unknown): number {
  if (error instanceof RequestAuthError) return error.status;
  if (error instanceof ZodError || error instanceof SyntaxError) return 400;
  return 500;
}

export function roleCanAccess(role: OrganisationRole, access: AccessLevel): boolean {
  if (access === "read") return true;
  if (access === "owner") return role === "owner";
  return role !== "viewer";
}

export function isPublicSandboxViewer(
  profile: { role: string } | null,
  organisation: { is_public_sandbox: boolean } | null,
): boolean {
  return profile?.role === "viewer" && organisation?.is_public_sandbox === true;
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

export async function getRequestActor(request: Request): Promise<RequestActor> {
  const service = createServiceClient();
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    throw new RequestAuthError("Sign in to continue", 401);
  }

  const token = authorization.slice("Bearer ".length).trim();
  const { data, error } = await service.auth.getUser(token);
  if (error || !data.user) throw new RequestAuthError("Invalid or expired session", 401);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) throw new Error("Supabase public environment variables are not configured");
  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  return { supabase, userId: data.user.id, email: data.user.email ?? null };
}

export async function getServerContext(
  request: Request,
  access: AccessLevel = "read",
): Promise<ServerContext> {
  const service = createServiceClient();
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    throw new RequestAuthError("Sign in to continue", 401);
  }

  const token = authorization.slice("Bearer ".length).trim();
  const { data, error } = await service.auth.getUser(token);
  if (error || !data.user) throw new RequestAuthError("Invalid or expired session", 401);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) throw new Error("Supabase public environment variables are not configured");
  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("organisation_id,role")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  if (!profile) throw new RequestAuthError("User is not assigned to an organisation", 403);

  const role = organisationRoleSchema.parse(profile.role);
  if (!roleCanAccess(role, access)) {
    throw new RequestAuthError(
      access === "owner" ? "Only an owner can perform this action" : "This account is read-only",
      403,
    );
  }

  return { supabase, organisationId: profile.organisation_id, userId: data.user.id, role };
}
