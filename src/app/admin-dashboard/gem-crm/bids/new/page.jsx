"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { useState, useEffect } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import { gemBidBackHref } from "@/lib/gemSupportBidNav";
import {
  Save,
  X,
  ArrowLeft,
  Clipboard,
  FileText,
  Building2,
  Calendar,
  IndianRupee,
  Users,
  Layers,
  Paperclip,
  Hash,
  Type,
  Link,
  LayoutGrid,
  Boxes,
  IdCard,
  User,
  Phone,
  Mail,
  Search,
  Shield,
  Percent,
  Target,
  Upload,
  AlertCircle,
  CheckCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import GemBidDepartmentSection from "@/components/gem-crm/GemBidDepartmentSection";
import GemBidDocumentUploadField from "@/components/gem-crm/GemBidDocumentUploadField";
import {
  SUPPORT_BID_STATUSES,
  SUPPORT_BID_STATUS_LABELS,
  resolveBidStatusForSave,
  isLostBidOutcome,
  validateLostRemarkRequired,
} from "@/lib/gemSupportBidStatus";
import BidWorkflowStatusTags from "@/components/gem-crm/BidWorkflowStatusTags";
import GemSupportSubmissionNewBidForm from "@/components/gem-crm/GemSupportSubmissionNewBidForm";
import { isSupportSubmissionsNewBid } from "@/lib/gemSupportSubmissionBidOptions";
import { jakartaSans } from "@/lib/plusJakartaSans";

function clientNameFromCustomer(customer) {
  const built = String(customer?.customer_name || "").trim();
  if (built) return built;
  return `${customer?.first_name || ""} ${customer?.last_name || ""}`.trim();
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

function FieldIcon({ icon: Icon }) {
  return (
    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-amber-500">
      <Icon className="h-4 w-4" />
    </span>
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
  "h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 transition focus:border-amber-400 focus:ring-2 focus:ring-amber-100 outline-none";

export default function NewBidPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const gemCrmBase = getGemCrmBasePath(pathname);
  const backHref = gemBidBackHref({
    searchParams,
    defaultHref: `${gemCrmBase}/bids`,
    gemCrmBase,
  });
  const supportSubmissionsForm = isSupportSubmissionsNewBid(searchParams);
  const [isLoading, setIsLoading] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [bidNumberStatus, setBidNumberStatus] = useState(null);
  const [bidNumberMessage, setBidNumberMessage] = useState("");
  const [checkingBidNumber, setCheckingBidNumber] = useState(false);
  const [formData, setFormData] = useState({
    bidding_platform: "",
    bid_number: "",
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
    turnover_required: "",
    oem_turnover_required: "",
    assigned_employee_id: "",
    dd_id: "",
    remarks: "",
    bid_document: [],
    customer_id: "",
    dept_company: "",
    dept_client_name: "",
    dept_contact: "",
    dept_email: "",
    call_status: "call",
    bid_status: "pending",
    workflow_status: "new",
  });

  useEffect(() => {
    fetchEmployees();
  }, []);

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

  const checkBidNumberAvailability = async (bidNumber) => {
    if (!bidNumber || bidNumber.trim() === "") {
      setBidNumberStatus(null);
      setBidNumberMessage("");
      return;
    }

    setCheckingBidNumber(true);
    setBidNumberStatus("checking");
    try {
      const res = await fetch(
        `/api/gem-crm/bids/check-duplicate?bid_number=${encodeURIComponent(bidNumber)}`,
      );
      const data = await res.json();
      if (data.exists) {
        setBidNumberStatus("exists");
        setBidNumberMessage("Bid number already exists in the system");
      } else {
        setBidNumberStatus("available");
        setBidNumberMessage("");
      }
    } catch (error) {
      console.error("Error checking bid number:", error);
      setBidNumberStatus(null);
      setBidNumberMessage("");
    } finally {
      setCheckingBidNumber(false);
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
      if (name === "bid_number") {
        checkBidNumberAvailability(value);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (bidNumberStatus === "exists") {
      toast.error("This bid number already exists. Please use a different bid number.");
      return;
    }

    const lostRemarkErr = validateLostRemarkRequired(formData.bid_status, formData.remarks);
    if (lostRemarkErr) {
      toast.error(lostRemarkErr);
      return;
    }

    setIsLoading(true);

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

      const res = await fetch("/api/gem-crm/bids", {
        method: "POST",
        body: formDataToSend,
      });

      const result = await res.json();
      if (result.success) {
        toast.success("Bid created successfully");
        router.push(backHref);
      } else {
        toast.error(result.error || "Failed to create bid");
      }
    } catch (error) {
      console.error("Error creating bid:", error);
      toast.error("Error creating bid");
    } finally {
      setIsLoading(false);
    }
  };

  const bidNumberBorder =
    bidNumberStatus === "exists"
      ? "border-red-400 focus:border-red-400 focus:ring-red-100"
      : bidNumberStatus === "available"
        ? "border-green-400 focus:border-green-400 focus:ring-green-100"
        : "";

  if (supportSubmissionsForm) {
    return (
      <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)]`}>
        <GemSupportSubmissionNewBidForm backHref={backHref} />
      </div>
    );
  }

  return (
    <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] space-y-5`}>
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push(backHref)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm border border-slate-200 transition hover:text-amber-600 hover:border-amber-200"
            title="Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-md shadow-amber-200">
              <Clipboard className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Create New Bid</h1>
              <p className="text-sm text-slate-500">Add a new government tender/bid</p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => router.push(backHref)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
        >
          <X className="h-4 w-4" />
          Cancel
        </button>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Basic Information */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <SectionHeader icon={FileText} title="Basic Information" />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel required>Bidding Platform</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Boxes} />
                  <select
                    name="bidding_platform"
                    value={formData.bidding_platform}
                    onChange={handleChange}
                    className={`${inputBase} appearance-none pr-9`}
                    required
                  >
                    <option value="">Select Platform</option>
                    <option value="GEM">GEM</option>
                    <option value="E Procurement">E Procurement</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <FieldLabel required>GEM BID No</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Hash} />
                  <input
                    type="text"
                    name="bid_number"
                    value={formData.bid_number}
                    onChange={handleChange}
                    className={`${inputBase} ${bidNumberBorder}`}
                    placeholder="Enter GEM BID no"
                    required
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2">
                    {checkingBidNumber && (
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
                    )}
                    {!checkingBidNumber && bidNumberStatus === "exists" && (
                      <AlertCircle className="h-4 w-4 text-red-500" />
                    )}
                    {!checkingBidNumber && bidNumberStatus === "available" && (
                      <CheckCircle className="h-4 w-4 text-green-500" />
                    )}
                  </span>
                </div>
                {bidNumberStatus === "exists" && (
                  <p className="mt-1 text-xs text-red-600">⚠️ {bidNumberMessage}</p>
                )}
                {bidNumberStatus === "available" && (
                  <p className="mt-1 text-xs text-green-600">✓ Bid number is available</p>
                )}
              </div>

              <div>
                <FieldLabel required>Product Name</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Type} />
                  <input
                    type="text"
                    name="bid_title"
                    value={formData.bid_title}
                    onChange={handleChange}
                    className={inputBase}
                    placeholder="Enter product name"
                    required
                  />
                </div>
              </div>

              <div>
                <FieldLabel>Bid Link</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Link} />
                  <input
                    type="url"
                    name="bid_link"
                    value={formData.bid_link}
                    onChange={handleChange}
                    className={inputBase}
                    placeholder="https://"
                  />
                </div>
              </div>

              <div>
                <FieldLabel>Item Category</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={LayoutGrid} />
                  <input
                    type="text"
                    name="item_category"
                    value={formData.item_category}
                    onChange={handleChange}
                    className={inputBase}
                    placeholder="Enter item category"
                  />
                </div>
              </div>

              <div>
                <FieldLabel>Total Quantity</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Boxes} />
                  <input
                    type="number"
                    name="total_quantity"
                    value={formData.total_quantity}
                    onChange={handleChange}
                    min="0"
                    className={inputBase}
                    placeholder="Enter total quantity"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <FieldLabel>Organisation ID</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Building2} />
                  <input
                    type="text"
                    name="organisation_id"
                    value={formData.organisation_id}
                    onChange={handleChange}
                    className={inputBase}
                    placeholder="Enter organisation ID"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Department (Company) Details */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <SectionHeader icon={Building2} title="Department (Company) Details" />
            <p className="mt-3 text-xs text-slate-500">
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
              inputClassName={inputBase}
              iconClassName="text-amber-500"
            />
          </section>

          {/* Important Dates */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <SectionHeader icon={Calendar} title="Important Dates" />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel>Bid Start Date</FieldLabel>
                <TypeableDateFilterInput
                  value={formData.bid_start_date}
                  onChange={(v) => handleChange({ target: { name: "bid_start_date", value: v } })}
                  className={inputBase}
                />
              </div>

              <div>
                <FieldLabel>Bid End Date</FieldLabel>
                <TypeableDateFilterInput
                  value={formData.bid_end_date}
                  onChange={(v) => handleChange({ target: { name: "bid_end_date", value: v } })}
                  className={inputBase}
                />
              </div>

              <div>
                <FieldLabel>Bid Submission Date</FieldLabel>
                <TypeableDateFilterInput
                  value={formData.bid_open_date}
                  onChange={(v) => handleChange({ target: { name: "bid_open_date", value: v } })}
                  className={inputBase}
                />
              </div>

              <div>
                <FieldLabel>Bid Validity Days</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Calendar} />
                  <input
                    type="number"
                    name="bid_validity_days"
                    value={formData.bid_validity_days}
                    onChange={handleChange}
                    className={inputBase}
                    placeholder="Enter validity days"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Financial Details */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <SectionHeader icon={IndianRupee} title="Financial Details" />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel>Estimated Bid Value (₹)</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={IndianRupee} />
                  <input
                    type="number"
                    name="estimated_bid_value"
                    value={formData.estimated_bid_value}
                    onChange={handleChange}
                    step="0.01"
                    className={inputBase}
                    placeholder="Enter estimated value"
                  />
                </div>
              </div>

              <div>
                <FieldLabel>Bid Value (₹)</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={IndianRupee} />
                  <input
                    type="number"
                    name="bid_value"
                    value={formData.bid_value}
                    onChange={handleChange}
                    step="0.01"
                    className={inputBase}
                    placeholder="Enter bid value"
                  />
                </div>
              </div>

              <div>
                <FieldLabel>EMD Required</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Shield} />
                  <select
                    name="emd_required"
                    value={formData.emd_required}
                    onChange={handleChange}
                    className={`${inputBase} appearance-none pr-9`}
                  >
                    <option value="no">No</option>
                    <option value="yes">Yes</option>
                  </select>
                </div>
              </div>

              {formData.emd_required === "yes" && (
                <div>
                  <FieldLabel>EMD Amount (₹)</FieldLabel>
                  <div className="relative">
                    <FieldIcon icon={IndianRupee} />
                    <input
                      type="number"
                      name="emd_amount"
                      value={formData.emd_amount}
                      onChange={handleChange}
                      step="0.01"
                      className={inputBase}
                      placeholder="Enter EMD amount"
                    />
                  </div>
                </div>
              )}

              <div>
                <FieldLabel>EPBG Percentage</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Percent} />
                  <input
                    type="number"
                    name="epbg_percentage"
                    value={formData.epbg_percentage}
                    onChange={handleChange}
                    step="0.01"
                    className={inputBase}
                    placeholder="Enter EPBG percentage"
                  />
                </div>
              </div>

              <div>
                <FieldLabel>EPBG Duration (Months)</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Calendar} />
                  <input
                    type="number"
                    name="epbg_duration_months"
                    value={formData.epbg_duration_months}
                    onChange={handleChange}
                    className={inputBase}
                    placeholder="Enter duration in months"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Assignment & Requirements */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <SectionHeader icon={Users} title="Assignment & Requirements" />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel>Assigned Employee</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={User} />
                  <select
                    name="assigned_employee_id"
                    value={formData.assigned_employee_id}
                    onChange={handleChange}
                    className={`${inputBase} appearance-none pr-9`}
                  >
                    <option value="">Select Employee</option>
                    {employees.map((emp) => (
                      <option key={emp.empId} value={emp.empId}>
                        {emp.username}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <FieldLabel>Link DD/BG</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Link} />
                  <input
                    type="text"
                    name="dd_id"
                    value={formData.dd_id}
                    onChange={handleChange}
                    className={inputBase}
                    placeholder="Enter DD/BG ID"
                  />
                </div>
              </div>

              <div>
                <FieldLabel>Outcome Status</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Target} />
                  <select
                    name="bid_status"
                    value={formData.bid_status}
                    onChange={handleChange}
                    className={`${inputBase} appearance-none pr-9`}
                  >
                    {SUPPORT_BID_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {SUPPORT_BID_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <FieldLabel>Call Status</FieldLabel>
                <div className="relative">
                  <FieldIcon icon={Phone} />
                  <select
                    name="call_status"
                    value={formData.call_status}
                    onChange={handleChange}
                    className={`${inputBase} appearance-none pr-9`}
                  >
                    <option value="call">Call</option>
                    <option value="message">Message</option>
                    <option value="mail">Mail</option>
                    <option value="google_meet">Google Meet</option>
                  </select>
                </div>
              </div>
            </div>
          </section>

          {/* Pipeline Status (Tags) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <SectionHeader icon={Layers} title="Pipeline Status (Tags)" />
            <div className="mt-4">
              <BidWorkflowStatusTags
                value={formData.workflow_status}
                disabled={formData.bid_status === "won" || formData.bid_status === "lost"}
                onChange={(tag) =>
                  setFormData((prev) => ({ ...prev, workflow_status: tag }))
                }
              />
            </div>
          </section>

          {/* Remarks */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <SectionHeader icon={FileText} title="Remarks" />
            <div className="mt-4">
              <FieldLabel>
                {isLostBidOutcome(formData.bid_status) ? "Remarks" : "Remarks"}
              </FieldLabel>
              {isLostBidOutcome(formData.bid_status) && (
                <p className="mb-2 text-xs text-red-700">
                  Required when outcome is Lost.
                </p>
              )}
              <textarea
                name="remarks"
                value={formData.remarks}
                onChange={handleChange}
                rows={4}
                required={isLostBidOutcome(formData.bid_status)}
                className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 transition focus:ring-2 outline-none ${
                  isLostBidOutcome(formData.bid_status)
                    ? "border-red-300 bg-red-50/40 focus:border-red-400 focus:ring-red-100"
                    : "border-slate-200 focus:border-amber-400 focus:ring-amber-100"
                }`}
                placeholder={
                  isLostBidOutcome(formData.bid_status)
                    ? "Reason for lost (required)…"
                    : "Enter remarks, notes or additional information..."
                }
              />
            </div>
          </section>

          {/* Bid Documents */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <SectionHeader icon={Paperclip} title="Bid Documents" />
            <p className="mt-3 text-xs text-slate-500">
              PDF, DOC, DOCX, JPG, PNG • Max 20MB each • Multiple files allowed
            </p>
            <div className="mt-3">
              <GemBidDocumentUploadField
                pendingFiles={formData.bid_document}
                onPendingFilesChange={(files) =>
                  setFormData((prev) => ({ ...prev, bid_document: files }))
                }
              />
            </div>
          </section>
        </div>

        {/* Submit Button */}
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => router.push(backHref)}
            className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isLoading || bidNumberStatus === "exists"}
            title={
              bidNumberStatus === "exists"
                ? "Cannot submit — bid number already exists"
                : ""
            }
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm shadow-amber-200 transition hover:from-amber-600 hover:to-amber-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4" />
            {isLoading ? "Creating..." : "Create Bid"}
          </button>
        </div>
      </form>
    </div>
  );
}
