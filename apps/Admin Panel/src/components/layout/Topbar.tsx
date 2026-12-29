import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Search, Bell, ChevronDown, LogOut, User, Settings, Menu } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { hasAdminPathAccess } from '../../constants/adminAccess';
import { adminApi } from '../../api/client';
import { NotificationBellDropdown } from '../notifications/NotificationBellDropdown';
import { applyMarkReadResponse } from '../../utils/notificationState';


interface TopbarProps {
  onMobileMenuOpen: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onMobileMenuOpen }) => {
  const { t } = useTranslation(['nav', 'common']);
  const { user, logout } = useAuth();
  const { unreadCount, notifications, bookings, members, courts, payments, setNotifications, refreshNotifications } = useAppData();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ label: string; route: string; type: string }[]>([]);
  const [showSearch, setShowSearch] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSearch(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfile(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleMarkNotificationRead = async (id: string) => {
    setNotifications((prev) => applyMarkReadResponse(prev, id, {}));
    try {
      const result = await adminApi.markNotificationRead(id);
      setNotifications((prev) => applyMarkReadResponse(prev, id, result));
    } catch {
      void refreshNotifications();
    }
  };

  const toggleNotifications = () => {
    setShowProfile(false);
    setShowNotifications((open) => !open);
  };

  const handleSearch = (q: string) => {
    setSearchQuery(q);
    if (!q.trim()) { setSearchResults([]); setShowSearch(false); return; }
    const ql = q.toLowerCase();
    const results: { label: string; route: string; type: string }[] = [];

    const keys = user?.adminPageKeys;
    const pushIfAllowed = (label: string, route: string, type: string) => {
      if (route && !hasAdminPathAccess(keys, route)) return;
      results.push({ label, route, type });
    };

    members.filter(m => m.fullName.toLowerCase().includes(ql)).slice(0, 3).forEach(m =>
      pushIfAllowed(m.fullName, '/members', t('common:searchTypes.member'))
    );
    courts.filter(c => c.name.toLowerCase().includes(ql)).slice(0, 2).forEach(c =>
      pushIfAllowed(c.name, '/courts', t('common:searchTypes.court'))
    );
    bookings.filter(b => b.bookingId.toLowerCase().includes(ql) || b.memberName.toLowerCase().includes(ql)).slice(0, 2).forEach(b =>
      pushIfAllowed(`${b.bookingId} — ${b.memberName}`, '/bookings', t('common:searchTypes.booking'))
    );
    payments.filter(p => p.paymentId.toLowerCase().includes(ql) || p.customerName.toLowerCase().includes(ql)).slice(0, 2).forEach(p =>
      pushIfAllowed(`${p.paymentId} — ${p.customerName}`, '/payments', t('common:searchTypes.payment'))
    );

    if (results.length === 0) {
      results.push({ label: t('common:noResultsFor', { query: q }), route: '', type: '' });
    }
    setSearchResults(results);
    setShowSearch(true);
  };

  const handleResultClick = (r: { label: string; route: string; type: string }) => {
    if (r.route) navigate(r.route);
    setShowSearch(false);
    setSearchQuery('');
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="h-[72px] bg-white border-b border-slate-100 px-6 flex items-center gap-4 sticky top-0 z-30">
      <button
        className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
        onClick={onMobileMenuOpen}
      >
        <Menu className="w-5 h-5" />
      </button>

      <div className="flex-1 max-w-xs relative" ref={searchRef}>
        <div className="relative">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={searchQuery}
            onChange={e => handleSearch(e.target.value)}
            onFocus={() => searchQuery && setShowSearch(true)}
            placeholder={t('searchPlaceholder')}
            className="w-full ps-9 pe-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-500/30 focus:border-gold-500/70 transition-all"
          />
        </div>
        {showSearch && (
          <div className="absolute top-full start-0 end-0 mt-1 bg-white rounded-xl shadow-modal border border-slate-100 overflow-hidden z-50 min-w-[280px]">
            {searchResults.map((r, i) => (
              <button
                key={i}
                className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-slate-50 transition-colors text-start"
                onClick={() => handleResultClick(r)}
              >
                <span className="text-slate-700 truncate">{r.label}</span>
                {r.type && <span className="text-xs text-slate-400 flex-shrink-0">{r.type}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 ms-auto">
        <div className="relative" ref={notificationsRef}>
          <button
            type="button"
            onClick={toggleNotifications}
            className={`relative rounded-lg p-2 transition-colors ${
              showNotifications ? 'bg-slate-100 text-navy-900' : 'text-slate-500 hover:bg-slate-100'
            }`}
            aria-label={t('notifications')}
            aria-expanded={showNotifications}
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold-500 px-1 text-[10px] font-bold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          {showNotifications && (
            <NotificationBellDropdown
              notifications={notifications}
              unreadCount={unreadCount}
              onMarkRead={(id) => { void handleMarkNotificationRead(id); }}
              onViewAll={() => {
                setShowNotifications(false);
                navigate('/notifications');
              }}
              onViewBookings={() => {
                setShowNotifications(false);
                navigate('/bookings');
              }}
            />
          )}
        </div>

        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setShowProfile(p => !p)}
            className="flex items-center gap-2.5 ps-1.5 pe-3 py-1.5 rounded-xl hover:bg-slate-100 transition-colors"
          >
            {user?.avatar ? (
              <img src={user.avatar} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0 ring-2 ring-slate-100" />
            ) : (
              <div className="w-8 h-8 bg-navy-900 rounded-full flex items-center justify-center flex-shrink-0">
                <span className="text-xs font-bold text-white">{user?.name?.charAt(0) || 'A'}</span>
              </div>
            )}
            <div className="hidden md:flex flex-col items-start leading-none">
              <span className="text-[13px] font-semibold text-navy-900 leading-none">{user?.name}</span>
              <span className="text-[11px] text-slate-400 mt-0.5 leading-none truncate max-w-[120px]">{user?.email}</span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden md:block" />
          </button>
          {showProfile && (
            <div className="absolute end-0 top-full mt-1.5 bg-white rounded-xl shadow-modal border border-slate-100 w-52 overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-sm font-semibold text-navy-900">{user?.name}</p>
                <p className="text-xs text-slate-500">{user?.email}</p>
              </div>
              <button onClick={() => { navigate('/account'); setShowProfile(false); }} className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
                <User className="w-4 h-4 text-slate-400" /> {t('items.account')}
              </button>
              <button onClick={() => { navigate('/settings'); setShowProfile(false); }} className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
                <Settings className="w-4 h-4 text-slate-400" /> {t('items.settings')}
              </button>
              <div className="border-t border-slate-100 mt-1">
                <button onClick={handleLogout} className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors">
                  <LogOut className="w-4 h-4" /> {t('signOut')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
