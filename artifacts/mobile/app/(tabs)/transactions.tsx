import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  ChoiceChip,
  EmptyState,
  FinancePage,
  IconButton,
  Panel,
  SectionHeading,
  TransactionRow,
} from '@/components/FinancePrimitives';
import { TransactionFormModal } from '@/components/TransactionFormModal';
import { useFinance } from '@/context/FinanceContext';
import { useColors } from '@/hooks/useColors';
import { formatMonthLabel, getAccountBalance, monthKey, shiftMonth } from '@/lib/finance';
import type { FinanceTransaction, Flow, TransactionDraft } from '@/types/finance';

const flowFilters: { value: Flow | 'all'; label: string }[] = [
  { value: 'all', label: 'All flows' },
  { value: 'outcome', label: 'Spending' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfers' },
  { value: 'investment', label: 'Investments' },
];

export default function TransactionsScreen() {
  const colors = useColors();
  const {
    accounts,
    categories,
    transactions,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addCashSplit,
  } = useFinance();
  const [search, setSearch] = useState('');
  const [flowFilter, setFlowFilter] = useState<Flow | 'all'>('all');
  const [accountFilter, setAccountFilter] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [unclassifiedOnly, setUnclassifiedOnly] = useState(false);
  const [monthFilter, setMonthFilter] = useState<string | null>(monthKey());
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<FinanceTransaction | undefined>();
  const [confirmDelete, setConfirmDelete] = useState<FinanceTransaction | undefined>();
  const cashAccount = accounts.find((account) => account.type === 'cash');
  const cashBalance = cashAccount
    ? getAccountBalance(cashAccount.id, transactions)
    : 0;

  const visibleTransactions = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return [...transactions]
      .filter((transaction) => {
        if (monthFilter && !transaction.date.startsWith(monthFilter)) return false;
        if (flowFilter !== 'all' && transaction.flow !== flowFilter) return false;
        if (accountFilter && transaction.accountId !== accountFilter) return false;
        if (categoryFilter && transaction.categoryId !== categoryFilter) return false;
        if (
          unclassifiedOnly &&
          (transaction.flow === 'transfer' || transaction.categoryId !== null)
        ) {
          return false;
        }
        if (
          needle &&
          !`${transaction.description} ${transaction.comment}`
            .toLocaleLowerCase()
            .includes(needle)
        ) {
          return false;
        }
        return true;
      })
      .sort((left, right) => right.date.localeCompare(left.date));
  }, [
    transactions,
    search,
    flowFilter,
    accountFilter,
    categoryFilter,
    unclassifiedOnly,
    monthFilter,
  ]);

  const save = (draft: TransactionDraft, id?: string) => {
    if (id) updateTransaction(id, draft);
    else addTransaction(draft);
    setShowAdd(false);
    setEditing(undefined);
  };

  return (
    <>
      <FinancePage
        title="Transactions"
        subtitle="Search, classify, and review every entry"
        right={
          <IconButton
            icon="plus"
            testID="quick-add-transaction"
            onPress={() => setShowAdd(true)}
          />
        }
      >
        <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="search" size={17} color={colors.mutedForeground} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search description or comment"
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="none"
            testID="transaction-search"
            style={[styles.searchInput, { color: colors.foreground }]}
          />
          {search ? (
            <Feather
              accessibilityLabel="Clear search"
              name="x-circle"
              size={17}
              color={colors.mutedForeground}
              onPress={() => setSearch('')}
            />
          ) : null}
        </View>

        <View style={styles.monthRow}>
          <IconButton
            icon="chevron-left"
            testID="previous-month"
            onPress={() =>
              setMonthFilter((current) => shiftMonth(current ?? monthKey(), -1))
            }
          />
          <Text style={[styles.monthText, { color: colors.foreground }]}>
            {monthFilter ? formatMonthLabel(monthFilter) : 'All months'}
          </Text>
          <IconButton
            icon="chevron-right"
            testID="next-month"
            onPress={() =>
              setMonthFilter((current) => shiftMonth(current ?? monthKey(), 1))
            }
          />
          <ChoiceChip
            label="All"
            active={monthFilter === null}
            onPress={() => setMonthFilter(null)}
            testID="all-months-filter"
          />
        </View>

        <View style={styles.filterGroup}>
          <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>
            FLOW
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {flowFilters.map((filter) => (
              <ChoiceChip
                key={filter.value}
                label={filter.label}
                active={flowFilter === filter.value}
                onPress={() => setFlowFilter(filter.value)}
              />
            ))}
            <ChoiceChip
              label="To classify"
              active={unclassifiedOnly}
              onPress={() => setUnclassifiedOnly((value) => !value)}
              testID="unclassified-filter"
            />
          </ScrollView>
        </View>

        <View style={styles.filterGroup}>
          <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>
            ACCOUNT
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <ChoiceChip
              label="All accounts"
              active={accountFilter === null}
              onPress={() => setAccountFilter(null)}
            />
            {accounts.map((account) => (
              <ChoiceChip
                key={account.id}
                label={account.name}
                active={accountFilter === account.id}
                color={accountFilter === account.id ? account.color : undefined}
                onPress={() =>
                  setAccountFilter((current) =>
                    current === account.id ? null : account.id,
                  )
                }
              />
            ))}
          </ScrollView>
        </View>

        <View style={styles.filterGroup}>
          <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>
            CATEGORY
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <ChoiceChip
              label="All categories"
              active={categoryFilter === null}
              onPress={() => setCategoryFilter(null)}
            />
            {categories.map((category) => (
              <ChoiceChip
                key={category.id}
                label={category.name}
                active={categoryFilter === category.id}
                color={categoryFilter === category.id ? category.color : undefined}
                onPress={() =>
                  setCategoryFilter((current) =>
                    current === category.id ? null : category.id,
                  )
                }
              />
            ))}
          </ScrollView>
        </View>

        <SectionHeading
          title={`${visibleTransactions.length} ${visibleTransactions.length === 1 ? 'transaction' : 'transactions'}`}
          subtitle={monthFilter ? 'Tap a row to edit it' : 'All recorded activity'}
        />
        <Panel style={styles.listPanel}>
          {visibleTransactions.length ? (
            visibleTransactions.map((transaction, index) => (
              <View key={transaction.id}>
                <TransactionRow
                  transaction={transaction}
                  category={categories.find(
                    (category) => category.id === transaction.categoryId,
                  )}
                  account={accounts.find((account) => account.id === transaction.accountId)}
                  onPress={() => setEditing(transaction)}
                />
                <View style={styles.rowActions}>
                  <Text style={[styles.rowActionHint, { color: colors.mutedForeground }]}>
                    Edit entry
                  </Text>
                  <Text
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${transaction.description}`}
                    testID={`delete-transaction-${index}`}
                    onPress={() => setConfirmDelete(transaction)}
                    style={[styles.deleteAction, { color: colors.destructive }]}
                  >
                    Delete
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <EmptyState
              title="Nothing matches these filters"
              message="Try another month or filter, or add a transaction to start building your history."
              icon="search"
            />
          )}
        </Panel>
      </FinancePage>

      {showAdd || editing ? (
        <TransactionFormModal
          visible
          onClose={() => {
            setShowAdd(false);
            setEditing(undefined);
          }}
          onSave={save}
          onSaveSplit={(items, date) => {
            addCashSplit(items, date);
            setShowAdd(false);
          }}
          transaction={editing}
          accounts={accounts}
          categories={categories}
          transactions={transactions}
          cashBalance={cashBalance}
        />
      ) : null}
      {confirmDelete ? (
        <View style={[styles.deleteOverlay, { backgroundColor: 'rgba(9, 21, 15, 0.58)' }]}>
          <Panel style={styles.confirmCard}>
            <Text style={[styles.confirmTitle, { color: colors.foreground }]}>
              Delete this transaction?
            </Text>
            <Text style={[styles.confirmCopy, { color: colors.mutedForeground }]}>
              {confirmDelete.description || 'This entry'} will be removed from your
              local history.
            </Text>
            <View style={styles.confirmButtons}>
              <Text
                accessibilityRole="button"
                testID="cancel-delete"
                onPress={() => setConfirmDelete(undefined)}
                style={[styles.cancelDelete, { color: colors.foreground }]}
              >
                Keep it
              </Text>
              <Text
                accessibilityRole="button"
                testID="confirm-delete"
                onPress={() => {
                  deleteTransaction(confirmDelete.id);
                  setConfirmDelete(undefined);
                }}
                style={[styles.confirmDelete, { color: colors.destructive }]}
              >
                Delete
              </Text>
            </View>
          </Panel>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  searchBox: { minHeight: 48, borderWidth: 1, borderRadius: 15, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9 },
  searchInput: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 13, paddingVertical: 11 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  monthText: { flex: 1, textAlign: 'center', fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  filterGroup: { gap: 8 },
  filterLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 9, letterSpacing: 1.1 },
  chips: { gap: 7, paddingRight: 4 },
  listPanel: { paddingHorizontal: 12, paddingVertical: 2 },
  rowActions: { minHeight: 28, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 6 },
  rowActionHint: { fontFamily: 'Inter_400Regular', fontSize: 10 },
  deleteAction: { fontFamily: 'Inter_600SemiBold', fontSize: 11, padding: 5 },
  deleteOverlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 10 },
  confirmCard: { width: '100%', maxWidth: 360 },
  confirmTitle: { fontFamily: 'Inter_700Bold', fontSize: 17 },
  confirmCopy: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, marginTop: 8 },
  confirmButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 20, marginTop: 22 },
  cancelDelete: { fontFamily: 'Inter_600SemiBold', fontSize: 13, padding: 6 },
  confirmDelete: { fontFamily: 'Inter_600SemiBold', fontSize: 13, padding: 6 },
});
