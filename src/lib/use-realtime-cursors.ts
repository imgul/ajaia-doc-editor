"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import {
  detectDeviceLabel,
  formatCollaboratorCursorLabel,
  resolveCollaboratorTheme,
} from "./collab-colors";
import type { RemoteCollaboratorCursor } from "@/components/CollaborationCursorsExtension";
import type {
  DocumentAccessRole,
  DocumentCollaboratorPresence,
  PresenceStatus,
  PublicUser,
  TipTapDoc,
} from "./types";

const CURSOR_BROADCAST_THROTTLE_MS = 45; // ~22fps smooth real-time cursor movement
const DOC_BROADCAST_THROTTLE_MS = 180;
const CURSOR_STALE_MS = 40_000;
export const POINTER_VISIBLE_WINDOW_MS = 4_500;
const LOCAL_BROADCAST_CHANNEL = "ajaia-doc-collab-v2";

let browserSupabaseSingleton: SupabaseClient | null | undefined;

function getBrowserRealtimeClient(): SupabaseClient | null {
  if (browserSupabaseSingleton !== undefined) {
    return browserSupabaseSingleton;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    browserSupabaseSingleton = null;
    return null;
  }
  browserSupabaseSingleton = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    realtime: {
      params: {
        eventsPerSecond: 30,
      },
    },
  });
  return browserSupabaseSingleton;
}

interface WireCursorPacket {
  tabId: string;
  userId: string;
  deviceLabel: string;
  status: PresenceStatus;
  anchor: number;
  head: number;
  pointerX: number | null;
  pointerY: number | null;
  pointerUpdatedAt: number | null;
  sentAt: number;
}

interface WireDocUpdatePacket {
  senderTabId: string;
  senderUserId: string;
  title: string;
  content: TipTapDoc;
  sentAt: number;
}

export interface AuthorizedMemberInfo {
  user: PublicUser;
  accessRole: Exclude<DocumentAccessRole, "none">;
}

interface UseRealtimeCollaborationOptions {
  documentId: string;
  tabId: string;
  currentUser: PublicUser | null;
  authorizedMembers: Map<string, AuthorizedMemberInfo>;
  serverCollaborators: DocumentCollaboratorPresence[];
  canEdit: boolean;
  onRemoteDocUpdate: (payload: { title: string; content: TipTapDoc }) => void;
  onRemoteSignal: (kind: "presence" | "comments" | "shares") => void;
}

function clampOffset(value: unknown, fallback = 1): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(2_000_000, Math.floor(num)));
}

function clampRatio(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(1, num));
}

function cleanDevice(raw: unknown): string {
  if (typeof raw !== "string") return "Web";
  const s = raw.replace(/[^a-zA-Z0-9 ._-]/g, "").trim().slice(0, 24);
  return s || "Web";
}

