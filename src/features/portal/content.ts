import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { AUDIT_ACTIONS, writeAudit } from "@/features/admin/audit";
import type { AdminUser } from "@/features/admin/authorize";

type Actor = Pick<AdminUser, "id" | "email">;

/** What students see inside a course they have access to. */
export function getCourseContent(db: PrismaClient, programmeId: string) {
  return Promise.all([
    db.courseModule.findMany({
      where: { programmeId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: { materials: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: materialSelect } },
    }),
    db.courseMaterial.findMany({
      where: { programmeId, moduleId: null },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: materialSelect,
    }),
    db.courseAnnouncement.findMany({ where: { programmeId }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.courseBatch.findMany({ where: { programmeId }, orderBy: [{ startsOn: "asc" }, { createdAt: "asc" }] }),
  ]).then(([modules, looseMaterials, announcements, batches]) => ({ modules, looseMaterials, announcements, batches }));
}

/** Never selects the private URL or file bytes: those are served by access-checked routes. */
const materialSelect = {
  id: true,
  kind: true,
  title: true,
  description: true,
  fileName: true,
  fileSize: true,
  createdAt: true,
} as const;

// ---------------------------------------------------------------------------
// Uploads
// ---------------------------------------------------------------------------

/** Vercel accepts request bodies up to 4.5 MB, so files are limited to 4 MB. Videos are added as links. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

const FILE_TYPES: Array<{ ext: string; mime: string; magic?: number[] }> = [
  { ext: "pdf", mime: "application/pdf", magic: [0x25, 0x50, 0x44, 0x46] },
  { ext: "png", mime: "image/png", magic: [0x89, 0x50, 0x4e, 0x47] },
  { ext: "jpg", mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  { ext: "jpeg", mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  { ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", magic: [0x50, 0x4b, 0x03, 0x04] },
  { ext: "pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", magic: [0x50, 0x4b, 0x03, 0x04] },
  { ext: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", magic: [0x50, 0x4b, 0x03, 0x04] },
  { ext: "zip", mime: "application/zip", magic: [0x50, 0x4b, 0x03, 0x04] },
  { ext: "txt", mime: "text/plain" },
];
export const ALLOWED_EXTENSIONS = FILE_TYPES.map((t) => `.${t.ext}`).join(",");

/**
 * Checks an uploaded file by size, extension AND its first bytes (so a renamed
 * program can't pretend to be a PDF). Returns a safe file name and content type.
 */
export function checkUpload(name: string, bytes: Uint8Array): { ok: true; fileName: string; mime: string } | { ok: false; error: string } {
  if (bytes.length === 0) return { ok: false, error: "The file is empty." };
  if (bytes.length > MAX_FILE_BYTES) return { ok: false, error: "Files must be 4 MB or smaller. Add videos and large files as links instead." };
  const ext = name.toLowerCase().split(".").pop() ?? "";
  const type = FILE_TYPES.find((t) => t.ext === ext);
  if (!type) return { ok: false, error: "Allowed files: PDF, Word, PowerPoint, Excel, ZIP, PNG, JPG or text." };
  if (type.magic && !type.magic.every((b, i) => bytes[i] === b)) return { ok: false, error: "This file's contents don't match its type." };
  if (!type.magic && bytes.subarray(0, 4096).some((b) => b === 0)) return { ok: false, error: "This doesn't look like a text file." };
  const base = name
    .replace(/\.[^.]+$/, "")
    .normalize("NFKD")
    .replace(/[^\w\- ]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);
  return { ok: true, fileName: `${base || "file"}.${type.ext}`, mime: type.mime };
}

// ---------------------------------------------------------------------------
// Staff management of the learning area
// ---------------------------------------------------------------------------

const text = (max: number, label: string, min = 1) =>
  z
    .string()
    .trim()
    .min(min, { error: `Please enter ${label}.` })
    .max(max, { error: `${label[0].toUpperCase()}${label.slice(1)} must be ${max} characters or fewer.` });
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);
const httpsUrl = z
  .string()
  .trim()
  .max(1000)
  .refine((v) => {
    try {
      return new URL(v).protocol === "https:";
    } catch {
      return false;
    }
  }, { error: "Please enter a full web address starting with https://" });

export const moduleSchema = z.object({
  title: text(150, "a title"),
  description: optional(5000),
  sortOrder: z.coerce.number().int().min(0).max(9999).catch(0),
});
export const linkMaterialSchema = z.object({
  kind: z.enum(["RECORDING", "LINK"]),
  title: text(150, "a title"),
  description: optional(1000),
  url: httpsUrl,
  moduleId: optional(40),
  sortOrder: z.coerce.number().int().min(0).max(9999).catch(0),
});
export const fileMaterialSchema = z.object({
  title: text(150, "a title"),
  description: optional(1000),
  moduleId: optional(40),
  sortOrder: z.coerce.number().int().min(0).max(9999).catch(0),
});
export const announcementSchema = z.object({ title: text(150, "a title"), body: text(5000, "the announcement") });
export const batchSchema = z.object({
  name: text(100, "a batch name"),
  startsOn: z.iso.date().optional().or(z.literal("")).transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null)),
  endsOn: z.iso.date().optional().or(z.literal("")).transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null)),
  schedule: optional(200),
  notes: optional(1000),
});

