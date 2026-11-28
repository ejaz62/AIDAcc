import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { accessStatus, type AccessStatus } from "./access";

export const idSchema = z.string().regex(/^[a-z0-9-]{8,40}$/i);

export const paymentFiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  status: z.enum(["AWAITING_VERIFICATION", "READY", "ISSUED", "REDEEMED"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});
export type PaymentFilters = z.output<typeof paymentFiltersSchema>;

const codeSelect = {
  id: true,
  hint: true,
  status: true,
  issuedAt: true,
  expiresAt: true,
  issuedByEmail: true,
  redeemedAt: true,
  revokedAt: true,
  revokedByEmail: true,
  redeemedBy: { select: { id: true, name: true, email: true } },
  entitlement: { select: { id: true, status: true } },
} satisfies Prisma.ActivationCodeSelect;

export async function listPayments(db: PrismaClient, f: PaymentFilters, pageSize = 25) {
  const where: Prisma.PaymentRecordWhereInput = {};
  if (f.q) {
    where.OR = [
      { studentName: { contains: f.q, mode: "insensitive" } },
      { email: { contains: f.q.toLowerCase() } },
      { reference: { contains: f.q, mode: "insensitive" } },
    ];
  }
  if (f.status === "AWAITING_VERIFICATION") where.status = "PENDING";
  if (f.status === "READY") Object.assign(where, { status: "VERIFIED", codes: { none: { status: { in: ["ISSUED", "REDEEMED"] } } } });
  if (f.status === "ISSUED") Object.assign(where, { codes: { some: { status: "ISSUED" } } });
  if (f.status === "REDEEMED") Object.assign(where, { codes: { some: { status: "REDEEMED" } } });

  const [rows, total] = await Promise.all([
    db.paymentRecord.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * pageSize,
      take: pageSize,
      include: { programme: { select: { title: true } }, codes: { select: codeSelect, orderBy: { issuedAt: "desc" } } },
    }),
    db.paymentRecord.count({ where }),
  ]);
  const now = new Date();
  const items = rows.map((p) => ({ ...p, access: accessStatus(p, now) as AccessStatus }));
  return { items, total, page: f.page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getPayment(db: PrismaClient, id: string) {
  const p = await db.paymentRecord.findUnique({
    where: { id },
    include: { programme: { select: { id: true, title: true, slug: true } }, codes: { select: codeSelect, orderBy: { issuedAt: "desc" } } },
  });
  return p ? { ...p, access: accessStatus(p) } : null;
}

export const countAwaitingPayments = (db: PrismaClient) => db.paymentRecord.count({ where: { status: "PENDING" } });

export function listCourseOptions(db: PrismaClient) {
  return db.programme.findMany({ orderBy: [{ status: "desc" }, { sortOrder: "asc" }, { title: "asc" }], select: { id: true, title: true, status: true } });
}

// --- Students ------------------------------------------------------------------

export const studentFiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});

export async function listStudents(db: PrismaClient, f: z.output<typeof studentFiltersSchema>, pageSize = 25) {
  const where: Prisma.StudentWhereInput = f.q
    ? { OR: [{ name: { contains: f.q, mode: "insensitive" } }, { email: { contains: f.q.toLowerCase() } }] }
    : {};
  const [items, total] = await Promise.all([
    db.student.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * pageSize,
      take: pageSize,
      include: { entitlements: { select: { status: true, programme: { select: { title: true } } } } },
    }),
    db.student.count({ where }),
  ]);
  return { items, total, page: f.page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export function getStudentDetail(db: PrismaClient, id: string) {
  return db.student.findUnique({
    where: { id },
    include: {
      entitlements: { orderBy: { grantedAt: "desc" }, include: { programme: { select: { title: true, slug: true } }, code: { select: { hint: true, paymentId: true } } } },
      redemptions: { orderBy: { redeemedAt: "desc" }, select: { id: true, hint: true, redeemedAt: true, paymentId: true, programme: { select: { title: true } } } },
      sessions: { orderBy: { updatedAt: "desc" }, take: 1, select: { updatedAt: true } },
    },
  });
}
