-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CodeStatus" AS ENUM ('ISSUED', 'REDEEMED', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "EntitlementStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "MaterialKind" AS ENUM ('RECORDING', 'LINK', 'FILE');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateTable
CREATE TABLE "students" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "disabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_sessions" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_accounts" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_verifications" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_records" (
    "id" TEXT NOT NULL,
    "studentName" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "programmeId" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "paidOn" DATE NOT NULL,
    "method" VARCHAR(40) NOT NULL,
    "reference" VARCHAR(120) NOT NULL,
    "notes" VARCHAR(1000),
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "verifiedByEmail" VARCHAR(254),
    "verifiedAt" TIMESTAMP(3),
    "createdByEmail" VARCHAR(254) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activation_codes" (
    "id" TEXT NOT NULL,
    "codeHash" CHAR(64) NOT NULL,
    "hint" VARCHAR(8) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "programmeId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "status" "CodeStatus" NOT NULL DEFAULT 'ISSUED',
    "issuedByEmail" VARCHAR(254) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "redeemedAt" TIMESTAMP(3),
    "redeemedByStudentId" TEXT,
    "revokedAt" TIMESTAMP(3),
    "revokedByEmail" VARCHAR(254),

    CONSTRAINT "activation_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_entitlements" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "codeId" TEXT,
    "status" "EntitlementStatus" NOT NULL DEFAULT 'ACTIVE',
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "revokedByEmail" VARCHAR(254),
    "revokeReason" VARCHAR(300),

    CONSTRAINT "course_entitlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "redemption_attempts" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "ipHash" CHAR(64) NOT NULL,
    "success" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "redemption_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_modules" (
    "id" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_materials" (
    "id" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "moduleId" TEXT,
    "kind" "MaterialKind" NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "description" VARCHAR(1000),
    "url" VARCHAR(1000),
    "fileName" VARCHAR(200),
    "fileType" VARCHAR(100),
    "fileSize" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_files" (
    "materialId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "course_files_pkey" PRIMARY KEY ("materialId")
);

-- CreateTable
CREATE TABLE "course_announcements" (
    "id" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "body" TEXT NOT NULL,
    "authorEmail" VARCHAR(254) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_batches" (
    "id" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "startsOn" DATE,
    "endsOn" DATE,
    "schedule" VARCHAR(200),
    "notes" VARCHAR(1000),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_enquiries" (
    "id" TEXT NOT NULL,
    "reference" VARCHAR(12) NOT NULL,
    "category" VARCHAR(20) NOT NULL,
    "source" VARCHAR(10) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254),
    "whatsapp" VARCHAR(30),
    "message" VARCHAR(2000) NOT NULL,
    "context" TEXT,
    "studentId" TEXT,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'NEW',
    "assignedToId" TEXT,
    "seenAt" TIMESTAMP(3),
    "ipHash" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enquiry_notes" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "authorEmail" VARCHAR(254) NOT NULL,
    "body" VARCHAR(2000) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enquiry_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "students_email_key" ON "students"("email");

-- CreateIndex
CREATE UNIQUE INDEX "student_sessions_token_key" ON "student_sessions"("token");

-- CreateIndex
CREATE INDEX "student_sessions_userId_idx" ON "student_sessions"("userId");

-- CreateIndex
CREATE INDEX "student_accounts_userId_idx" ON "student_accounts"("userId");

-- CreateIndex
CREATE INDEX "student_verifications_identifier_idx" ON "student_verifications"("identifier");

-- CreateIndex
CREATE INDEX "payment_records_status_createdAt_idx" ON "payment_records"("status", "createdAt");

-- CreateIndex
CREATE INDEX "payment_records_email_idx" ON "payment_records"("email");

-- CreateIndex
CREATE INDEX "payment_records_programmeId_idx" ON "payment_records"("programmeId");

-- CreateIndex
CREATE UNIQUE INDEX "activation_codes_codeHash_key" ON "activation_codes"("codeHash");

-- CreateIndex
CREATE INDEX "activation_codes_paymentId_idx" ON "activation_codes"("paymentId");

-- CreateIndex
CREATE INDEX "activation_codes_status_issuedAt_idx" ON "activation_codes"("status", "issuedAt");

-- CreateIndex
CREATE UNIQUE INDEX "course_entitlements_codeId_key" ON "course_entitlements"("codeId");

