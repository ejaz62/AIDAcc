/**
 * Lead Finder → Excel (.xlsx), built in the visitor's own browser (no server work, no cost).
 * Phone numbers are kept as text (no lost leading 0), the header row is bold and frozen,
 * the website status is coloured, links are clickable, and "Contacted?" / "Notes" columns
 * turn the sheet into a simple tracker.
 */
import type { SheetData, SheetOptions } from "write-excel-file/browser";
import type { Lead, WebsiteStatus } from "./lead-finder";

type Cell = {
  value?: string | number | null;
  type?: StringConstructor | NumberConstructor | "Formula";
  fontWeight?: "bold";
  textColor?: string;
  backgroundColor?: string;
  wrap?: boolean;
  align?: "left" | "center" | "right";
} | null;

const STATUS: Record<WebsiteStatus, { label: string; bg: string; text: string }> = {
  none: { label: "No website", bg: "#FDE2E1", text: "#B42318" },
  social: { label: "Social page only", bg: "#FEF0C7", text: "#93370D" },
  has: { label: "Has website", bg: "#D1FADF", text: "#05603A" },
};

export const EXCEL_COLUMNS = [
  { header: "#", width: 5 },
  { header: "Business", width: 34 },
  { header: "Category", width: 22 },
  { header: "Website status", width: 18 },
  { header: "Phone", width: 18 },
  { header: "WhatsApp", width: 12 },
  { header: "Rating", width: 8 },
  { header: "Reviews", width: 9 },
  { header: "Address", width: 44 },
  { header: "Website", width: 30 },
  { header: "Google Maps", width: 13 },
  { header: "Contacted?", width: 12 },
  { header: "Notes", width: 30 },
] as const;

/**
 * A clickable link cell. Excel's HYPERLINK() accepts at most 255 characters, so a longer
 * address is written as plain text instead. Quotes are doubled so the formula stays valid.
 */
export function linkCell(url: string | null, label: string): Cell {
  if (!url) return null;
  if (!/^https?:\/\//i.test(url) || url.length > 255) return { value: url, type: String };
  const safe = (s: string) => s.replace(/"/g, '""');
  return { value: `=HYPERLINK("${safe(url)}","${safe(label)}")`, type: "Formula", textColor: "#1F6BFF" };
}

/** The sheet's rows: a bold header, then one row per business. */
export function buildLeadSheet(leads: Lead[]): Cell[][] {
  const header: Cell[] = EXCEL_COLUMNS.map((c) => ({ value: c.header, type: String, fontWeight: "bold", backgroundColor: "#0A0F2C", textColor: "#FFFFFF" }));
  const rows = leads.map((l, i): Cell[] => {
    const s = STATUS[l.websiteStatus];
    return [
      { value: i + 1, type: Number, align: "center" },
      // Text cells are stored as plain text, never run as formulas (e.g. a name starting with "=").
      { value: l.name, type: String, fontWeight: "bold" },
      { value: l.category ?? "", type: String },
      { value: s.label, type: String, backgroundColor: s.bg, textColor: s.text, fontWeight: "bold" },
      { value: l.phone ?? "", type: String },
      l.whatsapp ? linkCell(`https://wa.me/${l.whatsapp}`, "Chat") : null,
      l.rating === null ? null : { value: l.rating, type: Number, align: "center" },
      l.reviews === null ? null : { value: l.reviews, type: Number, align: "center" },
      { value: l.address ?? "", type: String, wrap: true },
      l.website ? linkCell(l.website, l.website.replace(/^https?:\/\/(www\.)?/i, "").slice(0, 60)) : null,
      linkCell(l.mapsUrl, "Open map"),
      { value: "", type: String },
      { value: "", type: String },
    ];
  });
  return [header, ...rows];
}

/** File name from the search, e.g. "leads-beauty-parlour-in-shalimar-town.xlsx". */
export function excelFileName(searched: string): string {
  const slug = searched.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 80);
  return `leads-${slug || "search"}.xlsx`;
}

/** Builds the .xlsx in the browser and starts the download. */
export async function downloadLeadsExcel(leads: Lead[], searched: string): Promise<void> {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const data = buildLeadSheet(leads) as unknown as SheetData;
  const options: SheetOptions<Blob> = { columns: EXCEL_COLUMNS.map((c) => ({ width: c.width })), stickyRowsCount: 1, sheet: "Leads" };
  await writeExcelFile(data, options).toFile(excelFileName(searched));
}
