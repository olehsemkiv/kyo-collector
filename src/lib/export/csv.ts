/** CSV для Excel: UTF-8 з BOM, RFC 4180, захист від формул. Чиста логіка. */

export const CSV_BOM = "﻿";

export type CsvColumn<Row> = { header: string; value: (row: Row) => unknown };

/** Значення, що починається з = + - @ (або таб/CR), Excel може прочитати як формулу. */
export function guardFormula(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s: string;
  if (typeof value === "string") s = guardFormula(value);
  else if (typeof value === "boolean") s = value ? "true" : "false";
  else s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv<Row>(rows: readonly Row[], columns: readonly CsvColumn<Row>[]): string {
  const lines = [columns.map((c) => csvCell(c.header)).join(",")];
  for (const row of rows) lines.push(columns.map((c) => csvCell(c.value(row))).join(","));
  return CSV_BOM + lines.join("\r\n") + "\r\n";
}
