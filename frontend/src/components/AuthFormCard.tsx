import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Github,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  apiClient,
  detectClientPlatform,
  setAuthToken,
  setRefreshToken,
  type AuthenticatedUser,
} from '../services/api';
import { SPRING_SNAPPY } from '@engine/themeTokens';

export type AuthTab = 'login' | 'register' | 'forgot' | 'verify';

interface Props {
  onAuthenticated: (user: AuthenticatedUser) => void;
  onDone?: () => void;
  onTabChange?: (tab: AuthTab) => void;
  initialTab?: AuthTab;
  title?: string;
  subtitle?: string;
}

function validatePasswordClient(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Za-z]/.test(pw)) return 'Password must include at least one letter.';
  if (!/[0-9]/.test(pw)) return 'Password must include at least one number.';
  return null;
}

export const AuthFormCard: React.FC<Props> = ({
  onAuthenticated,
  onDone,
  onTabChange,
  initialTab = 'login',
  title = "Gamer's Coding Account",
  subtitle = 'Sync progress, chats, code, interviews & themes across Web, Windows & Android.',
}) => {
  const reducedMotion = useReducedMotion();
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [authCfg, setAuthCfg] = useState<{
    githubOAuthConfigured: boolean;
    emailDeliveryConfigured: boolean;
    requiredEnvForGitHub: string[];
    requiredEnvForEmail: string[];
  } | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    apiClient.getAuthConfig().then(setAuthCfg).catch(() => {});
  }, []);

  const deviceLabel = () => {
    const plat = detectClientPlatform();
    if (plat === 'desktop') return 'Windows Desktop';
    if (plat === 'android') return 'Android App';
    return 'Web Browser';
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.login({
        email,
        password,
        platform: detectClientPlatform(),
        deviceLabel: deviceLabel(),
      });
      setAuthToken(res.token);
      setRefreshToken(res.refreshToken ?? null);
      onAuthenticated(res.user);
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const pwErr = validatePasswordClient(password);
    if (pwErr) {
      setError(pwErr);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please enter the same password twice.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.register({
        email,
        password,
        confirmPassword,
        fullName,
        platform: detectClientPlatform(),
        deviceLabel: deviceLabel(),
      });
      // Security/UX: do not auto-login after registration. Require explicit sign-in.
      setPassword('');
      setConfirmPassword('');
      setTab('login');
      setNotice(
        res.message +
          (res.emailVerificationNotice ? ` ${res.emailVerificationNotice}` : '')
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      setError(msg);
      // If account exists, guide user to login/reset.
      if (/already exists/i.test(msg)) {
        setTab('login');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.forgotPassword(email);
      setNotice(res.notice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request password reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const pwErr = validatePasswordClient(newPassword);
    if (pwErr) {
      setError(pwErr);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await apiClient.resetPassword(tokenInput, newPassword);
      setNotice('Password updated! You can now sign in with your new password.');
      setTab('login');
      setPassword('');
      setConfirmPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.confirmEmailVerification(tokenInput);
      setNotice(`Verified ${res.email}! Your account is now marked verified.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGithubLogin = async () => {
    setError(null);
    try {
      const redirectUri = typeof window !== 'undefined' ? window.location.origin : undefined;
      const res = await apiClient.getGithubOAuthUrl(redirectUri);
      window.location.href = res.url;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'GitHub OAuth requires GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET on the server.'
      );
    }
  };

  const pwHasLength = password.length >= 8;
  const pwHasLetter = /[A-Za-z]/.test(password);
  const pwHasDigit = /[0-9]/.test(password);
  const pwMatches = Boolean(password) && password === confirmPassword;

  return (
    <div className="w-full space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#DC415F]" />
          <h2 className="font-display text-lg font-bold text-[var(--ink-primary)]">{title}</h2>
        </div>
        <p className="mt-1 text-xs text-[var(--ink-secondary)]">{subtitle}</p>
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-xl bg-[var(--bg-muted)] p-1 text-xs font-semibold">
        {(
          [
            ['login', 'Sign In'],
            ['register', 'Create Account'],
            ['forgot', 'Reset Password'],
            ['verify', 'Verify Email'],
          ] as Array<[AuthTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              onTabChange?.(id);
              setError(null);
              setNotice(null);
            }}
            className={`flex-1 rounded-lg px-2.5 py-1.5 transition-all ${
              tab === id
                ? 'bg-[var(--bg-surface)] text-[#DC415F] shadow-2xs ring-1 ring-[#DC415F]/20'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </motion.div>
      )}

      {notice && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-2 rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </motion.div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
          transition={SPRING_SNAPPY}
        >
          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Email Address</span>
                <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 focus-within:border-[#DC415F]">
                  <Mail className="h-4 w-4 text-[var(--ink-secondary)]" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
                  />
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Password</span>
                <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 focus-within:border-[#DC415F]">
                  <Lock className="h-4 w-4 text-[var(--ink-secondary)]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#DC415F] px-4 py-2.5 text-xs font-bold text-white transition-all hover:bg-[#B82E49] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Sign In to Dashboard
              </button>

              <button
                type="button"
                onClick={() => void handleGithubLogin()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)] transition-colors hover:border-[#DC415F]"
              >
                <Github className="h-4 w-4" />
                Continue with GitHub {authCfg?.githubOAuthConfigured ? '' : '(Setup Required)'}
              </button>
            </form>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Full Name</span>
                <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 focus-within:border-[#DC415F]">
                  <User className="h-4 w-4 text-[var(--ink-secondary)]" />
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
                  />
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Email Address</span>
                <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 focus-within:border-[#DC415F]">
                  <Mail className="h-4 w-4 text-[var(--ink-secondary)]" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
                  />
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Create Password</span>
                <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 focus-within:border-[#DC415F]">
                  <Lock className="h-4 w-4 text-[var(--ink-secondary)]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="8+ chars with letters and numbers"
                    className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Confirm Password</span>
                <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 focus-within:border-[#DC415F]">
                  <Lock className="h-4 w-4 text-[var(--ink-secondary)]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
                  />
                </div>
              </label>

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <span className={pwHasLength ? 'font-semibold text-[#059669]' : 'text-[var(--ink-secondary)]'}>
                  {pwHasLength ? 'OK' : '--'} 8+ characters
                </span>
                <span className={pwHasLetter ? 'font-semibold text-[#059669]' : 'text-[var(--ink-secondary)]'}>
                  {pwHasLetter ? 'OK' : '--'} 1+ letter
                </span>
                <span className={pwHasDigit ? 'font-semibold text-[#059669]' : 'text-[var(--ink-secondary)]'}>
                  {pwHasDigit ? 'OK' : '--'} 1+ number
                </span>
                <span className={pwMatches ? 'font-semibold text-[#059669]' : 'text-[var(--ink-secondary)]'}>
                  {pwMatches ? 'OK' : '--'} Passwords match
                </span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#DC415F] px-4 py-2.5 text-xs font-bold text-white transition-all hover:bg-[#B82E49] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Account (then sign in)
              </button>
            </form>
          )}

          {tab === 'forgot' && (
            <div className="space-y-4">
              <form onSubmit={handleForgot} className="space-y-2.5">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Account email"
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white hover:bg-[#B82E49] disabled:opacity-60"
                >
                  Send 6-Digit Reset Code
                </button>
              </form>

              <form onSubmit={handleResetConfirm} className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
                <div className="text-[11px] font-bold text-[var(--ink-secondary)]">Have a reset token?</div>
                <input
                  type="text"
                  required
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="6-digit reset code from email"
                  maxLength={6}
                  inputMode="numeric"
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (8+ chars, letter + number)"
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#18181B] px-4 py-2 text-xs font-bold text-white hover:bg-[#27272A] disabled:opacity-60"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#DC415F]" />
                  Confirm Password Reset
                </button>
              </form>
            </div>
          )}

          {tab === 'verify' && (
            <form onSubmit={handleVerifyConfirm} className="space-y-3">
              <p className="text-xs text-[var(--ink-secondary)]">
                Paste your email verification token below.{' '}
                {!authCfg?.emailDeliveryConfigured &&
                  'Note: SMTP is not configured on this server yet (SMTP_HOST, SMTP_USER, SMTP_PASSWORD).'}
              </p>
              <input
                type="text"
                required
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Verification token"
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)]"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#DC415F] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#B82E49] disabled:opacity-60"
              >
                Verify Email
              </button>
            </form>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
