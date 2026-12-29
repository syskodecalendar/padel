import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export type BreadcrumbItem = { label: string; to?: string };

interface PageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumb?: string | BreadcrumbItem[];
  /** Card-style header with accent bar, gradient surface, optional icon */
  elevated?: boolean;
  /** Shown in a rounded tile when `elevated` (e.g. Lucide icon) */
  icon?: React.ReactNode;
}

function BreadcrumbTrail({ breadcrumb }: { breadcrumb: string | BreadcrumbItem[] }) {
  const { t } = useTranslation('common');
  if (typeof breadcrumb === 'string') {
    return (
      <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-slate-400">
        {breadcrumb}
      </p>
    );
  }
  return (
    <nav className="mb-1 flex flex-wrap items-center gap-1 text-xs font-semibold text-slate-400" aria-label={t('breadcrumb')}>
      {breadcrumb.map((item, i) => (
        <React.Fragment key={`${item.label}-${i}`}>
          {i > 0 ? <span className="text-slate-300">/</span> : null}
          {item.to ? (
            <Link to={item.to} className="hover:text-navy-700 transition-colors">
              {item.label}
            </Link>
          ) : (
            <span className="text-slate-500">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

function SubtitleBlock({ subtitle, elevated }: { subtitle: React.ReactNode; elevated: boolean }) {
  if (typeof subtitle === 'string') {
    return (
      <p className={`text-sm leading-relaxed ${elevated ? 'text-slate-600 mt-2' : 'text-slate-500 mt-1'}`}>
        {subtitle}
      </p>
    );
  }
  return (
    <div
      className={`text-sm leading-relaxed flex flex-wrap items-center gap-2 ${elevated ? 'text-slate-600 mt-2' : 'text-slate-500 mt-1'}`}
    >
      {subtitle}
    </div>
  );
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  actions,
  breadcrumb,
  elevated = false,
  icon,
}) => {
  if (elevated) {
    return (
      <div className="relative mb-4 overflow-hidden rounded-2xl border border-slate-100/90 bg-gradient-to-br from-white via-white to-navy-50/40 shadow-card">
        <div
          className="h-1 w-full shrink-0 bg-gradient-to-r from-navy-800 via-navy-600 to-gold-500"
          aria-hidden
        />
        <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-start sm:justify-between sm:p-7">
          <div className="flex min-w-0 gap-4">
            {icon && (
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-navy-800 to-navy-900 text-gold-400 shadow-md ring-1 ring-navy-950/20 sm:h-14 sm:w-14"
                aria-hidden
              >
                {icon}
              </div>
            )}
            <div className="min-w-0">
              {breadcrumb ? <BreadcrumbTrail breadcrumb={breadcrumb} /> : null}
              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-navy-900">
                {title}
              </h1>
              {subtitle != null && subtitle !== '' && (
                <SubtitleBlock subtitle={subtitle} elevated />
              )}
            </div>
          </div>
          {actions && (
            <div className="flex flex-shrink-0 items-center gap-3 sm:ml-4 sm:pt-1">{actions}</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        {breadcrumb ? <BreadcrumbTrail breadcrumb={breadcrumb} /> : null}
        <h1 className="font-display text-xl font-semibold leading-snug tracking-tight text-navy-900 sm:text-2xl">
          {title}
        </h1>
        {subtitle != null && subtitle !== '' && <SubtitleBlock subtitle={subtitle} elevated={false} />}
      </div>
      {actions && (
        <div className="flex w-full flex-shrink-0 flex-wrap items-center gap-3 sm:w-auto sm:justify-end">
          {actions}
        </div>
      )}
    </div>
  );
};
