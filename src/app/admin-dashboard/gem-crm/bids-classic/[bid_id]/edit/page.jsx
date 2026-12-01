"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import {
  Save,
  X,
  FileText,
  DollarSign,
  Calendar,
  User,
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

function clientNameFromCustomer(customer) {
  const built = String(customer?.customer_name || "").trim();
  if (built) return built;
  return `${customer?.first_name || ""} ${customer?.last_name || ""}`.trim();
}

export default function EditBidPage({ params }) {
  const router = useRouter();
  const pathname = usePathname();
  const gemCrmBase = getGemCrmBasePath(pathname);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [bidId, setBidId] = useState(null);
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
    if (bidId) {
      fetchBidDetails();
      fetchEmployees();
    }
  }, [bidId]);

  const fetchBidDetails = async () => {
    try {
      const res = await fetch(`/api/gem-crm/bids/${bidId}`);
      const result = await res.json();
      if (result.success) {
        const bid = result.data;
        
        console.log("DEBUG: Raw bid data:", {
          ra_participated: bid.ra_participated,
          ra_start_date: bid.ra_start_date,
          ra_end_date: bid.ra_end_date
        });
        console.log("DEBUG: Raw bid data dates:", {
          bid_start_date: bid.bid_start_date,
          bid_end_date: bid.bid_end_date,
          bid_open_date: bid.bid_open_date
        });
        
        // Helper function to format date for date input
        const formatDateForInput = (dateStr) => {
          console.log("DEBUG: Formatting date:", dateStr, "Type:", typeof dateStr);
          if (!dateStr) return "";
          
          let date;
          // Try parsing the date string
          if (typeof dateStr === 'string') {
            // Handle various date formats
            date = new Date(dateStr);
            // If invalid, try parsing manually for YYYY-MM-DD format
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
            console.log("Invalid date:", dateStr);
            return "";
          }
          
          // Format as YYYY-MM-DD
          const year = date.getFullYear();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const day = String(date.getDate()).padStart(2, '0');
          const formatted = `${year}-${month}-${day}`;
          console.log("DEBUG: Formatted date:", formatted);
          return formatted;
        };
        
        const formattedStartDate = formatDateForInput(bid.bid_start_date);
        const formattedEndDate = formatDateForInput(bid.bid_end_date);
        const formattedOpenDate = formatDateForInput(bid.bid_open_date);
        
        console.log("DEBUG: Formatted dates:", {
          formattedStartDate,
          formattedEndDate,
          formattedOpenDate
        });
        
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
        router.push(`${gemCrmBase}/bids-classic/${bidId}`);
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

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Edit Bid</h1>
          <p className="text-gray-600 mt-1">Update bid information</p>
        </div>
        <button
          onClick={() => router.push(`${gemCrmBase}/bids-classic/${params.bid_id}`)}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
        >
          <X className="w-4 h-4" />
          Cancel
        </button>
      </div>

      <div className="mb-6 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <p className="mb-3 text-sm font-semibold text-gray-900">Outcome</p>
        <div className="mb-4 flex flex-wrap gap-2">
          {SUPPORT_BID_STATUSES.map((status) => {
            const active = formData.bid_status === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setFormData((prev) => ({ ...prev, bid_status: status }))}
                className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${
                  active
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100"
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
              className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-red-400"
              placeholder="Reason for lost…"
            />
          </div>
        ) : null}
      </div>

      {/* Bid Opened Details - Single Row (Top Display) */}
      {["pending", "won", "lost"].includes(formData.bid_status) && (
        <div className="bg-purple-50 rounded-lg shadow-sm border border-purple-100 p-6 mb-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Bid Opened Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {/* L1 Fields */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                L1 Level (Company Name)
              </label>
              <input
                type="text"
                name="l1_level"
                value={formData.l1_level}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="Company name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                L1 Price (₹)
              </label>
              <input
                type="number"
                name="l1_price"
                value={formData.l1_price}
                onChange={handleChange}
                step="0.01"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="Price"
              />
            </div>

            {/* L2 Fields */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                L2 Level (Company Name)
              </label>
              <input
                type="text"
                name="l2_level"
                value={formData.l2_level}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="Company name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                L2 Price (₹)
              </label>
              <input
                type="number"
                name="l2_price"
                value={formData.l2_price}
                onChange={handleChange}
                step="0.01"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="Price"
              />
            </div>

            {/* L3 Fields */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                L3 Level (Company Name)
              </label>
              <input
                type="text"
                name="l3_level"
                value={formData.l3_level}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="Company name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                L3 Price (₹)
              </label>
              <input
                type="number"
                name="l3_price"
                value={formData.l3_price}
                onChange={handleChange}
                step="0.01"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="Price"
              />
            </div>
          </div>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Information */}
        <div className="bg-blue-50 rounded-lg shadow-sm border border-blue-100 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Basic Information
          </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bidding Platform *
                </label>
                <select
                  name="bidding_platform"
                  value={formData.bidding_platform}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  required
                >
                  <option value="">Select Platform</option>
                  <option value="GEM">GEM</option>
                  <option value="E Procurement">E Procurement</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bid Number *
                </label>
                <input
                  type="text"
                  name="bid_number"
                  value={formData.bid_number}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  GEM Bid No
                </label>
                <input
                  type="text"
                  name="gem_bid_no"
                  value={formData.gem_bid_no}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bid Title *
                </label>
                <input
                  type="text"
                  name="bid_title"
                  value={formData.bid_title}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bid Link
                </label>
                <input
                  type="url"
                  name="bid_link"
                  value={formData.bid_link}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  placeholder="https://"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Item Category
                </label>
                <input
                  type="text"
                  name="item_category"
                  value={formData.item_category}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Organisation ID
                </label>
                <input
                  type="number"
                  name="organisation_id"
                  value={formData.organisation_id}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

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
              />
            </div>
          </div>

        {/* Status Section */}
        <div className="bg-green-50 rounded-lg shadow-sm border border-green-100 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Status</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Outcome status
                </label>
                <select
                  name="bid_status"
                  value={formData.bid_status}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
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
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Technical Status
                </label>
                <select
                  name="technical_status"
                  value={formData.technical_status}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="pending">Pending</option>
                  <option value="qualified">Qualified</option>
                  <option value="disqualified">Disqualified</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Financial Status
                </label>
                <select
                  name="financial_status"
                  value={formData.financial_status}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="pending">Pending</option>
                  <option value="qualified">Qualified</option>
                  <option value="disqualified">Disqualified</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Status Change Remarks
                </label>
                <input
                  type="text"
                  name="status_remarks"
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  placeholder="Reason for status change"
                />
              </div>

              <div className="border-t border-gray-200 pt-4 mt-4">
                  <p className="text-sm font-medium text-gray-700 mb-3">RA Participation Details</p>
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      RA
                    </label>
                    <select
                      name="ra_participated"
                      value={formData.ra_participated}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="no">No</option>
                      <option value="yes">Yes</option>
                    </select>
                  </div>
                  {formData.ra_participated === "yes" && (
                    <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        RA Start Date *
                      </label>
                      <TypeableDateFilterInput value={formData.ra_start_date} onChange={(v) => handleChange({ target: { name: "ra_start_date", value: v } })} required
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"/>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        RA End Date *
                      </label>
                      <TypeableDateFilterInput value={formData.ra_end_date} onChange={(v) => handleChange({ target: { name: "ra_end_date", value: v } })} required
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"/>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        RA Last Price
                      </label>
                      <input
                        type="number"
                        name="ra_last_price"
                        value={formData.ra_last_price}
                        onChange={handleChange}
                        step="0.01"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="Enter RA last price"
                      />
                    </div>
                    </div>
                  )}
                </div>

              {formData.bid_status === "won" && (
                <div className="border-t border-gray-200 pt-4 mt-4">
                  <p className="text-sm font-medium text-gray-700 mb-3">Won Bid Details</p>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Order ID *
                    </label>
                    <input
                      type="text"
                      name="order_id"
                      value={formData.order_id}
                      onChange={handleChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      placeholder="Enter Order ID"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

        {/* Important Dates Section */}
        <div className="bg-yellow-50 rounded-lg shadow-sm border border-yellow-100 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Calendar className="w-5 h-5" />
            Important Dates
          </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bid Start Date
                </label>
                <TypeableDateFilterInput value={formData.bid_start_date} onChange={(v) => handleChange({ target: { name: "bid_start_date", value: v } })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"/>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bid End Date
                </label>
                <TypeableDateFilterInput value={formData.bid_end_date} onChange={(v) => handleChange({ target: { name: "bid_end_date", value: v } })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"/>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bid Open Date
                </label>
                <TypeableDateFilterInput value={formData.bid_open_date} onChange={(v) => handleChange({ target: { name: "bid_open_date", value: v } })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"/>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bid Validity Days
                </label>
                <input
                  type="number"
                  name="bid_validity_days"
                  value={formData.bid_validity_days}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

        {/* Financial Details */}
        <div className="bg-orange-50 rounded-lg shadow-sm border border-orange-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <DollarSign className="w-5 h-5" />
              Financial Details
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Estimated Bid Value (₹)
                </label>
                <input
                  type="number"
                  name="estimated_bid_value"
                  value={formData.estimated_bid_value}
                  onChange={handleChange}
                  step="0.01"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bid Value (₹)
                </label>
                <input
                  type="number"
                  name="bid_value"
                  value={formData.bid_value}
                  onChange={handleChange}
                  step="0.01"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  EMD Required
                </label>
                <select
                  name="emd_required"
                  value={formData.emd_required}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </div>

              {formData.emd_required === "yes" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    EMD Amount (₹)
                  </label>
                  <input
                    type="number"
                    name="emd_amount"
                    value={formData.emd_amount}
                    onChange={handleChange}
                    step="0.01"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  EPBG Percentage
                </label>
                <input
                  type="number"
                  name="epbg_percentage"
                  value={formData.epbg_percentage}
                  onChange={handleChange}
                  step="0.01"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  EPBG Duration (Months)
                </label>
                <input
                  type="number"
                  name="epbg_duration_months"
                  value={formData.epbg_duration_months}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

        {/* Assignment */}
        <div className="bg-teal-50 rounded-lg shadow-sm border border-teal-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <User className="w-5 h-5" />
              Assignment
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Assigned Employee
                </label>
                <select
                  name="assigned_employee_id"
                  value={formData.assigned_employee_id}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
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
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Link DD/BG
                </label>
                <input
                  type="number"
                  name="dd_id"
                  value={formData.dd_id}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter DD/BG ID"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Total Quantity
                </label>
                <input
                  type="number"
                  name="total_quantity"
                  value={formData.total_quantity}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Delivery Days
                </label>
                <input
                  type="number"
                  name="delivery_days"
                  value={formData.delivery_days}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Experience Required (Years)
                </label>
                <input
                  type="number"
                  name="experience_required_years"
                  value={formData.experience_required_years}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Reverse Auction
                </label>
                <select
                  name="reverse_auction"
                  value={formData.reverse_auction}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Inspection Required
                </label>
                <select
                  name="inspection_required"
                  value={formData.inspection_required}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </div>
            </div>
          </div>

        {/* Remarks */}
        <div className="bg-gray-50 rounded-lg shadow-sm border border-gray-200 p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Call status
              </label>
              <select
                name="call_status"
                value={formData.call_status ?? ""}
                onChange={handleChange}
                className="w-full max-w-md px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Not set</option>
                <option value="call">Call</option>
                <option value="message">Message</option>
                <option value="mail">Mail</option>
                <option value="google_meet">Google Meet</option>
              </select>
            </div>
            {!isLostBidOutcome(formData.bid_status) ? (
              <>
                <label className="block text-sm font-medium text-gray-700 mb-1">Remarks</label>
                <textarea
                  name="remarks"
                  value={formData.remarks}
                  onChange={handleChange}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </>
            ) : null}
          </div>

        <GemBidDocumentUploadField
          prominent
          className="mt-6"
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
        <div className="flex justify-end gap-3 mt-6 pt-6 border-t border-gray-200">
          <button
            type="button"
            onClick={() => router.push(`${gemCrmBase}/bids-classic/${params.bid_id}`)}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {isSaving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
