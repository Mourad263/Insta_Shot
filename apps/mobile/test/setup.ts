// Jest setup: offline, in-memory language store; i18n initialized as the app does at startup.
import { jest } from '@jest/globals';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories must use require
jest.mock('expo-file-system', () => require('./fakeFileSystem'));
// eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories must use require
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// eslint-disable-next-line @typescript-eslint/no-require-imports
require('../src/i18n').initI18n();
