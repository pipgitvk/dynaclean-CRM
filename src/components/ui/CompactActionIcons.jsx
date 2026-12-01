"use client";

import Link from "next/link";

export const compactActionIconButtonClass =
  "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-500 shadow-sm transition hover:shadow";

export function CompactActionGroup({ children, ariaLabel = "Actions" }) {
  return (
    <div
      className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50/90 p-1 shadow-sm"
      role="group"
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
}

export function CompactActionDivider() {
  return <span className="h-5 w-px shrink-0 bg-slate-200" aria-hidden />;
}

export function CompactActionIcon({
  label,
  children,
  className = "",
  badge = null,
  href,
  onClick,
  disabled,
  type = "button",
}) {
  const merged = `${compactActionIconButtonClass} ${className}`.trim();

  if (href) {
    return (
      <Link href={href} title={label} aria-label={label} className={merged}>
        {children}
        {badge}
      </Link>
    );
  }

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`${merged} disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {children}
      {badge}
    </button>
  );
}