-- CreateIndex
CREATE INDEX "course_entitlements_programmeId_status_idx" ON "course_entitlements"("programmeId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "course_entitlements_studentId_programmeId_key" ON "course_entitlements"("studentId", "programmeId");

-- CreateIndex
CREATE INDEX "redemption_attempts_studentId_createdAt_idx" ON "redemption_attempts"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "redemption_attempts_ipHash_createdAt_idx" ON "redemption_attempts"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "course_modules_programmeId_sortOrder_idx" ON "course_modules"("programmeId", "sortOrder");

-- CreateIndex
CREATE INDEX "course_materials_programmeId_sortOrder_idx" ON "course_materials"("programmeId", "sortOrder");

-- CreateIndex
CREATE INDEX "course_announcements_programmeId_createdAt_idx" ON "course_announcements"("programmeId", "createdAt");

-- CreateIndex
CREATE INDEX "course_batches_programmeId_startsOn_idx" ON "course_batches"("programmeId", "startsOn");

-- CreateIndex
CREATE UNIQUE INDEX "support_enquiries_reference_key" ON "support_enquiries"("reference");

-- CreateIndex
CREATE INDEX "support_enquiries_status_createdAt_idx" ON "support_enquiries"("status", "createdAt");

-- CreateIndex
CREATE INDEX "support_enquiries_ipHash_createdAt_idx" ON "support_enquiries"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "enquiry_notes_enquiryId_createdAt_idx" ON "enquiry_notes"("enquiryId", "createdAt");

-- AddForeignKey
ALTER TABLE "student_sessions" ADD CONSTRAINT "student_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_accounts" ADD CONSTRAINT "student_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_records" ADD CONSTRAINT "payment_records_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activation_codes" ADD CONSTRAINT "activation_codes_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activation_codes" ADD CONSTRAINT "activation_codes_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payment_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activation_codes" ADD CONSTRAINT "activation_codes_redeemedByStudentId_fkey" FOREIGN KEY ("redeemedByStudentId") REFERENCES "students"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_entitlements" ADD CONSTRAINT "course_entitlements_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_entitlements" ADD CONSTRAINT "course_entitlements_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_entitlements" ADD CONSTRAINT "course_entitlements_codeId_fkey" FOREIGN KEY ("codeId") REFERENCES "activation_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_modules" ADD CONSTRAINT "course_modules_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programmes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programmes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "course_modules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_files" ADD CONSTRAINT "course_files_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "course_materials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_announcements" ADD CONSTRAINT "course_announcements_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programmes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_batches" ADD CONSTRAINT "course_batches_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programmes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_enquiries" ADD CONSTRAINT "support_enquiries_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiry_notes" ADD CONSTRAINT "enquiry_notes_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "support_enquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Database-level protections for course access (in addition to server checks)
-- ---------------------------------------------------------------------------

-- A redeemed code always records when it was redeemed.
ALTER TABLE "activation_codes" ADD CONSTRAINT "activation_codes_redeemed_has_date"
  CHECK ("status" <> 'REDEEMED' OR "redeemedAt" IS NOT NULL);

-- A code can only be issued against a VERIFIED payment for the same course and
-- Gmail address, and a used, revoked or expired code can never become usable again.
CREATE OR REPLACE FUNCTION aida_check_activation_code() RETURNS trigger AS $$
DECLARE
  pay RECORD;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT "status", "email", "programmeId" INTO pay FROM "payment_records" WHERE "id" = NEW."paymentId";
    IF pay IS NULL OR pay."status" <> 'VERIFIED' THEN
      RAISE EXCEPTION 'Activation codes can only be issued for a verified payment';
    END IF;
    IF pay."email" <> NEW."email" OR pay."programmeId" <> NEW."programmeId" THEN
      RAISE EXCEPTION 'Activation code must match the payment''s course and email';
    END IF;
    IF NEW."status" <> 'ISSUED' THEN
      RAISE EXCEPTION 'New activation codes must start as ISSUED';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD."status" <> 'ISSUED' AND NEW."status" <> OLD."status" THEN
      RAISE EXCEPTION 'A redeemed, revoked or expired activation code cannot change status';
    END IF;
    IF NEW."codeHash" <> OLD."codeHash" OR NEW."email" <> OLD."email" OR NEW."programmeId" <> OLD."programmeId" THEN
      RAISE EXCEPTION 'An activation code''s hash, email and course cannot be changed';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "activation_codes_guard"
  BEFORE INSERT OR UPDATE ON "activation_codes"
  FOR EACH ROW EXECUTE FUNCTION aida_check_activation_code();

-- ---------------------------------------------------------------------------
-- Row Level Security: the website reaches the database only through its own
-- server (as the table owner, which bypasses RLS). Enabling RLS with no policies
-- blocks Supabase's public data API (anon / authenticated roles) from every table.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t RECORD;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END;
$$;
