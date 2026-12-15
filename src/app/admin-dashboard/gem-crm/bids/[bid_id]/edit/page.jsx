"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { jakartaSans } from "@/lib/plusJakartaSans";
import { useState, useEffect } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import { gemBidBackHref } from "@/lib/gemSupportBidNav";
import {
  Save,
  X,
  FileText,
  DollarSign,
  Calendar,
  User,
  Package,
  Layers,
  ShieldCheck,
  Landmark,
  MessageSquare,
  ArrowLeft,
  Flag,
  Building2,
} from "lucide-react";
import toast from "react-hot-toast";
import { parseBidDocuments } from "@/lib/bidDocuments";
import GemBidDepartmentSection from "@/components/gem-crm/GemBidDepartmentSection";
import GemBidDocumentUploadField from "@/components/gem-crm/GemBidDocumentUploadField";
import {
  SUPPORT_BID_STATUSES,
  SUPPORT_BID_STATUS_LABELS,
  bidStatusToSupportForm,
  resolveBidStatusForSave,
  workflowStatusFromDb,
  isLostBidOutcome,
  validateLostRemarkRequired,
} from "@/lib/gemSupportBidStatus";
import BidWorkflowStatusTags from "@/components/gem-crm/BidWorkflowStatusTags";
import GemSupportSubmissionNewBidForm from "@/components/gem-crm/GemSupportSubmissionNewBidForm";
import { isSupportSubmissionsNewBid } from "@/lib/gemSupportSubmissionBidOptions";

function clientNameFromCustomer(customer) {
  const built = String(customer?.customer_name || "").trim();
  if (built) return built;
  return `${customer?.first_name || ""} ${customer?.last_name || ""}`.trim();
}

/* ------------------------------------------------------------------ */
/*  Reusable visual primitives (match the bid details view page)       */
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

function SectionCard({ icon: Icon, title, children, className = "", bodyClassName = "" }) {
  return (
    <div className={`bg-white rounded-xl border border-amber-100 shadow-sm overflow-hidden ${className}`}>
      <div className="flex items-center gap-2 px-4 py-3 bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-100">
        <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-amber-100 text-amber-700">
          <Icon className="w-4 h-4" />
        </span>
        <h3 className="text-sm font-bold text-gray-800">{title}</h3>
      </div>
      <div className={`p-4 ${bodyClassName}`}>{children}</div>
    </div>
  );
}

const inputCls =
  "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none text-sm bg-white";

const labelCls = "block text-sm font-medium text-gray-700 mb-1";

