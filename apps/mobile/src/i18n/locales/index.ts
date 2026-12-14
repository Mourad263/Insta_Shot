import arAccounts from './ar/accounts';
import arCapture from './ar/capture';
import arCommon from './ar/common';
import arDisclosure from './ar/disclosure';
import arHome from './ar/home';
import arReview from './ar/review';
import arSetup from './ar/setup';
import enAccounts from './en/accounts';
import enCapture from './en/capture';
import enCommon from './en/common';
import enDisclosure from './en/disclosure';
import enHome from './en/home';
import enReview from './en/review';
import enSetup from './en/setup';

/** Bundled with the app (offline). Arabic defines the key set; English is typed to match it. */
export const resources = {
  ar: { common: arCommon, home: arHome, capture: arCapture, review: arReview, setup: arSetup, disclosure: arDisclosure, accounts: arAccounts },
  en: { common: enCommon, home: enHome, capture: enCapture, review: enReview, setup: enSetup, disclosure: enDisclosure, accounts: enAccounts },
};

export type Language = keyof typeof resources;
export type Namespace = keyof (typeof resources)['ar'];
export const LANGUAGES = Object.keys(resources) as Language[];
export const NAMESPACES = Object.keys(resources.ar) as Namespace[];
