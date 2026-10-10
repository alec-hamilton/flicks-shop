/**
 * CSV as spreadsheets read and save it (RFC 4180): comma-separated, fields quoted when they
 * hold a comma, quote or line break, with quotes doubled inside them.
 */

/** Tells Excel the file is UTF-8, so accented names survive being opened and saved. */
const byteOrderMark = "﻿";

/** A CSV file that can't be read, at a row as a spreadsheet numbers it (the header is row 1). */
export class CsvError extends Error {
  constructor(
    readonly row: number,
    message: string
  ) {
    super(message);
  }
}

/**
 * Parses CSV text into rows of fields. Accepts a byte order mark and CRLF or LF line ends. A
 * quote inside an unquoted field is taken literally, as Excel does.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let quotedRow = 0;
  let i = text.startsWith(byteOrderMark) ? 1 : 0;

  const endField = () => {
    row.push(field);
    field = "";
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };

  for (; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"' && field === "") {
      quoted = true;
      quotedRow = rows.length + 1;
    } else if (c === ",") {
      endField();
    } else if (c === "\r" && text[i + 1] === "\n") {
      endRow();
      i++;
    } else if (c === "\n" || c === "\r") {
      endRow();
    } else {
      field += c;
    }
  }
  if (quoted) {
    throw new CsvError(quotedRow, "A quoted field is never closed");
  }
  // A final line end doesn't start another row.
  if (field !== "" || row.length > 0) {
    endRow();
  }
  return rows;
}

function formatField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Formats rows of fields as CSV, with a byte order mark and a line end after every row. */
export function formatCsv(rows: string[][]): string {
  return (
    byteOrderMark +
    rows.map((fields) => `${fields.map(formatField).join(",")}\n`).join("")
  );
}
