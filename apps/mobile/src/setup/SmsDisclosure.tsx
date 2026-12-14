import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { DirText } from '../components/DirText';
import { useLanguage, useTranslation } from '../i18n';
import { colors } from '../theme';

/** Prominent disclosure shown before the system SMS permission prompt (Google Play requirement). */
export function SmsDisclosure({ visible, onAccept, onDecline }: { visible: boolean; onAccept: () => void; onDecline: () => void }) {
  const { t } = useTranslation('disclosure');
  const { direction } = useLanguage();
  // A Modal is a separate native root, so it needs the layout direction set again.
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDecline}>
      <View style={[styles.backdrop, { direction }]}>
        <View style={styles.sheet} testID="sms-disclosure">
          <DirText style={styles.title} accessibilityRole="header">
            {t('title')}
          </DirText>
          <DirText style={styles.body}>{t('body')}</DirText>
          <Pressable accessibilityRole="button" accessibilityLabel={t('accept')} style={styles.primary} onPress={onAccept}>
            <Text style={styles.primaryText}>{t('accept')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('decline')} style={styles.secondary} onPress={onDecline}>
            <Text style={styles.secondaryText}>{t('decline')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12 },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  body: { fontSize: 16, lineHeight: 26, color: colors.text },
  primary: { backgroundColor: colors.primary, borderRadius: 12, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  primaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
  secondary: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  secondaryText: { color: colors.muted, fontSize: 16 },
});
