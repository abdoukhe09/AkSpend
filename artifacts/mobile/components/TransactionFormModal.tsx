import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import {
  ActionButton,
  ChoiceChip,
  FinanceInput,
  InlineLabel,
} from '@/components/FinancePrimitives';
import { useColors } from '@/hooks/useColors';
import {
  formatDateInput,
  parseDateInput,
  parseEuroInput,
} from '@/lib/finance';
import type {
  CashSplitItem,
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
  Flow,
  TransactionDraft,
} from '@/types/finance';

const flowOptions: { value: Flow; label: string; icon: string }[] = [
  { value: 'outcome', label: 'Spend', icon: 'arrow-up-right' },
  { value: 'income', label: 'Income', icon: 'arrow-down-left' },
  { value: 'transfer', label: 'Transfer', icon: 'repeat' },
  { value: 'investment', label: 'Investment', icon: 'trending-up' },
];

interface Props {
  visible: boolean;
  onClose: () => void;
  onSave: (draft: TransactionDraft, id?: string) => void;
  onSaveSplit: (items: CashSplitItem[], date: string) => void;
  transaction?: FinanceTransaction;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  transactions: FinanceTransaction[];
  cashBalance: number;
}

interface SplitRow {
  id: string;
  description: string;
  amount: string;
  categoryId: string | null;
}