export function useRealtimeCollaboration({
  documentId,
  tabId,
  currentUser,
  authorizedMembers,
  serverCollaborators,
  canEdit,
  onRemoteDocUpdate,
  onRemoteSignal,
}: UseRealtimeCollaborationOptions) {
  const [deviceLabel] = useState<string>(() => detectDeviceLabel());
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [ephemeralCursors, setEphemeralCursors] = useState<
    Map<string, WireCursorPacket>
  >(() => new Map());
  // Tick every 1.5s so idle floating pointers fade cleanly after POINTER_VISIBLE_WINDOW_MS
  const [clockNow, setClockNow] = useState<number>(() => Date.now());

  const supabaseChannelRef = useRef<RealtimeChannel | null>(null);
  const subscribedRef = useRef(false);
  const localBroadcastRef = useRef<BroadcastChannel | null>(null);

  const localCursorRef = useRef<{
    anchor: number;
    head: number;
    pointerX: number | null;
    pointerY: number | null;
    pointerUpdatedAt: number | null;
    status: PresenceStatus;
  }>({
    anchor: 1,
    head: 1,
    pointerX: null,
    pointerY: null,
    pointerUpdatedAt: null,
    status: "viewing",
  });

  const lastCursorSentAtRef = useRef<number>(0);
  const pendingCursorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDocSentAtRef = useRef<number>(0);
  const pendingDocTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const authorizedRef = useRef(authorizedMembers);
  const onRemoteDocUpdateRef = useRef(onRemoteDocUpdate);
  const onRemoteSignalRef = useRef(onRemoteSignal);

  useEffect(() => {
    authorizedRef.current = authorizedMembers;
  }, [authorizedMembers]);

  useEffect(() => {
    onRemoteDocUpdateRef.current = onRemoteDocUpdate;
  }, [onRemoteDocUpdate]);

  useEffect(() => {
    onRemoteSignalRef.current = onRemoteSignal;
  }, [onRemoteSignal]);

  const buildCurrentWireCursor = useCallback((): WireCursorPacket | null => {
    if (!currentUser) return null;
    const c = localCursorRef.current;
    return {
      tabId,
      userId: currentUser.id,
      deviceLabel,
      status: canEdit ? c.status : "viewing",
      anchor: c.anchor,
      head: c.head,
      pointerX: c.pointerX,
      pointerY: c.pointerY,
      pointerUpdatedAt: c.pointerUpdatedAt,
      sentAt: Date.now(),
    };
  }, [currentUser, tabId, deviceLabel, canEdit]);

  const lastPresenceTrackAtRef = useRef<number>(0);

  const sendWireCursorNow = useCallback(
    (alsoTrackPresence = false) => {
      const packet = buildCurrentWireCursor();
      if (!packet) return;
      const now = Date.now();
      lastCursorSentAtRef.current = now;

      try {
        localBroadcastRef.current?.postMessage({
          kind: "cursor",
          documentId,
          packet,
        });
      } catch {
        // Ignore BroadcastChannel errors
      }

      const ch = supabaseChannelRef.current;
      if (ch && subscribedRef.current) {
        void ch.send({
          type: "broadcast",
          event: "cursor",
          payload: packet,
        });
        if (alsoTrackPresence || now - lastPresenceTrackAtRef.current > 2_000) {
          lastPresenceTrackAtRef.current = now;
          void ch.track({
            tabId: packet.tabId,
            userId: packet.userId,
            deviceLabel: packet.deviceLabel,
            status: packet.status,
            anchor: packet.anchor,
            head: packet.head,
            sentAt: packet.sentAt,
          });
        }
      }
    },
    [buildCurrentWireCursor, documentId]
  );

  const publishLocalCursor = useCallback(
    (
      partial: {
        anchor?: number;
        head?: number;
        pointerX?: number | null;
        pointerY?: number | null;
        status?: PresenceStatus;
      },
      options?: { immediate?: boolean; trackPresence?: boolean }
    ) => {
      const cur = localCursorRef.current;
      if (partial.anchor !== undefined) cur.anchor = clampOffset(partial.anchor, cur.anchor);
      if (partial.head !== undefined) cur.head = clampOffset(partial.head, cur.head);
      if (partial.pointerX !== undefined) {
        cur.pointerX = partial.pointerX;
        cur.pointerUpdatedAt = partial.pointerX !== null ? Date.now() : null;
      }
      if (partial.pointerY !== undefined) {
        cur.pointerY = partial.pointerY;
        cur.pointerUpdatedAt = partial.pointerY !== null ? Date.now() : null;
      }
      if (partial.status !== undefined) {
        cur.status = canEdit ? partial.status : "viewing";
      }

      const now = Date.now();
      const elapsed = now - lastCursorSentAtRef.current;
      const track = Boolean(options?.trackPresence);

      if (options?.immediate || elapsed >= CURSOR_BROADCAST_THROTTLE_MS) {
        if (pendingCursorTimerRef.current) {
          clearTimeout(pendingCursorTimerRef.current);
          pendingCursorTimerRef.current = null;
        }
        sendWireCursorNow(track);
      } else if (!pendingCursorTimerRef.current) {
        pendingCursorTimerRef.current = setTimeout(() => {
          pendingCursorTimerRef.current = null;
          sendWireCursorNow(track);
        }, CURSOR_BROADCAST_THROTTLE_MS - elapsed);
      }
    },
    [canEdit, sendWireCursorNow]
  );

  const publishLiveDocUpdate = useCallback(
    (title: string, content: TipTapDoc, immediate = false) => {
      if (!currentUser || !canEdit) return;

      const dispatchNow = () => {
        lastDocSentAtRef.current = Date.now();
        const packet: WireDocUpdatePacket = {
          senderTabId: tabId,
          senderUserId: currentUser.id,
          title,
          content,
          sentAt: Date.now(),
        };
        try {
          localBroadcastRef.current?.postMessage({
            kind: "doc_update",
            documentId,
            packet,
          });
        } catch {
          // Ignore
        }
        const ch = supabaseChannelRef.current;
        if (ch && subscribedRef.current) {
          void ch.send({
            type: "broadcast",
            event: "doc_update",
            payload: packet,
          });
        }
      };

      const elapsed = Date.now() - lastDocSentAtRef.current;
      if (immediate || elapsed >= DOC_BROADCAST_THROTTLE_MS) {
        if (pendingDocTimerRef.current) {
          clearTimeout(pendingDocTimerRef.current);
          pendingDocTimerRef.current = null;
        }
        dispatchNow();
      } else {
        if (pendingDocTimerRef.current) {
          clearTimeout(pendingDocTimerRef.current);
        }
        pendingDocTimerRef.current = setTimeout(() => {
          pendingDocTimerRef.current = null;
          dispatchNow();
        }, DOC_BROADCAST_THROTTLE_MS - elapsed);
      }
    },
    [currentUser, canEdit, tabId, documentId]
  );

  const publishSignal = useCallback(
    (signalKind: "presence" | "comments" | "shares") => {
      try {
        localBroadcastRef.current?.postMessage({
          kind: "signal",
          documentId,
          senderTabId: tabId,
          signalKind,
        });
      } catch {
        // Ignore
      }
      const ch = supabaseChannelRef.current;
      if (ch && subscribedRef.current) {
        void ch.send({
          type: "broadcast",
          event: "signal",
          payload: { senderTabId: tabId, signalKind },
        });
      }
    },
    [documentId, tabId]
  );

  const ingestIncomingCursor = useCallback(
    (raw: unknown) => {
      if (!raw || typeof raw !== "object") return;
      const candidate = raw as Partial<WireCursorPacket>;
      if (
        typeof candidate.tabId !== "string" ||
        !candidate.tabId ||
        candidate.tabId === tabId ||
        typeof candidate.userId !== "string"
      ) {
        return;
      }

      // Only accept cursors belonging to authorized document members
      const member = authorizedRef.current.get(candidate.userId);
      if (!member) return;

      const clampedStatus: PresenceStatus =
        member.accessRole === "view"
          ? "viewing"
          : candidate.status === "editing"
            ? "editing"
            : "viewing";

      const now = Date.now();
      const ptrX = clampRatio(candidate.pointerX);
      const ptrY = clampRatio(candidate.pointerY);

      const sanitized: WireCursorPacket = {
        tabId: candidate.tabId.slice(0, 80),
        userId: member.user.id,
        deviceLabel: cleanDevice(candidate.deviceLabel),
        status: clampedStatus,
        anchor: clampOffset(candidate.anchor, 1),
        head: clampOffset(candidate.head, 1),
        pointerX: ptrX,
        pointerY: ptrY,
        pointerUpdatedAt:
          ptrX !== null && ptrY !== null
            ? typeof candidate.pointerUpdatedAt === "number"
              ? Math.min(now, candidate.pointerUpdatedAt)
              : now
            : null,
        sentAt: now,
      };

      setEphemeralCursors((prev) => {
        const next = new Map(prev);
        next.set(sanitized.tabId, sanitized);
        return next;
      });
    },
    [tabId]
  );

  // Periodic clock tick & stale ephemeral cursor pruning
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setClockNow(now);
      setEphemeralCursors((prev) => {
        let changed = false;
        const next = new Map<string, WireCursorPacket>();
        for (const [k, v] of prev.entries()) {
          if (now - v.sentAt <= CURSOR_STALE_MS) {
            next.set(k, v);
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1500);
    return () => clearInterval(timer);
  }, []);

  // Connect Supabase Realtime WebSocket Channel + Local BroadcastChannel
  useEffect(() => {
    if (!currentUser) {
      setRealtimeConnected(false);
      setEphemeralCursors(new Map());
      return;
    }

    let localCh: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        localCh = new BroadcastChannel(LOCAL_BROADCAST_CHANNEL);
        localBroadcastRef.current = localCh;
        localCh.onmessage = (ev: MessageEvent) => {
          const msg = ev.data as {
            kind?: string;
            documentId?: string;
            senderTabId?: string;
            signalKind?: "presence" | "comments" | "shares";
            packet?: unknown;
          } | null;
          if (!msg || msg.documentId !== documentId) return;

          if (msg.kind === "cursor") {
            ingestIncomingCursor(msg.packet);
          } else if (msg.kind === "hello" && msg.senderTabId !== tabId) {
            sendWireCursorNow(false);
          } else if (msg.kind === "leave" && typeof msg.senderTabId === "string") {
            setEphemeralCursors((prev) => {
              if (!prev.has(msg.senderTabId!)) return prev;
              const next = new Map(prev);
              next.delete(msg.senderTabId!);
              return next;
            });
          } else if (msg.kind === "doc_update" && msg.packet) {
            const p = msg.packet as Partial<WireDocUpdatePacket>;
            if (
              p.senderTabId &&
              p.senderTabId !== tabId &&
              typeof p.senderUserId === "string" &&
              typeof p.title === "string" &&
              p.content
            ) {
              const member = authorizedRef.current.get(p.senderUserId);
              if (member && member.accessRole !== "view") {
                onRemoteDocUpdateRef.current({
                  title: p.title,
                  content: p.content,
                });
              }
            }
          } else if (
            msg.kind === "signal" &&
            msg.senderTabId !== tabId &&
            msg.signalKind
          ) {
            onRemoteSignalRef.current(msg.signalKind);
          }
        };
        localCh.postMessage({
          kind: "hello",
          documentId,
          senderTabId: tabId,
        });
      } catch {
        localCh = null;
      }
    }

    const supabase = getBrowserRealtimeClient();
    let rtChannel: RealtimeChannel | null = null;

    if (supabase) {
      rtChannel = supabase.channel(`ajaia-doc:${documentId}`, {
        config: {
          broadcast: { self: false, ack: false },
          presence: { key: tabId },
        },
      });
      supabaseChannelRef.current = rtChannel;

      rtChannel
        .on("broadcast", { event: "cursor" }, ({ payload }) => {
          ingestIncomingCursor(payload);
        })
        .on("broadcast", { event: "hello" }, ({ payload }) => {
          const sender = (payload as { senderTabId?: string } | null)?.senderTabId;
          if (sender && sender !== tabId) {
            sendWireCursorNow(false);
          }
        })
        .on("broadcast", { event: "leave" }, ({ payload }) => {
          const sender = (payload as { senderTabId?: string } | null)?.senderTabId;
          if (sender && sender !== tabId) {
            setEphemeralCursors((prev) => {
              if (!prev.has(sender)) return prev;
              const next = new Map(prev);
              next.delete(sender);
              return next;
            });
          }
        })
        .on("broadcast", { event: "doc_update" }, ({ payload }) => {
          const p = payload as Partial<WireDocUpdatePacket> | null;
          if (
            p &&
            p.senderTabId &&
            p.senderTabId !== tabId &&
            typeof p.senderUserId === "string" &&
            typeof p.title === "string" &&
            p.content
          ) {
            const member = authorizedRef.current.get(p.senderUserId);
            if (member && member.accessRole !== "view") {
              onRemoteDocUpdateRef.current({
                title: p.title,
                content: p.content,
              });
            }
          }
        })
        .on("broadcast", { event: "signal" }, ({ payload }) => {
          const p = payload as {
            senderTabId?: string;
            signalKind?: "presence" | "comments" | "shares";
          } | null;
          if (p && p.senderTabId !== tabId && p.signalKind) {
            onRemoteSignalRef.current(p.signalKind);
          }
        })
        .on("presence", { event: "sync" }, () => {
          if (!rtChannel) return;
          const state = rtChannel.presenceState<{
            tabId?: string;
            userId?: string;
            deviceLabel?: string;
            status?: PresenceStatus;
            anchor?: number;
            head?: number;
            sentAt?: number;
          }>();

          const activePresenceTabIds = new Set<string>();
          setEphemeralCursors((prev) => {
            const next = new Map(prev);
            let changed = false;

            for (const [presenceKey, metas] of Object.entries(state)) {
              const latest = metas[metas.length - 1];
              const entryTabId = (latest?.tabId ?? presenceKey).slice(0, 80);
              if (!entryTabId || entryTabId === tabId) continue;
              if (typeof latest?.userId !== "string") continue;
              const member = authorizedRef.current.get(latest.userId);
              if (!member) continue;

              activePresenceTabIds.add(entryTabId);
              const existing = next.get(entryTabId);
              const presenceSentAt =
                typeof latest.sentAt === "number" ? latest.sentAt : 0;

              // Only seed or advance if we don't already hold a fresher broadcast packet
              if (!existing || presenceSentAt > existing.sentAt) {
                next.set(entryTabId, {
                  tabId: entryTabId,
                  userId: member.user.id,
                  deviceLabel: cleanDevice(latest.deviceLabel),
                  status:
                    member.accessRole === "view"
                      ? "viewing"
                      : latest.status === "editing"
                        ? "editing"
                        : "viewing",
                  anchor: clampOffset(latest.anchor, existing?.anchor ?? 1),
                  head: clampOffset(latest.head, existing?.head ?? 1),
                  pointerX: existing?.pointerX ?? null,
                  pointerY: existing?.pointerY ?? null,
                  pointerUpdatedAt: existing?.pointerUpdatedAt ?? null,
                  sentAt: Math.max(Date.now(), presenceSentAt),
                });
                changed = true;
              }
            }

            // Prune disconnected WebSocket tabs that left Realtime Presence
            for (const existingTabId of Array.from(next.keys())) {
              if (!activePresenceTabIds.has(existingTabId)) {
                const existing = next.get(existingTabId);
                if (!existing || Date.now() - existing.sentAt > 6_000) {
                  next.delete(existingTabId);
                  changed = true;
                }
              }
            }

            return changed ? next : prev;
          });
        })
        .on("presence", { event: "leave" }, ({ key, leftPresences }) => {
          setEphemeralCursors((prev) => {
            const next = new Map(prev);
            let changed = false;
            if (key && next.delete(key)) {
              changed = true;
            }
            for (const left of leftPresences) {
              const leftTab = (left as { tabId?: string }).tabId;
              if (leftTab && next.delete(leftTab)) {
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        })
        .subscribe((status) => {
          const isSub = status === "SUBSCRIBED";
          subscribedRef.current = isSub;
          setRealtimeConnected(isSub);
          if (isSub && rtChannel) {
            sendWireCursorNow(true);
            void rtChannel.send({
              type: "broadcast",
              event: "hello",
              payload: { senderTabId: tabId },
            });
          }
        });
    }

    return () => {
      if (pendingCursorTimerRef.current) {
        clearTimeout(pendingCursorTimerRef.current);
        pendingCursorTimerRef.current = null;
      }
      if (pendingDocTimerRef.current) {
        clearTimeout(pendingDocTimerRef.current);
        pendingDocTimerRef.current = null;
      }
      try {
        localCh?.postMessage({
          kind: "leave",
          documentId,
          senderTabId: tabId,
        });
        localCh?.close();
      } catch {
        // Ignore
      }
      if (localBroadcastRef.current === localCh) {
        localBroadcastRef.current = null;
      }

      if (rtChannel && supabase) {
        if (subscribedRef.current) {
          void rtChannel.send({
            type: "broadcast",
            event: "leave",
            payload: { senderTabId: tabId },
          });
          void rtChannel.untrack();
        }
        subscribedRef.current = false;
        supabaseChannelRef.current = null;
        setRealtimeConnected(false);
        void supabase.removeChannel(rtChannel);
      }
    };
  }, [currentUser, documentId, tabId, ingestIncomingCursor, sendWireCursorNow]);

  // Merge live WebSocket/BroadcastChannel cursors + Server Presence sessions
  const remoteCursors: RemoteCollaboratorCursor[] = useMemo(() => {
    const combinedByTab = new Map<
      string,
      {
        tabId: string;
        user: PublicUser;
        accessRole: Exclude<DocumentAccessRole, "none">;
        status: PresenceStatus;
        deviceLabel: string;
        anchor: number;
        head: number;
        pointer: { xRatio: number; yRatio: number; updatedAt: number } | null;
        updatedAt: number;
      }
    >();

    // 1. Seed from server-verified presence sessions (fallback & SSR snapshot)
    for (const collab of serverCollaborators) {
      for (const sess of collab.sessions ?? []) {
        if (!sess.tabId || sess.tabId === tabId) continue;
        const lastSeenMs = new Date(sess.lastSeenAt).getTime() || clockNow;
        combinedByTab.set(sess.tabId, {
          tabId: sess.tabId,
          user: collab.user,
          accessRole: collab.accessRole,
          status: sess.status,
          deviceLabel: sess.deviceLabel || "Web",
          anchor: sess.cursorAnchor ?? 1,
          head: sess.cursorHead ?? 1,
          pointer:
            sess.pointerX !== null &&
            sess.pointerY !== null &&
            clockNow - lastSeenMs <= POINTER_VISIBLE_WINDOW_MS
              ? {
                  xRatio: sess.pointerX,
                  yRatio: sess.pointerY,
                  updatedAt: lastSeenMs,
                }
              : null,
          updatedAt: lastSeenMs,
        });
      }
    }

    // 2. Overlay fresh low-latency WebSocket / BroadcastChannel cursor packets
    for (const [remoteTabId, packet] of ephemeralCursors.entries()) {
      if (remoteTabId === tabId) continue;
      const member = authorizedMembers.get(packet.userId);
      if (!member) continue;

      const existing = combinedByTab.get(remoteTabId);
      const pointerFresh =
        packet.pointerX !== null &&
        packet.pointerY !== null &&
        packet.pointerUpdatedAt !== null &&
        clockNow - packet.pointerUpdatedAt <= POINTER_VISIBLE_WINDOW_MS;

      combinedByTab.set(remoteTabId, {
        tabId: remoteTabId,
        user: member.user,
        accessRole: member.accessRole,
        status: packet.status,
        deviceLabel: packet.deviceLabel || existing?.deviceLabel || "Web",
        anchor: packet.anchor,
        head: packet.head,
        pointer: pointerFresh
          ? {
              xRatio: packet.pointerX!,
              yRatio: packet.pointerY!,
              updatedAt: packet.pointerUpdatedAt!,
            }
          : null,
        updatedAt: Math.max(packet.sentAt, existing?.updatedAt ?? 0),
      });
    }

    // Count sessions per userId (including current tab) so multi-device sessions get distinct colors!
    const sessionsByUser = new Map<string, string[]>();
    if (currentUser) {
      sessionsByUser.set(currentUser.id, [tabId]);
    }
    for (const item of combinedByTab.values()) {
      const list = sessionsByUser.get(item.user.id) ?? [];
      if (!list.includes(item.tabId)) {
        list.push(item.tabId);
      }
      sessionsByUser.set(item.user.id, list);
    }
    for (const list of sessionsByUser.values()) {
      list.sort();
    }

    const resolved: RemoteCollaboratorCursor[] = [];
    for (const item of combinedByTab.values()) {
      const siblingTabs = sessionsByUser.get(item.user.id) ?? [item.tabId];
      const sessionIndex = Math.max(0, siblingTabs.indexOf(item.tabId));
      const theme = resolveCollaboratorTheme({
        userId: item.user.id,
        tabId: item.tabId,
        duplicateUserSessionIndex: siblingTabs.length > 1 ? sessionIndex : 0,
      });

      resolved.push({
        tabId: item.tabId,
        userId: item.user.id,
        userName: item.user.name,
        label: formatCollaboratorCursorLabel(item.user.name, item.deviceLabel),
        deviceLabel: item.deviceLabel,
        status: item.status,
        theme,
        anchor: item.anchor,
        head: item.head,
        pointer: item.pointer,
        updatedAt: item.updatedAt,
      });
    }

    return resolved.sort((a, b) => a.tabId.localeCompare(b.tabId));
  }, [
    serverCollaborators,
    ephemeralCursors,
    authorizedMembers,
    currentUser,
    tabId,
    clockNow,
  ]);

  return {
    deviceLabel,
    realtimeConnected,
    remoteCursors,
    localCursorRef,
    publishLocalCursor,
    publishLiveDocUpdate,
    publishSignal,
  };
}
