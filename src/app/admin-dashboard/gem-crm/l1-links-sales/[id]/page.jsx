"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams, usePathname } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Eye, Loader2, Pencil, Trash2, Upload } from "lucide-react";
import CustomerIdSearchField from "@/components/Customers/CustomerIdSearchField";
import GemCustomerSearchSelect from "@/components/gem-crm/GemCustomerSearchSelect";
import SalesExecutiveSelect from "@/components/gem-crm/SalesExecutiveSelect";
import L1LinkProductsTable, {
  emptyL1ProductLine,
  findPricesBelowLastNegotiation,
} from "@/components/gem-crm/L1LinkProductsTable";
import L1CustomerSummaryCard from "@/components/gem-crm/L1CustomerSummaryCard";
import GemBidSearchField, { gemOrderIdFromBid } from "@/components/gem-crm/GemBidSearchField";
import toast from "react-hot-toast";
import {
  labelCallStatus,
  labelL1Status,
  L1_CALL_STATUSES,
  L1_LINK_STATUSES,
  parseProductLines,
} from "@/lib/gemSalesL1Links";
import { jakartaSans } from "@/lib/plusJakartaSans";
import { useUser } from "@/context/UserContext";
import { mustScopeGemL1CustomersToAssignee } from "@/lib/roleKeyUtils";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

