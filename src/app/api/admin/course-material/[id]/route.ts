import { getDb } from "@/lib/db";
import { getAdminUser } from "@/features/admin/session";
import { findAnyMaterial } from "@/features/portal/content";
import { isMaterialId, notFoundResponse, PRIVATE_HEADERS, serveMaterial } from "@/features/portal/serve-material";

/** Lets staff open a course item, including hidden ones, to check it. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getAdminUser())) return new Response("Please sign in again.", { status: 401, headers: PRIVATE_HEADERS });
  if (!isMaterialId(id)) return notFoundResponse();
  const db = getDb();
  const material = await findAnyMaterial(db, id);
  return material ? serveMaterial(db, material) : notFoundResponse();
}
