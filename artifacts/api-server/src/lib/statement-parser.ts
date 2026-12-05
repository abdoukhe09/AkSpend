export type StatementBank = "santander" | "n26" | "revolut";
export type StatementFlow = "income" | "outcome" | "transfer";
export type ExtractionMethod = "text" | "ocr";
export type BalanceStatus = "matched" | "mismatch" | "unavailable";

export interface ParsedStatementRow {
  rowId: string;
  date: string;
  description: string;
  amount: number;
  categorySuggestion: string | null;
  flowSuggestion: StatementFlow;
  rawText: string;
  balanceAfter: number | null;
}

export interface StatementExtraction {
  bank: StatementBank;
  extractionMethod: ExtractionMethod;
  rows: ParsedStatementRow[];
  unparsedRows: string[];
  warnings: string[];
  openingBalance: number | null;
  closingBalance: number | null;
  balanceDifference: number | null;
  balanceStatus: BalanceStatus;
}

interface MoneyMatch {
  index: number;
  end: number;
  value: number;
}

const monthNumber: Record<string, number> = {
  ene: 1,
  enero: 1,
  feb: 2,
  febrero: 2,
  mar: 3,
  marzo: 3,
  abr: 4,
  abril: 4,
  may: 5,
  mayo: 5,
  jun: 6,
  junio: 6,
  jul: 7,
  julio: 7,
  ago: 8,
  agosto: 8,
  sep: 9,
  sept: 9,
  septiembre: 9,
  oct: 10,
  octubre: 10,
  nov: 11,
  noviembre: 11,
  dic: 12,
  diciembre: 12,
};

const n26CategoryMap: Record<string, string> = {
  comida: "Food",
  "bares y restaurantes": "Bars & Restaurants",
  transporte: "Transport",
  compras: "Clothing",
  "salud y droguería": "Healthcare",
  "salud y drogueria": "Healthcare",
  ocio: "Entertainment / Leisure",
  "multimedia y tecnología": "Technology",
  "multimedia y tecnologia": "Technology",
};

const transactionDatePattern =
  /^\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sep(?:t(?:iembre)?)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)\s+\d{4})\b/i;
const monthDatePattern =
  /^\s*(\d{1,2}\s+(?:ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sep(?:t(?:iembre)?)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)\s+\d{4})\b/i;
const moneyPattern =
  /[−-]?\s*(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?:\s*€)?/g;

function normalizeText(value: string): string {
  return value
    .replace(/\u00a0|\u202f/g, " ")
    .replace(/[−–—]/g, "-")
    .replace(/\r\n?/g, "\n");
}

function normalizeWords(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es-ES")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseSpanishAmount(value: string): number | null {
  const cleaned = value
    .trim()
    .replace(/[€\s]/g, "")
    .replace(/[−–—]/g, "-");
  if (!cleaned) return null;

  const isParenthesized = cleaned.startsWith("(") && cleaned.endsWith(")");
  const withoutParentheses = cleaned.replace(/[()]/g, "");
  let normalized = withoutParentheses;
  if (normalized.includes(",")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (!/\.\d{1,2}$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "");
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  const signed = isParenthesized ? -Math.abs(parsed) : parsed;
  return Math.round(signed * 100) / 100;
}

function moneyMatches(value: string): MoneyMatch[] {
  const pattern = new RegExp(moneyPattern.source, "g");
  return [...value.matchAll(pattern)].flatMap((match) => {
    const token = match[0];
    const parsed = parseSpanishAmount(token);
    if (parsed === null || match.index === undefined) return [];
    return [
      {
        index: match.index,
        end: match.index + token.length,
        value: parsed,
      },
    ];
  });
}

export function parseSpanishDate(value: string): string | null {
  const text = normalizeWords(value);
  const numeric = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (numeric) {
    const day = Number(numeric[1]);
    const month = Number(numeric[2]);
    let year = Number(numeric[3]);
    if (year < 100) year += year < 50 ? 2000 : 1900;
    return toIsoDate(year, month, day);
  }

  const monthDate = text.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
  if (!monthDate) return null;
  const day = Number(monthDate[1]);
  const month = monthNumber[monthDate[2]];
  const year = Number(monthDate[3]);
  return month ? toIsoDate(year, month, day) : null;
}

function toIsoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function extractCategory(description: string): string | null {
  const match = description.match(
    /mastercard\s*[•·]\s*([a-záéíóúüñ ]+?)(?=\s+\d|$)/i,
  );
  if (!match) return null;
  return n26CategoryMap[normalizeWords(match[1])] ?? null;
}

function suggestedFlow(description: string, amount: number): StatementFlow {
  if (/recarga de\s+\*/i.test(description)) return "transfer";
  return amount < 0 ? "outcome" : "income";
}

function cleanDescription(value: string): string {
  return value
    .replace(/mastercard\s*[•·].*$/i, "")
    .replace(/\s*[|•·]+\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s:;,.|-]+|[\s:;,.|-]+$/g, "")
    .trim();
}

