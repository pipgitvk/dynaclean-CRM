import Link from "next/link";
import { Pencil } from "lucide-react";
import SbiExpenseEditForm from "@/components/ServiceBeforeInstallation/SbiExpenseEditForm";
import {
  sbiExpenseApprovalDashboardPath,
  sbiExpenseApprovalViewPath,
} from "@/lib/sbiExpenseApprovalPaths";

export default function ServiceBeforeInstallationExpenseEditClient({
  dashboardBase,
  expenseId,
}) {
  const listHref = sbiExpenseApprovalDashboardPath(dashboardBase);
  const viewHref = sbiExpenseApprovalViewPath(dashboardBase, expenseId);

  return (
    <div className="relative min-h-screen w-full bg-gradient-to-b from-violet-50/50 via-white to-slate-50 pb-12 pt-2 sm:pt-3">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-gradient-to-b from-violet-100/40 to-transparent"
        aria-hidden
      />

      <div className="relative z-10 w-full min-w-0 px-1 sm:px-2">
        <Link
          href={viewHref}
          className="mb-4 inline-flex items-center gap-2 rounded-lg px-1 text-sm font-semibold text-violet-700 hover:text-violet-900"
        >
          ← Back to expense view
        </Link>

        <div className="overflow-visible rounded-2xl border border-violet-100/90 bg-white/95 p-4 shadow-[0_20px_50px_-20px_rgba(91,33,182,0.22)] backdrop-blur-sm sm:p-6">
          <header className="mb-6 flex flex-col gap-3 border-b border-violet-100/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <div className="shrink-0 rounded-xl bg-gradient-to-br from-violet-600 to-violet-800 p-2.5 text-white shadow-lg shadow-violet-500/25">
                <Pencil className="h-5 w-5" strokeWidth={2.25} aria-hidden />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
                  Edit Expense #{expenseId}
                </h1>
                <p className="mt-0.5 text-sm text-slate-500">
                  Update fields for this expense mode
                </p>
              </div>
            </div>
            <Link
              href={listHref}
              className="text-sm font-semibold text-violet-700 hover:text-violet-900"
            >
              Dashboard
            </Link>
          </header>

          <SbiExpenseEditForm expenseId={expenseId} successRedirect={viewHref} />
        </div>
      </div>
    </div>
  );
}