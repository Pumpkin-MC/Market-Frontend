import 'i18next';
import type enTranslation from '../locales/en.json';
import type enUi from '../locales/ui/en.json';
import type enLegal from '../locales/legal/en.json';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: {
      translation: typeof enTranslation & typeof enUi;
      legal: typeof enLegal;
    };
  }
}
