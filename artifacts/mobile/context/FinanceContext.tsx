import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { accountColors, categoryColors } from '@/constants/colors';
import { createId } from '@/lib/finance';
import { normalizeMerchant } from '@/lib/statement-import';
import type {
  AccountType,
  CashSplitItem,
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
  ImportedTransactionDraft,
  MerchantRule,
  TransactionDraft,
} from '@/types/finance';

const STORAGE_KEY = 'akspend.local.v1';

const defaultAccounts: FinanceAccount[] = [
  { id: 'santander', name: 'Santander', type: 'bank', color: accountColors[0] },
  { id: 'n26', name: 'N26', type: 'bank', color: accountColors[1] },
  { id: 'revolut', name: 'Revolut', type: 'bank', color: accountColors[2] },
  { id: 'cash', name: 'Cash', type: 'cash', color: accountColors[3] },
  {
    id: 'gold',
    name: 'Gold (Kinesis)',
    type: 'investment',
    color: accountColors[4],
  },
];

const defaultCategoryNames = [
  'Food',
  'Bars & Restaurants',
  'Transport',
  'Housing / Rent',
  'Utilities',
  'Technology',
  'Healthcare',
  'Clothing',
  'Entertainment / Leisure',
  'Donation',
  'Investment',
  'Gold',
  'Pr.AiMom',
  'Reimbursement',
  'Other',
];

const defaultCategories: FinanceCategory[] = defaultCategoryNames.map(
  (name, index) => ({
    id: `category-${index + 1}`,
    name,
    color: categoryColors[index % categoryColors.length],
  }),
);

interface FinanceSnapshot {
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  transactions: FinanceTransaction[];
  merchantRules: MerchantRule[];
}

interface FinanceContextValue extends FinanceSnapshot {
  isLoading: boolean;
  storageError: string | null;
  addTransaction: (draft: TransactionDraft) => void;
  updateTransaction: (id: string, draft: TransactionDraft) => void;
  deleteTransaction: (id: string) => void;
  addCashSplit: (items: CashSplitItem[], date: string) => void;
  importTransactions: (drafts: ImportedTransactionDraft[]) => void;
  saveMerchantRule: (merchant: string, categoryId: string) => void;
  addAccount: (name: string, type: AccountType, color: string) => void;
  updateAccount: (
    id: string,
    patch: Pick<FinanceAccount, 'name' | 'type' | 'color'>,
  ) => void;
  addCategory: (name: string, color: string) => void;
  updateCategory: (id: string, patch: Pick<FinanceCategory, 'name' | 'color'>) => void;
  deleteCategory: (id: string) => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

function normalizeSnapshot(value: unknown): FinanceSnapshot | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<FinanceSnapshot>;
  if (
    !Array.isArray(candidate.accounts) ||
    !Array.isArray(candidate.categories) ||
    !Array.isArray(candidate.transactions)
  ) {
    return null;
  }
  return {
    accounts: candidate.accounts,
    categories: candidate.categories,
    transactions: candidate.transactions,
    merchantRules: Array.isArray(candidate.merchantRules)
      ? candidate.merchantRules
      : [],
  };
}

