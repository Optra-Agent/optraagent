"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuthSession } from "../AuthSessionProvider";
import { cloneInitialNetworkState, type CreateAllocationInput, type PublishAgentInput } from "../../../lib/network/service";
import type {
  AgentStatus,
  AllocationMandate,
  BuilderPost,
  NetworkAgent,
  NetworkStoreState,
} from "../../../lib/network/types";

export type NetworkToast = {
  id: number;
  title: string;
  description?: string;
};

type NetworkContextValue = {
  state: NetworkStoreState;
  hydrated: boolean;
  toast: NetworkToast | null;
  dismissToast: () => void;
  showToast: (title: string, description?: string) => void;
  resetDemoState: () => void;
  toggleFollow: (targetType: "AGENT" | "BUILDER", targetId: string) => void;
  toggleLike: (itemId: string) => void;
  toggleBookmark: (itemId: string) => void;
  addComment: (targetId: string, body: string) => void;
  createPost: (input: {
    title: string;
    body: string;
    category: BuilderPost["category"];
    networkAgentId?: string;
    underlyings: string[];
  }) => void;
  publishAgent: (input: PublishAgentInput) => Promise<NetworkAgent>;
  publishVersion: (input: {
    agentId: string;
    versionLabel: string;
    changelog: string;
    isMaterialChange: boolean;
    materialChangeSummary?: string;
    maxPerTradeUsd?: number;
  }) => void;
  setAgentStatus: (agentId: string, status: AgentStatus) => void;
  createAllocation: (input: CreateAllocationInput) => Promise<AllocationMandate>;
  pauseAllocation: (allocationId: string) => void;
  resumeAllocation: (allocationId: string) => void;
  revokeAllocation: (allocationId: string) => void;
  withdrawAvailableCapital: (allocationId: string) => void;
  approvePendingVersion: (allocationId: string) => void;
  toggleEmergencyStop: () => void;
  simulateSignal: (input: {
    allocationId: string;
    requestedSizeUsd: number;
    underlying: string;
  }) => void;
  markNotificationsRead: () => void;
};

const NetworkContext = createContext<NetworkContextValue | null>(null);

async function postNetworkJson<T extends { state: NetworkStoreState }>(
  url: string,
  body: unknown,
): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) {
    throw new Error(payload.error?.message ?? "Request failed.");
  }
  return payload;
}

