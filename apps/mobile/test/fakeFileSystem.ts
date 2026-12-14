// In-memory stand-in for expo-file-system's synchronous File/Directory API used by the language
// store. Lets tests simulate restarts, corrupted files and write failures.
const files = new Map<string, string>();
const dirs = new Set<string>();
const failures = { read: false, write: false };

function uriOf(parts: unknown[]): string {
  return parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
}

export class Directory {
  readonly uri: string;
  constructor(...parts: unknown[]) {
    this.uri = uriOf(parts);
  }
  get exists() {
    return dirs.has(this.uri);
  }
  create() {
    dirs.add(this.uri);
  }
}

export class File {
  readonly uri: string;
  constructor(...parts: unknown[]) {
    this.uri = uriOf(parts);
  }
  get exists() {
    return files.has(this.uri);
  }
  create() {
    if (failures.write) throw new Error('disk full');
    files.set(this.uri, '');
  }
  textSync() {
    if (failures.read) throw new Error('io error');
    return files.get(this.uri) ?? '';
  }
  writeSync(content: string) {
    if (failures.write) throw new Error('disk full');
    files.set(this.uri, content);
  }
}

export const Paths = { document: new Directory('document') };

export const fakeFs = {
  files,
  failures,
  reset() {
    files.clear();
    dirs.clear();
    failures.read = false;
    failures.write = false;
  },
  storedLanguageFile(): string | undefined {
    return files.get('document/insta-shot-settings/language.json');
  },
  setStoredLanguageFile(content: string) {
    dirs.add('document/insta-shot-settings');
    files.set('document/insta-shot-settings/language.json', content);
  },
};
