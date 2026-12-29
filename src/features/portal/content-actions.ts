"use server";

import { refresh } from "next/cache";
import { getDb } from "@/lib/db";
import type { AdminUser } from "@/features/admin/authorize";
import { getAdminUser } from "@/features/admin/session";
import { idSchema } from "./admin";
import {
  announcementSchema,
  batchSchema,
  checkUpload,
  createStarterStructure,
  lessonSchema,
  materialSchema,
  moduleSchema,
  moveItem,
  removeItem,
  saveAnnouncement,
  saveBatch,
  saveLesson,
  saveMaterial,
  saveModule,
  setPublished,
  type Result,
  type Upload,
} from "./content";
import { CONTENT_TYPES, REMOVABLE_TYPES, type ContentType, type RemovableType } from "./content-types";

export type SaveState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> };

/** An error rather than a redirect, so text someone has typed stays on their screen. */
const SIGNED_OUT: SaveState = { error: "You are signed out. Sign in again in another tab, then come back here and save. Your text is still on this page." };
const INVALID: SaveState = { error: "Invalid request." };

async function run(ids: Array<string | null>, work: (actor: AdminUser) => Promise<Result>): Promise<SaveState> {
  const actor = await getAdminUser();
  if (!actor) return SIGNED_OUT;
  if (ids.some((id) => id !== null && !idSchema.safeParse(id).success)) return INVALID;
  const result = await work(actor);
  if (!result.ok) return { error: result.error, fieldErrors: result.field ? { [result.field]: result.error } : undefined };
  refresh();
  return { ok: true };
}

type Parsed<T> = { success: true; data: T } | { success: false; error: { issues: Array<{ path: PropertyKey[]; message: string }> } };

/** Checks a form, then saves it. */
async function save<T>(parsed: Parsed<T>, ids: Array<string | null>, work: (actor: AdminUser, input: T) => Promise<Result>): Promise<SaveState> {
  if (parsed.success) return run(ids, (actor) => work(actor, parsed.data));
  if (!(await getAdminUser())) return SIGNED_OUT;
  const fieldErrors: Record<string, string> = {};
  for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { error: "Please correct the highlighted fields.", fieldErrors };
}

const fields = (formData: FormData) => Object.fromEntries([...formData].filter(([, v]) => typeof v === "string"));

export async function saveModuleAction(programmeId: string, id: string | null, formData: FormData): Promise<SaveState> {
  return save(moduleSchema.safeParse(fields(formData)), [programmeId, id], (actor, input) => saveModule(getDb(), actor, programmeId, id, input));
}

export async function saveLessonAction(programmeId: string, id: string | null, formData: FormData): Promise<SaveState> {
  return save(lessonSchema.safeParse(fields(formData)), [programmeId, id], (actor, input) => saveLesson(getDb(), actor, programmeId, id, input));
}

export async function saveMaterialAction(programmeId: string, id: string | null, formData: FormData): Promise<SaveState> {
  return save(materialSchema.safeParse(fields(formData)), [programmeId, id], async (actor, input) => {
    let upload: Upload | null = null;
    const file = formData.get("file");
    if (input.source === "FILE" && file instanceof File && file.size > 0) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const check = checkUpload(file.name, bytes);
      if (!check.ok) return { ok: false, error: check.error, field: "file" };
      upload = { fileName: check.fileName, mime: check.mime, bytes };
    }
    return saveMaterial(getDb(), actor, programmeId, id, input, upload);
  });
}

export async function saveAnnouncementAction(programmeId: string, id: string | null, formData: FormData): Promise<SaveState> {
  return save(announcementSchema.safeParse(fields(formData)), [programmeId, id], (actor, input) => saveAnnouncement(getDb(), actor, programmeId, id, input));
}

export async function saveBatchAction(programmeId: string, id: string | null, formData: FormData): Promise<SaveState> {
  return save(batchSchema.safeParse(fields(formData)), [programmeId, id], (actor, input) => saveBatch(getDb(), actor, programmeId, id, input));
}

export async function setPublishedAction(programmeId: string, type: ContentType, id: string, published: boolean): Promise<SaveState> {
  if (!CONTENT_TYPES.includes(type) || typeof published !== "boolean") return INVALID;
  return run([programmeId, id], (actor) => setPublished(getDb(), actor, programmeId, type, id, published));
}

export async function moveItemAction(programmeId: string, type: ContentType, id: string, direction: "up" | "down"): Promise<SaveState> {
  if (!CONTENT_TYPES.includes(type) || (direction !== "up" && direction !== "down")) return INVALID;
  return run([programmeId, id], (actor) => moveItem(getDb(), actor, programmeId, type, id, direction));
}

export async function removeItemAction(programmeId: string, type: RemovableType, id: string): Promise<SaveState> {
  if (!REMOVABLE_TYPES.includes(type)) return INVALID;
  return run([programmeId, id], (actor) => removeItem(getDb(), actor, programmeId, type, id));
}

export async function createStarterStructureAction(programmeId: string): Promise<SaveState> {
  return run([programmeId], (actor) => createStarterStructure(getDb(), actor, programmeId));
}
