import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { COURSE_MODULES, isPlaceholder, PLACEHOLDER_ITEMS, PLACEHOLDER_LESSON } from "@/content/course-structure";
import { AUDIT_ACTIONS, writeAudit } from "@/features/admin/audit";
import type { AdminUser } from "@/features/admin/authorize";
import { MATERIAL_CATEGORIES, MATERIAL_SOURCES, MAX_FILE_BYTES, type ContentType, type RemovableType } from "./content-types";

type Actor = Pick<AdminUser, "id" | "email">;
type Tx = Prisma.TransactionClient;
export type Result = { ok: true } | { ok: false; error: string; field?: string };

const GONE: Result = { ok: false, error: "This item no longer exists. Refresh the page to see the latest version." };
const fail = (error: string, field?: string): Result => ({ ok: false, error, field });

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

const byOrder = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }, { id: "asc" as const }];

/** Never includes file bytes. The private link is turned into `ready` before anything reaches a student page. */
const materialSelect = {
  id: true,
  moduleId: true,
  lessonId: true,
  kind: true,
  category: true,
  title: true,
  description: true,
  url: true,
  body: true,
  fileName: true,
  fileSize: true,
  published: true,
} satisfies Prisma.CourseMaterialSelect;

type MaterialRow = Prisma.CourseMaterialGetPayload<{ select: typeof materialSelect }>;

/** Whether an item has real content, as opposed to being an empty placeholder. */
export const materialReady = (m: Pick<MaterialRow, "kind" | "url" | "body" | "fileName">) =>
  Boolean(m.kind === "FILE" ? m.fileName : m.kind === "TEXT" ? m.body?.trim() : m.url);

function toStudentMaterial({ url, ...m }: MaterialRow) {
  return { ...m, body: m.kind === "TEXT" ? m.body : null, ready: materialReady({ ...m, url }) };
}
export type StudentMaterial = ReturnType<typeof toStudentMaterial>;

/** Only what students may see: the item, its lesson and its module must all be shown. */
const visibleMaterial: Prisma.CourseMaterialWhereInput = {
  published: true,
  AND: [
    { OR: [{ moduleId: null }, { module: { published: true } }] },
    { OR: [{ lessonId: null }, { lesson: { published: true, module: { published: true } } }] },
  ],
};

/** The course outline: modules, lessons (without their text) and items. `all` includes hidden content, for staff. */
export async function getCourseContent(db: PrismaClient, programmeId: string, { all = false }: { all?: boolean } = {}) {
  const shown = all ? {} : { published: true };
  const materials = { where: all ? {} : visibleMaterial, orderBy: byOrder, select: materialSelect };
  const [modules, looseMaterials, announcements, batches] = await Promise.all([
    db.courseModule.findMany({
      where: { programmeId, ...shown },
      orderBy: byOrder,
      include: {
        materials,
        lessons: {
          where: shown,
          orderBy: byOrder,
          select: { id: true, title: true, summary: true, published: true, materials: { ...materials, select: { id: true, category: true } } },
        },
      },
    }),
    db.courseMaterial.findMany({ ...materials, where: { ...materials.where, programmeId, moduleId: null, lessonId: null } }),
    db.courseAnnouncement.findMany({ where: { programmeId }, orderBy: { createdAt: "desc" }, take: all ? 200 : 20 }),
    db.courseBatch.findMany({ where: { programmeId }, orderBy: [{ startsOn: "asc" }, { createdAt: "asc" }] }),
  ]);
  return {
    modules: modules.map((m) => ({ ...m, materials: m.materials.map(toStudentMaterial) })),
    looseMaterials: looseMaterials.map(toStudentMaterial),
    announcements,
    batches,
  };
}
export type CourseContent = Awaited<ReturnType<typeof getCourseContent>>;

