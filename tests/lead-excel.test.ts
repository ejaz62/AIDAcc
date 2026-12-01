import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import writeExcelFile from "write-excel-file/node";
import { buildLeadSheet, EXCEL_COLUMNS, excelFileName, linkCell } from "@/features/leads/excel";
import { toLeads } from "@/features/leads/lead-finder";

const leads = toLeads([
  { title: "=Glamour \"Salon\"", categoryName: "Beauty salon", phone: "0300 1234567", website: null, totalScore: 4.6, reviewsCount: 12, address: "Shalimar Town, Lahore", url: "https://www.google.com/maps/place/x" },
  { title: "Style Studio", phone: "042 35761234", website: "https://facebook.com/style", url: "https://www.google.com/maps/place/y" },
]);

describe("Lead Finder Excel export", () => {
  it("has a header row and one row per business, phones kept as text", () => {
    const sheet = buildLeadSheet(leads);
    expect(sheet).toHaveLength(3);
    expect(sheet[0]!.map((c) => c?.value)).toEqual(EXCEL_COLUMNS.map((c) => c.header));
    const row = sheet[1]!;
    expect(row[1]).toMatchObject({ value: '=Glamour "Salon"', type: String }); // text, never a formula
    expect(row[3]).toMatchObject({ value: "No website" });
    expect(row[4]).toMatchObject({ value: "0300 1234567", type: String });
    expect(row[5]).toMatchObject({ type: "Formula", value: '=HYPERLINK("https://wa.me/923001234567","Chat")' });
    expect(sheet[2]![3]).toMatchObject({ value: "Social page only" });
    expect(sheet[2]![5]).toBeNull(); // a landline gets no WhatsApp link
  });

  it("only makes safe, short links clickable", () => {
    expect(linkCell('https://x.test/a"b', "Go")).toMatchObject({ value: '=HYPERLINK("https://x.test/a""b","Go")' });
    expect(linkCell("javascript:alert(1)", "Go")).toMatchObject({ value: "javascript:alert(1)", type: String });
    expect(linkCell(`https://x.test/${"a".repeat(300)}`, "Go")).toMatchObject({ type: String });
    expect(excelFileName("beauty parlour in Shalimar Town, Lahore")).toBe("leads-beauty-parlour-in-shalimar-town-lahore.xlsx");
  });

  it("produces a valid .xlsx with a frozen header row", async () => {
    const buffer = await writeExcelFile(buildLeadSheet(leads) as never, { columns: EXCEL_COLUMNS.map((c) => ({ width: c.width })), stickyRowsCount: 1, sheet: "Leads" } as never).toBuffer();
    const files = unzipSync(new Uint8Array(buffer));
    const sheetXml = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(sheetXml).toContain('state="frozen"');
    expect(sheetXml).toContain("HYPERLINK");
    const strings = strFromU8(files["xl/sharedStrings.xml"] ?? new Uint8Array()) + sheetXml;
    expect(strings).toContain("0300 1234567");
    expect(strings).toContain("Glamour");
  });
});