export default function EditBidPage({ params }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const gemCrmBase = getGemCrmBasePath(pathname);
  const supportSubmissionsForm = isSupportSubmissionsNewBid(searchParams);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [bidId, setBidId] = useState(null);
  const backHref = gemBidBackHref({
    searchParams,
    defaultHref: `${gemCrmBase}/bids`,
    gemCrmBase,
  });
  const [bid, setBid] = useState(null);
  const [existingDocuments, setExistingDocuments] = useState([]);
  const [formData, setFormData] = useState({
    bidding_platform: "",
    bid_number: "",
    gem_bid_no: "",
    bid_title: "",
    bid_link: "",
    item_category: "",
    organisation_id: "",
    bid_start_date: "",
    bid_end_date: "",
    bid_open_date: "",
    bid_validity_days: "",
    model_id: "",
    specification: "",
    total_quantity: "",
    bid_type: "",
    evaluation_method: "",
    estimated_bid_value: "",
    bid_value: "",
    emd_required: "no",
    emd_amount: "",
    epbg_percentage: "",
    epbg_duration_months: "",
    reverse_auction: "no",
    turnover_required: "",
    oem_turnover_required: "",
    experience_required_years: "",
    delivery_days: "",
    inspection_required: "no",
    technical_status: "pending",
    financial_status: "pending",
    bid_status: "pending",
    workflow_status: "new",
    assigned_employee_id: "",
    dd_id: "",
    remarks: "",
    bid_document: [],
    ra_start_date: "",
    ra_end_date: "",
    ra_last_price: "",
    order_id: "",
    customer_id: "",
    dept_company: "",
    dept_client_name: "",
    dept_contact: "",
    dept_email: "",
    call_status: "",
    selected_level: "",
    l1_level: "",
    l1_price: "",
    l2_level: "",
    l2_price: "",
    l3_level: "",
    l3_price: "",
  });


  useEffect(() => {
    // Handle async params in Next.js 15+
    const resolveParams = async () => {
      const resolvedParams = await params;
      setBidId(resolvedParams.bid_id);
    };
    resolveParams();
  }, [params]);

  useEffect(() => {
    if (bidId && !supportSubmissionsForm) {
      fetchBidDetails();
      fetchEmployees();
    }
  }, [bidId, supportSubmissionsForm]);

  const fetchBidDetails = async () => {
    try {
      const res = await fetch(`/api/gem-crm/bids/${bidId}`);
      const result = await res.json();
      if (result.success) {
        const bid = result.data;

        // Helper function to format date for date input
        const formatDateForInput = (dateStr) => {
          if (!dateStr) return "";

          let date;
          if (typeof dateStr === 'string') {
            date = new Date(dateStr);
            if (isNaN(date.getTime())) {
              const parts = dateStr.split('-');
              if (parts.length === 3) {
                date = new Date(parts[0], parts[1] - 1, parts[2]);
              }
            }
          } else {
            date = new Date(dateStr);
          }

          if (isNaN(date.getTime())) {
            return "";
          }

          const year = date.getFullYear();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const day = String(date.getDate()).padStart(2, '0');
          return `${year}-${month}-${day}`;
        };

        const formattedStartDate = formatDateForInput(bid.bid_start_date);
        const formattedEndDate = formatDateForInput(bid.bid_end_date);
        const formattedOpenDate = formatDateForInput(bid.bid_open_date);

        setBid(bid);
        setExistingDocuments(parseBidDocuments(bid.bid_documents || bid.bid_document));

        setFormData({
        bidding_platform: bid.bidding_platform || "",
        bid_number: bid.bid_number || "",
        gem_bid_no: bid.gem_bid_no || "",
        bid_title: bid.bid_title || "",
        bid_link: bid.bid_link || "",
        item_category: bid.item_category || "",
        organisation_id: bid.organisation_id || "",
        bid_start_date: formattedStartDate,
        bid_end_date: formattedEndDate,
        bid_open_date: formattedOpenDate,
        bid_validity_days: bid.bid_validity_days || "",
        model_id: bid.model_id || "",
        specification: bid.specification || "",
        total_quantity: bid.total_quantity || "",
        bid_type: bid.bid_type || "",
        evaluation_method: bid.evaluation_method || "",
        estimated_bid_value: bid.estimated_bid_value || "",
        bid_value: bid.bid_value || "",
        emd_required: bid.emd_required || "no",
        emd_amount: bid.emd_amount || "",
        epbg_percentage: bid.epbg_percentage || "",
        epbg_duration_months: bid.epbg_duration_months || "",
        reverse_auction: bid.reverse_auction || "no",
        turnover_required: bid.turnover_required || "",
        oem_turnover_required: bid.oem_turnover_required || "",
        experience_required_years: bid.experience_required_years || "",
        delivery_days: bid.delivery_days || "",
        inspection_required: bid.inspection_required || "no",
        technical_status: bid.technical_status || "pending",
        financial_status: bid.financial_status || "pending",
        bid_status: bidStatusToSupportForm(bid.bid_status),
        workflow_status: workflowStatusFromDb(bid.bid_status),
        assigned_employee_id: bid.assigned_employee_id || "",
        dd_id: bid.dd_id || "",
        remarks: bid.remarks || "",
        bid_document: [],
        ra_participated: bid.ra_participated || "no",
        ra_start_date: formatDateForInput(bid.ra_start_date) || "",
        ra_end_date: formatDateForInput(bid.ra_end_date) || "",
        ra_last_price: bid.ra_last_price || "",
        customer_id: bid.customer_id || "",
        dept_company: bid.dept_company || "",
        dept_client_name: bid.dept_client_name || "",
        dept_contact: bid.dept_contact || "",
        dept_email: bid.dept_email || "",
        call_status: bid.call_status || "",
        order_id: bid.order_id || "",
        selected_level: bid.selected_level || "",
        l1_level: bid.l1_level || "",
        l1_price: bid.l1_price || "",
        l2_level: bid.l2_level || "",
        l2_price: bid.l2_price || "",
        l3_level: bid.l3_level || "",
        l3_price: bid.l3_price || "",
      });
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

  const fetchEmployees = async () => {
    try {
      const res = await fetch("/api/gem-crm/employees");
      const result = await res.json();
      if (result.success) {
        setEmployees(result.data || []);
      }
    } catch (error) {
      console.error("Error fetching employees:", error);
    }
  };

  const applyDepartmentFromCustomer = (customer) => {
    if (!customer) {
      setFormData((prev) => ({ ...prev, customer_id: "" }));
      return;
    }
    setFormData((prev) => ({
      ...prev,
      customer_id: String(customer.customer_id ?? "").trim(),
      dept_company: String(customer.company || "").trim(),
      dept_client_name: clientNameFromCustomer(customer),
      dept_contact: String(customer.phone || "").trim(),
      dept_email: String(customer.email || "").trim(),
    }));
  };

  const handleChange = (e) => {
    const { name, value, type, files } = e.target;
    if (type === "file") {
      setFormData((prev) => ({ ...prev, [name]: files[0] }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const lostRemarkErr = validateLostRemarkRequired(formData.bid_status, formData.remarks);
    if (lostRemarkErr) {
      toast.error(lostRemarkErr);
      return;
    }

    setIsSaving(true);

    try {
      const formDataToSend = new FormData();
      Object.keys(formData).forEach((key) => {
        if (key === "bid_document") {
          (formData.bid_document || []).forEach((file) => {
            formDataToSend.append("bid_document", file);
          });
          return;
        }
        if (key === "bid_status" || key === "workflow_status") return;
        if (formData[key] !== null && formData[key] !== "") {
          formDataToSend.append(key, formData[key]);
        }
      });
      if (isLostBidOutcome(formData.bid_status)) {
        formDataToSend.set("remarks", String(formData.remarks || "").trim());
      }
      formDataToSend.append(
        "bid_status",
        resolveBidStatusForSave(formData.bid_status, formData.workflow_status),
      );
      formDataToSend.append("keep_bid_documents", JSON.stringify(existingDocuments));

      const res = await fetch(`/api/gem-crm/bids/${bidId}`, {
        method: "PUT",
        body: formDataToSend,
      });

      const result = await res.json();
      if (result.success) {
        toast.success("Bid updated successfully");
        router.push(backHref);
      } else {
        toast.error(result.error || "Failed to update bid");
      }
    } catch (error) {
      console.error("Error updating bid:", error);
      toast.error("Error updating bid");
    } finally {
      setIsSaving(false);
    }
  };

  if (supportSubmissionsForm) {
    if (!bidId) {
      return (
        <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] flex h-64 items-center justify-center`}>
          <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-amber-500" />
        </div>
      );
    }
    return (
      <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)]`}>
        <GemSupportSubmissionNewBidForm backHref={backHref} bidId={bidId} />
      </div>
    );
  }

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
                Edit Bid
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">
                {bid.bid_number && `Bid #: ${bid.bid_number}`}
                {bid.gem_bid_no && ` | GEM #: ${bid.gem_bid_no}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push(backHref)}
              className="flex items-center gap-2 bg-white text-gray-700 border border-gray-200 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
            >
              <X className="w-4 h-4" />
              Cancel
            </button>
            <button
              type="submit"
              form="bid-edit-form"
              disabled={isSaving}
              className="flex items-center gap-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white px-5 py-2 rounded-lg hover:from-amber-600 hover:to-orange-600 transition-colors text-sm font-semibold disabled:opacity-50 shadow-sm"
            >
              <Save className="w-4 h-4" />
              {isSaving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      </div>

      {/* Outcome */}
      <SectionCard icon={Flag} title="Outcome">
        <div className="mb-4 flex flex-wrap gap-2">
          {SUPPORT_BID_STATUSES.map((status) => {
            const active = formData.bid_status === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setFormData((prev) => ({ ...prev, bid_status: status }))}
                className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? "border-amber-500 bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm"
                    : "border-gray-200 bg-gray-50 text-gray-700 hover:bg-amber-50 hover:border-amber-200"
                }`}
              >
                {SUPPORT_BID_STATUS_LABELS[status]}
              </button>
            );
          })}
        </div>
        <BidWorkflowStatusTags
          value={formData.workflow_status}
          disabled={formData.bid_status === "won" || formData.bid_status === "lost"}
          onChange={(tag) => setFormData((prev) => ({ ...prev, workflow_status: tag }))}
        />
        {isLostBidOutcome(formData.bid_status) ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50/60 p-4">
            <label className="mb-1 block text-sm font-semibold text-red-900">Remark *</label>
            <p className="mb-2 text-xs text-red-800">Lost bid ke liye remark zaroori hai.</p>
            <textarea
              name="remarks"
              value={formData.remarks}
              onChange={handleChange}
              rows={3}
              required
              className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-red-400 outline-none"
              placeholder="Reason for lost…"
            />
          </div>
        ) : null}
      </SectionCard>

      {/* Bid Opened Details */}
      {["pending", "won", "lost"].includes(formData.bid_status) && (
        <div className="bg-gradient-to-br from-amber-50 via-orange-50 to-amber-50 rounded-xl border border-amber-200 shadow-sm overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-amber-200">
            <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-amber-200 text-amber-800">
              <Layers className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold text-gray-800">Bid Opened Details</h3>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {/* L1 Fields */}
            <div>
              <label className={labelCls}>L1 Level (Company Name)</label>
              <input
                type="text"
                name="l1_level"
                value={formData.l1_level}
                onChange={handleChange}
                className={inputCls}
                placeholder="Company name"
              />
            </div>
            <div>
              <label className={labelCls}>L1 Price (₹)</label>
              <input
                type="number"
                name="l1_price"
                value={formData.l1_price}
                onChange={handleChange}
                step="0.01"
                className={inputCls}
                placeholder="Price"
              />
            </div>

            {/* L2 Fields */}
            <div>
              <label className={labelCls}>L2 Level (Company Name)</label>
              <input
                type="text"
                name="l2_level"
                value={formData.l2_level}
                onChange={handleChange}
                className={inputCls}
                placeholder="Company name"
              />
            </div>
            <div>
              <label className={labelCls}>L2 Price (₹)</label>
              <input
                type="number"
                name="l2_price"
                value={formData.l2_price}
                onChange={handleChange}
                step="0.01"
                className={inputCls}
                placeholder="Price"
              />
            </div>

            {/* L3 Fields */}
            <div>
              <label className={labelCls}>L3 Level (Company Name)</label>
              <input
                type="text"
                name="l3_level"
                value={formData.l3_level}
                onChange={handleChange}
                className={inputCls}
                placeholder="Company name"
              />
            </div>
            <div>
              <label className={labelCls}>L3 Price (₹)</label>
              <input
                type="number"
                name="l3_price"
                value={formData.l3_price}
                onChange={handleChange}
                step="0.01"
                className={inputCls}
                placeholder="Price"
              />
            </div>
          </div>
        </div>
      )}

      {/* Form */}
      <form id="bid-edit-form" onSubmit={handleSubmit} className="space-y-5">
        {/* Basic Information + Department (Company) Details — side by side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SectionCard icon={FileText} title="Basic Information">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Bidding Platform *</label>
                <select
                  name="bidding_platform"
                  value={formData.bidding_platform}
                  onChange={handleChange}
                  className={inputCls}
                  required
                >
                  <option value="">Select Platform</option>
                  <option value="GEM">GEM</option>
                  <option value="E Procurement">E Procurement</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className={labelCls}>GEM BID No *</label>
                <input
                  type="text"
                  name="bid_number"
                  value={formData.bid_number}
                  onChange={handleChange}
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className={labelCls}>GEM Bid No</label>
                <input
                  type="text"
                  name="gem_bid_no"
                  value={formData.gem_bid_no}
                  onChange={handleChange}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Product Name *</label>
                <input
                  type="text"
                  name="bid_title"
                  value={formData.bid_title}
                  onChange={handleChange}
                  className={inputCls}
                  required
                />
              </div>

              <div className="md:col-span-2">
                <label className={labelCls}>Bid Link</label>
                <input
                  type="url"
                  name="bid_link"
                  value={formData.bid_link}
                  onChange={handleChange}
                  className={inputCls}
                  placeholder="https://"
                />
              </div>

              <div>
                <label className={labelCls}>Item Category</label>
                <input
                  type="text"
                  name="item_category"
                  value={formData.item_category}
                  onChange={handleChange}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Organisation ID</label>
                <input
                  type="number"
                  name="organisation_id"
                  value={formData.organisation_id}
                  onChange={handleChange}
                  className={inputCls}
                />
              </div>
            </div>
          </SectionCard>

          {/* Department (Company) Details */}
          <SectionCard icon={Building2} title="Department (Company) Details">
            <p className="text-xs text-gray-500 mb-3">
              Search customer to auto-fill, or enter details manually
            </p>
            <GemBidDepartmentSection
              customerId={formData.customer_id}
              deptCompany={formData.dept_company}
              deptClientName={formData.dept_client_name}
              deptContact={formData.dept_contact}
              deptEmail={formData.dept_email}
              onCustomerIdChange={(id) =>
                setFormData((prev) => ({ ...prev, customer_id: id }))
              }
              onCustomerSelect={applyDepartmentFromCustomer}
              onFieldChange={handleChange}
              inputClassName={inputCls}
              iconClassName="text-amber-500"
            />
          </SectionCard>
        </div>

        {/* Status + Dates + Financial + Assignment + Remarks — 2-column grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Status Section */}
        <SectionCard icon={ShieldCheck} title="Status">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Outcome status</label>
              <select
                name="bid_status"
                value={formData.bid_status}
                onChange={handleChange}
                className={inputCls}
              >
                {SUPPORT_BID_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {SUPPORT_BID_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>

            <BidWorkflowStatusTags
              value={formData.workflow_status}
              disabled={formData.bid_status === "won" || formData.bid_status === "lost"}
              onChange={(tag) => setFormData((prev) => ({ ...prev, workflow_status: tag }))}
            />

            <div>
              <label className={labelCls}>Technical Status</label>
              <select
                name="technical_status"
                value={formData.technical_status}
                onChange={handleChange}
                className={inputCls}
              >
                <option value="pending">Pending</option>
                <option value="qualified">Qualified</option>
                <option value="disqualified">Disqualified</option>
              </select>
            </div>

            <div>
              <label className={labelCls}>Financial Status</label>
              <select
                name="financial_status"
                value={formData.financial_status}
                onChange={handleChange}
                className={inputCls}
              >
                <option value="pending">Pending</option>
                <option value="qualified">Qualified</option>
                <option value="disqualified">Disqualified</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className={labelCls}>Status Change Remarks</label>
              <input
                type="text"
                name="status_remarks"
                onChange={handleChange}
                className={inputCls}
                placeholder="Reason for status change"
              />
            </div>

            <div className="md:col-span-2 border-t border-amber-100 pt-4 mt-2">
              <p className="text-sm font-semibold text-gray-800 mb-3">RA Participation Details</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className={labelCls}>RA</label>
                  <select
                    name="ra_participated"
                    value={formData.ra_participated}
                    onChange={handleChange}
                    className={inputCls}
                  >
                    <option value="no">No</option>
                    <option value="yes">Yes</option>
                  </select>
                </div>
                {formData.ra_participated === "yes" && (
                  <>
                    <div>
                      <label className={labelCls}>RA Start Date *</label>
                      <TypeableDateFilterInput
                        value={formData.ra_start_date}
                        onChange={(v) => handleChange({ target: { name: "ra_start_date", value: v } })}
                        required
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>RA End Date *</label>
                      <TypeableDateFilterInput
                        value={formData.ra_end_date}
                        onChange={(v) => handleChange({ target: { name: "ra_end_date", value: v } })}
                        required
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>RA Last Price</label>
                      <input
                        type="number"
                        name="ra_last_price"
                        value={formData.ra_last_price}
                        onChange={handleChange}
                        step="0.01"
                        className={inputCls}
                        placeholder="Enter RA last price"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            {formData.bid_status === "won" && (
              <div className="md:col-span-2 border-t border-amber-100 pt-4 mt-2">
                <p className="text-sm font-semibold text-gray-800 mb-3">Won Bid Details</p>
                <div className="max-w-md">
                  <label className={labelCls}>Order ID *</label>
                  <input
                    type="text"
                    name="order_id"
                    value={formData.order_id}
                    onChange={handleChange}
                    required
                    className={inputCls}
                    placeholder="Enter Order ID"
                  />
                </div>
              </div>
            )}
          </div>
        </SectionCard>

        {/* Important Dates Section */}
        <SectionCard icon={Calendar} title="Important Dates">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Bid Start Date</label>
              <TypeableDateFilterInput
                value={formData.bid_start_date}
                onChange={(v) => handleChange({ target: { name: "bid_start_date", value: v } })}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Bid End Date</label>
              <TypeableDateFilterInput
                value={formData.bid_end_date}
                onChange={(v) => handleChange({ target: { name: "bid_end_date", value: v } })}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Bid Submission Date</label>
              <TypeableDateFilterInput
                value={formData.bid_open_date}
                onChange={(v) => handleChange({ target: { name: "bid_open_date", value: v } })}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Bid Validity Days</label>
              <input
                type="number"
                name="bid_validity_days"
                value={formData.bid_validity_days}
                onChange={handleChange}
                className={inputCls}
              />
            </div>
          </div>
        </SectionCard>

        {/* Financial Details */}
        <SectionCard icon={DollarSign} title="Financial Details">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Estimated Bid Value (₹)</label>
              <input
                type="number"
                name="estimated_bid_value"
                value={formData.estimated_bid_value}
                onChange={handleChange}
                step="0.01"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Bid Value (₹)</label>
              <input
                type="number"
                name="bid_value"
                value={formData.bid_value}
                onChange={handleChange}
                step="0.01"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>EMD Required</label>
              <select
                name="emd_required"
                value={formData.emd_required}
                onChange={handleChange}
                className={inputCls}
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </div>

            {formData.emd_required === "yes" && (
              <div>
                <label className={labelCls}>EMD Amount (₹)</label>
                <input
                  type="number"
                  name="emd_amount"
                  value={formData.emd_amount}
                  onChange={handleChange}
                  step="0.01"
                  className={inputCls}
                />
              </div>
            )}

            <div>
              <label className={labelCls}>EPBG Percentage</label>
              <input
                type="number"
                name="epbg_percentage"
                value={formData.epbg_percentage}
                onChange={handleChange}
                step="0.01"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>EPBG Duration (Months)</label>
              <input
                type="number"
                name="epbg_duration_months"
                value={formData.epbg_duration_months}
                onChange={handleChange}
                className={inputCls}
              />
            </div>
          </div>
        </SectionCard>

        {/* Assignment */}
        <SectionCard icon={User} title="Assignment">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Assigned Employee</label>
              <select
                name="assigned_employee_id"
                value={formData.assigned_employee_id}
                onChange={handleChange}
                className={inputCls}
              >
                <option value="">Select Employee</option>
                {employees.map((emp) => (
                  <option key={emp.empId} value={emp.empId}>
                    {emp.username}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>Link DD/BG</label>
              <input
                type="number"
                name="dd_id"
                value={formData.dd_id}
                onChange={handleChange}
                className={inputCls}
                placeholder="Enter DD/BG ID"
              />
            </div>

            <div>
              <label className={labelCls}>Total Quantity</label>
              <input
                type="number"
                name="total_quantity"
                value={formData.total_quantity}
                onChange={handleChange}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Delivery Days</label>
              <input
                type="number"
                name="delivery_days"
                value={formData.delivery_days}
                onChange={handleChange}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Experience Required (Years)</label>
              <input
                type="number"
                name="experience_required_years"
                value={formData.experience_required_years}
                onChange={handleChange}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Reverse Auction</label>
              <select
                name="reverse_auction"
                value={formData.reverse_auction}
                onChange={handleChange}
                className={inputCls}
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </div>

            <div>
              <label className={labelCls}>Inspection Required</label>
              <select
                name="inspection_required"
                value={formData.inspection_required}
                onChange={handleChange}
                className={inputCls}
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </div>
          </div>
        </SectionCard>

        {/* Remarks */}
        <SectionCard icon={MessageSquare} title="Remarks">
          <div className="space-y-4">
            <div>
              <label className={labelCls}>Call status</label>
              <select
                name="call_status"
                value={formData.call_status ?? ""}
                onChange={handleChange}
                className={`${inputCls} max-w-md`}
              >
                <option value="">Not set</option>
                <option value="call">Call</option>
                <option value="message">Message</option>
                <option value="mail">Mail</option>
                <option value="google_meet">Google Meet</option>
              </select>
            </div>
            {!isLostBidOutcome(formData.bid_status) ? (
              <div>
                <label className={labelCls}>Remarks</label>
                <textarea
                  name="remarks"
                  value={formData.remarks}
                  onChange={handleChange}
                  rows={3}
                  className={inputCls}
                />
              </div>
            ) : null}
          </div>
        </SectionCard>
        </div>

        <GemBidDocumentUploadField
          prominent
          className=""
          existingDocuments={existingDocuments}
          onRemoveExisting={(url) =>
            setExistingDocuments((prev) => prev.filter((d) => d.url !== url))
          }
          pendingFiles={formData.bid_document}
          onPendingFilesChange={(files) =>
            setFormData((prev) => ({ ...prev, bid_document: files }))
          }
        />

        {/* Submit Button */}
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => router.push(backHref)}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="flex items-center gap-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white px-6 py-2 rounded-lg hover:from-amber-600 hover:to-orange-600 transition-colors disabled:opacity-50 text-sm font-semibold shadow-sm"
          >
            <Save className="w-4 h-4" />
            {isSaving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
