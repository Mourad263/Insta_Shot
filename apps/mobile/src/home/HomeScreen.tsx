import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { DiscoveredAccount, HomeSummary, LedgerTxn, ReviewItem } from '@instashot/ledger';
import type { CaptureStatus } from '@instashot/sms-capture';

import { DiscoveredAccountsCard } from '../accounts/DiscoveredAccountsCard';
import { DirText } from '../components/DirText';
import { isolate, isolateLtr, useLanguage, useTranslation } from '../i18n';
import { colors } from '../theme';
import { type CaptureActions, CaptureStatusCard } from './CaptureStatusCard';
import type { CaptureState } from './captureState';
import { formatCairoDateTime, formatCount, formatPiasters } from './format';

export interface HomeScreenProps extends CaptureActions {
  summary: HomeSummary | null;
  discovered: DiscoveredAccount[];
  status: CaptureStatus | null;
  state: CaptureState | null;
  error: boolean;
  refreshing: boolean;
  /** Shown when the last "I checked it" confirmation did not succeed. */
  confirmFailed?: boolean;
  onRefresh: () => void;
  onRetry: () => void;
  onApproveDiscovered: (accounts: DiscoveredAccount[]) => void;
  onIgnoreDiscovered: (account: DiscoveredAccount) => void;
  onConfirmFirstMessage: (txnId: string) => void;
}

export function HomeScreen(props: HomeScreenProps) {
  const { summary, status, state, error } = props;
  const { t } = useTranslation(['home', 'common', 'review']);
  const { language } = useLanguage();
  const totalText = summary ? formatPiasters(summary.todayTotalPiasters, language) : t('common:loading');
  const countText = summary ? formatCount(summary.todayCount, language) : '';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={props.refreshing} onRefresh={props.onRefresh} />}
      testID="home"
    >
      {error ? (
        <View style={styles.card} testID="ledger-error">
          <DirText style={styles.body} accessibilityRole="alert">
            {t('common:ledgerUnavailable')}
          </DirText>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common:retry')} style={styles.secondaryButton} onPress={props.onRetry}>
            <Text style={styles.secondaryButtonText}>{t('common:retry')}</Text>
          </Pressable>
        </View>
      ) : null}

      <View
        style={styles.totalCard}
        testID="today-total"
        accessible
        accessibilityLabel={summary ? t('home:todayTotalA11y', { amount: totalText, count: countText }) : t('common:loading')}
      >
        <DirText style={styles.totalLabel}>{t('home:todayIncomingTotal')}</DirText>
        <DirText style={styles.totalAmount} testID="today-total-amount" adjustsFontSizeToFit numberOfLines={1}>
          {totalText}
        </DirText>
        {summary ? <DirText style={styles.totalCount}>{t('home:transfersCount', { count: countText })}</DirText> : null}
      </View>

      {status && state ? (
        <CaptureStatusCard
          state={state}
          status={status}
          onEnableCapture={props.onEnableCapture}
          onSkipCapture={props.onSkipCapture}
          onOpenSettings={props.onOpenSettings}
          onAddManually={props.onAddManually}
          onManageAccounts={props.onManageAccounts}
        />
      ) : null}

      {props.discovered.length > 0 ? (
        <DiscoveredAccountsCard discovered={props.discovered} onApprove={props.onApproveDiscovered} onIgnore={props.onIgnoreDiscovered} />
      ) : null}

      {summary && summary.review.count > 0 ? (
        <View style={[styles.card, styles.reviewCard]} testID="review">
          <DirText style={styles.sectionTitle} accessibilityRole="header">
            {t('review:title', { count: formatCount(summary.review.count, language) })}
          </DirText>
          {summary.review.knownAmountPiasters > 0 ? (
            <DirText style={styles.muted}>
              {t('review:knownAmount', { amount: formatPiasters(summary.review.knownAmountPiasters, language) })}
            </DirText>
          ) : null}
          {props.confirmFailed ? (
            <DirText style={styles.error} accessibilityRole="alert">
              {t('review:confirmFailed')}
            </DirText>
          ) : null}
          {summary.review.items.map((item) => (
            <ReviewRow key={item.id} item={item} onConfirm={props.onConfirmFirstMessage} />
          ))}
        </View>
      ) : null}

      <DirText style={styles.sectionTitle} accessibilityRole="header">
        {t('home:latestTransfers')}
      </DirText>
      {summary && summary.latest.length === 0 ? (
        <View style={styles.card} testID="empty-transfers">
          <DirText style={styles.body}>{t('home:emptyTransfers')}</DirText>
        </View>
      ) : null}
      {summary?.latest.map((txn) => <TransferRow key={txn.id} txn={txn} />)}
    </ScrollView>
  );
}

