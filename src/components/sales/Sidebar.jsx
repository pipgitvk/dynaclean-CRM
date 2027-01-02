"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { isGemSupportSidebarContext } from "@/lib/gemSupportSidebarContext";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Home,
  FileText,
  Upload,
  ClipboardList,
  ScrollText,
  BookOpen,
  DollarSign,
  FileSignature,
  ShieldCheck,
  ListOrdered,
  FilePlus2,
  PlayCircle,
  Calendar,
  Target,
  MapPin,
  Users,
  User,
  ArrowLeft,
  ShoppingCart,
  FilePlus,
  PackageCheck,
  Package,
  PackagePlus,
  ShoppingBag,
  UserPlus,
  Mail,
  Settings,
  Import,
  Ship,
  Receipt,
  Clock,
  LayoutGrid,
  Grid3x3,
  Briefcase,
  Globe,
  Truck,
  Landmark,
  RotateCcw,
  TrendingUp,
  Gavel,
  BarChart3,
  List,
  Wrench,
  Palette,
  Check,
  Plus,
  LogOut,
} from "lucide-react";

const THEME_PRESETS = [
  { name: "Blue", hex: "#2563eb" },
  { name: "Purple", hex: "#7c3aed" },
  { name: "Emerald", hex: "#059669" },
  { name: "Rose", hex: "#e11d48" },
  { name: "Amber", hex: "#d97706" },
  { name: "Teal", hex: "#0d9488" },
];

const iconMap = {
  Home,
  FileText,
  Upload,
  ClipboardList,
  PlayCircle,
  ScrollText,
  BookOpen,
  DollarSign,
  FileSignature,
  ShieldCheck,
  ListOrdered,
  FilePlus2,
  Calendar,
  Target,
  MapPin,
  Users,
  User,
  UserCircle: User,
  Clock,
  LayoutGrid,
  Grid3x3,
  Receipt,
  ShoppingCart,
  FilePlus,
  PackageCheck,
  Package,
  PackagePlus,
  ShoppingBag,
  UserPlus,
  Mail,
  Settings,
  Import,
  Ship,
  ArrowLeft,
  Briefcase,
  Globe,
  Truck,
  Landmark,
  RotateCcw,
  TrendingUp,
  Gavel,
  BarChart3,
  List,
  Wrench,
};

function isDashboardRootPath(path) {
  const normalized = String(path || "").replace(/\/+$/, "");
  return /^\/(?:(?:empcrm\/)?(?:sales|user|admin|service-head|accounts|hr|digital-marketing|director)-dashboard)$/.test(
    normalized.replace(/^\/+/, "/")
  );
}

function normalizePathForMatch(path) {
  const p = String(path || "").trim();
  if (!p) return "";
  const withoutTrailing = p.replace(/\/+$/, "");
  return withoutTrailing || "/";
}

/** Longest menu path that matches pathname (avoids highlighting dashboard + profile + approvals together). */
function getActiveMenuPath(pathname, paths, options = {}) {
  const normalized = normalizePathForMatch(pathname);
  let best = null;
  let bestLen = -1;

  for (const path of paths || []) {
    const p = normalizePathForMatch(path);
    if (!p) continue;
    if (options.supportContext && /\/gem-crm\/bids(\/|$)/.test(p)) continue;

    let matches = false;  
    if (isDashboardRootPath(p)) {
      matches = normalized === p;
    } else {
      matches = normalized === p || normalized.startsWith(`${p}/`);
    }

    if (matches && p.length > bestLen) {
      best = p;
      bestLen = p.length;
    }
  }

  return best;
}

function isPathActive(pathname, path, peerPaths, options = {}) {
  if (!path) return false;
  const p = normalizePathForMatch(path);

  if (options.supportContext) {
    if (/\/gem-crm\/bids(\/|$)/.test(p)) return false;
    if (/\/gem-crm\/support$/.test(p)) return true;
  }

  if (Array.isArray(peerPaths) && peerPaths.length > 0) {
    return getActiveMenuPath(pathname, peerPaths, options) === p;
  }

  if (isDashboardRootPath(p)) {
    return normalizePathForMatch(pathname) === p;
  }
  const normalized = normalizePathForMatch(pathname);
  return normalized === p || normalized.startsWith(`${p}/`);
}