function isNonTransactionLine(value: string): boolean {
  return /\b(extracto bancario|movimientos de tu cuenta|saldo anterior|saldo inicial|saldo final|resumen|datos del titular|información legal|informacion legal|página \d+|pagina \d+|n26 bank|revolut ltd|santander|total de movimientos)\b/i.test(
    value,
  );
}

function parseSantander(text: string): {
  rows: ParsedStatementRow[];
  unparsed: string[];
  openingBalance: number | null;
  closingBalance: number | null;
} {
  const rows: ParsedStatementRow[] = [];
  const unparsed: string[] = [];
  const lines = normalizeText(text).split("\n");

  for (const originalLine of lines) {
    const line = originalLine.trim();
    const dateMatch = line.match(transactionDatePattern);
    if (!dateMatch || isNonTransactionLine(line)) continue;
    const date = parseSpanishDate(dateMatch[1]);
    const rest = line.slice(dateMatch[0].length).trim();
    const amounts = moneyMatches(rest);
    if (!date || amounts.length === 0) {
      if (/\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/.test(line)) unparsed.push(line);
      continue;
    }

    const amountMatch = amounts.length > 1 ? amounts[amounts.length - 2] : amounts[0];
    const balanceMatch = amounts.length > 1 ? amounts[amounts.length - 1] : null;
    const description = cleanDescription(rest.slice(0, amountMatch.index));
    if (!description) {
      unparsed.push(line);
      continue;
    }

    rows.push({
      rowId: `row-${rows.length + 1}`,
      date,
      description,
      amount: amountMatch.value,
      categorySuggestion: null,
      flowSuggestion: suggestedFlow(description, amountMatch.value),
      rawText: line,
      balanceAfter: balanceMatch?.value ?? null,
    });
  }

  return {
    rows,
    unparsed: uniqueRows(unparsed),
    openingBalance: findLabeledBalance(lines, /saldo\s+(?:anterior|inicial|de apertura)/i),
    closingBalance:
      findLabeledBalance(lines, /saldo\s+(?:final|de cierre|al cierre|actual)/i) ??
      rows.at(-1)?.balanceAfter ??
      null,
  };
}

