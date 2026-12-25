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
 * Restrained layout container transitioning cleanly without artificial accent bars,
 * decorative grid patterns, or repeated bounce/slide animations.
 */
export const SectionEntrance: React.FC<Props> = ({ kind, viewKey, reducedMotion, children }) => {
  if (reducedMotion) {
    return <div>{children}</div>;
  }

  return (
    <motion.div
      key={viewKey || kind}
      initial={{ opacity: 0.92 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
};
