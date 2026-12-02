"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import L1CustomerSummaryCard from "@/components/gem-crm/L1CustomerSummaryCard";
import L1LinkProductsTable, { emptyL1ProductLine } from "@/components/gem-crm/L1LinkProductsTable";
import {
  labelCallStatus,
  labelL1Status,
  parseProductLines,
} from "@/lib/gemSalesL1Links";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

export default function SalesL1LinkViewPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id;
  const [loading, setLoading] = useState(true);
  const [row, setRow] = useState(null);
  const [customerPreview, setCustomerPreview] = useState(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/sales/l1-links/${id}`, { credentials: "include" });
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
        followups: data.followups || [],
        documents: data.documents || [],
      });
      setCustomerPreview(
        data.gem_customer_id
          ? {
              gem_customer_id: data.gem_customer_id,
              customer_code: data.gem_customer_code,
              person_name: data.customer_contact_name,
              contact: data.customer_phone,
              company_name: data.customer_company || data.company_name,
            }
          : null,
      );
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

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-10 w-10 animate-spin text-violet-600" />
      </div>
    );
  }

  if (!row) {
    return (
      <div className="p-4">
        <p className="text-slate-600">L1 link not found.</p>
        <button
          type="button"
          onClick={() => router.push("/sales-dashboard/l1-links")}
          className="mt-2 text-violet-700 underline"
        >
          Back to list
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[96rem] space-y-6 p-2 sm:px-4">
      <button
        type="button"
        onClick={() => router.push("/sales-dashboard/l1-links")}
        className="inline-flex items-center gap-1 text-sm font-medium text-violet-700"
      >
        <ArrowLeft className="h-4 w-4" /> L1 links
      </button>

      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">L1 Link ID</p>
        <h1 className="text-2xl font-bold text-slate-900">{row.l1_link_id}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Status: <strong>{labelL1Status(row.status)}</strong> · Value:{" "}
          <strong>{formatInr(row.l1_order_value)}</strong>
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <L1CustomerSummaryCard
          customer={customerPreview}
          companyName={row.company_name || row.customer_company}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <ReadOnlyField label="Created date" value={row.created_date || "—"} />
          <ReadOnlyField label="Sales executive" value={row.sales_executive || "—"} />
          <ReadOnlyField label="GEM executive" value={row.gem_executive || "—"} />
          <ReadOnlyField label="Order value (L1)" value={formatInr(row.l1_order_value)} />
          <ReadOnlyField label="Call status" value={labelCallStatus(row.call_status)} />
          <div className="sm:col-span-2">
            <ReadOnlyField label="L1 link URL" value={row.l1_link_url || "—"} />
            {row.l1_link_url ? (
              <a
                href={row.l1_link_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-sm text-violet-700 underline"
              >
                Open GEM link <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
          </div>
          <div className="sm:col-span-2">
            <ReadOnlyField label="Last follow-up note" value={row.last_followup_note || "—"} multiline />
          </div>
        </div>

        <L1LinkProductsTable
          items={row.product_lines}
          readOnly
          setItems={() => {}}
        />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Follow-up history</h2>
        <ul className="space-y-3">
          {(row.followups || []).length === 0 ? (
            <li className="text-sm text-slate-500">No history yet.</li>
          ) : (
            row.followups.map((f) => (
              <li key={f.followup_id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm">
                <p className="text-slate-800">{f.note}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {labelCallStatus(f.call_status)} · {f.created_by || "—"} ·{" "}
                  {f.created_at ? new Date(f.created_at).toLocaleString("en-IN") : "—"}
                </p>
              </li>
            ))
          )}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Documents</h2>
        <ul className="space-y-2">
          {(row.documents || []).length === 0 ? (
            <li className="text-sm text-slate-500">No documents.</li>
          ) : (
            row.documents.map((d) => (
              <li key={d.document_id}>
                <a
                  href={d.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-violet-700 underline"
                >
                  {d.document_name || "Document"}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}

function ReadOnlyField({ label, value, multiline }) {
  return (
    <div>
      <p className="mb-1 text-sm font-medium text-slate-700">{label}</p>
      {multiline ? (
        <p className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
          {value}
        </p>
      ) : (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
          {value}
        </p>
      )}
    </div>
  );
}