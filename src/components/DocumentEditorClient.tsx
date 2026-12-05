"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Eye,
  FileText,
  History,
  ListTree,
  Loader2,
  Lock,
  MessageSquare,
  PenLine,
  Save,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { canEditDocument } from "@/lib/access";
import { extractHeadingsFromTipTap } from "@/lib/toc";
import type {
  DocumentCollaboratorPresence,
  DocumentCommentView,
  DocumentDetail,
  DocumentVersionDetail,
  PresenceStatus,
  PublicUser,
  TipTapDoc,
} from "@/lib/types";
import {
  type AuthorizedMemberInfo,
  POINTER_VISIBLE_WINDOW_MS,
  useRealtimeCollaboration,
} from "@/lib/use-realtime-cursors";
import { validateDocumentTitle } from "@/lib/validation";
import { AccountSwitcherBar } from "./AccountSwitcherBar";
import type { RemoteCollaboratorCursor } from "./CollaborationCursorsExtension";
import { CollaborationPresenceBar } from "./CollaborationPresenceBar";
import { ConfirmDeleteModal } from "./ConfirmDeleteModal";
import { CommentsPanel, TableOfContentsPanel } from "./EditorSidePanels";
import { ExportMenu } from "./ExportMenu";
import { LoginView } from "./LoginView";
import { RichTextEditor } from "./RichTextEditor";
import { ShareModal } from "./ShareModal";
import { VersionHistoryModal } from "./VersionHistoryModal";

interface DocumentEditorClientProps {
  documentId: string;
  initialUser: PublicUser | null;
  initialUsers: PublicUser[];
  initialDocument: DocumentDetail | null;
  initialComments?: DocumentCommentView[];
  initialVersions?: DocumentVersionDetail[];
  initialCollaborators?: DocumentCollaboratorPresence[];
  initialErrorStatus: number | null;
  initialErrorMessage: string | null;
}

type SaveStatus = "saved" | "dirty" | "saving" | "error";

const PRESENCE_HEARTBEAT_CONNECTED_MS = 12_000;
const PRESENCE_HEARTBEAT_FALLBACK_MS = 2_500;
const EDITING_ACTIVITY_WINDOW_MS = 8_000;

