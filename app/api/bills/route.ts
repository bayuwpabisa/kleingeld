import { db } from "@/db";
import { createBill, listBillStatus } from "@/features/bills/server/bills-repo";
import { categoryProblem } from "@/features/bills/server/responses";
import { readJson, unauthorized, validationError } from "@/lib/api/http";
import { todayInJakarta } from "@/lib/date";
import { getCurrentUser } from "@/lib/session";
import { billInputSchema, billListQuerySchema } from "@/schemas/bill";

// The user always comes from the session, never from the request, and every
// query is scoped to that user (features/bills/server).

/**
 * GET /api/bills?date=YYYY-MM-DD: the user's bills with their schedule on
 * that date (the client's today, which decides what is late), earliest due
 * first.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const searchParams = new URL(request.url).searchParams;
  const query = billListQuerySchema.safeParse(Object.fromEntries(searchParams));
  if (!query.success) return validationError(query.error);

  return Response.json(await listBillStatus(db, user.id, query.data.date));
}

/**
 * POST /api/bills: adds a bill in one of the user's expense categories,
 * starting with the month whose due date is next (in Jakarta time); answers
 * 201 with its status.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const body = await readJson(request, billInputSchema);
  if (!body.ok) return body.response;

  const result = await createBill(db, user.id, body.data, todayInJakarta());
  if (!result.ok) return categoryProblem(result.reason);

  return Response.json(result.data, { status: 201 });
}
