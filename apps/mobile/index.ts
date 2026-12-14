import { registerRootComponent } from 'expo';

import App from './App';
import { initI18n } from './src/i18n';

// Synchronous: reads the stored language (Arabic by default) before the first render, so the first
// frame already has the right language and layout direction.
initI18n();

registerRootComponent(App);
