import errors from './en/errors.json' with { type: 'json' };
import telegram from './en/telegram.json' with { type: 'json' };
import validation from './en/validation.json' with { type: 'json' };

export interface Translations {
  errors: typeof errors;
  telegram: typeof telegram;
  validation: typeof validation;
}

declare module '@nestjs/i18n' {
  interface I18nTypes {
    translations: Translations;
  }
}