export default function SalesSidebar({
  isOpen,
  menuItems,
  onCloseSidebar,
  onToggleSidebar,
  showBackButton,
  backButtonPath,
  showBackToUserCrm = false,
  enableSalesTheme = false,
  accentHex = "#2563eb",
  onAccentChange,
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleLogout = async () => {
    try {
      await fetch("/api/logout", { method: "POST" });
      if (typeof window !== "undefined") {
        window.localStorage.removeItem("username");
      }
    } catch (err) {
      console.error("Logout failed", err);
    } finally {
      router.push("/login");
    }
  };
  const supportContext = isGemSupportSidebarContext(pathname, searchParams);
  const navOptions = { supportContext };
  const [openMenus, setOpenMenus] = useState({});
  const [username, setUsername] = useState("");
  const [themePickerOpen, setThemePickerOpen] = useState(false);

  useEffect(() => {
    fetch("/api/me", { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (data?.username) setUsername(data.username);
      })
      .catch(() => { });
  }, []);

  const handleLinkClick = () => {
    if (
      typeof window !== "undefined" &&
      window.innerWidth < 1024 &&
      onCloseSidebar
    ) {
      onCloseSidebar();
    }
  };

  const renderMenuList = (items, parentKey = "", depth = 0) => {
    const peerPaths = (items || [])
      .filter((entry) => !entry.children?.length)
      .map((entry) => entry.path)
      .filter(Boolean);

    return items.map((item, idx) => {
      const keyBase = parentKey ? `${parentKey}-` : "";
      const itemKey = `${keyBase}${item.path || item.name || idx}`;
      const Icon = iconMap[item.icon] || null;

      if (item.children?.length) {
        const childPaths = item.children.map((child) => child.path).filter(Boolean);
        const childActive = childPaths.some((childPath) =>
          isPathActive(pathname, childPath, childPaths, navOptions),
        );
        const isSubOpen =
          openMenus[item.name] !== undefined
            ? openMenus[item.name]
            : childActive;
        const groupActive = childActive;

        return (
          <li key={itemKey}>
            <button
              type="button"
              onClick={() => {
                const currentlyOpen =
                  openMenus[item.name] !== undefined
                    ? openMenus[item.name]
                    : childActive;
                setOpenMenus((prev) => ({
                  ...prev,
                  [item.name]: !currentlyOpen,
                }));
              }}
              className={clsx(
                "flex w-full items-center gap-3 px-3 py-2.5 text-sm transition-colors",
                enableSalesTheme
                  ? clsx(
                      "rounded-xl",
                      groupActive
                        ? "sales-theme-group-active font-bold"
                        : "font-semibold text-slate-800 hover:bg-slate-100/80 hover:text-slate-900"
                    )
                  : clsx(
                      "rounded-lg gap-2.5 font-medium",
                      groupActive
                        ? "bg-violet-600/25 text-white"
                        : "text-slate-200 hover:bg-white/10 hover:text-white"
                    )
              )}
            >
              {Icon && (
                <Icon
                  size={18}
                  className={clsx(
                    "shrink-0",
                    enableSalesTheme
                      ? groupActive
                        ? "sales-theme-accent-text"
                        : "text-slate-500"
                      : "opacity-90"
                  )}
                />
              )}
              <span className="min-w-0 flex-1 truncate text-left">{item.name}</span>
              {isSubOpen ? (
                <ChevronDown
                  size={15}
                  className={clsx(
                    "shrink-0",
                    enableSalesTheme ? "text-slate-400" : "opacity-70"
                  )}
                />
              ) : (
                <ChevronRight
                  size={15}
                  className={clsx(
                    "shrink-0",
                    enableSalesTheme ? "text-slate-400" : "opacity-70"
                  )}
                />
              )}
            </button>

            {isSubOpen && (
              <ul
                className={clsx(
                  "mt-1 space-y-0.5 border-l pl-3",
                  enableSalesTheme
                    ? "ml-4 border-slate-200"
                    : "ml-3 border-white/10"
                )}
              >
                {renderMenuList(item.children, itemKey, depth + 1)}
              </ul>
            )}
          </li>
        );
      }

      const active = isPathActive(pathname, item.path, peerPaths, navOptions);
      const isLightRedNav = item.sidebarVariant === "lightRed";
      const badgeCount =
        typeof item.badgeCount === "number"
          ? item.badgeCount
          : typeof item.badge === "number"
            ? item.badge
            : 0;

      const leafLinkClass = enableSalesTheme
        ? isLightRedNav
          ? "flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100"
          : clsx(
              "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all",
              active
                ? "sales-theme-active-pill font-bold text-white"
                : depth > 0
                  ? "font-semibold text-slate-700 hover:bg-slate-100/80 hover:text-slate-900"
                  : "font-semibold text-slate-800 hover:bg-slate-100/80 hover:text-slate-900"
            )
        : isLightRedNav
          ? "flex items-center gap-2 rounded-lg border border-red-400/40 bg-red-500/20 px-3 py-2.5 text-sm font-medium text-red-50 transition-colors hover:bg-red-500/30"
          : clsx(
              "relative flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-violet-600 text-white shadow-sm shadow-violet-900/40"
                : depth > 0
                  ? "text-slate-300 hover:bg-white/10 hover:text-white"
                  : "text-slate-200 hover:bg-white/10 hover:text-white"
            );

      return (
        <li key={itemKey}>
          <Link
            href={item.path}
            className={clsx(leafLinkClass, "justify-between gap-2")}
            onClick={handleLinkClick}
          >
            {!enableSalesTheme && active && !isLightRedNav && (
              <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-white/90" />
            )}
            <span
              className={clsx(
                "flex min-w-0 flex-1 items-center",
                enableSalesTheme ? "gap-3" : "gap-2.5 pl-0.5"
              )}
            >
              {Icon && (
                <Icon
                  size={depth > 0 ? 16 : 18}
                  className={clsx(
                    "shrink-0",
                    enableSalesTheme
                      ? active
                        ? "text-white"
                        : "text-slate-500"
                      : active
                        ? "text-white"
                        : "opacity-90"
                  )}
                />
              )}
              <span className="truncate">{item.name}</span>
            </span>
            {badgeCount > 0 && (
              <span className="shrink-0 rounded-full bg-rose-500 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">
                {badgeCount > 99 ? "99+" : badgeCount}
              </span>
            )}
          </Link>
        </li>
      );
    });
  };

  const userInitial = username ? username.charAt(0).toUpperCase() : "U";

  return (
    <aside
      className={clsx(
        enableSalesTheme
          ? "sales-theme-sidebar font-plus-jakarta relative flex h-full flex-col overflow-hidden border-r text-slate-700 shadow-sm transition-all duration-300 ease-in-out"
          : "relative flex h-full flex-col overflow-hidden border-r border-violet-950/50 bg-gradient-to-b from-[#1a1033] via-[#231552] to-[#2f1d6b] text-white shadow-2xl transition-all duration-300 ease-in-out",
        isOpen
          ? enableSalesTheme
            ? "w-[16rem]"
            : "w-[17.5rem]"
          : "w-0 border-r-0"
      )}
      style={{
        minWidth: isOpen ? (enableSalesTheme ? "16rem" : "17.5rem") : "0",
      }}
    >
      {/* Subtle ambient waves only for Sales theme */}
      {enableSalesTheme && (
        <>
          <span
            aria-hidden
            className="sales-theme-orb pointer-events-none absolute -bottom-16 -left-16 h-60 w-60 rounded-full blur-2xl"
          />
          <span
            aria-hidden
            className="sales-theme-orb-soft pointer-events-none absolute bottom-12 -right-14 h-44 w-44 rounded-full blur-2xl"
          />
          <span
            aria-hidden
            className="sales-theme-orb-soft pointer-events-none absolute -top-12 -left-10 h-36 w-36 rounded-full blur-2xl"
          />
        </>
      )}

      {isOpen && (
        <>
          <div
            className={clsx(
              "relative border-b px-4",
              enableSalesTheme
                ? "border-slate-100 py-4"
                : "border-white/10 pb-4 pt-5"
            )}
          >
            {enableSalesTheme ? (
              <div className="flex items-center justify-center">
                <img
                  src="/logo.png"
                  alt="Dynaclean logo"
                  className="h-12 w-auto object-contain"
                />
              </div>
            ) : (
              <div className="mb-1 text-center text-sm font-bold tracking-wide text-white">
                CRM | Dynaclean
              </div>
            )}
            {showBackToUserCrm && (
              <Link
                href="/user-dashboard"
                className="mt-3 flex w-full items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-violet-500"
                onClick={handleLinkClick}
              >
                <ArrowLeft size={18} className="shrink-0" />
                <span>Back to user CRM</span>
              </Link>
            )}
          </div>

          {showBackButton && backButtonPath && (
            <Link
              href={backButtonPath}
              className="relative mx-3 mt-3 flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-violet-500"
              onClick={handleLinkClick}
            >
              <ArrowLeft size={18} />
              <span>Back to CRM</span>
            </Link>
          )}

          <nav className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <ul className="space-y-1">{renderMenuList(menuItems)}</ul>
          </nav>

          <div
            className={clsx(
              "relative mt-auto border-t px-3.5 py-3",
              enableSalesTheme ? "border-slate-200/60" : "border-white/10"
            )}
          >
            {/* Theme Color Picker Popover (Sales role only) */}
            {enableSalesTheme && themePickerOpen && onAccentChange && (
              <div className="absolute bottom-full left-3 right-3 z-30 mb-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-slate-600">
                    Theme Color
                  </p>
                  <button
                    type="button"
                    onClick={() => onAccentChange("#2563eb")}
                    title="Reset to default"
                    aria-label="Reset theme color to default"
                    className="grid h-6 w-6 place-items-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                  >
                    <RotateCcw size={13} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {THEME_PRESETS.map((preset) => {
                    const selected =
                      accentHex.toLowerCase() === preset.hex.toLowerCase();
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() => onAccentChange(preset.hex)}
                        title={preset.name}
                        aria-label={`Select ${preset.name} theme`}
                        className={clsx(
                          "flex h-7 w-7 items-center justify-center rounded-full transition hover:scale-110",
                          selected && "ring-2 ring-slate-800 ring-offset-1"
                        )}
                        style={{ backgroundColor: preset.hex }}
                      >
                        {selected && <Check size={13} className="text-white" />}
                      </button>
                    );
                  })}
                  <label
                    title="Custom color"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-dashed border-slate-400 bg-slate-50 text-slate-600 transition hover:scale-110 hover:bg-slate-100"
                  >
                    <Plus size={13} />
                    <input
                      type="color"
                      value={accentHex}
                      onChange={(e) => onAccentChange(e.target.value)}
                      className="sr-only"
                      aria-label="Pick custom theme color"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className={clsx(
                    "grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold uppercase text-white shadow-sm",
                    enableSalesTheme
                      ? "sales-theme-accent-bg"
                      : "bg-violet-500/30 ring-1 ring-white/20"
                  )}
                >
                  {userInitial}
                </div>
                {username && (
                  <span
                    className={clsx(
                      "truncate text-xs",
                      enableSalesTheme
                        ? "font-bold text-slate-900"
                        : "text-slate-300"
                    )}
                  >
                    {username}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {enableSalesTheme && onAccentChange && (
                  <button
                    type="button"
                    onClick={() => setThemePickerOpen((prev) => !prev)}
                    className="relative grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-600 transition-colors hover:bg-white/80 hover:text-slate-900"
                    aria-label="Change theme color"
                    title="Change theme color"
                  >
                    <Palette size={17} />
                    <span
                      className="absolute bottom-1 right-1 h-2 w-2 rounded-full border border-white"
                      style={{ backgroundColor: accentHex }}
                    />
                  </button>
                )}
                {!enableSalesTheme && onToggleSidebar && (
                  <button
                    type="button"
                    onClick={onToggleSidebar}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                    aria-label="Collapse sidebar"
                  >
                    <ChevronLeft size={18} />
                  </button>
                )}
              </div>
            </div>

            {enableSalesTheme && (
              <button
                type="button"
                onClick={handleLogout}
                className="mt-2.5 hidden min-[1100px]:flex w-full items-center justify-center rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-extrabold tracking-wider text-rose-600 shadow-2xs transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
              >
                LOGOUT
              </button>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
