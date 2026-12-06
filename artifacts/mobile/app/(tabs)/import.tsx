import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Feather } from '@expo/vector-icons';
import {
  type StatementExtraction,
  useExtractStatement,
} from '@workspace/api-client-react';
import {
  ActionButton,
  ChoiceChip,
  FinancePage,
  Panel,
  SectionHeading,
} from '@/components/FinancePrimitives';
import {
  StatementReviewRow,
  type StatementReviewDraft,
} from '@/components/StatementReviewRow';
import { useFinance } from '@/context/FinanceContext';
import { useColors } from '@/hooks/useColors';
import {
  findSuggestedTransfer,
  getMerchantRuleCategory,
  isStatementDuplicate,
  normalizeMerchant,
} from '@/lib/statement-import';
import {
  createId,
  formatEuro,
  isoDateToInput,
  parseDateInput,
  parseEuroInput,
} from '@/lib/finance';
import type { FinanceAccount, Flow } from '@/types/finance';

type StatementBank = 'santander' | 'n26' | 'revolut';

interface ImportedDocument {
  name: string;
  accountId: string;
  result: StatementExtraction;
}

function bankForAccount(account: FinanceAccount): StatementBank | null {
  const name = account.name.toLocaleLowerCase('es-ES');
  if (name.includes('santander')) return 'santander';
  if (name.includes('n26')) return 'n26';
  if (name.includes('revolut')) return 'revolut';
  return null;
}

function sameCategoryName(a: string, b: string): boolean {
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es-ES')
      .replace(/\s+/g, ' ')
      .trim();
  return normalize(a) === normalize(b);
}

function signedAmount(flow: Flow, amount: number): number {
  if (flow === 'income') return Math.abs(amount);
  if (flow === 'outcome' || flow === 'investment') return -Math.abs(amount);
  return amount;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    const data = (error as Error & { data?: unknown }).data;
    if (data && typeof data === 'object' && 'message' in data) {
      const message = (data as { message?: unknown }).message;
      if (typeof message === 'string') return message;
    }
    const normalized = error.message.toLocaleLowerCase('es-ES');
    if (
      normalized.includes('missing') &&
      normalized.includes('read') &&
      normalized.includes('permission')
    ) {
      return 'Android could not read this PDF. Remove the file from the selection and choose it again.';
    }
    return error.message;
  }
  return 'The PDF could not be read. Try another statement.';
}

function prepareUploadFile(
  asset: DocumentPicker.DocumentPickerAsset,
): Blob | File | null {
  if (Platform.OS === 'web') {
    return asset.file ?? null;
  }

  // React Native multipart uploads require a URI file descriptor. Passing an
  // expo-file-system File object can trigger native bytes() reads and expose
  // Android content-provider READ permission errors.
  return {
    uri: asset.uri,
    name: asset.name,
    type: 'application/pdf',
  } as unknown as Blob;
}

function formatAmountInput(amount: number): string {
  const formatted = new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(amount));
  return amount < 0 ? `-${formatted}` : formatted;
}

