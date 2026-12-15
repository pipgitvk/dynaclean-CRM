"use client";

import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { jakartaSans } from "@/lib/plusJakartaSans";

import { useState, useEffect } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import {
  gemBidBackHref,
  getSupportBackHref,
  withSupportReturnContext,
} from "@/lib/gemSupportBidNav";
import {
  ArrowLeft,
  Pencil,
  Trash2,
  Upload,
  FileText,
  Download,
  X,
  DollarSign,
  Calendar,
  User,
  ShieldCheck,
  History,
  Package,
  Star,
  Trophy,
  Layers,
  Shield,
  Landmark,
  MessageSquare,
  Clock,
  Eye,
  ExternalLink,
  FileSpreadsheet,
  File,
} from "lucide-react";
import toast from "react-hot-toast";
import { parseBidDocuments } from "@/lib/bidDocuments";
import Link from "next/link";
import GemBidFollowupModal from "@/components/gem-crm/GemBidFollowupModal";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const formatINR = (val) => {
  if (val == null || val === "") return "-";
  const num = Number(val);
  if (isNaN(num)) return "-";
  return `₹${num.toLocaleString("en-IN")}`;
};

const formatDateTime = (val) => {
  if (!val) return "-";
  const d = new Date(val);
  if (isNaN(d.getTime())) return val;
  const day = String(d.getDate()).padStart(2, "0");
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm}:${ss}`;
};

const formatDate = (val) => {
  if (!val) return "-";
  const d = new Date(val);
  if (isNaN(d.getTime())) return val;
  const day = String(d.getDate()).padStart(2, "0");
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

const fileSizeLabel = (bytes) => {
  if (!bytes) return "";
  const n = Number(bytes);
  if (isNaN(n)) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

const fileIcon = (name = "") => {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return { Icon: FileText, color: "text-rose-500", bg: "bg-rose-50" };
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) return { Icon: FileSpreadsheet, color: "text-emerald-600", bg: "bg-emerald-50" };
  if (lower.endsWith(".doc") || lower.endsWith(".docx")) return { Icon: File, color: "text-blue-600", bg: "bg-blue-50" };
  return { Icon: File, color: "text-gray-500", bg: "bg-gray-50" };
};

/* ------------------------------------------------------------------ */
/*  Status badges                                                      */
/* ------------------------------------------------------------------ */

const STATUS_BADGE_STYLES = {
  new: "bg-blue-100 text-blue-700 border-blue-200",
  under_review: "bg-yellow-100 text-yellow-700 border-yellow-200",
  technical_preparation: "bg-purple-100 text-purple-700 border-purple-200",
  submitted: "bg-indigo-100 text-indigo-700 border-indigo-200",
  technical_qualified: "bg-teal-100 text-teal-700 border-teal-200",
  ra_participated: "bg-orange-100 text-orange-700 border-orange-200",
  opened: "bg-amber-100 text-amber-700 border-amber-200",
  won: "bg-emerald-100 text-emerald-700 border-emerald-200",
  lost: "bg-red-100 text-red-700 border-red-200",
  cancelled: "bg-gray-100 text-gray-600 border-gray-200",
};

const Pill = ({ children, className = "" }) => (
  <span
    className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${className}`}
  >
    {children}
  </span>
);

const StatusBadge = ({ status }) => {
  const style = STATUS_BADGE_STYLES[status] || "bg-gray-100 text-gray-600 border-gray-200";
  return (
    <Pill className={style}>
      {(status || "pending").replace(/_/g, " ").toUpperCase()}
    </Pill>
  );
};

/* ------------------------------------------------------------------ */
/*  Reusable card shell                                                */
/* ------------------------------------------------------------------ */

