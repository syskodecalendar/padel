import i18n from '../i18n';
import { intlLocale } from '../i18n/constants';

function localeTag(): string {
  return intlLocale(i18n.language);
}

export const formatCurrency = (amount: number, currency = 'BHD', fractionDigits?: number): string => {
  const digits =
    fractionDigits ??
    (currency === 'BHD' ? 3 : 2);
  return new Intl.NumberFormat(localeTag(), {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
};

export const formatDate = (dateStr: string): string => {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleDateString(localeTag(), { day: '2-digit', month: 'short', year: 'numeric' });
};

export const formatDateTime = (dateStr: string): string => {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleDateString(localeTag(), { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const formatTime = (timeStr: string): string => {
  if (!timeStr) return '-';
  return timeStr;
};

/** "HH:mm" (24h) → localized display */
export const formatTime12h = (timeStr: string): string => {
  if (!timeStr) return '-';
  const parts = timeStr.split(':');
  const hours = Number(parts[0]);
  const minutes = Number(parts[1] ?? 0);
  if (Number.isNaN(hours)) return timeStr;
  const date = new Date();
  date.setHours(hours, Number.isNaN(minutes) ? 0 : minutes, 0, 0);
  return date.toLocaleTimeString(localeTag(), { hour: 'numeric', minute: '2-digit' });
};

export const formatDuration = (hours: number): string => {
  if (!Number.isFinite(hours)) return '-';
  const totalMin = Math.round(hours * 60);
  const isAr = i18n.language?.startsWith('ar');
  return isAr ? `${totalMin} د` : `${totalMin} min`;
};

export const getRelativeTime = (dateStr: string): string => {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);
  const isAr = i18n.language?.startsWith('ar');

  if (diffMins < 1) return isAr ? 'الآن' : 'just now';
  if (diffMins < 60) return isAr ? `منذ ${diffMins} د` : `${diffMins}m ago`;
  if (diffHours < 24) return isAr ? `منذ ${diffHours} س` : `${diffHours}h ago`;
  if (diffDays < 7) return isAr ? `منذ ${diffDays} ي` : `${diffDays}d ago`;
  return formatDate(dateStr);
};

export const slugify = (str: string): string =>
  str.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
