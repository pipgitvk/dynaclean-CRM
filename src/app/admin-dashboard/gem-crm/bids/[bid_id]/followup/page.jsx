"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Pencil } from "lucide-react";
import toast from "react-hot-toast";
import { labelCallStatus } from "@/lib/gemSalesL1Links";
import {
  BidOutcomeStatusCell,
  BidPipelineTagCell,
} from "@/components/gem-crm/BidStatusTableCell";
import GemBidFollowupSection from "@/components/gem-crm/GemBidFollowupSection";
import { formatBidNextFollowupDisplay } from "@/lib/gemBidFollowups";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN");
}

export default function GemBidFollowupPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const bidId = params?.bid_id;
  const [loading, setLoading] = useState(true);
  const [row, setRow] = useState(null);

  const supportType = searchParams.get("supportType");
  const backHref =
    searchParams.get("from") === "support" && supportType
      ? `/admin-dashboard/gem-crm/support/${supportType}`
      : "/admin-dashboard/gem-crm/bids";

  const load = useCallback(async () => {
    if (!bidId) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/gem-crm/support/bids/${bidId}/followup`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Not found");
      setRow(json.data);
    } catch (e) {
      toast.error(e.message || "Failed to load");
      setRow(null);
    } finally {
      setLoading(false);
    }
  }, [bidId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-10 w-10 animate-spin text-violet-600" aria-hidden />
      </div>
    );
  }

  if (!row) {
    return (
      <p className="py-16 text-center text-slate-500">Bid not found.</p>
    );
  }

  const d = row.department || {};
  const amount = row.bid_value ?? row.estimated_bid_value;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-1 sm:p-2">
      <button
        type="button"
        onClick={() => router.push(backHref)}
        className="inline-flex items-center gap-1 text-sm font-medium text-violet-700 hover:text-violet-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Bid follow-up</p>
          <h1 className="text-2xl font-bold text-slate-900">{row.display_bid_no}</h1>
          {row.bid_title ? (
            <p className="mt-1 text-sm text-slate-600 line-clamp-2">{row.bid_title}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/admin-dashboard/gem-crm/bids/${bidId}`}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            View bid
          </Link>
          <Link
            href={`/admin-dashboard/gem-crm/bids/${bidId}/edit`}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-800 hover:bg-sky-100"
          >
            <Pencil className="h-4 w-4" />
            Edit bid
          </Link>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Bid summary</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <SummaryField label="Submission / open date" value={formatDate(row.bid_open_date)} />
          <SummaryField label="Bid value" value={amount != null ? formatInr(amount) : "—"} />
          <SummaryField label="Call status" value={row.call_status ? labelCallStatus(row.call_status) : "—"} />
          <SummaryField
            label="Next follow-up"
            value={formatBidNextFollowupDisplay(row.next_followup_date)}
          />
          <div>
            <p className="text-xs font-medium text-slate-500">Status</p>
            <div className="mt-1 flex flex-wrap gap-2">
              <BidOutcomeStatusCell bidStatus={row.bid_status} />
              <BidPipelineTagCell bidStatus={row.bid_status} />
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Department</h2>
        <div className="space-y-1 text-sm text-slate-800">
          {d.customer_id ? (
            <p>
              <Link
                href={`/admin-dashboard/view-customer/${d.customer_id}`}
                className="font-semibold text-violet-700 underline"
              >
                Customer #{d.customer_id}
              </Link>
            </p>
          ) : null}
          {d.company ? (
            <p>
              <span className="text-slate-500">Company: </span>
              {d.company}
            </p>
          ) : null}
          {d.client_name ? (
            <p>
              <span className="text-slate-500">Client: </span>
              {d.client_name}
            </p>
          ) : null}
          {d.contact ? (
            <p>
              <span className="text-slate-500">Contact: </span>
              {d.contact}
            </p>
          ) : null}
          {d.email ? (
            <p className="break-all">
              <span className="text-slate-500">Mail: </span>
              {d.email}
            </p>
          ) : null}
          {!d.company && !d.client_name && !d.contact && !d.email && !d.customer_id ? (
            <p className="text-slate-400">—</p>
          ) : null}
        </div>
      </section>

      <GemBidFollowupSection
        bidId={bidId}
        scheduledNextFollowup={row.next_followup_date}
        onCallStatusSaved={(cs) => setRow((r) => (r ? { ...r, call_status: cs } : r))}
        onNextFollowupSaved={(d) => setRow((r) => (r ? { ...r, next_followup_date: d } : r))}
      />
    </div>
  );
}

function SummaryField({ label, value }) {
  return (
    <div>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-900">{value}</p>
    </div>
  );
}