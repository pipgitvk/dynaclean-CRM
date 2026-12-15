import Link from "next/link";
import { notFound } from "next/navigation";
import { getDbConnection } from "@/lib/db";
import { ensureProspectsTable } from "@/lib/ensureProspectsTable";
import { getSessionPayload } from "@/lib/auth";
import {
  canAccessProspectsRole,
  isProspectsAdminRole,
} from "@/lib/prospectAccess";
import EditProspectFormClient from "./EditProspectFormClient";
import { enrichProspectRowsWithPaymentStatus } from "@/lib/orderPaymentTarget";
import { commitmentValueToYmd } from "@/lib/orderPaymentTarget";
import { parseFieldsHistory } from "@/lib/prospectLifecycle";

export const dynamic = "force-dynamic";

const errorMessages = {
  unauthorized: "You are not allowed to edit this prospect.",
  forbidden: "You can only edit prospects you created.",
  commitment_past:
    "Commitment date cannot be before today (India time). Pick today or a future date.",
};

const inputClass =
  "h-11 w-full rounded-[10px] border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-300 focus:ring-2 focus:ring-slate-200/90";

export default async function EditProspectPage({ params, searchParams }) {
  const payload = await getSessionPayload();
  if (!payload || !canAccessProspectsRole(payload.role)) {
    return (
      <div className="mx-auto max-w-lg rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">
        Unauthorized. Only allowed roles can edit prospects.
      </div>
    );
  }

  const { id } = await params;
  const idNum = parseInt(String(id ?? "").trim(), 10);
  if (!Number.isFinite(idNum) || idNum < 1) notFound();

  await ensureProspectsTable();
  const conn = await getDbConnection();
  const [data] = await conn.execute(
    `SELECT id, customer_id, quote_number, order_id, model, qty, amount, commitment_date,
            commitment_history, fields_history, lifecycle_status, notes, created_by, finalized_at
     FROM prospects WHERE id = ?`,
    [idNum],
  );
  const raw = data?.[0];
  if (!raw) notFound();

  const admin = isProspectsAdminRole(payload.role);
  const user = String(payload.username ?? "").trim();
  if (!admin) {
    if (!user || !raw.created_by || String(raw.created_by) !== user) {
      notFound();
    }
  }

  const [enriched] = await enrichProspectRowsWithPaymentStatus(conn, [raw]);

  const resolved = await searchParams;
  const errKey = resolved?.error ? String(resolved.error) : "";
  const errorText = errorMessages[errKey] || null;

  const serializableRow = {
    customer_id: raw.customer_id,
    model: raw.model,
    qty: raw.qty,
    amount: raw.amount != null ? String(raw.amount) : "0",
    commitment_date: commitmentValueToYmd(raw.commitment_date),
    lifecycle_status: enriched?.lifecycle_status ?? raw.lifecycle_status,
    commitment_dates: enriched?.commitment_dates ?? [],
    notes: raw.notes != null ? String(raw.notes) : "",
  };

  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-200 dark:bg-white">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold text-slate-900">Edit prospect</h1>
        <Link
          href="/sales-dashboard/prospects"
          className="text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          ← Back
        </Link>
      </div>

      {errorText ? (
        <div className="mb-4 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {errorText}
        </div>
      ) : null}

      <EditProspectFormClient
        prospectId={idNum}
        row={serializableRow}
        inputClass={inputClass}
        hasOrder={Boolean(enriched?.has_order)}
        fieldsHistory={parseFieldsHistory(raw.fields_history)}
      />
    </div>
  );
}