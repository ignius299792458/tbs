"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, Ticket } from "lucide-react";
import { fetchHealth } from "@/lib/api";
import { cn } from "@/lib/utils";

type HealthState = "checking" | "ok" | "degraded" | "offline";

function NavLinks({ pathname }: { pathname: string | null }) {
  const isEvents =
    pathname !== null && (pathname === "/" || pathname.startsWith("/events"));
  const isBookings = pathname !== null && pathname.startsWith("/bookings");

  return (
    <nav className="flex items-center gap-1">
      <Link
        href="/"
        className={cn(
          "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
          isEvents
            ? "bg-accent text-accent-foreground"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        Events
      </Link>
      <Link
        href="/bookings"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
          isBookings
            ? "bg-accent text-accent-foreground"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Search className="h-3.5 w-3.5" />
        Find Booking
      </Link>
    </nav>
  );
}

function ActiveNavLinks() {
  const pathname = usePathname();
  return <NavLinks pathname={pathname} />;
}

export function SiteHeader() {
  const [health, setHealth] = useState<HealthState>("checking");

  const checkHealth = useCallback(async () => {
    try {
      const data = await fetchHealth();
      setHealth(
        data.status === "ok" && data.db === "connected" ? "ok" : "degraded",
      );
    } catch {
      setHealth("offline");
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void checkHealth(), 0);
    const interval = window.setInterval(() => void checkHealth(), 30_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [checkHealth]);

  const dotColor =
    health === "ok"
      ? "bg-emerald-500"
      : health === "degraded"
        ? "bg-amber-500"
        : health === "offline"
          ? "bg-red-500"
          : "bg-neutral-400";

  const label =
    health === "ok"
      ? "API Online"
      : health === "degraded"
        ? "DB Degraded"
        : health === "offline"
          ? "API Offline"
          : "Checking...";

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold tracking-tight"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Ticket className="h-4 w-4" />
            </span>
            <span>TBS Concerts</span>
          </Link>

          <Suspense fallback={<NavLinks pathname={null} />}>
            <ActiveNavLinks />
          </Suspense>
        </div>

        <button
          type="button"
          onClick={() => void checkHealth()}
          title="Click to re-check GET /health"
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <span className={cn("h-2 w-2 rounded-full", dotColor)} />
          <span className="hidden sm:inline">{label}</span>
        </button>
      </div>
    </header>
  );
}
