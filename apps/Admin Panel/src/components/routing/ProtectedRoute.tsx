import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, ADMIN_POST_LOGOUT_REASON_KEY } from '../../context/AuthContext';
import { AppShell } from '../layout/AppShell';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { isAuthenticated, user, logout } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    if (user.role !== 'CLUB_ADMIN') {
      sessionStorage.setItem(ADMIN_POST_LOGOUT_REASON_KEY, 'admin_only');
      void logout();
      return;
    }
    if (user.adminAccountStatus === 'INACTIVE') {
      sessionStorage.setItem(ADMIN_POST_LOGOUT_REASON_KEY, 'admin_inactive');
      void logout();
    }
  }, [isAuthenticated, user, logout]);

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (user?.role !== 'CLUB_ADMIN' || user.adminAccountStatus === 'INACTIVE') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Verifying administrator access…
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
};
