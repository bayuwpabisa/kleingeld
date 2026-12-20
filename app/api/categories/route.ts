import { db } from "@/db";
import {
  createCategory,
  listCategories,
} from "@/features/categories/server/categories-repo";
import { categoryProblem } from "@/features/categories/server/responses";
import { readJson, unauthorized } from "@/lib/api/http";
import { getCurrentUser } from "@/lib/session";
import { categoryInputSchema } from "@/schemas/category";

// The user always comes from the session, never from the request, and every
// query is scoped to that user (features/categories/server).

/** GET /api/categories: the signed-in user's categories. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  return Response.json(await listCategories(db, user.id));
}

/**
 * POST /api/categories: adds a category, answers 201 with it; 409 when its
 * type already has the name (whatever the letter case).
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const body = await readJson(request, categoryInputSchema);
  if (!body.ok) return body.response;

  const result = await createCategory(db, user.id, body.data);
  if (!result.ok) return categoryProblem(result);

  return Response.json(result.data, { status: 201 });
}
