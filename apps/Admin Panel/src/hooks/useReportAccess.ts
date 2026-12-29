import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  canAccessReportsHub,
  hasReportScope,
  type ReportScopeKey,
} from '../constants/adminAccess';

export function useReportAccess() {
  const { user } = useAuth();

  return useMemo(() => {
    const pageKeys = user?.adminPageKeys;
    const scopes = (user?.adminReportScopes ?? []) as ReportScopeKey[];
    const roleLabel = user?.adminRoleLabel ?? null;

    const hub = canAccessReportsHub(pageKeys);
    const financial = hub && hasReportScope(pageKeys, scopes, roleLabel, 'reports_financial');
    const exportAccess = hub && hasReportScope(pageKeys, scopes, roleLabel, 'reports_export');
    const audit = hub && hasReportScope(pageKeys, scopes, roleLabel, 'reports_audit');

    return {
      hub,
      financial,
      export: exportAccess,
      audit,
      hasScope: (scope: ReportScopeKey) => hasReportScope(pageKeys, scopes, roleLabel, scope),
    };
  }, [user?.adminPageKeys, user?.adminReportScopes, user?.adminRoleLabel]);
}
