import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Feather } from '@expo/vector-icons';
import {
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
  getCategoryTotals,
  getMonthlyAmount,
  getPersonalSpend,
  monthKey,
  shiftMonth,
} from '@/lib/finance';
import type { FinanceTransaction, TransactionDraft } from '@/types/finance';

export default function SpendingScreen() {
  const colors = useColors();
  const {
    accounts,
    transactions,
    categories,
    updateTransaction,
    addCashSplit,
  } = useFinance();
  const [month, setMonth] = useState(monthKey());
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [editing, setEditing] = useState<FinanceTransaction | undefined>();
  const totals = getCategoryTotals(transactions, categories, month);
  const spend = getPersonalSpend(transactions, month);
  const income = getMonthlyAmount(transactions, month, 'income');
  const outcome = getMonthlyAmount(transactions, month, 'outcome');
  const transfers = transactions
    .filter(
      (transaction) =>
        transaction.date.startsWith(month) &&
        transaction.flow === 'transfer' &&
        transaction.amount < 0,
    )
    .reduce((total, transaction) => total + Math.abs(transaction.amount), 0);
  const maxCategory = Math.max(...totals.map((item) => item.amount), 1);
  const selectedCategory = totals.find((item) => item.id === selectedCategoryId);
  const selectedTransactions = transactions
    .filter(
      (transaction) =>
        transaction.date.startsWith(month) &&
        transaction.flow === 'outcome' &&
        !transaction.reimbursable &&
        (selectedCategoryId === 'unclassified'
          ? transaction.categoryId === null
          : transaction.categoryId === selectedCategoryId),
    )
    .sort((left, right) => right.date.localeCompare(left.date));
  const cashAccount = accounts.find((account) => account.type === 'cash');
  const cashBalance = cashAccount
    ? transactions
        .filter((transaction) => transaction.accountId === cashAccount.id)
        .reduce((sum, transaction) => sum + transaction.amount, 0)
    : 0;
  const save = (draft: TransactionDraft, id?: string) => {
    if (id) updateTransaction(id, draft);
    setEditing(undefined);
  };
  const donut = useMemo(() => {
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    const segments = totals.map((item) => {
      const length = spend > 0 ? (item.amount / spend) * circumference : 0;
      const segment = { ...item, length, offset, circumference };
      offset += length;
      return segment;
    });
    return { radius, circumference, segments };
  }, [spend, totals]);

  return (
    <FinancePage
      title="Spending"
      subtitle="See where your personal spend goes"
    >
      <View style={styles.monthSelector}>
        <IconButton
          icon="chevron-left"
          testID="previous-spending-month"
          onPress={() => setMonth((current) => shiftMonth(current, -1))}
        />
        <View style={styles.monthCenter}>
          <Text style={[styles.monthTitle, { color: colors.foreground }]}>
            {formatMonthLabel(month)}
          </Text>
          <Text style={[styles.monthCaption, { color: colors.mutedForeground }]}>
            Personal Spend
          </Text>
        </View>
        <IconButton
          icon="chevron-right"
          testID="next-spending-month"
          onPress={() => setMonth((current) => shiftMonth(current, 1))}
        />
      </View>

      <View style={[styles.spendHero, { backgroundColor: colors.hero }]}>
        <Text style={[styles.heroEyebrow, { color: colors.heroText }]}>
          PERSONAL SPEND
        </Text>
        <Text style={[styles.heroValue, { color: colors.heroText }]}>
          {formatEuro(spend)}
        </Text>
        <Text style={[styles.heroNote, { color: colors.heroText }]}>
          Excludes transfers, investments, and reimbursable work expenses.
        </Text>
      </View>

      <Panel style={styles.summaryPanel}>
        <SectionHeading title="Monthly summary" subtitle="Amounts in euros" />
        <View style={styles.summaryGrid}>
          <SummaryValue label="Income" value={formatEuro(income)} valueColor={colors.positive} />
          <SummaryValue label="Total outcome" value={formatEuro(outcome)} />
          <SummaryValue label="Transfers" value={formatEuro(transfers)} />
          <SummaryValue label="Net" value={formatEuro(income - outcome)} />
        </View>
        <Text style={[styles.summaryHint, { color: colors.mutedForeground }]}>
          Net is income minus outcomes. Transfers are shown separately and do not affect Personal Spend.
        </Text>
      </Panel>

      <Panel style={styles.chartPanel}>
        <SectionHeading
          title="Spend by category"
          subtitle="Bars show personal spend only"
        />
        {totals.length ? (
          <>
            <View style={styles.bars}>
              {totals.map((item) => (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  testID={`category-bar-${item.id}`}
                  style={styles.barRow}
                  accessibilityState={{ selected: selectedCategoryId === item.id }}
                  onPress={() =>
                    setSelectedCategoryId((current) =>
                      current === item.id ? null : item.id,
                    )
                  }
                >
                  <View style={styles.barLabelLine}>
                    <View style={[styles.categoryDot, { backgroundColor: item.color }]} />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.barLabel,
                        { color: item.id === 'unclassified' ? colors.warningForeground : colors.foreground },
                      ]}
                    >
                      {item.name}
                    </Text>
                    <Text style={[styles.barValue, { color: colors.foreground }]}>
                      {formatEuro(item.amount)}
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: colors.muted }]}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.max((item.amount / maxCategory) * 100, 4)}%`,
                          backgroundColor: item.color,
                        },
                      ]}
                    />
                  </View>
                </Pressable>
              ))}
            </View>
            {selectedCategory ? (
              <View style={styles.drilldown}>
                <SectionHeading
                  title={`${selectedCategory.name} transactions`}
                  subtitle="Tap a transaction to edit it"
                />
                {selectedTransactions.length ? (
                  selectedTransactions.map((transaction) => (
                    <TransactionRow
                      key={transaction.id}
                      transaction={transaction}
                      category={categories.find(
                        (category) => category.id === transaction.categoryId,
                      )}
                      account={accounts.find(
                        (account) => account.id === transaction.accountId,
                      )}
                      onPress={() => setEditing(transaction)}
                    />
                  ))
                ) : (
                  <Text style={[styles.summaryHint, { color: colors.mutedForeground }]}>
                    No transactions in this category for the selected month.
                  </Text>
                )}
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.emptyChart}>
            <Feather name="bar-chart-2" size={20} color={colors.mutedForeground} />
            <Text style={[styles.emptyChartTitle, { color: colors.foreground }]}>
              No spending recorded for this month
            </Text>
            <Text style={[styles.emptyChartText, { color: colors.mutedForeground }]}>
              Add or import transactions to build this breakdown.
            </Text>
          </View>
        )}
      </Panel>

      <Panel style={styles.donutPanel}>
        <SectionHeading
          title="Share of spend"
          subtitle="Each segment is a share of Personal Spend"
        />
        {totals.length ? (
          <>
            <View style={styles.donutWrap}>
              <Svg width={176} height={176} viewBox="0 0 160 160">
                <Circle
                  cx="80"
                  cy="80"
                  r={donut.radius}
                  fill="none"
                  stroke={colors.muted}
                  strokeWidth="20"
                />
                {donut.segments.map((segment) => (
                  <Circle
                    key={segment.id}
                    cx="80"
                    cy="80"
                    r={donut.radius}
                    fill="none"
                    stroke={segment.color}
                    strokeWidth="20"
                    strokeDasharray={`${segment.length} ${segment.circumference}`}
                    strokeDashoffset={-segment.offset}
                    rotation="-90"
                    origin="80, 80"
                  />
                ))}
              </Svg>
              <View style={styles.donutCenter}>
                <Text style={[styles.donutTotalLabel, { color: colors.mutedForeground }]}>
                  TOTAL
                </Text>
                <Text style={[styles.donutTotal, { color: colors.foreground }]}>
                  {formatEuro(spend)}
                </Text>
              </View>
            </View>
            <View style={styles.legend}>
              {totals.map((item) => (
                <View key={item.id} style={styles.legendRow}>
                  <View style={[styles.categoryDot, { backgroundColor: item.color }]} />
                  <Text numberOfLines={1} style={[styles.legendName, { color: colors.foreground }]}>
                    {item.name}
                  </Text>
                  <Text style={[styles.legendPercent, { color: colors.mutedForeground }]}>
                    {spend > 0 ? `${Math.round((item.amount / spend) * 100)}%` : '0%'}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Text style={[styles.summaryHint, { color: colors.mutedForeground }]}>
            The category shares will appear once a personal expense is recorded.
          </Text>
        )}
      </Panel>
      {editing ? (
        <TransactionFormModal
          visible
          transaction={editing}
          onClose={() => setEditing(undefined)}
          onSave={save}
          onSaveSplit={(items, date) => {
            addCashSplit(items, date);
            setEditing(undefined);
          }}
          accounts={accounts}
          categories={categories}
          transactions={transactions}
          cashBalance={cashBalance}
        />
      ) : null}
    </FinancePage>
  );
}

function SummaryValue({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  const colors = useColors();
  return (
    <View style={styles.summaryValue}>
      <Text style={[styles.summaryLabel, { color: colors.mutedForeground }]}>
        {label}
      </Text>
      <Text style={[styles.summaryAmount, { color: valueColor ?? colors.foreground }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  monthSelector: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  monthCenter: { flex: 1, alignItems: 'center' },
  monthTitle: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  monthCaption: { fontFamily: 'Inter_400Regular', fontSize: 11, marginTop: 3 },
  spendHero: { padding: 20, borderRadius: 24, minHeight: 158, justifyContent: 'center' },
  heroEyebrow: { fontFamily: 'Inter_600SemiBold', fontSize: 10, letterSpacing: 1.4, opacity: 0.8 },
  heroValue: { fontFamily: 'Inter_700Bold', fontSize: 34, marginTop: 12 },
  heroNote: { fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 17, marginTop: 6, opacity: 0.8 },
  summaryPanel: { gap: 13 },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  summaryValue: { width: '47%', gap: 4 },
  summaryLabel: { fontFamily: 'Inter_400Regular', fontSize: 11 },
  summaryAmount: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  summaryHint: { fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 17 },
  chartPanel: { gap: 18 },
  drilldown: { gap: 10, marginTop: 7 },
  bars: { gap: 15 },
  barRow: { gap: 7 },
  barLabelLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },
  barLabel: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 12 },
  barValue: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
  barTrack: { height: 9, borderRadius: 99, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 99 },
  emptyChart: { alignItems: 'center', paddingVertical: 20, gap: 7 },
  emptyChartTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 13, textAlign: 'center' },
  emptyChartText: { fontFamily: 'Inter_400Regular', fontSize: 11, textAlign: 'center' },
  donutPanel: { gap: 16 },
  donutWrap: { height: 176, alignItems: 'center', justifyContent: 'center' },
  donutCenter: { position: 'absolute', alignItems: 'center', maxWidth: 115 },
  donutTotalLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 9, letterSpacing: 1 },
  donutTotal: { fontFamily: 'Inter_700Bold', fontSize: 14, marginTop: 4 },
  legend: { gap: 10 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendName: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 11 },
  legendPercent: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
});
