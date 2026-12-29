import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth, ADMIN_POST_LOGOUT_REASON_KEY } from '../../context/AuthContext';
import { firstAccessibleAdminPath } from '../../constants/adminAccess';
import { useToast } from '../../context/ToastContext';
import { adminAuthApi } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';

/** Served from `public/login logo.png` (encode space for reliable loading). */
const LOGIN_LOGO_SRC = `${import.meta.env.BASE_URL}login%20logo.png`;

/** Same hero asset as the member-facing auth panel (indoor padel court at dusk). */
const LOGIN_HERO_IMAGE =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuCThZRUpjEBdUkenDg6hL0kCVr4Fa0Kpk50eTWoN_DAheKdIsg_zGpdUxfYVq75B2OYxKcUgSj0CHihaxwm2Tdn2qyWsubY3pQuIlCIoi8xzD980o4dkMehOXX4UAao0rv7k2R-SrYBrXC5yThDJ7_qU7b_e7PEG944Xjry7BWqpkrYRSiba559BLqltNsvpo6cLCpzGQKDwgYebRN6c9AszGAEpPTW2-CAo4yMeI5mOeg2bUeEe5muAwXuu_-tVmWx9s1rfiHudQg';

/** Last successful sign-in metadata (email only). */
const LOGIN_PREFILL_KEY = 'padel_admin_login_prefill';

function readLoginPrefill(): { email: string; rememberMe: boolean } {
  try {
    const raw = localStorage.getItem(LOGIN_PREFILL_KEY);
    if (!raw) return { email: '', rememberMe: false };
    const p = JSON.parse(raw) as { email?: unknown; rememberMe?: unknown };
    return {
      email: typeof p.email === 'string' ? p.email : '',
      rememberMe: typeof p.rememberMe === 'boolean' ? p.rememberMe : false,
    };
  } catch {
    return { email: '', rememberMe: false };
  }
}

function saveLoginPrefill(emailValue: string, rememberMe: boolean) {
  localStorage.setItem(LOGIN_PREFILL_KEY, JSON.stringify({ email: emailValue, rememberMe }));
}

