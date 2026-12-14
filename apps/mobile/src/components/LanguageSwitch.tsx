import { Pressable, StyleSheet, Text } from 'react-native';

import { toggleLanguage, useLanguage, useTranslation } from '../i18n';
import { colors } from '../theme';
import { GlobeIcon } from './GlobeIcon';

/**
 * Reusable one-tap language switch. Shows the language a tap switches TO: "EN" while Arabic is
 * active, "عربي" while English is active. Only the display language changes: no ledger, key or
 * capture code is touched (constitution XI).
 */
export function LanguageSwitch() {
  const { t } = useTranslation('common');
  const { language } = useLanguage();
  return (
    <Pressable
      testID="language-switch"
      accessibilityRole="button"
      accessibilityLabel={t('switchLanguageA11y')}
      accessibilityLanguage={language}
      hitSlop={8}
      onPress={() => toggleLanguage()}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <GlobeIcon color={colors.primary} />
      <Text style={styles.label}>{t('switchLanguageLabel')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 48×48 minimum touch target (Android and iOS accessibility guidance).
  button: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.6 },
  label: { fontSize: 16, fontWeight: '700', color: colors.primary },
});
