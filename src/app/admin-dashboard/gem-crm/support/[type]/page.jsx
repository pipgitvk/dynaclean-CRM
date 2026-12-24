"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import {
  ArrowLeft,
  Award,
  Ban,
  ChevronLeft,
  ChevronRight,
  FileInput,
  Loader2,
  History,
  FileText,
  Upload,
  Plus,
  Search,
  XCircle,
  Calendar,
  Copy,
  List,
  LayoutGrid,
  Download,
  RefreshCw,
  ClipboardList,
  MessageSquare,
  Layers,
  Pencil,
} from "lucide-react";
import { supportBidQueryString } from "@/lib/gemSupportBidNav";
import toast from "react-hot-toast";
import { BidPipelineTagCell } from "@/components/gem-crm/BidStatusTableCell";
import BidFollowupHistoryModal from "@/components/gem-crm/BidFollowupHistoryModal";
import GemBidFollowupModal from "@/components/gem-crm/GemBidFollowupModal";
import GemBidDocumentsModal from "@/components/gem-crm/GemBidDocumentsModal";
import GemCustomerBidsModal from "@/components/gem-crm/GemCustomerBidsModal";
import SupportCrmCustomerIdCell, {
  supportCrmCustomerIdCellPropsFromBidRow,
} from "@/components/gem-crm/SupportCrmCustomerIdCell";
import { formatGemCustomerCode } from "@/lib/gemCustomers";
import { bidDocumentCount } from "@/lib/bidDocuments";
import { labelBidSubmitStatus, normalizeBidSubmitStatus } from "@/lib/gemBidSubmitStatus";
import { canSeeAllGemSupportWork } from "@/lib/roleKeyUtils";
import { jakartaFontClassName } from "@/lib/plusJakartaSans";
import { gemSupportSlugFromRoute } from "@/lib/gemSupportRouteSlug";
import TypeableDateFilterInput, {
  parseFlexibleDateToIso,
} from "@/components/ui/TypeableDateFilterInput";

const TYPE_META = {
  submissions: {
    apiType: "submitted",
    title: "Total Bids Submission",
    description: "All bids in the system (every status).",
  },
  won: {
    apiType: "won",
    title: "Order Won",
    description: "Bids marked as won, with order value when linked.",
  },
  lost: {
    apiType: "lost",
    title: "Lost Bid",
    description: "Bids marked as lost.",
  },
  cancelled: {
    apiType: "cancelled",
    title: "Cancelled Bid",
    description: "Bids marked as cancelled.",
  },
};

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN");
}

function createdByLabel(row) {
  const name = String(row?.created_by_name ?? "").trim();
  if (name) return name;
  if (row?.created_by != null && String(row.created_by).trim() !== "") {
    return `Employee #${row.created_by}`;
  }
  return "—";
}

function CreatedByDateCell({ row }) {
  return (
    <div className="min-w-[7.5rem] text-sm leading-snug">
      <div className="font-semibold text-slate-800">{createdByLabel(row)}</div>
      <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
        <Calendar className="h-3 w-3 shrink-0 text-slate-400" aria-hidden />
        {formatDate(row.created_date || row.created_at)}
      </div>
    </div>
  );
}

/* ---------------- Stat card with gradient + sparkline ---------------- */
function StatCard({ card, stats, active, onSelect }) {
  const Icon = card.icon;
  const count = stats ? Number(stats[card.countKey] || 0) : 0;
  const amount = stats ? stats[card.amountKey] : 0;
  const { accent } = card;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative w-full overflow-hidden rounded-2xl border p-5 text-left shadow-sm transition hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
        active ? accent.activeBorder : accent.border
      } ${accent.bg}`}
    >
      {/* decorative wave/sparkline */}
      <div
        className={`pointer-events-none absolute -bottom-3 -right-3 h-24 w-32 opacity-50 ${accent.sparkBg}`}
        aria-hidden
      >
        <svg viewBox="0 0 120 60" className="h-full w-full" preserveAspectRatio="none">
          <path
            d="M0,55 C15,45 25,50 40,30 C55,10 70,25 85,15 C100,5 110,20 120,10 L120,60 L0,60 Z"
            fill="currentColor"
            className={accent.sparkFill}
          />
        </svg>
      </div>
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-700">{card.title}</p>
          <p className={`mt-1.5 text-3xl font-extrabold tabular-nums text-slate-900 sm:text-4xl`}>
            {count.toLocaleString("en-IN")}
          </p>
          <p className={`mt-1 text-base font-semibold tabular-nums ${accent.amount}`}>
            {formatInr(amount)}
          </p>
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accent.iconWrap}`}>
          <Icon className={`h-6 w-6 ${accent.icon}`} aria-hidden />
        </div>
      </div>
    </button>
  );
}

