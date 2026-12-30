-- CreateEnum
CREATE TYPE "BusinessLeadStatus" AS ENUM ('NEW', 'CONTACTED', 'INTERESTED', 'NEGOTIATION', 'CONVERTED', 'LOST');

-- CreateEnum
CREATE TYPE "WhatsAppDelivery" AS ENUM ('NOT_CONFIGURED', 'PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED');

-- CreateTable
CREATE TABLE "business_questionnaires" (
    "id" TEXT NOT NULL,
    "reference" VARCHAR(12) NOT NULL,
    "formToken" VARCHAR(64) NOT NULL,
    "businessName" VARCHAR(150) NOT NULL,
    "businessNameKey" VARCHAR(150) NOT NULL,
    "industries" TEXT[],
    "industryOther" VARCHAR(200),
    "location" VARCHAR(150) NOT NULL,
    "platforms" TEXT[],
    "platformOther" VARCHAR(200),
    "enquiryHandling" TEXT[],
    "handlingOther" VARCHAR(200),
    "challenges" TEXT[],
    "challengeOther" VARCHAR(200),
    "solutions" TEXT[],
    "solutionOther" VARCHAR(200),
    "dailyEnquiries" VARCHAR(40) NOT NULL,
    "timeframe" VARCHAR(40) NOT NULL,
    "roles" TEXT[],
    "roleOther" VARCHAR(200),
    "leadStatus" "BusinessLeadStatus" NOT NULL DEFAULT 'NEW',
    "existingLead" BOOLEAN NOT NULL DEFAULT false,
    "seenAt" TIMESTAMP(3),
    "whatsappStatus" "WhatsAppDelivery" NOT NULL DEFAULT 'PENDING',
    "whatsappMessageId" VARCHAR(200),
    "whatsappAttempts" INTEGER NOT NULL DEFAULT 0,
    "whatsappError" VARCHAR(300),
    "whatsappUpdatedAt" TIMESTAMP(3),
    "ipHash" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_questionnaires_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "business_questionnaires_reference_key" ON "business_questionnaires"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "business_questionnaires_formToken_key" ON "business_questionnaires"("formToken");

-- CreateIndex
CREATE UNIQUE INDEX "business_questionnaires_whatsappMessageId_key" ON "business_questionnaires"("whatsappMessageId");

-- CreateIndex
CREATE INDEX "business_questionnaires_createdAt_idx" ON "business_questionnaires"("createdAt");

-- CreateIndex
CREATE INDEX "business_questionnaires_leadStatus_createdAt_idx" ON "business_questionnaires"("leadStatus", "createdAt");

-- CreateIndex
CREATE INDEX "business_questionnaires_businessNameKey_idx" ON "business_questionnaires"("businessNameKey");

-- CreateIndex
CREATE INDEX "business_questionnaires_ipHash_createdAt_idx" ON "business_questionnaires"("ipHash", "createdAt");

-- Row Level Security: no policies, so only the website's own server can reach this table.
ALTER TABLE "business_questionnaires" ENABLE ROW LEVEL SECURITY;
