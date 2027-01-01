/*
 * Takes "You can read more on /programme" off an AI reply. A page is worth giving when it is the next step
 * (/admission, /contact, /portal...) or when the visitor asks for more; otherwise it only makes the answer longer.
 */

/** Pages that are only for reading. Pages where something is done are never touched. */
const INFO = String.raw`\/(?:about|programme|curriculum|pay|faq|founder|fees-admission)(?:#[\w-]+)?(?![\w/-])`;
const WANTS_MORE = /\b(?:links?|url|(?:which|what|the) page|more (?:details?|information|info)|details|where can i (?:read|see|find)|tafseel\w*|syllabus|outline)\b|لنک|تفصیل|کس صفحے/i;

const MORE_ROMAN = String.raw`(?:(?:is|us) ?ki )?(?:(?:mazee?d|mazid) )?tafseel(?:at|aat)?`;
const POINTERS: Array<[RegExp, string]> = [
  // "..., as listed on our /pay page", "... (/programme#schedule)", "..., jise aap /pay par dekh sakte hain"
  [new RegExp(String.raw`,? as (?:listed|detailed|shown|described|explained) (?:on|at|in) (?:the |our |page )*${INFO}(?: page)?`, "gi"), ""],
  [new RegExp(String.raw`\s*\(${INFO}\)`, "gi"), ""],
  [new RegExp(String.raw`, (?:jise|jisay|jis ko) aap ${INFO}[^.;,]*`, "gi"), ""],
  // "AIDA Reception discusses a time that suits on /programme#schedule"
  [new RegExp(String.raw`(reception[^.;]*?) (?:on|at) (?:the )?${INFO}(?: page)?`, "gi"), "$1"],
  // "You can read more on /programme#schedule and discuss a time with Reception" keeps its second half.
  [new RegExp(String.raw`\byou can (?:also )?(?:read|find|check|view|visit|see)\b[^.;,]*?${INFO}(?: page)? and (?=discuss|ask|contact|apply)`, "gi"), "You can "],
  // Whole sentences or closing clauses.
  [new RegExp(String.raw`(?:^|(?<=[.!?])\s+|[;,]\s+|\s+and )(?:for (?:more )?details?,? )?you can (?:also )?(?:read|find|check|view|visit|see)\b[^.;,]*?${INFO}[^.;,]*\.?`, "gi"), "."],
  [new RegExp(String.raw`(?:^|(?<=[.!?])\s+|[;,]\s+|\s+(?:ya|aur) )${MORE_ROMAN}\b[^.;,]*?${INFO}[^.;,]*\.?`, "gi"), "."],
  [new RegExp(String.raw`(?:^|(?<=[.!?۔؟])\s+|[؛،;,]\s*)(?:(?!/)[^.۔؛،])*?(?:مزید|تفصیل)(?:(?!/)[^.۔؛،])*?${INFO}[^.۔؛،]*[.۔]?`, "g"), "۔"],
  [new RegExp(String.raw`(?:^|(?<=[.!?۔؟])\s+|[؛،;,]\s*)(?:(?!/)[^.۔؛،])*?${INFO} پر [^.۔؛،]*(?:تفصیل|مزید|پڑھ|دیکھ)[^.۔؛،]*[.۔]?`, "g"), "۔"],
];

export function withoutPagePointers(reply: string, message: string): string {
  if (WANTS_MORE.test(message)) return reply;
  let text = reply;
  for (const [pattern, left] of POINTERS) text = text.replace(pattern, left);
  if (text === reply) return reply;
  text = text.replace(/([.!?۔؟])\s*[.۔]+/g, "$1").replace(/[,،;]\s*([.۔])/g, "$1").replace(/^[.۔\s]+/, "").replace(/\s+([.,۔،])/g, "$1").trim();
  // A reply that was nothing but the pointer stays as it was.
  return text.length > 15 ? text : reply;
}
