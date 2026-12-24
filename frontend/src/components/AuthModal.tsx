import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import type { AuthenticatedUser } from '../services/api';
import { AuthFormCard, type AuthTab } from './AuthFormCard';

interface Props {
  isOpen: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthenticatedUser) => void;
  initialTab?: AuthTab;
}

export const AuthModal: React.FC<Props> = ({
  isOpen,
  reducedMotion,
  onClose,
  onAuthenticated,
  initialTab = 'login',
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#16161B]/70 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-md"
          role="dialog"
          aria-label="Account Sign In"
        >
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-2xl"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign in dialog"
              className="absolute right-4 top-4 rounded-lg border border-[var(--border-hairline)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
            <AuthFormCard
              initialTab={initialTab}
              onAuthenticated={onAuthenticated}
              onDone={onClose}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
