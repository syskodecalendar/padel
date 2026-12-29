import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { AppShell } from '../layout/AppShell';
import { NotFoundPage } from '../../pages/NotFoundPage';

export const CatchAllRoute: React.FC = () => {
  const { isAuthenticated } = useAuth();

  if (isAuthenticated) {
    return (
      <AppShell>
        <NotFoundPage variant="embedded" />
      </AppShell>
    );
  }

  return <NotFoundPage variant="fullscreen" />;
};
