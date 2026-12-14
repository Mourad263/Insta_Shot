import { Directory, File, Paths } from 'expo-file-system';

// Small local preference files (language, onboarding choices). Synchronous so values are known
// before the first render. Never used for financial data.
const DIRECTORY = 'insta-shot-settings';

/** The parsed JSON, or null when the file is missing or unreadable. */
export function readSettingsFile(name: string): unknown {
  try {
    const file = new File(Paths.document, DIRECTORY, name);
    return file.exists ? (JSON.parse(file.textSync()) as unknown) : null;
  } catch {
    return null;
  }
}

/** Returns false if the file could not be written; callers keep their in-memory value. */
export function writeSettingsFile(name: string, value: unknown): boolean {
  try {
    const directory = new Directory(Paths.document, DIRECTORY);
    if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
    const file = new File(directory, name);
    if (!file.exists) file.create();
    file.writeSync(JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
