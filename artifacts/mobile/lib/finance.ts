import type {
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
} from '@/types/finance';
import { categoryColors } from '@/constants/colors';

export function createId(): string {
  return `${Date.now()}${Math.random().toString(36).slice(2, 9)}`;
}

export function formatEuro(amount: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatSignedEuro(transaction: FinanceTransaction): string {
  const amount = formatEuro(Math.abs(transaction.amount));
  if (transaction.amount < 0) return `−${amount}`;
  if (transaction.flow === 'income' || transaction.flow === 'transfer') {
    return `+${amount}`;
  }
  return amount;
}

export function formatDateInput(date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

export function isoDateToInput(value: string): string {
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return formatDateInput();
  return `${day}/${month}/${year}`;
}

export function parseDateInput(value: string): string | null {
  const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseEuroInput(value: string): number | null {
  let normalized = value.trim().replace(/[€\s]/g, '');
  if (!normalized) return null;
  if (normalized.includes(',')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else {
    normalized = normalized.replace(/,/g, '');
  }
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

export function monthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(value: string): string {
  const [year, month] = value.split('-').map(Number);
  if (!year || !month) return value;
  const label = new Date(year, month - 1, 1).toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  });
  return label.charAt(0).toLocaleUpperCase('es-ES') + label.slice(1);
}

export function shiftMonth(value: string, offset: number): string {
  const [year, month] = value.split('-').map(Number);
  const date = new Date(year, month - 1 + offset, 1);
  return monthKey(date);
}

export function formatShortDate(value: string): string {
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}

export function getAccountBalance(
  accountId: string,
  transactions: FinanceTransaction[],
): number {
  return transactions
    .filter((transaction) => transaction.accountId === accountId)
    .reduce((total, transaction) => total + transaction.amount, 0);
}

export function getMonthTransactions(
  transactions: FinanceTransaction[],
  month: string,
): FinanceTransaction[] {
  return transactions.filter((transaction) => transaction.date.startsWith(month));
}

export function getMonthlyAmount(
  transactions: FinanceTransaction[],
  month: string,
  flow: FinanceTransaction['flow'],
): number {
  return getMonthTransactions(transactions, month)
    .filter((transaction) => transaction.flow === flow)
    .reduce((total, transaction) => total + Math.abs(transaction.amount), 0);
}

export function getPersonalSpend(
  transactions: FinanceTransaction[],
  month: string,
): number {
  return getMonthTransactions(transactions, month)
    .filter(
      (transaction) =>
        transaction.flow === 'outcome' && !transaction.reimbursable,
    )
    .reduce((total, transaction) => total + Math.abs(transaction.amount), 0);
}

export function getPendingReimbursements(
  transactions: FinanceTransaction[],
): number {
  return transactions
    .filter(
      (transaction) =>
        transaction.flow === 'outcome' &&
        transaction.reimbursable &&
        transaction.reimbursementStatus === 'pending',
    )
    .reduce((total, transaction) => total + Math.abs(transaction.amount), 0);
}

export interface CategoryTotal {
  id: string;
  name: string;
  color: string;
  amount: number;
}

export function getCategoryTotals(
  transactions: FinanceTransaction[],
  categories: FinanceCategory[],
  month: string,
): CategoryTotal[] {
  const totals = new Map<string, number>();
  getMonthTransactions(transactions, month)
    .filter(
      (transaction) =>
        transaction.flow === 'outcome' && !transaction.reimbursable,
    )
    .forEach((transaction) => {
      const id = transaction.categoryId ?? 'unclassified';
      totals.set(id, (totals.get(id) ?? 0) + Math.abs(transaction.amount));
    });

  const categoryLookup = new Map(categories.map((category) => [category.id, category]));
  return [...totals.entries()]
    .map(([id, amount]) => {
      const category = categoryLookup.get(id);
      return {
        id,
        name: category?.name ?? 'To classify',
        color: category?.color ?? categoryColors[6],
        amount,
      };
    })
    .sort((left, right) => right.amount - left.amount);
}

export function getLastSixMonths(referenceMonth = monthKey()): string[] {
  return Array.from({ length: 6 }, (_, index) =>
    shiftMonth(referenceMonth, index - 5),
  );
}

export function getTransactionAccountName(
  transaction: FinanceTransaction,
  accounts: FinanceAccount[],
): string {
  return accounts.find((account) => account.id === transaction.accountId)?.name
    ?? 'Unknown account';
}
