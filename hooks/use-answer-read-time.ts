import { useEffect, useState } from "react";

/** Count active time on each answer face, retaining progress when the user moves between cards. */
export function useAnswerReadTime(versionId: number | undefined, reading: boolean) {
  const [elapsed, setElapsed] = useState<Record<number, number>>({});

  useEffect(() => {
    if (versionId === undefined || !reading) return;
    let last = Date.now();
    let lastActivity = last;
    const bump = () => { lastActivity = Date.now(); };
    const events = ["pointermove", "pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((event) => window.addEventListener(event, bump, { passive: true }));
    const timer = window.setInterval(() => {
      const now = Date.now();
      const interval = Math.min(now - last, 1000);
      last = now;
      if (document.visibilityState === "visible" && now - lastActivity <= 60_000 && interval > 0) {
        setElapsed((previous) => {
          const total = Math.min((previous[versionId] ?? 0) + interval, 3_600_000);
          return total === previous[versionId] ? previous : { ...previous, [versionId]: total };
        });
      }
    }, 250);
    return () => {
      window.clearInterval(timer);
      events.forEach((event) => window.removeEventListener(event, bump));
    };
  }, [versionId, reading]);

  return versionId === undefined ? 0 : elapsed[versionId] ?? 0;
}
