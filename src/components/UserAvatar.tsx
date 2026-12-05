import React from "react";

interface UserAvatarProps {
  name: string;
  color?: string;
  size?: "xs" | "sm" | "md" | "lg";
  emphasis?: "subtle" | "solid";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  xs: "h-5 w-5 text-[10px]",
  sm: "h-6 w-6 text-[11px]",
  md: "h-8 w-8 text-xs",
  lg: "h-10 w-10 text-sm",
};

export function UserAvatar({
  name,
  size = "md",
  emphasis = "subtle",
}: UserAvatarProps) {
  const toneClasses =
    emphasis === "solid"
      ? "bg-zinc-900 text-white"
      : "bg-zinc-100 text-zinc-700 ring-1 ring-inset ring-zinc-200/90";

  return (
    <span
      className={`font-mono-meta inline-flex shrink-0 items-center justify-center rounded-full font-medium tracking-tight select-none ${SIZE_CLASSES[size]} ${toneClasses}`}
      title={name}
    >
      {getInitials(name)}
    </span>
  );
}
