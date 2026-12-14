import { requireNativeModule } from 'expo';

interface NativeSecureKeys {
  getSecurityLevel(): Promise<'hardware' | 'software' | 'unknown'>;
}

export const SecureKeys = requireNativeModule<NativeSecureKeys>('InstaShotSecureKeys');
