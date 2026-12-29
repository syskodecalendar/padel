import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { firstAccessibleAdminPath } from '../../constants/adminAccess';

interface GuestRouteProps {
  children: React.ReactNode;
}

export const GuestRoute: React.FC<GuestRouteProps> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();

  if (isAuthenticated) {
    return <Navigate to={firstAccessibleAdminPath(user?.adminPageKeys)} replace />;
  }

  return <>{children}</>;
};
