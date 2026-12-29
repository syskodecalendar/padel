import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import type { User } from '../types';
import { adminAuthApi, getFileContentUrl } from '../api/client';

type MeUser = {
  id?: string;
  fullName?: string;
  email?: string;
  role?: string;
  phone?: string | null;
  avatarFileId?: string | null;
  adminAccess?: {
    status?: string;
    pageKeys?: string[] | null;
    roleLabel?: string;
    scopes?: string[] | null;
  } | null;
};

type AuthPayload = { user?: MeUser };

type SessionStorageTarget = 'local' | 'session';

const SESSION_KEY = 'padel_admin_session';
/** Set before server logout when a non-admin session hits the admin app (GuestRoute blocks /login until cleared). */
export const ADMIN_POST_LOGOUT_REASON_KEY = 'padel_admin_post_logout_reason';

function readStoredSession(): { user: User | null; persist: SessionStorageTarget } {
  const tryParse = (raw: string | null): User | null => {
    if (!raw) return null;
    try {
      const stored = JSON.parse(raw) as Partial<User>;
      if (!stored || typeof stored.email !== 'string' || typeof stored.id !== 'string' || typeof stored.name !== 'string') {
        return null;
      }
      return {
        id: stored.id,
        name: stored.name,
        email: stored.email,
        role: stored.role ?? 'CLUB_ADMIN',
        phone: typeof stored.phone === 'string' ? stored.phone : '',
        avatar: typeof stored.avatar === 'string' ? stored.avatar : undefined,
        createdAt: typeof stored.createdAt === 'string' ? stored.createdAt : new Date().toISOString(),
        adminPageKeys: Array.isArray(stored.adminPageKeys) ? stored.adminPageKeys as string[] : stored.adminPageKeys === null ? null : undefined,
        adminRoleLabel: typeof stored.adminRoleLabel === 'string' ? stored.adminRoleLabel : undefined,
        adminAccountStatus: stored.adminAccountStatus === 'INACTIVE' ? 'INACTIVE' : stored.adminAccountStatus === 'ACTIVE' ? 'ACTIVE' : undefined,
        adminReportScopes: stored.adminReportScopes === null ? null : Array.isArray(stored.adminReportScopes) ? stored.adminReportScopes as string[] : undefined,
      };
    } catch {
      return null;
    }
  };

  const fromLocal = tryParse(localStorage.getItem(SESSION_KEY));
  if (fromLocal) return { user: fromLocal, persist: 'local' };

  const fromSession = tryParse(sessionStorage.getItem(SESSION_KEY));
  if (fromSession) return { user: fromSession, persist: 'session' };

  return { user: null, persist: 'local' };
}

function mapMeToUser(apiUser: MeUser): User {
  const access = apiUser.adminAccess;
  let adminPageKeys: string[] | null | undefined;
  let adminAccountStatus: 'ACTIVE' | 'INACTIVE' | null | undefined;
  let adminRoleLabel: string | null | undefined;
  let adminReportScopes: string[] | null | undefined;
  if ((apiUser.role ?? '') === 'CLUB_ADMIN') {
    if (access) {
      adminAccountStatus = access.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
      adminRoleLabel = access.roleLabel ?? null;
      adminPageKeys = access.pageKeys === undefined || access.pageKeys === null ? null : [...access.pageKeys];
      adminReportScopes =
        access.scopes === undefined || access.scopes === null
          ? adminPageKeys === null
            ? null
            : []
          : [...access.scopes];
    } else {
      adminPageKeys = null;
      adminReportScopes = null;
      adminAccountStatus = 'ACTIVE';
      adminRoleLabel = 'Super Admin';
    }
  }
  return {
    id: apiUser.id ?? '',
    name: apiUser.fullName ?? 'Club Admin',
    email: apiUser.email ?? '',
    role: apiUser.role ?? 'CLUB_ADMIN',
    phone: apiUser.phone ?? '',
    avatar: apiUser.avatarFileId ? getFileContentUrl(String(apiUser.avatarFileId)) : undefined,
    createdAt: new Date().toISOString(),
    adminPageKeys,
    adminAccountStatus,
    adminRoleLabel,
    adminReportScopes,
  };
}

