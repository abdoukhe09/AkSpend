import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import {
  ActionButton,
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
import {
  formatEuro,
  formatMonthLabel,
  getAccountBalance,
  getCategoryTotals,
  getLastSixMonths,
  getMonthlyAmount,
  getPendingReimbursements,
  getPersonalSpend,
  monthKey,
} from '@/lib/finance';
import type { FinanceTransaction, TransactionDraft } from '@/types/finance';

export default function OverviewScreen() {
  const colors = useColors();
  const router = useRouter();
  const {
    accounts,
    categories,
    transactions,
    isLoading,
    storageError,
    addTransaction,
    updateTransaction,
    addCashSplit,
  } = useFinance();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<FinanceTransaction | undefined>();
  const month = monthKey();
  const monthIncome = getMonthlyAmount(transactions, month, 'income');
  const personalSpend = getPersonalSpend(transactions, month);
  const monthInvested = getMonthlyAmount(transactions, month, 'investment');
  const pending = getPendingReimbursements(transactions);
  const cash = accounts.find((account) => account.type === 'cash');
  const cashBalance = cash ? getAccountBalance(cash.id, transactions) : 0;
  const monthCategories = getCategoryTotals(transactions, categories, month).slice(0, 3);
  const recentTransactions = useMemo(
    () =>
      [...transactions]
        .sort((left, right) => right.date.localeCompare(left.date))
        .slice(0, 5),
    [transactions],
  );
  const sixMonths = getLastSixMonths(month);
  const trend = sixMonths.map((key) => getPersonalSpend(transactions, key));
  const trendMax = Math.max(...trend, 1);

  const save = (draft: TransactionDraft, id?: string) => {
    if (id) updateTransaction(id, draft);
    else addTransaction(draft);
    setShowAdd(false);
    setEditing(undefined);
  };

  return (
    <>
      <FinancePage
        title="Your overview"
        subtitle={formatMonthLabel(month)}
        right={
          <IconButton
            icon="plus"
            testID="quick-add-transaction"
            onPress={() => setShowAdd(true)}
          />
        }
      >
        {storageError ? (
          <View style={[styles.warningBanner, { backgroundColor: colors.warning }]}>
            <Feather name="alert-triangle" size={17} color={colors.warningForeground} />
            <Text style={[styles.warningText, { color: colors.warningForeground }]}>
              Local storage needs attention. New changes may not be saved: {storageError}
            </Text>
          </View>
        ) : null}
        <View style={[styles.hero, { backgroundColor: colors.hero }]}>
          <View style={styles.heroTop}>
            <View style={styles.heroLabelRow}>
              <View style={[styles.heroDot, { backgroundColor: colors.accent }]} />
              <Text style={[styles.heroLabel, { color: colors.heroText }]}>
                PERSONAL SPEND
              </Text>
            </View>
            <Text style={[styles.heroMonth, { color: colors.heroText }]}>
              {formatMonthLabel(month)}
            </Text>
          </View>
          <Text style={[styles.heroAmount, { color: colors.heroText }]}>
            {formatEuro(personalSpend)}
          </Text>
          <Text style={[styles.heroCaption, { color: colors.heroText }]}>
            {monthIncome > 0
              ? `${formatEuro(monthIncome)} income this month`
              : 'Real spending, without transfers or work expenses'}
          </Text>
          <View style={[styles.heroDivider, { backgroundColor: 'rgba(245,244,236,0.22)' }]} />
          <View style={styles.heroFoot}>
            <Text style={[styles.heroFootLabel, { color: colors.heroText }]}>
              {monthIncome > 0 ? 'Remaining after personal spend' : 'Income this month'}
            </Text>
            <Text style={[styles.heroFootValue, { color: colors.heroText }]}>
              {formatEuro(monthIncome > 0 ? monthIncome - personalSpend : monthIncome)}
            </Text>
          </View>
          {monthIncome > 0 ? (
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.min((personalSpend / monthIncome) * 100, 100)}%`,
                    backgroundColor: colors.accent,
                  },
                ]}
              />
            </View>
          ) : null}
        </View>

        <View style={styles.statsRow}>
          <Panel style={styles.statPanel}>
            <View style={[styles.statIcon, { backgroundColor: colors.secondary }]}>
              <Feather name="arrow-down-left" size={16} color={colors.positive} />
            </View>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
              Income
            </Text>
            <Text style={[styles.statValue, { color: colors.foreground }]}>
              {formatEuro(monthIncome)}
            </Text>
          </Panel>
          <Panel style={styles.statPanel}>
            <View style={[styles.statIcon, { backgroundColor: colors.warning }]}>
              <Feather name="briefcase" size={15} color={colors.warningForeground} />
            </View>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
              To reimburse
            </Text>
            <Text style={[styles.statValue, { color: colors.foreground }]}>
              {formatEuro(pending)}
            </Text>
          </Panel>
        </View>

        <View style={styles.accountsHeading}>
          <SectionHeading
            title="Accounts"
            subtitle="Balances from recorded activity"
            action={
              <Pressable
                accessibilityRole="button"
                testID="manage-accounts"
                onPress={() => router.push('/(tabs)/settings')}
                style={styles.linkButton}
              >
                <Text style={[styles.linkText, { color: colors.primary }]}>Manage</Text>
                <Feather name="arrow-up-right" size={14} color={colors.primary} />
              </Pressable>
            }
          />
        </View>
        <View style={styles.accountList}>
          {accounts.map((account) => {
            const balance = getAccountBalance(account.id, transactions);
            return (
              <Panel key={account.id} style={styles.accountPanel}>
                <View style={[styles.accountDot, { backgroundColor: account.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.accountName, { color: colors.foreground }]}>
                    {account.name}
                  </Text>
                  <Text style={[styles.accountType, { color: colors.mutedForeground }]}>
                    {account.type === 'cash'
                      ? 'Cash wallet'
                      : account.type === 'investment'
                        ? 'Investment'
                        : 'Bank account'}
                  </Text>
                </View>
                <Text style={[styles.accountBalance, { color: colors.foreground }]}>
                  {formatEuro(balance)}
                </Text>
              </Panel>
            );
          })}
        </View>

        <View style={styles.twoCards}>
          <Panel style={styles.miniPanel}>
            <View style={styles.miniIconLine}>
              <Feather name="briefcase" size={16} color={colors.warningForeground} />
              <Text style={[styles.miniEyebrow, { color: colors.mutedForeground }]}>
                PENDING
              </Text>
            </View>
            <Text style={[styles.miniValue, { color: colors.foreground }]}>
              {formatEuro(pending)}
            </Text>
            <Text style={[styles.miniCaption, { color: colors.mutedForeground }]}>
              Work expenses awaiting repayment
            </Text>
          </Panel>
          <Panel style={styles.miniPanel}>
            <View style={styles.miniIconLine}>
              <Feather name="trending-up" size={16} color={colors.accent} />
              <Text style={[styles.miniEyebrow, { color: colors.mutedForeground }]}>
                GOLD SENT
              </Text>
            </View>
            <Text style={[styles.miniValue, { color: colors.foreground }]}>
              {formatEuro(monthInvested)}
            </Text>
            <Text style={[styles.miniCaption, { color: colors.mutedForeground }]}>
              Investment transfers this month
            </Text>
          </Panel>
        </View>

        <Panel style={styles.cashCard}>
          <View style={[styles.cashIcon, { backgroundColor: colors.secondary }]}>
            <Feather name="pocket" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cashTitle, { color: colors.foreground }]}>
              Cash remaining
            </Text>
            <Text style={[styles.cashSub, { color: colors.mutedForeground }]}>
              Wallet balance from cash transfers and spends
            </Text>
          </View>
          <Text style={[styles.cashBalance, { color: colors.foreground }]}>
            {formatEuro(cashBalance)}
          </Text>
        </Panel>

        <Panel style={styles.trendPanel}>
          <SectionHeading
            title="Spending rhythm"
            subtitle="Personal Spend over the last six months"
          />
          {trend.some((value) => value > 0) ? (
            <View style={styles.trendBars}>
              {trend.map((value, index) => (
                <View key={sixMonths[index]} style={styles.trendColumn}>
                  <Text style={[styles.trendValue, { color: colors.mutedForeground }]}>
                    {value > 0 ? formatEuro(value).replace(' €', '') : ''}
                  </Text>
                  <View style={[styles.trendTrack, { backgroundColor: colors.muted }]}>
                    <View
                      style={[
                        styles.trendFill,
                        {
                          height: `${Math.max((value / trendMax) * 100, value > 0 ? 8 : 0)}%`,
                          backgroundColor: index === trend.length - 1
                            ? colors.primary
                            : colors.secondaryForeground,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.trendMonth, { color: colors.mutedForeground }]}>
                    {new Date(`${sixMonths[index]}-01T12:00:00`).toLocaleDateString(
                      'es-ES',
                      { month: 'short' },
                    )}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[styles.chartEmpty, { color: colors.mutedForeground }]}>
              Your monthly trend will appear after you add spending.
            </Text>
          )}
        </Panel>

        <View style={styles.recentHeading}>
          <SectionHeading
            title="Recent activity"
            action={
              <Pressable
                accessibilityRole="button"
                testID="view-transactions"
                onPress={() => router.push('/(tabs)/transactions')}
              >
                <Text style={[styles.linkText, { color: colors.primary }]}>See all</Text>
              </Pressable>
            }
          />
        </View>
        <Panel style={styles.recentPanel}>
          {isLoading ? (
            <EmptyState
              title="Opening your accounts"
              message="Your locally saved activity is loading."
              icon="refresh-cw"
            />
          ) : recentTransactions.length ? (
            recentTransactions.map((transaction, index) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                category={categories.find(
                  (category) => category.id === transaction.categoryId,
                )}
                account={accounts.find((account) => account.id === transaction.accountId)}
                onPress={() => setEditing(transaction)}
                compact={index === recentTransactions.length - 1}
              />
            ))
          ) : (
            <EmptyState
              title="A clear start"
              message="Your real activity will show here. Add your first transaction whenever you’re ready."
              icon="layers"
            />
          )}
        </Panel>

        <View style={styles.categoryHeading}>
          <SectionHeading
            title="Top categories"
            subtitle="Personal spending this month"
            action={
              <Pressable
                accessibilityRole="button"
                testID="view-spending"
                onPress={() => router.push('/(tabs)/spending')}
              >
                <Text style={[styles.linkText, { color: colors.primary }]}>Details</Text>
              </Pressable>
            }
          />
        </View>
        <Panel style={styles.categoryPanel}>
          {monthCategories.length ? (
            monthCategories.map((item) => (
              <View key={item.id} style={styles.categoryRow}>
                <View style={[styles.categoryDot, { backgroundColor: item.color }]} />
                <Text style={[styles.categoryName, { color: colors.foreground }]}>
                  {item.name}
                </Text>
                <Text style={[styles.categoryAmount, { color: colors.foreground }]}>
                  {formatEuro(item.amount)}
                </Text>
              </View>
            ))
          ) : (
            <Text style={[styles.chartEmpty, { color: colors.mutedForeground }]}>
              No personal spending to categorize this month yet.
            </Text>
          )}
        </Panel>
        <ActionButton
          label="Add a transaction"
          icon="plus"
          onPress={() => setShowAdd(true)}
          testID="add-transaction-button"
        />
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
    </>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 25, padding: 21, minHeight: 212 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  heroLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroDot: { width: 7, height: 7, borderRadius: 4 },
  heroLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 10, letterSpacing: 1.3 },
  heroMonth: { fontFamily: 'Inter_500Medium', fontSize: 10, opacity: 0.8 },
  heroAmount: { fontFamily: 'Inter_700Bold', fontSize: 36, marginTop: 24 },
  heroCaption: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 4, opacity: 0.82 },
  heroDivider: { height: StyleSheet.hairlineWidth, marginTop: 19, marginBottom: 12 },
  heroFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroFootLabel: { fontFamily: 'Inter_400Regular', fontSize: 11, opacity: 0.82 },
  heroFootValue: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  progressTrack: { height: 4, borderRadius: 4, backgroundColor: 'rgba(245,244,236,0.2)', marginTop: 10 },
  progressFill: { height: '100%', borderRadius: 4 },
  statsRow: { flexDirection: 'row', gap: 11 },
  statPanel: { flex: 1, padding: 14, minHeight: 112 },
  statIcon: { height: 28, width: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  statLabel: { fontFamily: 'Inter_500Medium', fontSize: 11 },
  statValue: { fontFamily: 'Inter_700Bold', fontSize: 15, marginTop: 4 },
  accountsHeading: { marginTop: 1 },
  accountList: { gap: 8 },
  accountPanel: { padding: 12, minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 11 },
  accountDot: { width: 9, height: 9, borderRadius: 5 },
  accountName: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  accountType: { fontFamily: 'Inter_400Regular', fontSize: 10, marginTop: 3 },
  accountBalance: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  linkButton: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  linkText: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  twoCards: { flexDirection: 'row', gap: 10 },
  miniPanel: { flex: 1, padding: 14, minHeight: 125 },
  miniIconLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  miniEyebrow: { fontFamily: 'Inter_600SemiBold', fontSize: 9, letterSpacing: 1 },
  miniValue: { fontFamily: 'Inter_700Bold', fontSize: 17, marginTop: 13 },
  miniCaption: { fontFamily: 'Inter_400Regular', fontSize: 10, lineHeight: 15, marginTop: 4 },
  cashCard: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 14 },
  cashIcon: { height: 38, width: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cashTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  cashSub: { fontFamily: 'Inter_400Regular', fontSize: 10, marginTop: 3 },
  cashBalance: { fontFamily: 'Inter_700Bold', fontSize: 13 },
  trendPanel: { gap: 15 },
  trendBars: { height: 110, flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingTop: 5 },
  trendColumn: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  trendValue: { fontFamily: 'Inter_400Regular', fontSize: 8, height: 10 },
  trendTrack: { width: '100%', flex: 1, borderRadius: 7, overflow: 'hidden', justifyContent: 'flex-end' },
  trendFill: { width: '100%', borderRadius: 7 },
  trendMonth: { fontFamily: 'Inter_500Medium', fontSize: 9 },
  chartEmpty: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 18, paddingVertical: 12 },
  recentHeading: { marginTop: 1 },
  recentPanel: { paddingHorizontal: 12, paddingVertical: 2 },
  categoryHeading: { marginTop: 1 },
  categoryPanel: { paddingVertical: 8 },
  categoryRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9 },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },
  categoryName: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 12 },
  categoryAmount: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  warningBanner: { flexDirection: 'row', gap: 9, padding: 12, borderRadius: 14 },
  warningText: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 11, lineHeight: 16 },
});
