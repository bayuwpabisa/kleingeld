import { z } from "zod";

import { db } from "@/db";
import { categoryUsage } from "@/features/categories/server/categories-repo";
import { notFound, unauthorized } from "@/lib/api/http";
import { getCurrentUser } from "@/lib/session";

type Context = RouteContext<"/api/categories/[id]/usage">;

const idSchema = z.uuid();

/**
 * GET /api/categories/[id]/usage: what deleting the category touches (its
 * transactions, bills and budget, and whether it is the last of its type),
 * for the delete dialog. 404 for a category the user does not have.
 */
export async function GET(_request: Request, context: Context) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return notFound();

  const usage = await categoryUsage(db, user.id, id);
  return usage ? Response.json(usage) : notFound();
}
