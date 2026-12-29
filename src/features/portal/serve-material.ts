import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";

export const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } as const;
export const isMaterialId = (id: string) => /^[a-z0-9]{20,40}$/i.test(id);
export const notFoundResponse = () => new Response("Not found", { status: 404, headers: PRIVATE_HEADERS });

type Served = { id: string; kind: string; url: string | null; fileName: string | null; fileType: string | null };

/** Sends the file, or forwards to the private link. Callers must check access first. */
export async function serveMaterial(db: PrismaClient, material: Served): Promise<Response> {
  if (material.kind !== "FILE") {
    if (!material.url) return notFoundResponse();
    return new Response(null, { status: 303, headers: { ...PRIVATE_HEADERS, Location: material.url, "Referrer-Policy": "no-referrer" } });
  }
  const file = await db.courseFile.findUnique({ where: { materialId: material.id } });
  if (!file) return notFoundResponse();
  const name = material.fileName ?? "file";
  // Older browsers read the plain name; others the full one, which may be in Urdu.
  const plain = name.replace(/[^\w.\-]/g, "_");
  const full = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(new Uint8Array(file.data), {
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": material.fileType ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="${plain}"; filename*=UTF-8''${full}`,
      "Content-Length": String(file.data.length),
      "X-Content-Type-Options": "nosniff",
    },
  });
}
