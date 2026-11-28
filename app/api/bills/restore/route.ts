import { db } from "@/db";
import { restoreBill } from "@/features/bills/server/bills-repo";
import { restoreProblem } from "@/features/bills/server/responses";
import { readJson, unauthorized } from "@/lib/api/http";
import { todayInJakarta } from "@/lib/date";
import { getCurrentUser } from "@/lib/session";
import { billRestoreSchema } from "@/schemas/bill";

/**
 * POST /api/bills/restore: Urungkan after DELETE /api/bills/[id]. Takes the
 * snapshot that DELETE answered and brings the bill back with the same id
 * and months, its payments linked again; answers 201 with its status as of
 * today in Jakarta. 409 when that id is taken (restored already).
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const body = await readJson(request, billRestoreSchema);
  if (!body.ok) return body.response;

  const result = await restoreBill(db, user.id, body.data, todayInJakarta());
  if (!result.ok) return restoreProblem(result.reason);

  return Response.json(result.data, { status: 201 });
}
