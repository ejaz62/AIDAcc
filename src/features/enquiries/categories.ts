/** Matters that need a person at AIDA (the assistant never decides these). Safe for client code. */
export const ENQUIRY_CATEGORIES = [
  { value: "REFUND", label: "Refund request" },
  { value: "PAYMENT", label: "Payment verification or dispute" },
  { value: "CODE", label: "Lost or incorrect activation code" },
  { value: "EMAIL_CHANGE", label: "Change of registered Gmail address" },
  { value: "ACCESS", label: "Course access or account problem" },
  { value: "COMPLAINT", label: "Complaint" },
  { value: "SPECIAL", label: "Special admission request" },
  { value: "OTHER", label: "Other question for staff" },
] as const;
export type EnquiryCategory = (typeof ENQUIRY_CATEGORIES)[number]["value"];
export const categoryLabel = (v: string) => ENQUIRY_CATEGORIES.find((c) => c.value === v)?.label ?? "Other question for staff";
