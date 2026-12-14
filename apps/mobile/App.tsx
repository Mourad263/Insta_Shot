import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { BackHandler, Linking, PermissionsAndroid, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { type DiscoveredAccount, Ledger } from '@instashot/ledger';

import { AccountsScreen, type AccountError } from './src/accounts/AccountsScreen';
import { AddAccountScreen } from './src/accounts/AddAccountScreen';
import { AppHeader } from './src/components/AppHeader';
import { captureState, type PermissionOutcome } from './src/home/captureState';
import { HomeScreen } from './src/home/HomeScreen';
import { useHomeData } from './src/home/useHomeData';
import { useLanguage } from './src/i18n';
import { readSmsOnboardingSkipped, writeSmsOnboardingSkipped } from './src/settings/smsOnboarding';
import { AccountSetupScreen } from './src/setup/AccountSetupScreen';
import { SmsDisclosure } from './src/setup/SmsDisclosure';
import { colors } from './src/theme';

type Screen = { name: 'home' } | { name: 'accounts' } | { name: 'add_account' } | { name: 'manual' };

/** Where Android back (and the header back button) goes from each screen. */
const PARENT: Record<Screen['name'], Screen | null> = {
  home: null,
  accounts: { name: 'home' },
  add_account: { name: 'accounts' },
  manual: { name: 'add_account' },
};

export default function App() {
  // Layout direction is applied here in JS (native RTL is disabled), so switching language mirrors
  // the layout instantly and keeps all state below: current screen, typed input, open dialog.
  const { direction } = useLanguage();
  const data = useHomeData();
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [disclosureVisible, setDisclosureVisible] = useState(false);
  const [permissionOutcome, setPermissionOutcome] = useState<PermissionOutcome>('not_requested');
  const [skipped, setSkipped] = useState(readSmsOnboardingSkipped);
  const [confirmFailed, setConfirmFailed] = useState(false);
  const [accountError, setAccountError] = useState<AccountError | null>(null);

  const state = data.status
    ? captureState({ platform: Platform.OS, status: data.status, accounts: data.accounts, discovered: data.discovered, permissionOutcome, skipped })
    : null;

  const parent = PARENT[screen.name];
  const goBack = parent ? () => setScreen(parent) : undefined;

  useEffect(() => {
    if (!parent) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setScreen(parent);
      return true;
    });
    return () => subscription.remove();
  }, [parent]);

  const requestPermission = async () => {
    setDisclosureVisible(false);
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS);
    setPermissionOutcome(
      result === PermissionsAndroid.RESULTS.GRANTED ? 'not_requested' : result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied',
    );
    await data.reload();
  };

  const skipCapture = () => {
    setSkipped(true);
    setPermissionOutcome('not_requested');
    writeSmsOnboardingSkipped(true);
  };

  /** Runs one account change; failures show a friendly message instead of technical details. */
  const accountAction = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setAccountError(null);
    } catch (e) {
      setAccountError(e instanceof Error && e.message.includes('duplicate_identifier') ? 'duplicateIdentifier' : 'actionFailed');
    }
    await data.reload();
  };

  const approveDiscovered = (accounts: DiscoveredAccount[]) =>
    void accountAction(async () => {
      for (const a of accounts) await Ledger.approveDiscoveredAccount(a);
    });

  const confirmFirstMessage = async (id: string) => {
    let ok = false;
    try {
      ok = await Ledger.confirmFirstMessage(id);
    } catch {
      ok = false;
    }
    setConfirmFailed(!ok);
    await data.reload();
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom', 'left', 'right']}>
        <StatusBar style="dark" />
        <View style={[styles.root, { direction }]} testID="app-root">
          <AppHeader onBack={goBack} />
          {screen.name === 'manual' ? (
            <AccountSetupScreen
              onCancel={() => setScreen({ name: 'add_account' })}
              onSave={async (account) => {
                await Ledger.createAccount(account);
                setScreen({ name: 'accounts' });
                await data.reload();
              }}
            />
          ) : screen.name === 'add_account' ? (
            <AddAccountScreen onChooseAutomatic={() => setScreen({ name: 'home' })} onChooseManual={() => setScreen({ name: 'manual' })} />
          ) : screen.name === 'accounts' ? (
            <AccountsScreen
              accounts={data.accounts}
              error={accountError}
              onAddAccount={() => setScreen({ name: 'add_account' })}
              onRename={(id, nickname) => void accountAction(() => Ledger.setAccountNickname(id, nickname))}
              onSetPaused={(id, paused) => void accountAction(() => Ledger.setAccountPaused(id, paused))}
              onSetTracked={(id, tracked) => void accountAction(() => Ledger.setAccountTracked(id, tracked))}
              onSetAppearance={(id, color, icon) => void accountAction(() => Ledger.setAccountAppearance(id, color, icon))}
              onAddIdentifier={(id, identifier) => void accountAction(() => Ledger.addIdentifier(id, identifier))}
              onRemoveIdentifier={(id, identifier) => void accountAction(() => Ledger.removeIdentifier(id, identifier))}
            />
          ) : (
            <HomeScreen
              summary={data.summary}
              discovered={data.discovered}
              status={data.status}
              state={state}
              error={data.error}
              refreshing={data.refreshing}
              confirmFailed={confirmFailed}
              onRefresh={() => void data.reload()}
              onRetry={() => void data.reload()}
              onEnableCapture={() => setDisclosureVisible(true)}
              onSkipCapture={skipCapture}
              onOpenSettings={() => void Linking.openSettings()}
              onAddManually={() => setScreen({ name: 'add_account' })}
              onManageAccounts={() => setScreen({ name: 'accounts' })}
              onApproveDiscovered={approveDiscovered}
              onIgnoreDiscovered={(a) => void accountAction(() => Ledger.ignoreDiscoveredAccount(a))}
              onConfirmFirstMessage={(id) => void confirmFirstMessage(id)}
            />
          )}
          <SmsDisclosure visible={disclosureVisible} onAccept={() => void requestPermission()} onDecline={() => setDisclosureVisible(false)} />
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
});
