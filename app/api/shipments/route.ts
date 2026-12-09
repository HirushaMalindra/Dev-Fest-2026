import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerContext } from "../../../src/lib/db/server";

const createShipmentSchema = z.object({
  shipment_reference: z.string().trim().min(1).optional(),
  buyer_name: z.string().trim().min(1).optional(),
  product_description: z.string().trim().min(1).optional(),
  quantity: z.number().finite().optional(),
  currency: z.string().trim().length(3).optional(),
  destination: z.string().trim().min(1).optional(),
  incoterm: z.string().trim().min(1).optional(),
  transport_mode: z.string().trim().min(1).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = createShipmentSchema.parse(await request.json());
    const context = await getServerContext(request);

    const { data: shipment, error } = await context.supabase
      .from("shipments")
      .insert({
        organisation_id: context.organisationId,
        shipment_reference: body.shipment_reference,
        status: "draft",
        created_by: context.userId,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    if (body.buyer_name || body.product_description || body.quantity !== undefined || body.currency || body.destination || body.incoterm || body.transport_mode) {
      const partyRows = [];
      if (body.buyer_name) partyRows.push({ organisation_id: context.organisationId, shipment_id: shipment.id, party_type: "buyer", legal_name: body.buyer_name });
      if (body.destination) partyRows.push({ organisation_id: context.organisationId, shipment_id: shipment.id, party_type: "consignee", address: body.destination });
      if (partyRows.length > 0) {
        const { error: partyError } = await context.supabase.from("shipment_parties").insert(partyRows);
        if (partyError) throw new Error(partyError.message);
      }
    }

    await context.supabase.from("audit_events").insert({
      organisation_id: context.organisationId,
      actor: context.userId,
      action: "shipment.created",
      entity: "shipments",
      entity_id: shipment.id,
      before: null,
      after: shipment,
    });

    return NextResponse.json({ shipment }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const context = await getServerContext(request);
    const { data, error } = await context.supabase
      .from("shipments")
      .select("*")
      .eq("organisation_id", context.organisationId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return NextResponse.json({ shipments: data ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
