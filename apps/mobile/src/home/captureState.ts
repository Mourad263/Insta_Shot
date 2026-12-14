import type { AccountInfo, DiscoveredAccount } from '@instashot/ledger';
import type { CaptureStatus } from '@instashot/sms-capture';

export type CaptureState =
  | 'unavailable' // keys or ledger cannot be used on this device right now
  | 'ios_automation' // iOS: capture depends on a Shortcuts automation (not built yet, F08)
  | 'not_configured' // SMS recording never set up: optional onboarding
  | 'skipped' // the merchant chose "Skip for now"
  | 'permission_denied'
  | 'permission_blocked'
  | 'discovered' // accounts found in incoming transfers, waiting for the merchant's choice
  | 'waiting_first_transfer' // permission granted, no account yet
  | 'paused' // every monitored account is paused
  | 'bank_not_enabled'
  | 'awaiting_first_message'
  | 'active';

export type PermissionOutcome = 'not_requested' | 'denied' | 'blocked';

export interface CaptureInputs {
  platform: 'android' | 'ios' | string;
  status: CaptureStatus;
  accounts: AccountInfo[];
  discovered: DiscoveredAccount[];
  permissionOutcome: PermissionOutcome;
  skipped: boolean;
}

/**
 * The SMS recording state shown on Home, derived only from real permission, key and account state,
 * in the order a merchant resolves them. Never "active" unless automatic recording can happen.
 */
export function captureState({ platform, status, accounts, discovered, permissionOutcome, skipped }: CaptureInputs): CaptureState {
  if (platform === 'ios') return 'ios_automation';
  if (!status.keysReady) return 'unavailable';
  if (status.permission !== 'granted') {
    if (permissionOutcome === 'blocked') return 'permission_blocked';
    if (permissionOutcome === 'denied') return 'permission_denied';
    return skipped ? 'skipped' : 'not_configured';
  }
  const tracked = accounts.filter((a) => a.tracked);
  const active = tracked.filter((a) => !a.paused);
  if (active.length === 0) {
    if (discovered.length > 0) return 'discovered';
    return tracked.length > 0 ? 'paused' : 'waiting_first_transfer';
  }
  if (!status.bankEnabled) return 'bank_not_enabled';
  if (!active.some((a) => a.fingerprintConfirmed)) return 'awaiting_first_message';
  return 'active';
}

export function stateTone(state: CaptureState): 'ok' | 'action' | 'warning' {
  if (state === 'active') return 'ok';
  if (state === 'unavailable' || state === 'bank_not_enabled' || state === 'paused' || state === 'permission_blocked') return 'warning';
  return 'action';
}