export function DocumentEditorClient({
  documentId,
  initialUser,
  initialUsers,
  initialDocument,
  initialComments = [],
  initialVersions = [],
  initialCollaborators = [],
  initialErrorStatus,
  initialErrorMessage,
}: DocumentEditorClientProps) {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(initialUser);
  const [allUsers, setAllUsers] = useState<PublicUser[]>(initialUsers);
  const [doc, setDoc] = useState<DocumentDetail | null>(initialDocument);
  const [errorStatus, setErrorStatus] = useState<number | null>(
    initialErrorStatus
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialErrorMessage
  );

  const [titleInput, setTitleInput] = useState(initialDocument?.title ?? "");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [editorContent, setEditorContent] = useState<TipTapDoc | null>(
    initialDocument?.content ?? null
  );
  // Bumped when restoring a historical version or switching accounts so TipTap resets cleanly
  const [editorRevision, setEditorRevision] = useState(0);
  // Bumped when live typing arrives from a remote collaborator so TipTap updates in-place without losing focus
  const [remoteContentSync, setRemoteContentSync] = useState<{
    content: TipTapDoc;
    revision: number;
  } | null>(null);
  const [jumpToCursorSignal, setJumpToCursorSignal] = useState<{
    tabId: string;
    head: number;
    seq: number;
  } | null>(null);

  const [comments, setComments] =
    useState<DocumentCommentView[]>(initialComments);
  const [versions, setVersions] =
    useState<DocumentVersionDetail[]>(initialVersions);
  const [collaborators, setCollaborators] = useState<
    DocumentCollaboratorPresence[]
  >(initialCollaborators);
  const [selectedQuote, setSelectedQuote] = useState<string | null>(null);

  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Toggle-able Left (Table of Contents) & Right (Comments) side panels on desktop (>= lg)
  const [tocOpen, setTocOpen] = useState(true);
  const [commentsOpen, setCommentsOpen] = useState(true);
  // Slide-over drawer state on mobile/tablet (< lg) so mobile canvas stays clean by default
  const [mobileDrawer, setMobileDrawer] = useState<"toc" | "comments" | null>(
    null
  );

  const tabIdRef = useRef<string>("");
  if (!tabIdRef.current) {
    tabIdRef.current =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `tab-${Math.random().toString(36).slice(2, 10)}`;
  }

  const lastEditActivityAtRef = useRef<number>(0);
  const saveStatusRef = useRef<SaveStatus>("saved");
  const pendingSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDraftRef = useRef<{ title: string; content: TipTapDoc | null }>({
    title: initialDocument?.title ?? "",
    content: initialDocument?.content ?? null,
  });

  useEffect(() => {
    saveStatusRef.current = saveStatus;
  }, [saveStatus]);

  useEffect(() => {
    latestDraftRef.current = { title: titleInput, content: editorContent };
  }, [titleInput, editorContent]);

  useEffect(() => {
    return () => {
      if (pendingSaveTimerRef.current) {
        clearTimeout(pendingSaveTimerRef.current);
      }
    };
  }, []);

  // Lock background scroll and allow Escape to close mobile slide-over drawer
  useEffect(() => {
    if (!mobileDrawer) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMobileDrawer(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileDrawer]);

  const canEdit = doc ? canEditDocument(doc.accessRole) : false;

  const headings = useMemo(
    () => extractHeadingsFromTipTap(editorContent ?? doc?.content ?? null),
    [editorContent, doc?.content]
  );

  const openCommentsCount = useMemo(
    () => comments.filter((c) => !c.resolved).length,
    [comments]
  );

  const authorizedMembers = useMemo(() => {
    const map = new Map<string, AuthorizedMemberInfo>();
    if (!doc) return map;
    map.set(doc.owner.id, { user: doc.owner, accessRole: "owner" });
    for (const share of doc.shares) {
      map.set(share.user.id, {
        user: share.user,
        accessRole: share.permission,
      });
    }
    return map;
  }, [doc]);

  const handleIncomingRemoteDocUpdate = useCallback(
    (payload: { title: string; content: TipTapDoc }) => {
      // Avoid overwriting active local typing
      if (
        saveStatusRef.current === "dirty" ||
        saveStatusRef.current === "saving" ||
        Date.now() - lastEditActivityAtRef.current < 800
      ) {
        return;
      }
      setTitleInput(payload.title);
      setEditorContent(payload.content);
      setDoc((prev) =>
        prev
          ? {
              ...prev,
              title: payload.title,
              content: payload.content,
            }
          : prev
      );
      setRemoteContentSync((prev) => ({
        content: payload.content,
        revision: (prev?.revision ?? 0) + 1,
      }));
    },
    []
  );

  const handleIncomingRemoteSignal = useCallback(
    (kind: "presence" | "comments" | "shares") => {
      if (kind === "presence") {
        void fetch(`/api/documents/${documentId}/presence`, {
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : null))
          .then(
            (data: { collaborators?: DocumentCollaboratorPresence[] } | null) => {
              if (data?.collaborators) {
                setCollaborators(data.collaborators);
              }
            }
          )
          .catch(() => null);
      } else if (kind === "comments") {
        void fetch(`/api/documents/${documentId}/comments`, {
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { comments?: DocumentCommentView[] } | null) => {
            if (data?.comments) {
              setComments(data.comments);
            }
          })
          .catch(() => null);
      } else if (kind === "shares") {
        void fetch(`/api/documents/${documentId}`, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { document?: DocumentDetail } | null) => {
            if (data?.document) {
              setDoc(data.document);
            }
          })
          .catch(() => null);
      }
    },
    [documentId]
  );

  const {
    deviceLabel,
    realtimeConnected,
    remoteCursors,
    localCursorRef,
    publishLocalCursor,
    publishLiveDocUpdate,
    publishSignal,
  } = useRealtimeCollaboration({
    documentId,
    tabId: tabIdRef.current,
    currentUser,
    authorizedMembers,
    serverCollaborators: collaborators,
    canEdit,
    onRemoteDocUpdate: handleIncomingRemoteDocUpdate,
    onRemoteSignal: handleIncomingRemoteSignal,
  });

  const notifyCollabChannel = useCallback(
    (type: "presence" | "comments" | "shares") => {
      publishSignal(type);
    },
    [publishSignal]
  );

  const sendPresenceHeartbeat = useCallback(
    async (explicitStatus?: PresenceStatus) => {
      if (!currentUser || !doc) return;
      const recentlyEdited =
        canEdit &&
        Date.now() - lastEditActivityAtRef.current < EDITING_ACTIVITY_WINDOW_MS;
      const status: PresenceStatus =
        explicitStatus ?? (recentlyEdited ? "editing" : "viewing");

      const cursorSnapshot = localCursorRef.current;
      const pointerFresh =
        cursorSnapshot.pointerX !== null &&
        cursorSnapshot.pointerY !== null &&
        cursorSnapshot.pointerUpdatedAt !== null &&
        Date.now() - cursorSnapshot.pointerUpdatedAt <= POINTER_VISIBLE_WINDOW_MS;

      try {
        const res = await fetch(`/api/documents/${documentId}/presence`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tabId: tabIdRef.current,
            status,
            deviceLabel,
            cursorAnchor: cursorSnapshot.anchor,
            cursorHead: cursorSnapshot.head,
            pointerX: pointerFresh ? cursorSnapshot.pointerX : null,
            pointerY: pointerFresh ? cursorSnapshot.pointerY : null,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          collaborators?: DocumentCollaboratorPresence[];
        };
        if (data.collaborators) {
          setCollaborators(data.collaborators);
        }
      } catch {
        // Ignore transient presence heartbeat errors
      }
    },
    [currentUser, doc, canEdit, documentId, deviceLabel, localCursorRef]
  );

  const removeCurrentTabPresence = useCallback(async () => {
    try {
      await fetch(
        `/api/documents/${documentId}/presence?tabId=${encodeURIComponent(tabIdRef.current)}`,
        {
          method: "DELETE",
          keepalive: true,
        }
      );
      notifyCollabChannel("presence");
    } catch {
      // Ignore cleanup errors during navigation
    }
  }, [documentId, notifyCollabChannel]);

  // Real-time collaboration presence heartbeat (adaptive: 12s when WebSocket live, 2.5s fallback)
  useEffect(() => {
    if (!currentUser || !doc) return;

    void sendPresenceHeartbeat();
    notifyCollabChannel("presence");

    const intervalMs = realtimeConnected
      ? PRESENCE_HEARTBEAT_CONNECTED_MS
      : PRESENCE_HEARTBEAT_FALLBACK_MS;

    const interval = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void sendPresenceHeartbeat();
    }, intervalMs);

    function handlePageHide() {
      void fetch(
        `/api/documents/${documentId}/presence?tabId=${encodeURIComponent(tabIdRef.current)}`,
        {
          method: "DELETE",
          keepalive: true,
        }
      ).catch(() => null);
    }

    window.addEventListener("pagehide", handlePageHide);

    return () => {
      clearInterval(interval);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [
    currentUser?.id,
    doc?.id,
    documentId,
    realtimeConnected,
    sendPresenceHeartbeat,
    notifyCollabChannel,
  ]);

  const markEditingActivity = useCallback(() => {
    if (!canEdit) return;
    const now = Date.now();
    const wasIdle =
      now - lastEditActivityAtRef.current >= EDITING_ACTIVITY_WINDOW_MS;
    lastEditActivityAtRef.current = now;
    publishLocalCursor({ status: "editing" });
    if (wasIdle) {
      void sendPresenceHeartbeat("editing").then(() => {
        notifyCollabChannel("presence");
      });
    }
  }, [canEdit, publishLocalCursor, sendPresenceHeartbeat, notifyCollabChannel]);

  const persistChanges = useCallback(
    async (
      draftTitle: string,
      draftContent: TipTapDoc | null,
      checkpointReason?: string
    ) => {
      if (!doc || !canEditDocument(doc.accessRole)) return false;

      const titleCheck = validateDocumentTitle(draftTitle);
      if (!titleCheck.ok) {
        setTitleError(titleCheck.error);
        setSaveStatus("error");
        setSaveError(titleCheck.error);
        return false;
      }

      setTitleError(null);
      setSaveError(null);
      setSaveStatus("saving");

      try {
        const res = await fetch(`/api/documents/${documentId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: titleCheck.value,
            content: draftContent ?? doc.content,
            checkpointReason,
          }),
        });
        const data = (await res.json()) as {
          document?: DocumentDetail;
          error?: string;
        };

        if (!res.ok || !data.document) {
          setSaveStatus("error");
          setSaveError(data.error ?? "Failed to save changes.");
          return false;
        }

        setDoc(data.document);
        setTitleInput(data.document.title);
        setSaveStatus("saved");
        publishLiveDocUpdate(
          data.document.title,
          data.document.content,
          true
        );
        return true;
      } catch {
        setSaveStatus("error");
        setSaveError(
          "Network error while saving. Click Retry save when reconnected."
        );
        return false;
      }
    },
    [doc, documentId, publishLiveDocUpdate]
  );

  const scheduleAutosave = useCallback(
    (nextTitle: string, nextContent: TipTapDoc | null) => {
      if (pendingSaveTimerRef.current) {
        clearTimeout(pendingSaveTimerRef.current);
      }
      setSaveStatus("dirty");
      pendingSaveTimerRef.current = setTimeout(() => {
        void persistChanges(nextTitle, nextContent, "Autosave checkpoint");
      }, 1000);
    },
    [persistChanges]
  );

  // Cmd/Ctrl+S keyboard shortcut for immediate manual checkpoint save
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!canEdit) return;
        if (pendingSaveTimerRef.current) {
          clearTimeout(pendingSaveTimerRef.current);
        }
        void persistChanges(
          latestDraftRef.current.title,
          latestDraftRef.current.content,
          "Manual save"
        );
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canEdit, persistChanges]);

  // Warn before closing tab if unsaved edits exist
  useEffect(() => {
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (saveStatus === "dirty" || saveStatus === "saving") {
        e.preventDefault();
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [saveStatus]);

  const reloadForActiveSession = useCallback(async () => {
    const [meRes, docRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch(`/api/documents/${documentId}`, { cache: "no-store" }),
    ]);

    const meData = (await meRes.json()) as {
      currentUser: PublicUser | null;
      users: PublicUser[];
    };
    setCurrentUser(meData.currentUser);
    setAllUsers(meData.users ?? []);

    if (!meData.currentUser) {
      setDoc(null);
      setComments([]);
      setVersions([]);
      setCollaborators([]);
      return;
    }

    const docData = (await docRes.json()) as {
      document?: DocumentDetail;
      error?: string;
    };

    if (!docRes.ok || !docData.document) {
      setDoc(null);
      setComments([]);
      setVersions([]);
      setCollaborators([]);
      setErrorStatus(docRes.status);
      setErrorMessage(
        docData.error ?? "Unable to load this document for the selected user."
      );
      return;
    }

    const [commentsRes, versionsRes, presenceRes] = await Promise.all([
      fetch(`/api/documents/${documentId}/comments`, { cache: "no-store" }),
      fetch(`/api/documents/${documentId}/versions`, { cache: "no-store" }),
      fetch(`/api/documents/${documentId}/presence`, { cache: "no-store" }),
    ]);

    const commentsData = commentsRes.ok
      ? ((await commentsRes.json()) as { comments?: DocumentCommentView[] })
      : {};
    const versionsData = versionsRes.ok
      ? ((await versionsRes.json()) as { versions?: DocumentVersionDetail[] })
      : {};
    const presenceData = presenceRes.ok
      ? ((await presenceRes.json()) as {
          collaborators?: DocumentCollaboratorPresence[];
        })
      : {};

    setErrorStatus(null);
    setErrorMessage(null);
    setDoc(docData.document);
    setTitleInput(docData.document.title);
    setEditorContent(docData.document.content);
    setEditorRevision((prev) => prev + 1);
    setComments(commentsData.comments ?? []);
    setVersions(versionsData.versions ?? []);
    setCollaborators(presenceData.collaborators ?? []);
    setSelectedQuote(null);
    setSaveStatus("saved");
    setSaveError(null);
    setTitleError(null);
  }, [documentId]);

  const flushUnsavedChanges = useCallback(async () => {
    if (canEdit && saveStatus === "dirty") {
      if (pendingSaveTimerRef.current) {
        clearTimeout(pendingSaveTimerRef.current);
      }
      await persistChanges(
        latestDraftRef.current.title,
        latestDraftRef.current.content,
        "Autosave checkpoint"
      );
    }
  }, [canEdit, saveStatus, persistChanges]);

  const handleSwitchUser = async (userId: string) => {
    await flushUnsavedChanges();
    await removeCurrentTabPresence();
    lastEditActivityAtRef.current = 0;

    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ demoUserId: userId }),
    });
    if (res.ok) {
      await reloadForActiveSession();
    }
  };

  const handleLogout = async () => {
    await flushUnsavedChanges();
    await removeCurrentTabPresence();
    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentUser(null);
    setDoc(null);
    setComments([]);
    setVersions([]);
    setCollaborators([]);
  };

  const handleConfirmDelete = async () => {
    if (!doc || !doc.isOwner) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeleteModalOpen(false);
        router.push("/");
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setSaveError(data.error ?? "Failed to delete document.");
        setDeleteModalOpen(false);
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleToc = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileDrawer((prev) => (prev === "toc" ? null : "toc"));
    } else {
      setTocOpen((prev) => !prev);
    }
  };

  const handleToggleComments = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileDrawer((prev) => (prev === "comments" ? null : "comments"));
    } else {
      setCommentsOpen((prev) => !prev);
    }
  };

  const handleImmediateSave = () => {
    if (pendingSaveTimerRef.current) {
      clearTimeout(pendingSaveTimerRef.current);
    }
    void persistChanges(titleInput, editorContent, "Manual save");
  };

  const handleCommentsChange = useCallback(
    (nextComments: DocumentCommentView[]) => {
      setComments(nextComments);
      notifyCollabChannel("comments");
    },
    [notifyCollabChannel]
  );

  const handleVersionRestored = useCallback(
    (payload: {
      document: DocumentDetail;
      versions: DocumentVersionDetail[];
    }) => {
      if (pendingSaveTimerRef.current) {
        clearTimeout(pendingSaveTimerRef.current);
      }
      setDoc(payload.document);
      setTitleInput(payload.document.title);
      setEditorContent(payload.document.content);
      setVersions(payload.versions);
      setEditorRevision((prev) => prev + 1);
      setSaveStatus("saved");
      setSaveError(null);
      setTitleError(null);
      publishLiveDocUpdate(
        payload.document.title,
        payload.document.content,
        true
      );
    },
    [publishLiveDocUpdate]
  );

  const handleJumpToCollaboratorCursor = useCallback(
    (cursor: RemoteCollaboratorCursor) => {
      setJumpToCursorSignal((prev) => ({
        tabId: cursor.tabId,
        head: cursor.head,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    []
  );

  if (!currentUser) {
    return (
      <LoginView
        users={allUsers}
        onAuthenticated={() => {
          void reloadForActiveSession();
        }}
      />
    );
  }

  // Unauthorized (403) or Missing (404) State — keeps AccountSwitcherBar visible!
  if (!doc) {
    return (
      <div className="min-h-dvh bg-[#fafafa]">
        <AccountSwitcherBar
          currentUser={currentUser}
          allUsers={allUsers}
          onSwitchUser={handleSwitchUser}
          onLogout={handleLogout}
        />

        <main
          id="main-content"
          className="mx-auto max-w-lg px-4 py-12 text-center sm:py-16"
        >
          <div className="rounded-xl border border-zinc-200/80 bg-white p-6 sm:p-8">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200/80 bg-zinc-50 text-zinc-600">
              <Lock className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-lg font-medium text-zinc-900">
              {errorStatus === 403 ? "Access restricted" : "Document not found"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600">
              {errorMessage ??
                "You do not have access to view this document with the current account."}
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              Signed in as{" "}
              <strong className="font-medium text-zinc-800">
                {currentUser.name}
              </strong>{" "}
              ({currentUser.email}). Switch accounts in the top-right menu or
              return to your workspace.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <Link
                href="/"
                className="pressable inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <ArrowLeft
                  className="h-4 w-4"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                Back to documents
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const spaciousCanvas = !tocOpen || !commentsOpen;
  const mobileTocActive = mobileDrawer === "toc";
  const mobileCommentsActive = mobileDrawer === "comments";

  return (
    <div className="min-h-dvh bg-[#fafafa]">
      <AccountSwitcherBar
        currentUser={currentUser}
        allUsers={allUsers}
        onSwitchUser={handleSwitchUser}
        onLogout={handleLogout}
        maxWidthClass="max-w-[1440px]"
        leftSlot={
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Link
              href="/"
              title="Back to all documents"
              aria-label="Back to all documents"
              className="pressable flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
            >
              <ArrowLeft
                className="h-4 w-4"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </Link>

            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                {canEdit ? (
                  <input
                    type="text"
                    name="document-title"
                    autoComplete="off"
                    value={titleInput}
                    maxLength={200}
                    placeholder="Untitled document…"
                    aria-label="Document title"
                    data-testid="document-title-input"
                    onChange={(e) => {
                      const next = e.target.value;
                      setTitleInput(next);
                      markEditingActivity();
                      if (!next.trim()) {
                        setTitleError("Document title cannot be empty.");
                      } else {
                        setTitleError(null);
                        if (editorContent) {
                          publishLiveDocUpdate(next, editorContent);
                        }
                        scheduleAutosave(next, editorContent);
                      }
                    }}
                    onBlur={() => {
                      if (!titleInput.trim()) {
                        setTitleInput(doc.title);
                        setTitleError(null);
                        return;
                      }
                      if (titleInput.trim() !== doc.title) {
                        if (pendingSaveTimerRef.current) {
                          clearTimeout(pendingSaveTimerRef.current);
                        }
                        void persistChanges(
                          titleInput,
                          editorContent,
                          "Autosave checkpoint"
                        );
                      }
                    }}
                    className={`w-full min-w-0 truncate rounded-md border px-1.5 py-0.5 text-[15px] font-medium tracking-tight text-zinc-900 transition-colors focus:bg-white focus-visible:ring-2 focus-visible:outline-none sm:w-auto sm:max-w-xs sm:px-2 lg:max-w-sm ${
                      titleError
                        ? "border-red-400 bg-red-50/40 focus-visible:ring-red-500/20"
                        : "border-transparent bg-transparent hover:border-zinc-200 focus:border-zinc-900 focus-visible:ring-zinc-900/15"
                    }`}
                  />
                ) : (
                  <h1 className="min-w-0 truncate px-1 text-[15px] font-medium tracking-tight text-zinc-900">
                    {doc.title}
                  </h1>
                )}

                {/* Quiet Monochrome Ownership / Shared Distinction Pill (lg+ so title stays spacious on smaller screens) */}
                {doc.isOwner ? (
                  <span className="hidden shrink-0 items-center gap-1 rounded border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-600 lg:inline-flex">
                    <User
                      className="h-3 w-3 text-zinc-400"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    Owner
                  </span>
                ) : doc.accessRole === "edit" ? (
                  <span className="hidden shrink-0 items-center gap-1 rounded border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-600 lg:inline-flex">
                    <PenLine
                      className="h-3 w-3 text-zinc-400"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    {doc.owner.name} · Can edit
                  </span>
                ) : (
                  <span className="hidden shrink-0 items-center gap-1 rounded border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-600 lg:inline-flex">
                    <Eye
                      className="h-3 w-3 text-zinc-400"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    {doc.owner.name} · View only
                  </span>
                )}

                {doc.sourceFileName ? (
                  <span className="font-mono-meta hidden shrink-0 items-center gap-1 rounded border border-zinc-200/70 bg-[#fafafa] px-1.5 py-0.5 text-[11px] text-zinc-500 2xl:inline-flex">
                    <FileText
                      className="h-3 w-3 text-zinc-400"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    {doc.sourceFileName}
                  </span>
                ) : null}
              </div>

              {titleError ? (
                <p role="alert" className="truncate px-1.5 text-xs text-red-600">
                  {titleError}
                </p>
              ) : null}
            </div>
          </div>
        }
        rightActions={
          <div className="flex items-center gap-1.5">
            {/* Tablet/Desktop Controls (md+) — moved to clean sub-bar on mobile (< md) to prevent header crowding */}
            <div className="hidden items-center gap-1.5 md:flex">
              <CollaborationPresenceBar
                collaborators={collaborators}
                currentUser={currentUser}
                currentTabId={tabIdRef.current}
                currentDeviceLabel={deviceLabel}
                remoteCursors={remoteCursors}
                realtimeConnected={realtimeConnected}
                onJumpToCursor={handleJumpToCollaboratorCursor}
              />

              <div
                role="group"
                aria-label="Side panels"
                className="flex items-center gap-0.5 rounded-lg border border-zinc-200/90 bg-[#fafafa] p-0.5"
              >
                <button
                  type="button"
                  onClick={handleToggleToc}
                  aria-pressed={tocOpen}
                  title={
                    tocOpen
                      ? "Hide table of contents"
                      : "Show table of contents"
                  }
                  aria-label="Toggle table of contents"
                  data-testid="toggle-toc-panel-button"
                  className={`pressable inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                    mobileTocActive
                      ? "bg-white text-zinc-900 shadow-2xs"
                      : "text-zinc-500 hover:text-zinc-900"
                  } ${
                    tocOpen
                      ? "lg:bg-white lg:text-zinc-900 lg:shadow-2xs"
                      : "lg:bg-transparent lg:text-zinc-500 lg:hover:text-zinc-900"
                  }`}
                >
                  <ListTree
                    className="h-3.5 w-3.5"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <span>Outline</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleComments}
                  aria-pressed={commentsOpen}
                  title={
                    commentsOpen ? "Hide comments panel" : "Show comments panel"
                  }
                  aria-label="Toggle comments panel"
                  data-testid="toggle-comments-panel-button"
                  className={`pressable inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                    mobileCommentsActive
                      ? "bg-white text-zinc-900 shadow-2xs"
                      : "text-zinc-500 hover:text-zinc-900"
                  } ${
                    commentsOpen
                      ? "lg:bg-white lg:text-zinc-900 lg:shadow-2xs"
                      : "lg:bg-transparent lg:text-zinc-500 lg:hover:text-zinc-900"
                  }`}
                >
                  <MessageSquare
                    className="h-3.5 w-3.5"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <span>Comments</span>
                  {openCommentsCount > 0 ? (
                    <span className="font-mono-meta tabular-nums rounded bg-zinc-200/70 px-1 py-0.2 text-[10px] text-zinc-700">
                      {openCommentsCount}
                    </span>
                  ) : null}
                </button>
              </div>

              {/* Quiet Monochrome Save Status Indicator */}
              {canEdit ? (
                <span
                  aria-live="polite"
                  data-testid="save-status-indicator"
                  className="hidden items-center gap-1 px-1 text-xs text-zinc-500 2xl:inline-flex"
                >
                  {saveStatus === "saving" ? (
                    <>
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin text-zinc-500"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>Saving…</span>
                    </>
                  ) : saveStatus === "saved" ? (
                    <>
                      <Check
                        className="h-3.5 w-3.5 text-zinc-500"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>Saved</span>
                    </>
                  ) : saveStatus === "dirty" ? (
                    <span className="text-zinc-500">Edited</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-red-600">
                      <AlertCircle
                        className="h-3.5 w-3.5"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>Save failed</span>
                    </span>
                  )}
                </span>
              ) : null}

              {/* Explicit Save Button */}
              {canEdit ? (
                <button
                  type="button"
                  disabled={saveStatus === "saving"}
                  onClick={handleImmediateSave}
                  data-testid="save-document-button"
                  title="Save document (Ctrl+S)"
                  aria-label="Save document"
                  className={`pressable inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                    saveStatus === "dirty" || saveStatus === "error"
                      ? "border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800"
                      : "border-zinc-200/90 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  <Save
                    className="h-3.5 w-3.5"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <span className="hidden xl:inline">Save</span>
                </button>
              ) : null}

              {/* Version History Button */}
              <button
                type="button"
                onClick={() => setVersionModalOpen(true)}
                data-testid="open-version-history-button"
                title="Version history"
                aria-label="Open version history"
                className="pressable inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
              >
                <History
                  className="h-3.5 w-3.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="hidden xl:inline">History</span>
              </button>

              {/* Export / Download Dropdown */}
              <ExportMenu
                documentId={doc.id}
                documentTitle={titleInput.trim() || doc.title}
                onBeforeExport={flushUnsavedChanges}
                onExportError={(msg) => setSaveError(msg)}
              />
            </div>

            {/* Share Button (always accessible in Row 1) */}
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              data-testid="open-share-modal-button"
              className="pressable inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 text-xs font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none sm:px-3"
            >
              <Users
                className="h-3.5 w-3.5"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Share</span>
              {doc.shares.length > 0 ? (
                <span className="font-mono-meta tabular-nums rounded bg-white/15 px-1.5 py-0.2 text-[10px]">
                  {doc.shares.length}
                </span>
              ) : null}
            </button>

            {doc.isOwner ? (
              <button
                type="button"
                onClick={() => setDeleteModalOpen(true)}
                title="Delete document"
                aria-label="Delete document"
                className="pressable hidden h-8 w-8 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none md:flex"
              >
                <Trash2
                  className="h-4 w-4"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </button>
            ) : null}
          </div>
        }
        mobileSubBar={
          <>
            {/* Left of Mobile Sub-bar: Outline & Comments Drawer Toggles */}
            <div
              role="group"
              aria-label="Document panels"
              className="flex items-center gap-0.5 rounded-lg border border-zinc-200/90 bg-[#fafafa] p-0.5"
            >
              <button
                type="button"
                onClick={() =>
                  setMobileDrawer((prev) => (prev === "toc" ? null : "toc"))
                }
                aria-pressed={mobileTocActive}
                data-testid="mobile-toggle-toc-button"
                className={`pressable inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none sm:px-2 ${
                  mobileTocActive
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                <ListTree
                  className="h-3.5 w-3.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>Outline</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setMobileDrawer((prev) =>
                    prev === "comments" ? null : "comments"
                  )
                }
                aria-pressed={mobileCommentsActive}
                data-testid="mobile-toggle-comments-button"
                className={`pressable inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none sm:px-2 ${
                  mobileCommentsActive
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                <MessageSquare
                  className="h-3.5 w-3.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>Comments</span>
                {openCommentsCount > 0 ? (
                  <span className="font-mono-meta tabular-nums rounded bg-zinc-200/70 px-1 text-[10px] text-zinc-700">
                    {openCommentsCount}
                  </span>
                ) : null}
              </button>
            </div>

            {/* Right of Mobile Sub-bar: Presence, Save, History, Export & Delete */}
            <div className="flex items-center gap-1">
              <CollaborationPresenceBar
                collaborators={collaborators}
                currentUser={currentUser}
                currentTabId={tabIdRef.current}
                currentDeviceLabel={deviceLabel}
                remoteCursors={remoteCursors}
                realtimeConnected={realtimeConnected}
                onJumpToCursor={handleJumpToCollaboratorCursor}
                compact
                testId="mobile-collaboration-presence-bar"
              />

              {canEdit ? (
                <button
                  type="button"
                  disabled={saveStatus === "saving"}
                  onClick={handleImmediateSave}
                  data-testid="mobile-save-document-button"
                  title="Save document"
                  aria-label="Save document"
                  className={`pressable inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                    saveStatus === "dirty" || saveStatus === "error"
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200/90 bg-white text-zinc-700"
                  }`}
                >
                  {saveStatus === "saving" ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  ) : (
                    <Save
                      className="h-3.5 w-3.5"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  )}
                  <span className="hidden text-[11px] sm:inline">
                    {saveStatus === "saving"
                      ? "Saving"
                      : saveStatus === "dirty"
                        ? "Save"
                        : "Saved"}
                  </span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => setVersionModalOpen(true)}
                data-testid="mobile-version-history-button"
                title="Version history"
                aria-label="Open version history"
                className="pressable flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
              >
                <History
                  className="h-3.5 w-3.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </button>

              <ExportMenu
                documentId={doc.id}
                documentTitle={titleInput.trim() || doc.title}
                onBeforeExport={flushUnsavedChanges}
                onExportError={(msg) => setSaveError(msg)}
                testId="mobile-export-menu-button"
              />

              {doc.isOwner ? (
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(true)}
                  title="Delete document"
                  aria-label="Delete document"
                  className="pressable flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
                >
                  <Trash2
                    className="h-3.5 w-3.5"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </button>
              ) : null}
            </div>
          </>
        }
      />

      <main
        id="main-content"
        className="mx-auto max-w-[1440px] px-3 sm:px-6"
      >
        {saveError ? (
          <div className="mx-auto mt-3 max-w-3xl sm:mt-4">
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs text-red-700"
            >
              <span>{saveError}</span>
              <button
                type="button"
                onClick={() =>
                  void persistChanges(
                    titleInput,
                    editorContent,
                    "Manual save"
                  )
                }
                className="pressable shrink-0 rounded-md bg-zinc-900 px-2.5 py-1 font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
              >
                Retry save
              </button>
            </div>
          </div>
        ) : null}

        {/* 3-Column Toggle-able Workspace Layout */}
        <div className="flex items-start justify-center gap-6 pt-3 sm:pt-6">
          {/* Left Side Panel: Table of Contents (Desktop >= lg) */}
          {tocOpen ? (
            <div className="sticky top-[74px] hidden w-64 shrink-0 lg:block">
              <TableOfContentsPanel
                headings={headings}
                onHide={() => setTocOpen(false)}
              />
            </div>
          ) : null}

          {/* Center Column: Spacious Document Canvas */}
          <div className="min-w-0 flex-1">
            <RichTextEditor
              key={`${doc.id}-${editorRevision}`}
              documentId={doc.id}
              initialContent={doc.content}
              editable={canEdit}
              spacious={spaciousCanvas}
              remoteCursors={remoteCursors}
              remoteContentSync={remoteContentSync}
              jumpToCursorSignal={jumpToCursorSignal}
              onSelectionQuoteChange={setSelectedQuote}
              onLocalCursorChange={({ anchor, head }) => {
                publishLocalCursor(
                  { anchor, head },
                  { immediate: true, trackPresence: true }
                );
              }}
              onLocalPointerChange={(coords) => {
                publishLocalCursor({
                  pointerX: coords ? coords.xRatio : null,
                  pointerY: coords ? coords.yRatio : null,
                });
              }}
              onChange={(nextContent) => {
                setEditorContent(nextContent);
                markEditingActivity();
                if (canEdit) {
                  publishLiveDocUpdate(
                    latestDraftRef.current.title,
                    nextContent
                  );
                  scheduleAutosave(latestDraftRef.current.title, nextContent);
                }
              }}
            />
          </div>

          {/* Right Side Panel: Comments (Desktop >= lg) */}
          {commentsOpen ? (
            <div className="sticky top-[74px] hidden min-h-[320px] w-72 shrink-0 lg:block">
              <CommentsPanel
                documentId={doc.id}
                currentUserId={currentUser.id}
                isDocumentOwner={doc.isOwner}
                canComment={canEdit}
                comments={comments}
                selectedQuote={selectedQuote}
                onClearSelectedQuote={() => setSelectedQuote(null)}
                onCommentsChange={handleCommentsChange}
                onHide={() => setCommentsOpen(false)}
              />
            </div>
          ) : null}
        </div>
      </main>

      {/* Mobile / Tablet Slide-Over Drawer (< lg screens) */}
      {mobileDrawer ? (
        <div
          className="fixed inset-0 z-40 flex bg-zinc-950/35 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={
            mobileDrawer === "toc" ? "Table of contents" : "Comments"
          }
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setMobileDrawer(null);
            }
          }}
        >
          <div
            className={`h-full w-80 max-w-[88vw] pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] px-3 ${
              mobileDrawer === "comments"
                ? "animate-drawer-right ml-auto"
                : "animate-drawer-left mr-auto"
            }`}
          >
            {mobileDrawer === "toc" ? (
              <TableOfContentsPanel
                headings={headings}
                onHide={() => setMobileDrawer(null)}
                onSelectHeading={() => setMobileDrawer(null)}
              />
            ) : (
              <CommentsPanel
                documentId={doc.id}
                currentUserId={currentUser.id}
                isDocumentOwner={doc.isOwner}
                canComment={canEdit}
                comments={comments}
                selectedQuote={selectedQuote}
                onClearSelectedQuote={() => setSelectedQuote(null)}
                onCommentsChange={handleCommentsChange}
                onHide={() => setMobileDrawer(null)}
              />
            )}
          </div>
        </div>
      ) : null}

      <ShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        document={doc}
        allUsers={allUsers}
        onDocumentUpdated={(updated) => {
          setDoc(updated);
          notifyCollabChannel("shares");
        }}
      />

      <VersionHistoryModal
        open={versionModalOpen}
        onClose={() => setVersionModalOpen(false)}
        documentId={doc.id}
        currentTitle={titleInput.trim() || doc.title}
        canEdit={canEdit}
        versions={versions}
        onVersionsChange={setVersions}
        onVersionRestored={handleVersionRestored}
        onBeforeAction={flushUnsavedChanges}
      />

      <ConfirmDeleteModal
        open={deleteModalOpen}
        documentTitle={doc.title}
        busy={deleting}
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
