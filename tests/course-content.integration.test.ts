import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { COURSE_MODULES } from "@/content/course-structure";
import { deleteProgramme } from "@/features/content/programmes";
import { PrismaClient } from "@/generated/prisma/client";
import { sslFor } from "@/lib/db-ssl";
import {
  batchDates,
  batchSchema,
  checkUpload,
  createStarterStructure,
  findVisibleMaterial,
  getCourseContent,
  getEditableContent,
  getLesson,
  lessonSchema,
  materialSchema,
  moveItem,
  removeItem,
  saveAnnouncement,
  saveBatch,
  saveLesson,
  saveMaterial,
  saveModule,
  setPublished,
} from "@/features/portal/content";
import { MAX_FILE_BYTES } from "@/features/portal/content-types";

const bytes = (s: string) => new TextEncoder().encode(s);
const material = (over: Record<string, unknown> = {}) => materialSchema.parse({ title: "Item", category: "NOTES", source: "TEXT", body: "Some notes", place: "", ...over });

describe("course content validation (no database)", () => {
  it("accepts only https links without sign-in details in them", () => {
    const url = (v: string) => materialSchema.safeParse({ title: "x", category: "LINK", source: "LINK", url: v }).success;
    expect(url("https://youtu.be/abc")).toBe(true);
    expect(url("")).toBe(true); // a placeholder
    for (const bad of ["http://example.com", "javascript:alert(1)", "data:text/html,x", "https://user:pw@example.com", "example.com"]) expect(url(bad)).toBe(false);
  });

  it("rejects empty titles, oversized text, unknown types and malformed places", () => {
    expect(lessonSchema.safeParse({ title: "  ", moduleId: "m" }).success).toBe(false);
    expect(lessonSchema.safeParse({ title: "x", moduleId: "m", body: "a".repeat(50_001) }).success).toBe(false);
    expect(materialSchema.safeParse({ title: "x", category: "OTHER", source: "TEXT" }).success).toBe(false);
    expect(materialSchema.safeParse({ title: "x", category: "NOTES", source: "TEXT", place: "lesson:'; drop" }).success).toBe(false);
  });

  it("rejects a batch that ends before it starts, and shows only the dates that are known", () => {
    expect(batchSchema.safeParse({ name: "B", startsOn: "2027-02-01", endsOn: "2027-01-01" }).success).toBe(false);
    expect(batchSchema.safeParse({ name: "B", startsOn: "2027-02-30" }).success).toBe(false);
    expect(batchSchema.safeParse({ name: "B", startsOn: "", endsOn: "" }).success).toBe(true);
    const f = (d: Date) => d.toISOString().slice(0, 10);
    const d = new Date("2027-01-05");
    expect(batchDates({ startsOn: d, endsOn: null }, f)).toBe("Starts 2027-01-05");
    expect(batchDates({ startsOn: null, endsOn: null }, f)).toBeNull();
  });

  it("checks uploads by content, and keeps Urdu file names", () => {
    expect(checkUpload("virus.pdf", bytes("MZ not a pdf"))).toMatchObject({ ok: false });
    expect(checkUpload("page.html", bytes("<script>"))).toMatchObject({ ok: false });
    expect(checkUpload("big.txt", new Uint8Array(MAX_FILE_BYTES + 1).fill(65))).toMatchObject({ ok: false });
    expect(checkUpload("سبق ایک.pdf", bytes("%PDF-1.7"))).toEqual({ ok: true, fileName: "سبق-ایک.pdf", mime: "application/pdf" });
    expect(checkUpload('../../a"b\r\n.csv', bytes("a,b"))).toMatchObject({ ok: true, fileName: "ab.csv" });
  });
});

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("course content (PostgreSQL)", () => {
  let db: PrismaClient;
  const tag = randomUUID().slice(0, 8);
  const staff = { id: null as unknown as string, email: `content-${tag}@aida.test` };
  const programmeIds: string[] = [];
  let course: string;

  const newCourse = async () => {
    const p = await db.programme.create({ data: { slug: `content-${randomUUID().slice(0, 12)}`, title: "Test course" } });
    programmeIds.push(p.id);
    return p.id;
  };
  const ok = async (r: Promise<{ ok: boolean }>) => expect(await r).toEqual({ ok: true });
  const edit = () => getEditableContent(db, course);
  /** A shown module, with a shown lesson, with a shown item. */
  const shownLesson = async () => {
    await ok(saveModule(db, staff, course, null, { title: "Module A", description: null }));
    const moduleId = (await edit()).modules[0].id;
    await ok(saveLesson(db, staff, course, null, { title: "Lesson A", summary: null, body: "Text", moduleId }));
    const lessonId = (await edit()).modules[0].lessons[0].id;
    await ok(saveMaterial(db, staff, course, null, material({ place: `lesson:${lessonId}` }), null));
    const materialId = (await edit()).modules[0].lessons[0].materials[0].id;
    await ok(setPublished(db, staff, course, "module", moduleId, true));
    await ok(setPublished(db, staff, course, "lesson", lessonId, true));
    await ok(setPublished(db, staff, course, "material", materialId, true));
    return { moduleId, lessonId, materialId };
  };

  beforeAll(() => {
    db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: url!, max: Number(process.env.DATABASE_POOL_MAX) || undefined, ssl: sslFor(url!) }),
      transactionOptions: { maxWait: 10_000, timeout: 20_000 },
    });
  });
  beforeEach(async () => {
    course = await newCourse();
  });
  afterAll(async () => {
    await db.programme.deleteMany({ where: { id: { in: programmeIds } } });
    await db.auditLog.deleteMany({ where: { actorEmail: staff.email } });
    await db.$disconnect();
  });

  it("creates the confirmed modules with empty placeholders, all hidden, only once", async () => {
    await ok(createStarterStructure(db, staff, course));
    const content = await edit();
    expect(content.modules.map((m) => m.title)).toEqual([...COURSE_MODULES]);
    expect(content.totals).toEqual({ items: 50, ready: 0 });
    for (const m of content.modules) {
      expect(m.published).toBe(false);
      expect(m.lessons).toHaveLength(1);
      expect(m.lessons[0].title).toMatch(/^\[Placeholder\]/);
      expect(m.lessons[0].materials.map((x) => x.category)).toEqual(["NOTES", "DOWNLOAD", "PROJECT_FILE", "TEMPLATE", "EXERCISE"]);
    }
    expect((await getCourseContent(db, course)).modules).toEqual([]); // students see none of it
    expect(await createStarterStructure(db, staff, course)).toMatchObject({ ok: false });
  });

  it("refuses to show placeholders or empty items to students", async () => {
    await ok(createStarterStructure(db, staff, course));
    const lesson = (await edit()).modules[0].lessons[0];
    expect(await setPublished(db, staff, course, "lesson", lesson.id, true)).toMatchObject({ ok: false });
    const item = lesson.materials[0];
    await ok(saveMaterial(db, staff, course, item.id, material({ title: "Real notes", source: "FILE", place: `lesson:${lesson.id}` }), null));
    expect(await setPublished(db, staff, course, "material", item.id, true)).toMatchObject({ ok: false, error: expect.stringContaining("Add the content first") });
  });

  it("shows an item only while the item, its lesson and its module are all shown", async () => {
    const ids = await shownLesson();
    expect(await findVisibleMaterial(db, ids.materialId)).toMatchObject({ programmeId: course });
    expect((await getLesson(db, course, ids.lessonId))?.materials).toHaveLength(1);
    for (const [type, id] of [["module", ids.moduleId], ["lesson", ids.lessonId], ["material", ids.materialId]] as const) {
      await ok(setPublished(db, staff, course, type, id, false));
      expect(await findVisibleMaterial(db, ids.materialId)).toBeNull();
      if (type !== "material") expect(await getLesson(db, course, ids.lessonId)).toBeNull();
      expect(await getLesson(db, course, ids.lessonId, { all: true })).not.toBeNull(); // staff preview
      await ok(setPublished(db, staff, course, type, id, true));
    }
    // A lesson can't be opened through another course.
    expect(await getLesson(db, await newCourse(), ids.lessonId)).toBeNull();
  });

  it("never hands a private link to the student pages", async () => {
    await ok(saveMaterial(db, staff, course, null, material({ category: "RECORDING", source: "LINK", url: "https://private.example/video" }), null));
    const item = (await edit()).looseMaterials[0];
    expect(item).toMatchObject({ kind: "RECORDING", url: "https://private.example/video" });
    await ok(setPublished(db, staff, course, "material", item.id, true));
    const seen = await getCourseContent(db, course);
    expect(seen.looseMaterials[0]).toMatchObject({ title: "Item", ready: true });
    expect(JSON.stringify(seen)).not.toContain("private.example");
  });

  it("keeps an uploaded file when other details are edited, replaces it on request, and removes it when switched to text", async () => {
    const file = (text: string) => ({ fileName: "a.txt", mime: "text/plain", bytes: bytes(text) });
    await ok(saveMaterial(db, staff, course, null, material({ source: "FILE" }), file("one")));
    const id = (await edit()).looseMaterials[0].id;
    const stored = async () => (await db.courseFile.findUnique({ where: { materialId: id } }))?.data;
    await ok(saveMaterial(db, staff, course, id, material({ source: "FILE", title: "Renamed" }), null));
    expect(Buffer.from((await stored())!).toString()).toBe("one");
    await ok(saveMaterial(db, staff, course, id, material({ source: "FILE" }), file("two")));
    expect(Buffer.from((await stored())!).toString()).toBe("two");
    await ok(setPublished(db, staff, course, "material", id, true));
    expect(await saveMaterial(db, staff, course, id, material({ source: "TEXT", body: "" }), null)).toMatchObject({ ok: false }); // would empty a shown item
    expect(Buffer.from((await stored())!).toString()).toBe("two");
    await ok(saveMaterial(db, staff, course, id, material({ source: "TEXT", body: "Now text" }), null));
    expect(await stored()).toBeUndefined();
    expect((await edit()).looseMaterials[0]).toMatchObject({ kind: "TEXT", fileName: null, fileSize: null });
  });

  it("reorders, and moves items and lessons to the end of their new place", async () => {
    for (const title of ["A", "B", "C"]) await ok(saveModule(db, staff, course, null, { title, description: null }));
    const titles = async () => (await edit()).modules.map((m) => m.title).join("");
    const id = async (t: string) => (await edit()).modules.find((m) => m.title === t)!.id;
    await ok(moveItem(db, staff, course, "module", await id("C"), "up"));
    expect(await titles()).toBe("ACB");
    await ok(moveItem(db, staff, course, "module", await id("A"), "up")); // already first
    expect(await titles()).toBe("ACB");
    const [a, c, b] = [await id("A"), await id("C"), await id("B")];
    await Promise.all([moveItem(db, staff, course, "module", b, "up"), moveItem(db, staff, course, "module", a, "down")]); // two staff at once
    expect([...(await titles())].sort().join("")).toBe("ABC");
    expect(new Set((await db.courseModule.findMany({ where: { programmeId: course } })).map((m) => m.sortOrder)).size).toBe(3);

    for (const [title, moduleId] of [["L1", a], ["L2", c]]) await ok(saveLesson(db, staff, course, null, { title, summary: null, body: null, moduleId }));
    const l1 = (await edit()).modules.find((m) => m.id === a)!.lessons[0];
    await ok(saveLesson(db, staff, course, l1.id, { title: "L1", summary: null, body: null, moduleId: c }));
    expect((await edit()).modules.find((m) => m.id === c)!.lessons.map((l) => l.title)).toEqual(["L2", "L1"]);
  });

  it("links lessons in course order, across modules", async () => {
    for (const title of ["A", "B"]) await ok(saveModule(db, staff, course, null, { title, description: null }));
    const [a, b] = (await edit()).modules.map((m) => m.id);
    for (const [title, moduleId] of [["1", a], ["2", a], ["3", b]]) await ok(saveLesson(db, staff, course, null, { title, summary: null, body: null, moduleId }));
    const ids = (await edit()).modules.flatMap((m) => m.lessons.map((l) => l.id));
    const middle = await getLesson(db, course, ids[1], { all: true });
    expect([middle?.previous?.title, middle?.next?.title]).toEqual(["1", "3"]);
  });

  it("won't delete a module or lesson that still has content, or a course with a learning area", async () => {
    const ids = await shownLesson();
    expect(await removeItem(db, staff, course, "module", ids.moduleId)).toMatchObject({ ok: false });
    expect(await removeItem(db, staff, course, "lesson", ids.lessonId)).toMatchObject({ ok: false });
    expect(await deleteProgramme(db, { ...staff, name: "", role: "admin" }, course)).toBe("has_content");
    await expect(db.courseModule.delete({ where: { id: ids.moduleId } })).rejects.toThrow(); // the database refuses too
    await ok(removeItem(db, staff, course, "material", ids.materialId));
    await ok(removeItem(db, staff, course, "lesson", ids.lessonId));
    await ok(removeItem(db, staff, course, "module", ids.moduleId));
    expect(await removeItem(db, staff, course, "module", ids.moduleId)).toMatchObject({ ok: false });
  });

  it("can't change or attach to content of another course", async () => {
    const ids = await shownLesson();
    const other = await newCourse();
    expect(await saveModule(db, staff, other, ids.moduleId, { title: "Stolen", description: null })).toMatchObject({ ok: false });
    expect(await setPublished(db, staff, other, "lesson", ids.lessonId, false)).toMatchObject({ ok: false });
    expect(await removeItem(db, staff, other, "material", ids.materialId)).toMatchObject({ ok: false });
    expect(await saveMaterial(db, staff, other, null, material({ place: `lesson:${ids.lessonId}` }), null)).toMatchObject({ ok: false });
    expect(await saveLesson(db, staff, other, null, { title: "x", summary: null, body: null, moduleId: ids.moduleId })).toMatchObject({ ok: false });
    expect(await saveModule(db, staff, "does-not-exist", null, { title: "x", description: null })).toMatchObject({ ok: false });
    expect((await edit()).modules[0]).toMatchObject({ title: "Module A", published: true });
  });

  it("edits announcements and batches, and records every change without its text", async () => {
    await ok(saveAnnouncement(db, staff, course, null, { title: "Old", body: "Secret plan" }));
    const a = (await getCourseContent(db, course)).announcements[0];
    await ok(saveAnnouncement(db, staff, course, a.id, { title: "New", body: "Changed" }));
    await ok(saveBatch(db, staff, course, null, batchSchema.parse({ name: "Batch 1" })));
    const b = (await getCourseContent(db, course)).batches[0];
    await ok(saveBatch(db, staff, course, b.id, batchSchema.parse({ name: "Batch 1", startsOn: "2027-01-05", endsOn: "2027-02-05" })));
    await expect(db.courseBatch.update({ where: { id: b.id }, data: { endsOn: new Date("2026-01-01") } })).rejects.toThrow(/course_batches_dates/);
    expect(await getCourseContent(db, course)).toMatchObject({ announcements: [{ title: "New" }], batches: [{ startsOn: new Date("2027-01-05") }] });
    const log = await db.auditLog.findMany({ where: { targetId: course }, orderBy: { createdAt: "asc" } });
    expect(log.map((l) => (l.details as { change: string }).change)).toEqual(["announcement_added", "announcement_updated", "batch_added", "batch_updated"]);
    expect(JSON.stringify(log)).not.toContain("Secret plan");
  });
});
