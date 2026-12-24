import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Download,
  Lock,
  LogOut,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  detectClientPlatform,
  getApiBase,
  setCustomApiBase,
  type AuthenticatedUser,
} from '../services/api';
import { AuthFormCard, type AuthTab } from './AuthFormCard';
import { GCLogo } from './BrandSystem';
import { Download3DView } from './Download3DView';
import { DottedGlobeCanvas } from './scene3d/DottedGlobeCanvas';

interface Props {
  reducedMotion: boolean;
  initialTab?: AuthTab;
  authNotice?: string | null;
  signedInUser?: AuthenticatedUser | null;
  onAuthenticated: (user: AuthenticatedUser) => void;
  onResumeStudio?: (dest?: 'home' | 'roadmaps' | 'build' | 'dashboard') => void;
  onSignOut?: () => void;
}

export const AuthWelcomeView: React.FC<Props> = ({
  reducedMotion,
  initialTab = 'login',
  authNotice,
  signedInUser = null,
  onAuthenticated,
  onResumeStudio,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<AuthTab>(initialTab);
  const [showDownloads, setShowDownloads] = useState(false);
  const [showServerCfg, setShowServerCfg] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getApiBase());
  const [serverSavedMsg, setServerSavedMsg] = useState<string | null>(null);
  const platform = detectClientPlatform();
  const [isMobileLayout, setIsMobileLayout] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );

  React.useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileLayout(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const handleSaveServerUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomApiBase(serverUrlInput);
    setServerSavedMsg(
      serverUrlInput.trim()
        ? `Backend URL updated to ${serverUrlInput.trim()}`
        : 'Backend URL reset to default origin.'
    );
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F7F6F3] text-[#1D1D20]">
      {/* Desktop: full-viewport interactive dotted globe behind open left canvas */}
      {!showDownloads && !isMobileLayout && (
        <DottedGlobeCanvas
          reducedMotion={reducedMotion}
          modeKey={activeTab}
          compact={false}
        />
      )}

      {/* Calm Minimal Header */}
      <header className="relative z-20 border-b border-[#E3E0D9] bg-[#F7F6F3]/85 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <GCLogo size={34} />
            <div>
              <div className="font-display text-base font-bold tracking-tight text-[#1D1D20]">
                Gamer&rsquo;s Coding
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#DC415F]">
                Engineering &amp; Interview Studio
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(platform === 'android' || platform === 'desktop') && (
              <button
                type="button"
                onClick={() => setShowServerCfg((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFDDD6] bg-white px-3 py-1.5 text-xs font-semibold text-[#1D1D20] hover:border-[#DC415F]"
              >
                <Server className="h-3.5 w-3.5 text-[#DC415F]" />
                Backend URL
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowDownloads((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFDDD6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D1D20] hover:border-[#DC415F]"
            >
              {showDownloads ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5 text-[#DC415F]" />
                  Back to Sign In
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5 text-[#DC415F]" />
                  Windows &amp; Android Apps
                </>
              )}
            </button>
          </div>
        </div>

        {/* Shared structural raspberry line carried into the Homepage transition */}
        <motion.div layoutId="gc-studio-datum" className="h-[2px] w-full bg-[#DC415F]" />
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-10 lg:py-12">
        {showServerCfg && (
          <motion.form
            initial={reducedMotion ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleSaveServerUrl}
            className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-[#E3E0D9] bg-white/95 p-4 shadow-sm backdrop-blur-md"
          >
            <label className="min-w-[220px] flex-1">
              <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#5E5E66]">
                Backend Server URL (Windows Desktop / Android APK)
              </span>
              <input
                type="url"
                value={serverUrlInput}
                onChange={(e) => setServerUrlInput(e.target.value)}
                placeholder="https://gamers-coding-production.up.railway.app"
                className="w-full rounded-xl border border-[#E3E0D9] bg-[#F8F7F4] px-3 py-1.5 text-xs text-[#1D1D20] focus:border-[#DC415F] focus:outline-none"
              />
            </label>
            <button
              type="submit"
              className="mt-4 rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#B82E49]"
            >
              Save Server URL
            </button>
            {serverSavedMsg && (
              <span className="mt-4 text-xs font-medium text-[#DC415F]">{serverSavedMsg}</span>
            )}
          </motion.form>
        )}

        {authNotice && (
          <div className="mb-5 rounded-2xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-4 py-3 text-xs font-medium text-[#92400E]">
            {authNotice}
          </div>
        )}

        {showDownloads ? (
          <div className="rounded-3xl border border-[#E3E0D9] bg-[#F8F7F4] p-4 shadow-xl sm:p-6">
            <Download3DView reducedMotion={reducedMotion} onUseWeb={() => setShowDownloads(false)} />
          </div>
        ) : (
          <div className="grid min-h-[calc(100vh-148px)] grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-12">
            {/* Desktop Left: Clean headline anchored neatly in quiet upper zone above the dotted globe */}
            <section className="order-2 flex flex-col justify-between space-y-5 lg:order-1 lg:col-span-7 lg:min-h-[calc(100vh-160px)] lg:pb-6">
              {isMobileLayout && (
                <DottedGlobeCanvas
                  reducedMotion={reducedMotion}
                  modeKey={activeTab}
                  compact
                />
              )}

              <div className="max-w-lg space-y-1.5 lg:pt-0">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#DC415F]/25 bg-white px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#B82E49]">
                  <Lock className="h-3 w-3 text-[#DC415F]" />
                  {signedInUser
                    ? `ACTIVE SESSION · ${signedInUser.fullName.toUpperCase()}`
                    : activeTab === 'register'
                    ? 'CREATE STUDIO ACCOUNT'
                    : activeTab === 'forgot'
                    ? 'ACCOUNT RECOVERY'
                    : activeTab === 'verify'
                    ? 'EMAIL VERIFICATION'
                    : 'AUTHENTICATED WORKSPACE'}
                </div>

                <h1 className="font-display text-2xl font-bold leading-[1.12] tracking-[-0.03em] text-[#1D1D20] sm:text-3xl">
                  Learn the structure behind real software.
                </h1>
              </div>

              <div className="hidden items-center justify-between gap-3 text-xs text-[#5E5E66] lg:flex lg:max-w-lg">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#E3E0D9] bg-white px-3.5 py-1.5 shadow-2xs">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#DC415F]" />
                  Per-user isolated database · Move pointer across globe
                </span>
              </div>
            </section>

            {/* Right: Quiet, Solid Paper Sheet (Resume active session OR Sign In / Register — zero moving dots behind text) */}
            <section className="order-1 lg:order-2 lg:col-span-5 lg:self-center">
              <div className="rounded-3xl border border-[#E3E0D9] bg-white p-6 text-[#1D1D20] shadow-[0_20px_50px_-24px_rgba(29,29,32,0.16)] sm:p-7">
                {signedInUser ? (
                  <div className="space-y-5" data-testid="entrance-signedin-panel">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-5 w-5 text-[#DC415F]" />
                        <h2 className="font-display text-lg font-bold text-[#1D1D20]">
                          Studio Session Ready
                        </h2>
                      </div>
                      <p className="text-xs text-[#5E5E66]">
                        Signed in as <strong className="text-[#1D1D20]">{signedInUser.fullName}</strong> ({signedInUser.email}). Your progress and code revisions stay synchronized.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        data-testid="entrance-enter-studio-btn"
                        onClick={() => onResumeStudio?.('home')}
                        className="inline-flex w-full items-center justify-between rounded-xl bg-[#DC415F] px-4 py-3 text-sm font-bold text-white hover:bg-[#B82E49] transition-colors"
                      >
                        <span>Enter Studio Workbench</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-testid="entrance-open-roadmaps-btn"
                          onClick={() => onResumeStudio?.('roadmaps')}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E3E0D9] bg-[#F8F7F4] px-3 py-2.5 text-xs font-semibold text-[#1D1D20] hover:border-[#DC415F]"
                        >
                          <Compass className="h-3.5 w-3.5 text-[#DC415F]" />
                          Roadmaps
                        </button>
                        <button
                          type="button"
                          data-testid="entrance-open-coding-btn"
                          onClick={() => onResumeStudio?.('build')}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E3E0D9] bg-[#F8F7F4] px-3 py-2.5 text-xs font-semibold text-[#1D1D20] hover:border-[#DC415F]"
                        >
                          <Terminal className="h-3.5 w-3.5 text-[#DC415F]" />
                          Coding Studio
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#E3E0D9] pt-4 text-xs">
                      <button
                        type="button"
                        onClick={() => onResumeStudio?.('dashboard')}
                        className="font-semibold text-[#5E5E66] hover:text-[#1D1D20]"
                      >
                        Account Settings
                      </button>
                      <button
                        type="button"
                        data-testid="entrance-signout-btn"
                        onClick={() => onSignOut?.()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3E0D9] px-3 py-1.5 font-semibold text-[#B82E49] hover:border-[#DC415F] hover:bg-[#DC415F]/8"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                ) : (
                  <AuthFormCard
                    initialTab={initialTab}
                    onTabChange={setActiveTab}
                    onAuthenticated={onAuthenticated}
                    title="Sign In or Register"
                    subtitle="Access your roadmaps, saved code, AI chats, and interview history."
                  />
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