function parseN26(text: string): {
  rows: ParsedStatementRow[];
  unparsed: string[];
  openingBalance: number | null;
  closingBalance: number | null;
} {
  const rows: ParsedStatementRow[] = [];
  const unparsed: string[] = [];
  const lines = normalizeText(text).split("\n");
  const dateLines: Array<{ index: number; date: string; dateToken: string }> = [];

  lines.forEach((line, index) => {
    const match = line.match(transactionDatePattern);
    if (!match) return;
    const date = parseSpanishDate(match[1]);
    if (date) dateLines.push({ index, date, dateToken: match[1] });
  });

  dateLines.forEach((entry, index) => {
    const nextIndex = dateLines[index + 1]?.index ?? lines.length;
    let startIndex = 0;
    for (let cursor = entry.index - 1; cursor >= 0; cursor -= 1) {
      if (moneyMatches(lines[cursor]).length > 0) {
        startIndex = cursor + 1;
        break;
      }
    }
    let amountLineIndex = entry.index;
    while (
      amountLineIndex < nextIndex &&
      moneyMatches(lines[amountLineIndex]).length === 0
    ) {
      amountLineIndex += 1;
    }
    if (amountLineIndex >= nextIndex) {
      const raw = lines.slice(startIndex, nextIndex).join(" ").trim();
      if (raw && !isNonTransactionLine(raw)) unparsed.push(raw.slice(0, 240));
      return;
    }

    const block = lines.slice(startIndex, amountLineIndex + 1);
    const blockText = block.join(" ").trim();
    const amounts = moneyMatches(lines[amountLineIndex]);
    if (!amounts.length || isNonTransactionLine(blockText)) return;

    const amount = amounts[amounts.length - 1].value;
    const categorySuggestion = extractCategory(blockText);
    const descriptionLines = block
      .map((line) => line.trim())
      .filter(
        (line) =>
          line &&
          !transactionDatePattern.test(line) &&
          moneyMatches(line).length === 0 &&
          !isNonTransactionLine(line) &&
          !/^mastercard\s*[•·]/i.test(line) &&
          !/^cuenta\b/i.test(line),
      );
    const description = cleanDescription(descriptionLines.join(" "));

    if (!description) {
      unparsed.push(blockText.slice(0, 240));
      return;
    }

    rows.push({
      rowId: `row-${rows.length + 1}`,
      date: entry.date,
      description,
      amount,
      categorySuggestion,
      flowSuggestion: suggestedFlow(description, amount),
      rawText: blockText.slice(0, 500),
      balanceAfter: null,
    });
  });

  return {
    rows,
    unparsed: uniqueRows(unparsed),
    openingBalance: findLabeledBalance(lines, /saldo\s+(?:anterior|inicial|de apertura)/i),
    closingBalance: findLabeledBalance(lines, /saldo\s+(?:final|de cierre|al cierre|actual)/i),
  };
}

function parseRevolut(text: string): {
  rows: ParsedStatementRow[];
  unparsed: string[];
  openingBalance: number | null;
  closingBalance: number | null;
} {
  const rows: ParsedStatementRow[] = [];
  const unparsed: string[] = [];
  const lines = normalizeText(text).split("\n");

  for (const originalLine of lines) {
    const line = originalLine.trim();
    const firstDate = line.match(monthDatePattern);
    if (!firstDate || isNonTransactionLine(line)) continue;
    const date = parseSpanishDate(firstDate[1]);
    if (!date) continue;

    const afterDate = line.slice(firstDate[0].length).trim();
    const secondDate = afterDate.match(monthDatePattern);
    const afterValueDate = secondDate
      ? afterDate.slice(secondDate[0].length).trim()
      : afterDate;
    const amounts = moneyMatches(afterValueDate);
    if (amounts.length < 2) {
      if (/\b(?:recarga|transferencia|compra|pago|abono)\b/i.test(afterValueDate)) {
        unparsed.push(line);
      }
      continue;
    }

    const tail = amounts.slice(-3);
    let amount: number;
    let balanceAfter: number | null = null;
    let descriptionEnd: number;

    if (tail.length >= 3) {
      const moneyOut = tail[tail.length - 3];
      const moneyIn = tail[tail.length - 2];
      balanceAfter = tail[tail.length - 1].value;
      if (Math.abs(moneyOut.value) > 0) amount = -Math.abs(moneyOut.value);
      else amount = Math.abs(moneyIn.value);
      descriptionEnd = moneyOut.index;
    } else {
      const movement = tail[0];
      const balance = tail[1];
      const explicitSign = /(?:^|\s)[+-]\s*(?:\d|\.)/.test(afterValueDate);
      const descriptionHasOut = /\b(?:dinero enviado|pago con tarjeta|compra|retirada)\b/i.test(afterValueDate);
      amount =
        explicitSign
          ? movement.value
          : descriptionHasOut
            ? -Math.abs(movement.value)
            : Math.abs(movement.value);
      balanceAfter = balance.value;
      descriptionEnd = movement.index;
    }

    const description = cleanDescription(afterValueDate.slice(0, descriptionEnd));
    if (!description || Math.abs(amount) < 0.005) {
      unparsed.push(line);
      continue;
    }

    rows.push({
      rowId: `row-${rows.length + 1}`,
      date,
      description,
      amount: Math.round(amount * 100) / 100,
      categorySuggestion: null,
      flowSuggestion: suggestedFlow(description, amount),
      rawText: line,
      balanceAfter,
    });
  }

  return {
    rows,
    unparsed: uniqueRows(unparsed),
    openingBalance: findLabeledBalance(lines, /saldo\s+(?:anterior|inicial|de apertura)/i),
    closingBalance:
      findLabeledBalance(lines, /saldo\s+(?:final|de cierre|al cierre|actual)/i) ??
      rows.at(-1)?.balanceAfter ??
      null,
  };
}

