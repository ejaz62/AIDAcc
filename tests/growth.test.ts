import { describe, expect, it } from "vitest";
import { detectGoal, GOAL_CHOICES, goalReply } from "@/features/assistant/goals";
import { landingPages } from "@/content/landing-pages";
import { whatsappHref } from "@/content/site";

describe("Ask AIDA goal question", () => {
  it("recognises each quick-reply button's message", () => {
    for (const c of GOAL_CHOICES) expect(detectGoal(c.message)).toBe(c.goal);
  });

  it("recognises goals typed in Roman Urdu and Urdu", () => {
    expect(detectGoal("apne karobar ke liye")).toBe("business");
    expect(detectGoal("naukri ke liye seekhna hai")).toBe("job");
    expect(detectGoal("فری لانسنگ کے لیے")).toBe("clients");
  });

  it("leaves questions to the normal answers", () => {
    expect(detectGoal("Will this help me get a job?")).toBeNull();
    expect(detectGoal("What is the course fee?")).toBeNull();
  });

  it("replies in the visitor's language with a next step and no promises of income", () => {
    const en = goalReply("clients", "en");
    expect(en).toContain("/admission");
    expect(en).toContain("+92 322 720 4898");
    expect(en).not.toMatch(/guarantee|earn|income|salary/i);
    expect(goalReply("business", "urdu")).toMatch(/[؀-ۿ]/);
  });
});

describe("search landing pages", () => {
  it("have unique slugs and Google-sized titles and descriptions", () => {
    const slugs = landingPages.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const p of landingPages) {
      expect(p.slug).toMatch(/^[a-z0-9-]+$/);
      expect(p.metaTitle.length).toBeLessThanOrEqual(70);
      expect(p.metaDescription.length).toBeLessThanOrEqual(170);
      expect(p.faq.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("only state AIDA's published fees", () => {
    for (const p of landingPages) expect(["PKR 15,000", "SAR 200", "USD 55"]).toContain(p.fee.amount);
  });
});

describe("WhatsApp link", () => {
  it("opens AIDA Reception with a pre-written message", () => {
    expect(whatsappHref("Hi there")).toBe("https://wa.me/923227204898?text=Hi%20there");
  });
});
