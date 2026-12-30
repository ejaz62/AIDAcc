/*
  Warnings:

  - Added the required column `contactName` to the `business_questionnaires` table without a default value. This is not possible if the table is not empty.
  - Added the required column `contactPhone` to the `business_questionnaires` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "business_questionnaires" ADD COLUMN     "contactEmail" VARCHAR(254),
ADD COLUMN     "contactName" VARCHAR(120) NOT NULL,
ADD COLUMN     "contactPhone" VARCHAR(30) NOT NULL;
