"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Copy,
  History,
  Layers,
  Loader2,
  MessageSquare,
  Search,
  Upload,
} from "lucide-react";
import toast from "react-hot-toast";
import { BidPipelineTagCell } from "@/components/gem-crm/BidStatusTableCell";
import BidFollowupHistoryModal from "@/components/gem-crm/BidFollowupHistoryModal";
import GemBidFollowupModal from "@/components/gem-crm/GemBidFollowupModal";
import GemBidDocumentsModal from "@/components/gem-crm/GemBidDocumentsModal";
import GemCustomerBidsModal from "@/components/gem-crm/GemCustomerBidsModal";
import { bidDocumentCount } from "@/lib/bidDocuments";
import { supportBidQueryString } from "@/lib/gemSupportBidNav";

const BID_SUBMIT_FILTER = "order_confirmed";
const supportReturnQs = supportBidQueryString("submissions");

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN");
}

function createdByLabel(row) {
  const name = String(row?.created_by_name ?? "").trim();
  if (name) return name;
  if (row?.created_by != null && String(row.created_by).trim() !== "") {
    return `Employee #${row.created_by}`;
  }
  return "—";
}

function CreatedByDateCell({ row }) {
  return (
    <div className="min-w-[7.5rem] text-sm leading-snug">
      <div className="font-semibold text-slate-800">{createdByLabel(row)}</div>
      <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
        <Calendar className="h-3 w-3 shrink-0 text-slate-400" aria-hidden />
        {formatDate(row.created_date || row.created_at)}
      </div>
    </div>
  );
}

function DepartmentDetail({ label, value, mail }) {
  if (!value) return null;
  return (
    <p className="text-slate-700">
      <span className="font-medium text-slate-500">{label}: </span>
      <span className={mail ? "break-all text-slate-900" : "text-slate-900"}>{value}</span>
    </p>
  );
}

function DepartmentCell({ row }) {
  const customerId =
    row.customer_id != null && String(row.customer_id).trim() !== ""
      ? String(row.customer_id).trim()
      : null;
  const company =
    row.dept_company?.trim() || row.customer_company?.trim() || row.item_category?.trim() || null;
  const client = row.dept_client_name?.trim() || row.customer_contact_name?.trim() || null;
  const designation = row.dept_designation?.trim() || null;
  const phone = row.dept_contact?.trim() || row.customer_phone?.trim() || null;
  const email = row.dept_email?.trim() || row.customer_email?.trim() || null;
  if (!customerId && !company && !client && !designation && !phone && !email) {
    return <span className="text-slate-400">—</span>;
  }
  return (
    <div className="min-w-[11rem] max-w-sm space-y-0.5 text-xs leading-snug">
      <DepartmentDetail label="Customer ID" value={customerId ? `#${customerId}` : null} />
      <DepartmentDetail label="Company" value={company} />
      <DepartmentDetail label="Client" value={client} />
      <DepartmentDetail label="Designation" value={designation} />
      <DepartmentDetail label="Contact" value={phone} />
      <DepartmentDetail label="Mail" value={email} mail />
    </div>
  );
}

function ModelStateCell({ row }) {
  const title = row.bid_title?.trim() || null;
  const model = row.model_id?.trim() || null;
  const state = row.customer_state?.trim() || null;
  const primary = title || model;
  if (!primary && !state) return <span className="text-slate-400">—</span>;
  return (
    <div className="max-w-xs text-xs leading-snug">
      {primary ? (
        <p className="line-clamp-2 font-medium text-slate-900" title={primary}>
          {primary}
        </p>
      ) : null}
      {state ? <p className="text-slate-600">{state}</p> : null}
    </div>
  );
}

function CopyButton({ value }) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Copied");
    } catch {
      toast.error("Copy failed");
    }
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      title="Copy"
    >
      <Copy className="h-3.5 w-3.5" />
    </button>
  );
}

function supportBidRemarkText(row) {
  const followupNote = String(row?.last_followup?.note ?? "").trim();
  if (followupNote) return followupNote;
  return String(row?.remarks ?? "").trim();
}

function rowCustomerKey(row) {
  const company =
    String(row?.dept_company || "").trim() || String(row?.customer_company || "").trim();
  const contact =
    String(row?.dept_contact || "").trim() || String(row?.customer_phone || "").trim();
  return { company, contact };
}

