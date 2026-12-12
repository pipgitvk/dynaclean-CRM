"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, usePathname } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import { ArrowLeft, ExternalLink, Loader2, Save, Upload } from "lucide-react";
import toast from "react-hot-toast";
import {
  DISPATCH_STATUSES,
  labelDispatchStatus,
  labelPaymentCallStatus,
  labelPaymentSource,
  labelPaymentStatus,
  PAYMENT_CALL_STATUSES,
  PAYMENT_STATUSES,
} from "@/lib/gemPaymentFollowups";
import { formatProductModelsDisplay } from "@/lib/gemSalesL1Links";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

export default function GemPaymentFollowupDetailPage() {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const gemCrmBase = getGemCrmBasePath(pathname);
  const source = params?.source;
  const id = params?.id;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [row, setRow] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [followups, setFollowups] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [followupNote, setFollowupNote] = useState("");
  const [followupCall, setFollowupCall] = useState("");
  const [followupSaving, setFollowupSaving] = useState(false);

  const load = useCallback(async () => {
    if (!source || !id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/gem-crm/support/payment-followups/${source}/${id}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Not found");
      setRow(json.data);
      setDocuments(json.data.documents || []);
      setFollowups(json.data.followups || []);
    } catch (e) {
      toast.error(e.message || "Failed to load");
      setRow(null);
    } finally {
      setLoading(false);
    }
  }, [source, id]);

  useEffect(() => {
    load();
  }, [load]);

  const updateField = (name, value) => {
    setRow((r) => (r ? { ...r, [name]: value } : r));
  };

  const saveMain = async () => {
    if (!row) return;
    try {
      setSaving(true);
      const res = await fetch(`/api/gem-crm/support/payment-followups/${source}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          po_number: row.po_number,
          payment_status: row.payment_status,
          dispatch_status: row.dispatch_status,
          call_status: row.call_status || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Save failed");
      setRow((r) => (r ? { ...r, ...json.data } : r));
      toast.success("Saved");
    } catch (e) {
      toast.error(e.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const saveFollowup = async () => {
    const note = followupNote.trim();
    if (!note) {
      toast.error("Follow-up note is required");
      return;
    }
    try {
      setFollowupSaving(true);
      const res = await fetch(
        `/api/gem-crm/support/payment-followups/${source}/${id}/followups`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            note,
            call_status: followupCall || null,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to save follow-up");
      setFollowups(json.data || []);
      setFollowupNote("");
      setFollowupCall("");
      if (followupCall) {
        setRow((r) => (r ? { ...r, call_status: followupCall } : r));
      }
      toast.success("Follow-up saved");
    } catch (e) {
      toast.error(e.message || "Failed to save follow-up");
    } finally {
      setFollowupSaving(false);
    }
  };

  const onUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const fd = new FormData();
      fd.append("file", file);
      fd.append("document_name", "Supporting Document — order proof");
      const res = await fetch(
        `/api/gem-crm/support/payment-followups/${source}/${id}/documents`,
        { method: "POST", body: fd },
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Upload failed");
      setDocuments(json.data || []);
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
      <div className="flex justify-center py-20">
        <Loader2 className="h-10 w-10 animate-spin text-emerald-600" aria-hidden />
      </div>
    );
  }

  if (!row) {
    return (
      <p className="py-16 text-center text-slate-500">
        Not found. Only won Sales L1 (Converted) or Direct L1 (Won) appear here.
      </p>
    );
  }

  const d = row.department || {};

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-1 sm:p-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => router.push(`${gemCrmBase}/payment-followups`)}
            className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-violet-700 hover:text-violet-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            GEM payment follow-up
          </button>
          <h1 className="text-2xl font-bold text-slate-900">Payment follow-up — {row.link_code}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Source: <strong>{labelPaymentSource(row.source_type)}</strong> · Track payment &amp;
            dispatch for this GEM order.
          </p>
        </div>
        <button
          type="button"
          onClick={saveMain}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Order details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <ReadField label="GEM Order ID">
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
              {row.gem_order_id?.trim() ? row.gem_order_id : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              From linked Sales / Direct L1 record — edit on the L1 page and save there.
            </p>
          </ReadField>
          <ReadField label="PO Number">
            <input
              value={row.po_number || ""}
              onChange={(e) => updateField("po_number", e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </ReadField>
          <ReadField label="Order date">
            <p className="text-sm text-slate-800">
              {row.order_date ? new Date(row.order_date).toLocaleDateString("en-IN") : "—"}
            </p>
          </ReadField>
          <ReadField label="Order value">
            <p className="text-sm font-semibold text-slate-900">{formatInr(row.order_value)}</p>
          </ReadField>
          <ReadField label="Product model">
            <p className="text-sm text-slate-800">
              {formatProductModelsDisplay(row.product_model)}
            </p>
          </ReadField>
          <ReadField label="L1 reference">
            <p className="font-mono text-xs text-slate-700">{row.link_code}</p>
          </ReadField>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Department</h2>
        <div className="space-y-2 text-sm text-slate-800">
          {row.customer_id ? (
            <p>
              <Link
                href={`/admin-dashboard/view-customer/${row.customer_id}`}
                className="font-semibold text-violet-700 hover:underline"
              >
                Customer #{row.customer_id}
              </Link>
            </p>
          ) : null}
          {d.company ? (
            <p>
              <span className="font-medium text-slate-500">Company: </span>
              {d.company}
            </p>
          ) : null}
          {d.client_name ? (
            <p>
              <span className="font-medium text-slate-500">Client: </span>
              {d.client_name}
            </p>
          ) : null}
          {d.contact ? (
            <p>
              <span className="font-medium text-slate-500">Contact: </span>
              {d.contact}
            </p>
          ) : null}
          {d.email ? (
            <p className="break-all">
              <span className="font-medium text-slate-500">Mail ID: </span>
              {d.email}
            </p>
          ) : null}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Payment &amp; dispatch</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <ReadField label="Payment status">
            <select
              value={row.payment_status || "pending"}
              onChange={(e) => updateField("payment_status", e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {labelPaymentStatus(s)}
                </option>
              ))}
            </select>
          </ReadField>
          <ReadField label="Dispatch status">
            <select
              value={row.dispatch_status || "pending"}
              onChange={(e) => updateField("dispatch_status", e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {DISPATCH_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {labelDispatchStatus(s)}
                </option>
              ))}
            </select>
          </ReadField>
          <ReadField label="Call status">
            <select
              value={row.call_status || ""}
              onChange={(e) => updateField("call_status", e.target.value || null)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">—</option>
              {PAYMENT_CALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {labelPaymentCallStatus(s)}
                </option>
              ))}
            </select>
          </ReadField>
        </div>
      </section>

      <section id="followups" className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-1 text-lg font-semibold text-slate-900">Follow-up</h2>
        <p className="mb-4 text-sm text-slate-500">Add a note — it appears in history below.</p>
        <div className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/80 p-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Note</label>
            <textarea
              value={followupNote}
              onChange={(e) => setFollowupNote(e.target.value)}
              rows={3}
              placeholder="Payment reminder, PO status, dispatch update…"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[10rem]">
              <label className="mb-1 block text-sm font-medium text-slate-700">Call type (optional)</label>
              <select
                value={followupCall}
                onChange={(e) => setFollowupCall(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">—</option>
                {PAYMENT_CALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {labelPaymentCallStatus(s)}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={saveFollowup}
              disabled={followupSaving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {followupSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save follow-up
            </button>
          </div>
        </div>

        <h3 className="mb-3 mt-6 text-base font-semibold text-slate-900">Follow-up history</h3>
        <ul className="space-y-3">
          {followups.length === 0 ? (
            <li className="text-sm text-slate-500">No history yet.</li>
          ) : (
            followups.map((f) => (
              <li
                key={f.followup_id}
                className="rounded-lg border border-slate-100 bg-white p-3 text-sm shadow-sm"
              >
                <p className="whitespace-pre-wrap text-slate-800">{f.note}</p>
                <p className="mt-2 text-xs text-slate-500">
                  {labelPaymentCallStatus(f.call_status)} · {f.created_by || "—"} ·{" "}
                  {f.created_at ? new Date(f.created_at).toLocaleString("en-IN") : "—"}
                </p>
              </li>
            ))
          )}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-2 text-lg font-semibold text-slate-900">Documents</h2>
        <p className="mb-4 text-sm text-slate-500">Supporting Document — order proof</p>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 hover:bg-emerald-100">
          <Upload className="h-4 w-4" aria-hidden />
          {uploading ? "Uploading…" : "Upload order proof"}
          <input type="file" className="hidden" onChange={onUpload} disabled={uploading} />
        </label>
        <ul className="mt-4 space-y-2">
          {documents.length === 0 ? (
            <li className="text-sm text-slate-500">No documents.</li>
          ) : (
            documents.map((doc) => (
              <li key={doc.document_id}>
                <a
                  href={doc.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-sky-700 underline"
                >
                  {doc.document_name || "Order proof"}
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

function ReadField({ label, children }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      {children}
    </div>
  );
}