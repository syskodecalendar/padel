import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Home, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';

interface NotFoundPageProps {
  variant?: 'fullscreen' | 'embedded';
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({ variant = 'fullscreen' }) => {
  const { t } = useTranslation('notFound');
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const shell =
    variant === 'embedded'
      ? 'py-16 flex flex-col items-center justify-center px-6'
      : 'min-h-screen bg-slate-50 flex flex-col items-center justify-center px-6';

  return (
    <div className={shell}>
      <p className="text-sm font-semibold text-gold-600 tracking-wide uppercase">{t('code')}</p>
      <h1 className="mt-2 text-2xl font-bold text-navy-900 text-center">{t('title')}</h1>
      <p className="mt-2 text-sm text-slate-500 text-center max-w-md">
        {t('description')}
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Button
          variant="primary"
          size="md"
          icon={<Home className="w-4 h-4" />}
          onClick={() => navigate(isAuthenticated ? '/dashboard' : '/login')}
        >
          {isAuthenticated ? t('backToDashboard') : t('signIn')}
        </Button>
        {isAuthenticated && (
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-2 text-sm font-medium text-navy-700 hover:text-navy-900"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            {t('goBack')}
          </button>
        )}
      </div>
    </div>
  );
};
