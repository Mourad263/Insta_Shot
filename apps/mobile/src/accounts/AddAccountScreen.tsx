import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { DirText } from '../components/DirText';
import { useTranslation } from '../i18n';
import { colors } from '../theme';

interface Props {
  /** Automatic discovery: return Home, where discovered accounts appear when a transfer arrives. */
  onChooseAutomatic: () => void;
  /** Manual setup: available immediately on every platform. */
  onChooseManual: () => void;
}

/** Two ways to add an account: manual setup, or automatic discovery from a future transfer. */
export function AddAccountScreen({ onChooseAutomatic, onChooseManual }: Props) {
  const { t } = useTranslation('accounts');
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} testID="add-account">
      <DirText style={styles.title} accessibilityRole="header">
        {t('howToAdd')}
      </DirText>

      <Pressable accessibilityRole="button" accessibilityLabel={t('manual')} style={styles.option} onPress={onChooseManual}>
        <DirText style={styles.optionTitle}>{t('manual')}</DirText>
        <DirText style={styles.optionHint}>{t('manualHint')}</DirText>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel={t('automatic')} style={styles.option} onPress={onChooseAutomatic}>
        <View style={styles.optionHeader}>
          <DirText style={styles.optionTitle}>{t('automatic')}</DirText>
          <Text style={styles.tag}>{t('recommended')}</Text>
        </View>
        <DirText style={styles.optionHint}>{t('automaticHint')}</DirText>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  option: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: colors.border, minHeight: 48 },
  optionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  optionTitle: { fontSize: 18, fontWeight: '700', color: colors.text, flex: 1 },
  optionHint: { fontSize: 15, lineHeight: 22, color: colors.muted },
  tag: { fontSize: 12, color: colors.onPrimary, backgroundColor: colors.primary, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
});
