"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BadgeIndianRupee,
  CalendarDays,
  ClipboardList,
  Link2,
  Loader2,
  ShoppingCart,
  UserRound,
} from "lucide-react";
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
    <div className="min-h-screen bg-gradient-to-br from-violet-50 via-white to-indigo-50 px-2 py-4 sm:px-5 sm:py-6">
      <div className="mx-auto w-full max-w-[96rem] space-y-5">
      <button
        type="button"
        onClick={() => router.push("/admin-dashboard/gem-crm/l1-links-sales")}
        className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-violet-700 transition hover:bg-violet-100/70 hover:text-violet-900"
      >
        <ArrowLeft className="h-4 w-4" /> Back to List
      </button>

      <header className="flex items-center gap-3 rounded-2xl border border-white/80 bg-white/70 px-3 py-3 shadow-sm backdrop-blur sm:px-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-700 text-white shadow-lg shadow-violet-200">
          <ShoppingCart className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">
            Add New — Sales L1
          </h1>
          <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
            Pick a bid or GEM customer to start. Matching customer and product details fill automatically.
          </p>
        </div>
      </header>

      <form onSubmit={onSubmit} className="space-y-4">
        <section className="space-y-4 rounded-2xl border border-violet-100 bg-white/90 p-4 shadow-[0_8px_30px_-18px_rgba(91,33,182,0.3)] sm:p-5">
          <SectionHeading icon={ClipboardList} title="Order & Customer" />
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-violet-100 bg-violet-50/40 p-3">
              <GemBidSearchField
                bidId={linkedBidId}
                gemBidNo={linkedGemBidNo}
                gemOrderId={gemOrderId}
                onBidIdChange={setLinkedBidId}
                onGemOrderIdChange={(v) => setGemOrderId(v || "")}
                className="w-full max-w-none"
                labelClassName="mb-1 block text-xs font-bold text-slate-700"
                inputClassName="w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm shadow-sm outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                suggestionClassName="hover:bg-violet-50"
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
            </div>
            <div className="rounded-xl border border-violet-100 bg-violet-50/40 p-3">
              <GemCustomerSearchSelect
                label="GEM Customer"
                required
                selected={selectedCustomer}
                labelClassName="mb-1 block text-xs font-bold text-slate-700"
                inputClassName="w-full rounded-lg border border-violet-200 bg-white py-2 pl-9 pr-3 text-sm shadow-sm outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                iconClassName="text-violet-500"
                suggestionClassName="hover:bg-violet-50"
                hint="Search by GEM ID, company or contact, or choose a bid above to auto-fill."
                onSelect={applyCustomer}
                onClear={clearCustomer}
              />
            </div>
          </div>

          <L1CustomerSummaryCard
            customer={selectedCustomer}
            companyName={form.company_name}
            variant="violet"
          />

          <div className="grid gap-4 border-t border-violet-100 pt-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
              <Field
                label="Created Date"
                name="created_date"
                type="date"
                value={form.created_date}
                readOnly
                icon={CalendarDays}
              />
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
              <SalesExecutiveSelect
                value={form.sales_executive}
                onChange={(v) => setForm((f) => ({ ...f, sales_executive: v }))}
              />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-violet-100 bg-white/90 p-4 shadow-[0_8px_30px_-18px_rgba(91,33,182,0.3)] sm:p-5">
          <L1LinkProductsTable
            items={form.product_lines}
            variant="violet"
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

        <section className="space-y-4 rounded-2xl border border-violet-100 bg-white/90 p-4 shadow-[0_8px_30px_-18px_rgba(91,33,182,0.3)] sm:p-5">
          <SectionHeading icon={BadgeIndianRupee} title="L1 Details" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-violet-100 bg-violet-50/40 p-3">
              <Field
                label="Order Value (L1 Amount)"
                name="l1_order_value"
                type="number"
                step="0.01"
                value={form.l1_order_value}
                readOnly
                icon={BadgeIndianRupee}
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Auto-calculated from product totals, including GST.
              </p>
            </div>
            <div className="rounded-xl border border-violet-100 bg-violet-50/40 p-3">
              <Field
                label="L1 Link URL"
                name="l1_link_url"
                type="url"
                value={form.l1_link_url}
                onChange={onChange}
                icon={Link2}
              />
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
              <Field
                label="GEM Executive"
                name="gem_executive"
                value={form.gem_executive}
                readOnly
                icon={UserRound}
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Set from the signed-in user.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormSelect
                label="Status"
                name="status"
                value={form.status}
                onChange={onChange}
                options={L1_LINK_STATUSES}
                labels={L1_LINK_STATUSES.map((s) => labelL1Status(s))}
              />
              <FormSelect
                label="Call Status"
                name="call_status"
                value={form.call_status}
                onChange={onChange}
                options={CALL_STATUSES}
                labels={["—", "Call", "Message", "Mail", "Google Meet"]}
              />
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-w-44 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-700 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-violet-200 transition hover:-translate-y-0.5 hover:from-violet-700 hover:to-indigo-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />}
            {saving ? "Saving..." : "Create Sales L1"}
          </button>
        </div>
      </form>
      </div>
    </div>
  );
}

function SectionHeading({ icon: Icon, title }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
        <Icon className="h-4 w-4" />
      </span>
      <h2 className="text-sm font-bold text-slate-900 sm:text-base">{title}</h2>
    </div>
  );
}

function Field({ label, readOnly, className = "", icon: Icon, ...props }) {
  return (
    <div>
      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
        {Icon ? <Icon className="h-3.5 w-3.5 text-violet-600" /> : null}
        {label}
      </label>
      <input
        readOnly={readOnly}
        {...props}
        className={`w-full rounded-lg border border-violet-100 px-3 py-2.5 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100 ${
          readOnly
            ? "cursor-default bg-white text-slate-700"
            : "bg-white text-slate-900"
        } ${className}`}
      />
    </div>
  );
}

function FormSelect({ label, name, value, onChange, options, labels }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-bold text-slate-700">{label}</label>
      <select
        name={name}
        value={value}
        onChange={onChange}
        className="w-full rounded-lg border border-violet-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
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
