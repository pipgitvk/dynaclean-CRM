"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import GemCustomerSearchSelect from "@/components/gem-crm/GemCustomerSearchSelect";
import SalesExecutiveSelect from "@/components/gem-crm/SalesExecutiveSelect";
import L1LinkProductsTable, { emptyL1ProductLine } from "@/components/gem-crm/L1LinkProductsTable";
import L1CustomerSummaryCard from "@/components/gem-crm/L1CustomerSummaryCard";
import GemBidSearchField, { gemOrderIdFromBid } from "@/components/gem-crm/GemBidSearchField";
import { useUser } from "@/context/UserContext";

import { L1_LINK_STATUSES, labelL1Status } from "@/lib/gemSalesL1Links";
const CALL_STATUSES = ["", "call", "message", "mail", "google_meet"];

export default function NewGemL1LinkPage() {
  const router = useRouter();
  const { user } = useUser();
  const [saving, setSaving] = useState(false);
  const [gemCustomerId, setGemCustomerId] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [linkedBidId, setLinkedBidId] = useState("");
  const [linkedGemBidNo, setLinkedGemBidNo] = useState("");
  const [gemOrderId, setGemOrderId] = useState("");
  const [form, setForm] = useState({
    created_date: new Date().toISOString().slice(0, 10),
    company_name: "",
    sales_executive: "",
    product_lines: [emptyL1ProductLine()],
    l1_order_value: "",
    l1_link_url: "",
    status: "pending",
    call_status: "",
    gem_executive: "",
  });

  useEffect(() => {
    const creator = String(user?.username || "").trim();
    if (!creator) return;
    setForm((f) => (f.gem_executive === creator ? f : { ...f, gem_executive: creator }));
  }, [user?.username]);

  const applyCustomer = useCallback((customer) => {
    if (!customer) return;
    setSelectedCustomer(customer);
    setGemCustomerId(String(customer.gem_customer_id ?? ""));
    setForm((f) => ({
      ...f,
      company_name: String(customer.company_name || "").trim(),
    }));
  }, []);

  const clearCustomer = useCallback(() => {
    setSelectedCustomer(null);
    setGemCustomerId("");
    setForm((f) => ({ ...f, company_name: "" }));
  }, []);

  /** Build the product line from the selected bid (code/name/qty/spec + order value ÷ qty). */
  const applyBidProducts = useCallback(async (bid) => {
    const code = String(bid?.model_id || "").trim();
    const name = String(bid?.bid_title || "").trim();
    if (!code && !name) return;

    const qty = Number(bid?.total_quantity) || 1;
    const orderValue = parseFloat(bid?.estimated_bid_value) || 0;
    const unitPrice = qty > 0 && orderValue > 0 ? orderValue / qty : 0;

    const line = {
      ...emptyL1ProductLine(),
      productCode: code,
      name,
      specification: String(bid?.specification || "").trim(),
      quantity: qty,
      price: unitPrice,
    };

    if (code) {
      try {
        const res = await fetch(
          `/api/get-product-details?code=${encodeURIComponent(code)}&mode=full&source=product`,
        );
        const data = await res.json();
        const item = Array.isArray(data) && data[0] ? data[0] : null;
        if (item) {
          line.hsn = item.hsn_sac || "";
          line.unit = item.unit || "Nos";
          line.gst = parseFloat(item.gst_rate) || 18;
          line.imageUrl = item.image_path || "";
          line.gem_price = parseFloat(item.gem_price) || 0;
          line.gem_last_negotiation_price = parseFloat(item.gem_last_negotiation_price) || 0;
          if (!line.name) line.name = String(item.item_name || "").trim();
          if (!line.specification) line.specification = String(item.specification || "").trim();
        }
      } catch {
        /* keep bid-only values */
      }
    }

    setForm((f) => ({ ...f, product_lines: [line] }));
  }, []);

  const handleProductTotals = useCallback((totals) => {
    const next = totals.grandTotal > 0 ? totals.grandTotal.toFixed(2) : "";
    setForm((f) => (String(f.l1_order_value) === next ? f : { ...f, l1_order_value: next }));
  }, []);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!gemCustomerId || !/^\d+$/.test(String(gemCustomerId).trim())) {
      toast.error("Please select a GEM customer");
      return;
    }
    if (!form.company_name.trim()) {
      toast.error("This GEM customer has no company name — update the customer record first");
      return;
    }
    try {
      setSaving(true);
      const res = await fetch("/api/gem-crm/support/l1-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          gem_customer_id: parseInt(gemCustomerId, 10),
          l1_order_value: parseFloat(form.l1_order_value) || 0,
          call_status: form.call_status || null,
          bid_id: linkedBidId ? parseInt(linkedBidId, 10) : null,
          gem_bid_no: linkedGemBidNo || null,
          gem_order_id: gemOrderId.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Save failed");
      toast.success("L1 link created for GEM customer");
      router.push("/admin-dashboard/gem-crm/l1-links-sales");
    } catch (err) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[96rem] space-y-6 p-2 sm:px-4">
      <button
        type="button"
        onClick={() => router.push("/admin-dashboard/gem-crm/l1-links-sales")}
        className="inline-flex items-center gap-1 text-sm font-medium text-sky-700"
      >
        <ArrowLeft className="h-4 w-4" /> Back to list
      </button>
      <h1 className="text-2xl font-bold text-slate-900">Add new — Sales L1</h1>
      <p className="text-sm text-slate-600">
        This L1 link will be created for the selected GEM customer. Pick a bid or a customer
        to begin.
      </p>

      <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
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
            if (bid.gem_customer_id) {
              applyCustomer({
                gem_customer_id: bid.gem_customer_id,
                customer_code: bid.gem_customer_code,
                company_name: bid.gem_company_name,
                person_name: bid.gem_person_name,
                contact: bid.gem_contact,
                email: bid.gem_email,
                designation: bid.gem_designation,
              });
              toast.success("Customer & product details auto-filled from bid");
            } else {
              toast.error(
                "No matching GEM customer for this bid — please select the customer manually",
              );
            }
            applyBidProducts(bid);
          }}
        />

        <GemCustomerSearchSelect
          label="GEM Customer"
          required
          selected={selectedCustomer}
          hint="Search and pick an existing GEM customer — or just enter a bid number above to auto-fill."
          onSelect={applyCustomer}
          onClear={clearCustomer}
        />

        <L1CustomerSummaryCard
          customer={selectedCustomer}
          companyName={form.company_name}
        />

        <Field
          label="Created date"
          name="created_date"
          type="date"
          value={form.created_date}
          readOnly
        />
        <SalesExecutiveSelect
          value={form.sales_executive}
          onChange={(v) => setForm((f) => ({ ...f, sales_executive: v }))}
        />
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
        />
        <Field
          label="Order value (L1 amount)"
          name="l1_order_value"
          type="number"
          step="0.01"
          value={form.l1_order_value}
          readOnly
        />
        <p className="-mt-2 text-xs text-slate-500">
          Auto-filled from product line totals (incl. GST). Not editable.
        </p>
        <Field label="L1 link URL" name="l1_link_url" type="url" value={form.l1_link_url} onChange={onChange} />
        <Field
          label="GEM executive"
          name="gem_executive"
          value={form.gem_executive}
          readOnly
        />
        <p className="-mt-2 text-xs text-slate-500">
          Filled automatically from the logged-in user creating this record.
        </p>
        <FormSelect
          label="Status"
          name="status"
          value={form.status}
          onChange={onChange}
          options={L1_LINK_STATUSES}
          labels={L1_LINK_STATUSES.map((s) => labelL1Status(s))}
        />
        <FormSelect
          label="Call status"
          name="call_status"
          value={form.call_status}
          onChange={onChange}
          options={CALL_STATUSES}
          labels={["—", "Call", "Message", "Mail", "Google Meet"]}
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Create L1 link
        </button>
      </form>
    </div>
  );
}

function Field({ label, readOnly, className = "", ...props }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      <input
        readOnly={readOnly}
        {...props}
        className={`w-full rounded-lg border px-3 py-2 text-sm ${
          readOnly
            ? "cursor-default border-slate-200 bg-slate-50 text-slate-800"
            : "border-slate-200 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
        } ${className}`}
      />
    </div>
  );
}

function FormSelect({ label, name, value, onChange, options, labels }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      <select
        name={name}
        value={value}
        onChange={onChange}
        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
      >
        {options.map((opt, i) => (
          <option key={opt || "empty"} value={opt}>
            {labels ? labels[i] : opt}
          </option>
        ))}
      </select>
    </div>
  );
}
