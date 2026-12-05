import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  ChoiceChip,
  FinanceInput,
  InlineLabel,
  Panel,
} from '@/components/FinancePrimitives';
import { useColors } from '@/hooks/useColors';
import type { SuggestedTransfer } from '@/lib/statement-import';
import type { FinanceCategory, Flow } from '@/types/finance';

export interface StatementReviewDraft {
  localId: string;
  accountId: string;
  documentName: string;
  dateText: string;
  description: string;
  amountText: string;
  flow: Flow;
  originalFlow: Flow;
  categoryId: string | null;
  include: boolean;
  rememberRule: boolean;
  linkTransfer: boolean;
  rawText: string;
}

export function StatementReviewRow({
  row,
  categories,
  duplicate,
  transferSuggestion,
  onChange,
}: {
  row: StatementReviewDraft;
  categories: FinanceCategory[];
  duplicate: boolean;
  transferSuggestion: SuggestedTransfer | null;
  onChange: (patch: Partial<StatementReviewDraft>) => void;
}) {
  const colors = useColors();
  const merchant = row.description.trim().split(/\s+/).slice(0, 2).join(' ');
  const selectedCategory = categories.find(
    (category) => category.id === row.categoryId,
  );
  const flowOptions: Array<{ flow: Flow; label: string }> = [
    { flow: 'outcome', label: 'Outcome' },
    { flow: 'income', label: 'Income' },
    { flow: 'transfer', label: 'Transfer' },
    { flow: 'investment', label: 'Investment' },
  ];

  return (
    <Panel style={styles.panel}>
      <View style={styles.header}>
        <Switch
          testID={`statement-include-${row.localId}`}
          value={row.include}
          onValueChange={(include) => onChange({ include })}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor={colors.card}
        />
        <View style={styles.headerCopy}>
          <Text
            numberOfLines={2}
            style={[styles.title, { color: colors.foreground }]}
          >
            {row.description || 'Untitled transaction'}
          </Text>
          <Text style={[styles.meta, { color: colors.mutedForeground }]}>
            {row.documentName}
          </Text>
        </View>
        {duplicate ? (
          <Feather name="alert-circle" size={18} color={colors.warningForeground} />
        ) : null}
      </View>

      {duplicate ? (
        <View
          style={[
            styles.notice,
            { backgroundColor: colors.warning, borderColor: colors.accent },
          ]}
        >
          <Text style={[styles.noticeText, { color: colors.warningForeground }]}>
            Possible duplicate. It stays excluded until you turn it on.
          </Text>
        </View>
      ) : null}

      <View style={styles.fieldRow}>
        <View style={styles.dateField}>
          <InlineLabel>Date</InlineLabel>
          <FinanceInput
            value={row.dateText}
            onChangeText={(dateText) => onChange({ dateText })}
            placeholder="dd/mm/yyyy"
            testID={`statement-date-${row.localId}`}
            autoCapitalize="none"
          />
        </View>
        <View style={styles.amountField}>
          <InlineLabel>Amount (€)</InlineLabel>
          <FinanceInput
            value={row.amountText}
            onChangeText={(amountText) => onChange({ amountText })}
            placeholder="0,00"
            keyboardType="decimal-pad"
            testID={`statement-amount-${row.localId}`}
            autoCapitalize="none"
          />
        </View>
      </View>

      <InlineLabel>Description</InlineLabel>
      <FinanceInput
        value={row.description}
        onChangeText={(description) => onChange({ description })}
        placeholder="Transaction description"
        testID={`statement-description-${row.localId}`}
        autoCapitalize="sentences"
      />

      <InlineLabel>Flow</InlineLabel>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {flowOptions.map((option) => (
          <ChoiceChip
            key={option.flow}
            label={option.label}
            active={row.flow === option.flow}
            onPress={() => onChange({ flow: option.flow })}
            testID={`statement-flow-${option.flow}-${row.localId}`}
          />
        ))}
      </ScrollView>

      {row.flow === 'transfer' ? (
        <View style={[styles.categoryHint, { backgroundColor: colors.secondary }]}>
          <Feather name="repeat" size={15} color={colors.secondaryForeground} />
          <Text style={[styles.categoryHintText, { color: colors.secondaryForeground }]}>
            Transfers are excluded from income and spending.
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.categoryHeading}>
            <InlineLabel>Category</InlineLabel>
            <Text
              style={[
                styles.currentCategory,
                {
                  color: selectedCategory
                    ? colors.primary
                    : colors.warningForeground,
                },
              ]}
            >
              {selectedCategory?.name ?? 'To classify'}
            </Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            <ChoiceChip
              label="To classify"
              active={row.categoryId === null}
              onPress={() => onChange({ categoryId: null, rememberRule: false })}
              testID={`statement-category-unclassified-${row.localId}`}
            />
            {categories.map((category) => (
              <ChoiceChip
                key={category.id}
                label={category.name}
                active={row.categoryId === category.id}
                onPress={() =>
                  onChange({ categoryId: category.id, rememberRule: false })
                }
                testID={`statement-category-${category.id}-${row.localId}`}
              />
            ))}
          </ScrollView>
          {merchant && row.categoryId ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: row.rememberRule }}
              testID={`statement-remember-rule-${row.localId}`}
              onPress={() => onChange({ rememberRule: !row.rememberRule })}
              style={styles.rememberRule}
            >
              <Feather
                name={row.rememberRule ? 'check-square' : 'square'}
                size={17}
                color={row.rememberRule ? colors.primary : colors.mutedForeground}
              />
              <Text style={[styles.meta, { color: colors.foreground }]}>
                Always use {selectedCategory?.name ?? 'this category'} for {merchant}
              </Text>
            </Pressable>
          ) : null}
        </>
      )}

      {transferSuggestion ? (
        <View
          style={[
            styles.transferSuggestion,
            { borderColor: colors.border, backgroundColor: colors.secondary },
          ]}
        >
          <View style={styles.transferCopy}>
            <Text style={[styles.transferTitle, { color: colors.foreground }]}>
              Possible match in {transferSuggestion.accountName}
            </Text>
            <Text style={[styles.meta, { color: colors.mutedForeground }]}>
              Opposite entry, {transferSuggestion.dateDistance} day(s) apart
            </Text>
          </View>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: row.linkTransfer }}
            testID={`statement-link-transfer-${row.localId}`}
            onPress={() => {
              const linkTransfer = !row.linkTransfer;
              onChange({
                linkTransfer,
                flow: linkTransfer ? 'transfer' : row.originalFlow,
              });
            }}
            style={styles.linkButton}
          >
            <Feather
              name={row.linkTransfer ? 'check-square' : 'square'}
              size={17}
              color={colors.primary}
            />
            <Text style={[styles.linkText, { color: colors.primary }]}>
              Link
            </Text>
          </Pressable>
        </View>
      ) : null}

      <Text
        selectable
        style={[styles.rawText, { color: colors.mutedForeground }]}
      >
        Source: {row.rawText}
      </Text>
    </Panel>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 10, padding: 14 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  headerCopy: { flex: 1, gap: 3 },
  title: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  meta: { fontSize: 11, lineHeight: 15 },
  fieldRow: { flexDirection: 'row', gap: 10 },
  dateField: { flex: 1.1, gap: 6 },
  amountField: { flex: 0.9, gap: 6 },
  chipRow: { flexDirection: 'row', gap: 7, paddingVertical: 3 },
  categoryHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  currentCategory: { fontSize: 12, fontWeight: '700' },
  notice: { borderRadius: 10, borderWidth: 1, padding: 9 },
  noticeText: { fontSize: 12, fontWeight: '600', lineHeight: 17 },
  categoryHint: {
    alignItems: 'center',
    borderRadius: 10,
    flexDirection: 'row',
    gap: 7,
    padding: 9,
  },
  categoryHintText: { flex: 1, fontSize: 12, lineHeight: 16 },
  rememberRule: { alignItems: 'center', flexDirection: 'row', gap: 7 },
  transferSuggestion: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  transferCopy: { flex: 1, gap: 2 },
  transferTitle: { fontSize: 12, fontWeight: '700' },
  linkButton: { alignItems: 'center', flexDirection: 'row', gap: 5, padding: 6 },
  linkText: { fontSize: 12, fontWeight: '700' },
  rawText: { fontSize: 10, lineHeight: 14 },
});
