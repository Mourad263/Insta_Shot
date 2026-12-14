import { readSettingsFile, writeSettingsFile } from './settingsFile';

// SMS recording is optional (spec 003): the merchant may skip it and turn it on later from Home.
const FILE = 'sms-onboarding.json';

export function readSmsOnboardingSkipped(): boolean {
  const parsed = readSettingsFile(FILE);
  return typeof parsed === 'object' && parsed !== null && (parsed as { skipped?: unknown }).skipped === true;
}

export function writeSmsOnboardingSkipped(skipped: boolean): boolean {
  return writeSettingsFile(FILE, { skipped });
}