function findLabeledBalance(lines: string[], label: RegExp): number | null {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index];
    if (!label.test(line)) continue;
    const amounts = moneyMatches(line);
    if (amounts.length) return amounts.at(-1)?.value ?? null;
    const nextLine = lines[index + 1] ?? "";
    const nextAmounts = moneyMatches(nextLine);
    if (nextAmounts.length) return nextAmounts.at(-1)?.value ?? null;
  }
  return null;
}

function uniqueRows(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].slice(0, 30);
}

function inferBalanceCheck(
  rows: ParsedStatementRow[],
  openingBalance: number | null,
  closingBalance: number | null,
): {
  openingBalance: number | null;
  closingBalance: number | null;
  balanceDifference: number | null;
  balanceStatus: BalanceStatus;
} {
  let opening = openingBalance;
  let closing = closingBalance;

  if (
    (opening === null || closing === null) &&
    rows.length > 1 &&
    rows.every((row) => row.balanceAfter !== null)
  ) {
    const amounts = rows.map((row) => row.amount);
    const balances = rows.map((row) => row.balanceAfter as number);
    const ascendingWorks = amounts.every(
      (amount, index) =>
        index === 0 || Math.abs(balances[index - 1] + amount - balances[index]) <= 0.02,
    );
    const descendingWorks = amounts.every(
      (amount, index) =>
        index === amounts.length - 1 ||
        Math.abs(balances[index] - amount - balances[index + 1]) <= 0.02,
    );

    if (ascendingWorks) {
      opening ??= balances[0] - amounts[0];
      closing ??= balances.at(-1) ?? null;
    } else if (descendingWorks) {
      opening ??= (balances.at(-1) ?? 0) - (amounts.at(-1) ?? 0);
      closing ??= balances[0] ?? null;
    }
  }

  if (opening === null || closing === null) {
    return {
      openingBalance: opening,
      closingBalance: closing,
      balanceDifference: null,
      balanceStatus: "unavailable",
    };
  }

  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const difference = Math.round((opening + total - closing) * 100) / 100;
  return {
    openingBalance: opening,
    closingBalance: closing,
    balanceDifference: difference,
    balanceStatus: Math.abs(difference) <= 0.02 ? "matched" : "mismatch",
  };
}

export function parseStatementText(
  bank: StatementBank,
  inputText: string,
  extractionMethod: ExtractionMethod = "text",
): StatementExtraction {
  const text = normalizeText(inputText);
  const parsed =
    bank === "santander"
      ? parseSantander(text)
      : bank === "n26"
        ? parseN26(text)
        : parseRevolut(text);
  const check = inferBalanceCheck(
    parsed.rows,
    parsed.openingBalance,
    parsed.closingBalance,
  );

  const warnings: string[] = [];
  if (parsed.rows.length === 0) {
    warnings.push(
      "No transaction rows were detected. Check that this is a supported Spanish statement.",
    );
  }
  if (parsed.unparsed.length > 0) {
    warnings.push(
      `${parsed.unparsed.length} possible transaction line(s) need manual review before import.`,
    );
  }
  if (check.balanceStatus === "mismatch") {
    warnings.push(
      `The statement balance differs from the calculated balance by ${Math.abs(check.balanceDifference ?? 0).toFixed(2)} €.`,
    );
  } else if (check.balanceStatus === "unavailable" && check.closingBalance !== null) {
    warnings.push("The opening balance was not found, so the statement balance could not be verified.");
  }
  if (extractionMethod === "ocr") {
    warnings.push("This PDF had no readable text layer; rows were extracted with Spanish OCR and need careful review.");
  }

  return {
    bank,
    extractionMethod,
    rows: parsed.rows,
    unparsedRows: parsed.unparsed,
    warnings,
    ...check,
  };
}
