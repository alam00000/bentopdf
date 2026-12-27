import Papa from 'papaparse';
import * as XLSX from 'xlsx';

import { trText } from '../i18n/i18n.js';

const PLAIN_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.(\d+))?$/;
const MAX_NUMBER_LENGTH = 15;
const MIN_COLUMN_WIDTH = 8;
const MAX_COLUMN_WIDTH = 60;

function decodeCsv(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function toCell(value: string): XLSX.CellObject {
  const number = PLAIN_NUMBER.exec(value);
  if (!number || value.length > MAX_NUMBER_LENGTH) return { t: 's', v: value };
  const decimals = number[1]?.length ?? 0;
  return {
    t: 'n',
    v: Number(value),
    z: decimals ? `0.${'0'.repeat(decimals)}` : '0',
  };
}

export function csvToXlsx(csv: Uint8Array): Uint8Array {
  const rows = Papa.parse<string[]>(decodeCsv(csv)).data;
  if (!rows.some((row) => row.some((value) => value.trim() !== ''))) {
    throw new Error(trText('CSV file is empty'));
  }

  const widths: number[] = [];
  const cells = rows.map((row) =>
    row.map((rawValue, column) => {
      const value = rawValue.replace(/\r?\n/g, ' ');
      widths[column] = Math.max(
        widths[column] ?? MIN_COLUMN_WIDTH,
        Math.min(value.length + 2, MAX_COLUMN_WIDTH)
      );
      return toCell(value);
    })
  );

  const sheet = XLSX.utils.aoa_to_sheet(cells);
  sheet['!cols'] = widths.map((wch) => ({ wch }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Sheet1');
  return new Uint8Array(XLSX.write(book, { type: 'array', bookType: 'xlsx' }));
}