function SupportActionIcon({ label, onClick, className, children, badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-500 shadow-sm transition hover:shadow ${className}`}
    >
      {children}
      {badge}
    </button>
  );
}

function SupportBidActions({
  row,
  docCount,
  bidCount = 1,
  onFollowup,
  onDocuments,
  onHistory,
  onCustomerBids,
}) {
  const { company, contact } = rowCustomerKey(row);
  const canShowCustomerBids =
    Boolean(onCustomerBids) && Boolean(company || contact);
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50/90 p-1 shadow-sm">
      {canShowCustomerBids ? (
        <>
          <SupportActionIcon
            onClick={() => onCustomerBids(row)}
            label={`All bids of this customer (${bidCount})`}
            className="text-sky-600 hover:border-sky-200 hover:bg-sky-50"
            badge={
              bidCount > 1 ? (
                <span className="absolute -right-1 -top-1 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-sky-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                  {bidCount > 9 ? "9+" : bidCount}
                </span>
              ) : null
            }
          >
            <Layers className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
          </SupportActionIcon>
          <span className="h-5 w-px shrink-0 bg-slate-200" aria-hidden />
        </>
      ) : null}
      <SupportActionIcon
        onClick={() => onDocuments(row)}
        label="Documents"
        className="text-violet-600 hover:border-violet-200 hover:bg-violet-50"
        badge={
          docCount > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
              {docCount > 9 ? "9+" : docCount}
            </span>
          ) : null
        }
      >
        <Upload className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
      </SupportActionIcon>
      <span className="h-5 w-px shrink-0 bg-slate-200" aria-hidden />
      <SupportActionIcon
        onClick={() => onFollowup(row.bid_id)}
        label="Follow-up"
        className="text-emerald-600 hover:border-emerald-200 hover:bg-emerald-50"
      >
        <MessageSquare className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
      </SupportActionIcon>
      <SupportActionIcon
        onClick={() => onHistory(row)}
        label="Follow-up history"
        className="text-amber-700 hover:border-amber-200 hover:bg-amber-50"
      >
        <History className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
      </SupportActionIcon>
    </div>
  );
}

export default function GemPaymentFollowupBidsPanel({ gemCrmBase }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 0,
  });
  const [historyRow, setHistoryRow] = useState(null);
  const [documentsRow, setDocumentsRow] = useState(null);
  const [customerBidsTarget, setCustomerBidsTarget] = useState(null);
  const [followupBidId, setFollowupBidId] = useState(null);

  const fetchRows = useCallback(async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams({
        type: "submitted",
        page: String(pagination.page),
        limit: String(pagination.limit),
        bidSubmitStatus: BID_SUBMIT_FILTER,
        ...(appliedSearch && { search: appliedSearch }),
      });
      const res = await fetch(`/api/gem-crm/support/bids?${qs}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load");
      setRows(json.data || []);
      setPagination((p) => ({ ...p, ...json.pagination }));
    } catch (e) {
      toast.error(e.message || "Failed to load bids");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, appliedSearch]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  useEffect(() => {
    setPagination((p) => ({ ...p, page: 1 }));
  }, [appliedSearch]);

  const openCustomerBids = useCallback((row) => {
    const { company, contact } = rowCustomerKey(row);
    if (!company && !contact) {
      toast.error("No customer company or contact to group by");
      return;
    }
    setCustomerBidsTarget({ company, contact });
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Bids Payment followup</h2>
        <p className="mt-1 text-sm text-slate-600">
          Bids with submit status <strong>Order confirmed</strong> only.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search bid no., customer, company…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                setAppliedSearch(search.trim());
              }
            }}
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </div>
        <button
          type="button"
          onClick={() => setAppliedSearch(search.trim())}
          className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Search
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-10 w-10 animate-spin text-indigo-600" aria-hidden />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-slate-500">No order-confirmed bids found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-indigo-50/60">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Created by / date
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Customer ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Bid Number
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Department
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Product
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-slate-600">
                    Bid Value
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Remark
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-slate-600">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const docCount = bidDocumentCount(row);
                  const bidNumber =
                    row.bid_number?.trim() || row.gem_bid_no?.trim() || `#${row.bid_id}`;
                  return (
                    <tr key={row.bid_id} className="hover:bg-indigo-50/30">
                      <td className="px-4 py-3 align-top">
                        <CreatedByDateCell row={row} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {row.gem_customer_id != null &&
                        String(row.gem_customer_id).trim() !== "" ? (
                          <span className="font-semibold text-indigo-700">
                            GEM-{String(row.gem_customer_id).padStart(3, "0")}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="min-w-[10rem] px-4 py-3">
                        <div className="flex items-center gap-1">
                          <Link
                            href={`${gemCrmBase}/bids/${row.bid_id}${supportReturnQs}`}
                            className="font-medium text-indigo-700 hover:underline"
                          >
                            {bidNumber}
                          </Link>
                          <CopyButton value={bidNumber} />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <DepartmentCell row={row} />
                      </td>
                      <td className="px-4 py-3">
                        <ModelStateCell row={row} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                        {formatInr(
                          row.total_bid_amount ?? row.bid_value ?? row.estimated_bid_value,
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <BidPipelineTagCell
                          bidStatus={row.bid_status}
                          bidSubmitStatus={row.bid_submit_status}
                        />
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <span className="line-clamp-2 text-sm">
                          {supportBidRemarkText(row) || "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <SupportBidActions
                          row={row}
                          docCount={docCount}
                          bidCount={Number(row.customer_bid_count) || 1}
                          onFollowup={setFollowupBidId}
                          onDocuments={setDocumentsRow}
                          onHistory={setHistoryRow}
                          onCustomerBids={openCustomerBids}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between gap-4 text-sm text-slate-600">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} bids)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
              className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
              className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 disabled:opacity-40"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {historyRow ? (
        <BidFollowupHistoryModal row={historyRow} onClose={() => setHistoryRow(null)} />
      ) : null}
      {documentsRow ? (
        <GemBidDocumentsModal
          bid={documentsRow}
          onClose={() => setDocumentsRow(null)}
          onBidUpdated={(updated) => {
            setDocumentsRow(updated);
            setRows((prev) =>
              prev.map((r) => (r.bid_id === updated.bid_id ? { ...r, ...updated } : r)),
            );
          }}
        />
      ) : null}
      {customerBidsTarget ? (
        <GemCustomerBidsModal
          company={customerBidsTarget.company}
          contact={customerBidsTarget.contact}
          type="submitted"
          onClose={() => setCustomerBidsTarget(null)}
        />
      ) : null}
      {followupBidId ? (
        <GemBidFollowupModal
          bidId={followupBidId}
          onClose={() => setFollowupBidId(null)}
          onSaved={fetchRows}
        />
      ) : null}
    </div>
  );
}