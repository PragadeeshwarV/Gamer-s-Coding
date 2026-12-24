import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CheckCheck, ExternalLink, Sparkles, Trophy, X } from 'lucide-react';
import { SPRING_SNAPPY } from '@engine/themeTokens';
import type { NotificationItem } from '../services/api';

interface Props {
  isOpen: boolean;
  reducedMotion: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onNavigateView: (view: string) => void;
}

export const NotificationCenter: React.FC<Props> = ({
  isOpen,
  reducedMotion,
  notifications,
  unreadCount,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onNavigateView,
}) => {
  const requestBrowserPermission = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      await Notification.requestPermission();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
          role="dialog"
          aria-label="Notification Center"
        >
          <motion.aside
            initial={reducedMotion ? false : { x: 320 }}
            animate={{ x: 0 }}
            exit={{ x: 320 }}
            transition={SPRING_SNAPPY}
            className="flex h-dvh w-full max-w-md flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#DC415F]" />
                <h2 className="font-display text-base font-bold text-[var(--ink-primary)]">
                  Notifications
                </h2>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#DC415F] px-2 py-0.5 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-semibold text-[#DC415F] hover:opacity-80"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Read All
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close notifications"
                  className="rounded-xl p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default' && (
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-muted)] px-5 py-2.5 text-[11px]">
                <span className="text-[var(--ink-secondary)]">Enable native device alerts when permitted?</span>
                <button
                  type="button"
                  onClick={() => void requestBrowserPermission()}
                  className="rounded-lg bg-[#DC415F] px-2.5 py-1 font-bold text-white"
                >
                  Enable
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {notifications.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border-hairline)] p-6 text-center text-xs text-[var(--ink-secondary)]">
                  No notifications yet. Complete lessons, interviews, or coding battles to earn milestones!
                </div>
              ) : (
                notifications.map((n) => (
                  <motion.div
                    key={n.id}
                    layout={!reducedMotion}
                    className={`rounded-2xl border p-3.5 transition-colors ${
                      n.isRead
                        ? 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] opacity-80'
                        : 'border-[#DC415F]/40 bg-[var(--bg-surface)] shadow-2xs'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                        {n.type === 'achievement' ? (
                          <Trophy className="h-3.5 w-3.5 text-[#D97706]" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-[#DC415F]" />
                        )}
                        <span>{n.title}</span>
                      </div>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => onMarkRead(n.id)}
                          className="text-[10px] font-bold text-[#DC415F] hover:underline"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-secondary)]">{n.body}</p>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--ink-secondary)]">
                      <span>{n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}</span>
                      {n.linkView && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!n.isRead) onMarkRead(n.id);
                            onNavigateView(n.linkView!);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 font-bold text-[#DC415F] hover:underline"
                        >
                          Open <ExternalLink className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
