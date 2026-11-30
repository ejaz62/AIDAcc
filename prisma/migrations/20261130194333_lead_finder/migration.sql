-- CreateTable
CREATE TABLE "lead_searches" (
    "id" TEXT NOT NULL,
    "staffEmail" VARCHAR(254),
    "studentId" TEXT,
    "businessType" VARCHAR(80) NOT NULL,
    "location" VARCHAR(80) NOT NULL,
    "status" VARCHAR(10) NOT NULL,
    "resultCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_searches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lead_searches_studentId_createdAt_idx" ON "lead_searches"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "lead_searches_createdAt_idx" ON "lead_searches"("createdAt");

-- AddForeignKey
ALTER TABLE "lead_searches" ADD CONSTRAINT "lead_searches_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row Level Security: the website reaches the database only through its own server
-- (as the table owner, which bypasses RLS). Enabling RLS with no policies blocks
-- Supabase's public data API from this table, like every other table.
ALTER TABLE "lead_searches" ENABLE ROW LEVEL SECURITY;
