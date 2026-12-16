"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  Save,
  X,
  ArrowLeft,
  Clipboard,
  Calendar,
  IndianRupee,
  Paperclip,
  Hash,
  Link,
  LayoutGrid,
  Boxes,
  Type,
  Shield,
  Percent,
  AlertCircle,
  CheckCircle,
  ChevronRight,
  ChevronLeft,
  Building2,
  Upload,
} from "lucide-react";
import GemBidDocumentUploadField from "@/components/gem-crm/GemBidDocumentUploadField";
import GemBidDepartmentSection from "@/components/gem-crm/GemBidDepartmentSection";
import {
  GEM_SUPPORT_GEM_CATEGORIES,
  GEM_SUPPORT_PLATFORM_OPTIONS,
  GEM_SUPPORT_YES_NO,
  GEM_SUPPORT_BID_EMPLOYEE_TYPES,
} from "@/lib/gemSupportSubmissionBidOptions";
import { DEFAULT_BID_SUBMIT_STATUS } from "@/lib/gemBidSubmitStatus";
import { resolveBidStatusForSave } from "@/lib/gemSupportBidStatus";
import ProductModelSearchSelect from "@/components/gem-crm/ProductModelSearchSelect";
import {
  parseBidDocuments,
  stringifyBidDocuments,
} from "@/lib/bidDocuments";

function formatDateForInput(dateStr) {
  if (!dateStr) return "";
  let date;
  if (typeof dateStr === "string") {
    date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        date = new Date(parts[0], parts[1] - 1, parts[2]);
      }
    }
  } else {
    date = new Date(dateStr);
  }
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const SUPPORT_BID_STEPS = [
  { n: 1, label: "Documents" },
  { n: 2, label: "Bid Information" },
  { n: 3, label: "Department Information" },
];

