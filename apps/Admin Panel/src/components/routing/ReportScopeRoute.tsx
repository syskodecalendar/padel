import React from 'react';
import { Navigate } from 'react-router-dom';
import { useReportAccess } from '../../hooks/useReportAccess';
import type { ReportScopeKey } from '../../constants/adminAccess';

type Props = {
  scope: ReportScopeKey;
  children: React.ReactNode;
};

export const ReportScopeRoute: React.FC<Props> = ({ scope, children }) => {
  const access = useReportAccess();

  if (!access.hub) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!access.hasScope(scope)) {
    return <Navigate to="/reports" replace />;
  }

  return <>{children}</>;
};
