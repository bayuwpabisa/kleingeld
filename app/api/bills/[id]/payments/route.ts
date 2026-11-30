import { z } from "zod";

import { db } from "@/db";
import { payBill } from "@/features/bills/server/bills-repo";
import { payProblem } from "@/features/bills/server/responses";
import { notFound, readJson, unauthorized } from "@/lib/api/http";
import { getCurrentUser } from "@/lib/session";
import { billPaymentSchema } from "@/schemas/bill";

type Context = RouteContext<"/api/bills/[id]/payments">;

const idSchema = z.uuid();

/**
 * POST /api/bills/[id]/payments: marks the oldest unpaid month paid with an
 * expense in the bill's category; answers 201 with that transaction. 409
 * when the month is not the next one or the installment is paid off; 404
 * for a bill of another user, the same as one that does not exist.
 */
export async function POST(request: Request, context: Context) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return notFound();

  const body = await readJson(request, billPaymentSchema);
  if (!body.ok) return body.response;

  const result = await payBill(db, user.id, id, body.data);
  if (!result.ok) return payProblem(result.reason);

  return Response.json(result.data, { status: 201 });
}