/** One lesson with its text and items, plus the lessons before and after it in the course. */
export async function getLesson(db: PrismaClient, programmeId: string, lessonId: string, { all = false }: { all?: boolean } = {}) {
  const shown = all ? {} : { published: true, module: { published: true } };
  const lesson = await db.courseLesson.findFirst({
    where: { id: lessonId, programmeId, ...shown },
    include: {
      module: { select: { title: true, published: true } },
      materials: { where: all ? {} : visibleMaterial, orderBy: byOrder, select: materialSelect },
    },
  });
  if (!lesson) return null;
  const modules = await db.courseModule.findMany({
    where: { programmeId, ...(all ? {} : { published: true }) },
    orderBy: byOrder,
    select: { lessons: { where: all ? {} : { published: true }, orderBy: byOrder, select: { id: true, title: true } } },
  });
  const order = modules.flatMap((m) => m.lessons);
  const at = order.findIndex((l) => l.id === lessonId);
  return {
    ...lesson,
    materials: lesson.materials.map(toStudentMaterial),
    previous: order[at - 1] ?? null,
    next: order[at + 1] ?? null,
  };
}
export type LessonContent = NonNullable<Awaited<ReturnType<typeof getLesson>>>;

/** Everything staff edit, including hidden content, lesson text and private links. */
export async function getEditableContent(db: PrismaClient, programmeId: string) {
  const materials = { orderBy: byOrder, select: materialSelect };
  const [modules, looseMaterials] = await Promise.all([
    db.courseModule.findMany({
      where: { programmeId },
      orderBy: byOrder,
      select: {
        id: true,
        title: true,
        description: true,
        published: true,
        materials,
        lessons: { orderBy: byOrder, select: { id: true, moduleId: true, title: true, summary: true, body: true, published: true, materials } },
      },
    }),
    db.courseMaterial.findMany({ ...materials, where: { programmeId, moduleId: null, lessonId: null } }),
  ]);
  const items = [...looseMaterials, ...modules.flatMap((m) => [...m.materials, ...m.lessons.flatMap((l) => l.materials)])];
  return { modules, looseMaterials, totals: { items: items.length, ready: items.filter(materialReady).length } };
}
export type EditableContent = Awaited<ReturnType<typeof getEditableContent>>;

/** The item a student asked to open, but only if it is currently shown to students. */
export function findVisibleMaterial(db: PrismaClient, id: string) {
  return db.courseMaterial.findFirst({ where: { id, ...visibleMaterial }, select: servedSelect });
}
export const findAnyMaterial = (db: PrismaClient, id: string) => db.courseMaterial.findUnique({ where: { id }, select: servedSelect });
const servedSelect = { id: true, programmeId: true, kind: true, url: true, fileName: true, fileType: true } as const;

/** "1 Jan 2027 – 31 Jan 2027", or only the part that is known. */
export function batchDates(b: { startsOn: Date | null; endsOn: Date | null }, format: (d: Date) => string) {
  if (b.startsOn && b.endsOn) return `${format(b.startsOn)} – ${format(b.endsOn)}`;
  if (b.startsOn) return `Starts ${format(b.startsOn)}`;
  return b.endsOn ? `Ends ${format(b.endsOn)}` : null;
}

