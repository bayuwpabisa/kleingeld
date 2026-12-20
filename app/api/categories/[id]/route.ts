import { z } from "zod";

import { db } from "@/db";
import {
  deleteCategory,
  updateCategory,
} from "@/features/categories/server/categories-repo";
import { categoryProblem } from "@/features/categories/server/responses";
import {
  notFound,
  readJson,
  unauthorized,
  validationError,
} from "@/lib/api/http";
import { getCurrentUser } from "@/lib/session";
import {
  categoryDeleteQuerySchema,
  categoryUpdateSchema,
} from "@/schemas/category";

type Context = RouteContext<"/api/categories/[id]">;

const idSchema = z.uuid();

/** The id from the URL, or null when it cannot be a category id. */
async function categoryId(context: Context) {
  const { id } = await context.params;
  return idSchema.safeParse(id).success ? id : null;
}

// A category of another user answers 404, the same as one that does not
// exist.

/** PATCH /api/categories/[id]: renames the category or changes its icon. */
export async function PATCH(request: Request, context: Context) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const id = await categoryId(context);
  if (!id) return notFound();

  const body = await readJson(request, categoryUpdateSchema);
  if (!body.ok) return body.response;

  const result = await updateCategory(db, user.id, id, body.data);
  return result.ok ? Response.json(result.data) : categoryProblem(result);
}

/**
 * DELETE /api/categories/[id]?moveTo=<id>: deletes the category and its
 * budget. A used category needs `moveTo`, where its transactions and bills
 * go. Answers 200 with what moved where; 409 when the category is used
 * without `moveTo` or is the last of its type.
 */
export async function DELETE(request: Request, context: Context) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const id = await categoryId(context);
  if (!id) return notFound();

  const query = categoryDeleteQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!query.success) return validationError(query.error);

  const result = await deleteCategory(db, user.id, id, query.data.moveTo);
  return result.ok ? Response.json(result.data) : categoryProblem(result);
}
