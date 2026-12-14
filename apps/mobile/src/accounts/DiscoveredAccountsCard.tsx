import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { DiscoveredAccount } from '@instashot/ledger';

import { DirText } from '../components/DirText';
import { formatCount, formatPiasters } from '../home/format';
import { isolateLtr, useLanguage, useTranslation } from '../i18n';
import { buttons, colors } from '../theme';
import { bankNameKey } from './banks';

const keyOf = (a: DiscoveredAccount) => `${a.bankId}:${a.identifier.kind}:${a.identifier.value}`;

interface Props {
  discovered: DiscoveredAccount[];
  onApprove: (accounts: DiscoveredAccount[]) => void;
  onIgnore: (account: DiscoveredAccount) => void;
}

/** Accounts found in incoming transfers. Nothing is selected until the merchant chooses. */
export function DiscoveredAccountsCard({ discovered, onApprove, onIgnore }: Props) {
  const { t } = useTranslation('accounts');
  const { language } = useLanguage();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const toggle = (key: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const chosen = discovered.filter((a) => selected.has(keyOf(a)));

  return (
    <View style={styles.card} testID="discovered-accounts">
      <DirText style={styles.title} accessibilityRole="header">
        {t('discoveredTitle')}
      </DirText>
      <DirText style={styles.hint}>{t('discoveredHint')}</DirText>
      {discovered.map((account) => {
        const key = keyOf(account);
        const name = t(bankNameKey(account.bankId));
        const isSelected = selected.has(key);
        return (
          <View key={key} style={styles.item}>
            <Pressable
              testID={`discovered-${key}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected }}
              accessibilityLabel={t('selectA11y', { name: `${name} ${t(`kind_${account.identifier.kind}`, { value: account.identifier.value })}` })}
              onPress={() => toggle(key)}
              style={styles.row}
            >
              <View style={[styles.checkbox, isSelected && styles.checkboxOn]} />
              <View style={styles.texts}>
                <DirText style={styles.bank}>{name}</DirText>
                <DirText style={styles.muted}>{t(`kind_${account.identifier.kind}`, { value: isolateLtr(account.identifier.value) })}</DirText>
                <DirText style={styles.muted}>
                  {t('discoveredPending', {
                    count: formatCount(account.pendingCount, language),
                    amount: formatPiasters(account.knownAmountPiasters, language),
                  })}
                </DirText>
              </View>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('ignore')} style={buttons.secondary} onPress={() => onIgnore(account)}>
              <Text style={buttons.secondaryText}>{t('ignore')}</Text>
            </Pressable>
          </View>
        );
      })}
      <DirText style={styles.muted}>{t('ignoreNotice')}</DirText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('confirmSelection')}
        accessibilityState={{ disabled: chosen.length === 0 }}
        disabled={chosen.length === 0}
        style={[buttons.primary, chosen.length === 0 && styles.disabled]}
        onPress={() => {
          onApprove(chosen);
          setSelected(new Set());
        }}
      >
        <Text style={buttons.primaryText}>{t('confirmSelection')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: colors.primary },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  hint: { fontSize: 15, lineHeight: 22, color: colors.text },
  item: { gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.primary },
  checkboxOn: { backgroundColor: colors.primary },
  texts: { flex: 1, gap: 2 },
  bank: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  disabled: { opacity: 0.5 },
});