function SectionCard({ icon: Icon, title, children, className = "" }) {
  return (
    <div className={`bg-white rounded-xl border border-amber-100 shadow-sm overflow-hidden ${className}`}>
      <div className="flex items-center gap-2 px-4 py-3 bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-100">
        <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-amber-100 text-amber-700">
          <Icon className="w-4 h-4" />
        </span>
        <h3 className="text-sm font-bold text-gray-800">{title}</h3>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function DetailRow({ label, value, valueClassName = "" }) {
  return (
    <div className="flex justify-between items-start gap-4 py-2 border-b border-gray-100 last:border-0">
      <span className="text-sm text-gray-500 whitespace-nowrap">{label}</span>
      <span className={`text-sm font-medium text-gray-900 text-right break-words ${valueClassName}`}>
        {value ?? value === 0 ? value : "-"}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Golden wave decoration (top-right)                                 */
/* ------------------------------------------------------------------ */

function GoldenWave() {
  return (
    <svg
      className="absolute top-0 right-0 h-24 md:h-32 w-full pointer-events-none"
      viewBox="0 0 1440 120"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M0,40 C320,120 640,0 960,40 C1120,60 1280,100 1440,30 L1440,0 L0,0 Z"
        fill="url(#goldWave)"
        opacity="0.35"
      />
      <path
        d="M0,60 C360,130 720,10 1080,60 C1200,76 1320,110 1440,50 L1440,0 L0,0 Z"
        fill="url(#goldWave2)"
        opacity="0.25"
      />
      <defs>
        <linearGradient id="goldWave" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="50%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
        <linearGradient id="goldWave2" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="100%" stopColor="#fcd34d" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Winner laurel (for Bid Opened Details)                             */
/* ------------------------------------------------------------------ */

function WinnerLaurel() {
  return (
    <div className="hidden md:flex flex-col items-center justify-center text-amber-400 shrink-0">
      <svg width="110" height="120" viewBox="0 0 120 130" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="laurelGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fcd34d" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
        </defs>
        {/* Crown */}
        <path
          d="M60 18 L48 40 L38 34 L44 58 L76 58 L82 34 L72 40 Z"
          fill="url(#laurelGold)"
          stroke="#b45309"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <circle cx="44" cy="34" r="2.5" fill="#fde68a" />
        <circle cx="60" cy="20" r="2.5" fill="#fde68a" />
        <circle cx="76" cy="34" r="2.5" fill="#fde68a" />
        {/* Left laurel branch */}
        <g stroke="url(#laurelGold)" strokeWidth="2" fill="url(#laurelGold)" strokeLinecap="round">
          <path d="M30 70 C20 90 26 110 40 120" strokeWidth="2.5" fill="none" />
          <ellipse cx="26" cy="78" rx="7" ry="3.5" transform="rotate(-30 26 78)" />
          <ellipse cx="24" cy="90" rx="7" ry="3.5" transform="rotate(-20 24 90)" />
          <ellipse cx="26" cy="102" rx="7" ry="3.5" transform="rotate(-10 26 102)" />
          <ellipse cx="32" cy="112" rx="7" ry="3.5" transform="rotate(10 32 112)" />
        </g>
        {/* Right laurel branch */}
        <g stroke="url(#laurelGold)" strokeWidth="2" fill="url(#laurelGold)" strokeLinecap="round">
          <path d="M90 70 C100 90 94 110 80 120" strokeWidth="2.5" fill="none" />
          <ellipse cx="94" cy="78" rx="7" ry="3.5" transform="rotate(30 94 78)" />
          <ellipse cx="96" cy="90" rx="7" ry="3.5" transform="rotate(20 96 90)" />
          <ellipse cx="94" cy="102" rx="7" ry="3.5" transform="rotate(10 94 102)" />
          <ellipse cx="88" cy="112" rx="7" ry="3.5" transform="rotate(-10 88 112)" />
        </g>
        {/* Bottom ribbon */}
        <path d="M48 120 L60 128 L72 120" stroke="#b45309" strokeWidth="2" fill="none" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main page                                                          */
/* ------------------------------------------------------------------ */

export default function BidDetailsPage({ params }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const gemCrmBase = getGemCrmBasePath(pathname);
  const backHref = gemBidBackHref({ searchParams, defaultHref: `${gemCrmBase}/bids` });
  const [bid, setBid] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [logs, setLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [documentName, setDocumentName] = useState("");
  const [documentType, setDocumentType] = useState("");
  const [bidId, setBidId] = useState(null);
  const [showFollowupModal, setShowFollowupModal] = useState(false);

  const handleViewFile = (filePath) => {
    if (!filePath) return;
    if (filePath.includes("cloudinary.com")) {
      const proxyUrl = `/api/cloudinary-proxy?url=${encodeURIComponent(filePath)}`;
      window.open(proxyUrl, "_blank");
    } else {
      window.open(filePath, "_blank");
    }
  };

  useEffect(() => {
    const resolveParams = async () => {
      const resolvedParams = await params;
      setBidId(resolvedParams.bid_id);
    };
    resolveParams();
  }, [params]);

  useEffect(() => {
    const supportBack = getSupportBackHref(searchParams, gemCrmBase);
    if (supportBack) {
      router.replace(supportBack);
      return;
    }
    if (bidId) {
      fetchBidDetails();
    }
  }, [bidId, searchParams, gemCrmBase, router]);

  const fetchBidDetails = async () => {
    try {
      const res = await fetch(`/api/gem-crm/bids/${bidId}`);
      const result = await res.json();
      if (result.success) {
        setBid(result.data);
        setDocuments(result.documents || []);
        setLogs(result.logs || []);
      } else {
        toast.error("Failed to fetch bid details");
      }
    } catch (error) {
      console.error("Error fetching bid details:", error);
      toast.error("Error fetching bid details");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to delete this bid?")) return;

    try {
      const res = await fetch(`/api/gem-crm/bids/${bidId}`, {
        method: "DELETE",
      });
      const result = await res.json();
      if (result.success) {
        toast.success("Bid deleted successfully");
        router.push(backHref);
      } else {
        toast.error(result.error || "Failed to delete bid");
      }
    } catch (error) {
      console.error("Error deleting bid:", error);
      toast.error("Error deleting bid");
    }
  };

  const handleUploadDocument = async (e) => {
    e.preventDefault();
    if (!uploadFile) {
      toast.error("Please select a file");
      return;
    }

    const formData = new FormData();
    formData.append("document", uploadFile);
    formData.append("document_name", documentName || uploadFile.name);
    formData.append("document_type", documentType);

    try {
      const res = await fetch(`/api/gem-crm/bids/${bidId}/documents`, {
        method: "POST",
        body: formData,
      });
      const result = await res.json();
      if (result.success) {
        toast.success("Document uploaded successfully");
        setShowUploadModal(false);
        setUploadFile(null);
        setDocumentName("");
        setDocumentType("");
        fetchBidDetails();
      } else {
        toast.error(result.error || "Failed to upload document");
      }
    } catch (error) {
      console.error("Error uploading document:", error);
      toast.error("Error uploading document");
    }
  };

  const handleDeleteDocument = async (documentId) => {
    if (!confirm("Are you sure you want to delete this document?")) return;

    try {
      const res = await fetch(`/api/gem-crm/bids/${bidId}/documents/${documentId}`, {
        method: "DELETE",
      });
      const result = await res.json();
      if (result.success) {
        toast.success("Document deleted successfully");
        fetchBidDetails();
      } else {
        toast.error(result.error || "Failed to delete document");
      }
    } catch (error) {
      console.error("Error deleting document:", error);
      toast.error("Error deleting document");
    }
  };

  if (isLoading) {
    return (
      <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] flex items-center justify-center h-64`}>
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-amber-500"></div>
      </div>
    );
  }

  if (!bid) {
    return (
      <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] text-center py-12`}>
        <p className="text-gray-500">Bid not found</p>
      </div>
    );
  }

  const openedDetailsVisible = ["opened", "won", "lost", "cancelled"].includes(bid.bid_status);

  return (
    <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] relative space-y-5`}>
      {/* Header with golden wave */}
      <div className="relative bg-white rounded-xl border border-amber-100 shadow-sm overflow-hidden">
        <GoldenWave />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push(backHref)}
              className="p-2 hover:bg-amber-50 rounded-lg transition-colors text-gray-600"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 text-amber-700 shrink-0">
              <Package className="w-6 h-6" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-gray-900 leading-tight">
                {bid.bid_title || "Bid Details"}
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">
                {bid.bid_number && `Bid #: ${bid.bid_number}`}
                {bid.gem_bid_no && ` | GEM #: ${bid.gem_bid_no}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                router.push(
                  withSupportReturnContext(`${gemCrmBase}/bids/${bidId}/edit`, searchParams),
                )
              }
              className="flex items-center gap-2 bg-white text-gray-700 border border-gray-200 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
            >
              <Pencil className="w-4 h-4" />
              Edit
            </button>
            <button
              onClick={handleDelete}
              className="flex items-center gap-2 bg-red-500 text-white px-4 py-2 rounded-lg hover:bg-red-600 transition-colors text-sm font-medium"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          </div>
        </div>
      </div>

      {/* Status cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Bid Status */}
        <div className="bg-gradient-to-br from-emerald-50 to-white rounded-xl border border-emerald-100 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex items-center justify-center w-11 h-11 rounded-full bg-emerald-100 text-emerald-600">
                <Star className="w-5 h-5" />
              </span>
              <div>
                <p className="text-xs text-gray-500 font-medium">Bid Status</p>
                <div className="mt-1">
                  <StatusBadge status={bid.bid_status} />
                </div>
              </div>
            </div>
            <Trophy className="w-5 h-5 text-emerald-400" />
          </div>
        </div>

        {/* Technical Status */}
        <div className="bg-gradient-to-br from-amber-50 to-white rounded-xl border border-amber-100 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex items-center justify-center w-11 h-11 rounded-full bg-amber-100 text-amber-600">
                <Layers className="w-5 h-5" />
              </span>
              <div>
                <p className="text-xs text-gray-500 font-medium">Technical Status</p>
                <div className="mt-1">
                  <Pill className="bg-amber-100 text-amber-700 border-amber-200">
                    {(bid.technical_status || "PENDING").toUpperCase()}
                  </Pill>
                </div>
              </div>
            </div>
            <ShieldCheck className="w-5 h-5 text-amber-400" />
          </div>
        </div>

        {/* Financial Status */}
        <div className="bg-gradient-to-br from-amber-50 to-white rounded-xl border border-amber-100 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex items-center justify-center w-11 h-11 rounded-full bg-amber-100 text-amber-600">
                <Shield className="w-5 h-5" />
              </span>
              <div>
                <p className="text-xs text-gray-500 font-medium">Financial Status</p>
                <div className="mt-1">
                  <Pill className="bg-amber-100 text-amber-700 border-amber-200">
                    {(bid.financial_status || "PENDING").toUpperCase()}
                  </Pill>
                </div>
              </div>
            </div>
            <DollarSign className="w-5 h-5 text-amber-400" />
          </div>
        </div>
      </div>

      {/* Basic Details | Dates & Values */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard icon={FileText} title="Basic Details">
          <div className="space-y-0">
            <DetailRow label="Bidding Platform" value={bid.bidding_platform} />
            <DetailRow label="Bid Number" value={bid.bid_number} />
            <DetailRow label="GEM Bid No" value={bid.gem_bid_no} />
            <DetailRow label="Bid Title" value={bid.bid_title} />
            <DetailRow label="Item Category" value={bid.item_category} />
            <DetailRow label="Bid Type" value={bid.bid_type} />
            <DetailRow label="Evaluation Method" value={bid.evaluation_method} />
            {bid.bid_link && (
              <DetailRow
                label="Bid Link"
                value={
                  <a
                    href={bid.bid_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-amber-600 hover:text-amber-700 hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    View Link
                  </a>
                }
              />
            )}
            {parseBidDocuments(bid.bid_documents || bid.bid_document).length > 0 && (
              <div className="flex justify-between items-start gap-4 py-2 border-b border-gray-100 last:border-0">
                <span className="text-sm text-gray-500 whitespace-nowrap">Bid Documents</span>
                <div className="flex flex-col items-end gap-1 max-w-xs">
                  {parseBidDocuments(bid.bid_documents || bid.bid_document).map((doc, index) => (
                    <button
                      key={`${doc.url}-${index}`}
                      type="button"
                      onClick={() => handleViewFile(doc.url)}
                      className="inline-flex items-center gap-1 text-sm font-medium text-amber-600 hover:text-amber-700 hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {doc.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard icon={Calendar} title="Dates & Values">
          <div className="space-y-0">
            <DetailRow label="Bid Start Date" value={formatDate(bid.bid_start_date)} />
            <DetailRow label="Bid End Date" value={formatDate(bid.bid_end_date)} />
            <DetailRow label="Bid Open Date" value={formatDate(bid.bid_open_date)} />
            <DetailRow label="Bid Validity Days" value={bid.bid_validity_days} />
            <DetailRow label="Estimated Bid Value" value={formatINR(bid.estimated_bid_value)} />
            <DetailRow label="Total Quantity" value={bid.total_quantity} />
            <DetailRow label="Delivery Days" value={bid.delivery_days} />
          </div>
        </SectionCard>

        {/* Assignment */}
        <SectionCard icon={User} title="Assignment">
          <div className="space-y-0">
            <DetailRow label="Assigned Employee" value={bid.assigned_employee_name} />
            <DetailRow
              label="Created By"
              value={
                bid.created_by ? (
                  <span className="inline-flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-gray-400" />
                    {bid.created_by}
                  </span>
                ) : (
                  "-"
                )
              }
            />
            <DetailRow
              label="Created At"
              value={
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-gray-400" />
                  {formatDateTime(bid.created_at)}
                </span>
              }
            />
            <DetailRow
              label="Updated At"
              value={
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-gray-400" />
                  {formatDateTime(bid.updated_at)}
                </span>
              }
            />
          </div>
        </SectionCard>

        {/* EMD / Bank Guarantee */}
        <SectionCard icon={Landmark} title="EMD / Bank Guarantee">
          <div className="space-y-0">
            <DetailRow
              label="EMD Required"
              value={
                bid.emd_required ? (
                  <Pill className="bg-emerald-100 text-emerald-700 border-emerald-200">
                    {String(bid.emd_required).toUpperCase()}
                  </Pill>
                ) : (
                  <Pill className="bg-gray-100 text-gray-500 border-gray-200">No</Pill>
                )
              }
            />
            <DetailRow label="EMD Amount" value={formatINR(bid.emd_amount)} />
            <DetailRow label="EPBG Percentage" value={bid.epbg_percentage} />
            <DetailRow label="EPBG Duration (Months)" value={bid.epbg_duration_months} />
            {bid.dd_party_name && (
              <>
                <DetailRow label="Linked DD/BG Party" value={bid.dd_party_name} />
                <DetailRow label="Linked DD/BG Amount" value={formatINR(bid.dd_amount)} />
                <DetailRow label="Linked DD/BG Status" value={bid.dd_status} />
              </>
            )}
          </div>
        </SectionCard>
      </div>

      {/* Bid Opened Details */}
      {openedDetailsVisible && (bid.l1_level || bid.l2_level || bid.l3_level) && (
        <div className="relative bg-gradient-to-br from-amber-50 via-orange-50 to-amber-50 rounded-xl border border-amber-200 shadow-sm overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-amber-200">
            <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-amber-200 text-amber-800">
              <Layers className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold text-gray-800">Bid Opened Details</h3>
          </div>
          <div className="p-4 flex flex-col md:flex-row items-stretch gap-4">
            <div className="flex-1 space-y-0">
              {bid.l1_level && (
                <>
                  <DetailRow label="L1 Company Name" value={bid.l1_level} />
                  <DetailRow label="L1 Price" value={formatINR(bid.l1_price)} />
                </>
              )}
              {bid.l2_level && (
                <>
                  <DetailRow label="L2 Company Name" value={bid.l2_level} />
                  <DetailRow label="L2 Price" value={formatINR(bid.l2_price)} />
                </>
              )}
              {bid.l3_level && (
                <>
                  <DetailRow label="L3 Company Name" value={bid.l3_level} />
                  <DetailRow label="L3 Price" value={formatINR(bid.l3_price)} />
                </>
              )}
            </div>
            <WinnerLaurel />
          </div>
        </div>
      )}

      {/* Remarks | Activity Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard icon={MessageSquare} title="Remarks">
          {bid.remarks ? (
            <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">{bid.remarks}</p>
          ) : (
            <p className="text-sm text-gray-400">No remarks added</p>
          )}
        </SectionCard>

        <SectionCard icon={Clock} title="Activity Logs">
          {logs.length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">No activity logs</p>
          ) : (
            <ol className="relative space-y-4 pl-2">
              {logs.map((log, idx) => {
                const status = (log.new_status || "").toLowerCase();
                const dotColor =
                  status === "won"
                    ? "bg-emerald-500"
                    : status === "opened"
                    ? "bg-amber-500"
                    : status === "submitted"
                    ? "bg-blue-500"
                    : "bg-gray-400";
                return (
                  <li key={log.log_id} className="relative flex gap-3">
                    {idx < logs.length - 1 && (
                      <span className="absolute left-[7px] top-5 bottom-[-16px] w-px bg-gray-200" />
                    )}
                    <span
                      className={`relative z-10 mt-1.5 w-3.5 h-3.5 rounded-full ${dotColor} ring-4 ring-white shrink-0`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-gray-900">
                          {log.old_status
                            ? `${log.old_status} → ${log.new_status}`
                            : log.new_status}
                        </span>
                        <span className="text-xs text-gray-400 whitespace-nowrap">
                          {formatDateTime(log.created_at)}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {log.remarks || "Status updated"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </SectionCard>
      </div>

      {/* Documents */}
      <SectionCard
        icon={FileText}
        title="Documents"
        className="lg:col-span-2"
      >
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs text-gray-400">
            {documents.length} document{documents.length === 1 ? "" : "s"} uploaded
          </p>
          <button
            onClick={() => setShowUploadModal(true)}
            className="flex items-center gap-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white px-4 py-2 rounded-lg hover:from-amber-600 hover:to-orange-600 transition-colors text-sm font-semibold shadow-sm"
          >
            <Upload className="w-4 h-4" />
            Upload Document
          </button>
        </div>

        {documents.length === 0 ? (
          <p className="text-gray-400 text-center py-8 text-sm">No documents uploaded</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {documents.map((doc) => {
              const { Icon, color, bg } = fileIcon(doc.document_name);
              return (
                <div
                  key={doc.document_id}
                  className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-100 hover:border-amber-200 hover:bg-amber-50/40 transition-colors group"
                >
                  <span className={`flex items-center justify-center w-10 h-10 rounded-lg ${bg} ${color} shrink-0`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {doc.document_name}
                    </p>
                    <p className="text-xs text-gray-400">
                      {fileSizeLabel(doc.file_size)}
                      {doc.document_type ? ` • ${doc.document_type}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleViewFile(doc.document_file)}
                      className="p-1.5 text-gray-400 hover:text-amber-600 hover:bg-amber-100 rounded-md transition-colors"
                      title="View"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleViewFile(doc.document_file)}
                      className="p-1.5 text-gray-400 hover:text-amber-600 hover:bg-amber-100 rounded-md transition-colors"
                      title="Download"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteDocument(doc.document_id)}
                      className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {bidId ? (
        <button
          type="button"
          onClick={() => setShowFollowupModal(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
        >
          <MessageSquare className="h-4 w-4" />
          Bid follow-up (notes &amp; call history)
        </button>
      ) : null}

      {showFollowupModal && bidId ? (
        <GemBidFollowupModal bidId={bidId} onClose={() => setShowFollowupModal(false)} />
      ) : null}

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Upload Document</h3>
              <button
                onClick={() => setShowUploadModal(false)}
                className="p-1 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadDocument} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Document Name
                </label>
                <input
                  type="text"
                  value={documentName}
                  onChange={(e) => setDocumentName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Document Type
                </label>
                <select
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                >
                  <option value="">Select Type</option>
                  <option value="technical">Technical</option>
                  <option value="financial">Financial</option>
                  <option value="commercial">Commercial</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  File
                </label>
                <input
                  type="file"
                  onChange={(e) => setUploadFile(e.target.files[0])}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-amber-50 file:text-amber-700 hover:file:bg-amber-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-lg hover:from-amber-600 hover:to-orange-600 transition-colors text-sm font-semibold"
                >
                  Upload
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
