import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Identifier, IdentifierKind } from '@instashot/ledger';
import { normalizeIdentifier, type RulePack } from '@instashot/parser-core';

import { type AccountIconName, AppearancePicker } from '../accounts/AccountAppearance';
import { BANK_RULE_PACKS, bankNameKey, rulePackFor, SYNTHETIC_EXAMPLES } from '../accounts/banks';
import { DirText } from '../components/DirText';
import { localizeDigits } from '../home/format';
import { isolateLtr, START_ALIGN, useLanguage, useTranslation } from '../i18n';
import { type AccountColor, buttons, colors } from '../theme';

export interface NewAccount {
  bankId: string;
  nickname: string;
  identifiers: Identifier[];
  color: AccountColor;
  icon: AccountIconName;
}

type Problem = 'invalid' | 'needIdentifier' | 'duplicate' | 'saveFailed' | null;

/** Validates and normalizes the form with the bank's own identifier rules. */
export function collectIdentifiers(pack: RulePack, accountDigits: string, cards: string[]): Identifier[] | 'invalid' | 'needIdentifier' {
  const entries: [IdentifierKind, string][] = [
    ['account_suffix', accountDigits],
    ...cards.map((c): [IdentifierKind, string] => ['card_suffix', c]),
  ];
  const identifiers: Identifier[] = [];
  for (const [kind, raw] of entries) {
    if (raw.trim() === '') continue;
    const value = normalizeIdentifier(pack, kind, raw);
    if (value === null) return 'invalid';
    if (!identifiers.some((i) => i.kind === kind && i.value === value)) identifiers.push({ kind, value });
  }
  return identifiers.length > 0 ? identifiers : 'needIdentifier';
}

interface Props {
  onSave: (account: NewAccount) => Promise<void>;
  onCancel: () => void;
}

