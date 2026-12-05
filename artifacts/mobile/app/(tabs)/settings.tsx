import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import {
  ActionButton,
  ChoiceChip,
  EmptyState,
  FinanceInput,
  FinancePage,
  InlineLabel,
  Panel,
  SectionHeading,
} from '@/components/FinancePrimitives';
import { useFinance } from '@/context/FinanceContext';
import { accountColors, categoryColors } from '@/constants/colors';
import { useColors } from '@/hooks/useColors';
import { formatEuro, getAccountBalance } from '@/lib/finance';
import type { AccountType, FinanceAccount, FinanceCategory } from '@/types/finance';

type EditorState =
  | { kind: 'account'; item?: FinanceAccount }
  | { kind: 'category'; item?: FinanceCategory }
  | null;

export default function SettingsScreen() {
  const colors = useColors();
  const {
    accounts,
    categories,
    transactions,
    addAccount,
    updateAccount,
    addCategory,
    updateCategory,
    deleteCategory,
  } = useFinance();
  const [editor, setEditor] = useState<EditorState>(null);
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('bank');
  const [selectedColor, setSelectedColor] = useState(accountColors[0]);
  const [error, setError] = useState('');
  const isAccount = editor?.kind === 'account';
  const isCategory = editor?.kind === 'category';

  const openAccount = (item?: FinanceAccount) => {
    setEditor({ kind: 'account', item });
    setName(item?.name ?? '');
    setAccountType(item?.type ?? 'bank');
    setSelectedColor(item?.color ?? accountColors[0]);
    setError('');
  };

  const openCategory = (item?: FinanceCategory) => {
    setEditor({ kind: 'category', item });
    setName(item?.name ?? '');
    setSelectedColor(item?.color ?? categoryColors[0]);
    setError('');
  };

  const saveEditor = () => {
    const nextName = name.trim();
    if (!nextName) {
      setError('Enter a name first.');
      return;
    }
    if (
      isAccount &&
      accounts.some(
        (account) =>
          account.name.toLocaleLowerCase() === nextName.toLocaleLowerCase() &&
          account.id !== editor.item?.id,
      )
    ) {
      setError('An account with that name already exists.');
      return;
    }
    if (
      isCategory &&
      categories.some(
        (category) =>
          category.name.toLocaleLowerCase() === nextName.toLocaleLowerCase() &&
          category.id !== editor.item?.id,
      )
    ) {
      setError('A category with that name already exists.');
      return;
    }
    if (isAccount) {
      if (editor.item) {
        updateAccount(editor.item.id, {
          name: nextName,
          type: accountType,
          color: selectedColor,
        });
      } else {
        addAccount(nextName, accountType, selectedColor);
      }
    } else if (isCategory) {
      if (editor.item) {
        updateCategory(editor.item.id, { name: nextName, color: selectedColor });
      } else {
        addCategory(nextName, selectedColor);
      }
    }
    setEditor(null);
  };

  const removeCategory = (category: FinanceCategory) => {
    Alert.alert(
      'Remove category?',
      `Transactions filed under ${category.name} will be marked To classify.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            deleteCategory(category.id);
            setEditor(null);
          },
        },
      ],
    );
  };

  return (
    <>
      <FinancePage
        title="Settings"
        subtitle="Accounts, categories, and privacy"
      >
        <Panel style={styles.privacyCard}>
          <View style={[styles.privacyIcon, { backgroundColor: colors.secondary }]}>
            <Feather name="lock" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.privacyTitle, { color: colors.foreground }]}>
              Private by design
            </Text>
            <Text style={[styles.privacyCopy, { color: colors.mutedForeground }]}>
              Your finance records are stored on this device. No bank links or IBANs are used.
            </Text>
          </View>
        </Panel>

        <View style={styles.sectionHeader}>
          <SectionHeading
            title="Accounts"
            subtitle="Balances use your recorded transactions"
            action={
              <Pressable
                accessibilityRole="button"
                testID="add-account"
                onPress={() => openAccount()}
                style={[styles.smallAction, { backgroundColor: colors.secondary }]}
              >
                <Feather name="plus" size={14} color={colors.primary} />
                <Text style={[styles.smallActionText, { color: colors.primary }]}>
                  Add
                </Text>
              </Pressable>
            }
          />
        </View>
        <Panel style={styles.settingsPanel}>
          {accounts.map((account, index) => (
            <Pressable
              key={account.id}
              accessibilityRole="button"
              testID={`edit-account-${account.id}`}
              onPress={() => openAccount(account)}
              style={[
                styles.settingRow,
                index < accounts.length - 1 && {
                  borderBottomColor: colors.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <View style={[styles.colorDot, { backgroundColor: account.color }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowName, { color: colors.foreground }]}>
                  {account.name}
                </Text>
                <Text style={[styles.rowDetail, { color: colors.mutedForeground }]}>
                  {account.type === 'cash'
                    ? 'Cash wallet'
                    : account.type === 'investment'
                      ? 'Investment account'
                      : 'Bank account'}
                </Text>
              </View>
              <Text style={[styles.rowBalance, { color: colors.foreground }]}>
                {formatEuro(getAccountBalance(account.id, transactions))}
              </Text>
              <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
            </Pressable>
          ))}
        </Panel>

        <View style={styles.sectionHeader}>
          <SectionHeading
            title="Categories"
            subtitle={`${categories.length} available for transactions`}
            action={
              <Pressable
                accessibilityRole="button"
                testID="add-category"
                onPress={() => openCategory()}
                style={[styles.smallAction, { backgroundColor: colors.secondary }]}
              >
                <Feather name="plus" size={14} color={colors.primary} />
                <Text style={[styles.smallActionText, { color: colors.primary }]}>
                  Add
                </Text>
              </Pressable>
            }
          />
        </View>
        <Panel style={styles.settingsPanel}>
          {categories.length ? (
            categories.map((category, index) => (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                testID={`edit-category-${category.id}`}
                onPress={() => openCategory(category)}
                style={[
                  styles.categoryRow,
                  index < categories.length - 1 && {
                    borderBottomColor: colors.border,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <View style={[styles.colorDot, { backgroundColor: category.color }]} />
                <Text style={[styles.rowName, { color: colors.foreground, flex: 1 }]}>
                  {category.name}
                </Text>
                <Feather name="edit-2" size={14} color={colors.mutedForeground} />
              </Pressable>
            ))
          ) : (
            <EmptyState
              title="No categories yet"
              message="Add a category to classify your spending."
              icon="tag"
            />
          )}
        </Panel>

        <Panel style={styles.noteCard}>
          <Feather name="info" size={17} color={colors.primary} />
          <Text style={[styles.noteText, { color: colors.mutedForeground }]}>
            Account balances start at zero and update from your transactions. Add a transfer when money moves between your own accounts.
          </Text>
        </Panel>
      </FinancePage>
      <Modal
        visible={editor !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEditor(null)}
        statusBarTranslucent
      >
        <View style={styles.overlay}>
          <View style={[styles.editorSheet, { backgroundColor: colors.background }]}>
            <View style={styles.editorHeader}>
              <Text style={[styles.editorTitle, { color: colors.foreground }]}>
                {editor?.item ? 'Edit' : 'Add'} {isAccount ? 'account' : 'category'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={() => setEditor(null)}
              >
                <Feather name="x" size={20} color={colors.foreground} />
              </Pressable>
            </View>
            <KeyboardAwareScrollViewCompat
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.editorContent}
            >
              <View>
                <InlineLabel>{isAccount ? 'Account name' : 'Category name'}</InlineLabel>
                <FinanceInput
                  value={name}
                  onChangeText={setName}
                  placeholder={isAccount ? 'e.g. Savings account' : 'e.g. Groceries'}
                  testID="settings-item-name"
                />
              </View>
              {isAccount ? (
                <View>
                  <InlineLabel>Account type</InlineLabel>
                  <View style={styles.typeChips}>
                    {([
                      ['bank', 'Bank'],
                      ['cash', 'Cash'],
                      ['investment', 'Investment'],
                    ] as [AccountType, string][]).map(([value, label]) => (
                      <ChoiceChip
                        key={value}
                        label={label}
                        active={accountType === value}
                        onPress={() => setAccountType(value)}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
              <View>
                <InlineLabel>Colour</InlineLabel>
                <View style={styles.colorChoices}>
                  {(isAccount ? accountColors : categoryColors).map((color) => (
                    <Pressable
                      key={color}
                      accessibilityRole="button"
                      accessibilityLabel={`Choose ${color}`}
                      accessibilityState={{ selected: selectedColor === color }}
                      testID={`color-${color.replace('#', '')}`}
                      onPress={() => setSelectedColor(color)}
                      style={[
                        styles.colorChoice,
                        {
                          backgroundColor: color,
                          borderColor:
                            selectedColor === color ? colors.foreground : 'transparent',
                        },
                      ]}
                    >
                      {selectedColor === color ? (
                        <Feather name="check" size={14} color={colors.primaryForeground} />
                      ) : null}
                    </Pressable>
                  ))}
                </View>
              </View>
              {error ? (
                <Text style={[styles.errorText, { color: colors.destructive }]}>
                  {error}
                </Text>
              ) : null}
              <ActionButton
                label={editor?.item ? 'Save changes' : `Add ${isAccount ? 'account' : 'category'}`}
                icon="check"
                onPress={saveEditor}
                testID="save-settings-item"
              />
              {isCategory && editor?.item ? (
                <Pressable
                  accessibilityRole="button"
                  testID="delete-category"
                  onPress={() => removeCategory(editor.item as FinanceCategory)}
                  style={styles.deleteCategory}
                >
                  <Feather name="trash-2" size={15} color={colors.destructive} />
                  <Text style={[styles.deleteCategoryText, { color: colors.destructive }]}>
                    Remove category and mark its transactions as unclassified
                  </Text>
                </Pressable>
              ) : null}
            </KeyboardAwareScrollViewCompat>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  privacyCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 15 },
  privacyIcon: { height: 38, width: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  privacyTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  privacyCopy: { fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 17, marginTop: 3 },
  sectionHeader: { marginTop: 2 },
  smallAction: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 8, paddingHorizontal: 11, borderRadius: 12 },
  smallActionText: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  settingsPanel: { paddingHorizontal: 13, paddingVertical: 0 },
  settingRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 10 },
  categoryRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 },
  colorDot: { width: 10, height: 10, borderRadius: 5 },
  rowName: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  rowDetail: { fontFamily: 'Inter_400Regular', fontSize: 10, marginTop: 3 },
  rowBalance: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  noteCard: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  noteText: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 17 },
  overlay: { flex: 1, backgroundColor: 'rgba(9, 21, 15, 0.58)', justifyContent: 'flex-end' },
  editorSheet: { maxHeight: '88%', minHeight: '42%', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24 },
  editorHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 17 },
  editorTitle: { fontFamily: 'Inter_700Bold', fontSize: 20 },
  editorContent: { gap: 18, paddingBottom: 22 },
  typeChips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  colorChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 11 },
  colorChoice: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  deleteCategory: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8 },
  deleteCategoryText: { fontFamily: 'Inter_500Medium', fontSize: 11, textAlign: 'center' },
});