export const LoginPage: React.FC = () => {
  const { t } = useTranslation(['auth', 'common']);
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const adminOnlyToastShown = useRef(false);

  useEffect(() => {
    const fromStorage = sessionStorage.getItem(ADMIN_POST_LOGOUT_REASON_KEY);
    if (fromStorage === 'admin_only' || fromStorage === 'admin_inactive') {
      sessionStorage.removeItem(ADMIN_POST_LOGOUT_REASON_KEY);
      if (!adminOnlyToastShown.current) {
        adminOnlyToastShown.current = true;
        showToast({
          type: 'warning',
          title: fromStorage === 'admin_inactive' ? t('toastAccountDeactivatedTitle') : t('toastAdminRequiredTitle'),
          message:
            fromStorage === 'admin_inactive'
              ? t('toastAccountDeactivatedMessage')
              : t('toastAdminRequiredMessage'),
        });
      }
      return;
    }
    const reason = (location.state as { reason?: string } | null)?.reason;
    if (reason === 'admin_only' && !adminOnlyToastShown.current) {
      adminOnlyToastShown.current = true;
      showToast({
        type: 'warning',
        title: t('toastAdminRequiredTitle'),
        message: t('toastAdminRequiredMessage'),
      });
    }
  }, [location.state, showToast]);

  const [email, setEmail] = useState(() => readLoginPrefill().email);
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => readLoginPrefill().rememberMe);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email) { setError(t('common:validation.emailRequired')); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError(t('common:validation.emailInvalid')); return; }
    if (!password) { setError(t('common:validation.passwordRequired')); return; }
    if (password.length < 8) { setError(t('common:validation.passwordMin8')); return; }

    setLoading(true);
    const result = await login(email, password, rememberMe);
    setLoading(false);

    if (result.status === 'success') {
      saveLoginPrefill(email.trim(), rememberMe);
      navigate(firstAccessibleAdminPath(result.user.adminPageKeys));
    } else if (result.status === 'not_club_admin') {
      setError(t('errorClubAdminOnly'));
    } else {
      setError(t('errorInvalidCredentials'));
    }
  };

  const openForgotModal = () => {
    setResetEmail(email.trim() || '');
    setForgotOpen(true);
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) {
      showToast({ type: 'warning', title: t('toastEnterEmailTitle'), message: t('toastEnterEmailMessage') });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resetEmail)) {
      showToast({ type: 'warning', title: t('toastCheckEmailTitle'), message: t('toastCheckEmailMessage') });
      return;
    }
    setResetSending(true);
    try {
      await adminAuthApi.forgotPassword(resetEmail.trim());
      setResetSending(false);
      setForgotOpen(false);
      setResetEmail('');
      showToast({
        type: 'success',
        title: t('toastInboxTitle'),
        message: t('toastInboxMessage'),
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : t('common:pleaseTryAgain');
      setResetSending(false);
      showToast({
        type: 'error',
        title: t('toastResetErrorTitle'),
        message,
      });
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col relative overflow-hidden bg-[#131b2e]">
        <div className="absolute inset-0">
          <img
            src={LOGIN_HERO_IMAGE}
            alt={t('heroAlt')}
            className="h-full w-full scale-105 object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-tr from-[#131b2e] via-[#131b2e]/40 to-transparent" />
        </div>

        <div className="relative z-10 flex flex-col h-full px-12 py-10">
          {/* Main copy */}
          <div className="flex-1 flex flex-col justify-center pt-4">
            <h2 className="text-4xl font-bold text-white leading-tight mb-4">
              {t('heroLine1')}<br />
              {t('heroLine2')}<br />
              <span className="text-gold-400">{t('heroHighlight')}</span> {t('heroLine3')}
            </h2>
            <p className="text-white/75 text-base max-w-xs leading-relaxed border-s border-gold-400/80 ps-4">
              {t('heroSubtitle')}
            </p>
          </div>
        </div>
      </div>

      {/* Right panel — centered column + elevated card */}
      <div className="relative flex-1 flex flex-col items-center justify-center min-h-[100dvh] lg:min-h-screen overflow-y-auto bg-gradient-to-b from-slate-50 via-white to-slate-100/90 px-6 py-10 sm:py-12 lg:px-10 lg:py-12">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          <div className="absolute -top-20 right-[-10%] h-72 w-72 rounded-full bg-navy-900/[0.035]" />
          <div className="absolute bottom-[-15%] left-[-8%] h-64 w-64 rounded-full bg-gold-500/[0.07]" />
        </div>

        <div className="relative z-10 w-full max-w-md mx-auto flex flex-col items-center">
          <div className="w-full rounded-2xl border border-slate-100/90 bg-white/95 backdrop-blur-sm shadow-[0_24px_48px_-12px_rgba(19,27,46,0.14)] px-8 pt-10 pb-10 sm:px-10 sm:pt-11 sm:pb-11 ring-1 ring-black/[0.03]">
            {/* Desktop brand — logo only, centered */}
            <div className="hidden lg:flex shrink-0 mb-8 w-full justify-center items-center">
              <img
                src={LOGIN_LOGO_SRC}
                alt="Padel Tour"
                className="h-[122px] xl:h-[152px] w-auto max-w-full object-contain object-center"
              />
            </div>

            {/* Mobile logo */}
            <div className="lg:hidden shrink-0 mb-7 w-full flex justify-center items-center">
              <img
                src={LOGIN_LOGO_SRC}
                alt="Padel Tour"
                className="h-[72px] w-auto max-w-[min(100%,280px)] sm:h-20 sm:max-w-[320px] object-contain object-center"
              />
            </div>

            <div className="mb-8 text-center">
              <h1 className="font-display text-2xl font-bold tracking-tight text-navy-900 sm:text-[1.65rem]">
                {t('welcomeBack')}
              </h1>
              <p className="mt-2 text-sm text-slate-500 leading-relaxed max-w-[280px] mx-auto">
                {t('signInSubtitle')}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <Input
                label={t('emailLabel')}
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder={t('emailPlaceholder')}
                required
                autoComplete="email"
              />

              <Input
                label={t('passwordLabel')}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={t('passwordPlaceholder')}
                required
                autoComplete="current-password"
                rightIcon={
                  <button type="button" onClick={() => setShowPassword(p => !p)} className="hover:text-slate-600">
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />

              <div className="flex items-center justify-between gap-3">
                <label htmlFor="login-remember-me" className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    id="login-remember-me"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={e => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-navy-800 focus:ring-navy-800/20"
                  />
                  <span className="text-sm text-slate-600">{t('rememberMe')}</span>
                </label>
                <button type="button" onClick={openForgotModal} className="text-sm text-navy-700 hover:text-navy-900 font-medium transition-colors shrink-0">
                  {t('forgotPassword')}
                </button>
              </div>

              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                  <p className="text-sm text-red-600">{error}</p>
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={loading}
                className="w-full"
              >
                {t('signIn')}
              </Button>
            </form>
          </div>
        </div>
      </div>

      <Modal
        isOpen={forgotOpen}
        onClose={() => { setForgotOpen(false); setResetEmail(''); }}
        title={t('forgotTitle')}
        subtitle={t('forgotSubtitle')}
        size="sm"
        footer={
          <>
            <Button type="button" variant="ghost" size="md" onClick={() => { setForgotOpen(false); setResetEmail(''); }}>
              {t('common:cancel')}
            </Button>
            <Button type="submit" form="forgot-password-form" variant="primary" size="md" loading={resetSending}>
              {t('sendResetLink')}
            </Button>
          </>
        }
      >
        <form id="forgot-password-form" onSubmit={handleForgotSubmit} className="space-y-4">
          <p className="text-sm text-slate-600">
            {t('forgotBody')}
          </p>
          <Input
            label={t('forgotEmailLabel')}
            type="email"
            value={resetEmail}
            onChange={e => setResetEmail(e.target.value)}
            placeholder={t('forgotEmailPlaceholder')}
            autoComplete="email"
            autoFocus
          />
        </form>
      </Modal>
    </div>
  );
};
