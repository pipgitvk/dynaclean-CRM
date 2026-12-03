"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  FileInput,
  Headphones,
  Link2,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import toast from "react-hot-toast";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function SupportStatCard({
  title,
  count,
  amount,
  icon: Icon,
  theme,
  href,
  loading = false,
  className = "",
}) {
  return (
    <Link
      href={href}
      prefetch
      className={`relative flex h-full min-h-[11.5rem] cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 active:scale-[0.995] lg:min-h-[13rem] xl:min-h-[14.5rem] ${theme.borderL} ${className}`.trim()}
    >
      <div
        className={`pointer-events-none absolute -bottom-8 -right-4 h-32 w-48 rounded-full opacity-40 blur-2xl ${theme.glow}`}
        aria-hidden
      />
      <div className="relative flex flex-1 flex-col p-6 pb-5 lg:p-8 xl:p-9">
        <div className="flex items-start justify-between gap-3 xl:gap-5">
          <div className="min-w-0 flex-1">
            <div className="space-y-2">
              <div
                className={`h-1 w-9 rounded-full ${theme.titleBar}`}
                aria-hidden
              />
              <h3
                className={`text-balance text-base font-semibold leading-snug tracking-tight text-slate-900 lg:text-lg xl:text-xl 2xl:leading-tight ${theme.title}`}
              >
                {title}
              </h3>
            </div>
            <p
              className={`mt-4 text-4xl font-bold tracking-tight tabular-nums lg:mt-5 lg:text-5xl xl:text-5xl 2xl:text-6xl ${theme.value}`}
            >
              {loading ? (
                <span className="inline-block h-10 w-24 animate-pulse rounded-lg bg-slate-200/80 lg:h-12 lg:w-28" />
              ) : (
                Number(count || 0).toLocaleString("en-IN")
              )}
            </p>
            {amount != null ? (
              <p className={`mt-2 flex items-center gap-1 text-sm font-medium ${theme.trend}`}>
                <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>
                  {loading ? (
                    <span className="inline-block h-4 w-32 animate-pulse rounded bg-slate-200/80" />
                  ) : (
                    `${formatInr(amount)} total value`
                  )}
                </span>
              </p>
            ) : null}
          </div>
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/60 shadow-sm backdrop-blur-sm lg:h-12 lg:w-12 xl:h-14 xl:w-14 ${theme.iconWrap}`}
          >
            <Icon className={`h-5 w-5 lg:h-6 lg:w-6 xl:h-7 xl:w-7 ${theme.icon}`} aria-hidden />
          </div>
        </div>
        <span
          className={`mt-auto inline-flex w-fit items-center gap-2 rounded-lg px-3.5 py-2 pt-6 text-sm font-semibold lg:px-4 lg:py-2.5 lg:text-base ${theme.button}`}
        >
          View Details
          <ArrowRight className="h-4 w-4" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

const PERIOD_OPTIONS = [
  { id: "month", label: "This Month" },
  { id: "last_month", label: "Last Month" },
  { id: "all", label: "All Time" },
];

const SUPPORT_PAGE_BG = "/support%20background/GEM1.png";

export default function GemSupportPage() {
  const router = useRouter();
  const pathname = usePathname();
  const gemCrmBase = getGemCrmBasePath(pathname);
  /** GEM / GEM PORTAL hub — submissions card only (for now). */
  const gemHubLimited = gemCrmBase === "/gem-dashboard/gem-crm";
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState("month");

  useEffect(() => {
    const paths = gemHubLimited
      ? [`${gemCrmBase}/support/submissions`]
      : [
          `${gemCrmBase}/support/submissions`,
          `${gemCrmBase}/l1-links-sales`,
          `${gemCrmBase}/l1-links-direct`,
          `${gemCrmBase}/payment-followups`,
        ];
    paths.forEach((p) => router.prefetch(p));
  }, [gemCrmBase, gemHubLimited, router]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/gem-crm/support/stats");
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Failed to load");
        }
        if (!cancelled && json.success) {
          setStats(json.data);
        }
      } catch (e) {
        if (!cancelled) toast.error(e.message || "Failed to load GEM Support stats");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="relative isolate -mx-2 -my-2 min-h-[max(100%,calc(100dvh-5rem))] px-2 py-4 sm:-mx-3 sm:-my-3 sm:px-3 md:-mx-4 md:-my-4 md:px-4">
      <div
        className="pointer-events-none absolute inset-0 z-0 bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: `url('${SUPPORT_PAGE_BG}')`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-b from-white/25 via-white/10 to-white/30"
        aria-hidden
      />
      <div className="relative z-10 mx-auto w-full max-w-none space-y-8 px-2 pb-2 sm:px-4 lg:space-y-10 lg:px-6 xl:px-8 2xl:px-10">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-700 shadow-md shadow-violet-200">
              <Headphones className="h-7 w-7 text-white" aria-hidden />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                GEM Support
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Quick overview of government bids and L1 links
              </p>
            </div>
          </div>
          <label className="relative inline-flex w-full max-w-[11.5rem] items-center sm:w-auto">
            <Calendar
              className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
              aria-hidden
            />
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full appearance-none rounded-full border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-sm font-medium text-slate-700 shadow-sm focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-100"
            >
              {PERIOD_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 h-4 w-4 text-slate-400"
              aria-hidden
            />
          </label>
        </header>

        <CardGrid
          stats={stats}
          loading={loading}
          gemCrmBase={gemCrmBase}
          gemHubLimited={gemHubLimited}
        />
        {!loading && !stats ? (
          <p className="py-4 text-center text-sm text-slate-500">Counts could not be loaded.</p>
        ) : null}
      </div>
    </div>
  );
}

function CardGrid({ stats, loading, gemCrmBase, gemHubLimited }) {
  return (
    <div className="grid auto-rows-fr grid-cols-1 gap-5 sm:gap-6 md:grid-cols-2 xl:grid-cols-2 2xl:grid-cols-4 xl:gap-7 2xl:gap-8">
      <SupportStatCard
        title="Total bids submission (bid participation)"
        href={`${gemCrmBase}/support/submissions`}
        loading={loading}
        count={stats?.totalBidsSubmission}
        amount={stats?.totalBidsSubmissionAmount}
        icon={FileInput}
        className={gemHubLimited ? "h-full w-full justify-self-start" : undefined}
        theme={{
          borderL: "border-l-4 border-l-violet-500",
          titleBar: "bg-violet-500",
          title: "text-violet-950",
          glow: "bg-violet-300",
          value: "text-slate-900",
          trend: "text-emerald-600",
          iconWrap: "bg-violet-50",
          icon: "text-violet-600",
          button: "bg-violet-50 text-violet-800 hover:bg-violet-100",
        }}
      />
      {gemHubLimited ? null : (
      <>
      <SupportStatCard
        title="L1 links created (Sales)"
        href={`${gemCrmBase}/l1-links-sales`}
        loading={loading}
        count={stats?.l1LinksCount}
        amount={stats?.l1LinksValue}
        icon={Link2}
        theme={{
          borderL: "border-l-4 border-l-sky-500",
          titleBar: "bg-sky-500",
          title: "text-sky-950",
          glow: "bg-sky-300",
          value: "text-slate-900",
          trend: "text-sky-600",
          iconWrap: "bg-sky-50",
          icon: "text-sky-600",
          button: "bg-sky-50 text-sky-800 hover:bg-sky-100",
        }}
      />
      <SupportStatCard
        title="L1 links — direct order (own)"
        href={`${gemCrmBase}/l1-links-direct`}
        loading={loading}
        count={stats?.directL1LinksCount}
        amount={stats?.directL1LinksValue}
        icon={ShoppingBag}
        theme={{
          borderL: "border-l-4 border-l-amber-400",
          titleBar: "bg-amber-400",
          title: "text-amber-950",
          glow: "bg-amber-200",
          value: "text-slate-900",
          trend: "text-amber-700",
          iconWrap: "bg-amber-50",
          icon: "text-amber-600",
          button: "bg-amber-50 text-amber-900 hover:bg-amber-100",
        }}
      />
      <SupportStatCard
        title="GEM payment follow-up"
        href={`${gemCrmBase}/payment-followups`}
        loading={loading}
        count={stats?.paymentFollowupCount ?? 0}
        amount={stats?.paymentFollowupValue ?? 0}
        icon={Wallet}
        theme={{
          borderL: "border-l-4 border-l-emerald-500",
          titleBar: "bg-emerald-500",
          title: "text-emerald-950",
          glow: "bg-emerald-200",
          value: "text-slate-900",
          trend: "text-emerald-700",
          iconWrap: "bg-emerald-50",
          icon: "text-emerald-600",
          button: "bg-emerald-50 text-emerald-900 hover:bg-emerald-100",
        }}
      />
      </>
      )}
    </div>
  );
}