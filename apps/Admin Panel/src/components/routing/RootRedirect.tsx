import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { firstAccessibleAdminPath } from '../../constants/adminAccess';

export const RootRedirect: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={firstAccessibleAdminPath(user?.adminPageKeys)} replace />;
};
