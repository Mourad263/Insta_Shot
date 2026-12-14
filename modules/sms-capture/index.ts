import { requireNativeModule } from 'expo';

export interface CaptureStatus {
  permission: 'granted' | 'denied';
  keysReady: boolean;
  securityLevel: 'hardware' | 'software' | 'unknown';
  pendingInbox: number;
  bankEnabled: boolean;
  demoBuild: boolean;
}

interface NativeSmsCapture {
  getStatus(): Promise<CaptureStatus>;
  requestSweep(): Promise<boolean>;
}

const native = requireNativeModule<NativeSmsCapture>('InstaShotSmsCapture');

export const SmsCapture = {
  getStatus: () => native.getStatus(),
  requestSweep: () => native.requestSweep(),
};
