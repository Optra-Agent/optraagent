"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CheckCircle2, Compass, Coins, Globe, Rss, ShieldAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AssetLogo } from "../market/AssetLogo";
import { Chip, type Tone } from "../ui";
import { PROVENANCE_META } from "../../../lib/network/evidence";
import { PROVENANCE_LABELS } from "../../../lib/network/labels";
import type { ProvenanceClass, StrategyType } from "../../../lib/network/types";
import { useNetwork } from "./NetworkProvider";
import { cn } from "@/lib/utils";

const NETWORK_TABS = [
  { href: "/network", label: "Overview", icon: Globe, exact: true },
  { href: "/network/listing", label: "The Listing", icon: Compass, exact: false },
  { href: "/network/feed", label: "The Feed", icon: Rss, exact: false },
  { href: "/network/capital", label: "Capital", icon: Coins, exact: false },
] as const;

const provenanceTone: Record<ProvenanceClass, Tone> = {
  MAINNET_VERIFIED: "gain",
  EXTERNAL_REGISTRY: "azure",
  RUNTIME_PAPER: "azure",
  HISTORICAL: "neutral",
  DEMO_SIMULATION: "ember",
};

export function ProvenanceChip({ provenance }: { provenance: ProvenanceClass }) {
  const meta = PROVENANCE_META[provenance];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span>
          <Chip tone={provenanceTone[provenance]} className="text-[11px]">
            {PROVENANCE_LABELS[provenance]}
          </Chip>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs border border-[var(--line)] bg-[var(--raised)] text-xs text-[var(--text)]">
        {meta.description}
      </TooltipContent>
    </Tooltip>
  );
}

const STRATEGY_RING: Record<StrategyType, string> = {
  PROTECTIVE_PUT: "border-[var(--azure-line)]",
  COVERED_CALL: "border-[rgb(43_212_125/0.45)]",
  CASH_SECURED_PUT: "border-[var(--line)]",
  EARNINGS_STRADDLE: "border-[var(--ember-line)]",
  COLLAR: "border-[rgb(30_143_255/0.45)]",
};

export function AgentAvatar({
  name,
  underlying,
  strategyType,
  size = "md",
}: {
  name: string;
  underlying: string;
  strategyType: StrategyType;
  size?: "sm" | "md" | "lg";
}) {
  const logoSize = size === "sm" ? 28 : size === "lg" ? 44 : 34;
  const frameClass =
    size === "sm"
      ? "h-9 w-9 p-1"
      : size === "lg"
        ? "h-14 w-14 p-1.5"
        : "h-11 w-11 p-1";

  return (
    <div
      title={`${name} (${underlying})`}
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-xl border bg-[var(--bg)]",
        STRATEGY_RING[strategyType],
        frameClass,
      )}
    >
      <AssetLogo symbol={underlying} size={logoSize} />
    </div>
  );
}

export function NetworkSubnav() {
  const pathname = usePathname();
  const { state, markNotificationsRead, toast, dismissToast } = useNetwork();

  const unreadCount = state.notifications.filter((n) => !n.read).length;

  return (
    <div className="mb-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
        <nav aria-label="OPTRA Network sections" className="flex flex-wrap items-center gap-1.5">
          {NETWORK_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.exact
              ? pathname === tab.href
              : pathname === tab.href ||
                pathname?.startsWith(`${tab.href}/`) ||
                (tab.href === "/network/listing" &&
                  (pathname?.startsWith("/network/agents/") ||
                    pathname?.startsWith("/network/builders/")));
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-[var(--azure-line)] bg-[var(--azure-wash)] text-[var(--azure-hover)]"
                    : "border-transparent text-[var(--muted)] hover:border-[var(--line)] hover:bg-[var(--raised)] hover:text-[var(--text)]",
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          {state.emergencyStopActive ? (
            <Chip tone="loss" className="text-[11px]">
              <ShieldAlert className="mr-1 h-3 w-3" aria-hidden="true" />
              Emergency Stop Active
            </Chip>
          ) : null}

          <span className="mono hidden text-xs text-[var(--dim)] sm:inline">
            Paper Balance:{" "}
            <strong className="text-[var(--text)]">
              ${state.demoBalanceUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>
          </span>

          <Popover
            onOpenChange={(open) => {
              if (open && unreadCount > 0) markNotificationsRead();
            }}
          >
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Notifications</span>
                {unreadCount > 0 ? (
                  <span className="mono rounded-sm bg-[var(--azure)] px-1.5 py-px text-[10px] font-semibold text-[var(--azure-ink)]">
                    {unreadCount}
                  </span>
                ) : null}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 border-[var(--line)] bg-[var(--raised)] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text)]">Network Activity</span>
                <span className="text-[11px] text-[var(--dim)]">Recent updates</span>
              </div>
              <ul className="max-h-64 space-y-2 overflow-y-auto">
                {state.notifications.slice(0, 6).map((n) => (
                  <li
                    key={n.id}
                    className="rounded border border-[var(--line-soft)] bg-[var(--surface)] p-2.5 text-xs"
                  >
                    <p className="font-medium text-[var(--text)]">{n.title}</p>
                    <p className="mt-0.5 text-[var(--muted)]">{n.message}</p>
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 flex max-w-sm items-start gap-2.5 rounded-lg border border-[var(--azure-line)] bg-[var(--raised)] px-4 py-3 text-xs shadow-xl"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--azure-hover)]" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-[var(--text)]">{toast.title}</p>
            {toast.description ? (
              <p className="mt-0.5 text-[var(--muted)]">{toast.description}</p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={dismissToast}
            className="text-[var(--dim)] hover:text-[var(--text)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
