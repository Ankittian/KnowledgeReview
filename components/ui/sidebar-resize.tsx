"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { cn } from "@/lib/utils";

const MIN_WIDTH = 144;
const COLLAPSE_AT = 112;
const KEYBOARD_STEP = 24;

export function useSidebarWidth(storageKey?: string) {
  const [width, setWidth] = useState<number | null>(null);
  const [preview, setPreview] = useState<number | null>(null);

  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = Number(localStorage.getItem(storageKey));
      if (Number.isFinite(saved) && saved >= MIN_WIDTH) setWidth(saved);
    } catch {}
  }, [storageKey]);

  function saveWidth(value: number) {
    setWidth(value);
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, String(value));
    } catch {}
  }

  return { width, preview, setPreview, saveWidth };
}

export function sidebarWidth(
  preferred: number | null,
  preview: number | null,
  fallback: string,
  limit: string,
) {
  if (preview !== null) return `min(${preview}px, ${limit})`;
  if (preferred === null) return fallback;
  return `clamp(${MIN_WIDTH}px, ${preferred}px, ${limit})`;
}

interface SidebarResizeHandleProps {
  label: string;
  controls: string;
  panel: RefObject<HTMLElement | null>;
  open: boolean;
  maxWidth: number;
  side?: "left" | "right";
  className?: string;
  onOpenChange: (open: boolean) => void;
  onPreview: (width: number | null) => void;
  onResize: (width: number) => void;
}

export function SidebarResizeHandle({
  label, controls, panel, open, maxWidth, side = "left", className, onOpenChange, onPreview, onResize,
}: SidebarResizeHandleProps) {
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number; moved: boolean } | null>(null);
  const [actualWidth, setActualWidth] = useState(0);
  const direction = side === "left" ? 1 : -1;

  useEffect(() => {
    const target = panel.current;
    if (!target) return;
    const observer = new ResizeObserver(() => setActualWidth(target.offsetWidth));
    observer.observe(target);
    return () => observer.disconnect();
  }, [panel]);

  function commit(value: number) {
    const expanded = value >= COLLAPSE_AT;
    if (expanded) onResize(Math.max(MIN_WIDTH, Math.min(value, maxWidth)));
    if (expanded !== open) onOpenChange(expanded);
  }

  function cancelDrag() {
    if (!drag.current) return;
    drag.current = null;
    onPreview(null);
  }

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-controls={controls}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={maxWidth}
      aria-valuenow={actualWidth}
      aria-valuetext={actualWidth ? `${actualWidth} pixels` : "Collapsed"}
      className={cn(
        "z-20 hidden w-3 touch-none cursor-col-resize select-none outline-none focus-visible:ring-1 focus-visible:ring-ring md:block",
        className,
      )}
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: panel.current?.offsetWidth ?? 0, moved: false };
      }}
      onPointerMove={(event) => {
        const active = drag.current;
        if (!active || active.pointerId !== event.pointerId) return;
        const delta = (event.clientX - active.startX) * direction;
        if (Math.abs(delta) >= 4) active.moved = true;
        if (active.moved) onPreview(Math.max(0, active.startWidth + delta));
      }}
      onPointerUp={(event) => {
        const active = drag.current;
        if (!active || active.pointerId !== event.pointerId) return;
        drag.current = null;
        const delta = (event.clientX - active.startX) * direction;
        if (active.moved || Math.abs(delta) >= 4) {
          commit(active.startWidth + delta);
        }
        onPreview(null);
      }}
      onPointerCancel={cancelDrag}
      onLostPointerCapture={cancelDrag}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpenChange(!open);
        } else if (event.key === "Home") {
          event.preventDefault();
          onOpenChange(false);
        } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          const growing = event.key === (side === "left" ? "ArrowRight" : "ArrowLeft");
          const current = panel.current?.offsetWidth ?? 0;
          if (growing) commit(Math.max(MIN_WIDTH, current + KEYBOARD_STEP));
          else if (current <= MIN_WIDTH) onOpenChange(false);
          else commit(Math.max(MIN_WIDTH, current - KEYBOARD_STEP));
        }
      }}
    />
  );
}
