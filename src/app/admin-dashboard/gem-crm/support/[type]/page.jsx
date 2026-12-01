"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Ban,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Eye,
  FileInput,
  Loader2,
  Pencil,
  History,
  FileText,
  Plus,
  Search,
  XCircle,
  Calendar,
  Copy,
  List,
  LayoutGrid,
  Download,
  RefreshCw,
  Phone,
  ClipboardList,
  MessageSquare,
} from "lucide-react";
import toast from "react-hot-toast";
import { labelCallStatus } from "@/lib/gemSalesL1Links";
import {
  BidOutcomeStatusCell,
  BidPipelineTagCell,
} from "@/components/gem-crm/BidStatusTableCell";
import BidFollowupHistoryModal from "@/components/gem-crm/BidFollowupHistoryModal";
import GemBidFollowupModal from "@/components/gem-crm/GemBidFollowupModal";
import GemBidDocumentsModal from "@/components/gem-crm/GemBidDocumentsModal";
import { bidDocumentCount } from "@/lib/bidDocuments";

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

const PERIOD_OPTIONS = [
  { id: "30d", label: "Last 30 Days" },
  { id: "7d", label: "Last 7 Days" },
  { id: "90d", label: "Last 90 Days" },
  { id: "all", label: "All Time" },
];

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN");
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
  const customerId = row.customer_id != null && String(row.customer_id).trim() !== "" ? String(row.customer_id).trim() : null;
  const company =
    row.dept_company?.trim() || row.customer_company?.trim() || row.item_category?.trim() || null;
  const client = row.dept_client_name?.trim() || row.customer_contact_name?.trim() || null;
  const phone = row.dept_contact?.trim() || row.customer_phone?.trim() || null;
  const email = row.dept_email?.trim() || row.customer_email?.trim() || null;
  const department =
    row.item_category?.trim() &&
    row.customer_company?.trim() &&
    row.item_category.trim() !== row.customer_company.trim()
      ? row.item_category.trim()
      : null;

  if (!customerId && !company && !client && !phone && !email && !department) {
    return <span className="text-slate-400">—</span>;
  }

  return (
    <div className="min-w-[11rem] max-w-sm space-y-0.5 text-xs leading-snug">
      {department ? (
        <p className="font-semibold text-violet-900">{department}</p>
      ) : null}
      <DepartmentDetail label="Customer ID" value={customerId ? `#${customerId}` : null} />
      <DepartmentDetail label="Company" value={company} />
      <DepartmentDetail label="Client" value={client} />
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

/* ---------------- Call status cell with green Call button ---------------- */
function CallStatusCell({ row }) {
  const status = row.call_status;
  if (!status) return <span className="text-slate-400">—</span>;
  const label = labelCallStatus(status);
  if (String(status).toLowerCase() === "call") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
        <Phone className="h-3.5 w-3.5" />
        {label}
      </span>
    );
  }
  return <span className="text-sm text-slate-700">{label}</span>;
}

