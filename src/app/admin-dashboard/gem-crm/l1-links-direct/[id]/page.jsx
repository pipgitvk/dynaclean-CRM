"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams, usePathname } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Loader2, Pencil, Save, Trash2, Upload } from "lucide-react";
import toast from "react-hot-toast";
import L1LinkProductsTable, { emptyL1ProductLine } from "@/components/gem-crm/L1LinkProductsTable";
import GemCustomerSearchSelect from "@/components/gem-crm/GemCustomerSearchSelect";
import GemBidSearchField, { gemOrderIdFromBid } from "@/components/gem-crm/GemBidSearchField";
import {
  DIRECT_L1_CALL_STATUSES,
  DIRECT_L1_STATUSES,
  labelDirectCallStatus,
  labelDirectL1Status,
} from "@/lib/gemDirectL1Links";
import { parseProductLines } from "@/lib/gemSalesL1Links";
import { jakartaSans } from "@/lib/plusJakartaSans";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function clientNameFromCustomer(customer) {
  const built = String(customer?.person_name || customer?.customer_name || "").trim();
  if (built) return built;
  return `${customer?.first_name || ""} ${customer?.last_name || ""}`.trim();
}

export default function GemDirectL1DetailPage() {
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
      const res = await fetch(`/api/gem-crm/support/direct-l1-links/${id}`);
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
      setCustomerId(data.customer_id ? String(data.customer_id) : "");
      setSelectedCustomer(
        data.gem_customer_id
          ? {
              gem_customer_id: data.gem_customer_id,
              customer_code:
                data.gem_customer_code ||
                `GEM-${String(data.gem_customer_id).padStart(3, "0")}`,
              company_name: data.gem_customer_company_name || data.dept_company || "",
              person_name: data.gem_customer_person_name || data.dept_client_name || "",
              contact: data.gem_customer_contact || data.dept_contact || "",
              email: data.gem_customer_email || data.dept_email || "",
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

  const applyDepartmentFromCustomer = (customer) => {
    if (!customer) return;
    const id = String(customer.gem_customer_id ?? "").trim();
    setSelectedCustomer(customer);
    setCustomerId("");
    setRow((r) =>
      r
        ? {
            ...r,
            customer_id: null,
            gem_customer_id: id ? parseInt(id, 10) : null,
            dept_company: String(customer.company_name || "").trim(),
            dept_client_name: clientNameFromCustomer(customer),
            dept_contact: String(customer.contact || "").trim(),
            dept_email: String(customer.email || "").trim(),
          }
        : r,
    );
  };

  const clearDepartmentCustomer = () => {
    setSelectedCustomer(null);
    setRow((r) => (r ? { ...r, gem_customer_id: null } : r));
  };

  const deleteRecord = async () => {
    if (!row) return;
    const code = row.direct_l1_id || `#${id}`;
    if (
      !window.confirm(
        `Delete Direct L1 record ${code}? Follow-ups, documents, and payment follow-up data will be removed. This cannot be undone.`,
      )
    ) {
      return;
    }
    try {
      setDeleting(true);
      const res = await fetch(`/api/gem-crm/support/direct-l1-links/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Delete failed");
      toast.success("Deleted");
      router.replace(`${gemCrmBase}/l1-links-direct`);
    } catch (e) {
      toast.error(e.message || "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  const saveMain = async () => {
    if (!row) return;
    try {
      setSaving(true);
      const res = await fetch(`/api/gem-crm/support/direct-l1-links/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          l1_creation_date: row.l1_creation_date,
          dept_company: row.dept_company,
          dept_client_name: row.dept_client_name,
          dept_contact: row.dept_contact,
          dept_email: row.dept_email,
          customer_id: row.gem_customer_id ? null : customerId.trim() || null,
          gem_customer_id: row.gem_customer_id || null,
          product_lines: (row.product_lines || []).filter((l) =>
            String(l.productCode || "").trim(),
          ),
          order_value: row.order_value,
          l1_link_url: row.l1_link_url,
          status: row.status,
          call_status: row.call_status,
          bid_id: row.bid_id || null,
          gem_bid_no: row.gem_bid_no || null,
          gem_order_id: row.gem_order_id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Update failed");
      toast.success("Saved");
      router.replace(`${gemCrmBase}/l1-links-direct`);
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
      const res = await fetch(`/api/gem-crm/support/direct-l1-links/${id}/documents`, {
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
        <Loader2 className="h-10 w-10 animate-spin text-amber-600" />
      </div>
    );
  }

  if (!row) {
    return (
      <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] p-4`}>
        <p className="text-slate-600">Record not found.</p>
        <button
          type="button"
          onClick={() => router.push(`${gemCrmBase}/l1-links-direct`)}
          className="mt-2 text-amber-800 underline"
        >
          Back to list
        </button>
      </div>
    );
  }

  const viewOnly = isViewMode;

  return (
    <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] mx-auto max-w-[96rem] space-y-6 p-1 sm:p-2`}>
      <button
        type="button"
        onClick={() => router.push(`${gemCrmBase}/l1-links-direct`)}
        className="inline-flex items-center gap-1 text-sm font-medium text-amber-800"
      >
        <ArrowLeft className="h-4 w-4" /> Direct L1 list
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Direct L1 ID</p>
          <h1 className="text-2xl font-bold text-slate-900">{row.direct_l1_id}</h1>
          <p className="mt-1 text-sm text-slate-600">
            Status: <strong>{labelDirectL1Status(row.status)}</strong> · Order value:{" "}
            <strong>{formatInr(row.order_value)}</strong>
          </p>
        </div>
        {viewOnly ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`${gemCrmBase}/l1-links-direct/${id}?mode=edit`}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900"
            >
              <Pencil className="h-4 w-4" /> Edit
            </Link>
            <button
              type="button"
              onClick={deleteRecord}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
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
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Direct L1 – Own Order</h2>

        <InputField
          label="L1 Creation Date"
          type="date"
          value={row.l1_creation_date?.slice(0, 10) || ""}
          readOnly={viewOnly}
          onChange={(v) => updateField("l1_creation_date", v)}
        />

        <div className="mt-4">
          <GemBidSearchField
            bidId={row.bid_id ? String(row.bid_id) : ""}
            gemBidNo={row.gem_bid_no || ""}
            gemOrderId={row.gem_order_id || ""}
            readOnly={viewOnly}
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

        <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50/80 p-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-600">
            Department (Company name)
          </p>
          {viewOnly ? (
            row.gem_customer_id ? (
              <p className="mb-4 text-sm">
                <span className="font-medium text-slate-600">GEM Customer: </span>
                <span className="font-semibold text-amber-700">
                  {row.gem_customer_code ||
                    `GEM-${String(row.gem_customer_id).padStart(3, "0")}`}
                </span>
              </p>
            ) : row.customer_id ? (
              <p className="mb-4 text-sm">
                <span className="font-medium text-slate-600">Customer ID: </span>
                <Link
                  href={`/admin-dashboard/view-customer/${row.customer_id}`}
                  className="font-semibold text-violet-700 hover:underline"
                >
                  #{row.customer_id}
                </Link>
              </p>
            ) : null
          ) : (
            <div className="mb-4">
              {row.customer_id && !row.gem_customer_id ? (
                <p className="mb-2 text-xs text-slate-500">
                  Existing legacy customer #{row.customer_id} remains linked unless you select a GEM customer.
                </p>
              ) : null}
              <GemCustomerSearchSelect
                label="GEM Customer"
                selected={selectedCustomer}
                placeholder="Search GEM ID, company, person or contact…"
                inputClassName="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                iconClassName="text-amber-500"
                labelClassName="mb-1.5 block text-xs font-bold text-slate-700"
                suggestionClassName="hover:bg-amber-50"
                hint="Selecting a GEM customer fills company, client, contact and mail details."
                onSelect={applyDepartmentFromCustomer}
                onClear={clearDepartmentCustomer}
              />
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Company name"
              value={row.dept_company || ""}
              readOnly={viewOnly}
              onChange={(v) => updateField("dept_company", v)}
            />
            <InputField
              label="Client name"
              value={row.dept_client_name || ""}
              readOnly={viewOnly}
              onChange={(v) => updateField("dept_client_name", v)}
            />
            <InputField
              label="Contact"
              value={row.dept_contact || ""}
              readOnly={viewOnly}
              onChange={(v) => updateField("dept_contact", v)}
            />
            <InputField
              label="Mail ID"
              type="email"
              value={row.dept_email || ""}
              readOnly={viewOnly}
              onChange={(v) => updateField("dept_email", v)}
            />
          </div>
        </div>

        <p className="mb-2 mt-5 text-sm font-semibold text-slate-800">Product Model</p>
        <L1LinkProductsTable
          items={row.product_lines || [emptyL1ProductLine()]}
          readOnly={viewOnly}
          setItems={(next) => {
            if (viewOnly) return;
            setRow((r) => {
              if (!r) return r;
              const prev = Array.isArray(r.product_lines) ? r.product_lines : [];
              const product_lines =
                typeof next === "function" ? next(prev) : Array.isArray(next) ? next : [];
              return { ...r, product_lines };
            });
          }}
          onTotalsChange={(totals) => {
            if (viewOnly) return;
            if (totals.grandTotal > 0) {
              updateField("order_value", totals.grandTotal.toFixed(2));
            }
          }}
          customerId={customerId || undefined}
        />

        <div className="mt-4 max-w-xs">
          <InputField
            label="Order Value"
            type="number"
            step="0.01"
            value={row.order_value ?? ""}
            readOnly
            onChange={() => {}}
          />
        </div>

        <InputField
          label="L1 Link"
          type="url"
          value={row.l1_link_url || ""}
          readOnly={viewOnly}
          onChange={(v) => updateField("l1_link_url", v)}
          linkHref={row.l1_link_url}
        />

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">L1 Link Status</label>
            <select
              disabled={viewOnly}
              value={row.status || "pending"}
              onChange={(e) => updateField("status", e.target.value)}
              className={`w-full rounded-lg border px-3 py-2 text-sm ${
                viewOnly ? "border-slate-200 bg-slate-50" : "border-slate-200"
              }`}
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
              disabled={viewOnly}
              value={row.call_status || ""}
              onChange={(e) => updateField("call_status", e.target.value || null)}
              className={`w-full rounded-lg border px-3 py-2 text-sm ${
                viewOnly ? "border-slate-200 bg-slate-50" : "border-slate-200"
              }`}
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

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-2 text-lg font-semibold text-slate-900">History — Documents</h2>
        <p className="mb-4 text-sm text-slate-500">Supporting Document — Bid submission proof</p>
        {viewOnly ? null : (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 hover:bg-amber-100">
            <Upload className="h-4 w-4" aria-hidden />
            {uploading ? "Uploading…" : "Upload bid submission proof"}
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
                  {d.document_name || "Bid submission proof"}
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

      {!viewOnly ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-2">
          <button
            type="button"
            onClick={saveMain}
            disabled={saving}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save changes
          </button>
          <Link
            href={`${gemCrmBase}/l1-links-direct/${id}?mode=view`}
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            View only
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function InputField({ label, value, onChange, readOnly, type = "text", step, linkHref }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      <input
        type={type}
        step={step}
        readOnly={readOnly}
        value={value}
        onChange={readOnly ? undefined : (e) => onChange(e.target.value)}
        className={`w-full rounded-lg border px-3 py-2 text-sm ${
          readOnly ? "cursor-default border-slate-200 bg-slate-50 text-slate-800" : "border-slate-200"
        }`}
      />
      {linkHref && type === "url" ? (
        <a
          href={linkHref}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-flex items-center gap-1 text-xs text-sky-700 underline"
        >
          Open link <ExternalLink className="h-3 w-3" />
        </a>
      ) : null}
    </div>
  );
}