const BID_OVERVIEW_CARDS = [
  {
    slug: "submissions",
    title: "Total Bids Submission",
    icon: FileInput,
    countKey: "allBidsCount",
    amountKey: "allBidsAmount",
    accent: {
      border: "border-amber-200",
      activeBorder: "ring-2 ring-amber-500 border-amber-400",
      bg: "bg-gradient-to-br from-amber-50 via-amber-100/60 to-amber-50",
      amount: "text-amber-700",
      iconWrap: "bg-amber-100",
      icon: "text-amber-600",
      sparkBg: "text-amber-300",
      sparkFill: "fill-amber-400/40",
    },
  },
  {
    slug: "won",
    title: "Order Won",
    icon: Award,
    countKey: "orderWonCount",
    amountKey: "orderWonAmount",
    accent: {
      border: "border-emerald-200",
      activeBorder: "ring-2 ring-emerald-500 border-emerald-400",
      bg: "bg-gradient-to-br from-emerald-50 via-emerald-100/50 to-emerald-50",
      amount: "text-emerald-700",
      iconWrap: "bg-emerald-100",
      icon: "text-emerald-600",
      sparkBg: "text-emerald-300",
      sparkFill: "fill-emerald-400/40",
    },
  },
  {
    slug: "lost",
    title: "Lost Bid",
    icon: XCircle,
    countKey: "lostBidCount",
    amountKey: "lostBidAmount",
    accent: {
      border: "border-rose-200",
      activeBorder: "ring-2 ring-rose-500 border-rose-400",
      bg: "bg-gradient-to-br from-rose-50 via-rose-100/50 to-rose-50",
      amount: "text-rose-700",
      iconWrap: "bg-rose-100",
      icon: "text-rose-600",
      sparkBg: "text-rose-300",
      sparkFill: "fill-rose-400/40",
    },
  },
  {
    slug: "cancelled",
    title: "Cancelled Bid",
    icon: Ban,
    countKey: "cancelledBidCount",
    amountKey: "cancelledBidAmount",
    accent: {
      border: "border-sky-200",
      activeBorder: "ring-2 ring-sky-500 border-sky-400",
      bg: "bg-gradient-to-br from-sky-50 via-sky-100/50 to-sky-50",
      amount: "text-sky-700",
      iconWrap: "bg-sky-100",
      icon: "text-sky-600",
      sparkBg: "text-sky-300",
      sparkFill: "fill-sky-400/40",
    },
  },
];

/* ---------------- Department cell ---------------- */
function DepartmentDetail({ label, value, mail }) {
  if (!value) return null;
  return (
    <p className="text-slate-700">
      <span className="font-medium text-slate-500">{label}: </span>
      <span className={mail ? "break-all text-slate-900" : "text-slate-900"} title={value}>
        {value}
      </span>
    </p>
  );
}

function DepartmentCell({ row }) {
  const company = row.dept_company?.trim() || null;
  const client = row.dept_client_name?.trim() || null;
  const designation = row.dept_designation?.trim() || null;
  const phone = row.dept_contact?.trim() || null;
  const email = row.dept_email?.trim() || null;

  if (!company && !client && !designation && !phone && !email) {
    return <span className="text-slate-400">—</span>;
  }

  return (
    <div className="min-w-[11rem] max-w-sm space-y-0.5 text-xs leading-snug">
      <DepartmentDetail label="Company" value={company} />
      <DepartmentDetail label="Client" value={client} />
      <DepartmentDetail label="Designation" value={designation} />
      <DepartmentDetail label="Contact" value={phone} />
      <DepartmentDetail label="Mail" value={email} mail />
    </div>
  );
}

/* ---------------- Product model / state cell ---------------- */
function ModelStateCell({ row }) {
  const title = row.bid_title?.trim() || null;
  const model = row.model_id?.trim() || null;
  const state = row.customer_state?.trim() || null;
  const primary = title || model;
  if (!primary && !state) return <span className="text-slate-400">—</span>;
  return (
    <div className="max-w-xs text-xs leading-snug">
      {primary ? (
        <p className="line-clamp-2 font-medium text-slate-900" title={primary}>
          {primary}
        </p>
      ) : null}
      {state ? <p className="text-slate-600">{state}</p> : null}
    </div>
  );
}

/* ---------------- Copy-to-clipboard helper ---------------- */
function CopyButton({ value }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* noop */
    }
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center justify-center rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
      title={copied ? "Copied!" : "Copy"}
    >
      <Copy className="h-3.5 w-3.5" />
    </button>
  );
}

function BidTagsCell({ bidStatus, bidSubmitStatus }) {
  return <BidPipelineTagCell bidStatus={bidStatus} bidSubmitStatus={bidSubmitStatus} />;
}

/** Remark column: latest follow-up note, else bid remarks. */
function supportBidRemarkText(row) {
  const followupNote = String(row?.last_followup?.note ?? "").trim();
  if (followupNote) return followupNote;
  const rejectRemark = String(row?.support_rm_reject_remark ?? "").trim();
  if (rejectRemark) return rejectRemark;
  return String(row?.remarks ?? "").trim();
}