// ---------------------------------------------------------------------------
// Uploads
// ---------------------------------------------------------------------------

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const FILE_TYPES: Array<{ ext: string; mime: string; magic?: number[] }> = [
  { ext: "pdf", mime: "application/pdf", magic: [0x25, 0x50, 0x44, 0x46] },
  { ext: "png", mime: "image/png", magic: [0x89, 0x50, 0x4e, 0x47] },
  { ext: "jpg", mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  { ext: "jpeg", mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  { ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", magic: ZIP },
  { ext: "pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", magic: ZIP },
  { ext: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", magic: ZIP },
  { ext: "zip", mime: "application/zip", magic: ZIP },
  { ext: "txt", mime: "text/plain" },
  { ext: "md", mime: "text/markdown" },
  { ext: "csv", mime: "text/csv" },
  { ext: "json", mime: "application/json" },
];
export const ALLOWED_EXTENSIONS = FILE_TYPES.map((t) => `.${t.ext}`).join(",");

export type Upload = { fileName: string; mime: string; bytes: Uint8Array };

/**
 * Checks an uploaded file by size, extension AND its first bytes (so a renamed
 * program can't pretend to be a PDF). Returns a safe file name and content type.
 */
export function checkUpload(name: string, bytes: Uint8Array): { ok: true; fileName: string; mime: string } | { ok: false; error: string } {
  if (bytes.length === 0) return { ok: false, error: "The file is empty." };
  if (bytes.length > MAX_FILE_BYTES) return { ok: false, error: "Files must be 4 MB or smaller. Add videos and large files as links instead." };
  const ext = name.toLowerCase().split(".").pop() ?? "";
  const type = FILE_TYPES.find((t) => t.ext === ext);
  if (!type) return { ok: false, error: "Allowed files: PDF, Word, PowerPoint, Excel, ZIP, PNG, JPG, text, Markdown, CSV or JSON." };
  if (type.magic && !type.magic.every((b, i) => bytes[i] === b)) return { ok: false, error: "This file's contents don't match its type." };
  if (!type.magic && bytes.subarray(0, 4096).some((b) => b === 0)) return { ok: false, error: "This doesn't look like a text file." };
  // Letters of any language are kept, so Urdu file names survive.
  const base = [...name.replace(/\.[^.]+$/, "").normalize("NFC").replace(/[^\p{L}\p{M}\p{N}_\- ]+/gu, "").trim().replace(/\s+/g, "-")].slice(0, 80).join("");
  return { ok: true, fileName: `${base || "file"}.${type.ext}`, mime: type.mime };
}

const sizeFmt = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
export const formatBytes = (n: number) => (n >= 1024 * 1024 ? `${sizeFmt.format(n / 1024 / 1024)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const text = (max: number, label: string) =>
  z
    .string({ error: `Please enter ${label}.` })
    .trim()
    .min(1, { error: `Please enter ${label}.` })
    .max(max, { error: `This must be ${max.toLocaleString("en-GB")} characters or fewer.` });
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `This must be ${max.toLocaleString("en-GB")} characters or fewer.` })
    .optional()
    .transform((v) => v || null);
const httpsUrl = optional(1000).refine(
  (v) => {
    if (v === null) return true;
    try {
      const u = new URL(v);
      return u.protocol === "https:" && !u.username && !u.password;
    } catch {
      return false;
    }
  },
  { error: "Please enter a full web address starting with https://" },
);
const date = z
  .union([z.literal(""), z.iso.date()], { error: "Please enter a valid date." })
  .optional()
  .transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null));

export const moduleSchema = z.object({ title: text(150, "a title"), description: optional(5000) });
export const lessonSchema = z.object({
  title: text(150, "a title"),
  summary: optional(500),
  body: optional(50_000),
  moduleId: text(40, "the module"),
});
export const materialSchema = z.object({
  title: text(150, "a title"),
  category: z.enum(MATERIAL_CATEGORIES, { error: "Please choose what this is." }),
  source: z.enum(MATERIAL_SOURCES, { error: "Please choose how to add the content." }),
  description: optional(1000),
  url: httpsUrl,
  body: optional(50_000),
  /** "" (whole course), "module:<id>" or "lesson:<id>". */
  place: z.string().regex(/^$|^(module|lesson):[a-z0-9]{8,40}$/i, { error: "Please choose where this belongs." }).default(""),
});
export const announcementSchema = z.object({ title: text(150, "a title"), body: text(5000, "the announcement") });
export const batchSchema = z
  .object({ name: text(100, "a batch name"), startsOn: date, endsOn: date, schedule: optional(200), notes: optional(1000) })
  .refine((b) => !b.startsOn || !b.endsOn || b.endsOn >= b.startsOn, { path: ["endsOn"], error: "The end date can't be before the start date." });

// ---------------------------------------------------------------------------
// Staff changes. Each runs in one transaction with its audit entry, holding a lock on
// the course so that two staff members reordering or deleting at once can't clash.
// ---------------------------------------------------------------------------

function change(db: PrismaClient, actor: Actor, programmeId: string, what: string, run: (tx: Tx) => Promise<Result>): Promise<Result> {
  return db.$transaction(async (tx) => {
    const found = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "programmes" WHERE "id" = ${programmeId} FOR UPDATE`;
    if (found.length !== 1) return fail("This course no longer exists.");
    const result = await run(tx);
    if (result.ok) await writeAudit(tx, actor, AUDIT_ACTIONS.courseContentChanged, { type: "programme", id: programmeId }, { change: what });
    return result;
  });
}

type Place = { moduleId: string | null; lessonId: string | null };
const samePlace = (a: Place, b: Place) => a.moduleId === b.moduleId && a.lessonId === b.lessonId;

const nextModule = async (tx: Tx, programmeId: string) => ((await tx.courseModule.aggregate({ where: { programmeId }, _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
const nextLesson = async (tx: Tx, moduleId: string) => ((await tx.courseLesson.aggregate({ where: { moduleId }, _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
const nextMaterial = async (tx: Tx, programmeId: string, place: Place) =>
  ((await tx.courseMaterial.aggregate({ where: { programmeId, ...place }, _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;

async function findPlace(tx: Tx, programmeId: string, place: string): Promise<Place | null> {
  if (!place) return { moduleId: null, lessonId: null };
  const [type, id] = place.split(":") as ["module" | "lesson", string];
  if (type === "module") return (await tx.courseModule.count({ where: { id, programmeId } })) ? { moduleId: id, lessonId: null } : null;
  return (await tx.courseLesson.count({ where: { id, programmeId } })) ? { moduleId: null, lessonId: id } : null;
}

export function saveModule(db: PrismaClient, actor: Actor, programmeId: string, id: string | null, input: z.output<typeof moduleSchema>) {
  return change(db, actor, programmeId, id ? "module_updated" : "module_added", async (tx) => {
    if (!id) {
      await tx.courseModule.create({ data: { programmeId, ...input, sortOrder: await nextModule(tx, programmeId) } });
      return { ok: true };
    }
    const { count } = await tx.courseModule.updateMany({ where: { id, programmeId }, data: input });
    return count ? { ok: true } : GONE;
  });
}

export function saveLesson(db: PrismaClient, actor: Actor, programmeId: string, id: string | null, input: z.output<typeof lessonSchema>) {
  return change(db, actor, programmeId, id ? "lesson_updated" : "lesson_added", async (tx) => {
    if (!(await tx.courseModule.count({ where: { id: input.moduleId, programmeId } }))) return fail("That module no longer exists.", "moduleId");
    if (!id) {
      await tx.courseLesson.create({ data: { programmeId, ...input, sortOrder: await nextLesson(tx, input.moduleId) } });
      return { ok: true };
    }
    const current = await tx.courseLesson.findFirst({ where: { id, programmeId }, select: { moduleId: true } });
    if (!current) return GONE;
    const moved = current.moduleId !== input.moduleId ? { sortOrder: await nextLesson(tx, input.moduleId) } : {};
    await tx.courseLesson.update({ where: { id }, data: { ...input, ...moved } });
    return { ok: true };
  });
}

/** Adds or edits an item. Without content it is saved as a hidden placeholder; an existing file is kept unless replaced. */
export function saveMaterial(db: PrismaClient, actor: Actor, programmeId: string, id: string | null, input: z.output<typeof materialSchema>, upload: Upload | null) {
  return change(db, actor, programmeId, id ? "material_updated" : "material_added", async (tx) => {
    const place = await findPlace(tx, programmeId, input.place);
    if (!place) return fail("That module or lesson no longer exists.", "place");
    const current = id ? await tx.courseMaterial.findFirst({ where: { id, programmeId }, select: materialSelect }) : null;
    if (id && !current) return GONE;

    const { source, title, category, description } = input;
    const keepFile = source === "FILE" && !upload && current?.kind === "FILE";
    const content = {
      kind: source === "LINK" && category === "RECORDING" ? ("RECORDING" as const) : source,
      url: source === "LINK" ? input.url : null,
      body: source === "TEXT" ? input.body : null,
      ...(keepFile ? {} : { fileName: source === "FILE" ? (upload?.fileName ?? null) : null, fileType: source === "FILE" ? (upload?.mime ?? null) : null, fileSize: source === "FILE" ? (upload?.bytes.length ?? null) : null }),
    };
    if (current?.published && !materialReady({ ...content, fileName: keepFile ? current.fileName : (content.fileName ?? null) })) {
      return fail("Students can see this item, so it can't be left empty. Add its content, or hide it first.");
    }
    if (current?.published && isPlaceholder(title)) return fail("Students can see this item, so its title can't be a placeholder.", "title");

    const data = { title, category, description, ...place, ...content };
    const moved = !current || !samePlace(current, place) ? { sortOrder: await nextMaterial(tx, programmeId, place) } : {};
    const saved = id
      ? await tx.courseMaterial.update({ where: { id }, data: { ...data, ...moved }, select: { id: true } })
      : await tx.courseMaterial.create({ data: { programmeId, ...data, ...moved }, select: { id: true } });
    if (!keepFile) {
      await tx.courseFile.deleteMany({ where: { materialId: saved.id } });
      if (source === "FILE" && upload) await tx.courseFile.create({ data: { materialId: saved.id, data: Buffer.from(upload.bytes) } });
    }
    return { ok: true };
  });
}

/** Shows an item to students, or hides it. Placeholders and empty items can't be shown. */
export function setPublished(db: PrismaClient, actor: Actor, programmeId: string, type: ContentType, id: string, published: boolean) {
  return change(db, actor, programmeId, `${type}_${published ? "shown" : "hidden"}`, async (tx) => {
    const where = { id, programmeId };
    const material = type === "material" ? await tx.courseMaterial.findFirst({ where, select: materialSelect }) : null;
    const row =
      type === "module"
        ? await tx.courseModule.findFirst({ where, select: { title: true } })
        : type === "lesson"
          ? await tx.courseLesson.findFirst({ where, select: { title: true } })
          : material;
    if (!row) return GONE;
    if (published && isPlaceholder(row.title)) return fail("This is still a placeholder. Give it a real title first.");
    if (published && material && !materialReady(material)) return fail("Add the content first. An empty item can't be shown to students.");
    const data = { published };
    if (type === "module") await tx.courseModule.update({ where: { id }, data });
    else if (type === "lesson") await tx.courseLesson.update({ where: { id }, data });
    else await tx.courseMaterial.update({ where: { id }, data });
    return { ok: true };
  });
}

/** Moves an item one place up or down among its neighbours. */
export function moveItem(db: PrismaClient, actor: Actor, programmeId: string, type: ContentType, id: string, direction: "up" | "down") {
  return change(db, actor, programmeId, `${type}_moved`, async (tx) => {
    const select = { id: true } as const;
    let siblings: Array<{ id: string }> = [];
    if (type === "module") siblings = await tx.courseModule.findMany({ where: { programmeId }, orderBy: byOrder, select });
    else if (type === "lesson") {
      const own = await tx.courseLesson.findFirst({ where: { id, programmeId }, select: { moduleId: true } });
      if (own) siblings = await tx.courseLesson.findMany({ where: own, orderBy: byOrder, select });
    } else {
      const own = await tx.courseMaterial.findFirst({ where: { id, programmeId }, select: { moduleId: true, lessonId: true } });
      if (own) siblings = await tx.courseMaterial.findMany({ where: { programmeId, ...own }, orderBy: byOrder, select });
    }
    const ids = siblings.map((s) => s.id);
    const from = ids.indexOf(id);
    if (from < 0) return GONE;
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= ids.length) return { ok: true };
    [ids[from], ids[to]] = [ids[to], ids[from]];
    for (const [sortOrder, itemId] of ids.entries()) {
      const args = { where: { id: itemId }, data: { sortOrder } };
      if (type === "module") await tx.courseModule.update(args);
      else if (type === "lesson") await tx.courseLesson.update(args);
      else await tx.courseMaterial.update(args);
    }
    return { ok: true };
  });
}

/** Removes an item for good. Modules and lessons must be empty first, so nothing inside them is ever lost by accident. */
export function removeItem(db: PrismaClient, actor: Actor, programmeId: string, type: RemovableType, id: string) {
  return change(db, actor, programmeId, `${type}_deleted`, async (tx) => {
    const where = { id, programmeId };
    if (type === "module") {
      const inside = (await tx.courseLesson.count({ where: { moduleId: id } })) + (await tx.courseMaterial.count({ where: { moduleId: id } }));
      if (inside) return fail("This module isn't empty. Move or remove what is inside it first, or hide the module.");
      return (await tx.courseModule.deleteMany({ where })).count ? { ok: true } : GONE;
    }
    if (type === "lesson") {
      if (await tx.courseMaterial.count({ where: { lessonId: id } })) return fail("This lesson isn't empty. Move or remove its items first, or hide the lesson.");
      return (await tx.courseLesson.deleteMany({ where })).count ? { ok: true } : GONE;
    }
    const { count } =
      type === "material"
        ? await tx.courseMaterial.deleteMany({ where })
        : type === "announcement"
          ? await tx.courseAnnouncement.deleteMany({ where })
          : await tx.courseBatch.deleteMany({ where });
    return count ? { ok: true } : GONE;
  });
}

export function saveAnnouncement(db: PrismaClient, actor: Actor, programmeId: string, id: string | null, input: z.output<typeof announcementSchema>) {
  return change(db, actor, programmeId, id ? "announcement_updated" : "announcement_added", async (tx) => {
    if (!id) {
      await tx.courseAnnouncement.create({ data: { programmeId, ...input, authorEmail: actor.email } });
      return { ok: true };
    }
    return (await tx.courseAnnouncement.updateMany({ where: { id, programmeId }, data: input })).count ? { ok: true } : GONE;
  });
}

export function saveBatch(db: PrismaClient, actor: Actor, programmeId: string, id: string | null, input: z.output<typeof batchSchema>) {
  return change(db, actor, programmeId, id ? "batch_updated" : "batch_added", async (tx) => {
    if (!id) {
      await tx.courseBatch.create({ data: { programmeId, ...input } });
      return { ok: true };
    }
    return (await tx.courseBatch.updateMany({ where: { id, programmeId }, data: input })).count ? { ok: true } : GONE;
  });
}

/** Creates the confirmed modules with empty, labelled placeholders. Everything starts hidden. Only for an empty course. */
export function createStarterStructure(db: PrismaClient, actor: Actor, programmeId: string) {
  return change(db, actor, programmeId, "starter_structure_added", async (tx) => {
    if (await tx.courseModule.count({ where: { programmeId } })) return fail("This course already has modules.");
    const modules = await tx.courseModule.createManyAndReturn({ data: COURSE_MODULES.map((title, sortOrder) => ({ programmeId, title, sortOrder })), select: { id: true } });
    const lessons = await tx.courseLesson.createManyAndReturn({ data: modules.map((m) => ({ programmeId, moduleId: m.id, title: PLACEHOLDER_LESSON })), select: { id: true } });
    await tx.courseMaterial.createMany({
      data: lessons.flatMap((l) => PLACEHOLDER_ITEMS.map((item, sortOrder) => ({ programmeId, lessonId: l.id, kind: "FILE" as const, ...item, sortOrder }))),
    });
    return { ok: true };
  });
}
