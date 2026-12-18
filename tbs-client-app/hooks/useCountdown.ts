"use client";

import { useEffect, useState } from "react";
import { formatCountdown } from "@/lib/format";

export interface CountdownState {
  ready: boolean;
  remainingSeconds: number;
  formatted: string;
  isExpired: boolean;
  isUrgent: boolean;
}

export function useCountdown(
  expiresAt: string | null,
  active: boolean,
): CountdownState {
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (!active || !expiresAt) return;

    const targetMs = new Date(expiresAt).getTime();
    let intervalId: number | undefined = undefined;

    const update = () => {
      const diffSeconds = Math.max(
        0,
        Math.ceil((targetMs - Date.now()) / 1000),
      );
      setRemainingSeconds(diffSeconds);
      if (diffSeconds <= 0 && intervalId !== undefined) {
        window.clearInterval(intervalId);
      }
    };

    const initialTimeoutId = window.setTimeout(update, 0);
    intervalId = window.setInterval(update, 1000);

    return () => {
      window.clearTimeout(initialTimeoutId);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [active, expiresAt]);

  if (!active || !expiresAt || remainingSeconds === null) {
    return {
      ready: false,
      remainingSeconds: 0,
      formatted: "--:--",
      isExpired: false,
      isUrgent: false,
    };
  }

  return {
    ready: true,
    remainingSeconds,
    formatted: formatCountdown(remainingSeconds),
    isExpired: remainingSeconds <= 0,
    isUrgent: remainingSeconds > 0 && remainingSeconds <= 60,
  };
}
