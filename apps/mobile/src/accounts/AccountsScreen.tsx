import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { AccountInfo, Identifier } from '@instashot/ledger';
import { normalizeIdentifier } from '@instashot/parser-core';

import { DirText } from '../components/DirText';
import { formatCount } from '../home/format';
import { isolateLtr, START_ALIGN, useLanguage, useTranslation } from '../i18n';
import { buttons, colors, isAccountColor } from '../theme';
import { AccountBadge, AppearancePicker, isAccountIcon } from './AccountAppearance';
import { bankNameKey, rulePackFor } from './banks';

export interface AccountActions {
  onRename: (accountId: string, nickname: string | null) => void;
  onSetPaused: (accountId: string, paused: boolean) => void;
  onSetTracked: (accountId: string, tracked: boolean) => void;
  onSetAppearance: (accountId: string, color: string, icon: string) => void;
  onAddIdentifier: (accountId: string, identifier: Identifier) => void;
  onRemoveIdentifier: (accountId: string, identifier: Identifier) => void;
}

/** Which account-change failure to show (keys in the accounts namespace). */
export type AccountError = 'actionFailed' | 'duplicateIdentifier';

interface Props extends AccountActions {
  accounts: AccountInfo[];
  error: AccountError | null;
  onAddAccount: () => void;
}

export function AccountsScreen({ accounts, error, onAddAccount, ...actions }: Props) {
  const { t } = useTranslation('accounts');
  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={accounts}
      keyExtractor={(a) => a.id}
      keyboardShouldPersistTaps="handled"
      testID="accounts-screen"
      ListHeaderComponent={
        <View style={styles.header}>
          <DirText style={styles.title} accessibilityRole="header">
            {t('title')}
          </DirText>
          {error ? (
            <DirText style={styles.error} accessibilityRole="alert">
              {t(error)}
            </DirText>
          ) : null}
        </View>
      }
      ListEmptyComponent={<DirText style={styles.muted}>{t('empty')}</DirText>}
      renderItem={({ item }) => <AccountCard account={item} {...actions} />}
      ListFooterComponent={
        <Pressable accessibilityRole="button" accessibilityLabel={t('addAccount')} style={buttons.primary} onPress={onAddAccount}>
          <Text style={buttons.primaryText}>{t('addAccount')}</Text>
        </Pressable>
      }
    />
  );
}

