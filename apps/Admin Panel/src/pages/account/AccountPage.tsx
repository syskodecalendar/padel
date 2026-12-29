import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  User, Lock, CheckCircle, Phone, Shield, Calendar, Hash,
  KeyRound, LogOut, Briefcase, Pencil, ImagePlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';
import { formatDate } from '../../utils/formatters';
import { adminApi, adminAuthApi, getFileContentUrl } from '../../api/client';
import {
  ALLOWED_IMAGE_ACCEPT,
  prepareImageUpload,
  validateImageFile,
} from '../../utils/fileUpload';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const AccountPage: React.FC = () => {
  const { t } = useTranslation(['account', 'common', 'nav']);

  const { user, updateUser } = useAuth();
  const { showToast } = useToast();

  const avatarFileRef = useRef<HTMLInputElement>(null);

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    role: user?.role || '',
    avatar: user?.avatar,
  });
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileEditing, setProfileEditing] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);

  const [passwordForm, setPasswordForm] = useState({
    current: '',
    newPw: '',
    confirm: '',
  });
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (!user) return;
    setProfileForm({
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      avatar: user.avatar,
    });
  }, [user?.id, user?.name, user?.email, user?.phone, user?.role, user?.avatar]);

  const shortId = useMemo(() => {
    if (!user?.id) return '—';
    return user.id.length > 12 ? `${user.id.slice(0, 8)}…` : user.id;
  }, [user?.id]);

  const validateProfile = () => {
    const errs: Record<string, string> = {};
    if (!profileForm.name.trim()) errs.name = 'Name is required.';
    if (!profileForm.email.trim()) errs.email = 'Email is required.';
    if (profileForm.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profileForm.email)) errs.email = 'Invalid email.';
    setProfileErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSaveProfile = async () => {
    if (!validateProfile()) return;
    setSavingProfile(true);
    try {
      let nextAvatar = profileForm.avatar;
      if (avatarFile) {
        const image = await prepareImageUpload(avatarFile);
        const upload = await adminApi.uploadFile({
          ...image,
          ownerType: 'USER_AVATAR',
          ownerId: user.id,
          purpose: 'profile',
          visibility: 'PRIVATE'
        }) as { id?: string };
        if (upload?.id) nextAvatar = getFileContentUrl(upload.id);
      }
      await adminAuthApi.updateMe({
        fullName: profileForm.name,
        email: profileForm.email
      });
      updateUser({
        name: profileForm.name,
        email: profileForm.email,
        avatar: nextAvatar,
      });
      showToast({ type: 'success', title: 'Profile saved', message: 'Your details have been updated.' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to save profile', message });
      setSavingProfile(false);
      return;
    }
    setSavingProfile(false);
    setProfileEditing(false);
    setAvatarFile(null);
  };

  const cancelProfileEdit = () => {
    if (!user) return;
    setProfileForm({
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      avatar: user.avatar,
    });
    setProfileErrors({});
    setProfileEditing(false);
    setAvatarFile(null);
  };

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const validationError = validateImageFile(file);
    if (validationError) {
      showToast({ type: 'error', title: 'Invalid image', message: validationError });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const data = reader.result as string;
      setProfileForm(p => ({ ...p, avatar: data }));
      setAvatarFile(file);
    };
    reader.readAsDataURL(file);
  };

  const validatePassword = () => {
    const errs: Record<string, string> = {};
    if (!passwordForm.current) errs.current = 'Current password is required.';
    if (!passwordForm.newPw) errs.newPw = 'New password is required.';
    if (passwordForm.newPw.length < 8) errs.newPw = 'Use at least 8 characters.';
    if (passwordForm.newPw !== passwordForm.confirm) errs.confirm = 'Passwords do not match.';
    setPasswordErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSavePassword = async () => {
    if (!validatePassword()) return;
    setSavingPassword(true);
    try {
      await adminAuthApi.changePassword({
        currentPassword: passwordForm.current,
        newPassword: passwordForm.newPw
      });
      setPasswordForm({ current: '', newPw: '', confirm: '' });
      showToast({ type: 'success', title: 'Password updated', message: 'Your password has been changed.' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to update password', message });
      setSavingPassword(false);
      return;
    }
    setSavingPassword(false);
  };

  const handleSignOutEverywhere = async () => {
    try {
      await adminAuthApi.logoutAll();
      showToast({
        type: 'info',
        title: 'Sessions refreshed',
        message: 'All other sign-ins have been cleared for your account.',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to sign out other sessions', message });
    }
  };

  if (!user) {
    return (
      <div className="max-w-2xl">
        <PageHeader title="Account" subtitle="Sign in to manage your profile." />
      </div>
    );
  }

  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader
        title="Account"
        subtitle="Manage your profile, contact details, and security preferences."
        breadcrumb="Settings"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Profile summary */}
        <div className="lg:col-span-4 space-y-6">
          <Card className="overflow-hidden p-0" padding={false}>
            <div className="h-1.5 bg-gradient-to-r from-navy-800 via-navy-700 to-gold-500" />
            <div className="p-6">
              <div className="flex flex-col items-center text-center sm:flex-row sm:items-start sm:text-left gap-5">
                <div className="relative flex-shrink-0">
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt=""
                      className="w-24 h-24 rounded-2xl object-cover ring-2 ring-gold-500/35 ring-offset-2 ring-offset-white shadow-card"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-2xl bg-navy-800 flex items-center justify-center ring-2 ring-gold-500/25 ring-offset-2 ring-offset-white shadow-card">
                      <span className="text-2xl font-bold text-white tracking-tight">{initials(user.name)}</span>
                    </div>
                  )}
                  <span className="absolute -bottom-1 -right-1 w-8 h-8 rounded-lg bg-emerald-500 border-2 border-white flex items-center justify-center">
                    <CheckCircle className="w-4 h-4 text-white" />
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-bold text-navy-900 truncate">{user.name}</h2>
                  <p className="text-sm text-slate-500 truncate mt-0.5">{user.email}</p>
                  <span className="inline-flex mt-3 text-xs font-semibold text-navy-800 bg-gold-100 border border-gold-200/80 px-2.5 py-1 rounded-full">
                    {user.role}
                  </span>
                </div>
              </div>

              <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-6 md:grid-cols-3 md:gap-3 lg:grid-cols-1 lg:gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100">
                    <Hash className="h-4 w-4 text-slate-500" />
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Account ID</dt>
                    <dd className="mt-0.5 truncate font-mono text-sm text-navy-800" title={user.id}>{shortId}</dd>
                  </div>
                </div>
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100">
                    <Calendar className="h-4 w-4 text-slate-500" />
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Member since</dt>
                    <dd className="mt-0.5 text-sm font-medium text-navy-800">{formatDate(user.createdAt)}</dd>
                  </div>
                </div>
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100">
                    <Shield className="h-4 w-4 text-slate-500" />
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Account status</dt>
                    <dd className="mt-0.5 text-sm font-medium text-emerald-700">Active · Full access</dd>
                  </div>
                </div>
              </dl>
            </div>
          </Card>
        </div>

        {/* Forms */}
        <div className="lg:col-span-8 space-y-6">
          <Card>
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-navy-800/10">
                  <User className="h-5 w-5 text-navy-800" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-navy-900">Profile details</h3>
                  <p className="mt-0.5 max-w-xl text-sm text-slate-500">
                    These details appear in the sidebar and on exports. Keep your work email current for notifications.
                  </p>
                </div>
              </div>
              {!profileEditing && (
                <Button variant="outline" size="sm" icon={<Pencil className="h-4 w-4" strokeWidth={2} />} onClick={() => setProfileEditing(true)} className="sm:shrink-0">
                  Edit
                </Button>
              )}
            </div>

            {profileEditing ? (
              <>
                <input
                  ref={avatarFileRef}
                  type="file"
                  accept={ALLOWED_IMAGE_ACCEPT}
                  className="sr-only"
                  aria-label="Upload profile photo"
                  onChange={handleAvatarFile}
                />
                <div className="mb-6 flex flex-col gap-4 rounded-xl border border-slate-100 bg-slate-50/50 p-4 sm:flex-row sm:items-center">
                  <div className="relative flex-shrink-0 self-start sm:self-center">
                    {profileForm.avatar ? (
                      <img
                        src={profileForm.avatar}
                        alt=""
                        className="h-24 w-24 rounded-2xl object-cover ring-2 ring-gold-500/30 ring-offset-2 ring-offset-slate-50 shadow-sm"
                      />
                    ) : (
                      <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-navy-800 text-2xl font-bold tracking-tight text-white ring-2 ring-gold-500/25 ring-offset-2 ring-offset-slate-50 shadow-sm">
                        {initials(profileForm.name || user.name)}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-sm font-medium text-navy-900">Profile photo</p>
                    <p className="text-xs text-slate-500">Shown in the sidebar and account summary. Square images look best.</p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        icon={<ImagePlus className="h-4 w-4" strokeWidth={2} />}
                        onClick={() => avatarFileRef.current?.click()}
                      >
                        Upload photo
                      </Button>
                      {profileForm.avatar && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-slate-600"
                          onClick={() => setProfileForm(p => ({ ...p, avatar: undefined }))}
                        >
                          Remove photo
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Input
                    label="Full name"
                    required
                    value={profileForm.name}
                    onChange={e => setProfileForm(p => ({ ...p, name: e.target.value }))}
                    error={profileErrors.name}
                  />
                  <Input
                    label="Email address"
                    type="email"
                    required
                    value={profileForm.email}
                    onChange={e => setProfileForm(p => ({ ...p, email: e.target.value }))}
                    error={profileErrors.email}
                  />
                  <div className="grid grid-cols-1 gap-4 md:col-span-2 md:grid-cols-2">
                    <Input
                      label="Phone number"
                      type="tel"
                      value={profileForm.phone}
                      onChange={e => setProfileForm(p => ({ ...p, phone: e.target.value }))}
                      leftIcon={<Phone className="h-4 w-4 text-slate-400" />}
                      disabled
                    />
                    <Input
                      label="Role / title"
                      value={profileForm.role}
                      onChange={e => setProfileForm(p => ({ ...p, role: e.target.value }))}
                      leftIcon={<Briefcase className="h-4 w-4 text-slate-400" />}
                      disabled
                    />
                  </div>
                </div>

                <div className="mt-6 flex flex-col-reverse justify-end gap-3 border-t border-slate-100 pt-5 sm:flex-row">
                  <Button variant="outline" size="sm" className="sm:mr-auto" onClick={cancelProfileEdit}>
                    Cancel
                  </Button>
                  <Button variant="primary" loading={savingProfile} onClick={handleSaveProfile} icon={<CheckCircle className="h-4 w-4" />}>
                    Save profile
                  </Button>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                  <p className="text-xs font-medium text-slate-400">Full name</p>
                  <p className="mt-0.5 text-sm font-semibold text-navy-900">{user.name}</p>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                  <p className="text-xs font-medium text-slate-400">Email address</p>
                  <p className="mt-0.5 break-all text-sm font-semibold text-navy-900">{user.email}</p>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                  <p className="text-xs font-medium text-slate-400">Phone number</p>
                  <p className="mt-0.5 text-sm font-semibold text-navy-900 tabular-nums">{user.phone?.trim() ? user.phone : '—'}</p>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                  <p className="text-xs font-medium text-slate-400">Role / title</p>
                  <p className="mt-0.5 text-sm font-semibold text-navy-900">{user.role}</p>
                </div>
              </div>
            )}
          </Card>

          <Card>
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-navy-800/10 flex items-center justify-center flex-shrink-0">
                  <KeyRound className="w-5 h-5 text-navy-800" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-navy-900">Password</h3>
                  <p className="text-sm text-slate-500 mt-0.5 max-w-xl">
                    Choose a strong password. You’ll need your current password to make a change.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="w-full md:max-w-[calc(50%-0.5rem)]">
                <Input
                  label="Current password"
                  type="password"
                  required
                  showPasswordToggle
                  id="current-password"
                  placeholder="Enter your current password"
                  value={passwordForm.current}
                  onChange={e => setPasswordForm(p => ({ ...p, current: e.target.value }))}
                  error={passwordErrors.current}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Input
                  label="New password"
                  type="password"
                  required
                  showPasswordToggle
                  id="new-password"
                  placeholder="At least 8 characters"
                  value={passwordForm.newPw}
                  onChange={e => setPasswordForm(p => ({ ...p, newPw: e.target.value }))}
                  error={passwordErrors.newPw}
                />
                <Input
                  label="Confirm new password"
                  type="password"
                  required
                  showPasswordToggle
                  id="confirm-password"
                  placeholder="Re-enter new password"
                  value={passwordForm.confirm}
                  onChange={e => setPasswordForm(p => ({ ...p, confirm: e.target.value }))}
                  error={passwordErrors.confirm}
                />
              </div>
            </div>

            <div className="flex justify-end mt-6 pt-5 border-t border-slate-100">
              <Button variant="primary" loading={savingPassword} onClick={handleSavePassword} icon={<Lock className="w-4 h-4" />}>
                Update password
              </Button>
            </div>
          </Card>

          <Card>
            <div className="mb-1 flex items-center gap-2">
              <Shield className="h-4 w-4 text-navy-700" />
              <h3 className="text-sm font-semibold text-navy-900">Session</h3>
            </div>
            <p className="mb-4 text-xs leading-relaxed text-slate-500">
              You’re signed in on this browser. Use the option below if you need to invalidate other sessions after a password change.
            </p>
            <Button variant="outline" size="sm" className="w-full sm:w-auto" icon={<LogOut className="h-4 w-4" />} onClick={handleSignOutEverywhere}>
              Sign out other sessions
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
};
