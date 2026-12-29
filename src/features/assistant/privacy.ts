/*
 * What a visitor types may include personal details the AI provider does not need. They are masked
 * in the copy sent for an AI answer; the visitor's own chat and the staff form are unaffected.
 */
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
/** Phone, CNIC, card and account numbers: nine or more digits, with the usual separators. */
const LONG_NUMBER = /\+?\d(?:[\s().-]{0,2}\d){8,}/g;
const IBAN = /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b/g;
/** Activation codes: groups of capitals and digits joined by hyphens, e.g. AIDA-7K2M-9QXR. */
const CODE = /\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9]{3,}(?:-[A-Z0-9]{3,})+\b/g;

export const withoutPersonalDetails = (text: string): string =>
  text.replace(EMAIL, "[email]").replace(IBAN, "[account number]").replace(CODE, "[code]").replace(LONG_NUMBER, "[number]");
