"use client";

import { motion } from "motion/react";

/** Soft fade + lift for every route change (mounted from route-group templates). */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      className="has-[[data-chat-viewport]]:flex has-[[data-chat-viewport]]:min-h-0 has-[[data-chat-viewport]]:flex-1 has-[[data-chat-viewport]]:flex-col"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
