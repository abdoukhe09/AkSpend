import type {
  FinanceAccount,
  FinanceTransaction,
  MerchantRule,
} from '@/types/finance';

export function normalizeMerchant(value: string): string {
  const words = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleUpperCase('es-ES')
    .replace(/[^A-Z0-9& ]/g, ' ')
    .replace(/\b(?:TARJETA|CARD|POS|COMPRA|PAGO|REF|AUT|Nº|NO)\b/g, ' ')
    .replace(/\b\d{3,}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ');
  if (!words[0]) return '';
  const knownTwoWordMerchants = new Set(['EASY VENDING', 'EL CORTE']);
  const firstTwo = words.slice(0, 2).join(' ');
  return knownTwoWordMerchants.has(firstTwo) ? firstTwo : words[0];
}

export function getMerchantRuleCategory(
  description: string,
  rules: MerchantRule[],
): string | null {
  const merchant = normalizeMerchant(description);
  if (!merchant) return null;
  return (
    rules.find((rule) => normalizeMerchant(rule.merchant) === merchant)?.categoryId ??
    null
  );
}

export function isStatementDuplicate(
  accountId: string,
  date: string,
  amount: number,
  description: string,
  transactions: FinanceTransaction[],
  ignoredIds: Set<string> = new Set(),
): boolean {
  const normalizedDescription = description
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-ES')
    .replace(/\s+/g, ' ')
    .trim();
  return transactions.some((transaction) => {
    if (ignoredIds.has(transaction.id)) return false;
    const candidateDescription = transaction.description
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es-ES')
      .replace(/\s+/g, ' ')
      .trim();
    return (
      transaction.accountId === accountId &&
      transaction.date === date &&
      Math.round(transaction.amount * 100) === Math.round(amount * 100) &&
      candidateDescription === normalizedDescription
    );
  });
}

export interface SuggestedTransfer {
  transaction: FinanceTransaction;
  accountName: string;
  dateDistance: number;
}

export function findSuggestedTransfer(
  accountId: string,
  date: string,
  amount: number,
  description: string,
  transactions: FinanceTransaction[],
  accounts: FinanceAccount[],
): SuggestedTransfer | null {
  if (!Number.isFinite(amount) || Math.abs(amount) < 0.005) return null;
  const dateTime = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(dateTime)) return null;
  const normalizedDescription = normalizeMerchant(description);
  const matches = transactions.flatMap((transaction) => {
    if (
      transaction.accountId === accountId ||
      transaction.flow === 'transfer' ||
      transaction.groupId ||
      Math.sign(transaction.amount) === Math.sign(amount) ||
      Math.round(Math.abs(transaction.amount) * 100) !==
        Math.round(Math.abs(amount) * 100)
    ) {
      return [];
    }
    const transactionTime = Date.parse(`${transaction.date}T00:00:00Z`);
    const dateDistance = Math.abs(transactionTime - dateTime) / 86_400_000;
    if (dateDistance > 3) return [];

    const accountName =
      accounts.find((account) => account.id === transaction.accountId)?.name ??
      'another account';
    const accountHint =
      normalizedDescription.includes(normalizeMerchant(accountName)) ||
      normalizeMerchant(transaction.description).includes(
        normalizeMerchant(description),
      );
    return [{ transaction, accountName, dateDistance, accountHint }];
  });
  matches.sort(
    (a, b) =>
      Number(b.accountHint) - Number(a.accountHint) ||
      a.dateDistance - b.dateDistance,
  );
  const best = matches[0];
  return best
    ? {
        transaction: best.transaction,
        accountName: best.accountName,
        dateDistance: best.dateDistance,
      }
    : null;
}
