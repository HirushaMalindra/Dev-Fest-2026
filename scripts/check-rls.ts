import { createClient } from "@supabase/supabase-js";

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

const url = requiredEnv("NEXT_PUBLIC_SUPABASE_URL");
const anonKey = requiredEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const serviceKey = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");
const token = requiredEnv("RLS_ORG_B_ACCESS_TOKEN");
const shipmentId = requiredEnv("RLS_ORG_A_SHIPMENT_ID");

const orgB = createClient(url, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { headers: { Authorization: `Bearer ${token}` } },
});
const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const [{ data: userData, error: userError }, { data: shipment, error: shipmentError }] = await Promise.all([
  orgB.auth.getUser(token),
  admin.from("shipments").select("id,organisation_id").eq("id", shipmentId).maybeSingle(),
]);
if (userError || !userData.user) throw new Error(`Organisation B token is invalid: ${userError?.message ?? "user missing"}`);
if (shipmentError) throw new Error(`Could not verify organisation A shipment: ${shipmentError.message}`);
if (!shipment) throw new Error("RLS_ORG_A_SHIPMENT_ID does not identify an existing shipment");

const { data: profile, error: profileError } = await orgB
  .from("profiles")
  .select("organisation_id")
  .eq("user_id", userData.user.id)
  .maybeSingle();
if (profileError) throw new Error(`Could not verify organisation B profile: ${profileError.message}`);
if (!profile || profile.organisation_id === shipment.organisation_id) {
  throw new Error("The access token must belong to an organisation different from the target shipment");
}

const { data: visibleRows, error: accessError } = await orgB
  .from("shipments")
  .select("id")
  .eq("id", shipment.id);
if (accessError) throw new Error(`RLS query failed unexpectedly: ${accessError.message}`);
if (visibleRows.length !== 0) throw new Error("RLS failure: organisation B can read organisation A's shipment");

console.log("PASS: organisation B cannot read organisation A's shipment through RLS.");
