"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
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
import CustomerIdSearchField from "@/components/Customers/CustomerIdSearchField";
import SalesExecutiveSelect from "@/components/gem-crm/SalesExecutiveSelect";
import L1LinkProductsTable, {
  emptyL1ProductLine,
  findPricesBelowLastNegotiation,
} from "@/components/gem-crm/L1LinkProductsTable";
import L1CustomerSummaryCard from "@/components/gem-crm/L1CustomerSummaryCard";
import { useUser } from "@/context/UserContext";
import { jakartaSans } from "@/lib/plusJakartaSans";
import { mustScopeGemL1CustomersToAssignee } from "@/lib/roleKeyUtils";

export default function NewGemL1LinkPage() {
  const router = useRouter();
  const gemCrmBase = getGemCrmBasePath(usePathname());
  const { user } = useUser();
  const scopeCustomersToAssignee = mustScopeGemL1CustomersToAssignee(user?.userRole);
  const [saving, setSaving] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [form, setForm] = useState({
    created_date: new Date().toISOString().slice(0, 10),
    company_name: "",
    gem_order_id: "",
    sales_executive: "",
    product_lines: [emptyL1ProductLine()],
    l1_order_value: "",
    l1_link_url: "",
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
    setCustomerId(String(customer.customer_id ?? ""));
    const name =
      String(customer.customer_name || "").trim() ||
      `${customer.first_name || ""} ${customer.last_name || ""}`.trim();
    const company = String(customer.company || "").trim() || name;
    setForm((f) => ({
      ...f,
      company_name: company,
    }));
  }, []);

  const clearCustomer = useCallback(() => {
    setSelectedCustomer(null);
    setCustomerId("");
    setForm((f) => ({ ...f, company_name: "" }));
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
    if (!customerId || !selectedCustomer) {
      toast.error("Please select a CRM customer");
      return;
    }
    if (!form.gem_order_id.trim()) {
      toast.error("Please enter the GEM Order ID");
      return;
    }
    if (!form.sales_executive.trim()) {
      toast.error("Please choose a sales executive");
      return;
    }
    if (!form.product_lines.some((line) => String(line.productCode || "").trim())) {
      toast.error("Please add at least one CRM product");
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
    if (!form.company_name.trim()) {
      toast.error("Selected CRM customer has no company name");
      return;
    }
    try {
      setSaving(true);
      const res = await fetch("/api/gem-crm/support/l1-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          customer_id: parseInt(customerId, 10),
          l1_order_value: parseFloat(form.l1_order_value) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Save failed");
      toast.success("Sales L1 link created for CRM customer");
      router.push(`${gemCrmBase}/l1-links-sales`);
    } catch (err) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] min-h-screen bg-[#f3f4f6] px-2 py-4 sm:px-5 sm:py-6`}>
      <div className="mx-auto w-full max-w-[96rem] space-y-4">
      <button
        type="button"
        onClick={() => router.push(`${gemCrmBase}/l1-links-sales`)}
        className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-amber-700 transition hover:bg-amber-100/70 hover:text-amber-900"
      >
        <ArrowLeft className="h-4 w-4" /> Back to List
      </button>

      <header className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-3 shadow-sm sm:px-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md shadow-amber-200">
          <ShoppingCart className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">
            Add New — Sales L1
          </h1>
          <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
            Select a CRM customer, enter the GEM Order ID and add products from the CRM catalog.
          </p>
        </div>
      </header>

      <form onSubmit={onSubmit} className="space-y-4">
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading icon={ClipboardList} title="Order & Customer" />
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3">
              <CustomerIdSearchField
                label="CRM Customer"
                customerId={customerId}
                required
                scopeOwn={scopeCustomersToAssignee}
                commitCustomerIdOn="select"
                placeholder="Search CRM ID, name, company, phone or email…"
                inputClassName="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                iconClassName="text-amber-500"
                helperText={
                  scopeCustomersToAssignee
                    ? "Only customers assigned to you (GEM lead / lead source / follow-up)."
                    : "Select a customer to auto-fill customer details."
                }
                onCustomerIdChange={setCustomerId}
                onQueryChange={(query) => {
                  if (
                    selectedCustomer &&
                    String(query || "").trim() !== String(selectedCustomer.customer_id)
                  ) {
                    setSelectedCustomer(null);
                    setForm((f) => ({ ...f, company_name: "" }));
                  }
                }}
                onCustomerSelect={(customer) =>
                  customer ? applyCustomer(customer) : clearCustomer()
                }
              />
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <Field
                label="GEM Order ID"
                name="gem_order_id"
                value={form.gem_order_id}
                onChange={onChange}
                required
                maxLength={128}
                placeholder="Enter GEM Order ID"
                icon={ClipboardList}
              />
            </div>
          </div>

          <L1CustomerSummaryCard
            customerId={selectedCustomer ? customerId : ""}
            customer={selectedCustomer}
            companyName={form.company_name}
            variant="amber"
          />

          <div className="grid gap-4 border-t border-slate-200 pt-4 lg:grid-cols-3">
            <div>
              <Field
                label="Created Date"
                name="created_date"
                type="date"
                value={form.created_date}
                readOnly
                icon={CalendarDays}
              />
            </div>
            <div>
              <SalesExecutiveSelect
                value={form.sales_executive}
                onChange={(v) => setForm((f) => ({ ...f, sales_executive: v }))}
                required
              />
            </div>
            <div>
              <Field
                label="GEM Executive"
                name="gem_executive"
                value={form.gem_executive}
                readOnly
                icon={UserRound}
              />
              <p className="mt-1.5 text-xs text-slate-500">Set from the signed-in user.</p>
            </div>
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
            customerId={customerId}
            specificationPrefixLocked={scopeCustomersToAssignee}
          />
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading icon={BadgeIndianRupee} title="L1 Details" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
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
            <div>
              <Field
                label="L1 Link URL"
                name="l1_link_url"
                type="url"
                value={form.l1_link_url}
                onChange={onChange}
                icon={Link2}
              />
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-w-44 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-3 text-sm font-bold text-white shadow-md shadow-amber-200 transition hover:-translate-y-0.5 hover:from-amber-600 hover:to-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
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

function formatPrice(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function SectionHeading({ icon: Icon, title }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-amber-100 bg-[#fffbea] px-3 py-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
        <Icon className="h-4 w-4" />
      </span>
      <h2 className="text-sm font-bold text-slate-800 sm:text-base">{title}</h2>
    </div>
  );
}

function Field({ label, required = false, readOnly, className = "", icon: Icon, ...props }) {
  return (
    <div>
      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
        {Icon ? <Icon className="h-3.5 w-3.5 text-amber-600" /> : null}
        {label}
        {required ? " *" : ""}
      </label>
      <input
        readOnly={readOnly}
        {...props}
        className={`w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100 ${
          readOnly
            ? "cursor-default bg-white text-slate-700"
            : "bg-white text-slate-900"
        } ${className}`}
      />
    </div>
  );
}
