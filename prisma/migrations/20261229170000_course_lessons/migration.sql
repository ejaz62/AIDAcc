-- Lessons inside modules, content categories, text items and hidden/visible states.
-- Adds only: nothing is deleted, and content that students can already see stays visible.

ALTER TYPE "MaterialKind" ADD VALUE 'TEXT';

CREATE TYPE "MaterialCategory" AS ENUM ('NOTES', 'RECORDING', 'DOWNLOAD', 'PROJECT_FILE', 'TEMPLATE', 'EXERCISE', 'LINK');

-- Existing rows become visible (true); new rows start hidden (false).
ALTER TABLE "course_modules" ADD COLUMN "published" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "course_modules" ALTER COLUMN "published" SET DEFAULT false;

CREATE TABLE "course_lessons" (
    "id" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "summary" VARCHAR(500),
    "body" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_lessons_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "course_lessons_moduleId_sortOrder_idx" ON "course_lessons"("moduleId", "sortOrder");
CREATE INDEX "course_lessons_programmeId_idx" ON "course_lessons"("programmeId");
ALTER TABLE "course_lessons" ADD CONSTRAINT "course_lessons_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programmes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_lessons" ADD CONSTRAINT "course_lessons_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "course_modules"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "course_materials" ADD COLUMN "lessonId" TEXT;
ALTER TABLE "course_materials" ADD COLUMN "body" TEXT;
ALTER TABLE "course_materials" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "course_materials" ADD COLUMN "published" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "course_materials" ALTER COLUMN "published" SET DEFAULT false;
ALTER TABLE "course_materials" ADD COLUMN "category" "MaterialCategory" NOT NULL DEFAULT 'DOWNLOAD';
UPDATE "course_materials" SET "category" = 'RECORDING' WHERE "kind"::text = 'RECORDING';
UPDATE "course_materials" SET "category" = 'LINK' WHERE "kind"::text = 'LINK';
CREATE INDEX "course_materials_lessonId_idx" ON "course_materials"("lessonId");
CREATE INDEX "course_materials_moduleId_idx" ON "course_materials"("moduleId");
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "course_lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- An item sits in one place only.
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_one_place" CHECK ("lessonId" IS NULL OR "moduleId" IS NULL);
-- A batch cannot end before it starts (checked for new and edited batches).
ALTER TABLE "course_batches" ADD CONSTRAINT "course_batches_dates" CHECK ("endsOn" IS NULL OR "startsOn" IS NULL OR "endsOn" >= "startsOn") NOT VALID;

-- Row Level Security: blocks Supabase's public data API, like every other table.
ALTER TABLE "course_lessons" ENABLE ROW LEVEL SECURITY;
