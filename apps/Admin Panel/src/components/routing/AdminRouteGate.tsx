import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { firstAccessibleAdminPath, hasAdminPathAccess } from '../../constants/adminAccess';

/** Redirects away from routes the signed-in admin is not permitted to open. */
export const AdminRouteGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const location = useLocation();
  const keys = user?.adminPageKeys;

  if (!hasAdminPathAccess(keys, location.pathname)) {
    return <Navigate to={firstAccessibleAdminPath(keys)} replace />;
  }
  return <>{children}</>;
};
