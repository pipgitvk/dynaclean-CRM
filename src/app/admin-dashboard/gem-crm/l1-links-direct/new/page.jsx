"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ClipboardList, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import L1LinkProductsTable, {
  emptyL1ProductLine,
  findPricesBelowLastNegotiation,
} from "@/components/gem-crm/L1LinkProductsTable";
import GemCustomerSearchSelect from "@/components/gem-crm/GemCustomerSearchSelect";
import GemBidSearchField, { gemOrderIdFromBid } from "@/components/gem-crm/GemBidSearchField";
import {
  DIRECT_L1_CALL_STATUSES,
  DIRECT_L1_STATUSES,
  labelDirectCallStatus,
  labelDirectL1Status,
} from "@/lib/gemDirectL1Links";

function clientNameFromCustomer(customer) {
  const built = String(customer?.person_name || customer?.customer_name || "").trim();
  if (built) return built;
  return `${customer?.first_name || ""} ${customer?.last_name || ""}`.trim();
}

function formatPrice(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
function Field({ label, name, type = "text", value, onChange, required, readOnly, ...rest }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-bold text-slate-700">
        {label}
        {required ? <span className="ml-1 text-orange-600">*</span> : null}
      </label>
      <input
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        readOnly={readOnly}
        className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-sm outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100 ${
          readOnly
            ? "cursor-default border-slate-200 bg-slate-50 text-slate-800"
            : "border-slate-200 bg-white text-slate-900"
        }`}
        {...rest}
      />
    </div>
  );
}

function SectionHeading({ title }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-amber-100 bg-[#fffbea] px-3 py-2.5">
      <span className="h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden />
      <h2 className="text-sm font-bold text-slate-800 sm:text-base">{title}</h2>
    </div>
  );
}

export default function NewDirectL1LinkPage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [gemCustomerId, setGemCustomerId] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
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
    setSelectedCustomer(customer);
    setGemCustomerId(String(customer.gem_customer_id ?? "").trim());
    setForm((f) => ({
      ...f,
      dept_company: String(customer.company_name || customer.company || "").trim(),
      dept_client_name: clientNameFromCustomer(customer),
      dept_contact: String(customer.contact || customer.phone || "").trim(),
      dept_email: String(customer.email || "").trim(),
    }));
  };

  const clearDepartmentCustomer = () => {
    setSelectedCustomer(null);
    setGemCustomerId("");
    setForm((f) => ({
      ...f,
      dept_company: "",
      dept_client_name: "",
      dept_contact: "",
      dept_email: "",
    }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!form.dept_company.trim() && !hasProductLine) {
      toast.error("Enter company name or add at least one product line");
      return;
    }
    const belowLastNegotiation = findPricesBelowLastNegotiation(form.product_lines);
    if (belowLastNegotiation.length) {
      const line = belowLastNegotiation[0];
      const minPrice = Number(line.gem_last_negotiation_price) || 0;
      toast.error(
        `${line.name || line.productCode}: Last negotiation price is ₹${formatPrice(minPrice)}. You cannot enter a lower price.`,
      );
      return;
    }
    try {
      setSaving(true);
      const res = await fetch("/api/gem-crm/support/direct-l1-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          gem_customer_id: gemCustomerId.trim() || null,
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
    <div className="min-h-screen bg-[#f3f4f6] px-2 py-4 sm:px-5 sm:py-6">
      <div className="mx-auto w-full max-w-[96rem] space-y-4">
      <button
        type="button"
        onClick={() => router.push("/admin-dashboard/gem-crm/l1-links-direct")}
        className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-amber-700 transition hover:bg-amber-100/70 hover:text-amber-900"
      >
        <ArrowLeft className="h-4 w-4" /> Back to List
      </button>

      <header className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-3 shadow-sm sm:px-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md shadow-amber-200">
          <ClipboardList className="h-6 w-6" aria-hidden />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">
            Add New — Direct L1
          </h1>
          <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
            Add a direct order, link a bid and capture department details.
          </p>
        </div>
      </header>

      <form onSubmit={onSubmit} className="space-y-4">
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading title="Bid Information" />
          <div className="grid gap-4 lg:grid-cols-3">
            <Field
              label="L1 Creation Date"
              name="l1_creation_date"
              type="date"
              value={form.l1_creation_date}
              onChange={onChange}
              required
            />
            <div className="lg:col-span-2">
              <GemBidSearchField
                bidId={linkedBidId}
                gemBidNo={linkedGemBidNo}
                gemOrderId={gemOrderId}
                onBidIdChange={setLinkedBidId}
                onGemOrderIdChange={(v) => setGemOrderId(v || "")}
                className="w-full max-w-none"
                labelClassName="mb-1.5 block text-xs font-bold text-slate-700"
                inputClassName="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition placeholder:text-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                suggestionClassName="hover:bg-amber-50"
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
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading title="Department Information" />
          <div className="rounded-xl border border-slate-200 p-3">
            <GemCustomerSearchSelect
              label="GEM Customer"
              selected={selectedCustomer}
              placeholder="Search GEM ID, company, person or contact…"
              inputClassName="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              iconClassName="text-amber-500"
              labelClassName="mb-1.5 block text-xs font-bold text-slate-700"
              suggestionClassName="hover:bg-amber-50"
              hint={null}
              onSelect={applyDepartmentFromCustomer}
              onClear={clearDepartmentCustomer}
            />
            <p className="mt-1 text-xs text-slate-500">
              Selecting a GEM customer fills company, client, contact and mail details.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Company name" name="dept_company" value={form.dept_company} onChange={onChange} />
            <Field label="Client name" name="dept_client_name" value={form.dept_client_name} onChange={onChange} />
            <Field label="Contact" name="dept_contact" value={form.dept_contact} onChange={onChange} />
            <Field label="Mail ID" name="dept_email" type="email" value={form.dept_email} onChange={onChange} />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <L1LinkProductsTable
            items={form.product_lines}
            variant="amber"
            deferMinimumPriceValidation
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
          />
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading title="Order & Link Details" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Field
                label="Order Value"
                name="order_value"
                type="number"
                step="0.01"
                value={form.order_value}
                readOnly
              />
              <p className="mt-1 text-xs text-slate-500">Calculated from product lines, including GST.</p>
            </div>
            <Field label="L1 Link" name="l1_link_url" type="url" value={form.l1_link_url} onChange={onChange} />
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">L1 Link Status</label>
              <select
                name="status"
                value={form.status}
                onChange={onChange}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              >
                {DIRECT_L1_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {labelDirectL1Status(s)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Call Status</label>
            <select
              name="call_status"
              value={form.call_status}
              onChange={onChange}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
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
        </section>

        <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row sm:items-center">
          <p className="text-xs text-slate-500">
            After save, use Edit to upload bid submission proof; follow-up when status is Won.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-w-44 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3 text-sm font-bold text-white shadow-md shadow-amber-200 transition hover:-translate-y-0.5 hover:from-amber-600 hover:to-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {saving ? "Saving..." : "Create Direct L1"}
          </button>
        </div>
      </form>
      </div>
    </div>
  );
}
