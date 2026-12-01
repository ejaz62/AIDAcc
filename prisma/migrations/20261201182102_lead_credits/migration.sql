-- CreateTable
CREATE TABLE "lead_credit_grants" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "searches" INTEGER NOT NULL,
    "amountPkr" INTEGER NOT NULL DEFAULT 0,
    "note" VARCHAR(200),
    "grantedByEmail" VARCHAR(254) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_credit_grants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lead_credit_grants_studentId_idx" ON "lead_credit_grants"("studentId");

-- AddForeignKey
ALTER TABLE "lead_credit_grants" ADD CONSTRAINT "lead_credit_grants_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A grant always adds at least one search.
ALTER TABLE "lead_credit_grants" ADD CONSTRAINT "lead_credit_grants_searches_positive" CHECK ("searches" > 0 AND "amountPkr" >= 0);

-- Row Level Security: blocks Supabase's public data API, like every other table.
ALTER TABLE "lead_credit_grants" ENABLE ROW LEVEL SECURITY;
