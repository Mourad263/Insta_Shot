import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CaptureStatus } from '@instashot/sms-capture';

import { DirText } from '../components/DirText';
import { useLanguage, useTranslation } from '../i18n';
import { buttons, colors } from '../theme';
import { type CaptureState, stateTone } from './captureState';
import { formatCount } from './format';

export interface CaptureActions {
  onEnableCapture: () => void;
  onSkipCapture: () => void;
  onOpenSettings: () => void;
  onAddManually: () => void;
  onManageAccounts: () => void;
}

interface Props extends CaptureActions {
  state: CaptureState;
  status: CaptureStatus;
}

type Action = { label: string; onPress: () => void; primary?: boolean };

export function CaptureStatusCard({ state, status, ...on }: Props) {
  const { t } = useTranslation('capture');
  const { language } = useLanguage();

  const actions: Action[] = (() => {
    switch (state) {
      case 'not_configured':
        return [{ label: t('enable'), onPress: on.onEnableCapture, primary: true }, { label: t('skip'), onPress: on.onSkipCapture }];
      case 'skipped':
        return [{ label: t('enable'), onPress: on.onEnableCapture, primary: true }];
      case 'permission_denied':
        return [{ label: t('tryAgain'), onPress: on.onEnableCapture, primary: true }, { label: t('skip'), onPress: on.onSkipCapture }];
      case 'permission_blocked':
        return [{ label: t('openSettings'), onPress: on.onOpenSettings, primary: true }];
      case 'waiting_first_transfer':
        return [{ label: t('addManually'), onPress: on.onAddManually }];
      case 'paused':
      case 'bank_not_enabled':
      case 'awaiting_first_message':
      case 'active':
        return [{ label: t('manageAccounts'), onPress: on.onManageAccounts }];
      default:
        return [];
    }
  })();

  const title =
    state === 'not_configured' ? t('state_not_configured_title') : state === 'waiting_first_transfer' ? t('state_waiting_first_transfer_title') : t('title');

  return (
    <View style={styles.card} testID={`capture-${state}`}>
      <View style={styles.header}>
        <View style={[styles.dot, { backgroundColor: colors[stateTone(state)] }]} />
        <DirText style={styles.title} accessibilityRole="header">
          {title}
        </DirText>
        {status.demoBuild ? <Text style={styles.badge}>{t('demoBuild')}</Text> : null}
      </View>
      <DirText style={styles.body}>{t(`state_${state}`)}</DirText>
      {state === 'not_configured' ? <DirText style={styles.note}>{t('privacy')}</DirText> : null}
      {status.pendingInbox > 0 ? (
        <DirText style={styles.note}>{t('pendingInbox', { count: formatCount(status.pendingInbox, language) })}</DirText>
      ) : null}
      {status.securityLevel === 'software' ? <DirText style={styles.note}>{t('softwareKeysNotice')}</DirText> : null}
      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((action) => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              style={action.primary ? buttons.primary : buttons.secondary}
              onPress={action.onPress}
            >
              <Text style={action.primary ? buttons.primaryText : buttons.secondaryText}>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: colors.border },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, flex: 1 },
  badge: { fontSize: 12, color: colors.muted, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  body: { fontSize: 16, lineHeight: 24, color: colors.text },
  note: { fontSize: 14, color: colors.muted },
  actions: { gap: 8, marginTop: 4 },
});