/** 1 ──── 2 ──── 3 — green up to current step */
function SupportBidStepProgress({ step }) {
  return (
    <nav
      aria-label="Form progress"
      className="rounded-2xl border border-slate-200 bg-white px-4 py-5 shadow-sm sm:px-8"
    >
      <div className="mx-auto flex w-full max-w-2xl items-center justify-center">
        {SUPPORT_BID_STEPS.map((item, index) => {
          const done = step > item.n;
          const active = step === item.n;
          const reached = step >= item.n;
          return (
            <Fragment key={item.n}>
              <div className="flex shrink-0 flex-col items-center gap-1">
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full border-2 text-base font-bold tabular-nums transition-colors ${
                    reached
                      ? "border-emerald-500 bg-emerald-500 text-white shadow-sm shadow-emerald-200"
                      : "border-slate-300 bg-white text-slate-400"
                  } ${active ? "ring-4 ring-emerald-100" : ""}`}
                >
                  {done ? <CheckCircle className="h-6 w-6" strokeWidth={2.5} /> : item.n}
                </span>
                <span
                  className={`max-w-[5.5rem] text-center text-[11px] font-semibold leading-tight sm:text-xs ${
                    reached ? "text-emerald-700" : "text-slate-400"
                  }`}
                >
                  {item.label}
                </span>
              </div>
              {index < SUPPORT_BID_STEPS.length - 1 ? (
                <div
                  className="mx-2 flex min-w-[2.5rem] flex-1 items-center sm:mx-4 sm:min-w-[4rem]"
                  aria-hidden
                >
                  <div
                    className={`h-1 w-full rounded-full ${
                      step > item.n ? "bg-emerald-500" : "bg-slate-200"
                    }`}
                  />
                </div>
              ) : null}
            </Fragment>
          );
        })}
      </div>
    </nav>
  );
}

function SectionHeader({ icon: Icon, title }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-amber-100/80 via-amber-50 to-amber-100/50 px-4 py-3">
      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-sm shadow-amber-200">
        <Icon className="h-4 w-4" />
      </div>
      <h3 className="text-sm font-bold text-slate-800">{title}</h3>
    </div>
  );
}

function FieldLabel({ children, required }) {
  return (
    <label className="mb-1 block text-xs font-semibold text-slate-600">
      {children}
      {required && <span className="ml-0.5 text-amber-600">*</span>}
    </label>
  );
}

const inputBase =
  "h-10 w-full rounded-lg border border-slate-200 bg-white pl-3 pr-3 text-sm text-slate-800 placeholder:text-slate-400 transition focus:border-amber-400 focus:ring-2 focus:ring-amber-100 outline-none";

function YesNoField({ label, name, value, onChange, required }) {
  return (
    <div>
      <FieldLabel required={required}>{label}</FieldLabel>
      <select
        name={name}
        value={value}
        onChange={onChange}
        className={`${inputBase} appearance-none`}
        required={required}
      >
        <option value="">Select</option>
        {GEM_SUPPORT_YES_NO.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const initialForm = {
  bid_employee_type: "",
  product_upload_status: "",
  document_prepared_status: "",
  ra_availability: "",
  bidding_platform: "",
  bid_number: "",
  bid_link: "",
  item_category: "",
  bid_title: "",
  model_id: "",
  total_quantity: "",
  estimated_bid_value: "",
  bid_value: "",
  ra_last_price: "",
  bid_start_date: "",
  bid_end_date: "",
  emd_required: "no",
  emd_amount: "",
  epbg_required: "no",
  epbg_percentage: "",
  epbg_amount: "",
  epbg_duration_months: "",
  gem_customer_id: "",
  customer_id: "",
  dept_company: "",
  dept_client_name: "",
  dept_designation: "",
  dept_contact: "",
  dept_email: "",
};

export default function GemSupportSubmissionNewBidForm({ backHref, bidId = null }) {
  const router = useRouter();
  const isEdit = Boolean(bidId);
  const [step, setStep] = useState(1);
  const [bootLoading, setBootLoading] = useState(isEdit);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState(initialForm);
  const [documentPreparedFiles, setDocumentPreparedFiles] = useState([]);
  const [existingPreparedDocs, setExistingPreparedDocs] = useState([]);
  const [bidNumberStatus, setBidNumberStatus] = useState(null);
  const [checkingBidNumber, setCheckingBidNumber] = useState(false);

  useEffect(() => {
    if (!bidId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/gem-crm/bids/${bidId}`);
        const result = await res.json();
        if (cancelled) return;
        if (!result.success || !result.data) {
          toast.error("Failed to load bid");
          setBootLoading(false);
          return;
        }
        const bid = result.data;
        const raAvail =
          bid.ra_availability ||
          (bid.ra_participated === "yes"
            ? "yes"
            : bid.ra_participated === "no"
              ? "no"
              : "");
        setFormData({
          ...initialForm,
          bid_employee_type: bid.bid_employee_type || "",
          product_upload_status: bid.product_upload_status || "",
          document_prepared_status: bid.document_prepared_status || "",
          ra_availability: raAvail,
          bidding_platform: bid.bidding_platform || "",
          bid_number: bid.bid_number || "",
          bid_link: bid.bid_link || "",
          item_category: bid.item_category || "",
          bid_title: bid.bid_title || "",
          model_id: bid.model_id || "",
          total_quantity: bid.total_quantity != null ? String(bid.total_quantity) : "",
          estimated_bid_value:
            bid.estimated_bid_value != null ? String(bid.estimated_bid_value) : "",
          bid_value: bid.bid_value != null ? String(bid.bid_value) : "",
          ra_last_price: bid.ra_last_price != null ? String(bid.ra_last_price) : "",
          bid_start_date: formatDateForInput(bid.bid_start_date),
          bid_end_date: formatDateForInput(bid.bid_end_date),
          emd_required: bid.emd_required || "no",
          emd_amount: bid.emd_amount != null ? String(bid.emd_amount) : "",
          epbg_required: bid.epbg_required || "no",
          epbg_percentage:
            bid.epbg_percentage != null ? String(bid.epbg_percentage) : "",
          epbg_amount: bid.epbg_amount != null ? String(bid.epbg_amount) : "",
          epbg_duration_months:
            bid.epbg_duration_months != null ? String(bid.epbg_duration_months) : "",
          customer_id: bid.customer_id || "",
          dept_company: bid.dept_company || "",
          dept_client_name: bid.dept_client_name || "",
          dept_designation: bid.dept_designation || "",
          dept_contact: bid.dept_contact || "",
          dept_email: bid.dept_email || "",
        });
        setExistingPreparedDocs(parseBidDocuments(bid.document_prepared_document));
      } catch {
        if (!cancelled) toast.error("Error loading bid");
      } finally {
        if (!cancelled) setBootLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bidId]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (name === "bid_number") {
      checkBidNumberAvailability(value);
    }
  };

  const checkBidNumberAvailability = async (bidNumber) => {
    if (!bidNumber?.trim()) {
      setBidNumberStatus(null);
      return;
    }
    setCheckingBidNumber(true);
    try {
      const exclude =
        isEdit && bidId ? `&exclude_bid_id=${encodeURIComponent(bidId)}` : "";
      const res = await fetch(
        `/api/gem-crm/bids/check-duplicate?bid_number=${encodeURIComponent(bidNumber)}${exclude}`,
      );
      const data = await res.json();
      setBidNumberStatus(data.exists ? "exists" : "available");
    } catch {
      setBidNumberStatus(null);
    } finally {
      setCheckingBidNumber(false);
    }
  };

  const validateStep1 = () => {
    if (!formData.bid_employee_type) {
      toast.error("Select current employee bid or old employee bid");
      return false;
    }
    if (!formData.product_upload_status) {
      toast.error("Select product upload status");
      return false;
    }
    if (!formData.document_prepared_status) {
      toast.error("Select document prepared status");
      return false;
    }
    if (
      formData.document_prepared_status === "yes" &&
      documentPreparedFiles.length === 0 &&
      existingPreparedDocs.length === 0
    ) {
      toast.error("Upload prepared document when status is Yes");
      return false;
    }
    if (!formData.ra_availability) {
      toast.error("Select RA availability");
      return false;
    }
    return true;
  };

  const goStep2 = () => {
    if (!validateStep1()) return;
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const validateStep2 = () => {
    if (!formData.bidding_platform || !formData.bid_number?.trim()) {
      toast.error("Bidding platform and bid number are required");
      return false;
    }
    if (!String(formData.bid_link || "").trim()) {
      toast.error("Enter bid link");
      return false;
    }
    if (!formData.item_category) {
      toast.error("Select GEM category");
      return false;
    }
    if (!String(formData.bid_title || "").trim() || !String(formData.model_id || "").trim()) {
      toast.error("Select a product from the products list");
      return false;
    }
    if (!String(formData.total_quantity || "").trim()) {
      toast.error("Enter quantity");
      return false;
    }
    if (!String(formData.estimated_bid_value || "").trim()) {
      toast.error("Enter bid order value by buyer");
      return false;
    }
    if (!String(formData.bid_value || "").trim()) {
      toast.error("Enter actual order value of our product");
      return false;
    }
    if (!String(formData.bid_start_date || "").trim()) {
      toast.error("Select bid publish date");
      return false;
    }
    if (!String(formData.bid_end_date || "").trim()) {
      toast.error("Select bid end date");
      return false;
    }
    if (formData.emd_required === "yes" && !String(formData.emd_amount || "").trim()) {
      toast.error("Enter EMD amount");
      return false;
    }
    if (formData.epbg_required === "yes") {
      if (!String(formData.epbg_percentage || "").trim()) {
        toast.error("Enter bank guarantee percentage");
        return false;
      }
      if (!String(formData.epbg_amount || "").trim()) {
        toast.error("Enter bank guarantee amount");
        return false;
      }
      if (!String(formData.epbg_duration_months || "").trim()) {
        toast.error("Enter bank guarantee hold duration");
        return false;
      }
    }
    if (formData.ra_availability === "yes") {
      if (!String(formData.ra_last_price || "").trim()) {
        toast.error("Enter RA value");
        return false;
      }
    }
    if (bidNumberStatus === "exists") {
      toast.error("This bid number already exists.");
      return false;
    }
    return true;
  };

  const goStep3 = () => {
    if (!validateStep2()) return;
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const clearGemCustomer = () => {
    setFormData((prev) => ({ ...prev, gem_customer_id: "" }));
  };

  const applyGemCustomer = (customer) => {
    if (!customer) {
      clearGemCustomer();
      return;
    }
    setFormData((prev) => ({
      ...prev,
      gem_customer_id: String(customer.gem_customer_id ?? "").trim(),
      dept_company: String(customer.company_name || "").trim(),
      dept_client_name: String(customer.person_name || "").trim(),
      dept_designation: String(customer.designation || "").trim(),
      dept_contact: String(customer.contact || "").trim(),
      dept_email: String(customer.email || "").trim(),
    }));
  };

  /** Matches on company + contact; creates the GEM customer when no match is found. */
  const ensureGemCustomer = async () => {
    try {
      const res = await fetch("/api/gem-crm/support/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: formData.dept_company,
          client_name: formData.dept_client_name,
          designation: formData.dept_designation,
          contact: formData.dept_contact,
          email: formData.dept_email,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Could not save customer in GEM customers");
        return null;
      }
      return json;
    } catch {
      toast.error("Could not save customer in GEM customers");
      return null;
    }
  };

  const saveBid = async () => {
    if (step !== 3 || isLoading) return;
    if (!validateStep1()) return;

    if (!String(formData.dept_company || "").trim()) {
      toast.error("Enter company name");
      return;
    }
    if (!String(formData.dept_client_name || "").trim()) {
      toast.error("Enter person name");
      return;
    }
    if (bidNumberStatus === "exists") {
      toast.error("This bid number already exists.");
      return;
    }
    if (!validateStep2()) return;

    setIsLoading(true);
    try {
      // Auto-create / reuse the customer in gem_customers (matched by company + contact).
      await ensureGemCustomer();

      const fd = new FormData();
      fd.append("support_submission_flow", "1");
      Object.entries(formData).forEach(([key, val]) => {
        if (val !== "" && val != null) fd.append(key, val);
      });
      fd.append("ra_participated", formData.ra_availability === "yes" ? "yes" : "no");
      if (!isEdit) {
        fd.append("bid_status", resolveBidStatusForSave("pending", "new"));
        fd.append("bid_submit_status", DEFAULT_BID_SUBMIT_STATUS);
      }

      documentPreparedFiles.forEach((file) => fd.append("document_prepared_document", file));
      if (isEdit) {
        fd.append(
          "keep_document_prepared_document",
          stringifyBidDocuments(existingPreparedDocs),
        );
      }

      const url = isEdit ? `/api/gem-crm/bids/${bidId}` : "/api/gem-crm/bids";
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, { method, body: fd });
      const result = await res.json();
      if (result.success) {
        toast.success(isEdit ? "Bid updated successfully" : "Bid created successfully");
        router.push(backHref);
      } else {
        toast.error(result.error || (isEdit ? "Failed to update bid" : "Failed to create bid"));
      }
    } catch (err) {
      console.error(err);
      toast.error(isEdit ? "Error updating bid" : "Error creating bid");
    } finally {
      setIsLoading(false);
    }
  };

  const bidNumberBorder =
    bidNumberStatus === "exists"
      ? "border-red-400 focus:border-red-400 focus:ring-red-100"
      : bidNumberStatus === "available"
        ? "border-green-400"
        : "";

  if (bootLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-amber-500" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push(backHref)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-amber-200 hover:text-amber-600"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-md shadow-amber-200">
              <Clipboard className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                {isEdit ? "Edit GEM Support Bid" : "New GEM Support Bid"}
              </h1>
              <p className="text-sm text-slate-500">
                Step {step} of 3 —{" "}
                {step === 1
                  ? "Documents"
                  : step === 2
                    ? "Bid Information"
                    : "Department Information"}
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => router.push(backHref)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          <X className="h-4 w-4" />
          Cancel
        </button>
      </div>

      <SupportBidStepProgress step={step} />

      <form
        onSubmit={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (step !== 3 || e.key !== "Enter") return;
          if (e.target instanceof HTMLTextAreaElement) return;
          e.preventDefault();
        }}
        className="space-y-5"
      >
        {step === 1 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <SectionHeader icon={Upload} title="Documents" />
            <div className="mt-4 grid max-w-2xl grid-cols-1 gap-5">
              <YesNoField
                label="Product Upload Status"
                name="product_upload_status"
                value={formData.product_upload_status}
                onChange={handleChange}
                required
              />

              <YesNoField
                label="Document Prepared Status"
                name="document_prepared_status"
                value={formData.document_prepared_status}
                onChange={handleChange}
                required
              />
              {formData.document_prepared_status === "yes" ? (
                <div>
                  <FieldLabel required>Prepared Document Upload</FieldLabel>
                  <GemBidDocumentUploadField
                    bare
                    compact
                    pendingFiles={documentPreparedFiles}
                    onPendingFilesChange={setDocumentPreparedFiles}
                    existingDocuments={existingPreparedDocs}
                    onRemoveExisting={(url) =>
                      setExistingPreparedDocs((prev) =>
                        prev.filter((doc) => doc.url !== url),
                      )
                    }
                  />
                </div>
              ) : null}

              <YesNoField
                label="RA Availability"
                name="ra_availability"
                value={formData.ra_availability}
                onChange={handleChange}
                required
              />

              <div>
                <FieldLabel required>Bid employee type</FieldLabel>
                <select
                  name="bid_employee_type"
                  value={formData.bid_employee_type}
                  onChange={handleChange}
                  className={`${inputBase} appearance-none`}
                  required
                >
                  <option value="">Select</option>
                  {GEM_SUPPORT_BID_EMPLOYEE_TYPES.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={goStep2}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-amber-600 hover:to-amber-700"
              >
                Continue to Bid Information
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        ) : step === 2 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <SectionHeader icon={Boxes} title="Bid Information" />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <FieldLabel required>Bidding Platform</FieldLabel>
                <select
                  name="bidding_platform"
                  value={formData.bidding_platform}
                  onChange={handleChange}
                  className={`${inputBase} appearance-none`}
                  required
                >
                  <option value="">Select platform</option>
                  {GEM_SUPPORT_PLATFORM_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabel required>Bid Number</FieldLabel>
                <div className="relative">
                  <input
                    type="text"
                    name="bid_number"
                    value={formData.bid_number}
                    onChange={handleChange}
                    className={`${inputBase} ${bidNumberBorder}`}
                    required
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2">
                    {checkingBidNumber && (
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
                    )}
                    {bidNumberStatus === "exists" && (
                      <AlertCircle className="h-4 w-4 text-red-500" />
                    )}
                    {bidNumberStatus === "available" && (
                      <CheckCircle className="h-4 w-4 text-green-500" />
                    )}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-1">
                <FieldLabel required>Bid Link</FieldLabel>
                <input
                  type="url"
                  name="bid_link"
                  value={formData.bid_link}
                  onChange={handleChange}
                  className={inputBase}
                  placeholder="https://"
                  required
                />
              </div>

              <div>
                <FieldLabel required>GEM Category</FieldLabel>
                <select
                  name="item_category"
                  value={formData.item_category}
                  onChange={handleChange}
                  className={`${inputBase} appearance-none`}
                  required
                >
                  <option value="">Select category</option>
                  {GEM_SUPPORT_GEM_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <ProductModelSearchSelect
                  label="Product"
                  required
                  value={formData.model_id}
                  onChange={(itemCode) =>
                    setFormData((prev) => ({
                      ...prev,
                      model_id: itemCode,
                    }))
                  }
                  onProductPick={(product) => {
                    const name = String(product?.item_name || "").trim();
                    const code = String(product?.item_code || "").trim();
                    setFormData((prev) => ({
                      ...prev,
                      bid_title: name,
                      model_id: code,
                    }));
                  }}
                  labelClassName="mb-1 block text-xs font-semibold text-slate-600"
                  inputClassName={inputBase}
                  hint="Search products_list by code or name (min 2 characters)."
                />
              </div>

              <div>
                <FieldLabel required>Qty</FieldLabel>
                <input
                  type="number"
                  name="total_quantity"
                  value={formData.total_quantity}
                  onChange={handleChange}
                  min="0"
                  step="any"
                  className={inputBase}
                  required
                />
              </div>

              <div>
                <FieldLabel required>Bid Order Value by Buyer (₹)</FieldLabel>
                <input
                  type="number"
                  name="estimated_bid_value"
                  value={formData.estimated_bid_value}
                  onChange={handleChange}
                  step="0.01"
                  className={inputBase}
                  required
                />
              </div>

              <div>
                <FieldLabel required>Actual Order Value of Our Product (₹)</FieldLabel>
                <input
                  type="number"
                  name="bid_value"
                  value={formData.bid_value}
                  onChange={handleChange}
                  step="0.01"
                  className={inputBase}
                  required
                />
              </div>

              {formData.ra_availability === "yes" ? (
                <div>
                  <FieldLabel required>RA Value (₹)</FieldLabel>
                  <input
                    type="number"
                    name="ra_last_price"
                    value={formData.ra_last_price}
                    onChange={handleChange}
                    step="0.01"
                    className={inputBase}
                    required
                  />
                </div>
              ) : null}

              <div>
                <FieldLabel required>Bid Publish Date</FieldLabel>
                <TypeableDateFilterInput
                  value={formData.bid_start_date}
                  onChange={(v) =>
                    setFormData((prev) => ({ ...prev, bid_start_date: v }))
                  }
                  className={inputBase}
                />
              </div>

              <div>
                <FieldLabel required>Bid End Date</FieldLabel>
                <TypeableDateFilterInput
                  value={formData.bid_end_date}
                  onChange={(v) =>
                    setFormData((prev) => ({ ...prev, bid_end_date: v }))
                  }
                  className={inputBase}
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-3">
                <div>
                  <FieldLabel>EMD</FieldLabel>
                  <select
                    name="emd_required"
                    value={formData.emd_required}
                    onChange={handleChange}
                    className={`${inputBase} appearance-none bg-white`}
                  >
                    {GEM_SUPPORT_YES_NO.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                {formData.emd_required === "yes" ? (
                  <div>
                    <FieldLabel required>EMD Amount (₹)</FieldLabel>
                    <input
                      type="number"
                      name="emd_amount"
                      value={formData.emd_amount}
                      onChange={handleChange}
                      step="0.01"
                      className={`${inputBase} bg-white`}
                      required
                    />
                  </div>
                ) : null}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-3 sm:col-span-2 lg:col-span-3">
                <div className="max-w-md">
                  <FieldLabel>Bank Guarantee</FieldLabel>
                  <select
                    name="epbg_required"
                    value={formData.epbg_required}
                    onChange={handleChange}
                    className={`${inputBase} appearance-none bg-white`}
                  >
                    {GEM_SUPPORT_YES_NO.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                {formData.epbg_required === "yes" ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <FieldLabel required>Percentage (%)</FieldLabel>
                      <input
                        type="number"
                        name="epbg_percentage"
                        value={formData.epbg_percentage}
                        onChange={handleChange}
                        step="0.01"
                        className={`${inputBase} bg-white`}
                        required
                      />
                    </div>
                    <div>
                      <FieldLabel required>Amount (₹)</FieldLabel>
                      <input
                        type="number"
                        name="epbg_amount"
                        value={formData.epbg_amount}
                        onChange={handleChange}
                        step="0.01"
                        className={`${inputBase} bg-white`}
                        required
                      />
                    </div>
                    <div>
                      <FieldLabel required>Hold Duration (months)</FieldLabel>
                      <input
                        type="number"
                        name="epbg_duration_months"
                        value={formData.epbg_duration_months}
                        onChange={handleChange}
                        min="0"
                        className={`${inputBase} bg-white`}
                        required
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                onClick={goStep3}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-amber-600 hover:to-amber-700"
              >
                Continue to Department Information
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <SectionHeader icon={Building2} title="Department Information" />
            <GemBidDepartmentSection
              gemCustomerSearch
              requireAll
              requireDeptContactFields={false}
              customerId={formData.customer_id}
              deptCompany={formData.dept_company}
              deptClientName={formData.dept_client_name}
              deptContact={formData.dept_contact}
              deptEmail={formData.dept_email}
              deptDesignation={formData.dept_designation}
              clientNameLabel="Person Name"
              selectedGemCustomer={
                formData.gem_customer_id
                  ? {
                      gem_customer_id: formData.gem_customer_id,
                      customer_code: `GEM-${String(formData.gem_customer_id).padStart(3, "0")}`,
                      person_name: formData.dept_client_name,
                    }
                  : null
              }
              onGemCustomerSelect={applyGemCustomer}
              onGemCustomerClear={clearGemCustomer}
              onCustomerIdChange={(id) =>
                setFormData((prev) => ({ ...prev, customer_id: id }))
              }
              onFieldChange={handleChange}
              inputClassName={`${inputBase} pl-9`}
              iconClassName="text-amber-500"
            />
            <div className="mt-6 flex flex-wrap justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                onClick={saveBid}
                disabled={isLoading || bidNumberStatus === "exists"}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-amber-600 hover:to-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {isLoading ? "Saving…" : isEdit ? "Save changes" : "Submit"}
              </button>
            </div>
          </section>
        )}
      </form>
    </div>
  );
}