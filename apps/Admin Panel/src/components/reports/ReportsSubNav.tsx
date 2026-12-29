import React from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { REPORT_NAV_ITEMS, filterReportNavItems } from './reportNavItems';
import { useReportAccess } from '../../hooks/useReportAccess';

export const ReportsSubNav: React.FC = () => {
  const { t } = useTranslation('nav');
  const access = useReportAccess();
  const links = filterReportNavItems(REPORT_NAV_ITEMS, access.hasScope);

  return (
    <nav
      className="sticky top-0 z-10 -mx-4 px-4 py-2 border-b border-slate-200/80 bg-[#f7f9fb]/95 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
      aria-label={t('items.reports')}
    >
      <div className="flex flex-wrap gap-1.5">
        {links.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/reports'}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500/50 ${
                  isActive
                    ? 'bg-navy-800 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`
              }
            >
              <Icon className="w-3.5 h-3.5" aria-hidden />
              <span>{t(item.shortLabelKey ?? item.labelKey)}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};
