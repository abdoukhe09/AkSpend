import assert from "node:assert/strict";
import test from "node:test";
import {
  parseSpanishAmount,
  parseSpanishDate,
  parseStatementText,
} from "../src/lib/statement-parser.ts";

test("parses Spanish amounts and dd/mm/yyyy dates", () => {
  assert.equal(parseSpanishAmount("-3.628,22 €"), -3628.22);
  assert.equal(parseSpanishAmount("1.234,56"), 1234.56);
  assert.equal(parseSpanishDate("06/06/2026"), "2026-06-06");
  assert.equal(parseSpanishDate("6 jun 2026"), "2026-06-06");
});

test("parses Santander movements and verifies opening plus movements", () => {
  const result = parseStatementText(
    "santander",
    [
      "Movimientos de tu cuenta",
      "Saldo anterior: 1.000,00 €",
      "01/06/2026 MERCADONA -12,50 € 987,50 €",
      "02/06/2026 NÓMINA 2.000,00 € 2.987,50 €",
      "Saldo final: 2.987,50 €",
    ].join("\n"),
  );

  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].description, "MERCADONA");
  assert.equal(result.rows[0].amount, -12.5);
  assert.equal(result.rows[1].flowSuggestion, "income");
  assert.equal(result.balanceStatus, "matched");
  assert.equal(result.balanceDifference, 0);
});

test("maps N26 labels and preserves rows that need manual review", () => {
  const result = parseStatementText(
    "n26",
    [
      "Extracto bancario",
      "MERCADONA",
      "Mastercard • Comida",
      "01/06/2026",
      "-12,50 €",
      "Cafetería",
      "Mastercard • Bares y restaurantes",
      "02/06/2026",
      "-5,00 €",
      "03/06/2026",
      "-2,00 €",
    ].join("\n"),
  );

  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].categorySuggestion, "Food");
  assert.equal(result.rows[1].categorySuggestion, "Bars & Restaurants");
  assert.equal(result.unparsedRows.length, 1);
  assert.match(result.warnings[0], /manual review/i);
});

test("marks Revolut top-ups as transfers and checks running balances", () => {
  const result = parseStatementText(
    "revolut",
    [
      "6 jun 2026 6 jun 2026 Recarga de *0716 0,00 50,00 1.234,56",
      "7 jun 2026 7 jun 2026 MERCADONA 20,00 0,00 1.214,56",
    ].join("\n"),
  );

  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].amount, 50);
  assert.equal(result.rows[0].flowSuggestion, "transfer");
  assert.equal(result.rows[1].amount, -20);
  assert.equal(result.balanceStatus, "matched");
});

test("reports an explicit balance mismatch instead of hiding it", () => {
  const result = parseStatementText(
    "santander",
    [
      "Saldo anterior: 100,00 €",
      "01/06/2026 MERCADONA -10,00 € 91,00 €",
      "Saldo final: 91,00 €",
    ].join("\n"),
  );

  assert.equal(result.balanceStatus, "mismatch");
  assert.equal(result.balanceDifference, -1);
  assert.ok(result.warnings.some((warning) => warning.includes("differs")));
});
