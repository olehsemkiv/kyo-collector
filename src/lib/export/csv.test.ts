import { describe, expect, it } from "vitest";
import { CSV_BOM, csvCell, guardFormula, toCsv } from "./csv";

describe("csv", () => {
  it("починається з BOM, рядки розділені CRLF", () => {
    const out = toCsv([{ a: "x" }], [{ header: "A", value: (r) => r.a }]);
    expect(out.startsWith(CSV_BOM)).toBe(true);
    expect(out).toBe(`${CSV_BOM}A\r\nx\r\n`);
  });

  it("екранує лапки, коми й переноси рядків (RFC 4180)", () => {
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell("a\r\nb")).toBe('"a\r\nb"');
  });

  it("null/undefined → порожньо; числа й булеві як є", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(3)).toBe("3");
    expect(csvCell(-3)).toBe("-3");
    expect(csvCell(true)).toBe("true");
  });

  it("захищає від формул префіксом '", () => {
    expect(csvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("\t=1")).toBe("'\t=1");
    expect(guardFormula("звичайний")).toBe("звичайний");
  });

  it("захист діє й після екранування (комa у формулі)", () => {
    expect(csvCell("=A1,B1")).toBe('"\'=A1,B1"');
  });

  it("кирилиця й корейська не змінюються", () => {
    expect(csvCell("예지, Уся")).toBe('"예지, Уся"');
  });
});
