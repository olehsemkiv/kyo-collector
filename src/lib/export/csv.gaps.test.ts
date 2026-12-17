import { describe, expect, it } from "vitest";
import { csvCell, CSV_BOM, guardFormula, toCsv } from "./csv";

/** Мінімальний RFC 4180-парсер для round-trip. */
function parseCsv(text: string): string[][] {
  const t = text.startsWith(CSV_BOM) ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\r" && t[i + 1] === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i++; }
    else cell += c;
  }
  return rows;
}

describe("CSV (прогалини)", () => {
  it("кожен ведучий небезпечний символ = + - @ \\t \\r дає префікс '", () => {
    for (const lead of ["=", "+", "-", "@", "\t", "\r"]) {
      const v = `${lead}SUM(A1)`;
      expect(guardFormula(v), JSON.stringify(lead)).toBe(`'${v}`);
      // і після екранування комірка не починається з небезпечного символу
      expect(csvCell(v).replace(/^"/, "")[0], JSON.stringify(lead)).toBe("'");
    }
  });

  it("класичні payload-и не стають формулою", () => {
    for (const v of ["=cmd|' /C calc'!A0", "+1+1", "-2+3", "@SUM(1)", '=HYPERLINK("http://x","y")']) {
      const cell = csvCell(v);
      expect(cell.replace(/^"/, "")).toMatch(/^'/);
    }
  });

  it("безпечні значення не змінюються; символ у середині не чіпається", () => {
    for (const v of ["abc", "a=b", "a+b", "a-b", "x@y", " =x", "'=x", "0", "１=x"]) expect(guardFormula(v)).toBe(v);
  });

  it("числа (в т.ч. від'ємні) і булеві не отримують префікса", () => {
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(0)).toBe("0");
    expect(csvCell(true)).toBe("true");
    expect(csvCell(false)).toBe("false");
  });

  it("заголовки теж захищені", () => {
    const out = toCsv([{ a: 1 }], [{ header: "=evil", value: (r) => r.a }]);
    expect(out.slice(1).split("\r\n")[0]).toBe("'=evil");
  });

  it("BOM рівно один, на початку; кінець — CRLF; порожній набір → лише заголовок", () => {
    const out = toCsv([], [{ header: "a", value: () => 1 }, { header: "b", value: () => 2 }]);
    expect(out).toBe(`${CSV_BOM}a,b\r\n`);
    expect(out.charCodeAt(0)).toBe(0xfeff);
    expect(out.indexOf(CSV_BOM, 1)).toBe(-1);
  });

  it("round-trip: лапки, коми, \\n, \\r\\n, емодзі, кирилиця, корейська, порожні значення", () => {
    const rows = [
      { a: 'він сказав "привіт"', b: "a,b,c", c: "рядок1\nрядок2", d: "x\r\ny" },
      { a: "💜 예지", b: "", c: null, d: undefined },
      { a: '""', b: ",", c: '"', d: "\n" },
    ];
    const cols = (["a", "b", "c", "d"] as const).map((k) => ({ header: k, value: (r: (typeof rows)[number]) => r[k] }));
    const parsed = parseCsv(toCsv(rows, cols));
    expect(parsed[0]).toEqual(["a", "b", "c", "d"]);
    expect(parsed).toHaveLength(4);
    expect(parsed[1]).toEqual(['він сказав "привіт"', "a,b,c", "рядок1\nрядок2", "x\r\ny"]);
    expect(parsed[2]).toEqual(["💜 예지", "", "", ""]);
    expect(parsed[3]).toEqual(['""', ",", '"', "\n"]);
  });

  it("значення з \\r на початку: і захист, і лапки (бо є \\r)", () => {
    expect(csvCell("\rabc")).toBe('"\'\rabc"');
  });

  it("об'єкти/масиви не падають (String)", () => {
    expect(() => csvCell({ a: 1 })).not.toThrow();
    expect(csvCell(12345678901234)).toBe("12345678901234");
  });
});