export type AdminLoginResult =
  | { status: 'success'; user: User }
  | { status: 'invalid_credentials' }
  | { status: 'not_club_admin' };

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<AdminLoginResult>;
  logout: () => void;
  updateUser: (updates: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = readStoredSession();
  const [user, setUser] = useState<User | null>(initial.user);
  const persistRef = useRef<SessionStorageTarget>(initial.persist);
  const [bootstrapped, setBootstrapped] = useState(false);

  useEffect(() => {
    if (!user) {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      return;
    }
    const json = JSON.stringify(user);
    if (persistRef.current === 'local') {
      localStorage.setItem(SESSION_KEY, json);
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, json);
      localStorage.removeItem(SESSION_KEY);
    }
  }, [user]);

  useEffect(() => {
    let mounted = true;
    adminAuthApi
      .me()
      .then(async (payload: unknown) => {
        const body = payload as AuthPayload;
        if (!mounted || !body?.user) return;
        const apiUser = body.user;
        const role = apiUser.role ?? 'CLUB_ADMIN';
        if (role !== 'CLUB_ADMIN') {
          sessionStorage.setItem(ADMIN_POST_LOGOUT_REASON_KEY, 'admin_only');
          await adminAuthApi.logout().catch(() => undefined);
          if (!mounted) return;
          localStorage.removeItem(SESSION_KEY);
          sessionStorage.removeItem(SESSION_KEY);
          setUser(null);
          return;
        }
        if (apiUser.adminAccess?.status === 'INACTIVE') {
          sessionStorage.setItem(ADMIN_POST_LOGOUT_REASON_KEY, 'admin_inactive');
          await adminAuthApi.logout().catch(() => undefined);
          if (!mounted) return;
          localStorage.removeItem(SESSION_KEY);
          sessionStorage.removeItem(SESSION_KEY);
          setUser(null);
          return;
        }
        setUser(mapMeToUser(apiUser));
      })
      .catch(() => {
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
        setUser(null);
      })
      .finally(() => {
        if (mounted) setBootstrapped(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const login = async (email: string, password: string, rememberMe = false): Promise<AdminLoginResult> => {
    if (!email || password.length < 4) return { status: 'invalid_credentials' };
    try {
      const payload = await adminAuthApi.login(email, password) as AuthPayload;
      persistRef.current = rememberMe ? 'local' : 'session';
      const apiUser = payload?.user;
      if (!apiUser?.id || !apiUser?.email) return { status: 'invalid_credentials' };
      const role = apiUser.role ?? 'CLUB_ADMIN';
      if (role !== 'CLUB_ADMIN') {
        sessionStorage.setItem(ADMIN_POST_LOGOUT_REASON_KEY, 'admin_only');
        await adminAuthApi.logout().catch(() => undefined);
        return { status: 'not_club_admin' };
      }
      const mePayload = (await adminAuthApi.me()) as AuthPayload;
      const meUser = mePayload?.user;
      if (!meUser?.id) return { status: 'invalid_credentials' };
      if (meUser.adminAccess?.status === 'INACTIVE') {
        sessionStorage.setItem(ADMIN_POST_LOGOUT_REASON_KEY, 'admin_inactive');
        await adminAuthApi.logout().catch(() => undefined);
        return { status: 'invalid_credentials' };
      }
      const mapped = mapMeToUser(meUser);
      setUser(mapped);
      return { status: 'success', user: mapped };
    } catch {
      return { status: 'invalid_credentials' };
    }
  };

  const logout = () => {
    adminAuthApi.logout().catch(() => undefined);
    setUser(null);
  };

  const updateUser = (updates: Partial<User>) => {
    setUser(prev => prev ? { ...prev, ...updates } : null);
  };

  if (!bootstrapped) return null;

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};
