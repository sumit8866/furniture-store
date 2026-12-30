/* Reads and writes CSV files, the kind Excel and Google Sheets can open and save. */

/** Excel runs a cell that starts with one of these as a formula. A leading ' makes it plain text. */
const RISKY = /^[=+\-@\t\r]/;

const cell = (value: unknown) => {
  const raw = value === null || value === undefined ? "" : String(value);
  const text = typeof value === "string" && RISKY.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** The mark at the start tells Excel the file is UTF-8, so ₹ and Hindi text stay right. */
export const toCsv = (rows: unknown[][]) => `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;

/** Splits a CSV file into rows of cells. Quoted cells may hold commas, quotes and new lines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  const end = () => {
    row.push(value.replace(/^'(?=[=+\-@])/, "").trim());
    value = "";
  };
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (quoted) {
      if (c !== '"') value += c;
      else if (source[i + 1] === '"') value += source[++i];
      else quoted = false;
    } else if (c === '"' && value.trim() === "") [quoted, value] = [true, ""];
    else if (c === ",") end();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      end();
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
    } else value += c;
  }
  end();
  if (row.some((v) => v !== "")) rows.push(row);
  return rows;
}

/** Turns the bytes of a file into text. Older versions of Excel do not save as UTF-8. */
export function decodeCsv(bytes: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
