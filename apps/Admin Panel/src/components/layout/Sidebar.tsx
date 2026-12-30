import React, { useMemo, useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard, CalendarDays, ClipboardList, Grid3x3,
  Users, Banknote, Dumbbell, Shield,
  TrendingUp, Bell, CircleUser,
  LogOut, X, ChevronRight, ChevronDown, Handshake,
  BadgePercent,
  Globe,
  Trophy, Gift, MessageSquare,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { ADMIN_PAGE_DEFS, hasAdminPageAccess } from '../../constants/adminAccess';
import { REPORT_NAV_ITEMS, filterReportNavItems } from '../reports/reportNavItems';
import { useReportAccess } from '../../hooks/useReportAccess';

const BRAND_LOGO_SRC = `${import.meta.env.BASE_URL}Logo-nobg.png`;

interface NavItem {
  labelKey: string;
  icon: React.ReactNode;
  path: string;
}

interface NavGroup {
  titleKey: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    titleKey: 'groups.overview',
    items: [
      { labelKey: 'items.dashboard', icon: <LayoutDashboard className="w-[18px] h-[18px]" />, path: '/dashboard' },
      { labelKey: 'items.courts', icon: <Grid3x3 className="w-[18px] h-[18px]" />, path: '/courts' },
      { labelKey: 'items.schedule', icon: <CalendarDays className="w-[18px] h-[18px]" />, path: '/schedule' },
    ],
  },
  {
    titleKey: 'groups.operations',
    items: [
      { labelKey: 'items.bookings', icon: <ClipboardList className="w-[18px] h-[18px]" />, path: '/bookings' },
      { labelKey: 'items.tournaments', icon: <Trophy className="w-[18px] h-[18px]" />, path: '/tournaments' },
    ],
  },
  {
    titleKey: 'groups.people',
    items: [
      { labelKey: 'items.userManagement', icon: <Users className="w-[18px] h-[18px]" />, path: '/members' },
      { labelKey: 'items.adminManagement', icon: <Shield className="w-[18px] h-[18px]" />, path: '/admin-management' },
    ],
  },
  {
    titleKey: 'groups.commerce',
    items: [
      { labelKey: 'items.payments', icon: <Banknote className="w-[18px] h-[18px]" />, path: '/payments' },
      { labelKey: 'items.addonsEquipment', icon: <Dumbbell className="w-[18px] h-[18px]" />, path: '/equipment' },
    ],
  },
  {
    titleKey: 'groups.growth',
    items: [
      { labelKey: 'items.partnerEnquiries', icon: <Handshake className="w-[18px] h-[18px]" />, path: '/partner-enquiry' },
      { labelKey: 'items.offerManagement', icon: <BadgePercent className="w-[18px] h-[18px]" />, path: '/offer-management' },
      { labelKey: 'items.loyalty', icon: <Gift className="w-[18px] h-[18px]" />, path: '/loyalty' },
      { labelKey: 'items.feedback', icon: <MessageSquare className="w-[18px] h-[18px]" />, path: '/feedback' },
      { labelKey: 'items.websiteContent', icon: <Globe className="w-[18px] h-[18px]" />, path: '/website/about-facilities' },
    ],
  },
  {
    titleKey: 'groups.insights',
    items: [],
  },
  {
    titleKey: 'groups.system',
    items: [
      { labelKey: 'items.notifications', icon: <Bell className="w-[18px] h-[18px]" />, path: '/notifications' },
      { labelKey: 'items.account', icon: <CircleUser className="w-[18px] h-[18px]" />, path: '/account' },
    ],
  },
];

/** Groups that get a thin divider above them */
const DIVIDER_BEFORE = new Set(['groups.commerce', 'groups.growth', 'groups.system']);

interface SidebarProps {
  mobileOpen: boolean;
  onMobileClose: () => void;
}

function userInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function ReportsNavGroup({
  onMobileClose,
  reportsExpanded,
  setReportsExpanded,
}: {
  onMobileClose: () => void;
  reportsExpanded: boolean;
  setReportsExpanded: (v: boolean) => void;
}) {
  const { t } = useTranslation('nav');
  const access = useReportAccess();
  const location = useLocation();
  const reportLinks = filterReportNavItems(REPORT_NAV_ITEMS, access.hasScope);
  const anyChildActive = reportLinks.some(
    (l) => l.path === '/reports'
      ? location.pathname === '/reports'
      : location.pathname.startsWith(l.path),
  );

  if (!access.hub) return null;

  return (
    <div className="space-y-0.5">
      <button
        type="button"
        onClick={() => setReportsExpanded(!reportsExpanded)}
        className={`group sidebar-link w-full text-start ${anyChildActive ? 'sidebar-link-active' : 'sidebar-link-inactive'}`}
      >
        <span className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors">
          <TrendingUp className="w-[18px] h-[18px]" />
        </span>
        <span className="flex-1 text-[13px] font-medium">{t('items.reports')}</span>
        {reportsExpanded ? (
          <ChevronDown className="w-3.5 h-3.5 flex-shrink-0 opacity-70" style={{ color: '#7c839b' }} />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity rtl:rotate-180" style={{ color: '#7c839b' }} />
        )}
      </button>
      {reportsExpanded && (
        <div className="ms-4 ps-3 border-s border-white/10 space-y-0.5">
          {reportLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/reports'}
                onClick={onMobileClose}
                className={({ isActive }) =>
                  `group sidebar-link ${isActive ? 'sidebar-link-active' : 'sidebar-link-inactive'} !py-2`
                }
              >
                <span className="w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0">
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <span className="flex-1 text-[12px] font-medium truncate">
                  {t(item.shortLabelKey ?? item.labelKey)}
                </span>
              </NavLink>
            );
          })}
        </div>
      )}
    </div>
  );
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onMobileClose }) => {
  const { t } = useTranslation(['nav', 'common']);
  const { user, logout } = useAuth();
  const { unreadCount } = useAppData();
  const navigate = useNavigate();
  const location = useLocation();
  const [reportsExpanded, setReportsExpanded] = useState(() =>
    location.pathname.startsWith('/reports'),
  );

  useEffect(() => {
    if (location.pathname.startsWith('/reports')) {
      setReportsExpanded(true);
    }
  }, [location.pathname]);

  const pageKeys = user?.adminPageKeys;
  const reportAccess = useReportAccess();

  const navGroupsFiltered = useMemo(
    () =>
      navGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => {
            const def = ADMIN_PAGE_DEFS.find((d) => d.path === item.path);
            if (!def) return true;
            return hasAdminPageAccess(pageKeys, def.key);
          }),
        }))
        .filter((g) => {
          if (g.titleKey === 'groups.insights') return reportAccess.hub;
          return g.items.length > 0;
        }),
    [pageKeys, reportAccess.hub],
  );

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const content = (
    <div className="flex flex-col h-full" style={{ backgroundColor: '#131b2e' }}>
      <div className="relative flex-shrink-0 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: 'radial-gradient(ellipse 160px 60px at 50% -10%, rgba(253,196,37,0.10) 0%, transparent 70%)' }} />

        <div className="relative px-5 py-5 flex items-center justify-between"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>

          <div className="flex items-center gap-3.5">
            <div className="flex-shrink-0">
              <div className="h-12 w-24 overflow-hidden rounded-none">
                <img
                  src={BRAND_LOGO_SRC}
                  alt={t('common:brand.padelTour')}
                  className="h-full w-full object-contain object-center"
                />
              </div>
            </div>

            <div
              className="h-9 w-px shrink-0 self-center rounded-full"
              style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
              aria-hidden
            />

            <div>
              <p className="font-display text-[18px] font-bold leading-none tracking-tight">
                <span style={{ color: '#fdc425' }}>Padel</span>{' '}
                <span className="text-white">Tour</span>
              </p>
              <p className="text-[11px] mt-1 leading-none font-medium tracking-wide"
                style={{ color: '#7c839b' }}>
                {t('common:brand.adminPanel')}
              </p>
            </div>
          </div>

          <button
            className="lg:hidden rounded-lg p-1.5 transition-colors"
            style={{ color: '#7c839b', backgroundColor: 'rgba(255,255,255,0.05)' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'; }}
            onMouseLeave={e => { e.currentTarget.style.color = '#7c839b'; e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'; }}
            onClick={onMobileClose}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-0.5">
        {navGroupsFiltered.map((group, gi) => (
          <React.Fragment key={group.titleKey}>
            {DIVIDER_BEFORE.has(group.titleKey) && gi > 0 && (
              <div className="my-2 mx-2" style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.07)' }} />
            )}
            {group.titleKey === 'groups.insights' && (
              <ReportsNavGroup
                onMobileClose={onMobileClose}
                reportsExpanded={reportsExpanded}
                setReportsExpanded={setReportsExpanded}
              />
            )}
            {group.items.map(item => (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={onMobileClose}
                className={({ isActive }) =>
                  `group sidebar-link ${isActive ? 'sidebar-link-active' : 'sidebar-link-inactive'} relative`
                }
              >
                <span className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors">
                  {item.icon}
                </span>

                <span className="flex-1 text-[13px] font-medium">{t(item.labelKey)}</span>

                {item.path === '/notifications' && unreadCount > 0 ? (
                  <span className="text-[11px] font-bold rounded-full w-5 h-5 flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: '#fdc425', color: '#131b2e' }}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity rtl:rotate-180"
                    style={{ color: '#7c839b' }} />
                )}
              </NavLink>
            ))}
          </React.Fragment>
        ))}
      </nav>

      <div className="px-3 pb-4 pt-2 flex-shrink-0"
        style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
        <div className="flex items-center gap-3 px-3 py-3 rounded-xl cursor-default"
          style={{ backgroundColor: 'rgba(255,255,255,0.05)' }}>

          {user?.avatar ? (
            <img
              src={user.avatar}
              alt=""
              className="w-9 h-9 rounded-full object-cover flex-shrink-0 ring-2 ring-white/10"
            />
          ) : (
            <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-sm"
              style={{ backgroundColor: 'rgba(253,196,37,0.15)', color: '#fdc425' }}>
              {user?.name ? userInitials(user.name) : 'A'}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-white truncate leading-none">{user?.name}</p>
            <p className="text-[11px] mt-0.5 truncate leading-none" style={{ color: '#7c839b' }}>
              {user?.role}
            </p>
          </div>

          <button
            onClick={handleLogout}
            title={t('signOutTitle')}
            className="rounded-lg p-1.5 transition-colors flex-shrink-0"
            style={{ color: '#7c839b' }}
            onMouseEnter={e => (e.currentTarget.style.color = '#ffffff')}
            onMouseLeave={e => (e.currentTarget.style.color = '#7c839b')}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex w-[280px] flex-col flex-shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0,0,0,0.55)' }}
            onClick={onMobileClose} />
          <aside className="relative w-[280px] flex flex-col flex-shrink-0 h-screen max-w-[85vw]">
            {content}
          </aside>
        </div>
      )}
    </>
  );
};

export const MobileMenuButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
    onClick={onClick}
  >
    <X className="w-5 h-5" />
  </button>
);
