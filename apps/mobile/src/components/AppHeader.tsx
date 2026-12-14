import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useLanguage, useTranslation } from '../i18n';
import { colors } from '../theme';
import { DirText } from './DirText';
import { LanguageSwitch } from './LanguageSwitch';

/** App header: back (on sub-screens) and title at the start, language switch at the end. */
export function AppHeader({ onBack }: { onBack?: () => void }) {
  const { t } = useTranslation(['common', 'accounts']);
  const { isRTL } = useLanguage();
  return (
    <View style={styles.header} testID="app-header">
      {onBack ? (
        <Pressable testID="header-back" accessibilityRole="button" accessibilityLabel={t('accounts:back')} hitSlop={8} style={styles.back} onPress={onBack}>
          {/* Directional icon: points to the start edge, so it is mirrored in Arabic. */}
          <Svg width={24} height={24} viewBox="0 0 24 24" style={isRTL ? styles.mirrored : undefined}>
            <Path d="M15 5l-7 7 7 7" stroke={colors.primary} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Pressable>
      ) : null}
      <DirText style={styles.title} accessibilityRole="header">
        {t('common:appName')}
      </DirText>
      <LanguageSwitch />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.background },
  back: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  mirrored: { transform: [{ scaleX: -1 }] },
  title: { fontSize: 22, fontWeight: '800', color: colors.primary, flex: 1 },
});