function TransferRow({ txn }: { txn: LedgerTxn }) {
  const { t } = useTranslation('home');
  const { language } = useLanguage();
  const amount = txn.amountPiasters !== null ? formatPiasters(txn.amountPiasters, language) : '';
  const when = formatCairoDateTime(txn.occurredAt, language);
  // Bank-provided values are shown exactly as received, isolated for bidi (never translated or re-digited).
  const from = txn.counterpartyName ? t('from', { name: isolate(txn.counterpartyName) }) : null;
  const account = txn.destinationId
    ? t(txn.destinationKind === 'card_suffix' ? 'card' : 'account', { value: isolateLtr(txn.destinationId) })
    : null;
  const trust = txn.trust === 'user_verified' ? t('trustUserVerified') : t('trustBankSms');
  return (
    <View
      style={styles.row}
      testID="transfer-row"
      accessible
      accessibilityLabel={[t('transferA11y', { amount, when }), from, account, trust].filter(Boolean).join('، ')}
    >
      <View style={styles.rowMain}>
        <DirText style={styles.rowAmount}>{amount}</DirText>
        {from ? <DirText style={styles.body}>{from}</DirText> : null}
        <DirText style={styles.muted}>{account ? t('whenAndAccount', { when, account }) : when}</DirText>
      </View>
      <Text style={styles.trust}>{trust}</Text>
    </View>
  );
}

const REASONS = [
  'fingerprint_unconfirmed',
  'unexpected_structure',
  'multiple_messages',
  'invalid_reference',
  'unregistered_destination',
  'bank_not_enabled',
  'conflicting_reference',
] as const;
type Reason = (typeof REASONS)[number];

function ReviewRow({ item, onConfirm }: { item: ReviewItem; onConfirm: (id: string) => void }) {
  const { t } = useTranslation('review');
  const { language } = useLanguage();
  const reason = (signal: string) =>
    (REASONS as readonly string[]).includes(signal) ? t(`reason_${signal as Reason}`) : t('reason_unknown');
  return (
    <View style={styles.reviewRow} testID="review-row">
      <DirText style={styles.rowAmount}>{item.amountPiasters !== null ? formatPiasters(item.amountPiasters, language) : t('noAmount')}</DirText>
      {item.signals.map((signal) => (
        <DirText key={signal} style={styles.muted}>
          {reason(signal)}
        </DirText>
      ))}
      {item.confirmable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('confirmFirstMessage')}
          style={styles.secondaryButton}
          onPress={() => onConfirm(item.id)}
        >
          <Text style={styles.secondaryButtonText}>{t('confirmFirstMessage')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingTop: 4, gap: 12, paddingBottom: 32 },
  totalCard: { backgroundColor: colors.primary, borderRadius: 20, padding: 20, gap: 4 },
  totalLabel: { color: colors.onPrimary, fontSize: 16, opacity: 0.9 },
  totalAmount: { color: colors.onPrimary, fontSize: 44, fontWeight: '800' },
  totalCount: { color: colors.onPrimary, fontSize: 15, opacity: 0.9 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: colors.border },
  reviewCard: { backgroundColor: colors.reviewBg },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 4 },
  body: { fontSize: 16, lineHeight: 24, color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  error: { fontSize: 14, color: colors.warning },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 14, padding: 14, gap: 12, borderWidth: 1, borderColor: colors.border },
  rowMain: { flex: 1, gap: 2 },
  rowAmount: { fontSize: 22, fontWeight: '800', color: colors.text },
  trust: { fontSize: 12, color: colors.primary, borderWidth: 1, borderColor: colors.primary, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  reviewRow: { gap: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border },
  secondaryButton: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', borderWidth: 1, borderColor: colors.primary, borderRadius: 12, paddingHorizontal: 16, marginTop: 4 },
  secondaryButtonText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
});
