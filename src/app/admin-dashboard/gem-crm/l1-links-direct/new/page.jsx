"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import L1LinkProductsTable, { emptyL1ProductLine } from "@/components/gem-crm/L1LinkProductsTable";
import CustomerIdSearchField from "@/components/Customers/CustomerIdSearchField";
import GemBidSearchField, { gemOrderIdFromBid } from "@/components/gem-crm/GemBidSearchField";
import {
  DIRECT_L1_CALL_STATUSES,
  DIRECT_L1_STATUSES,
  labelDirectCallStatus,
  labelDirectL1Status,
} from "@/lib/gemDirectL1Links";

function clientNameFromCustomer(customer) {
  const built = String(customer?.customer_name || "").trim();
  if (built) return built;
  return `${customer?.first_name || ""} ${customer?.last_name || ""}`.trim();
}

function Field({ label, name, type = "text", value, onChange, required, readOnly, ...rest }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700">
        {label}
        {required ? " *" : ""}
      </label>
      <input
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        readOnly={readOnly}
        className={`w-full rounded-lg border px-3 py-2 text-sm ${
          readOnly
            ? "cursor-default border-slate-200 bg-slate-50 text-slate-800"
            : "border-slate-200 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
        }`}
        {...rest}
      />
    </div>
  );
}

export default function NewDirectL1LinkPage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [linkedBidId, setLinkedBidId] = useState("");
  const [linkedGemBidNo, setLinkedGemBidNo] = useState("");
  const [gemOrderId, setGemOrderId] = useState("");
  const [form, setForm] = useState({
    l1_creation_date: new Date().toISOString().slice(0, 10),
    dept_company: "",
    dept_client_name: "",
    dept_contact: "",
    dept_email: "",
    product_lines: [emptyL1ProductLine()],
    order_value: "",
    l1_link_url: "",
    status: "pending",
    call_status: "",
  });

  const handleProductTotals = useCallback((totals) => {
    const next = totals.grandTotal > 0 ? totals.grandTotal.toFixed(2) : "";
    setForm((f) => (String(f.order_value) === next ? f : { ...f, order_value: next }));
  }, []);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
  };

  const hasProductLine = form.product_lines.some((l) => String(l.productCode || "").trim());

  const applyDepartmentFromCustomer = (customer) => {
    if (!customer) return;
    setCustomerId(String(customer.customer_id ?? "").trim());
    setForm((f) => ({
      ...f,
      dept_company: String(customer.company || "").trim(),
      dept_client_name: clientNameFromCustomer(customer),
      dept_contact: String(customer.phone || "").trim(),
      dept_email: String(customer.email || "").trim(),
    }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!form.dept_company.trim() && !hasProductLine) {
      toast.error("Enter company name or add at least one product line");
      return;
    }
    try {
      setSaving(true);
      const res = await fetch("/api/gem-crm/support/direct-l1-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          customer_id: customerId.trim() || null,
          product_lines: form.product_lines.filter((l) => String(l.productCode || "").trim()),
          order_value: parseFloat(form.order_value) || 0,
          call_status: form.call_status || null,
          bid_id: linkedBidId ? parseInt(linkedBidId, 10) : null,
          gem_bid_no: linkedGemBidNo || null,
          gem_order_id: gemOrderId.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Save failed");
      toast.success("Direct L1 link created");
      router.push("/admin-dashboard/gem-crm/l1-links-direct");
    } catch (err) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[96rem] space-y-4 p-1 sm:p-2">
      <button
        type="button"
        onClick={() => router.push("/admin-dashboard/gem-crm/l1-links-direct")}
        className="inline-flex items-center gap-1 text-sm font-medium text-amber-800"
      >
        <ArrowLeft className="h-4 w-4" /> Back to list
      </button>
      <h1 className="text-2xl font-bold text-slate-900">Add new — Direct L1 (own order)</h1>

      <form onSubmit={onSubmit} className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <Field
          label="L1 Creation Date"
          name="l1_creation_date"
          type="date"
          value={form.l1_creation_date}
          onChange={onChange}
          required
        />

        <GemBidSearchField
          bidId={linkedBidId}
          gemBidNo={linkedGemBidNo}
          gemOrderId={gemOrderId}
          onBidIdChange={setLinkedBidId}
          onGemOrderIdChange={(v) => setGemOrderId(v || "")}
          onBidSelect={(bid) => {
            if (!bid) {
              setLinkedBidId("");
              setLinkedGemBidNo("");
              setGemOrderId("");
              return;
            }
            setLinkedBidId(String(bid.bid_id));
            setLinkedGemBidNo(
              String(bid.gem_bid_no || "").trim() ||
                String(bid.bid_number || "").trim() ||
                "",
            );
            setGemOrderId(gemOrderIdFromBid(bid) || "");
          }}
        />

        <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-600">
            Department (Company name)
          </p>
          <div className="mb-4">
            <CustomerIdSearchField
              label="Customer ID (GEM ID)"
              customerId={customerId}
              placeholder="Search by ID, name, company, phone… or type ID manually"
              onCustomerIdChange={(id) => setCustomerId(id)}
              onCustomerSelect={applyDepartmentFromCustomer}
            />
            <p className="mt-1 text-xs text-slate-500">
              Select customer to auto-fill company, client, contact and mail — you can edit after.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name" name="dept_company" value={form.dept_company} onChange={onChange} />
            <Field label="Client name" name="dept_client_name" value={form.dept_client_name} onChange={onChange} />
            <Field label="Contact" name="dept_contact" value={form.dept_contact} onChange={onChange} />
            <Field label="Mail ID" name="dept_email" type="email" value={form.dept_email} onChange={onChange} />
          </div>
        </div>

        <p className="text-sm font-semibold text-slate-800">Product Model</p>
        <L1LinkProductsTable
          items={form.product_lines}
          setItems={(next) =>
            setForm((f) => ({
              ...f,
              product_lines:
                typeof next === "function"
                  ? next(Array.isArray(f.product_lines) ? f.product_lines : [])
                  : Array.isArray(next)
                    ? next
                    : [],
            }))
          }
          onTotalsChange={handleProductTotals}
          customerId={customerId || undefined}
        />
        <Field
          label="Order Value"
          name="order_value"
          type="number"
          step="0.01"
          value={form.order_value}
          readOnly
        />
        <p className="-mt-2 text-xs text-slate-500">From product lines (incl. GST).</p>

        <Field label="L1 Link" name="l1_link_url" type="url" value={form.l1_link_url} onChange={onChange} />

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">L1 Link Status</label>
            <select
              name="status"
              value={form.status}
              onChange={onChange}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {DIRECT_L1_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {labelDirectL1Status(s)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Call Status</label>
            <select
              name="call_status"
              value={form.call_status}
              onChange={onChange}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">—</option>
              {DIRECT_L1_CALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {labelDirectCallStatus(s)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Create direct L1
        </button>
        <p className="text-xs text-slate-500">
          After save, use Edit to upload bid submission proof; follow-up when status is Won.
        </p>
      </form>
    </div>
  );
}