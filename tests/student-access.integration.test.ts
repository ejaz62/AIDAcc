import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { PrismaClient } from "@/generated/prisma/client";
import { sslFor } from "@/lib/db-ssl";
import { createAuth } from "@/lib/auth-config";
import { createStudentAuth } from "@/lib/student-auth-config";
import {
  accessStatus,
  changePaymentEmail,
  getAccessibleCourse,
  hasCourseAccess,
  issueActivationCode,
  listMyCourses,
  paymentInputSchema,
  recordPayment,
  redeemActivationCode,
  REDEEM_FAILED,
  REDEEM_LIMITS,
  restoreEntitlement,
  revokeActivationCode,
  revokeEntitlement,
  setPaymentVerification,
  setStudentDisabled,
} from "@/features/portal/access";
import { issueAndSendCode, maskCode, verifyAndSendCode } from "@/features/portal/code-delivery";
import { processOutbox, requeueFailed } from "@/features/email/outbox";
import type { EmailTransport, OutgoingEmail } from "@/features/email/transport";
import { canonicalEmail, codeHint, generateActivationCode, hashCode, normalizeCode } from "@/features/portal/codes";

const SECRET = "test-secret-for-activation-codes-0123456789";

describe("activation codes (no database)", () => {
  it("are long, random, readable and unique", () => {
    const codes = new Set(Array.from({ length: 2000 }, generateActivationCode));
    expect(codes.size).toBe(2000);
    for (const c of [...codes].slice(0, 50)) {
      expect(c).toMatch(/^AIDA-[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/);
    }
  });

  it("accept the code however the student types it", () => {
    const code = "AIDA-7K3P-QX90-2HDW-R4TB";
    const n = normalizeCode(code)!;
    expect(normalizeCode("aida 7k3p qx9o 2hdw r4tb")).toBe(n); // lower-case, spaces, O for 0
    expect(normalizeCode("7K3PQX902HDWR4TB")).toBe(n); // no prefix or dashes
    expect(normalizeCode("AIDA-7K3P")).toBeNull();
    expect(normalizeCode("AIDA-7K3P-QX90-2HDW-R4T!")).toBeNull();
    expect(codeHint(n)).toBe("R4TB");
  });

  it("are stored as a keyed hash that depends on the server secret", () => {
    const n = normalizeCode(generateActivationCode())!;
    expect(hashCode(n, SECRET)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashCode(n, SECRET)).not.toBe(hashCode(n, `${SECRET}x`));
    expect(hashCode(n, SECRET)).not.toContain(n.toLowerCase());
  });

  it("compare Gmail addresses the way Gmail does, and nothing else", () => {
    expect(canonicalEmail("Ali.Khan+aida@GoogleMail.com")).toBe("alikhan@gmail.com");
    expect(canonicalEmail("ali.khan@company.pk")).toBe("ali.khan@company.pk");
    expect(canonicalEmail("ali.khan@company.pk")).not.toBe(canonicalEmail("alikhan@company.pk"));
  });

  it("show staff one clear status per payment", () => {
    const d = (s: number) => new Date(Date.UTC(2026, 0, 1) + s * 1000);
    const now = d(100);
    expect(accessStatus({ status: "PENDING", codes: [] }, now)).toBe("AWAITING_VERIFICATION");
    expect(accessStatus({ status: "VERIFIED", codes: [] }, now)).toBe("READY");
    expect(accessStatus({ status: "VERIFIED", codes: [{ status: "ISSUED", issuedAt: d(1), expiresAt: d(200) }] }, now)).toBe("ISSUED");
    expect(accessStatus({ status: "VERIFIED", codes: [{ status: "ISSUED", issuedAt: d(1), expiresAt: d(50) }] }, now)).toBe("EXPIRED");
    expect(
      accessStatus({ status: "VERIFIED", codes: [{ status: "REDEEMED", issuedAt: d(1), expiresAt: d(200), entitlement: { status: "REVOKED" } }] }, now),
    ).toBe("ACCESS_REVOKED");
  });

  it("validate the payment form", () => {
    const ok = paymentInputSchema.safeParse({
      studentName: "Ali Khan", email: " Ali.Khan@Gmail.com ", programmeId: "p1", amount: "15000", currency: "PKR",
      paidOn: "2026-11-20", method: "Easypaisa", reference: "EP-123456", verified: true,
    });
    expect(ok.success && ok.data.email).toBe("ali.khan@gmail.com");
    const bad = paymentInputSchema.safeParse({ studentName: "", email: "x", amount: "-5", currency: "EUR" });
    expect(bad.success).toBe(false);
  });
});

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("student access (PostgreSQL)", () => {
  let db: PrismaClient;
  const tag = randomUUID().slice(0, 8);
  const staff = { id: null as unknown as string, email: `staff-${tag}@aida.test` };
  const programmeIds: string[] = [];
  const studentIds: string[] = [];
  let courseA: { id: string; slug: string };
  let courseB: { id: string; slug: string };

  const newStudent = async (email: string, emailVerified = true) => {
    const s = await db.student.create({ data: { id: randomUUID(), name: "Test Student", email, emailVerified } });
    studentIds.push(s.id);
    return s;
  };
  const paidAndVerified = async (email: string, programmeId: string) => {
    const r = await recordPayment(db, staff, {
      studentName: "Test Student", email, programmeId, amount: 15000, currency: "PKR", paidOn: "2026-11-20",
      method: "Easypaisa", reference: `REF-${tag}`, notes: null, verified: true,
    });
    if (!r.ok) throw new Error(r.error);
    return r.payment;
  };
  const issue = async (paymentId: string, now?: Date) => {
    const r = await issueActivationCode(db, staff, paymentId, SECRET, now);
    if (!r.ok) throw new Error(r.error);
    return r;
  };
  const redeem = (student: { id: string; email: string; emailVerified: boolean }, code: string, ip = `ip-${randomUUID()}`) =>
    redeemActivationCode(db, { student, code, ipHash: ip.padEnd(64, "0").slice(0, 64), secret: SECRET });

  beforeAll(async () => {
    db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: url!, max: Number(process.env.DATABASE_POOL_MAX) || undefined, ssl: sslFor(url!) }),
      transactionOptions: { maxWait: 10_000, timeout: 20_000 },
    });
    courseA = await db.programme.create({ data: { slug: `test-a-${tag}`, title: "Test course A" } });
    courseB = await db.programme.create({ data: { slug: `test-b-${tag}`, title: "Test course B" } });
    programmeIds.push(courseA.id, courseB.id);
  });

  afterAll(async () => {
    await db.emailMessage.deleteMany({ where: { kind: "activation_code", to: { contains: tag } } });
    await db.courseEntitlement.deleteMany({ where: { programmeId: { in: programmeIds } } });
    await db.activationCode.deleteMany({ where: { programmeId: { in: programmeIds } } });
    await db.paymentRecord.deleteMany({ where: { programmeId: { in: programmeIds } } });
    await db.redemptionAttempt.deleteMany({ where: { studentId: { in: studentIds } } });
    await db.student.deleteMany({ where: { id: { in: studentIds } } });
    await db.programme.deleteMany({ where: { id: { in: programmeIds } } });
    await db.auditLog.deleteMany({ where: { actorEmail: staff.email } });
    await db.$disconnect();
  });

  it("never issues a code for an unverified or rejected payment", async () => {
    const r = await recordPayment(db, staff, {
      studentName: "Pending Payer", email: `pending-${tag}@gmail.com`, programmeId: courseA.id, amount: 200, currency: "SAR",
      paidOn: "2026-11-20", method: "Bank transfer", reference: "TX-1", notes: null, verified: false,
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.payment.status).toBe("PENDING");
    expect(await issueActivationCode(db, staff, r.payment.id, SECRET)).toMatchObject({ ok: false });

    // The database itself also refuses, even if the server check were bypassed.
    await expect(
      db.activationCode.create({
        data: { codeHash: "f".repeat(64), hint: "XXXX", email: r.payment.email, programmeId: courseA.id, paymentId: r.payment.id, issuedByEmail: staff.email, expiresAt: new Date(Date.now() + 1e9) },
      }),
    ).rejects.toThrow(/verified payment/);

    await setPaymentVerification(db, staff, r.payment.id, "REJECTED");
    expect(await issueActivationCode(db, staff, r.payment.id, SECRET)).toMatchObject({ ok: false });
  });

  it("redeems only for the assigned Gmail, only once, and grants lasting access", async () => {
    const email = `ali.khan.${tag}@gmail.com`;
    const owner = await newStudent(`alikhan${tag}@gmail.com`); // Google may report it without dots
    const colleague = await newStudent(`colleague-${tag}@gmail.com`);
    const payment = await paidAndVerified(email, courseA.id);
    const { code } = await issue(payment.id);

    // Stored only as a hash.
    const stored = await db.activationCode.findFirstOrThrow({ where: { paymentId: payment.id } });
    expect(stored.codeHash).not.toContain(normalizeCode(code)!.toLowerCase());
    expect(stored.email).toBe(email);
    expect(stored.programmeId).toBe(courseA.id);

    // A forwarded code: another Google account gets the same neutral message.
    const forwarded = await redeem(colleague, code);
    expect(forwarded).toEqual({ ok: false, reason: "invalid", error: REDEEM_FAILED });
    expect(await hasCourseAccess(db, colleague.id, courseA.id)).toBe(false);

    // An invalid code gives the very same message (nothing is revealed).
    expect(await redeem(owner, "AIDA-0000-0000-0000-0000")).toEqual(forwarded);

    const ok = await redeem(owner, code.toLowerCase().replace(/-/g, " "));
    expect(ok).toMatchObject({ ok: true, programme: { id: courseA.id } });
    expect(await hasCourseAccess(db, owner.id, courseA.id)).toBe(true);
    expect((await getAccessibleCourse(db, owner.id, courseA.slug))?.id).toBe(courseA.id);
    expect(await getAccessibleCourse(db, colleague.id, courseA.slug)).toBeNull();

    // Single use: not again, by anyone.
    expect(await redeem(owner, code)).toMatchObject({ ok: false });
    expect(await redeem(colleague, code)).toMatchObject({ ok: false });

    // The database refuses to make a used code usable again.
    await expect(db.activationCode.update({ where: { id: stored.id }, data: { status: "ISSUED" } })).rejects.toThrow(/cannot change status/);

    // Returning later needs no code: access is tied to the student account.
    const mine = await listMyCourses(db, owner.id);
    expect(mine.map((e) => [e.programme.id, e.status])).toEqual([[courseA.id, "ACTIVE"]]);
    expect(await issueActivationCode(db, staff, payment.id, SECRET)).toMatchObject({ ok: false }); // already redeemed
    expect(await changePaymentEmail(db, staff, payment.id, "other@gmail.com")).toMatchObject({ ok: false });
  });

  it("lets only one of many simultaneous redemptions succeed", async () => {
    const email = `race-${tag}@gmail.com`;
    const student = await newStudent(email);
    const { code } = await issue((await paidAndVerified(email, courseB.id)).id);
    const results = await Promise.all(Array.from({ length: 6 }, () => redeem(student, code)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.courseEntitlement.count({ where: { studentId: student.id, programmeId: courseB.id } })).toBe(1);
  });

  it("refuses revoked, replaced and expired codes, and accounts Google hasn't verified", async () => {
    const email = `revoked-${tag}@gmail.com`;
    const student = await newStudent(email);
    const payment = await paidAndVerified(email, courseA.id);

    const first = await issue(payment.id);
    expect(await revokeActivationCode(db, staff, first.codeId)).toBe(true);
    expect(await redeem(student, first.code)).toMatchObject({ ok: false });

    const second = await issue(payment.id);
    const third = await issue(payment.id); // re-issuing replaces the unused code
    expect(await redeem(student, second.code)).toMatchObject({ ok: false });

    const unverified = await newStudent(`unverified-${tag}@gmail.com`, false);
    const p2 = await paidAndVerified(unverified.email, courseA.id);
    const c2 = await issue(p2.id);
    expect(await redeem(unverified, c2.code)).toMatchObject({ ok: false });

    const old = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    const expiredStudent = await newStudent(`expired-${tag}@gmail.com`);
    const p3 = await paidAndVerified(expiredStudent.email, courseA.id);
    const expired = await issue(p3.id, old);
    expect(await redeem(expiredStudent, expired.code)).toMatchObject({ ok: false });
    expect((await db.activationCode.findUniqueOrThrow({ where: { id: expired.codeId } })).status).toBe("EXPIRED");

    expect(await redeem(student, third.code)).toMatchObject({ ok: true });
  });

  it("a corrected Gmail address revokes the old code", async () => {
    const student = await newStudent(`corrected-${tag}@gmail.com`);
    const payment = await paidAndVerified(`typo-${tag}@gmail.com`, courseB.id);
    const old = await issue(payment.id);
    expect(await changePaymentEmail(db, staff, payment.id, student.email)).toEqual({ ok: true });
    expect(await redeem(student, old.code)).toMatchObject({ ok: false });
    expect(await redeem(student, (await issue(payment.id)).code)).toMatchObject({ ok: true });
  });

  it("revoking access, or disabling the student, blocks the course; restoring brings it back", async () => {
    const email = `multi-${tag}@gmail.com`;
    const student = await newStudent(email);
    expect(await redeem(student, (await issue((await paidAndVerified(email, courseA.id)).id)).code)).toMatchObject({ ok: true });
    expect(await redeem(student, (await issue((await paidAndVerified(email, courseB.id)).id)).code)).toMatchObject({ ok: true });
    expect((await listMyCourses(db, student.id)).map((e) => e.programme.id).sort()).toEqual([courseA.id, courseB.id].sort());

    const ent = await db.courseEntitlement.findFirstOrThrow({ where: { studentId: student.id, programmeId: courseA.id } });
    expect(await revokeEntitlement(db, staff, ent.id, "")).toMatchObject({ ok: false });
    expect(await revokeEntitlement(db, staff, ent.id, "Refund issued")).toEqual({ ok: true });
    expect(await hasCourseAccess(db, student.id, courseA.id)).toBe(false);
    expect(await getAccessibleCourse(db, student.id, courseA.slug)).toBeNull();
    expect(await hasCourseAccess(db, student.id, courseB.id)).toBe(true);

    expect(await restoreEntitlement(db, staff, ent.id)).toEqual({ ok: true });
    expect(await hasCourseAccess(db, student.id, courseA.id)).toBe(true);

    await setStudentDisabled(db, staff, student.id, true);
    expect(await hasCourseAccess(db, student.id, courseB.id)).toBe(false);
    await setStudentDisabled(db, staff, student.id, false);
    expect(await hasCourseAccess(db, student.id, courseB.id)).toBe(true);
  });

  it("stops code guessing after a few failures", async () => {
    const student = await newStudent(`guesser-${tag}@gmail.com`);
    const ip = `guess-${tag}`;
    for (let i = 0; i < REDEEM_LIMITS.perStudent; i++) {
      expect(await redeem(student, generateActivationCode(), ip)).toMatchObject({ reason: "invalid" });
    }
    expect(await redeem(student, generateActivationCode(), ip)).toMatchObject({ ok: false, reason: "rate_limited" });
  });

  it("keeps student sign-in completely separate from staff sign-in", async () => {
    const base = { secret: SECRET, baseURL: "http://localhost:3000", nextCookies: false };
    const studentAuth = createStudentAuth(db, base);
    const testAuth = betterAuth({ ...studentAuth.options, plugins: [testUtils()] });
    const student = await newStudent(`session-${tag}@gmail.com`);
    const ctx = await testAuth.$context;
    const { headers } = await ctx.test.login({ userId: student.id });

    const session = await studentAuth.api.getSession({ headers });
    expect(session?.user.email).toBe(student.email);
    expect(headers.get("cookie")).toContain("aida-student.session_token");

    // The staff sign-in ignores the student's session entirely.
    const staffAuth = createAuth(db, base);
    expect(await staffAuth.api.getSession({ headers })).toBeNull();

    // Disabling a student ends their sessions.
    await setStudentDisabled(db, staff, student.id, true);
    expect(await studentAuth.api.getSession({ headers })).toBeNull();
  });

  it("Google sign-in sends the student to Google's account chooser and back to the portal", async () => {
    const auth = createStudentAuth(db, {
      secret: SECRET,
      baseURL: "https://learnwithaida.example",
      nextCookies: false,
      google: { clientId: "test-client.apps.googleusercontent.com", clientSecret: "test-secret" },
    });
    const res = await auth.api.signInSocial({ body: { provider: "google", callbackURL: "/portal" } });
    const target = new URL(res.url!);
    expect(target.origin).toBe("https://accounts.google.com");
    expect(target.searchParams.get("redirect_uri")).toBe("https://learnwithaida.example/api/student-auth/callback/google");
    expect(target.searchParams.get("prompt")).toBe("select_account");
    expect(target.searchParams.get("scope")).toContain("email");
    expect(target.searchParams.get("client_id")).toBe("test-client.apps.googleusercontent.com");

    // Without Google credentials there is no way to sign in at all (no passwords).
    const noGoogle = createStudentAuth(db, { secret: SECRET, baseURL: "http://localhost:3000", nextCookies: false });
    await expect(noGoogle.api.signInSocial({ body: { provider: "google", callbackURL: "/portal" } })).rejects.toThrow();
  });

  it("verifying a payment emails the code to the student automatically, without storing it", async () => {
    const sent: OutgoingEmail[] = [];
    const transport: EmailTransport = { name: "gmail", delivers: true, send: async (m) => (sent.push(m), { providerId: "msg-1" }) };
    const deps = { secret: SECRET, transport, siteUrl: new URL("https://learnwithaida.vercel.app") };
    const email = `auto.${tag}@gmail.com`;
    const r = await recordPayment(db, staff, {
      studentName: "Sara Ahmed", email, programmeId: courseB.id, amount: 15000, currency: "PKR",
      paidOn: "2026-11-20", method: "JazzCash", reference: "JC-77", notes: null, verified: false,
    });
    if (!r.ok) throw new Error(r.error);

    const result = await verifyAndSendCode(db, staff, r.payment.id, deps);
    if (!result.ok) throw new Error(result.error);
    expect(result.emailStatus).toBe("SENT");
    expect((await db.paymentRecord.findUniqueOrThrow({ where: { id: r.payment.id } })).status).toBe("VERIFIED");

    // One email, to the student's Gmail, containing the real code and the portal link.
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(email);
    expect(sent[0].subject).toBe("Your AIDA Course Access");
    expect(sent[0].text).toContain(result.code);
    expect(sent[0].text).toContain("Dear Sara Ahmed");
    expect(sent[0].html).toContain(result.code);
    expect(sent[0].html).toContain("https://learnwithaida.vercel.app/portal");

    // The email log keeps a masked copy only.
    const log = await db.emailMessage.findFirstOrThrow({ where: { kind: "activation_code", to: email } });
    expect(log).toMatchObject({ status: "SENT", provider: "gmail" });
    expect(log.text).not.toContain(result.code);
    expect(log.html).not.toContain(result.code);
    expect(log.text).toContain(maskCode(result.code));

    // The emailed code works for that Gmail.
    const student = await newStudent(email);
    expect(await redeem(student, result.code)).toMatchObject({ ok: true, programme: { id: courseB.id } });
  });

  it("if the email can't be sent, staff get the code to pass on, and the masked copy is never re-sent", async () => {
    const failing: EmailTransport = { name: "gmail", delivers: true, send: async () => { throw new Error("535 bad credentials"); } };
    const payment = await paidAndVerified(`fail.${tag}@gmail.com`, courseA.id);
    const result = await issueAndSendCode(db, staff, payment.id, { secret: SECRET, transport: failing, siteUrl: new URL("http://localhost:3000") });
    if (!result.ok) throw new Error(result.error);
    expect(result.emailStatus).toBe("FAILED");
    expect(result.code).toMatch(/^AIDA-/);
    expect(result.emailError).toContain("535");

    const sent: OutgoingEmail[] = [];
    const working: EmailTransport = { name: "gmail", delivers: true, send: async (m) => (sent.push(m), {}) };
    await requeueFailed(db);
    await processOutbox(db, working, { where: { to: { contains: tag } } });
    expect(sent).toHaveLength(0);
    expect((await db.emailMessage.findFirstOrThrow({ where: { kind: "activation_code", to: payment.email } })).status).toBe("FAILED");

    // Preview mode: nothing leaves the server, and staff still get the code.
    const preview: EmailTransport = { name: "preview", delivers: false, send: async () => ({}) };
    const again = await issueAndSendCode(db, staff, payment.id, { secret: SECRET, transport: preview, siteUrl: new URL("http://localhost:3000") });
    expect(again).toMatchObject({ ok: true, emailStatus: "PREVIEW" });
  });

  it("every table has Row Level Security switched on", async () => {
    const rows = await db.$queryRaw<Array<{ relname: string }>>`
      select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`;
    expect(rows.map((r) => r.relname)).toEqual([]);
  });
});
