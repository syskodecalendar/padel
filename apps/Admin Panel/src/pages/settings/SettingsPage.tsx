import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Building2,
  Globe2,
  BookOpen,
  Bell,
  CheckCircle,
  Settings2,
  RotateCcw,
  CreditCard,
} from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { adminApi } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import type { ClubSettings } from '../../types';

const CURRENCY_OPTIONS: { value: string; label: string }[] = [
  { value: 'BHD', label: 'BHD — Bahraini Dinar' },
  { value: 'SAR', label: 'SAR — Saudi Riyal' },
  { value: 'AED', label: 'AED — UAE Dirham' },
  { value: 'USD', label: 'USD — US Dollar' },
  { value: 'GBP', label: 'GBP — British Pound' },
  { value: 'EUR', label: 'EUR — Euro' },
  { value: 'INR', label: 'INR — Indian Rupee' },
];

const TIMEZONE_OPTIONS: { value: string; label: string }[] = [
  { value: 'Asia/Bahrain', label: 'Asia/Bahrain (GMT+3)' },
  { value: 'Asia/Riyadh', label: 'Asia/Riyadh (GMT+3)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GMT+4)' },
  { value: 'Asia/Kuwait', label: 'Asia/Kuwait (GMT+3)' },
  { value: 'Asia/Qatar', label: 'Asia/Qatar (GMT+3)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'America/New_York', label: 'America/New York (ET)' },
];

const WEBSITE_LANGUAGE_OPTIONS = [
  { value: 'en', labelKey: 'languageEn' },
  { value: 'ar', labelKey: 'languageAr' },
] as const;

const PAYMENT_TOGGLE_ROWS: Array<{
  formKey: keyof ClubSettings;
  labelKey: string;
  descKey: string;
  capabilityId: string;
}> = [
  {
    formKey: 'paymentCashOnArrivalEnabled',
    labelKey: 'paymentCashOnArrival',
    descKey: 'paymentCashOnArrivalDesc',
    capabilityId: 'CASH_ON_ARRIVAL',
  },
  {
    formKey: 'paymentBenefitGatewayEnabled',
    labelKey: 'paymentBenefitGateway',
    descKey: 'paymentBenefitGatewayDesc',
    capabilityId: 'BENEFIT_GATEWAY',
  },
  {
    formKey: 'paymentBenefitPayEnabled',
    labelKey: 'paymentBenefitPay',
    descKey: 'paymentBenefitPayDesc',
    capabilityId: 'BENEFIT_PAY',
  },
  {
    formKey: 'paymentEazyGatewayEnabled',
    labelKey: 'paymentEazyGateway',
    descKey: 'paymentEazyGatewayDesc',
    capabilityId: 'EAZY_GATEWAY',
  },
  {
    formKey: 'paymentApplePayEnabled',
    labelKey: 'paymentApplePay',
    descKey: 'paymentApplePayDesc',
    capabilityId: 'APPLE_PAY',
  },
];

function ToggleRow({
  enabled,
  onToggle,
  label,
  description,
  disabled = false,
  className = '',
}: {
  enabled: boolean;
  onToggle: () => void;
  label: string;
  description: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-gradient-to-br from-slate-50/80 to-white p-4 shadow-sm ring-1 ring-slate-100/80 ${
        disabled ? 'opacity-50' : ''
      } ${className}`}
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-navy-900">{label}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-disabled={disabled}
        disabled={disabled}
        onClick={onToggle}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
          enabled ? 'bg-navy-800' : 'bg-slate-200'
        }`}
      >
        <span
          className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${
            enabled ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

function SettingsSectionCard({
  icon,
  title,
  subtitle,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-100/90 bg-white shadow-card">
      <div
        className="h-1 w-full shrink-0 bg-gradient-to-r from-navy-800/90 via-navy-600/80 to-gold-500/90"
        aria-hidden
      />
      <div className="p-6 sm:p-7">
        <div className="mb-6 flex items-start gap-4">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-navy-800 to-navy-900 text-gold-400 shadow-md ring-1 ring-navy-950/15"
            aria-hidden
          >
            {icon}
          </div>
          <div className="min-w-0 flex-1 border-b border-slate-100 pb-4">
            <h2 className="font-display text-lg font-bold tracking-tight text-navy-900">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">{subtitle}</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

export const SettingsPage: React.FC = () => {
  const { t } = useTranslation(['settings', 'common']);
  const { settings, setSettings } = useAppData();
  const { showToast } = useToast();
  const [form, setForm] = useState<ClubSettings>({ ...settings });
  const [saving, setSaving] = useState(false);
  const [credentialsById, setCredentialsById] = useState<Record<string, boolean>>({
    CASH_ON_ARRIVAL: true,
  });

  useEffect(() => {
    setForm({ ...settings });
  }, [settings]);

  useEffect(() => {
    let cancelled = false;
    adminApi
      .getPaymentCapabilities()
      .then((res) => {
        if (cancelled) return;
        const next: Record<string, boolean> = { CASH_ON_ARRIVAL: true };
        for (const provider of res.providers ?? []) {
          next[provider.id] = provider.credentialsConfigured !== false;
        }
        setCredentialsById(next);
      })
      .catch(() => {
        /* keep defaults — cash always on; online unknown treated as configured to avoid locking admins out */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(settings), [form, settings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await adminApi.updateSettings({
        clubName: form.clubName,
        address: form.address,
        phone: form.phone,
        email: form.email,
        website: form.website,
        websiteLanguage: form.websiteLanguage,
        timezone: form.timezone,
        currencyCode: form.currency,
        leadTimeMinutes: form.bookingLeadTime,
        cancellationCutoffMinutes: form.cancellationHours * 60,
        maxActiveBookingsPerMember: form.maxBookingsPerMember,
        autoConfirmBookings: form.autoConfirm,
        bookingsOpen: form.bookingsOpen,
        paymentCashOnArrivalEnabled: form.paymentCashOnArrivalEnabled,
        paymentBenefitGatewayEnabled: form.paymentBenefitGatewayEnabled,
        paymentBenefitPayEnabled: form.paymentBenefitPayEnabled,
        paymentEazyGatewayEnabled: form.paymentEazyGatewayEnabled,
        paymentApplePayEnabled: form.paymentApplePayEnabled,
        emailNotifications: form.emailNotifications,
        smsNotifications: form.smsNotifications,
        overdueReminders: form.overdueReminders
      });
      setSettings(form);
      showToast({ type: 'success', title: t('toastSaved'), message: t('toastSavedMessage') });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : t('common:pleaseTryAgain');
      showToast({
        type: 'error',
        title: t('toastSaveError'),
        message
      });
    }
    setSaving(false);
  };

  const handleReset = () => {
    setForm({ ...settings });
    showToast({ type: 'info', title: t('common:toast.changesDiscarded'), message: t('common:toast.restoredSettings') });
  };

  const toggle = (key: keyof ClubSettings) => {
    setForm(p => ({ ...p, [key]: !p[key] }));
  };

  const websiteLanguageOptions = useMemo(
    () => WEBSITE_LANGUAGE_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) })),
    [t],
  );

  return (
    <div className="space-y-6">
      {/* Hero — matches Bookings / Members rhythm */}
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
        <div
          className="h-[3px]"
          style={{ background: 'linear-gradient(90deg, #b07d26 0%, #fdc425 50%, transparent 100%)' }}
        />
        <div className="flex flex-col gap-5 px-7 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-5">
            <div className="relative shrink-0">
              <div className="absolute inset-0 rounded-2xl opacity-30 blur-md" style={{ backgroundColor: '#fdc425' }} />
              <div
                className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-yellow-200/60"
                style={{ background: 'linear-gradient(135deg, rgba(253,196,37,0.18) 0%, rgba(176,125,38,0.12) 100%)' }}
              >
                <Settings2 className="h-7 w-7" style={{ color: '#b07d26' }} strokeWidth={2} />
              </div>
            </div>
            <div>
              <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.2em]" style={{ color: '#b07d26' }}>
                {t('eyebrow')}
              </p>
              <h1 className="font-display text-[24px] font-bold leading-none tracking-tight text-navy-900">
                {t('title')}
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
                {t('subtitle')}
              </p>
            </div>
          </div>
          <div className="flex flex-shrink-0 flex-wrap items-center gap-2 sm:justify-end">
            {isDirty && (
              <Button variant="outline" size="sm" icon={<RotateCcw className="h-4 w-4" />} onClick={handleReset}>
                {t('common:discardChanges')}
              </Button>
            )}
            <Button
              variant="gold"
              size="sm"
              loading={saving}
              disabled={!isDirty}
              onClick={handleSave}
              icon={<CheckCircle className="h-4 w-4" strokeWidth={2} />}
            >
              {t('common:saveSettings')}
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <SettingsSectionCard
            icon={<Building2 className="h-5 w-5" strokeWidth={2} />}
            title={t('clubDetails')}
            subtitle={t('clubDetailsSubtitle')}
          >
            <div className="space-y-4">
              <Input
                label={t('clubName')}
                value={form.clubName}
                onChange={e => setForm(p => ({ ...p, clubName: e.target.value }))}
              />
              <Input
                label={t('address')}
                value={form.address}
                onChange={e => setForm(p => ({ ...p, address: e.target.value }))}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label={t('phone')}
                  type="tel"
                  value={form.phone}
                  onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
                />
                <Input
                  label={t('email')}
                  type="email"
                  value={form.email}
                  onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                />
              </div>
              <Input
                label={t('website')}
                type="url"
                value={form.website}
                onChange={e => setForm(p => ({ ...p, website: e.target.value }))}
                placeholder={t('websitePlaceholder')}
              />
              <Select
                label={t('websiteLanguage')}
                value={form.websiteLanguage}
                onChange={e => setForm(p => ({ ...p, websiteLanguage: e.target.value }))}
                options={websiteLanguageOptions}
                hint={t('websiteLanguageHint')}
              />
            </div>
          </SettingsSectionCard>

          <SettingsSectionCard
            icon={<BookOpen className="h-5 w-5" strokeWidth={2} />}
            title={t('bookingRules')}
            subtitle={t('bookingRulesSubtitle')}
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label={t('minLeadTime')}
                  type="number"
                  min={0}
                  value={form.bookingLeadTime}
                  onChange={e => setForm(p => ({ ...p, bookingLeadTime: parseInt(e.target.value, 10) || 0 }))}
                  hint={t('minLeadTimeHint')}
                />
                <Input
                  label={t('maxBookings')}
                  type="number"
                  min={0}
                  value={form.maxBookingsPerMember}
                  onChange={e => setForm(p => ({ ...p, maxBookingsPerMember: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                  hint={t('maxBookingsHint')}
                />
              </div>
              <Input
                label={t('cancellationWindow')}
                type="number"
                min={0}
                value={form.cancellationHours}
                onChange={e => setForm(p => ({ ...p, cancellationHours: parseInt(e.target.value, 10) || 0 }))}
                hint={t('cancellationHint')}
              />
              <ToggleRow
                enabled={form.bookingsOpen}
                onToggle={() => toggle('bookingsOpen')}
                label={t('bookingsOpen')}
                description={t('bookingsOpenDesc')}
              />
              <ToggleRow
                enabled={form.autoConfirm}
                onToggle={() => toggle('autoConfirm')}
                label={t('autoConfirm')}
                description={t('autoConfirmDesc')}
              />
            </div>
          </SettingsSectionCard>

          <SettingsSectionCard
            icon={<CreditCard className="h-5 w-5" strokeWidth={2} />}
            title={t('payments')}
            subtitle={t('paymentsSubtitle')}
          >
            <div className="space-y-3">
              {PAYMENT_TOGGLE_ROWS.map((row) => {
                const configured = credentialsById[row.capabilityId] !== false;
                const enabled = Boolean(form[row.formKey]);
                return (
                  <ToggleRow
                    key={row.formKey}
                    enabled={enabled}
                    onToggle={() => toggle(row.formKey)}
                    label={t(row.labelKey)}
                    description={
                      configured ? t(row.descKey) : `${t(row.descKey)} ${t('paymentNotConfigured')}`
                    }
                    disabled={!configured && row.capabilityId !== 'CASH_ON_ARRIVAL'}
                  />
                );
              })}
            </div>
          </SettingsSectionCard>
        </div>

        <div className="space-y-5">
          <SettingsSectionCard
            icon={<Globe2 className="h-5 w-5" strokeWidth={2} />}
            title={t('regional')}
            subtitle={t('regionalSubtitle')}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label={t('currency')}
                value={form.currency}
                onChange={e => setForm(p => ({ ...p, currency: e.target.value }))}
                options={CURRENCY_OPTIONS}
              />
              <Select
                label={t('timezone')}
                value={form.timezone}
                onChange={e => setForm(p => ({ ...p, timezone: e.target.value }))}
                options={TIMEZONE_OPTIONS}
              />
            </div>
          </SettingsSectionCard>

          <SettingsSectionCard
            icon={<Bell className="h-5 w-5" strokeWidth={2} />}
            title={t('notifications')}
            subtitle={t('notificationsSubtitle')}
          >
            <div className="space-y-3">
              <ToggleRow
                enabled={form.emailNotifications}
                onToggle={() => toggle('emailNotifications')}
                label={t('emailNotifications')}
                description={t('emailNotificationsDesc')}
              />
              <ToggleRow
                enabled={form.smsNotifications}
                onToggle={() => toggle('smsNotifications')}
                label={t('smsNotifications')}
                description={t('smsNotificationsDesc')}
              />
              <ToggleRow
                enabled={form.overdueReminders}
                onToggle={() => toggle('overdueReminders')}
                label={t('overdueReminders')}
                description={t('overdueRemindersDesc')}
              />
            </div>
          </SettingsSectionCard>
        </div>
      </div>

      <div className="flex flex-col-reverse items-stretch justify-end gap-3 rounded-2xl border border-slate-100 bg-gradient-to-br from-navy-50/40 to-white px-5 py-4 shadow-card sm:flex-row sm:items-center sm:px-6">
        <p className="mr-auto text-xs text-slate-500">
          {isDirty ? t('unsavedChanges') : t('allSaved')}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {isDirty && (
            <Button variant="outline" size="sm" icon={<RotateCcw className="h-4 w-4" />} onClick={handleReset}>
              {t('common:discard')}
            </Button>
          )}
          <Button
            variant="gold"
            size="sm"
            loading={saving}
            disabled={!isDirty}
            onClick={handleSave}
            icon={<CheckCircle className="h-4 w-4" strokeWidth={2} />}
          >
            Save settings
          </Button>
        </div>
      </div>
    </div>
  );
};
