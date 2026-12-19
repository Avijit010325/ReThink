"use client";
import { motion, useReducedMotion } from "framer-motion";

/** Re-rendered on every navigation: a short spring rise-and-fade, skipped when reduced motion is on. */
export default function Template({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 30, mass: 0.8 }}>
      {children}
    </motion.div>
  );
}
