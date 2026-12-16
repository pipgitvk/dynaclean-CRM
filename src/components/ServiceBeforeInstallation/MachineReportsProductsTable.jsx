"use client";

import { serialReportModelName } from "@/lib/serialReportModelName";

export default function MachineReportsProductsTable({
  products = [],
  entrySerial = "",
  dashboardBase = "admin-dashboard",
}) {
  const entry = String(entrySerial || "").trim().toLowerCase();
  if (!products.length) return null;

  return (
    <div className="mb-4 overflow-hidden rounded-2xl border border-teal-200/90 bg-white shadow-sm">
      <div className="border-b border-teal-100 bg-teal-50/80 px-4 py-3 sm:px-5">
        <h2 className="text-sm font-extrabold uppercase tracking-wide text-teal-900">
          Customer machines ({products.length})
        </h2>
        <p className="mt-0.5 text-xs font-medium text-teal-800/90">
          All registered products for this customer. Highlighted serial opened from Machine
          follow-up.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-[760px] w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-slate-600">
              <th className="px-4 py-3">Serial</th>
              <th className="px-4 py-3">Mobile</th>
              <th className="px-4 py-3">Model</th>
              <th className="px-4 py-3">State</th>
              <th className="px-4 py-3">Invoice</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => {
              const serial = String(p.serial_number || "").trim();
              const isEntry = entry && serial.toLowerCase() === entry;
              const model = serialReportModelName(p.product_name, p.model);
              const mobile =
                String(p.contact || p.site_contact || "").trim() || "—";
              return (
                <tr
                  key={p.id || serial}
                  className={`border-t border-slate-100 ${isEntry ? "bg-teal-50/90" : "hover:bg-slate-50/80"}`}
                >
                  <td className="px-4 py-3 font-mono text-xs font-extrabold text-orange-800">
                    {serial || "—"}
                    {isEntry ? (
                      <span className="ml-2 rounded-md bg-teal-200 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-teal-900">
                        opened
                      </span>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs font-extrabold tabular-nums text-slate-900">
                    {mobile}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-800">
                    {model || "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{p.state || "—"}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{p.invoice_number || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}