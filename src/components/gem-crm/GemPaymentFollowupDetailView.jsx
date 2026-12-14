"use client";

import Link from "next/link";
import { jakartaSans } from "@/lib/plusJakartaSans";
import {
  ArrowLeft,
  Building2,
  ExternalLink,
  FileText,
  Loader2,
  Trash2,
  Upload,
  Wallet,
} from "lucide-react";
import GemPaymentFollowupModeFields from "@/components/gem-crm/GemPaymentFollowupModeFields";
import GemPaymentFollowupStatusFields from "@/components/gem-crm/GemPaymentFollowupStatusFields";
import {
  GEM_PAYMENT_PROOF_ACCEPT,
  GEM_PAYMENT_PROOF_MAX_MB,
  gemPaymentProofOpenHref,
} from "@/lib/gemPaymentProofUi";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function fmtDate(v) {
  if (!v) return "—";
  return new Date(v).toLocaleDateString("en-IN");
}

function SectionCard({ tone = "white", children, className = "", id }) {
  const styles = {
    white: {
      shell: "border-slate-200/80 bg-white",
      bar: "bg-slate-400/90",
    },
    violet: {
      shell: "border-violet-200/60 bg-gradient-to-br from-violet-50/40 via-white to-white",
      bar: "bg-violet-500/85",
    },
    blue: {
      shell: "border-blue-200/60 bg-gradient-to-br from-blue-50/35 via-white to-white",
      bar: "bg-blue-500/85",
    },
    emerald: {
      shell: "border-emerald-200/70 bg-gradient-to-br from-emerald-50/50 via-white to-white",
      bar: "bg-emerald-500/85",
    },
    rose: {
      shell: "border-rose-200/60 bg-gradient-to-br from-rose-50/40 via-white to-white",
      bar: "bg-rose-500/85",
    },
  };
  const s = styles[tone] || styles.white;
  return (
    <section
      id={id}
      className={`overflow-hidden rounded-2xl border shadow-sm shadow-slate-200/40 ${s.shell} ${className}`}
    >
      <div className={`h-1 w-full ${s.bar}`} aria-hidden />
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

function SectionTitle({ icon: Icon, iconClass, children, iconRound }) {
  return (
    <h2 className="mb-5 flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900">
      {Icon ? (
        <span
          className={`inline-flex h-9 w-9 items-center justify-center ${iconRound ? "rounded-full" : "rounded-xl"} ${iconClass}`}
        >
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      ) : null}
      {children}
    </h2>
  );
}

function FieldLabel({ children }) {
  return <p className="mb-1.5 text-sm font-normal text-slate-400">{children}</p>;
}

function StatBox({ label, children, valueClassName = "" }) {
  return (
    <div className="rounded-xl border border-sky-200/90 bg-sky-50/95 px-4 py-3.5">
      <p className="text-sm font-normal text-slate-400">{label}</p>
      <div
        className={`mt-1 text-[15px] font-bold leading-snug text-slate-900 sm:text-base ${valueClassName}`}
      >
        {children}
      </div>
    </div>
  );
}

function HighlightInput({ children }) {
  return (
    <div className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2.5 text-[15px] font-bold leading-snug text-amber-950 sm:text-base">
      {children}
    </div>
  );
}

const orderFieldClass =
  "w-full rounded-xl border border-slate-200/90 bg-violet-50/70 px-3 py-2.5 text-sm font-medium text-slate-600";

export default function GemPaymentFollowupDetailView({
  backLabel,
  onBack,
  heroTitle,
  sourceBadge,
  heroSubtitle,
  customerId,
  department = {},
  orderVariant = "l1",
  row,
  updateField,
  followupCallType,
  onFollowupCallTypeChange,
  followupNote,
  onFollowupNoteChange,
  followupNextDate,
  onFollowupNextDateChange,
  onSaveFollowup,
  followupSaving,
  documents = [],
  uploading,
  onUpload,
  onDeleteDocument,
  deletingDocumentId = null,
}) {
  const d = department;
  const modelName = row?.model_name || row?.product_model || "—";
  const quantity = row?.quantity ?? "—";

  return (
    <div
      className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] mx-auto w-full max-w-6xl space-y-5 pb-10`}
    >
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-sm font-semibold text-blue-800 hover:text-blue-950"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {backLabel}
      </button>

      <div className="overflow-hidden rounded-2xl bg-gradient-to-r from-blue-800 via-cyan-500 to-emerald-500 p-[1px] shadow-lg shadow-blue-800/20">
        <div className="rounded-2xl bg-gradient-to-r from-blue-800/95 via-cyan-500/95 to-emerald-500/95 px-5 py-5 text-white sm:px-6 sm:py-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{heroTitle}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {sourceBadge ? (
                  <span className="rounded-full bg-white/20 px-3 py-0.5 text-xs font-bold uppercase tracking-wide backdrop-blur-sm">
                    {sourceBadge}
                  </span>
                ) : null}
              </div>
              {heroSubtitle ? (
                <p className="mt-2 max-w-xl text-sm text-white/90">{heroSubtitle}</p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <SectionCard tone="violet">
        <SectionTitle icon={Building2} iconClass="bg-violet-100 text-violet-700">
          Department
        </SectionTitle>
        {customerId ? (
          <Link
            href={`/admin-dashboard/view-customer/${customerId}`}
            className="mb-5 inline-flex rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 px-4 py-1.5 text-sm font-semibold text-white shadow-md shadow-violet-500/25 transition hover:brightness-105"
          >
            Customer #{customerId}
          </Link>
        ) : null}
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          <Post variant="department" label="Company" value={d.company} />
          <Post variant="department" label="Client" value={d.client_name} />
          <Post variant="department" label="Contact" value={d.contact} />
          <Post variant="department" label="Mail ID" value={d.email} breakAll />
        </div>
      </SectionCard>

      <SectionCard tone="blue">
        <SectionTitle icon={FileText} iconClass="bg-violet-100 text-violet-700">
          Order details
        </SectionTitle>
        <div className="grid gap-x-4 gap-y-5 lg:grid-cols-12">
          {orderVariant === "bid" ? (
            <Scan className="lg:col-span-4">
              <FieldLabel>Bid number</FieldLabel>
              <p className={`font-mono ${orderFieldClass}`}>
                {row?.bid_number?.trim() || "—"}
              </p>
            </Scan>
          ) : null}
          <Scan className={orderVariant === "bid" ? "lg:col-span-5" : "lg:col-span-5"}>
            <FieldLabel>Order ID</FieldLabel>
            {orderVariant === "bid" ? (
              <input
                readOnly
                value={row?.order_id?.trim() || "—"}
                className={`${orderFieldClass} bg-slate-50/90`}
              />
            ) : (
              <input
                readOnly
                value={row?.order_id?.trim() || "—"}
                className={`${orderFieldClass} bg-slate-50/90`}
              />
            )}
            <p className="mt-1.5 text-xs font-normal text-slate-400">
              {orderVariant === "l1"
                ? "From won L1 follow-up (New Order). Not editable here."
                : "From bid follow-up when status is Order confirmed. Not editable here."}
            </p>
          </Scan>
          <Scan className="lg:col-span-5">
            <FieldLabel>Model name</FieldLabel>
            <HighlightInput>{modelName}</HighlightInput>
          </Scan>
          <Scan className="lg:col-span-2">
            <FieldLabel>Quantity</FieldLabel>
            <HighlightInput>{quantity}</HighlightInput>
          </Scan>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatBox label="Order date">{fmtDate(row?.order_date)}</StatBox>
          <StatBox label="Order value" valueClassName="!text-xl !font-bold tracking-tight text-emerald-600">
            {formatInr(row?.order_value)}
          </StatBox>
          <StatBox label="Amount paid" valueClassName="!text-xl !font-bold tracking-tight text-emerald-700">
            {(orderVariant === "l1" || orderVariant === "bid") && !row?.payment_from_neworder
              ? "—"
              : row?.payment_received_amount != null && Number(row.payment_received_amount) > 0
                ? formatInr(row.payment_received_amount)
                : "—"}
          </StatBox>
          <StatBox label={orderVariant === "bid" ? "Bid reference" : "L1 reference"}>
            <span className="font-mono">{row?.link_code || "—"}</span>
          </StatBox>
        </div>

      </SectionCard>

      <SectionCard tone="emerald" className="scroll-mt-24" id="followups">
        <SectionTitle
          icon={Wallet}
          iconClass="bg-emerald-100 text-emerald-600"
          iconRound
        >
          Payment followed
        </SectionTitle>
        <GemPaymentFollowupStatusFields
          row={row}
          updateField={updateField}
          variant="mockup"
          orderValue={Number(row?.order_value) || 0}
          autoPaymentFromNeworder={orderVariant === "l1" || orderVariant === "bid"}
        />
        <GemPaymentFollowupModeFields
          callType={followupCallType}
          onCallTypeChange={onFollowupCallTypeChange}
          note={followupNote}
          onNoteChange={onFollowupNoteChange}
          nextFollowupDate={followupNextDate}
          onNextFollowupDateChange={onFollowupNextDateChange}
          onSave={onSaveFollowup}
          saving={followupSaving}
          variant="mockup"
        />
      </SectionCard>

      <SectionCard tone="rose">
        <SectionTitle icon={FileText} iconClass="bg-rose-100 text-rose-600">
          Documents
        </SectionTitle>
        <p className="mb-3 text-sm font-medium text-slate-600">
          Upload payment proof or any related file — PNG, PDF, JPG/JPEG (max {GEM_PAYMENT_PROOF_MAX_MB}{" "}
          MB each). Files are stored on Cloudinary.
        </p>
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-300/90 bg-emerald-50/40 px-4 py-10 text-center transition hover:bg-emerald-50/70">
          <Upload className="h-6 w-6 text-emerald-600" aria-hidden />
          <span className="text-sm font-semibold text-emerald-800">
            {uploading ? "Uploading…" : "Choose file (PNG, PDF, JPEG)"}
          </span>
          <input
            type="file"
            className="hidden"
            accept={GEM_PAYMENT_PROOF_ACCEPT}
            onChange={onUpload}
            disabled={uploading}
          />
        </label>
        <ul className="mt-4 space-y-2">
          {documents.length === 0 ? (
            <li className="text-center text-sm text-slate-400">No documents yet.</li>
          ) : (
            documents.map((doc) => (
              <li
                key={doc.document_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2"
              >
                <a
                  href={gemPaymentProofOpenHref(doc.file_url, doc.document_name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-w-0 items-center gap-1 text-sm font-medium text-sky-700 hover:underline"
                >
                  <span className="truncate">{doc.document_name || "Payment proof"}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
                {onDeleteDocument ? (
                  <button
                    type="button"
                    onClick={() => onDeleteDocument(doc.document_id)}
                    disabled={deletingDocumentId === doc.document_id || uploading}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                    title="Remove document"
                  >
                    {deletingDocumentId === doc.document_id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    )}
                    Remove
                  </button>
                ) : null}
              </li>
            ))
          )}
        </ul>
      </SectionCard>
    </div>
  );
}

function Scan({ children, className = "" }) {
  return <div className={className}>{children}</div>;
}

function Post({ label, value, breakAll, variant }) {
  const department = variant === "department";
  return (
    <div>
      <p
        className={
          department
            ? "text-sm font-normal text-slate-400"
            : "text-xs font-bold uppercase tracking-wide text-slate-500"
        }
      >
        {label}
      </p>
      <p
        className={`leading-snug text-slate-900 ${
          department
            ? "mt-1 text-[15px] font-bold sm:text-base"
            : "mt-1.5 text-sm font-semibold"
        } ${breakAll ? "break-all" : ""}`}
      >
        {value?.trim() ? value : "—"}
      </p>
    </div>
  );
}
