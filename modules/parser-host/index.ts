import { requireNativeModule } from 'expo';

interface NativeParserHost {
  /** Diagnostics only: parser bundle hash and banks enabled in this build. */
  getInfo(): Promise<{ bundleHash: string; enabledBankIds: string[]; demoBuild: boolean }>;
}

export const ParserHost = requireNativeModule<NativeParserHost>('InstaShotParserHost');