function makeLocalId(): string {
  return `${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
}

export function TransactionFormModal({
  visible,
  onClose,
  onSave,
  onSaveSplit,
  transaction,
  accounts,
  categories,
  transactions,
  cashBalance,
}: Props) {
  const colors = useColors();
  const transferGroup = transaction?.groupId
    ? transactions.filter((item) => item.groupId === transaction.groupId)
    : [];
  const transferOut = transferGroup.find((item) => item.amount < 0);
  const transferIn = transferGroup.find((item) => item.amount >= 0);
  const initialAccount =
    transaction?.flow === 'transfer'
      ? transferOut?.accountId ?? transaction.accountId
      : transaction?.accountId ?? 'cash';
  const initialDestination =
    transaction?.flow === 'transfer'
      ? transferIn?.accountId ?? accounts.find((item) => item.id !== initialAccount)?.id
      : undefined;

  const [mode, setMode] = useState<'transaction' | 'split'>('transaction');
  const [flow, setFlow] = useState<Flow>(transaction?.flow ?? 'outcome');
  const [amountText, setAmountText] = useState(
    transaction ? String(Math.abs(transaction.amount)).replace('.', ',') : '',
  );
  const [dateText, setDateText] = useState(
    transaction ? transaction.date.split('-').reverse().join('/') : formatDateInput(),
  );
  const [description, setDescription] = useState(transaction?.description ?? '');
  const [accountId, setAccountId] = useState(initialAccount);
  const [counterpartyAccountId, setCounterpartyAccountId] = useState(
    initialDestination ?? '',
  );
  const [categoryId, setCategoryId] = useState<string | null>(
    transaction?.categoryId ?? null,
  );
  const [comment, setComment] = useState(transaction?.comment ?? '');
  const [reimbursable, setReimbursable] = useState(
    transaction?.reimbursable ?? false,
  );
  const [error, setError] = useState('');
  const [splitRows, setSplitRows] = useState<SplitRow[]>([
    { id: makeLocalId(), description: '', amount: '', categoryId: null },
  ]);
  const sourceAccount = accounts.find((account) => account.id === accountId);
  const transferDestinations = accounts.filter(
    (account) => account.id !== accountId,
  );
  const selectedCategoryExists = useMemo(
    () => categories.some((category) => category.id === categoryId),
    [categories, categoryId],
  );
  const existingCashContribution = transaction
    ? (transaction.groupId ? transferGroup : [transaction])
        .filter((item) => item.accountId === 'cash')
        .reduce((total, item) => total + item.amount, 0)
    : 0;
  const availableCash = cashBalance - existingCashContribution;
  const splitTotal = splitRows.reduce(
    (total, row) => total + (parseEuroInput(row.amount) ?? 0),
    0,
  );

  const submitTransaction = () => {
    setError('');
    const amount = parseEuroInput(amountText);
    const date = parseDateInput(dateText);
    if (!description.trim()) {
      setError('Add a description so you can find this transaction later.');
      return;
    }
    if (!amount || amount <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!date) {
      setError('Use a valid date in dd/mm/yyyy format.');
      return;
    }
    if (flow === 'transfer' && (!counterpartyAccountId || counterpartyAccountId === accountId)) {
      setError('Choose two different accounts for this transfer.');
      return;
    }
    const spendsFromCash =
      (flow === 'outcome' && accountId === 'cash') ||
      (flow === 'transfer' && accountId === 'cash');
    if (spendsFromCash && amount > availableCash + 0.000001) {
      setError(`The cash wallet has ${availableCash.toLocaleString('es-ES', { minimumFractionDigits: 2 })} € available.`);
      return;
    }
    Haptics.selectionAsync().catch(() => undefined);
    onSave(
      {
        date,
        description,
        amount,
        accountId,
        flow,
        categoryId: selectedCategoryExists ? categoryId : null,
        comment,
        reimbursable: flow === 'outcome' && reimbursable,
        ...(flow === 'transfer' ? { counterpartyAccountId } : {}),
      },
      transaction?.id,
    );
  };

  const submitSplit = () => {
    setError('');
    const date = parseDateInput(dateText);
    if (!date) {
      setError('Use a valid date in dd/mm/yyyy format.');
      return;
    }
    const items: CashSplitItem[] = [];
    for (const row of splitRows) {
      const amount = parseEuroInput(row.amount);
      if (!row.description.trim() || !amount || amount <= 0) {
        setError('Each split needs a description and an amount greater than zero.');
        return;
      }
      items.push({
        description: row.description.trim(),
        amount,
        categoryId: row.categoryId,
      });
    }
    if (splitTotal > cashBalance + 0.000001) {
      setError('The split is more than the cash wallet balance.');
      return;
    }
    Haptics.selectionAsync().catch(() => undefined);
    onSaveSplit(items, date);
  };

  const updateSplitRow = (id: string, patch: Partial<SplitRow>) => {
    setSplitRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={[styles.overlay, { backgroundColor: 'rgba(9, 21, 15, 0.58)' }]}>
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sheetTitle, { color: colors.foreground }]}>
                {mode === 'split'
                  ? 'Split cash'
                  : transaction
                    ? 'Edit transaction'
                    : 'Add transaction'}
              </Text>
              <Text style={[styles.sheetSubtitle, { color: colors.mutedForeground }]}>
                {mode === 'split'
                  ? 'Record several cash purchases at once.'
                  : 'Amounts are stored in euros and dates use dd/mm/yyyy.'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close transaction form"
              testID="close-transaction-form"
              onPress={onClose}
              style={styles.closeButton}
            >
              <Feather name="x" size={20} color={colors.foreground} />
            </Pressable>
          </View>
          {!transaction ? (
            <View style={styles.modeRow}>
              <ChoiceChip
                label="Single transaction"
                active={mode === 'transaction'}
                onPress={() => {
                  setMode('transaction');
                  setError('');
                }}
              />
              <ChoiceChip
                label="Split cash"
                active={mode === 'split'}
                onPress={() => {
                  setMode('split');
                  setError('');
                }}
              />
            </View>
          ) : null}
          <KeyboardAwareScrollViewCompat
            style={styles.formScroll}
            contentContainerStyle={styles.formContent}
            bottomOffset={24}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {mode === 'split' ? (
              <>
                <View style={[styles.cashBalance, { backgroundColor: colors.secondary }]}>
                  <Text style={[styles.cashLabel, { color: colors.mutedForeground }]}>
                    CASH AVAILABLE
                  </Text>
                  <Text style={[styles.cashAmount, { color: colors.foreground }]}>
                    {cashBalance.toLocaleString('es-ES', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    €
                  </Text>
                  <Text style={[styles.cashRemaining, { color: colors.primary }]}>
                    {Math.max(0, cashBalance - splitTotal).toLocaleString('es-ES', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    € left after split
                  </Text>
                </View>
                <View style={styles.field}>
                  <InlineLabel>Date</InlineLabel>
                  <FinanceInput
                    value={dateText}
                    onChangeText={setDateText}
                    placeholder="dd/mm/yyyy"
                    testID="split-date-input"
                  />
                </View>
                {splitRows.map((row, index) => (
                  <View
                    key={row.id}
                    style={[styles.splitCard, { borderColor: colors.border }]}
                  >
                    <View style={styles.splitHeading}>
                      <Text style={[styles.splitTitle, { color: colors.foreground }]}>
                        Item {index + 1}
                      </Text>
                      {splitRows.length > 1 ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove item ${index + 1}`}
                          testID={`remove-split-${index}`}
                          onPress={() =>
                            setSplitRows((current) =>
                              current.filter((item) => item.id !== row.id),
                            )
                          }
                        >
                          <Feather name="trash-2" size={16} color={colors.destructive} />
                        </Pressable>
                      ) : null}
                    </View>
                    <View style={styles.field}>
                      <InlineLabel>Description</InlineLabel>
                      <FinanceInput
                        value={row.description}
                        onChangeText={(value) =>
                          updateSplitRow(row.id, { description: value })
                        }
                        placeholder="What was this cash for?"
                        testID={`split-description-${index}`}
                      />
                    </View>
                    <View style={styles.field}>
                      <InlineLabel>Amount</InlineLabel>
                      <FinanceInput
                        value={row.amount}
                        onChangeText={(value) =>
                          updateSplitRow(row.id, { amount: value })
                        }
                        placeholder="0,00"
                        keyboardType="decimal-pad"
                        testID={`split-amount-${index}`}
                      />
                    </View>
                    <InlineLabel>Category</InlineLabel>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.choiceScroll}
                    >
                      <ChoiceChip
                        label="To classify"
                        active={row.categoryId === null}
                        onPress={() => updateSplitRow(row.id, { categoryId: null })}
                      />
                      {categories.map((category) => (
                        <ChoiceChip
                          key={category.id}
                          label={category.name}
                          active={row.categoryId === category.id}
                          color={row.categoryId === category.id ? category.color : undefined}
                          onPress={() =>
                            updateSplitRow(row.id, { categoryId: category.id })
                          }
                        />
                      ))}
                    </ScrollView>
                  </View>
                ))}
                <Pressable
                  accessibilityRole="button"
                  testID="add-split-item"
                  onPress={() =>
                    setSplitRows((current) => [
                      ...current,
                      {
                        id: makeLocalId(),
                        description: '',
                        amount: '',
                        categoryId: null,
                      },
                    ])
                  }
                  style={styles.addSplit}
                >
                  <Feather name="plus" size={16} color={colors.primary} />
                  <Text style={[styles.addSplitText, { color: colors.primary }]}>
                    Add another item
                  </Text>
                </Pressable>
                {error ? (
                  <Text style={[styles.errorText, { color: colors.destructive }]}>
                    {error}
                  </Text>
                ) : null}
                <ActionButton
                  label="Save cash split"
                  icon="check"
                  onPress={submitSplit}
                  testID="save-cash-split"
                />
              </>
            ) : (
              <>
                <View style={styles.field}>
                  <InlineLabel>Transaction type</InlineLabel>
                  <View style={styles.flowGrid}>
                    {flowOptions.map((option) => (
                      <ChoiceChip
                        key={option.value}
                        label={option.label}
                        active={flow === option.value}
                        onPress={() => {
                          setFlow(option.value);
                          setError('');
                        }}
                        testID={`flow-${option.value}`}
                      />
                    ))}
                  </View>
                </View>
                <View style={styles.field}>
                  <InlineLabel>Amount</InlineLabel>
                  <FinanceInput
                    value={amountText}
                    onChangeText={setAmountText}
                    placeholder="0,00"
                    keyboardType="decimal-pad"
                    testID="transaction-amount"
                  />
                </View>
                <View style={styles.field}>
                  <InlineLabel>Date</InlineLabel>
                  <FinanceInput
                    value={dateText}
                    onChangeText={setDateText}
                    placeholder="dd/mm/yyyy"
                    testID="transaction-date"
                  />
                </View>
                <View style={styles.field}>
                  <InlineLabel>Description</InlineLabel>
                  <FinanceInput
                    value={description}
                    onChangeText={setDescription}
                    placeholder="e.g. Supermarket, salary, rent"
                    testID="transaction-description"
                  />
                </View>
                <View style={styles.field}>
                  <InlineLabel>
                    {flow === 'transfer' ? 'From account' : 'Account'}
                  </InlineLabel>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.choiceScroll}
                  >
                    {accounts.map((account) => (
                      <ChoiceChip
                        key={account.id}
                        label={account.name}
                        active={accountId === account.id}
                        color={accountId === account.id ? account.color : undefined}
                        onPress={() => {
                          setAccountId(account.id);
                          if (counterpartyAccountId === account.id) {
                            setCounterpartyAccountId(
                              accounts.find((item) => item.id !== account.id)?.id ?? '',
                            );
                          }
                        }}
                      />
                    ))}
                  </ScrollView>
                </View>
                {flow === 'transfer' ? (
                  <View style={styles.field}>
                    <InlineLabel>To account</InlineLabel>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.choiceScroll}
                    >
                      {transferDestinations.map((account) => (
                        <ChoiceChip
                          key={account.id}
                          label={account.name}
                          active={counterpartyAccountId === account.id}
                          color={
                            counterpartyAccountId === account.id
                              ? account.color
                              : undefined
                          }
                          onPress={() => setCounterpartyAccountId(account.id)}
                        />
                      ))}
                    </ScrollView>
                  </View>
                ) : null}
                {flow !== 'transfer' ? (
                  <View style={styles.field}>
                    <InlineLabel>Category</InlineLabel>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.choiceScroll}
                    >
                      <ChoiceChip
                        label="To classify"
                        active={categoryId === null}
                        onPress={() => setCategoryId(null)}
                      />
                      {categories.map((category) => (
                        <ChoiceChip
                          key={category.id}
                          label={category.name}
                          active={categoryId === category.id}
                          color={categoryId === category.id ? category.color : undefined}
                          onPress={() => setCategoryId(category.id)}
                        />
                      ))}
                    </ScrollView>
                  </View>
                ) : null}
                {flow === 'outcome' ? (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: reimbursable }}
                    testID="reimbursable-toggle"
                    onPress={() => setReimbursable((value) => !value)}
                    style={[
                      styles.reimbursementToggle,
                      {
                        backgroundColor: reimbursable
                          ? colors.warning
                          : colors.card,
                        borderColor: reimbursable
                          ? colors.warningForeground
                          : colors.border,
                      },
                    ]}
                  >
                    <Feather
                      name={reimbursable ? 'check-square' : 'square'}
                      size={18}
                      color={reimbursable ? colors.warningForeground : colors.mutedForeground}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.toggleTitle,
                          {
                            color: reimbursable
                              ? colors.warningForeground
                              : colors.foreground,
                          },
                        ]}
                      >
                        Work expense — reimbursement pending
                      </Text>
                      <Text style={[styles.toggleSub, { color: colors.mutedForeground }]}>
                        Excluded from Personal Spend
                      </Text>
                    </View>
                  </Pressable>
                ) : null}
                <View style={styles.field}>
                  <InlineLabel>Comment</InlineLabel>
                  <FinanceInput
                    value={comment}
                    onChangeText={setComment}
                    placeholder="Optional note"
                    multiline
                    testID="transaction-comment"
                  />
                </View>
                {flow === 'transfer' ? (
                  <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
                    AkSpend will create matching entries in both accounts. Transfers
                    are not counted as income or spending.
                  </Text>
                ) : null}
                {sourceAccount?.id === 'cash' && flow === 'outcome' ? (
                  <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
                    Cash available: {availableCash.toLocaleString('es-ES', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    €
                  </Text>
                ) : null}
                {error ? (
                  <Text style={[styles.errorText, { color: colors.destructive }]}>
                    {error}
                  </Text>
                ) : null}
                <ActionButton
                  label={transaction ? 'Save changes' : 'Save transaction'}
                  icon="check"
                  onPress={submitTransaction}
                  testID="save-transaction"
                />
              </>
            )}
          </KeyboardAwareScrollViewCompat>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '94%',
    minHeight: '72%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 4,
    alignSelf: 'center',
    marginTop: 9,
    marginBottom: 15,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  sheetTitle: { fontFamily: 'Inter_700Bold', fontSize: 21 },
  sheetSubtitle: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 4 },
  closeButton: { padding: 8 },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  formScroll: { flex: 1 },
  formContent: { gap: 15, paddingBottom: 24 },
  field: { gap: 0 },
  flowGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceScroll: { gap: 8, paddingRight: 14 },
  reimbursementToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderRadius: 16,
    padding: 13,
  },
  toggleTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  toggleSub: { fontFamily: 'Inter_400Regular', fontSize: 11, marginTop: 3 },
  helperText: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 18 },
  errorText: { fontFamily: 'Inter_500Medium', fontSize: 12, lineHeight: 18 },
  cashBalance: { padding: 16, borderRadius: 18 },
  cashLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 10, letterSpacing: 1 },
  cashAmount: { fontFamily: 'Inter_700Bold', fontSize: 24, marginTop: 6 },
  cashRemaining: { fontFamily: 'Inter_600SemiBold', fontSize: 12, marginTop: 6 },
  splitCard: { borderWidth: 1, borderRadius: 18, padding: 13, gap: 12 },
  splitHeading: { flexDirection: 'row', justifyContent: 'space-between' },
  splitTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  addSplit: {
    minHeight: 44,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#9AB6A1',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 7,
  },
  addSplitText: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
});
