/** Course content names and limits shared by the server rules, the staff forms and the student pages. */
export const MATERIAL_CATEGORIES = ["NOTES", "RECORDING", "DOWNLOAD", "PROJECT_FILE", "TEMPLATE", "EXERCISE", "LINK"] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];
export const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  NOTES: "Notes",
  RECORDING: "Recording",
  DOWNLOAD: "Download",
  PROJECT_FILE: "Project file",
  TEMPLATE: "Template",
  EXERCISE: "Exercise",
  LINK: "Web link",
};

export const MATERIAL_SOURCES = ["TEXT", "FILE", "LINK"] as const;
export type MaterialSource = (typeof MATERIAL_SOURCES)[number];

export const CONTENT_TYPES = ["module", "lesson", "material"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];
export const REMOVABLE_TYPES = [...CONTENT_TYPES, "announcement", "batch"] as const;
export type RemovableType = (typeof REMOVABLE_TYPES)[number];

/** Vercel accepts request bodies up to 4.5 MB, so files are limited to 4 MB. Videos are added as links. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