function AccountCard({ account, ...on }: { account: AccountInfo } & AccountActions) {
  const { t } = useTranslation('accounts');
  const { direction, language } = useLanguage();
  const [nickname, setNickname] = useState(account.nickname ?? '');
  const [cardDigits, setCardDigits] = useState('');
  const [color, setColor] = useState(isAccountColor(account.color) ? account.color : 'green');
  const [icon, setIcon] = useState(isAccountIcon(account.icon) ? account.icon : 'store');
  const pack = rulePackFor(account.bankId);
  const supportsCards = pack?.identifiers.card_suffix !== undefined;
  const cardCount = account.identifiers.filter((i) => i.kind === 'card_suffix').length;
  const onlyOne = account.identifiers.length <= 1;
  const status = !account.tracked ? 'status_ignored' : account.paused ? 'status_paused' : 'status_active';
  const bankName = t(bankNameKey(account.bankId));

  const addCard = () => {
    const value = pack ? normalizeIdentifier(pack, 'card_suffix', cardDigits) : null;
    if (value === null) return;
    on.onAddIdentifier(account.id, { kind: 'card_suffix', value });
    setCardDigits('');
  };

  return (
    <View style={styles.card} testID={`account-${account.id}`}>
      <View style={styles.row}>
        <AccountBadge color={account.color} icon={account.icon} />
        <View style={styles.texts}>
          <DirText style={styles.bank}>{account.nickname ?? bankName}</DirText>
          {account.nickname ? <DirText style={styles.muted}>{bankName}</DirText> : null}
          {supportsCards ? <DirText style={styles.muted}>{t('cardCount', { count: formatCount(cardCount, language) })}</DirText> : null}
        </View>
        <Text style={styles.badge}>{t(status)}</Text>
      </View>

      <DirText style={styles.label}>{t('identifiersTitle')}</DirText>
      {account.identifiers.map((identifier) => (
        <View key={`${identifier.kind}:${identifier.value}`} style={styles.identifierRow}>
          <DirText style={styles.identifier}>{t(`kind_${identifier.kind}`, { value: isolateLtr(identifier.value) })}</DirText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('removeIdentifier')} ${identifier.value}`}
            accessibilityState={{ disabled: onlyOne }}
            disabled={onlyOne}
            style={[buttons.secondary, onlyOne && styles.disabled]}
            onPress={() => on.onRemoveIdentifier(account.id, identifier)}
          >
            <Text style={buttons.secondaryText}>{t('removeIdentifier')}</Text>
          </Pressable>
        </View>
      ))}
      {onlyOne ? <DirText style={styles.muted}>{t('lastIdentifierNotice')}</DirText> : null}
      {supportsCards ? (
        <View style={styles.identifierRow}>
          <TextInput
            testID={`add-card-${account.id}`}
            style={[styles.input, styles.flex, styles.digits]}
            value={cardDigits}
            onChangeText={setCardDigits}
            keyboardType="number-pad"
            accessibilityLabel={t('addCardDigits')}
          />
          <Pressable accessibilityRole="button" accessibilityLabel={t('addCardDigits')} style={buttons.secondary} onPress={addCard}>
            <Text style={buttons.secondaryText}>{t('addCardDigits')}</Text>
          </Pressable>
        </View>
      ) : null}

      <DirText style={styles.label}>{t('nickname')}</DirText>
      <TextInput
        testID={`nickname-${account.id}`}
        style={[styles.input, { textAlign: START_ALIGN, writingDirection: direction }]}
        value={nickname}
        onChangeText={setNickname}
        placeholder={t('nicknamePlaceholder')}
        accessibilityLabel={t('nickname')}
        maxLength={40}
        returnKeyType="done"
        onSubmitEditing={() => on.onRename(account.id, nickname.trim() || null)}
      />
      <ActionButton label={t('saveNickname')} onPress={() => on.onRename(account.id, nickname.trim() || null)} />

      <DirText style={styles.label}>{t('color')}</DirText>
      <AppearancePicker
        color={color}
        icon={icon}
        onChange={(c, i) => {
          setColor(c);
          setIcon(i);
        }}
      />
      <ActionButton label={t('saveAppearance')} onPress={() => on.onSetAppearance(account.id, color, icon)} />

      <View style={styles.actions}>
        {!account.tracked ? (
          <ActionButton label={t('monitor')} onPress={() => on.onSetTracked(account.id, true)} />
        ) : account.paused ? (
          <ActionButton label={t('resume')} onPress={() => on.onSetPaused(account.id, false)} />
        ) : (
          <ActionButton label={t('pause')} onPress={() => on.onSetPaused(account.id, true)} />
        )}
      </View>
      {account.paused ? <DirText style={styles.muted}>{t('pausedNotice')}</DirText> : null}
    </View>
  );
}

function ActionButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} style={buttons.secondary} onPress={onPress}>
      <Text style={buttons.secondaryText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  header: { gap: 6 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  texts: { flex: 1, gap: 2 },
  bank: { fontSize: 17, fontWeight: '700', color: colors.text },
  badge: { fontSize: 13, color: colors.primary, borderWidth: 1, borderColor: colors.primary, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  label: { fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 6 },
  identifierRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  identifier: { flex: 1, fontSize: 16, color: colors.text },
  input: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, fontSize: 16, color: colors.text },
  digits: { textAlign: 'center', writingDirection: 'ltr', letterSpacing: 3 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  muted: { fontSize: 14, color: colors.muted },
  error: { fontSize: 15, color: colors.warning },
  disabled: { opacity: 0.5 },
});