function makeTransaction(
  draft: TransactionDraft,
  id: string,
  accountId: string,
  amount: number,
  groupId?: string,
  existing?: FinanceTransaction,
): FinanceTransaction {
  const reimbursable = draft.flow === 'outcome' && draft.reimbursable;
  return {
    id,
    date: draft.date,
    description: draft.description.trim(),
    amount,
    accountId,
    flow: draft.flow,
    categoryId: draft.flow === 'transfer' ? null : draft.categoryId,
    comment: draft.comment.trim(),
    tags: existing?.tags ?? [],
    source: accountId === 'cash' ? 'cash' : 'manual',
    reimbursable,
    reimbursementStatus: reimbursable
      ? existing?.reimbursementStatus === 'reimbursed'
        ? 'reimbursed'
        : 'pending'
      : 'none',
    ...(groupId ? { groupId } : {}),
  };
}

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<FinanceSnapshot>({
    accounts: defaultAccounts,
    categories: defaultCategories,
    transactions: [],
    merchantRules: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [mayPersist, setMayPersist] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!active) return;
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          const normalized = normalizeSnapshot(parsed);
          if (!normalized) {
            throw new Error('Saved finance data has an unexpected format.');
          }
          setSnapshot(normalized);
        }
        setMayPersist(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStorageError(
          error instanceof Error
            ? error.message
            : 'AkSpend could not read its saved data.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mayPersist || isLoading) return;
    const timeout = setTimeout(() => {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
        .then(() => setStorageError(null))
        .catch((error: unknown) => {
          setStorageError(
            error instanceof Error
              ? error.message
              : 'AkSpend could not save your latest changes.',
          );
        });
    }, 200);
    return () => clearTimeout(timeout);
  }, [isLoading, mayPersist, snapshot]);

  const addTransaction = useCallback((draft: TransactionDraft) => {
    setSnapshot((current) => {
      if (draft.flow === 'transfer' && draft.counterpartyAccountId) {
        const groupId = createId();
        const amount = Math.abs(draft.amount);
        return {
          ...current,
          transactions: [
            ...current.transactions,
            makeTransaction(draft, createId(), draft.accountId, -amount, groupId),
            makeTransaction(
              draft,
              createId(),
              draft.counterpartyAccountId,
              amount,
              groupId,
            ),
          ],
        };
      }
      const amount =
        draft.flow === 'income' ? Math.abs(draft.amount) : -Math.abs(draft.amount);
      return {
        ...current,
        transactions: [
          ...current.transactions,
          makeTransaction(draft, createId(), draft.accountId, amount),
        ],
      };
    });
  }, []);

  const updateTransaction = useCallback(
    (id: string, draft: TransactionDraft) => {
      setSnapshot((current) => {
        const selected = current.transactions.find((item) => item.id === id);
        if (!selected) return current;
        const group = selected.groupId
          ? current.transactions.filter((item) => item.groupId === selected.groupId)
          : [selected];
        const retained = current.transactions.filter((item) => {
          if (item.id === selected.id) return false;
          return selected.groupId ? item.groupId !== selected.groupId : true;
        });

        if (draft.flow === 'transfer' && draft.counterpartyAccountId) {
          const priorOutgoing = group.find((item) => item.amount < 0);
          const priorIncoming = group.find((item) => item.amount >= 0);
          const groupId = selected.groupId ?? createId();
          const amount = Math.abs(draft.amount);
          const outgoingId = priorOutgoing?.id ?? selected.id;
          const incomingId =
            priorIncoming?.id && priorIncoming.id !== outgoingId
              ? priorIncoming.id
              : createId();
          return {
            ...current,
            transactions: [
              ...retained,
              makeTransaction(
                draft,
                outgoingId,
                draft.accountId,
                -amount,
                groupId,
                priorOutgoing,
              ),
              makeTransaction(
                draft,
                incomingId,
                draft.counterpartyAccountId,
                amount,
                groupId,
                priorIncoming,
              ),
            ],
          };
        }

        const amount =
          draft.flow === 'income' ? Math.abs(draft.amount) : -Math.abs(draft.amount);
        const adjustedDraft = {
          ...draft,
          reimbursable:
            draft.flow === 'outcome' &&
            (draft.reimbursable ||
              group.some((item) => item.reimbursementStatus === 'reimbursed')),
        };
        const updated = makeTransaction(
          adjustedDraft,
          selected.id,
          draft.accountId,
          amount,
          undefined,
          selected,
        );
        return { ...current, transactions: [...retained, updated] };
      });
    },
    [],
  );

  const deleteTransaction = useCallback((id: string) => {
    setSnapshot((current) => {
      const selected = current.transactions.find((item) => item.id === id);
      if (!selected) return current;
      return {
        ...current,
        transactions: current.transactions.filter(
          (item) =>
            item.id !== id &&
            (!selected.groupId || item.groupId !== selected.groupId),
        ),
      };
    });
  }, []);

  const addCashSplit = useCallback((items: CashSplitItem[], date: string) => {
    setSnapshot((current) => ({
      ...current,
      transactions: [
        ...current.transactions,
        ...items.map((item) =>
          makeTransaction(
            {
              date,
              description: item.description,
              amount: item.amount,
              accountId: 'cash',
              flow: 'outcome',
              categoryId: item.categoryId,
              comment: '',
              reimbursable: false,
            },
            createId(),
            'cash',
            -Math.abs(item.amount),
          ),
        ),
      ],
    }));
  }, []);

  const importTransactions = useCallback(
    (drafts: ImportedTransactionDraft[]) => {
      setSnapshot((current) => {
        const matchedExisting = new Map<string, string>();
        const imported: FinanceTransaction[] = [];

        drafts.forEach((draft) => {
          const id = createId();
          const partner = draft.transferMatchId
            ? current.transactions.find(
                (transaction) => transaction.id === draft.transferMatchId,
              )
            : undefined;
          const canLink =
            draft.flow === 'transfer' &&
            partner !== undefined &&
            partner.accountId !== draft.accountId &&
            !partner.groupId &&
            partner.flow !== 'transfer' &&
            Math.sign(partner.amount) !== Math.sign(draft.amount) &&
            Math.round(Math.abs(partner.amount) * 100) ===
              Math.round(Math.abs(draft.amount) * 100);
          const groupId = canLink ? createId() : undefined;
          if (canLink && partner) matchedExisting.set(partner.id, groupId!);

          imported.push({
            id,
            date: draft.date,
            description: draft.description.trim(),
            amount: draft.amount,
            accountId: draft.accountId,
            flow: draft.flow,
            categoryId: draft.flow === 'transfer' ? null : draft.categoryId,
            comment: draft.comment?.trim() ?? '',
            tags: [],
            source: 'pdf',
            reimbursable: false,
            reimbursementStatus: 'none',
            ...(groupId ? { groupId } : {}),
          });
        });

        return {
          ...current,
          transactions: [
            ...current.transactions.map((transaction) => {
              const groupId = matchedExisting.get(transaction.id);
              return groupId
                ? {
                    ...transaction,
                    flow: 'transfer' as const,
                    categoryId: null,
                    groupId,
                    reimbursable: false,
                    reimbursementStatus: 'none' as const,
                  }
                : transaction;
            }),
            ...imported,
          ],
        };
      });
    },
    [],
  );

  const saveMerchantRule = useCallback((merchant: string, categoryId: string) => {
    const normalizedMerchant = normalizeMerchant(merchant);
    if (!normalizedMerchant) return;

    setSnapshot((current) => {
      const existing = current.merchantRules.find(
        (rule) => normalizeMerchant(rule.merchant) === normalizedMerchant,
      );
      if (existing) {
        return {
          ...current,
          merchantRules: current.merchantRules.map((rule) =>
            rule.id === existing.id ? { ...rule, categoryId } : rule,
          ),
        };
      }
      return {
        ...current,
        merchantRules: [
          ...current.merchantRules,
          { id: createId(), merchant: normalizedMerchant, categoryId },
        ],
      };
    });
  }, []);

  const addAccount = useCallback(
    (name: string, type: AccountType, color: string) => {
      setSnapshot((current) => ({
        ...current,
        accounts: [...current.accounts, { id: createId(), name, type, color }],
      }));
    },
    [],
  );

  const updateAccount = useCallback(
    (id: string, patch: Pick<FinanceAccount, 'name' | 'type' | 'color'>) => {
      setSnapshot((current) => ({
        ...current,
        accounts: current.accounts.map((account) =>
          account.id === id ? { ...account, ...patch } : account,
        ),
      }));
    },
    [],
  );

  const addCategory = useCallback((name: string, color: string) => {
    setSnapshot((current) => ({
      ...current,
      categories: [...current.categories, { id: createId(), name, color }],
    }));
  }, []);

  const updateCategory = useCallback(
    (id: string, patch: Pick<FinanceCategory, 'name' | 'color'>) => {
      setSnapshot((current) => ({
        ...current,
        categories: current.categories.map((category) =>
          category.id === id ? { ...category, ...patch } : category,
        ),
      }));
    },
    [],
  );

  const deleteCategory = useCallback((id: string) => {
    setSnapshot((current) => ({
      ...current,
      categories: current.categories.filter((category) => category.id !== id),
      transactions: current.transactions.map((transaction) =>
        transaction.categoryId === id
          ? { ...transaction, categoryId: null }
          : transaction,
      ),
    }));
  }, []);

  const value = useMemo<FinanceContextValue>(
    () => ({
      ...snapshot,
      isLoading,
      storageError,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addCashSplit,
      importTransactions,
      saveMerchantRule,
      addAccount,
      updateAccount,
      addCategory,
      updateCategory,
      deleteCategory,
    }),
    [
      snapshot,
      isLoading,
      storageError,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addCashSplit,
      importTransactions,
      saveMerchantRule,
      addAccount,
      updateAccount,
      addCategory,
      updateCategory,
      deleteCategory,
    ],
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const context = useContext(FinanceContext);
  if (!context) throw new Error('useFinance must be used within FinanceProvider.');
  return context;
}
