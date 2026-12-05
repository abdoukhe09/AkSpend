import React, { type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { useColors } from '@/hooks/useColors';
import { formatDateInput, formatSignedEuro } from '@/lib/finance';
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
} from '@/types/finance';

export function FinancePage({
  title,
  subtitle,
  right,
  keyboardAware = false,
  children,
}: {
  title: string;
  subtitle: string;
  right?: ReactNode;
  keyboardAware?: boolean;
  children: ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const top = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottom = Platform.OS === 'web' ? 34 : insets.bottom;
  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      {keyboardAware ? (
        <KeyboardAwareScrollViewCompat
          keyboardShouldPersistTaps="handled"
          bottomOffset={80}
          contentContainerStyle={[
            styles.pageContent,
            {
              paddingTop: top + 8,
              paddingBottom: bottom + 100,
            },
          ]}
        >
          <View style={styles.header}>
            <View style={[styles.brandMark, { backgroundColor: colors.hero }]}>
              <Feather name="activity" size={20} color={colors.heroText} />
            </View>
            <View style={styles.headerTitles}>
              <Text style={[styles.brand, { color: colors.primary }]}>AKSPEND</Text>
              <Text style={[styles.pageTitle, { color: colors.foreground }]}>
                {title}
              </Text>
              <Text style={[styles.pageSubtitle, { color: colors.mutedForeground }]}>
                {subtitle}
              </Text>
            </View>
            {right}
          </View>
          {children}
        </KeyboardAwareScrollViewCompat>
      ) : (
        <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.pageContent,
          {
            paddingTop: top + 8,
            paddingBottom: bottom + 100,
          },
        ]}
      >
        <View style={styles.header}>
          <View style={[styles.brandMark, { backgroundColor: colors.hero }]}>
            <Feather name="activity" size={20} color={colors.heroText} />
          </View>
          <View style={styles.headerTitles}>
            <Text style={[styles.brand, { color: colors.primary }]}>AKSPEND</Text>
            <Text style={[styles.pageTitle, { color: colors.foreground }]}>
              {title}
            </Text>
            <Text style={[styles.pageSubtitle, { color: colors.mutedForeground }]}>
              {subtitle}
            </Text>
          </View>
          {right}
        </View>
        {children}
        </ScrollView>
      )}
    </View>
  );
}

export function Panel({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: colors.card, borderColor: colors.border },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionCopy}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.sectionSubtitle, { color: colors.mutedForeground }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action}
    </View>
  );
}