export default function GemL1LinkDetailPage() {
  const { user } = useUser();
  const scopeCustomersToAssignee = mustScopeGemL1CustomersToAssignee(user?.userRole);
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const gemCrmBase = getGemCrmBasePath(pathname);
  const searchParams = useSearchParams();
  const id = params?.id;
  const isViewMode = searchParams.get("mode") === "view";
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [row, setRow] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/gem-crm/support/l1-links/${id}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Not found");
      const data = json.data;
      const product_lines =
        data.product_lines?.length > 0
          ? data.product_lines
          : parseProductLines(data.product_model);
      setRow({
        ...data,
        product_lines: product_lines.length ? product_lines : [emptyL1ProductLine()],
      });
      setCustomerId(
        data.gem_customer_id
          ? String(data.gem_customer_id)
          : data.customer_id
            ? String(data.customer_id)
            : "",
      );
      setSelectedCustomer(
        data.gem_customer_id
          ? {
              gem_customer_id: data.gem_customer_id,
              customer_code: data.gem_customer_code,
              person_name: data.customer_contact_name,
              contact: data.customer_phone,
              company_name: data.customer_company || data.company_name,
            }
          : data.customer_id
            ? {
                customer_id: data.customer_id,
                customer_name: data.customer_contact_name,
                company: data.customer_company || data.company_name,
                phone: data.customer_phone,
                email: data.customer_email,
                address: data.customer_address,
                state: data.customer_state,
                lead_source: data.customer_lead_source,
              }
            : null,
      );
      setDocuments(json.data.documents || []);
    } catch (e) {
      toast.error(e.message || "Failed to load");
      setRow(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const updateField = (name, value) => {
    setRow((r) => (r ? { ...r, [name]: value } : r));
  };

  const deleteRecord = async () => {
    if (!row) return;
    const code = row.l1_link_id || `#${id}`;
    if (
      !window.confirm(
        `Delete Sales L1 record ${code}? Follow-ups, documents, and payment follow-up data will be removed. This cannot be undone.`,
      )
    ) {
      return;
    }
    try {
      setDeleting(true);
      const res = await fetch(`/api/gem-crm/support/l1-links/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Delete failed");
      toast.success("Deleted");
      router.replace(`${gemCrmBase}/l1-links-sales`);
    } catch (e) {
      toast.error(e.message || "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  const saveMain = async () => {
    if (!row) return;
    if (!customerId || !selectedCustomer) {
      toast.error("Please select a customer");
      return;
    }
    const productLines = (row.product_lines || []).filter((line) =>
      String(line.productCode || "").trim(),
    );
    const belowLastNegotiation = findPricesBelowLastNegotiation(productLines);
    if (belowLastNegotiation.length) {
      const line = belowLastNegotiation[0];
      const minPrice = Number(line.gem_last_negotiation_price) || 0;
      toast.error(
        `${line.name || line.productCode}: Last negotiation price is ₹${formatInr(minPrice)}. You cannot enter a lower price.`,
      );
      return;
    }
    const isGemCustomer = Boolean(row.gem_customer_id);
    try {
      setSaving(true);
      const res = await fetch(`/api/gem-crm/support/l1-links/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          created_date: row.created_date,
          customer_id: isGemCustomer ? null : parseInt(customerId, 10),
          gem_customer_id: isGemCustomer ? parseInt(customerId, 10) : null,
          sales_executive: row.sales_executive,
          product_lines: productLines,
          l1_order_value: row.l1_order_value,
          l1_link_url: row.l1_link_url,
          status: row.status,
          call_status: row.call_status,
          gem_executive: row.gem_executive,
          bid_id: row.bid_id || null,
          gem_bid_no: row.gem_bid_no || null,
          gem_order_id: row.gem_order_id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Update failed");
      toast.success("Saved");
      router.replace(`${gemCrmBase}/l1-links-sales`);
    } catch (e) {
      toast.error(e.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const onUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const fd = new FormData();
      fd.append("file", file);
      fd.append("document_name", file.name);
      const res = await fetch(`/api/gem-crm/support/l1-links/${id}/documents`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Upload failed");
      setDocuments(json.data);
      toast.success("Document uploaded");
    } catch (err) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  if (loading) {
    return (
      <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] flex justify-center py-20`}>
        <Loader2 className="h-10 w-10 animate-spin text-sky-600" />
      </div>
    );
  }

  if (!row) {
    return (
      <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] p-4`}>
        <p className="text-slate-600">L1 link not found.</p>
        <button
          type="button"
          onClick={() => router.push(`${gemCrmBase}/l1-links-sales`)}
          className="mt-2 text-sky-700 underline"
        >
          Back to list
        </button>
      </div>
    );
  }

  return (
    <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] w-full max-w-[96rem] space-y-8 p-1 sm:px-4 sm:py-2`}>
      <button
        type="button"
        onClick={() => router.push(`${gemCrmBase}/l1-links-sales`)}
        className="inline-flex items-center gap-1 text-sm font-medium text-sky-700"
      >
        <ArrowLeft className="h-4 w-4" /> L1 links list
      </button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <DetailHeader row={row} />
        {isViewMode ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`${gemCrmBase}/l1-links-sales/${id}?mode=edit`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
            >
              <Pencil className="h-4 w-4" aria-hidden />
              Edit
            </Link>
            <button
              type="button"
              onClick={deleteRecord}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="h-4 w-4" aria-hidden />
              )}
              Delete
            </button>
          </div>
        ) : null}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-1 text-lg font-semibold text-slate-900">
          {isViewMode ? "Record details (view only)" : "Record details"}
        </h2>
        {isViewMode ? (
          <p className="mb-4 text-sm text-slate-500">Read-only. Click Edit to change this L1 link.</p>
        ) : null}
        <div className="mb-4 space-y-4">
          {isViewMode ? null : row.gem_customer_id ? (
            <GemCustomerSearchSelect
              label="GEM Customer"
              required
              selected={selectedCustomer}
              hint="Search and pick an existing GEM customer."
              onSelect={(c) => {
                setCustomerId(String(c.gem_customer_id ?? ""));
                setSelectedCustomer(c);
                updateField("gem_customer_id", c.gem_customer_id);
                updateField("customer_id", null);
                updateField("company_name", String(c.company_name || "").trim());
              }}
              onClear={() => {
                setCustomerId("");
                setSelectedCustomer(null);
                updateField("gem_customer_id", null);
                updateField("customer_id", null);
                updateField("company_name", "");
              }}
            />
          ) : isViewMode ? null : (
            <CustomerIdSearchField
              label="CRM Customer"
              customerId={customerId}
              required
              commitCustomerIdOn="select"
              scopeOwn={scopeCustomersToAssignee}
              placeholder="Search CRM ID, name, company, phone or email…"
              helperText={
                scopeCustomersToAssignee
                  ? "Only customers assigned to you (GEM lead / lead source / follow-up)."
                  : undefined
              }
              onCustomerIdChange={setCustomerId}
              onQueryChange={(query) => {
                if (
                  selectedCustomer &&
                  String(query || "").trim() !== String(selectedCustomer.customer_id)
                ) {
                  setSelectedCustomer(null);
                }
              }}
              onCustomerSelect={(customer) => {
                if (!customer) {
                  setCustomerId("");
                  setSelectedCustomer(null);
                  updateField("customer_id", null);
                  updateField("company_name", "");
                  return;
                }
                setCustomerId(String(customer.customer_id));
                setSelectedCustomer(customer);
                updateField("customer_id", customer.customer_id);
                updateField("gem_customer_id", null);
                const name =
                  String(customer.customer_name || "").trim() ||
                  `${customer.first_name || ""} ${customer.last_name || ""}`.trim();
                updateField("company_name", String(customer.company || "").trim() || name);
              }}
            />
          )}
          <L1CustomerSummaryCard
            customerId={!row.gem_customer_id && selectedCustomer ? customerId : ""}
            customer={selectedCustomer}
            companyName={row.company_name || row.customer_company}
          />
          <GemBidSearchField
            bidId={row.bid_id ? String(row.bid_id) : ""}
            gemBidNo={row.gem_bid_no || ""}
            gemOrderId={row.gem_order_id || ""}
            readOnly={isViewMode}
            onBidIdChange={(id) => {
              if (!id) {
                updateField("bid_id", null);
                updateField("gem_bid_no", null);
                return;
              }
              updateField("bid_id", parseInt(id, 10));
            }}
            onGemOrderIdChange={(v) => updateField("gem_order_id", v)}
            onBidSelect={(bid) => {
              if (!bid) {
                updateField("bid_id", null);
                updateField("gem_bid_no", null);
                return;
              }
              updateField("bid_id", bid.bid_id);
              const gem =
                String(bid.gem_bid_no || "").trim() ||
                String(bid.bid_number || "").trim() ||
                "";
              updateField("gem_bid_no", gem || null);
              updateField("gem_order_id", gemOrderIdFromBid(bid));
            }}
          />
        </div>
        <DetailFormGrid
          row={row}
          updateField={updateField}
          onSalesExecutiveChange={(v) => updateField("sales_executive", v)}
          viewOnly={isViewMode}
          onProductLinesChange={(product_lines) =>
            setRow((r) => (r ? { ...r, product_lines } : r))
          }
        />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-2 text-lg font-semibold text-slate-900">Documents</h2>
        <p className="mb-4 text-sm text-slate-500">Supporting document — L1 link creation proof</p>
        {isViewMode ? null : (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-sky-300 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-800 hover:bg-sky-100">
            <Upload className="h-4 w-4" aria-hidden />
            {uploading ? "Uploading…" : "Upload proof"}
            <input type="file" className="hidden" onChange={onUpload} disabled={uploading} />
          </label>
        )}
        <ul className="mt-4 space-y-2">
          {documents.length === 0 ? (
            <li className="text-sm text-slate-500">No documents.</li>
          ) : (
            documents.map((d) => (
              <li key={d.document_id}>
                <a
                  href={d.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-sky-700 underline"
                >
                  {d.document_name || "Document"}
                  <ExternalLink className="h-3 w-3" />
                </a>
                <span className="ml-2 text-xs text-slate-400">
                  {d.created_at ? new Date(d.created_at).toLocaleDateString("en-IN") : ""}
                </span>
              </li>
            ))
          )}
        </ul>
      </section>

      {!isViewMode ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-2">
          <button
            type="button"
            onClick={saveMain}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save changes
          </button>
          <Link
            href={`${gemCrmBase}/l1-links-sales/${id}?mode=view`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-4 w-4" aria-hidden />
            View only
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function DetailHeader({ row }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">L1 Link ID</p>
      <h1 className="text-2xl font-bold text-slate-900">{row.l1_link_id}</h1>
      <p className="mt-1 text-sm text-slate-600">
        Status: <strong>{labelL1Status(row.status)}</strong> · L1 value:{" "}
        <strong>{formatInr(row.l1_order_value)}</strong>
      </p>
    </div>
  );
}

function DetailFormGrid({
  row,
  updateField,
  onSalesExecutiveChange,
  viewOnly,
  onProductLinesChange,
}) {
  const fields = [
    { key: "created_date", label: "Created date", type: "date", readOnly: true },
    {
      key: "l1_order_value",
      label: "Order value (L1 amount)",
      type: "number",
      step: "0.01",
      readOnly: true,
    },
    { key: "l1_link_url", label: "L1 link URL", type: "url", readOnly: viewOnly },
    { key: "gem_executive", label: "GEM executive", readOnly: true },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f) => (
        <div key={f.key}>
          <label className="mb-1 block text-sm font-medium text-slate-700">{f.label}</label>
          <input
            type={f.type || "text"}
            step={f.step}
            value={row[f.key] ?? ""}
            readOnly={f.readOnly || viewOnly}
            onChange={f.readOnly || viewOnly ? undefined : (e) => updateField(f.key, e.target.value)}
            className={`w-full rounded-lg border px-3 py-2 text-sm ${
              f.readOnly || viewOnly
                ? "cursor-default border-slate-200 bg-slate-50 text-slate-800"
                : "border-slate-200"
            }`}
          />
          {f.key === "l1_order_value" ? (
            <p className="mt-1 text-xs text-slate-500">
              From product lines (incl. GST). Not editable.
            </p>
          ) : null}
          {f.key === "gem_executive" ? (
            <p className="mt-1 text-xs text-slate-500">
              User who created this L1 link. Not editable.
            </p>
          ) : null}
          {f.key === "l1_link_url" && row.l1_link_url ? (
            <a
              href={row.l1_link_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-xs text-sky-700 underline"
            >
              Open link <ExternalLink className="h-3 w-3" />
            </a>
          ) : null}
        </div>
      ))}
      <div className="sm:col-span-2 sm:max-w-md">
        <SalesExecutiveSelect
          value={row.sales_executive || ""}
          onChange={onSalesExecutiveChange}
          disabled={viewOnly}
        />
      </div>
      <div className="col-span-full">
        <L1LinkProductsTable
          items={row.product_lines || [emptyL1ProductLine()]}
          readOnly={viewOnly}
          deferMinimumPriceValidation
          setItems={(next) => {
            if (viewOnly) return;
            const prev = Array.isArray(row.product_lines) ? row.product_lines : [];
            const product_lines =
              typeof next === "function" ? next(prev) : Array.isArray(next) ? next : [];
            onProductLinesChange?.(product_lines);
          }}
          onTotalsChange={(totals) => {
            if (viewOnly) return;
            if (totals.grandTotal > 0) {
              updateField("l1_order_value", totals.grandTotal.toFixed(2));
            }
          }}
          customerId={row.customer_id || ""}
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Status</label>
        <select
          value={row.status || "pending"}
          disabled={viewOnly}
          onChange={(e) => updateField("status", e.target.value)}
          className={`w-full rounded-lg border px-3 py-2 text-sm ${
            viewOnly ? "cursor-default border-slate-200 bg-slate-50 text-slate-800" : "border-slate-200"
          }`}
        >
          {L1_LINK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {labelL1Status(s)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Call status</label>
        <select
          value={row.call_status || ""}
          disabled={viewOnly}
          onChange={(e) => updateField("call_status", e.target.value || null)}
          className={`w-full rounded-lg border px-3 py-2 text-sm ${
            viewOnly ? "cursor-default border-slate-200 bg-slate-50 text-slate-800" : "border-slate-200"
          }`}
        >
          <option value="">—</option>
          {L1_CALL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {labelCallStatus(s)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
