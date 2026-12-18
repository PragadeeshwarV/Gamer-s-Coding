import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Github, KeyRound, Loader2, Lock, Mail, User, X } from 'lucide-react';
import { SPRING_SNAPPY } from '@engine/themeTokens';
import {
  apiClient,
  detectClientPlatform,
  setAuthToken,
  type AuthenticatedUser,
} from '../services/api';

interface Props {
  isOpen: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthenticatedUser) => void;
}

type AuthTab = 'login' | 'register' | 'forgot' | 'verify';

export const AuthModal: React.FC<Props> = ({ isOpen, reducedMotion, onClose, onAuthenticated }) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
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
    if (!isOpen) return;
    setError(null);
    setNotice(null);
    void apiClient
      .getAuthConfig()
      .then((c) => setAuthCfg(c))
      .catch(() => {});
  }, [isOpen]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.login({
        email,
        password,
        platform: detectClientPlatform(),
        deviceLabel: typeof navigator !== 'undefined' ? navigator.platform : '',
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.register({
        email,
        password,
        fullName,
        platform: detectClientPlatform(),
        deviceLabel: typeof navigator !== 'undefined' ? navigator.platform : '',
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
      if (res.emailVerificationSent) {
        setNotice(res.emailVerificationNotice);
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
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
      setError(err instanceof Error ? err.message : 'Could not request password reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiClient.resetPassword(tokenInput, newPassword);
      setNotice('Password reset successfully. Sign in with your new password.');
      setTab('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiClient.confirmEmailVerification(tokenInput);
      setNotice('Email verified successfully!');
      const me = await apiClient.getMe().catch(() => null);
      if (me) onAuthenticated(me.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGithubLogin = async () => {
    setError(null);
    if (!authCfg?.githubOAuthConfigured) {
      setError(
        `GitHub OAuth requires backend configuration: ${(authCfg?.requiredEnvForGitHub || ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET']).join(', ')}.`
      );
      return;
    }
    try {
      const redirectUri = typeof window !== 'undefined' ? `${window.location.origin}/?github_oauth=1` : undefined;
      const res = await apiClient.getGithubOAuthUrl(redirectUri);
      window.location.href = res.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not launch GitHub OAuth.');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-label="Account Sign In"
        >
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={SPRING_SNAPPY}
            className="w-full max-w-md rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--ink-primary)]">
                  Gamer&rsquo;s Coding Account
                </h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Sync progress, chats, code, interviews &amp; themes across Web, Windows &amp; Android.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close sign in dialog"
                className="rounded-xl p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-xl bg-[var(--bg-muted)] p-1 text-xs font-semibold">
              {([
                ['login', 'Sign In'],
                ['register', 'Create Account'],
                ['forgot', 'Reset Password'],
                ['verify', 'Verify Token'],
              ] as Array<[AuthTab, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTab(id);
                    setError(null);
                    setNotice(null);
                  }}
                  className={`flex-1 rounded-lg px-2.5 py-1.5 transition-colors ${
                    tab === id ? 'bg-[var(--bg-surface)] text-[#0F766E] shadow-2xs' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="flex items-start gap-2 rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] p-3 text-xs text-[#065F46]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            {tab === 'login' && (
              <form onSubmit={handleLogin} className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Email</span>
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                    <Mail className="h-4 w-4 text-[var(--ink-secondary)]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
                    />
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Password</span>
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                    <Lock className="h-4 w-4 text-[var(--ink-secondary)]" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#115E59] disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Sign In
                </button>

                <button
                  type="button"
                  onClick={() => void handleGithubLogin()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)] hover:border-[#0F766E]"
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
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                    <User className="h-4 w-4 text-[var(--ink-secondary)]" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your name"
                      className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
                    />
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Email</span>
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                    <Mail className="h-4 w-4 text-[var(--ink-secondary)]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
                    />
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Password (min 8 chars)</span>
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                    <Lock className="h-4 w-4 text-[var(--ink-secondary)]" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#115E59] disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Account &amp; Sync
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
                    className="w-full rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white"
                  >
                    Request Reset Token
                  </button>
                </form>

                <form onSubmit={handleResetConfirm} className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
                  <div className="text-[11px] font-bold text-[var(--ink-secondary)]">Have a reset token?</div>
                  <input
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste reset token"
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)]"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (8+ chars)"
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)]"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1E40AF] px-4 py-2 text-xs font-bold text-white"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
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
                  className="w-full rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-bold text-white"
                >
                  Verify Email
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
