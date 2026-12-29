import { getDb } from "@/lib/db";
import { hasCourseAccess } from "@/features/portal/access";
import { findVisibleMaterial } from "@/features/portal/content";
import { isMaterialId, notFoundResponse, PRIVATE_HEADERS, serveMaterial } from "@/features/portal/serve-material";
import { getPortalStudent } from "@/features/portal/session";

/**
 * Opens a recording/link or downloads a file, only for a signed-in student with
 * active access to that course, and only while staff show the item to students.
 * Checked on every request; nothing is cached.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isMaterialId(id)) return notFoundResponse();
  const student = await getPortalStudent();
  if (!student) return Response.redirect(new URL("/portal", request.url), 303);
  const db = getDb();
  const material = await findVisibleMaterial(db, id);
  if (!material || !(await hasCourseAccess(db, student.id, material.programmeId))) {
    return new Response("You don't have access to this course material.", { status: 403, headers: PRIVATE_HEADERS });
  }
  return serveMaterial(db, material);
}
