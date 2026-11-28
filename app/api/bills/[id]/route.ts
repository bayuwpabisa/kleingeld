import { z } from "zod";

import { db } from "@/db";
import { deleteBill, updateBill } from "@/features/bills/server/bills-repo";
import { updateProblem } from "@/features/bills/server/responses";
import { notFound, readJson, unauthorized } from "@/lib/api/http";
import { todayInJakarta } from "@/lib/date";
import { getCurrentUser } from "@/lib/session";
import { billUpdateSchema } from "@/schemas/bill";

type Context = RouteContext<"/api/bills/[id]">;

const idSchema = z.uuid();

/** The id from the URL, or null when it cannot be a bill id. */
async function billId(context: Context) {
  const { id } = await context.params;
  return idSchema.safeParse(id).success ? id : null;
}

// A bill of another user answers 404, the same as one that does not exist.

/**
 * PATCH /api/bills/[id]: changes the given fields (never the kind); answers
 * with the bill's status as of today in Jakarta.
 */
export async function PATCH(request: Request, context: Context) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const id = await billId(context);
  if (!id) return notFound();

  const body = await readJson(request, billUpdateSchema);
  if (!body.ok) return body.response;

  const result = await updateBill(db, user.id, id, body.data, todayInJakarta());
  return result.ok ? Response.json(result.data) : updateProblem(result.reason);
}

/**
 * DELETE /api/bills/[id]: answers 200 with what the bill was and the
 * payments it let go, which POST /api/bills/restore takes back for
 * Urungkan. The payments stay as transactions without the link.
 */
export async function DELETE(_request: Request, context: Context) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const id = await billId(context);
  if (!id) return notFound();

  const snapshot = await deleteBill(db, user.id, id);
  return snapshot ? Response.json(snapshot) : notFound();
}