export default function StatementImportScreen() {
  const colors = useColors();
  const {
    accounts,
    categories,
    transactions,
    merchantRules,
    importTransactions,
    saveMerchantRule,
    isLoading,
    storageError,
  } = useFinance();
  const extractionMutation = useExtractStatement();
  const supportedAccounts = useMemo(
    () => accounts.filter((account) => bankForAccount(account) !== null),
    [accounts],
  );
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const accountId =
    supportedAccounts.find((account) => account.id === selectedAccountId)?.id ??
    supportedAccounts[0]?.id ??
    '';
  const selectedAccount = supportedAccounts.find((account) => account.id === accountId);
  const selectedBank = selectedAccount ? bankForAccount(selectedAccount) : null;

  const [selectedFiles, setSelectedFiles] = useState<
    DocumentPicker.DocumentPickerAsset[]
  >([]);
  const [documents, setDocuments] = useState<ImportedDocument[]>([]);
  const [reviewRows, setReviewRows] = useState<StatementReviewDraft[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState({ current: 0, total: 0 });
  const [acknowledgedWarnings, setAcknowledgedWarnings] = useState(false);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const unparsedLines = documents.flatMap((document) =>
    document.result.unparsedRows.map((rawText) => ({
      key: `${document.name}-${rawText}`,
      name: document.name,
      rawText,
    })),
  );
  const hasWarnings = unparsedLines.length > 0 || fileErrors.length > 0;
  const includedCount = reviewRows.filter((row) => row.include).length;
  const invalidIncludedRows = reviewRows.filter((row) => {
    if (!row.include) return false;
    const date = parseDateInput(row.dateText);
    const amount = parseEuroInput(row.amountText);
    return !date || amount === null || Math.abs(amount) < 0.005 || !row.description.trim();
  });

  const chooseFiles = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      setSelectedFiles(result.assets);
      setDocuments([]);
      setReviewRows([]);
      setFileErrors([]);
      setAcknowledgedWarnings(false);
      setSavedCount(null);
      setReviewError(null);
    } catch (error) {
      setReviewError(
        error instanceof Error ? error.message : 'AkSpend could not open the PDF picker.',
      );
    }
  };

  const extractSelectedFiles = async () => {
    if (!selectedBank || !accountId || selectedFiles.length === 0) {
      setReviewError('Choose a supported bank account and at least one PDF.');
      return;
    }
    setReviewError(null);
    setDocuments([]);
    setReviewRows([]);
    setFileErrors([]);
    setAcknowledgedWarnings(false);
    setSavedCount(null);
    setIsExtracting(true);
    setExtractProgress({ current: 0, total: selectedFiles.length });

    const extracted: ImportedDocument[] = [];
    const errors: string[] = [];

    for (let index = 0; index < selectedFiles.length; index += 1) {
      const asset = selectedFiles[index];
      setExtractProgress({ current: index + 1, total: selectedFiles.length });
      if (asset.size !== undefined && asset.size > 16 * 1024 * 1024) {
        errors.push(`${asset.name}: PDFs must be smaller than 16 MB.`);
        continue;
      }
      if (!asset.name.toLocaleLowerCase('es-ES').endsWith('.pdf')) {
        errors.push(`${asset.name}: only PDF statements are supported.`);
        continue;
      }

      try {
        const file = prepareUploadFile(asset);
        if (!file) {
          errors.push(`${asset.name}: the selected PDF could not be opened.`);
          continue;
        }
        const result = await extractionMutation.mutateAsync({
          data: {
            bank: selectedBank,
            file,
          },
        });
        extracted.push({ name: asset.name, accountId, result });
      } catch (error) {
        errors.push(`${asset.name}: ${getErrorMessage(error)}`);
      }
    }

    const preparedRows: StatementReviewDraft[] = [];
    const seenKeys = new Set<string>();
    extracted.forEach((document) => {
      document.result.rows.forEach((row) => {
        const ruleCategoryId = getMerchantRuleCategory(
          row.description,
          merchantRules,
        );
        const suggestedCategoryName = ruleCategoryId
          ? categories.find((category) => category.id === ruleCategoryId)?.name
          : row.categorySuggestion;
        const categoryId =
          categories.find((category) =>
            suggestedCategoryName
              ? sameCategoryName(category.name, suggestedCategoryName)
              : false,
          )?.id ?? null;
        const signed = row.flowSuggestion === 'income'
          ? Math.abs(row.amount)
          : row.flowSuggestion === 'outcome'
            ? -Math.abs(row.amount)
            : row.amount;
        const key = [
          document.accountId,
          row.date,
          Math.round(signed * 100),
          normalizeMerchant(row.description),
        ].join('|');
        const duplicate =
          isStatementDuplicate(
            document.accountId,
            row.date,
            signed,
            row.description,
            transactions,
          ) || seenKeys.has(key);
        seenKeys.add(key);

        const transferSuggestion = findSuggestedTransfer(
          document.accountId,
          row.date,
          signed,
          row.description,
          transactions,
          accounts,
        );
        const originalFlow: Flow = row.flowSuggestion;
        preparedRows.push({
          localId: createId(),
          accountId: document.accountId,
          documentName: document.name,
          dateText: isoDateToInput(row.date),
          description: row.description,
          amountText: formatAmountInput(signed),
          flow: transferSuggestion ? 'transfer' : originalFlow,
          originalFlow,
          categoryId,
          include: !duplicate,
          rememberRule: false,
          linkTransfer: transferSuggestion !== null,
          rawText: row.rawText,
        });
      });
    });

    setDocuments(extracted);
    setReviewRows(preparedRows);
    setFileErrors(errors);
    setIsExtracting(false);
  };

  const updateRow = (localId: string, patch: Partial<StatementReviewDraft>) => {
    setReviewRows((current) =>
      current.map((row) => (row.localId === localId ? { ...row, ...patch } : row)),
    );
    setReviewError(null);
  };

  const duplicateForRow = (row: StatementReviewDraft, index: number): boolean => {
    const date = parseDateInput(row.dateText);
    const amount = parseEuroInput(row.amountText);
    if (!date || amount === null) return false;
    const signed = signedAmount(row.flow, amount);
    if (
      isStatementDuplicate(
        row.accountId,
        date,
        signed,
        row.description,
        transactions,
      )
    ) {
      return true;
    }
    const normalizedDescription = normalizeMerchant(row.description);
    return reviewRows.slice(0, index).some((candidate) => {
      const candidateDate = parseDateInput(candidate.dateText);
      const candidateAmount = parseEuroInput(candidate.amountText);
      return (
        candidate.accountId === row.accountId &&
        candidateDate === date &&
        candidateAmount !== null &&
        Math.round(signedAmount(candidate.flow, candidateAmount) * 100) ===
          Math.round(signed * 100) &&
        normalizeMerchant(candidate.description) === normalizedDescription
      );
    });
  };

  const commitImport = () => {
    if (invalidIncludedRows.length > 0) {
      setReviewError(
        'Fix the date, amount, and description on each included row before importing.',
      );
      return;
    }
    if (hasWarnings && !acknowledgedWarnings) {
      setReviewError(
        'Review the unread lines and failed files before importing the rows that were parsed.',
      );
      return;
    }
    const drafts = reviewRows
      .filter((row) => row.include)
      .flatMap((row) => {
        const date = parseDateInput(row.dateText);
        const amount = parseEuroInput(row.amountText);
        if (!date || amount === null) return [];
        const transferSuggestion = findSuggestedTransfer(
          row.accountId,
          date,
          signedAmount(row.flow, amount),
          row.description,
          transactions,
          accounts,
        );
        return [
          {
            date,
            description: row.description.trim(),
            amount: signedAmount(row.flow, amount),
            accountId: row.accountId,
            flow: row.flow,
            categoryId: row.categoryId,
            ...(row.flow === 'transfer' &&
            row.linkTransfer &&
            transferSuggestion
              ? { transferMatchId: transferSuggestion.transaction.id }
              : {}),
          },
        ];
      });

    const ruleRows = reviewRows.filter(
      (row) =>
        row.include &&
        row.rememberRule &&
        row.categoryId &&
        normalizeMerchant(row.description),
    );
    const rulesByMerchant = new Map<string, string>();
    ruleRows.forEach((row) => {
      rulesByMerchant.set(normalizeMerchant(row.description), row.categoryId!);
    });
    rulesByMerchant.forEach((categoryId, merchant) =>
      saveMerchantRule(merchant, categoryId),
    );
    importTransactions(drafts);
    setSavedCount(drafts.length);
    setReviewError(null);
  };

  return (
    <FinancePage
      title="Import statements"
      subtitle="Read PDFs, check every row, then choose what to save"
      keyboardAware
    >
      <Panel style={styles.privacyPanel}>
        <View style={[styles.privacyIcon, { backgroundColor: colors.secondary }]}>
          <Feather name="lock" size={18} color={colors.primary} />
        </View>
        <View style={styles.privacyCopy}>
          <Text style={[styles.privacyTitle, { color: colors.foreground }]}>
            Review before anything is saved
          </Text>
          <Text style={[styles.body, { color: colors.mutedForeground }]}>
            PDFs are sent for temporary text extraction and deleted from processing storage.
            Only the rows you include are saved locally after confirmation.
          </Text>
        </View>
      </Panel>

      {storageError ? (
        <Panel style={[styles.alertPanel, { borderColor: colors.destructive }]}>
          <Text style={[styles.body, { color: colors.destructive }]}>
            Saved finance data could not be read. Resolve this before importing.
          </Text>
        </Panel>
      ) : null}

      <SectionHeading
        title="Choose the statement account"
        subtitle="This identifies the bank and source account; monthly spend combines all accounts."
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.accountOptions}
      >
        {supportedAccounts.map((account) => (
          <ChoiceChip
            key={account.id}
            label={account.name}
            active={account.id === accountId}
            onPress={() => {
              setSelectedAccountId(account.id);
              setDocuments([]);
              setReviewRows([]);
              setSelectedFiles([]);
              setFileErrors([]);
              setSavedCount(null);
            }}
            testID={`import-account-${account.id}`}
          />
        ))}
      </ScrollView>

      <Panel style={styles.uploadPanel}>
        <View style={styles.uploadIntro}>
          <View style={[styles.fileIcon, { backgroundColor: colors.secondary }]}>
            <Feather name="file-text" size={19} color={colors.primary} />
          </View>
          <View style={styles.uploadCopy}>
            <Text style={[styles.panelTitle, { color: colors.foreground }]}>
              {selectedFiles.length
                ? `${selectedFiles.length} PDF${selectedFiles.length === 1 ? '' : 's'} selected`
                : 'Choose bank statement PDFs'}
            </Text>
            <Text style={[styles.body, { color: colors.mutedForeground }]}>
              Santander · N26 · Revolut · up to 16 MB each
            </Text>
          </View>
        </View>
        {selectedFiles.map((file) => (
          <View key={`${file.uri}-${file.name}`} style={styles.fileRow}>
            <Feather name="file" size={15} color={colors.mutedForeground} />
            <Text
              numberOfLines={1}
              style={[styles.fileName, { color: colors.foreground }]}
            >
              {file.name}
            </Text>
            <Text style={[styles.fileSize, { color: colors.mutedForeground }]}>
              {file.size ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : 'PDF'}
            </Text>
          </View>
        ))}
        <View style={styles.uploadActions}>
          <ActionButton
            label={selectedFiles.length ? 'Choose PDFs' : 'Choose PDFs'}
            icon="folder"
            secondary
            onPress={() => void chooseFiles()}
            testID="choose-statement-pdfs"
          />
          <ActionButton
            label="Read PDFs"
            icon="search"
            onPress={() => void extractSelectedFiles()}
            testID="read-statement-pdfs"
          />
        </View>
        {isExtracting ? (
          <View style={styles.progressRow}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.body, { color: colors.mutedForeground }]}>
              Reading PDF {extractProgress.current} of {extractProgress.total}…
            </Text>
          </View>
        ) : null}
      </Panel>

      {reviewError ? (
        <Panel style={[styles.alertPanel, { borderColor: colors.destructive }]}>
          <Text style={[styles.body, { color: colors.destructive }]}>
            {reviewError}
          </Text>
        </Panel>
      ) : null}

      {fileErrors.length ? (
        <Panel style={[styles.warningPanel, { backgroundColor: colors.warning }]}>
          <View style={styles.warningHeading}>
            <Feather name="alert-triangle" size={18} color={colors.warningForeground} />
            <Text style={[styles.panelTitle, { color: colors.warningForeground }]}>
              Some files were not read
            </Text>
          </View>
          {fileErrors.map((error, index) => (
            <Text key={`${index}-${error}`} style={[styles.warningText, { color: colors.warningForeground }]}>
              {error}
            </Text>
          ))}
        </Panel>
      ) : null}

      {documents.map((document, index) => (
        <Panel key={`${document.name}-${index}`} style={styles.documentPanel}>
          <View style={styles.documentHeading}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.panelTitle, { color: colors.foreground }]}>
                {document.name}
              </Text>
              <Text style={[styles.body, { color: colors.mutedForeground }]}>
                {document.result.rows.length} detected · {document.result.extractionMethod === 'ocr' ? 'OCR' : 'text'} extraction
              </Text>
            </View>
            <Feather
              name={
                document.result.balanceStatus === 'matched'
                  ? 'check-circle'
                  : document.result.balanceStatus === 'mismatch'
                    ? 'alert-circle'
                    : 'help-circle'
              }
              size={20}
              color={
                document.result.balanceStatus === 'matched'
                  ? colors.positive
                  : document.result.balanceStatus === 'mismatch'
                    ? colors.destructive
                    : colors.mutedForeground
              }
            />
          </View>
          {document.result.balanceStatus === 'matched' ? (
            <Text style={[styles.body, { color: colors.positive }]}>
              Opening balance + rows matches the closing balance ({formatEuro(document.result.closingBalance ?? 0)}).
            </Text>
          ) : document.result.balanceStatus === 'mismatch' ? (
            <Text style={[styles.body, { color: colors.destructive }]}>
              Balance mismatch: calculated closing balance differs by {formatEuro(Math.abs(document.result.balanceDifference ?? 0))}.
            </Text>
          ) : (
            <Text style={[styles.body, { color: colors.mutedForeground }]}>
              Balance check unavailable{document.result.closingBalance !== null ? ` · closing balance ${formatEuro(document.result.closingBalance)}` : ''}.
            </Text>
          )}
          {document.result.warnings.map((warning) => (
            <Text
              key={warning}
              style={[
                styles.warningText,
                {
                  color:
                    document.result.balanceStatus === 'mismatch'
                      ? colors.destructive
                      : colors.warningForeground,
                },
              ]}
            >
              {warning}
            </Text>
          ))}
        </Panel>
      ))}

      {unparsedLines.length ? (
        <Panel style={[styles.warningPanel, { backgroundColor: colors.warning }]}>
          <View style={styles.warningHeading}>
            <Feather name="alert-triangle" size={18} color={colors.warningForeground} />
            <Text style={[styles.panelTitle, { color: colors.warningForeground }]}>
              {unparsedLines.length} line(s) need attention
            </Text>
          </View>
          <Text style={[styles.warningText, { color: colors.warningForeground }]}>
            These source lines are not included as transactions. Check them against the PDF before saving.
          </Text>
          {unparsedLines.map((line) => (
            <Text
              key={line.key}
              selectable
              style={[styles.rawLine, { color: colors.warningForeground }]}
            >
              {line.name}: {line.rawText}
            </Text>
          ))}
        </Panel>
      ) : null}

      {reviewRows.length ? (
        <>
          <SectionHeading
            title="Review detected rows"
            subtitle={`${includedCount} selected · possible duplicates start excluded`}
          />
          {reviewRows.map((row, index) => {
            const date = parseDateInput(row.dateText);
            const amount = parseEuroInput(row.amountText);
            const transferSuggestion =
              date && amount !== null
                ? findSuggestedTransfer(
                    row.accountId,
                    date,
                    signedAmount(row.flow, amount),
                    row.description,
                    transactions,
                    accounts,
                  )
                : null;
            return (
              <StatementReviewRow
                key={row.localId}
                row={row}
                categories={categories}
                duplicate={duplicateForRow(row, index)}
                transferSuggestion={transferSuggestion}
                onChange={(patch) => updateRow(row.localId, patch)}
              />
            );
          })}
          {hasWarnings ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acknowledgedWarnings }}
              testID="acknowledge-statement-warnings"
              onPress={() => setAcknowledgedWarnings((value) => !value)}
              style={styles.acknowledgeRow}
            >
              <Feather
                name={acknowledgedWarnings ? 'check-square' : 'square'}
                size={18}
                color={acknowledgedWarnings ? colors.primary : colors.warningForeground}
              />
              <Text style={[styles.body, { color: colors.foreground }]}>
                I reviewed the unread lines and files. They will not be imported automatically.
              </Text>
            </Pressable>
          ) : null}
          {invalidIncludedRows.length ? (
            <Text style={[styles.body, { color: colors.destructive }]}>
              {invalidIncludedRows.length} selected row(s) need a valid date, amount, and description.
            </Text>
          ) : null}
          {savedCount === null ? (
            <ActionButton
              label={`Save ${includedCount} transaction${includedCount === 1 ? '' : 's'}`}
              icon="check"
              onPress={commitImport}
              testID="confirm-statement-import"
            />
          ) : (
            <Panel style={[styles.successPanel, { backgroundColor: colors.secondary }]}>
              <Feather name="check-circle" size={20} color={colors.positive} />
              <Text style={[styles.panelTitle, { color: colors.foreground }]}>
                {savedCount} transaction{savedCount === 1 ? '' : 's'} saved. You can find them in Activity.
              </Text>
            </Panel>
          )}
        </>
      ) : null}

      {!isLoading && !documents.length && !isExtracting ? (
        <Text style={[styles.footerNote, { color: colors.mutedForeground }]}>
          Imported rows stay in review until you confirm. Possible duplicates are excluded by default.
        </Text>
      ) : null}
    </FinancePage>
  );
}

const styles = StyleSheet.create({
  privacyPanel: { alignItems: 'flex-start', flexDirection: 'row', gap: 11 },
  privacyIcon: {
    alignItems: 'center',
    borderRadius: 12,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  privacyCopy: { flex: 1, gap: 4 },
  privacyTitle: { fontSize: 14, fontWeight: '700' },
  body: { fontSize: 12, lineHeight: 17 },
  alertPanel: { borderWidth: 1 },
  accountOptions: { flexDirection: 'row', gap: 8 },
  uploadPanel: { gap: 12 },
  uploadIntro: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  fileIcon: {
    alignItems: 'center',
    borderRadius: 12,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  uploadCopy: { flex: 1, gap: 3 },
  panelTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  fileRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  fileName: { flex: 1, fontSize: 12 },
  fileSize: { fontSize: 10 },
  uploadActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  progressRow: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  warningPanel: { gap: 8 },
  warningHeading: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  warningText: { fontSize: 12, lineHeight: 18 },
  rawLine: { fontSize: 11, lineHeight: 16 },
  documentPanel: { gap: 8 },
  documentHeading: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  acknowledgeRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 9 },
  successPanel: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  footerNote: { fontSize: 11, lineHeight: 16 },
});