/* ---------------- Pagination numbers ---------------- */
function Pagination({ pagination, onPageChange, onLimitChange, loading }) {
  const { page, totalPages, total, limit } = pagination;
  if (totalPages <= 1) {
    return (
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-slate-600">
        <div className="flex items-center gap-2">
          <span>Show</span>
          <select
            value={limit}
            onChange={(e) => onLimitChange(Number(e.target.value))}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
          >
            {[10, 25, 50, 100].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <span>per page</span>
        </div>
        <span>
          Showing <strong className="text-slate-900">1</strong>–
          <strong className="text-slate-900">{Math.min(limit, total)}</strong> of{" "}
          <strong className="text-slate-900">{total.toLocaleString("en-IN")}</strong> records
        </span>
      </div>
    );
  }

  const start = (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  // build page number list (compact like image: 1 2 3 4 5 ... 8
  const pages = [];
  const push = (n) => pages.push(n);
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) push(i);
  } else {
    push(1);
    if (page > 4) push("…");
    const from = Math.max(2, page - 2);
    const to = Math.min(totalPages - 1, page + 2);
    for (let i = from; i <= to; i++) push(i);
    if (page < totalPages - 3) push("…");
    push(totalPages);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-slate-600">
      <div className="flex items-center gap-2">
        <span>Show</span>
        <select
          value={limit}
          onChange={(e) => onLimitChange(Number(e.target.value))}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
        >
          {[10, 25, 50, 100].map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
        <span>per page</span>
        <span className="ml-3 hidden sm:inline">
          Showing <strong className="text-slate-900">{start}</strong>–
          <strong className="text-slate-900">{end}</strong> of{" "}
          <strong className="text-slate-900">{total.toLocaleString("en-IN")}</strong> records
        </span>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        {pages.map((p, idx) =>
          p === "…" ? (
            <span key={`e${idx}`} className="px-1 text-slate-400">…</span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-md px-2 text-sm font-medium transition ${
                p === page
                  ? "bg-amber-600 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {p}
            </button>
          )
        )}
        <button
          type="button"
          disabled={page >= totalPages || loading}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function SupportActionIcon({ onClick, label, children, className, badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-500 shadow-sm transition hover:shadow ${className}`}
    >
      {children}
      {badge}
    </button>
  );
}

/** Customer identity used to group bids (mirrors the API's grouping rule). */
function rowCustomerKey(row) {
  const company =
    String(row?.dept_company || "").trim() ||
    String(row?.customer_company || "").trim();
  const contact =
    String(row?.dept_contact || "").trim() ||
    String(row?.customer_phone || "").trim();
  return { company, contact };
}

function SupportBidActions({
  row,
  docCount,
  bidCount = 1,
  onFollowup,
  onDocuments,
  onHistory,
  onCustomerBids,
  supportSlug,
  gemCrmBase,
  onReject,
}) {
  const docTitle =
    docCount > 0 ? `Documents — view / upload (${docCount})` : "Documents — view / upload";
  const canShowCustomerBids =
    Boolean(onCustomerBids) && Boolean(rowCustomerKey(row).company || rowCustomerKey(row).contact);
  const showManage =
    supportSlug === "submissions" && row?.can_manage_submission === true;
  const editHref = showManage
    ? `${gemCrmBase}/bids/${row.bid_id}/edit${supportBidQueryString(supportSlug)}`
    : null;

  const actionItems = [];

  if (canShowCustomerBids) {
    actionItems.push(
      <SupportActionIcon
        key="customer-bids"
        onClick={() => onCustomerBids(row)}
        label={`All bids of this customer (${bidCount})`}
        className="text-sky-600 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700"
        badge={
          bidCount > 1 ? (
            <span className="absolute -right-1 -top-1 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-sky-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
              {bidCount > 9 ? "9+" : bidCount}
            </span>
          ) : null
        }
      >
        <Layers className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
      </SupportActionIcon>,
    );
  }

  actionItems.push(
    <SupportActionIcon
      key="documents"
      onClick={() => onDocuments(row)}
      label={docTitle}
      className="text-violet-600 hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
      badge={
        docCount > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
            {docCount > 9 ? "9+" : docCount}
          </span>
        ) : null
      }
    >
      <Upload className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
    </SupportActionIcon>,
    <SupportActionIcon
      key="followup"
      onClick={() => onFollowup(row.bid_id)}
      label="Follow-up"
      className="text-emerald-600 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700"
    >
      <MessageSquare className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
    </SupportActionIcon>,
    <SupportActionIcon
      key="history"
      onClick={() => onHistory(row)}
      label="Follow-up history"
      className="text-amber-700 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-800"
    >
      <History className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
    </SupportActionIcon>,
  );

  if (showManage && editHref) {
    actionItems.push(
      <Link
        key="edit"
        href={editHref}
        title="Edit bid"
        aria-label="Edit bid"
        className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-sky-700 shadow-sm transition hover:border-sky-200 hover:bg-sky-50 hover:shadow"
      >
        <Pencil className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
      </Link>,
      <SupportActionIcon
        key="reject"
        onClick={() => onReject?.(row)}
        label="Reject submission"
        className="text-rose-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
      >
        <Ban className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
      </SupportActionIcon>,
    );
  }

  return (
    <div
      className="inline-grid w-[7.75rem] grid-cols-3 gap-1 rounded-xl border border-slate-200/90 bg-slate-50/90 p-1 shadow-sm"
      role="group"
      aria-label="Bid actions"
    >
      {actionItems}
    </div>
  );
}

/* ---------------- Bid card (grid view) ---------------- */
function BidCard({
  row,
  index,
  slug,
  onHistory,
  onDocuments,
  onFollowup,
  onCustomerBids,
  gemCrmBase,
  onReject,
}) {
  const totalAmt =
    row.total_bid_amount ?? row.bid_value ?? row.estimated_bid_value;
  const docCount = bidDocumentCount(row);
  const bidNumber =
    row.bid_number?.trim() || row.gem_bid_no?.trim() || "#" + row.bid_id;
  const remarkText = supportBidRemarkText(row);

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-amber-300 hover:shadow-md">
      {/* top row: number + actions */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-amber-600">#{index + 1}</span>
            <span
              className="inline-block truncate text-sm font-semibold text-amber-800"
              title={bidNumber}
            >
              {bidNumber}
            </span>
            <CopyButton value={bidNumber} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <BidTagsCell bidStatus={row.bid_status} bidSubmitStatus={row.bid_submit_status} />
          </div>
        </div>
        <SupportBidActions
          row={row}
          docCount={docCount}
          bidCount={Number(row.customer_bid_count) || 1}
          onFollowup={onFollowup}
          onDocuments={onDocuments}
          onHistory={onHistory}
          onCustomerBids={onCustomerBids}
          supportSlug={slug}
          gemCrmBase={gemCrmBase}
          onReject={onReject}
        />
      </div>

      {/* department / company */}
      <div className="mt-3 space-y-0.5 text-xs leading-snug">
        <DepartmentCell row={row} />
      </div>

      {/* product model / state */}
      <div className="mt-2">
        <ModelStateCell row={row} />
      </div>

      {/* meta row: dates */}
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div>
          <p className="text-slate-400">Created by</p>
          <p className="font-medium text-slate-800">{createdByLabel(row)}</p>
        </div>
        <div>
          <p className="text-slate-400">Created date</p>
          <p className="flex items-center gap-1 font-medium text-slate-700">
            <Calendar className="h-3 w-3 text-slate-400" />
            {formatDate(row.created_date || row.created_at)}
          </p>
        </div>
      </div>

      {/* bid value + remark */}
      <div className="mt-3 flex items-end justify-between gap-3 border-t border-slate-100 pt-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-slate-400">Bid Value</p>
          <p className="text-lg font-bold tabular-nums text-slate-900">
            {totalAmt != null && totalAmt !== "" ? formatInr(totalAmt) : "—"}
          </p>
        </div>
        {remarkText ? (
          <div className="max-w-[55%] text-right">
            <p className="text-xs text-slate-400">Remark</p>
            <p className="line-clamp-2 text-xs text-slate-600" title={remarkText}>
              {remarkText}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function GemSupportDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const gemCrmBase = getGemCrmBasePath(pathname);
  const slug = gemSupportSlugFromRoute(pathname, params);
  const meta = TYPE_META[slug];
  const urlBidSubmitStatus =
    normalizeBidSubmitStatus(searchParams.get("bidSubmitStatus")) || "";
  const isBidsPaymentFollowup =
    slug === "submissions" && urlBidSubmitStatus === "order_confirmed";

  useEffect(() => {
    if (!isBidsPaymentFollowup) return;
    router.replace(`${gemCrmBase}/payment-followups?view=bids`, { scroll: false });
  }, [isBidsPaymentFollowup, router, gemCrmBase]);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedDateFrom, setAppliedDateFrom] = useState("");
  const [appliedDateTo, setAppliedDateTo] = useState("");
  const [createdByFilter, setCreatedByFilter] = useState("");
  const [appliedCreatedByFilter, setAppliedCreatedByFilter] = useState("");
  const [crmSalesPersonFilter, setCrmSalesPersonFilter] = useState("");
  const [appliedCrmSalesPersonFilter, setAppliedCrmSalesPersonFilter] = useState("");
  const [crmSalesPersonOptions, setCrmSalesPersonOptions] = useState([]);
  const [seeAllSupportWork, setSeeAllSupportWork] = useState(false);
  const [createdByOptions, setCreatedByOptions] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [overviewStats, setOverviewStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [historyRow, setHistoryRow] = useState(null);
  const [documentsRow, setDocumentsRow] = useState(null);
  const [customerBidsTarget, setCustomerBidsTarget] = useState(null);
  const [followupBidId, setFollowupBidId] = useState(null);
  const [viewMode, setViewMode] = useState("list"); // list | grid
  const [rejectRow, setRejectRow] = useState(null);
  const [rejectRemark, setRejectRemark] = useState("");
  const [rejectBusy, setRejectBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setStatsLoading(true);
        const res = await fetch("/api/gem-crm/support/stats");
        const json = await res.json();
        if (!cancelled && res.ok && json.success) {
          setOverviewStats(json.data);
        }
      } catch {
        if (!cancelled) setOverviewStats(null);
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const meRes = await fetch("/api/me", { credentials: "include" });
        if (!meRes.ok) return;
        const me = await meRes.json();
        if (cancelled) return;
        const seeAll = canSeeAllGemSupportWork(me?.userRole);
        setSeeAllSupportWork(seeAll);
        if (!seeAll) return;
        const optRes = await fetch("/api/gem-crm/support/bids/created-by-options", {
          credentials: "include",
        });
        const optJson = await optRes.json();
        if (!cancelled && optRes.ok && optJson.success) {
          setCreatedByOptions(Array.isArray(optJson.data) ? optJson.data : []);
        }
      } catch {
        if (!cancelled) setCreatedByOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!meta) return;
    let cancelled = false;
    (async () => {
      try {
        const qs = new URLSearchParams({ type: meta.apiType });
        const optRes = await fetch(
          `/api/gem-crm/support/bids/crm-sales-person-options?${qs}`,
          { credentials: "include" },
        );
        const optJson = await optRes.json();
        if (!cancelled && optRes.ok && optJson.success) {
          setCrmSalesPersonOptions(
            Array.isArray(optJson.data) ? optJson.data : [],
          );
        }
      } catch {
        if (!cancelled) setCrmSalesPersonOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [meta]);

  // Search only applies when the user clicks "Search" (or presses Enter).
  const applySearch = useCallback(() => {
    const toIso = (raw) => {
      const t = String(raw || "").trim();
      if (!t) return "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
      return parseFlexibleDateToIso(t) || "";
    };
    const from = toIso(dateFrom);
    const to = toIso(dateTo);
    if (String(dateFrom || "").trim() && !from) {
      toast.error("Invalid created-from date (use DD-MM-YYYY)");
      return;
    }
    if (String(dateTo || "").trim() && !to) {
      toast.error("Invalid created-to date (use DD-MM-YYYY)");
      return;
    }
    setAppliedSearch(search.trim());
    setAppliedDateFrom(from);
    setAppliedDateTo(to);
    setAppliedCreatedByFilter(seeAllSupportWork ? createdByFilter : "");
    setAppliedCrmSalesPersonFilter(crmSalesPersonFilter.trim());
    setDateFrom(from);
    setDateTo(to);
  }, [
    search,
    dateFrom,
    dateTo,
    createdByFilter,
    crmSalesPersonFilter,
    seeAllSupportWork,
  ]);

  const clearDateFilters = useCallback(() => {
    setDateFrom("");
    setDateTo("");
    setAppliedDateFrom("");
    setAppliedDateTo("");
    setCreatedByFilter("");
    setAppliedCreatedByFilter("");
    setCrmSalesPersonFilter("");
    setAppliedCrmSalesPersonFilter("");
  }, []);

  const openReject = useCallback((row) => {
    setRejectRow(row);  
    setRejectRemark("");
  }, []);

  const fetchRows = useCallback(async () => {
    if (!meta) return;
    try {
      setLoading(true);
      const qs = new URLSearchParams({
        type: meta.apiType,
        page: String(pagination.page),
        limit: String(pagination.limit),
        ...(appliedSearch && { search: appliedSearch }),
        ...(appliedDateFrom && { dateFrom: appliedDateFrom }),
        ...(appliedDateTo && { dateTo: appliedDateTo }),
        ...(appliedCreatedByFilter && { createdBy: appliedCreatedByFilter }),
        ...(appliedCrmSalesPersonFilter && {
          crmSalesPerson: appliedCrmSalesPersonFilter,
        }),
        ...(urlBidSubmitStatus && { bidSubmitStatus: urlBidSubmitStatus }),
      });
      const res = await fetch(`/api/gem-crm/support/bids?${qs}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load");
      }
      setRows(json.data || []);
      setPagination((p) => ({ ...p, ...json.pagination }));
    } catch (e) {
      toast.error(e.message || "Failed to load data");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [
    meta,
    pagination.page,
    pagination.limit,
    appliedSearch,
    appliedDateFrom,
    appliedDateTo,
    appliedCreatedByFilter,
    appliedCrmSalesPersonFilter,
    urlBidSubmitStatus,
  ]);

  const submitReject = useCallback(async () => {
    if (!rejectRow?.bid_id) return;
    setRejectBusy(true);
    try {
      const res = await fetch(
        `/api/gem-crm/support/bids/${rejectRow.bid_id}/reject`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ remark: rejectRemark.trim() }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Reject failed");
      }
      toast.success("Bid rejected");
      setRejectRow(null);
      setRejectRemark("");
      await fetchRows();
    } catch (e) {
      toast.error(e.message || "Could not reject bid");
    } finally {
      setRejectBusy(false);
    }
  }, [rejectRow, rejectRemark, fetchRows]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  useEffect(() => {
    const raw = searchParams.get("followupBid");
    if (!raw) return;
    const id = parseInt(raw, 10);
    if (Number.isFinite(id) && id > 0) setFollowupBidId(id);
  }, [searchParams]);

  const closeFollowupModal = useCallback(() => {
    setFollowupBidId(null);
    if (searchParams.get("followupBid")) {
      router.replace(`${gemCrmBase}/support/${slug}`, { scroll: false });
    }
  }, [router, searchParams, slug, gemCrmBase]);

  useEffect(() => {
    setPagination((p) => ({ ...p, page: 1 }));
  }, [
    appliedSearch,
    appliedDateFrom,
    appliedDateTo,
    appliedCreatedByFilter,
    appliedCrmSalesPersonFilter,
    urlBidSubmitStatus,
    slug,
  ]);

  const totals = useMemo(() => {
    return rows.reduce(
      (sum, row) =>
        sum +
        (parseFloat(row.customer_bid_amount_total) ||
          parseFloat(row.total_bid_amount) ||
          parseFloat(row.bid_value) ||
          parseFloat(row.estimated_bid_value) ||
          0),
      0,
    );
  }, [rows]);

  const handlePageChange = (newPage) => {
    setPagination((p) => ({ ...p, page: newPage }));
  };

  const handleLimitChange = (newLimit) => {
    setPagination((p) => ({ ...p, limit: newLimit, page: 1 }));
  };

  const handleRefresh = () => {
    fetchRows();
  };

  const openCustomerBids = useCallback(
    (row) => {
      const { company, contact } = rowCustomerKey(row);
      if (!company && !contact) {
        toast.error("This bid has no customer company or contact to group by");
        return;
      }
      setCustomerBidsTarget({ company, contact });
    },
    [],
  );

  const handleExport = () => {
    if (rows.length === 0) {
      toast.error("No data to export");
      return;
    }

    const headers = [
      "#",
      "Bid Number",
      "Created By",
      "Created Date",
      "Customer ID",
      "Company",
      "Client",
      "Contact",
      "Email",
      "Product Model",
      "State",
      "Bid Value",
      "Total Bids",
      "Followup Status",
      "Remark",
    ];

    const escapeCsv = (val) => {
      if (val == null) return "";
      const str = String(val);
      if (/[",\n\r]/.test(str)) {
        return '"' + str.replace(/"/g, '""') + '"';
      }
      return str;
    };

    const pipelineLabel = (row) => {
      const submit = labelBidSubmitStatus(row.bid_submit_status);
      if (submit) return submit;
      const map = {
        new: "New",
        under_review: "Under Review",
        technical_preparation: "Technical Preparation",
        submitted: "Submitted",
        technical_qualified: "Technical Qualified",
        opened: "Opened",
        ra_participated: "RA Participated",
        cancelled: "Cancelled",
      };
      const s = String(row.bid_status || "").toLowerCase();
      if (s === "won" || s === "lost") return "—";
      return map[s] || "—";
    };

    const dataRows = rows.map((row, idx) => {
      const totalAmt =
        row.total_bid_amount ?? row.bid_value ?? row.estimated_bid_value;
      const company =
        row.dept_company?.trim() ||
        row.customer_company?.trim() ||
        row.item_category?.trim() ||
        "";
      const client =
        row.dept_client_name?.trim() || row.customer_contact_name?.trim() || "";
      const contact = row.dept_contact?.trim() || row.customer_phone?.trim() || "";
      const email = row.dept_email?.trim() || row.customer_email?.trim() || "";
      const model = row.bid_title?.trim() || row.model_id?.trim() || "";
      const state = row.customer_state?.trim() || "";

      return [
        idx + 1,
        row.bid_number?.trim() || row.gem_bid_no?.trim() || "",
        createdByLabel(row),
        formatDate(row.created_date || row.created_at),
        (() => {
          const p = supportCrmCustomerIdCellPropsFromBidRow(row);
          const gem =
            p.gemCustomerId != null
              ? formatGemCustomerCode(p.gemCustomerId)
              : "";
          const crm = p.crmCustomerId ? `#${p.crmCustomerId}` : "";
          const sales = p.crmSalesPersonName ? String(p.crmSalesPersonName) : "";
          return [gem, crm, sales].filter(Boolean).join(" | ");
        })(),
        company,
        client,
        contact,
        email,
        model,
        state,
        totalAmt != null && totalAmt !== "" ? formatInr(totalAmt) : "",
        Number(row.customer_bid_count) || 1,
        pipelineLabel(row) || "—",
        supportBidRemarkText(row) || "",
      ].map(escapeCsv);
    });

    const csvLines = [headers.join(","), ...dataRows.map((r) => r.join(","))];
    const csv = "\uFEFF" + csvLines.join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `gem-support-${slug}-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success(`Exported ${rows.length} record(s)`);
  };

  if (!meta) {
    return (
      <div className={`${jakartaFontClassName} space-y-4 p-2`}>
        <p className="text-slate-600">Unknown view.</p>
        <Link
          href={`${gemCrmBase}/support`}
          className="text-violet-700 hover:underline"
        >
          Back to GEM Support
        </Link>
      </div>
    );
  }

  if (isBidsPaymentFollowup) {
    return (
      <div className={`${jakartaFontClassName} flex justify-center py-16`}>
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" aria-hidden />
      </div>
    );
  }

  return (
    <div className={`${jakartaFontClassName} space-y-6 p-1 sm:p-2`}>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="mb-2 flex flex-wrap items-center gap-1.5 text-sm text-slate-500">
            {isBidsPaymentFollowup ? (
              <>
                <button
                  type="button"
                  onClick={() => router.push(`${gemCrmBase}/payment-followups`)}
                  className="font-medium text-emerald-700 hover:text-emerald-900"
                >
                  GEM payment follow-up
                </button>
                <ChevronRight className="h-4 w-4 text-slate-400" />
                <span className="font-semibold text-slate-700">Bids payment</span>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => router.push(`${gemCrmBase}/support`)}
                  className="font-medium text-amber-700 hover:text-amber-900"
                >
                  GEM Support
                </button>
                <ChevronRight className="h-4 w-4 text-slate-400" />
                <span className="font-semibold text-slate-700">Submissions</span>
              </>
            )}
          </nav>
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 shadow-md shadow-amber-200">
              <ClipboardList className="h-6 w-6 text-white" aria-hidden />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {isBidsPaymentFollowup ? "Bids Payment followup" : meta.title}
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                {isBidsPaymentFollowup
                  ? "Bid submissions with submit status Order confirmed only."
                  : meta.description}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Stat cards — hidden on bids payment follow-up (order confirmed) view */}
      {!isBidsPaymentFollowup ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statsLoading ? (
            <div className="col-span-full flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-amber-600" aria-hidden />
            </div>
          ) : (
            BID_OVERVIEW_CARDS.map((card) => (
              <StatCard
                key={card.slug}
                card={card}
                stats={overviewStats}
                active={slug === card.slug}
                onSelect={() => {
                  if (slug !== card.slug) {
                    router.push(`${gemCrmBase}/support/${card.slug}`);
                  }
                }}
              />
            ))
          )}
        </div>
      ) : null}

      {/* Info bar + toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 text-sm text-slate-600">
          <span>
            Showing page <strong className="text-slate-900">{pagination.page}</strong> of{" "}
            <strong className="text-slate-900">{pagination.totalPages || 1}</strong>
          </span>
          <span className="hidden sm:inline">|</span>
          <span>
            Total records:{" "}
            <strong className="text-slate-900">
              {pagination.total.toLocaleString("en-IN")}
            </strong>
          </span>
          {!loading && rows.length > 0 ? (
            <>
              <span className="hidden sm:inline">|</span>
              <span>
                Page bid value total:{" "}
                <strong className="text-slate-900">{formatInr(totals)}</strong>
              </span>
            </>
          ) : null}
        </div>
        <div className="flex w-full flex-wrap items-end justify-end gap-2">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Sales person
              <select
                value={crmSalesPersonFilter}
                onChange={(e) => setCrmSalesPersonFilter(e.target.value)}
                className="h-[2.375rem] min-w-[11rem] max-w-[14rem] rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-800 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
              >
                <option value="">All sales persons</option>
                {crmSalesPersonOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {seeAllSupportWork ? (
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
                Created by
                <select
                  value={createdByFilter}
                  onChange={(e) => setCreatedByFilter(e.target.value)}
                  className="h-[2.375rem] min-w-[11rem] rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-800 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                >
                  <option value="">All creators</option>
                  {createdByOptions.map((opt) => (
                    <option key={opt.empId} value={String(opt.empId)}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Created from
              <TypeableDateFilterInput
                value={dateFrom}
                onChange={setDateFrom}
                className="w-[10.5rem] rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Created to
              <TypeableDateFilterInput
                value={dateTo}
                onChange={setDateTo}
                className="w-[10.5rem] rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
            </label>
            {appliedDateFrom ||
            appliedDateTo ||
            appliedCreatedByFilter ||
            appliedCrmSalesPersonFilter ? (
              <button
                type="button"
                onClick={clearDateFilters}
                className="mb-0.5 inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Clear filters
              </button>
            ) : null}
          </div>
          {/* search */}
          <div className="relative w-full min-w-[220px] sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="search"
              placeholder="Search anything — bid no., GEM ID, customer, company, contact, status…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applySearch();
                }
              }}
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
            />
          </div>
          {/* search button */}
          <button
            type="button"
            onClick={applySearch}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700"
          >
            <Search className="h-4 w-4" aria-hidden />
            Search
          </button>
          {/* Add Bid */}
          <button
            type="button"
            onClick={() =>
              router.push(`${gemCrmBase}/bids/new${supportBidQueryString(slug)}`)
            }
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-amber-200 transition hover:from-amber-600 hover:to-amber-700"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add Bid
          </button>
          {/* view toggle */}
          <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition ${
                viewMode === "list"
                  ? "bg-amber-100 text-amber-700"
                  : "text-slate-400 hover:text-slate-600"
              }`}
              title="List view"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition ${
                viewMode === "grid"
                  ? "bg-amber-100 text-amber-700"
                  : "text-slate-400 hover:text-slate-600"
              }`}
              title="Grid view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
          {/* export */}
          <button
            type="button"
            onClick={handleExport}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
          {/* refresh */}
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-10 w-10 animate-spin text-amber-600" aria-hidden />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-slate-500">No bids found.</p>
        ) : viewMode === "list" ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-amber-50/60">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Created by /<br />
                    date
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Customer ID
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Bid Number
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Department (Company Name)
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Product Model
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Qty
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Bid Value
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Followup Status
                  </th>
                  <th className="min-w-[8rem] max-w-xs px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Remark
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const docCount = bidDocumentCount(row);
                  const bidNumber =
                    row.bid_number?.trim() || row.gem_bid_no?.trim() || "#" + row.bid_id;
                  return (
                    <tr key={row.bid_id} className="hover:bg-amber-50/30">
                      <td className="px-4 py-3 align-top">
                        <CreatedByDateCell row={row} />
                      </td>
                      <td className="px-4 py-3 align-top">
                        <SupportCrmCustomerIdCell
                          {...supportCrmCustomerIdCellPropsFromBidRow(row)}
                          gemCrmBase={gemCrmBase}
                        />
                      </td>
                      <td className="min-w-[11rem] max-w-md px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="inline-block whitespace-normal break-all leading-snug font-semibold text-amber-800"
                            title={bidNumber}
                          >
                            {bidNumber}
                          </span>
                          <CopyButton value={bidNumber} />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <DepartmentCell row={row} />
                      </td>
                      <td className="px-4 py-3">
                        <ModelStateCell row={row} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums font-medium text-slate-900">
                        {row.total_quantity != null && row.total_quantity !== ""
                          ? row.total_quantity
                          : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-left tabular-nums">
                        <div className="text-xs text-slate-500">
                          Buyer value:{" "}
                          <span className="font-semibold text-slate-900">
                            {row.estimated_bid_value != null && row.estimated_bid_value !== ""
                              ? formatInr(row.estimated_bid_value)
                              : "—"}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          our value:{" "}
                          <span className="font-semibold text-slate-900">
                            {row.bid_value != null && row.bid_value !== ""
                              ? formatInr(row.bid_value)
                              : "—"}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          RA Value (₹)*:{" "}
                          <span className="font-semibold text-slate-900">
                            {row.ra_last_price != null && row.ra_last_price !== ""
                              ? formatInr(row.ra_last_price)
                              : "—"}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <BidTagsCell bidStatus={row.bid_status} bidSubmitStatus={row.bid_submit_status} />
                      </td>
                      <td className="max-w-xs px-4 py-3 text-slate-700">
                        {supportBidRemarkText(row) ? (
                          <span
                            className="line-clamp-2 whitespace-pre-wrap break-words text-sm"
                            title={supportBidRemarkText(row)}
                          >
                            {supportBidRemarkText(row)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <SupportBidActions
                          row={row}
                          docCount={docCount}
                          bidCount={Number(row.customer_bid_count) || 1}
                          onFollowup={setFollowupBidId}
                          onDocuments={setDocumentsRow}
                          onHistory={setHistoryRow}
                          onCustomerBids={openCustomerBids}
                          supportSlug={slug}
                          gemCrmBase={gemCrmBase}
                          onReject={openReject}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rows.map((row, idx) => (
              <BidCard
                key={row.bid_id}
                row={row}
                index={idx}
                slug={slug}
                gemCrmBase={gemCrmBase}
                onHistory={setHistoryRow}
                onDocuments={setDocumentsRow}
                onFollowup={setFollowupBidId}
                onCustomerBids={openCustomerBids}
                onReject={openReject}
              />
            ))}
          </div>
        )}

        {/* Pagination */}
        <div className="border-t border-slate-200 bg-slate-50/50">
          <Pagination
            pagination={pagination}
            onPageChange={handlePageChange}
            onLimitChange={handleLimitChange}
            loading={loading}
          />
        </div>
      </div>

      {historyRow ? (
        <BidFollowupHistoryModal row={historyRow} onClose={() => setHistoryRow(null)} />
      ) : null}
      {documentsRow ? (
        <GemBidDocumentsModal
          bid={documentsRow}
          onClose={() => setDocumentsRow(null)}
          onBidUpdated={(updated) => {
            setDocumentsRow(updated);
            setRows((prev) =>
              prev.map((r) => (r.bid_id === updated.bid_id ? { ...r, ...updated } : r)),
            );
          }}
        />
      ) : null}
      {customerBidsTarget ? (
        <GemCustomerBidsModal
          company={customerBidsTarget.company}
          contact={customerBidsTarget.contact}
          type={meta.apiType}
          onClose={() => setCustomerBidsTarget(null)}
        />
      ) : null}
      {followupBidId ? (
        <GemBidFollowupModal
          bidId={followupBidId}
          onClose={closeFollowupModal}
          onSaved={fetchRows}
        />
      ) : null}
      {rejectRow ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Reject bid submission</h3>
            <p className="mt-2 text-sm text-slate-600">
              {rejectRow.gem_bid_no || rejectRow.bid_number || `#${rejectRow.bid_id}`} — GEM
              user with the same GEM bid ID will see this on their dashboard.
            </p>
            <label className="mt-4 block text-sm font-medium text-slate-700">
              Remark (optional)
              <textarea
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                rows={3}
                value={rejectRemark}
                onChange={(e) => setRejectRemark(e.target.value)}
              />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={rejectBusy}
                onClick={() => setRejectRow(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rejectBusy}
                onClick={submitReject}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {rejectBusy ? "Rejecting…" : "Reject"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