export function NetworkProvider({ children }: { children: ReactNode }) {
  const { session, status: authStatus, setWalletMenuOpen } = useAuthSession();
  const [state, setState] = useState<NetworkStoreState>(cloneInitialNetworkState);
  const [hydrated, setHydrated] = useState(false);
  const [toast, setToast] = useState<NetworkToast | null>(null);

  const showToast = useCallback((title: string, description?: string) => {
    const id = Date.now();
    setToast({ id, title, description });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3200);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const refreshState = useCallback(async () => {
    try {
      const res = await fetch("/api/network/state", {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { state: NetworkStoreState };
      if (data?.state) {
        setState(data.state);
      }
    } catch {
      // Keep initial state if server is temporarily unreachable
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetch("/api/network/state", {
        credentials: "include",
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (res) => (res.ok ? ((await res.json()) as { state: NetworkStoreState }) : null))
        .then((data) => {
          if (data?.state) setState(data.state);
          setHydrated(true);
        })
        .catch(() => {
          if (!controller.signal.aborted) setHydrated(true);
        });
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [session?.user.id]);

  const requireSignedIn = useCallback((): boolean => {
    if (authStatus === "signed_in" && session) return true;
    showToast("Connect wallet to continue", "Sign in with MetaMask or Phantom to save changes.");
    setWalletMenuOpen(true);
    return false;
  }, [authStatus, session, showToast, setWalletMenuOpen]);

  const resetDemoState = useCallback(() => {
    void refreshState();
  }, [refreshState]);

  const toggleFollow = useCallback(
    (targetType: "AGENT" | "BUILDER", targetId: string) => {
      if (!requireSignedIn()) return;
      void postNetworkJson<{ state: NetworkStoreState }>("/api/network/follow", {
        targetType,
        targetId,
      })
        .then((res) => setState(res.state))
        .catch((err: unknown) => {
          showToast("Follow failed", err instanceof Error ? err.message : undefined);
        });
    },
    [requireSignedIn, showToast],
  );

  const toggleLike = useCallback(
    (itemId: string) => {
      if (!requireSignedIn()) return;
      void postNetworkJson<{ state: NetworkStoreState }>("/api/network/reactions", {
        targetId: itemId,
        kind: "LIKE",
      })
        .then((res) => setState(res.state))
        .catch((err: unknown) => {
          showToast("Action failed", err instanceof Error ? err.message : undefined);
        });
    },
    [requireSignedIn, showToast],
  );

  const toggleBookmark = useCallback(
    (itemId: string) => {
      if (!requireSignedIn()) return;
      void postNetworkJson<{ state: NetworkStoreState }>("/api/network/reactions", {
        targetId: itemId,
        kind: "BOOKMARK",
      })
        .then((res) => setState(res.state))
        .catch((err: unknown) => {
          showToast("Action failed", err instanceof Error ? err.message : undefined);
        });
    },
    [requireSignedIn, showToast],
  );

  const addComment = useCallback(
    (targetId: string, body: string) => {
      const trimmed = body.trim();
      if (!trimmed || !requireSignedIn()) return;
      void postNetworkJson<{ state: NetworkStoreState }>("/api/network/comments", {
        targetId,
        body: trimmed,
      })
        .then((res) => {
          setState(res.state);
          showToast("Comment added");
        })
        .catch((err: unknown) => {
          showToast("Comment failed", err instanceof Error ? err.message : undefined);
        });
    },
    [requireSignedIn, showToast],
  );

  const createPost = useCallback(
    (input: {
      title: string;
      body: string;
      category: BuilderPost["category"];
      networkAgentId?: string;
      underlyings: string[];
    }) => {
      if (!requireSignedIn()) return;
      void postNetworkJson<{ state: NetworkStoreState }>("/api/network/posts", input)
        .then((res) => {
          setState(res.state);
          showToast("Builder Post published", input.title);
        })
        .catch((err: unknown) => {
          showToast("Post failed", err instanceof Error ? err.message : undefined);
        });
    },
    [requireSignedIn, showToast],
  );

  const publishAgent = useCallback(
    async (input: PublishAgentInput): Promise<NetworkAgent> => {
      if (!requireSignedIn()) {
        throw new Error("Connect and sign in with your wallet to publish an agent.");
      }
      const res = await postNetworkJson<{ state: NetworkStoreState; agentSlug: string }>(
        "/api/network/agents/publish",
        input,
      );
      setState(res.state);
      const created = res.state.agents.find((a) => a.slug === res.agentSlug);
      if (!created) throw new Error("Published agent not found in response.");
      showToast("Agent published to OPTRA Network", created.displayName);
      return created;
    },
    [requireSignedIn, showToast],
  );

  const publishVersion = useCallback(
    (input: {
      agentId: string;
      versionLabel: string;
      changelog: string;
      isMaterialChange: boolean;
      materialChangeSummary?: string;
      maxPerTradeUsd?: number;
    }) => {
      if (!requireSignedIn()) return;
      void postNetworkJson<{ state: NetworkStoreState }>(
        `/api/network/agents/${encodeURIComponent(input.agentId)}/version`,
        input,
      )
        .then((res) => {
          setState(res.state);
          showToast(`Published ${input.versionLabel}`, "Immutable strategy snapshot recorded.");
        })
        .catch((err: unknown) => {
          showToast("Version publish failed", err instanceof Error ? err.message : undefined);
        });
    },
    [requireSignedIn, showToast],
  );

  const setAgentStatus = useCallback(
    (agentId: string, status: AgentStatus) => {
      if (!requireSignedIn()) return;
      void postNetworkJson<{ state: NetworkStoreState }>(
        `/api/network/agents/${encodeURIComponent(agentId)}/status`,
        { status },
      )
        .then((res) => {
          setState(res.state);
          showToast(`Agent status updated to ${status.toLowerCase()}`);
        })
        .catch((err: unknown) => {
          showToast("Status update failed", err instanceof Error ? err.message : undefined);
        });
    },
    [requireSignedIn, showToast],
  );

  const createAllocation = useCallback(
    async (input: CreateAllocationInput): Promise<AllocationMandate> => {
      if (!requireSignedIn()) {
        throw new Error("Connect and sign in with your wallet to allocate.");
      }
      const res = await postNetworkJson<{ state: NetworkStoreState; allocationId: string }>(
        "/api/network/allocations",
        input,
      );
      setState(res.state);
      const created = res.state.allocations.find((a) => a.allocationId === res.allocationId);
      if (!created) throw new Error("Allocation mandate not found in response.");
      showToast(
        "Allocation Mandate active",
        `${input.maxAllocatedCapitalUsd.toFixed(2)} USDG allocated under your risk limits.`,
      );
      return created;
    },
    [requireSignedIn, showToast],
  );

  const runAllocAction = useCallback(
    (
      allocationId: string,
      payload: Record<string, unknown>,
      onSuccess?: (res: { state: NetworkStoreState; status?: string; rejectionReason?: string }) => void,
    ) => {
      if (!requireSignedIn()) return;
      void postNetworkJson<{ state: NetworkStoreState; status?: string; rejectionReason?: string }>(
        `/api/network/allocations/${encodeURIComponent(allocationId)}/action`,
        payload,
      )
        .then((res) => {
          setState(res.state);
          onSuccess?.(res);
        })
        .catch((err: unknown) => {
          showToast("Action failed", err instanceof Error ? err.message : undefined);
        });
    },
    [requireSignedIn, showToast],
  );

  const pauseAllocation = useCallback(
    (allocationId: string) => {
      runAllocAction(allocationId, { action: "pause" }, () =>
        showToast("Allocation paused", "New copied executions are halted."),
      );
    },
    [runAllocAction, showToast],
  );

  const resumeAllocation = useCallback(
    (allocationId: string) => {
      runAllocAction(allocationId, { action: "resume" }, () => showToast("Allocation resumed"));
    },
    [runAllocAction, showToast],
  );

  const revokeAllocation = useCallback(
    (allocationId: string) => {
      runAllocAction(allocationId, { action: "revoke" }, () =>
        showToast("Mandate revoked", "Unused paper capital returned to balance."),
      );
    },
    [runAllocAction, showToast],
  );

  const withdrawAvailableCapital = useCallback(
    (allocationId: string) => {
      runAllocAction(allocationId, { action: "withdraw" }, () =>
        showToast("Unused capital withdrawn", "Returned to your paper balance."),
      );
    },
    [runAllocAction, showToast],
  );

  const approvePendingVersion = useCallback(
    (allocationId: string) => {
      runAllocAction(allocationId, { action: "approve_version" }, () =>
        showToast("Strategy version approved"),
      );
    },
    [runAllocAction, showToast],
  );

  const toggleEmergencyStop = useCallback(() => {
    setState((prev) => {
      const nextStop = !prev.emergencyStopActive;
      showToast(
        nextStop ? "Emergency Stop activated" : "Emergency Stop cleared",
        nextStop ? "All copied executions are halted." : "Mandates may resume when active.",
      );
      return { ...prev, emergencyStopActive: nextStop };
    });
  }, [showToast]);

  const simulateSignal = useCallback(
    (input: { allocationId: string; requestedSizeUsd: number; underlying: string }) => {
      runAllocAction(
        input.allocationId,
        {
          action: "simulate_signal",
          requestedSizeUsd: input.requestedSizeUsd,
          underlying: input.underlying,
        },
        (res) => {
          if (res.status === "EXECUTED") {
            showToast(
              "Execution Preview · Filled",
              `${input.requestedSizeUsd.toFixed(2)} USDG on ${input.underlying}.`,
            );
          } else if (res.status === "REJECTED") {
            showToast("Risk Evaluation · Blocked", res.rejectionReason);
          }
        },
      );
    },
    [runAllocAction, showToast],
  );

  const markNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const value = useMemo<NetworkContextValue>(
    () => ({
      state,
      hydrated,
      toast,
      dismissToast,
      showToast,
      resetDemoState,
      toggleFollow,
      toggleLike,
      toggleBookmark,
      addComment,
      createPost,
      publishAgent,
      publishVersion,
      setAgentStatus,
      createAllocation,
      pauseAllocation,
      resumeAllocation,
      revokeAllocation,
      withdrawAvailableCapital,
      approvePendingVersion,
      toggleEmergencyStop,
      simulateSignal,
      markNotificationsRead,
    }),
    [
      state,
      hydrated,
      toast,
      dismissToast,
      showToast,
      resetDemoState,
      toggleFollow,
      toggleLike,
      toggleBookmark,
      addComment,
      createPost,
      publishAgent,
      publishVersion,
      setAgentStatus,
      createAllocation,
      pauseAllocation,
      resumeAllocation,
      revokeAllocation,
      withdrawAvailableCapital,
      approvePendingVersion,
      toggleEmergencyStop,
      simulateSignal,
      markNotificationsRead,
    ],
  );

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

export function useNetwork(): NetworkContextValue {
  const ctx = useContext(NetworkContext);
  if (!ctx) {
    throw new Error("useNetwork must be used within NetworkProvider.");
  }
  return ctx;
}