/** Manual account setup: available on every platform; needs no SMS, screenshot or transfer. */
export function AccountSetupScreen({ onSave, onCancel }: Props) {
  const { t } = useTranslation(['setup', 'accounts']);
  const { direction, language } = useLanguage();
  const [bankId, setBankId] = useState(BANK_RULE_PACKS.length === 1 ? BANK_RULE_PACKS[0]?.bankId ?? null : null);
  const [name, setName] = useState('');
  const [accountDigits, setAccountDigits] = useState('');
  const [cards, setCards] = useState<string[]>([]);
  const [color, setColor] = useState<AccountColor>('green');
  const [icon, setIcon] = useState<AccountIconName>('store');
  const [helpOpen, setHelpOpen] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const [saving, setSaving] = useState(false);

  const pack = bankId ? rulePackFor(bankId) : undefined;
  const accountRule = pack?.identifiers.account_suffix;
  const cardRule = pack?.identifiers.card_suffix;
  const lengths = (rule: { lengths: number[] } | undefined) =>
    localizeDigits((rule?.lengths ?? []).join(` ${t('setup:or')} `), language);
  const bankName = bankId ? t(`accounts:${bankNameKey(bankId)}`) : '';
  const example = bankId ? SYNTHETIC_EXAMPLES[bankId] : undefined;
  const textStyle = { textAlign: START_ALIGN, writingDirection: direction };

  const save = async () => {
    if (!pack || !bankId) return;
    const result = collectIdentifiers(pack, accountDigits, cards);
    if (result === 'invalid' || result === 'needIdentifier') {
      setProblem(result);
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const nickname = name.trim() || t('setup:defaultName', { bank: bankName, digits: result[0]?.value ?? '' });
      await onSave({ bankId, nickname, identifiers: result, color, icon });
    } catch (e) {
      setProblem(e instanceof Error && e.message.includes('duplicate_identifier') ? 'duplicate' : 'saveFailed');
    } finally {
      setSaving(false);
    }
  };

  const problemText =
    problem === 'invalid'
      ? t('setup:invalid', { lengths: lengths(accountRule ?? cardRule) })
      : problem === 'needIdentifier'
        ? t('setup:needIdentifier')
        : problem === 'duplicate'
          ? t('setup:duplicate')
          : problem === 'saveFailed'
            ? t('setup:saveFailed')
            : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" testID="account-setup">
      <DirText style={styles.title} accessibilityRole="header">
        {t('setup:title')}
      </DirText>

      <DirText style={styles.label}>{t('setup:bank')}</DirText>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('setup:chooseBank')}>
        {BANK_RULE_PACKS.map((p) => (
          <Pressable
            key={p.bankId}
            testID={`bank-${p.bankId}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: p.bankId === bankId }}
            accessibilityLabel={t(`accounts:${bankNameKey(p.bankId)}`)}
            onPress={() => {
              setBankId(p.bankId);
              setProblem(null);
            }}
            style={[styles.chip, p.bankId === bankId && styles.chipOn]}
          >
            <Text style={[styles.chipText, p.bankId === bankId && styles.chipTextOn]}>{t(`accounts:${bankNameKey(p.bankId)}`)}</Text>
          </Pressable>
        ))}
      </View>

      {pack ? (
        <>
          <DirText style={styles.label}>{t('setup:name')}</DirText>
          <TextInput
            testID="account-name"
            style={[styles.input, textStyle]}
            value={name}
            onChangeText={setName}
            placeholder={t('setup:namePlaceholder')}
            accessibilityLabel={t('setup:name')}
            maxLength={40}
          />

          {accountRule ? (
            <>
              <DirText style={styles.label}>{t('setup:accountDigits')}</DirText>
              <DirText style={styles.hint}>{t('setup:accountDigitsHint', { lengths: lengths(accountRule) })}</DirText>
              <TextInput
                testID="account-digits"
                style={[styles.input, styles.digits]}
                value={accountDigits}
                onChangeText={(text) => {
                  setAccountDigits(text);
                  setProblem(null);
                }}
                keyboardType="number-pad"
                maxLength={Math.max(...accountRule.lengths) + accountRule.separators.length * 4}
                accessibilityLabel={t('setup:digitsInputA11y', { label: t('setup:accountDigits') })}
              />
            </>
          ) : null}

          {example ? (
            <View style={styles.help}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: helpOpen }}
                accessibilityLabel={t('setup:help')}
                onPress={() => setHelpOpen((open) => !open)}
                style={styles.helpToggle}
              >
                <DirText style={styles.helpTitle}>{t('setup:help')}</DirText>
              </Pressable>
              {helpOpen ? (
                <>
                  <DirText style={styles.hint}>{t('setup:helpBody')}</DirText>
                  {/* Synthetic bank message shown as written (Arabic); only the identifier is highlighted. */}
                  <View style={styles.exampleBox}>
                    <Text style={styles.example} testID="help-example">
                      {example.before}
                      <Text style={styles.highlight}>{isolateLtr(example.highlight)}</Text>
                      {example.after}
                    </Text>
                  </View>
                </>
              ) : null}
            </View>
          ) : null}

          {cardRule ? (
            <View style={styles.cards} testID="cards-section">
              <DirText style={styles.label}>{t('setup:cards')}</DirText>
              <DirText style={styles.hint}>{t('setup:cardDigitsHint', { lengths: lengths(cardRule) })}</DirText>
              {cards.map((card, index) => (
                <View key={index} style={styles.cardRow}>
                  <TextInput
                    testID={`card-digits-${index}`}
                    style={[styles.input, styles.digits, styles.flex]}
                    value={card}
                    onChangeText={(text) => {
                      setCards((list) => list.map((c, i) => (i === index ? text : c)));
                      setProblem(null);
                    }}
                    keyboardType="number-pad"
                    maxLength={Math.max(...cardRule.lengths)}
                    accessibilityLabel={t('setup:digitsInputA11y', { label: t('setup:cards') })}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('setup:removeCard')}
                    style={buttons.secondary}
                    onPress={() => setCards((list) => list.filter((_, i) => i !== index))}
                  >
                    <Text style={buttons.secondaryText}>{t('setup:removeCard')}</Text>
                  </Pressable>
                </View>
              ))}
              <Pressable accessibilityRole="button" accessibilityLabel={t('setup:addCard')} style={buttons.secondary} onPress={() => setCards((list) => [...list, ''])}>
                <Text style={buttons.secondaryText}>{t('setup:addCard')}</Text>
              </Pressable>
            </View>
          ) : null}

          <DirText style={styles.label}>{t('setup:appearance')}</DirText>
          <AppearancePicker
            color={color}
            icon={icon}
            onChange={(c, i) => {
              setColor(c);
              setIcon(i);
            }}
          />
        </>
      ) : null}

      {problemText ? (
        <DirText style={styles.error} accessibilityRole="alert">
          {problemText}
        </DirText>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('setup:save')}
        accessibilityState={{ disabled: !pack || saving }}
        style={[buttons.primary, (!pack || saving) && styles.disabled]}
        onPress={() => void save()}
        disabled={!pack || saving}
      >
        <Text style={buttons.primaryText}>{t('setup:save')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('setup:cancel')} style={buttons.text} onPress={onCancel}>
        <Text style={buttons.textLabel}>{t('setup:cancel')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, gap: 10, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  label: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 6 },
  hint: { fontSize: 14, lineHeight: 21, color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, justifyContent: 'center' },
  chipOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: 15, color: colors.text },
  chipTextOn: { color: colors.onPrimary, fontWeight: '700' },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, minHeight: 48, paddingHorizontal: 12, fontSize: 16, color: colors.text },
  // Digits read left to right in both languages and keep leading zeros (stored as strings).
  digits: { fontSize: 22, letterSpacing: 4, textAlign: 'center', writingDirection: 'ltr' },
  help: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 12, gap: 8 },
  helpToggle: { minHeight: 44, justifyContent: 'center' },
  helpTitle: { fontSize: 15, fontWeight: '700', color: colors.primary },
  // Bank SMS are Arabic: the example keeps its own RTL paragraph in both UI languages.
  exampleBox: { direction: 'rtl', backgroundColor: colors.background, padding: 10, borderRadius: 8 },
  example: { fontSize: 15, lineHeight: 24, color: colors.text, textAlign: START_ALIGN, writingDirection: 'rtl' },
  highlight: { backgroundColor: '#FFE08A', fontWeight: '800' },
  cards: { gap: 8 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  error: { color: colors.warning, fontSize: 15 },
  disabled: { opacity: 0.5 },
});