/* ---------------- Status dot cell ---------------- */
function StatusDotCell({ bidStatus }) {
  // Reuse outcome label but show as a dot pill
  return <BidOutcomeStatusCell bidStatus={bidStatus} />;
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

/* ---------------- Bid card (grid view) ---------------- */
function BidCard({ row, index, slug, onHistory, onDocuments, onFollowup }) {
  const totalAmt =
    row.total_bid_amount ?? row.bid_value ?? row.estimated_bid_value;
  const docCount = bidDocumentCount(row);
  const bidNumber =
    row.bid_number?.trim() || row.gem_bid_no?.trim() || "#" + row.bid_id;

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-amber-300 hover:shadow-md">
      {/* top row: number + actions */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-amber-600">#{index + 1}</span>
            <span
              className="inline-block truncate text-sm font-semibold text-amber-700"
              title={bidNumber}
            >
              {bidNumber}
            </span>
            <CopyButton value={bidNumber} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <StatusDotCell bidStatus={row.bid_status} />
            <BidPipelineTagCell bidStatus={row.bid_status} />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Link
            href={`/admin-dashboard/gem-crm/bids/${row.bid_id}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-amber-50 hover:text-amber-700"
            title="View"
          >
            <Eye className="h-4 w-4" />
          </Link>
          <Link
            href={`/admin-dashboard/gem-crm/bids/${row.bid_id}/edit`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-amber-50 hover:text-amber-700"
            title="Edit"
          >
            <Pencil className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={() => onFollowup(row.bid_id)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-700"
            title="Follow-up"
          >
            <MessageSquare className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDocuments(row)}
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-amber-50 hover:text-amber-700"
            title={docCount > 0 ? `Documents (${docCount})` : "Documents"}
          >
            <FileText className="h-4 w-4" />
            {docCount > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-bold text-white">
                {docCount}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => onHistory(row)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-amber-50 hover:text-amber-700"
            title="History"
          >
            <History className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* department / company */}
      <div className="mt-3 space-y-0.5 text-xs leading-snug">
        <DepartmentCell row={row} />
      </div>

      {/* product model / state */}
      <div className="mt-2">
        <ModelStateCell row={row} />
      </div>

      {/* meta row: dates + call status */}
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div>
          <p className="text-slate-400">Created</p>
          <p className="flex items-center gap-1 font-medium text-slate-700">
            <Calendar className="h-3 w-3 text-slate-400" />
            {formatDate(row.created_date || row.created_at)}
          </p>
        </div>
        <div>
          <p className="text-slate-400">Submission</p>
          <p className="font-medium text-slate-700">
            {formatDate(row.submission_date || row.bid_open_date)}
          </p>
        </div>
        <div>
          <p className="text-slate-400">Call Status</p>
          <div className="mt-0.5">
            <CallStatusCell row={row} />
          </div>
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
        {row.remarks?.trim() ? (
          <div className="max-w-[55%] text-right">
            <p className="text-xs text-slate-400">Remark</p>
            <p
              className="line-clamp-2 text-xs text-slate-600"
              title={row.remarks.trim()}
            >
              {row.remarks.trim()}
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
  const slug = String(params?.type || "");
  const meta = TYPE_META[slug];

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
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
  const [followupBidId, setFollowupBidId] = useState(null);
  const [period, setPeriod] = useState("30d");
  const [viewMode, setViewMode] = useState("list"); // list | grid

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
    const t = setTimeout(() => setSearchDebounced(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchRows = useCallback(async () => {
    if (!meta) return;
    try {
      setLoading(true);
      const qs = new URLSearchParams({
        type: meta.apiType,
        page: String(pagination.page),
        limit: String(pagination.limit),
        ...(searchDebounced && { search: searchDebounced }),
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
  }, [meta, pagination.page, pagination.limit, searchDebounced]);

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
      router.replace(`/admin-dashboard/gem-crm/support/${slug}`, { scroll: false });
    }
  }, [router, searchParams, slug]);

  useEffect(() => {
    setPagination((p) => ({ ...p, page: 1 }));
  }, [searchDebounced, slug]);

  const totals = useMemo(() => {
    return rows.reduce(
      (sum, row) =>
        sum +
        (parseFloat(row.total_bid_amount) ||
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

  const handleExport = () => {
    if (rows.length === 0) {
      toast.error("No data to export");
      return;
    }

    const headers = [
      "#",
      "Bid Number",
      "Created Date",
      "Submission Date",
      "Customer ID",
      "Company",
      "Client",
      "Contact",
      "Email",
      "Product Model",
      "State",
      "Bid Value",
      "Call Status",
      "Status",
      "Pipeline Tag",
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

    const statusLabel = (status) => {
      const map = {
        pending: "Pending",
        won: "Won",
        lost: "Lost",
      };
      return map[String(status || "").toLowerCase()] || status || "—";
    };

    const pipelineLabel = (status) => {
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
      const s = String(status || "").toLowerCase();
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
        formatDate(row.created_date || row.created_at),
        formatDate(row.submission_date || row.bid_open_date),
        row.customer_id ? "#" + row.customer_id : "",
        company,
        client,
        contact,
        email,
        model,
        state,
        totalAmt != null && totalAmt !== "" ? formatInr(totalAmt) : "",
        row.call_status ? labelCallStatus(row.call_status) : "",
        statusLabel(row.bid_status),
        pipelineLabel(row.bid_status),
        row.remarks?.trim() || "",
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
      <div className="space-y-4 p-2">
        <p className="text-slate-600">Unknown view.</p>
        <Link
          href="/admin-dashboard/gem-crm/support"
          className="text-violet-700 hover:underline"
        >
          Back to GEM Support
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-1 sm:p-2">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="mb-2 flex items-center gap-1.5 text-sm text-slate-500">
            <button
              type="button"
              onClick={() => router.push("/admin-dashboard/gem-crm/support")}
              className="font-medium text-amber-700 hover:text-amber-900"
            >
              GEM Support
            </button>
            <ChevronRight className="h-4 w-4 text-slate-400" />
            <span className="font-semibold text-slate-700">Submissions</span>
          </nav>
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 shadow-md shadow-amber-200">
              <ClipboardList className="h-6 w-6 text-white" aria-hidden />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {meta.title}
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">{meta.description}</p>
            </div>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:justify-end">
          {/* period filter */}
          <label className="relative inline-flex items-center">
            <Calendar
              className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
              aria-hidden
            />
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="appearance-none rounded-full border border-slate-200 bg-white py-2 pl-10 pr-9 text-sm font-medium text-slate-700 shadow-sm focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-100"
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
          {/* search */}
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="search"
              placeholder="Search GEM bid no., company, product…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
            />
          </div>
          {/* Add Bid */}
          <button
            type="button"
            onClick={() => router.push("/admin-dashboard/gem-crm/bids/new")}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-amber-200 transition hover:from-amber-600 hover:to-amber-700"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add Bid
          </button>
        </div>
      </div>

      {/* Stat cards */}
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
                  router.push(`/admin-dashboard/gem-crm/support/${card.slug}`);
                }
              }}
            />
          ))
        )}
      </div>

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
        <div className="flex items-center gap-2">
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
                  <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    #
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Bid Number
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Created Date
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Bid /<br />Submission Date
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Department (Company Name)
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Product Model / State
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Bid Value
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Call Status
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Status
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Pipeline Tag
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
                {rows.map((row, idx) => {
                  const totalAmt =
                    row.total_bid_amount ?? row.bid_value ?? row.estimated_bid_value;
                  const docCount = bidDocumentCount(row);
                  const bidNumber =
                    row.bid_number?.trim() || row.gem_bid_no?.trim() || "#" + row.bid_id;
                  return (
                    <tr key={row.bid_id} className="hover:bg-amber-50/30">
                      <td className="px-3 py-3 text-sm font-medium text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="min-w-[11rem] max-w-md px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="inline-block whitespace-normal break-all leading-snug font-medium text-amber-700"
                            title={bidNumber}
                          >
                            {bidNumber}
                          </span>
                          <CopyButton value={bidNumber} />
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {formatDate(row.created_date || row.created_at)}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {formatDate(row.submission_date || row.bid_open_date)}
                      </td>
                      <td className="px-4 py-3">
                        <DepartmentCell row={row} />
                      </td>
                      <td className="px-4 py-3">
                        <ModelStateCell row={row} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums font-medium text-slate-900">
                        {totalAmt != null && totalAmt !== "" ? formatInr(totalAmt) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <CallStatusCell row={row} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusDotCell bidStatus={row.bid_status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <BidPipelineTagCell bidStatus={row.bid_status} />
                      </td>
                      <td className="max-w-xs px-4 py-3 text-slate-700">
                        {row.remarks?.trim() ? (
                          <span
                            className="line-clamp-2 whitespace-pre-wrap break-words text-sm"
                            title={row.remarks.trim()}
                          >
                            {row.remarks.trim()}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/admin-dashboard/gem-crm/bids/${row.bid_id}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-amber-50 hover:text-amber-700"
                            title="View"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          <Link
                            href={`/admin-dashboard/gem-crm/bids/${row.bid_id}/edit`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-amber-50 hover:text-amber-700"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setFollowupBidId(row.bid_id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-emerald-50 hover:text-emerald-700"
                            title="Follow-up"
                          >
                            <MessageSquare className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDocumentsRow(row)}
                            className="relative inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-amber-50 hover:text-amber-700"
                            title={docCount > 0 ? `Documents (${docCount})` : "Documents"}
                          >
                            <FileText className="h-4 w-4" />
                            {docCount > 0 ? (
                              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-bold text-white">
                                {docCount}
                              </span>
                            ) : null}
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryRow(row)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-amber-50 hover:text-amber-700"
                            title="History"
                          >
                            <History className="h-4 w-4" />
                          </button>
                        </div>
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
                onHistory={setHistoryRow}
                onDocuments={setDocumentsRow}
                onFollowup={setFollowupBidId}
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
        <GemBidDocumentsModal bid={documentsRow} onClose={() => setDocumentsRow(null)} />
      ) : null}
      {followupBidId ? (
        <GemBidFollowupModal
          bidId={followupBidId}
          onClose={closeFollowupModal}
          onSaved={fetchRows}
        />
      ) : null}
    </div>
  );
}
