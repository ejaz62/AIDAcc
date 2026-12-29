/**
 * Where AIDA receives payments for Lead Finder searches. Course-fee payment details are sent by staff directly
 * and are not published here.
 * Supplied by the owner on 2026-12-01. Payments are confirmed by AIDA staff by hand.
 */
export const paymentAccounts = {
  easypaisa: { label: "Easypaisa", number: "0322 7204898", holder: "Muhammad Ejaz" },
  bank: {
    label: "Bank transfer",
    bank: "Meezan Bank",
    branch: "Shalimar Garden Branch",
    title: "DAY HOPE AUTOS",
    account: "02110103919602",
    iban: "PK84MEZN0002110103919602",
    note: "This account belongs to AIDA's founder, Muhammad Ejaz.",
  },
} as const;