export function ActionButton({
  label,
  onPress,
  icon = 'plus',
  secondary = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Feather>['name'];
  secondary?: boolean;
  testID?: string;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        {
          backgroundColor: secondary ? colors.secondary : colors.primary,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <Feather
        name={icon}
        size={17}
        color={secondary ? colors.secondaryForeground : colors.primaryForeground}
      />
      <Text
        style={[
          styles.actionButtonText,
          {
            color: secondary
              ? colors.secondaryForeground
              : colors.primaryForeground,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  testID,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  onPress: () => void;
  testID?: string;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={icon}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <Feather name={icon} size={18} color={colors.foreground} />
    </Pressable>
  );
}

export function ChoiceChip({
  label,
  active,
  onPress,
  color,
  testID,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  color?: string;
  testID?: string;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? (color ?? colors.primary) : colors.card,
          borderColor: active ? (color ?? colors.primary) : colors.border,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.chipText,
          {
          color: active ? colors.primaryForeground : colors.foreground,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function InlineLabel({ children }: { children: ReactNode }) {
  const colors = useColors();
  return (
    <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>
      {children}
    </Text>
  );
}

export function FinanceInput({
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
  testID,
  autoCapitalize = 'sentences',
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'decimal-pad' | 'numeric';
  multiline?: boolean;
  testID?: string;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}) {
  const colors = useColors();
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.mutedForeground}
      keyboardType={keyboardType ?? 'default'}
      multiline={multiline}
      testID={testID}
      autoCapitalize={autoCapitalize}
      style={[
        styles.input,
        {
          color: colors.foreground,
          backgroundColor: colors.card,
          borderColor: colors.border,
          minHeight: multiline ? 86 : 50,
          textAlignVertical: multiline ? 'top' : 'center',
        },
      ]}
    />
  );
}

export function EmptyState({
  title,
  message,
  icon = 'inbox',
}: {
  title: string;
  message: string;
  icon?: React.ComponentProps<typeof Feather>['name'];
}) {
  const colors = useColors();
  return (
    <View style={styles.emptyState}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}>
        <Feather name={icon} size={22} color={colors.primary} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.foreground }]}>{title}</Text>
      <Text style={[styles.emptyMessage, { color: colors.mutedForeground }]}>
        {message}
      </Text>
    </View>
  );
}

export function TransactionRow({
  transaction,
  category,
  account,
  onPress,
  compact = false,
}: {
  transaction: FinanceTransaction;
  category?: FinanceCategory;
  account?: FinanceAccount;
  onPress: () => void;
  compact?: boolean;
}) {
  const colors = useColors();
  const warning = transaction.flow !== 'transfer' && !transaction.categoryId;
  const icon =
    transaction.flow === 'income'
      ? 'arrow-down-left'
      : transaction.flow === 'transfer'
        ? 'repeat'
        : transaction.flow === 'investment'
          ? 'trending-up'
          : 'arrow-up-right';
  const valueColor =
    transaction.flow === 'income'
      ? colors.positive
      : transaction.flow === 'outcome'
        ? colors.foreground
        : transaction.flow === 'investment'
          ? colors.accent
          : colors.mutedForeground;
  const subline = [
    formatDateInput(new Date(`${transaction.date}T12:00:00`)),
    category?.name ?? (warning ? 'To classify' : null),
    account?.name,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      testID={`transaction-${transaction.id}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.transactionRow,
        { borderBottomColor: colors.border, opacity: pressed ? 0.78 : 1 },
        compact && styles.transactionRowCompact,
      ]}
    >
      <View
        style={[
          styles.transactionIcon,
          {
            backgroundColor: warning
              ? colors.warning
              : transaction.flow === 'income'
                ? colors.secondary
                : colors.muted,
          },
        ]}
      >
        <Feather
          name={warning ? 'alert-circle' : icon}
          size={17}
          color={warning ? colors.warningForeground : valueColor}
        />
      </View>
      <View style={styles.transactionCopy}>
        <Text
          numberOfLines={1}
          style={[styles.transactionTitle, { color: colors.foreground }]}
        >
          {transaction.description || 'Untitled transaction'}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            styles.transactionSubline,
            { color: warning ? colors.warningForeground : colors.mutedForeground },
          ]}
        >
          {subline}
        </Text>
      </View>
      <Text style={[styles.transactionAmount, { color: valueColor }]}>
        {formatSignedEuro(transaction)}
      </Text>
    </Pressable>
  );
}

export function AccountDot({ color }: { color: string }) {
  return <View style={[styles.colorDot, { backgroundColor: color }]} />;
}

export const primitiveStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  gap8: { gap: 8 },
  gap12: { gap: 12 },
});

const styles = StyleSheet.create({
  page: { flex: 1 },
  pageContent: { paddingHorizontal: 20, gap: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  brandMark: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitles: { flex: 1 },
  brand: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 1.5 },
  pageTitle: { fontFamily: 'Inter_700Bold', fontSize: 22, marginTop: 1 },
  pageSubtitle: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
  panel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, padding: 17 },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 2,
  },
  sectionCopy: { flex: 1, gap: 3 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 17 },
  sectionSubtitle: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  actionButton: {
    minHeight: 48,
    borderRadius: 16,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionButtonText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 99,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  chipText: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  inputLabel: { fontFamily: 'Inter_500Medium', fontSize: 12, marginBottom: 7 },
  input: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
  },
  emptyState: { alignItems: 'center', paddingVertical: 26, paddingHorizontal: 22 },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 15, textAlign: 'center' },
  emptyMessage: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 5,
  },
  transactionRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 11,
    paddingVertical: 9,
  },
  transactionRowCompact: { minHeight: 60 },
  transactionIcon: {
    width: 38,
    height: 38,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transactionCopy: { flex: 1, gap: 4 },
  transactionTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  transactionSubline: { fontFamily: 'Inter_400Regular', fontSize: 10 },
  transactionAmount: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  colorDot: { height: 10, width: 10, borderRadius: 5 },
});
