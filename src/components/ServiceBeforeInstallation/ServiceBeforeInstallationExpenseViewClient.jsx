import Link from "next/link";
import { ChevronLeft, Eye, Pencil } from "lucide-react";
import FallbackLink from "@/components/attachments/FallbackLink";
import {
  normalizeAttachmentPathParam,
  splitAttachmentList,
} from "@/lib/attachmentPathUtils";
import SbiExpenseDetailsView from "@/components/ServiceBeforeInstallation/SbiExpenseDetailsView";
import {
  sbiExpenseApprovalDashboardPath,
  sbiExpenseApprovalEditPath,
} from "@/lib/sbiExpenseApprovalPaths";

export default function ServiceBeforeInstallationExpenseViewClient({
  dashboardBase,
  expenseId,
  expense,
}) {
  const listHref = sbiExpenseApprovalDashboardPath(dashboardBase);
  const editHref = sbiExpenseApprovalEditPath(dashboardBase, expenseId);
  const attachments = splitAttachmentList(expense.attachments);
  const canEdit =
    expense.approval_status !== "Approved" &&
    expense.approval_status !== "Rejected";

  return (
    <div className="relative min-h-screen w-full bg-gradient-to-b from-violet-50/50 via-white to-slate-50 pb-12 pt-2 sm:pt-3">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-gradient-to-b from-violet-100/40 to-transparent"
        aria-hidden
      />

      <div className="relative z-10 w-full min-w-0 px-1 sm:px-2">
        <Link
          href={listHref}
          className="mb-4 inline-flex items-center gap-2 rounded-lg px-1 text-sm font-semibold text-violet-700 hover:text-violet-900"
        >
          ← Back to Expense Approval Dashboard
        </Link>

        <div className="overflow-hidden rounded-2xl border border-violet-100/90 bg-white/95 p-4 shadow-[0_20px_50px_-20px_rgba(91,33,182,0.22)] backdrop-blur-sm sm:p-6">
          <header className="mb-6 flex flex-col gap-3 border-b border-violet-100/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <div className="shrink-0 rounded-xl bg-gradient-to-br from-violet-600 to-violet-800 p-2.5 text-white shadow-lg shadow-violet-500/25">
                <Eye className="h-5 w-5" strokeWidth={2.25} aria-hidden />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
                  Expense #{expenseId}
                </h1>
                <p className="mt-0.5 text-sm text-slate-500">View expense details</p>
              </div>
            </div>
          </header>

          <SbiExpenseDetailsView expense={expense} />

          <div className="mt-8 border-t border-violet-100/80 pt-6">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">Attachments</h3>
            {attachments.length === 0 ? (
              <p className="text-sm italic text-slate-500">No attachments</p>
            ) : (
              <ul className="ml-4 list-disc space-y-2 text-sm text-violet-700">
                {attachments.map((filePath, index) => {
                  const pathOnly = normalizeAttachmentPathParam(filePath || "");
                  const fileName =
                    (pathOnly.startsWith("http")
                      ? new URL(pathOnly).pathname
                      : pathOnly
                    )
                      .split("/")
                      .pop() || "attachment";
                  return (
                    <li key={index}>
                      <FallbackLink pathOnly={pathOnly} fileName={fileName} />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="mt-10 flex flex-col gap-3 border-t border-violet-100/80 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <Link
              href={listHref}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-6 py-2.5 text-center text-sm font-semibold text-slate-700 transition hover:bg-white"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
              Back
            </Link>
            {canEdit ? (
              <Link
                href={editHref}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700"
              >
                <Pencil className="h-4 w-4" aria-hidden />
                Edit
              </Link>
            ) : (
              <span
                className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 px-6 py-2.5 text-center text-sm font-semibold text-slate-500"
                title="Approved or rejected expenses cannot be edited"
              >
                <Pencil className="h-4 w-4" aria-hidden />
                Edit
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}