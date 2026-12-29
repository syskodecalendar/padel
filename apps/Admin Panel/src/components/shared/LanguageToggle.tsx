import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';

interface LanguageToggleProps {
  className?: string;
}

export function LanguageToggle({ className = '' }: LanguageToggleProps) {
  const { t } = useTranslation('common');
  const current = i18n.language?.split('-')[0] ?? 'en';

  function setLocale(locale: string) {
    void i18n.changeLanguage(locale);
  }

  return (
    <div
      className={`inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${className}`}
      role="group"
      aria-label={t('language')}
    >
      <button
        type="button"
        onClick={() => setLocale('en')}
        className={`rounded-full px-2.5 py-1.5 transition-colors sm:px-3 ${
          current === 'en'
            ? 'bg-navy-800 text-white'
            : 'text-slate-500 hover:text-navy-900'
        }`}
        aria-pressed={current === 'en'}
      >
        {t('english')}
      </button>
      <button
        type="button"
        onClick={() => setLocale('ar')}
        className={`rounded-full px-2.5 py-1.5 transition-colors sm:px-3 ${
          current === 'ar'
            ? 'bg-navy-800 text-white'
            : 'text-slate-500 hover:text-navy-900'
        }`}
        aria-pressed={current === 'ar'}
      >
        {t('arabic')}
      </button>
    </div>
  );
}

export default LanguageToggle;
