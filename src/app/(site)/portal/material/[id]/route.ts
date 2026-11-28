import { getDb } from "@/lib/db";
import { hasCourseAccess } from "@/features/portal/access";
import { getPortalStudent } from "@/features/portal/session";

/**
 * Opens a recording/link or downloads a file — only for a signed-in student with
 * active access to that course. Checked on every request; nothing is cached.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const noStore = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
  if (!/^[a-z0-9]{20,40}$/i.test(id)) return new Response("Not found", { status: 404, headers: noStore });

  const student = await getPortalStudent();
  if (!student) return Response.redirect(new URL("/portal", _request.url), 303);

  const db = getDb();
  const material = await db.courseMaterial.findUnique({
    where: { id },
    select: { programmeId: true, kind: true, url: true, fileName: true, fileType: true },
  });
  if (!material || !(await hasCourseAccess(db, student.id, material.programmeId))) {
    return new Response("You don't have access to this course material.", { status: 403, headers: noStore });
  }

  if (material.kind !== "FILE") {
    if (!material.url) return new Response("Not found", { status: 404, headers: noStore });
    return new Response(null, { status: 303, headers: { ...noStore, Location: material.url, "Referrer-Policy": "no-referrer" } });
  }

  const file = await db.courseFile.findUnique({ where: { materialId: id } });
  if (!file) return new Response("Not found", { status: 404, headers: noStore });
  const name = (material.fileName ?? "file").replace(/[^\w.\-]/g, "_");
  return new Response(new Uint8Array(file.data), {
    headers: {
      ...noStore,
      "Content-Type": material.fileType ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Content-Length": String(file.data.length),
      "X-Content-Type-Options": "nosniff",
    },
  });
}
