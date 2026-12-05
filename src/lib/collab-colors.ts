export interface CollaboratorColorTheme {
  /** Solid cursor caret & name badge background (WCAG AA >= 4.5:1 with white text) */
  solid: string;
  /** Translucent inline selection highlight fill */
  selectionBg: string;
  /** Subtle inline selection bottom border */
  selectionBorder: string;
  /** Soft ring tint for presence avatars */
  ringTint: string;
}

export const COLLABORATOR_PALETTE: readonly CollaboratorColorTheme[] = [
  {
    // Royal Blue (Alex Rivera primary)
    solid: "#2563eb",
    selectionBg: "rgba(37, 99, 235, 0.18)",
    selectionBorder: "rgba(37, 99, 235, 0.48)",
    ringTint: "rgba(37, 99, 235, 0.22)",
  },
  {
    // Emerald (Sam Chen primary)
    solid: "#059669",
    selectionBg: "rgba(5, 150, 105, 0.18)",
    selectionBorder: "rgba(5, 150, 105, 0.48)",
    ringTint: "rgba(5, 150, 105, 0.22)",
  },
  {
    // Violet (Priya Patel primary)
    solid: "#7c3aed",
    selectionBg: "rgba(124, 58, 237, 0.18)",
    selectionBorder: "rgba(124, 58, 237, 0.48)",
    ringTint: "rgba(124, 58, 237, 0.22)",
  },
  {
    // Deep Amber / Ochre (Omar Farooq primary)
    solid: "#b45309",
    selectionBg: "rgba(180, 83, 9, 0.18)",
    selectionBorder: "rgba(180, 83, 9, 0.48)",
    ringTint: "rgba(180, 83, 9, 0.22)",
  },
  {
    // Crimson Rose (Multi-device / 5th session)
    solid: "#e11d48",
    selectionBg: "rgba(225, 29, 72, 0.17)",
    selectionBorder: "rgba(225, 29, 72, 0.46)",
    ringTint: "rgba(225, 29, 72, 0.22)",
  },
  {
    // Teal Cyan (Multi-device / 6th session)
    solid: "#0e7490",
    selectionBg: "rgba(14, 116, 144, 0.18)",
    selectionBorder: "rgba(14, 116, 144, 0.48)",
    ringTint: "rgba(14, 116, 144, 0.22)",
  },
  {
    // Indigo (7th session)
    solid: "#4338ca",
    selectionBg: "rgba(67, 56, 202, 0.18)",
    selectionBorder: "rgba(67, 56, 202, 0.48)",
    ringTint: "rgba(67, 56, 202, 0.22)",
  },
  {
    // Burnt Terracotta (8th session)
    solid: "#c2410c",
    selectionBg: "rgba(194, 65, 12, 0.18)",
    selectionBorder: "rgba(194, 65, 12, 0.48)",
    ringTint: "rgba(194, 65, 12, 0.22)",
  },
] as const;

const SEEDED_USER_PALETTE_INDEX: Record<string, number> = {
  "11111111-1111-4111-8111-111111111111": 0, // Alex -> Royal Blue
  "22222222-2222-4222-8222-222222222222": 1, // Sam -> Emerald
  "33333333-3333-4333-8333-333333333333": 2, // Priya -> Violet
  "44444444-4444-4444-8444-444444444444": 3, // Omar -> Amber
};

function hashStringToPositiveInt(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Resolves a deterministic, high-contrast collaborator color theme.
 * - Distinct user accounts get their stable signature color.
 * - Multiple devices signed into the SAME account (e.g. MacBook + iPhone + Linux)
 *   receive distinct palette slots via sessionIndex / tabId so every physical
 *   device's cursor & label stands out clearly.
 */
export function resolveCollaboratorTheme(params: {
  userId: string;
  tabId?: string;
  duplicateUserSessionIndex?: number;
}): CollaboratorColorTheme {
  const baseIdx =
    SEEDED_USER_PALETTE_INDEX[params.userId] ??
    hashStringToPositiveInt(params.userId) % COLLABORATOR_PALETTE.length;

  if (
    typeof params.duplicateUserSessionIndex === "number" &&
    params.duplicateUserSessionIndex > 0
  ) {
    const shifted =
      (baseIdx + params.duplicateUserSessionIndex * 3) %
      COLLABORATOR_PALETTE.length;
    return COLLABORATOR_PALETTE[shifted];
  }

  if (params.tabId && params.duplicateUserSessionIndex === -1) {
    const tabIdx =
      hashStringToPositiveInt(`${params.userId}:${params.tabId}`) %
      COLLABORATOR_PALETTE.length;
    return COLLABORATOR_PALETTE[tabIdx];
  }

  return COLLABORATOR_PALETTE[baseIdx];
}

/**
 * Detects a concise, human-friendly platform label for multi-device cursors
 * (e.g., "Mac", "iPhone", "iPad", "Linux", "Android", "Windows").
 */
export function detectDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Web";

  const ua = navigator.userAgent || "";
  const maxTouchPoints = navigator.maxTouchPoints ?? 0;

  if (/iPhone|iPod/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1)) {
    return "iPad";
  }
  if (/Android/i.test(ua)) return "Android";
  if (/Macintosh|Mac OS X/i.test(ua)) return "Mac";
  if (/Linux/i.test(ua)) return "Linux";
  if (/Win/i.test(ua)) return "Windows";
  return "Web";
}

export function formatCollaboratorCursorLabel(
  userName: string,
  deviceLabel?: string | null
): string {
  const cleanName = userName.trim() || "Collaborator";
  const cleanDevice = deviceLabel?.trim();
  if (!cleanDevice || cleanDevice === "Web") {
    return cleanName;
  }
  return `${cleanName} · ${cleanDevice}`;
}
