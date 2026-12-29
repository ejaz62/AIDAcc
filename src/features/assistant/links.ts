/** The name shown for a website address in an Ask AIDA reply, so visitors see "Class schedule" rather than "/programme#schedule". */
export const PAGE_NAMES: Record<string, string> = {
  "/about": "About AIDA",
  "/admission": "Student Admission Form",
  "/contact": "Contact",
  "/curriculum": "Curriculum",
  "/faq": "FAQs",
  "/fees-admission": "Admission and refunds",
  "/fees-admission#admission": "How to register",
  "/fees-admission#refund": "Refund policy",
  "/fees-admission#requirements": "Requirements",
  "/founder": "Founder profile",
  "/lead-finder": "Lead Finder",
  "/pay": "Fees and payment",
  "/portal": "Student Portal",
  "/privacy": "Privacy notice",
  "/programme": "The programme",
  "/programme#benefits": "Course benefits",
  "/programme#certificates": "Certificates",
  "/programme#programme": "The programme",
  "/programme#schedule": "Class schedule",
  "/programme#support": "Student support",
  "/programmes": "Programmes",
  "/register-interest": "Register interest",
};

export const pageName = (path: string): string => PAGE_NAMES[path] ?? path;
