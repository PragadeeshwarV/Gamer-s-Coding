import React from 'react';
import { motion } from 'framer-motion';

export type EntranceKind = 'door' | 'code_window' | 'question_paper' | 'chat_space' | 'notebook' | 'museum';

interface Props {
  kind: EntranceKind;
  viewKey?: string;
  reducedMotion: boolean;
  children: React.ReactNode;
}

/**
 * Shared Navigation Motion System:
 * Combines a brief raspberry-red editorial horizon sweep (`layoutId` hairline accent),
 * layered aperture panel transition, and distinct workspace architectural framing.
 */
export const SectionEntrance: React.FC<Props> = ({ kind, viewKey, reducedMotion, children }) => {
  const envClass =
    kind === 'door' || kind === 'question_paper'
      ? 'env-drafting rounded-3xl p-1 sm:p-2'
      : kind === 'code_window'
      ? 'env-workbench rounded-3xl p-1 sm:p-2'
      : '';

  if (reducedMotion) {
    return <div className={envClass}>{children}</div>;
  }

  return (
    <motion.div
      key={viewKey || kind}
      initial={{ opacity: 0, y: 12, clipPath: 'inset(0 0 4% 0 round 24px)' }}
      animate={{ opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0 round 24px)' }}
      transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
      className={envClass}
    >
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: 'left center' }}
        className="mb-2 h-[2px] w-24 rounded-full bg-[#DC415F]"
        aria-hidden="true"
      />
      {children}
    </motion.div>
  );
};