const audit = (db: PrismaClient, actor: Actor, programmeId: string, change: string) =>
  writeAudit(db, actor, AUDIT_ACTIONS.courseContentChanged, { type: "programme", id: programmeId }, { change });

async function moduleBelongs(db: PrismaClient, programmeId: string, moduleId: string | null) {
  if (!moduleId) return true;
  return (await db.courseModule.count({ where: { id: moduleId, programmeId } })) === 1;
}

export async function addModule(db: PrismaClient, actor: Actor, programmeId: string, input: z.output<typeof moduleSchema>) {
  await db.courseModule.create({ data: { programmeId, ...input } });
  await audit(db, actor, programmeId, "module_added");
}

export async function updateModule(db: PrismaClient, actor: Actor, programmeId: string, moduleId: string, input: z.output<typeof moduleSchema>) {
  const { count } = await db.courseModule.updateMany({ where: { id: moduleId, programmeId }, data: input });
  if (count) await audit(db, actor, programmeId, "module_updated");
  return count === 1;
}

export async function deleteModule(db: PrismaClient, actor: Actor, programmeId: string, moduleId: string) {
  // Its materials stay in the course (moved to "Other materials").
  const { count } = await db.courseModule.deleteMany({ where: { id: moduleId, programmeId } });
  if (count) await audit(db, actor, programmeId, "module_deleted");
  return count === 1;
}

export async function addLinkMaterial(db: PrismaClient, actor: Actor, programmeId: string, input: z.output<typeof linkMaterialSchema>) {
  if (!(await moduleBelongs(db, programmeId, input.moduleId))) return false;
  await db.courseMaterial.create({ data: { programmeId, ...input } });
  await audit(db, actor, programmeId, input.kind === "RECORDING" ? "recording_added" : "link_added");
  return true;
}

export async function addFileMaterial(
  db: PrismaClient,
  actor: Actor,
  programmeId: string,
  input: z.output<typeof fileMaterialSchema>,
  file: { fileName: string; mime: string; bytes: Uint8Array },
) {
  if (!(await moduleBelongs(db, programmeId, input.moduleId))) return false;
  await db.courseMaterial.create({
    data: {
      programmeId,
      kind: "FILE",
      ...input,
      fileName: file.fileName,
      fileType: file.mime,
      fileSize: file.bytes.length,
      file: { create: { data: Buffer.from(file.bytes) } },
    },
  });
  await audit(db, actor, programmeId, "file_uploaded");
  return true;
}

export async function deleteMaterial(db: PrismaClient, actor: Actor, programmeId: string, materialId: string) {
  const { count } = await db.courseMaterial.deleteMany({ where: { id: materialId, programmeId } });
  if (count) await audit(db, actor, programmeId, "material_deleted");
  return count === 1;
}

export async function addAnnouncement(db: PrismaClient, actor: Actor, programmeId: string, input: z.output<typeof announcementSchema>) {
  await db.courseAnnouncement.create({ data: { programmeId, ...input, authorEmail: actor.email } });
  await audit(db, actor, programmeId, "announcement_added");
}

export async function deleteAnnouncement(db: PrismaClient, actor: Actor, programmeId: string, id: string) {
  const { count } = await db.courseAnnouncement.deleteMany({ where: { id, programmeId } });
  if (count) await audit(db, actor, programmeId, "announcement_deleted");
  return count === 1;
}

export async function addBatch(db: PrismaClient, actor: Actor, programmeId: string, input: z.output<typeof batchSchema>) {
  await db.courseBatch.create({ data: { programmeId, ...input } });
  await audit(db, actor, programmeId, "batch_added");
}

export async function deleteBatch(db: PrismaClient, actor: Actor, programmeId: string, id: string) {
  const { count } = await db.courseBatch.deleteMany({ where: { id, programmeId } });
  if (count) await audit(db, actor, programmeId, "batch_deleted");
  return count === 1;
}

const sizeFmt = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
export const formatBytes = (n: number) => (n >= 1024 * 1024 ? `${sizeFmt.format(n / 1024 / 1024)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
