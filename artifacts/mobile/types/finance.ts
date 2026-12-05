export type AccountType = 'bank' | 'cash' | 'investment';
export type Flow = 'income' | 'outcome' | 'transfer' | 'investment';
export type TransactionSource = 'manual' | 'cash' | 'pdf';
export type ReimbursementStatus = 'none' | 'pending' | 'reimbursed';

export interface FinanceAccount {
  id: string;
  name: string;
  type: AccountType;
  color: string;
}

export interface FinanceCategory {
  id: string;
  name: string;
  color: string;
}

export interface MerchantRule {
  id: string;
  merchant: string;
  categoryId: string;
}

export interface FinanceTransaction {
  id: string;
  date: string;
  description: string;
  amount: number;
  accountId: string;
  flow: Flow;
  categoryId: string | null;
  comment: string;
  tags: string[];
  source: TransactionSource;
  reimbursable: boolean;
  reimbursementStatus: ReimbursementStatus;
  groupId?: string;
}

export interface TransactionDraft {
  date: string;
  description: string;
  amount: number;
  accountId: string;
  flow: Flow;
  categoryId: string | null;
  comment: string;
  reimbursable: boolean;
  counterpartyAccountId?: string;
}

export interface CashSplitItem {
  description: string;
  amount: number;
  categoryId: string | null;
}

export interface ImportedTransactionDraft {
  date: string;
  description: string;
  amount: number;
  accountId: string;
  flow: Flow;
  categoryId: string | null;
  comment?: string;
  transferMatchId?: string;
}
