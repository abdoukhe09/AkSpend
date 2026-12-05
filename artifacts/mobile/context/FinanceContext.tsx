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
import type {
  AccountType,
  CashSplitItem,
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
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
}

interface FinanceContextValue extends FinanceSnapshot {
  isLoading: boolean;
  storageError: string | null;
  addTransaction: (draft: TransactionDraft) => void;
  updateTransaction: (id: string, draft: TransactionDraft) => void;
  deleteTransaction: (id: string) => void;
  addCashSplit: (items: CashSplitItem[], date: string) => void;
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

function isSnapshot(value: unknown): value is FinanceSnapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<FinanceSnapshot>;
  return (
    Array.isArray(candidate.accounts) &&
    Array.isArray(candidate.categories) &&
    Array.isArray(candidate.transactions)
  );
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
          if (!isSnapshot(parsed)) {
            throw new Error('Saved finance data has an unexpected format.');
          }
          setSnapshot(parsed);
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
