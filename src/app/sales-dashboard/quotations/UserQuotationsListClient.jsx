"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, TrendingUp } from "lucide-react";
import QuotationViewModal from "@/components/Quotation/QuotationViewModal";

function getAddProspectHref(q) {
  const qn = encodeURIComponent(q.quote_number);
  if (q.customer_id) {
    return `/sales-dashboard/prospects/new?customers=${encodeURIComponent(q.customer_id)}&quote_number=${qn}`;
  }
  return `/sales-dashboard/prospects/new?quote_number=${qn}`;
}

export default function UserQuotationsListClient({ quotations }) {
  const [modalQuote, setModalQuote] = useState(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [prospectFilter, setProspectFilter] = useState("");

  const displayed = quotations.filter((q) => {
    if (statusFilter === "completed" && !q.has_order) return false;
    if (statusFilter === "pending" && q.has_order) return false;
    if (prospectFilter === "yes" && !q.has_prospect) return false;
    if (prospectFilter === "no" && q.has_prospect) return false;
    return true;
  });

  return (
    <>
      <QuotationViewModal
        quoteNumber={modalQuote}
        onClose={() => setModalQuote(null)}
        showAddProspectLink
      />

      <div className="flex flex-wrap gap-2 mb-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-gray-300 rounded px-3 py-1 text-sm w-40"
        >
          <option value="">All Status</option>
          <option value="completed">Completed</option>
          <option value="pending">Pending</option>
        </select>

        <select
          value={prospectFilter}
          onChange={(e) => setProspectFilter(e.target.value)}
          className="border border-gray-300 rounded px-3 py-1 text-sm w-44"
        >
          <option value="">All Prospect</option>
          <option value="yes">Prospect</option>
          <option value="no">Not Prospect</option>
        </select>
      </div>

      <div className="hidden md:block overflow-x-auto bg-white rounded shadow">
        <table className="min-w-full table-auto">
          <thead className="bg-gray-100 text-left text-sm text-gray-700">
            <tr>
              <th className="px-4 py-3">Quotation ID</th>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Total Amount</th>
              <th className="px-4 py-3">Created By</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="text-sm text-gray-800">
            {displayed.length > 0 ? (
              displayed.map((q) => (
                <tr
                  key={q.quote_number}
                  className="border-t hover:bg-gray-50 transition"
                >
                  <td className="px-4 py-2">{q.quote_number}</td>
                  <td className="px-4 py-2">
                    <div className="space-y-1 text-xs">
                      <div>
                        <span className="font-semibold">Company Name:</span>{" "}
                        {q.company_name}
                      </div>
                      <div>
                        <span className="font-semibold">Client Name:</span>{" "}
                        {q.client_name || q.company_name}
                      </div>
                      <div>
                        <span className="font-semibold">Email:</span> {q.email}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2">{q.phone || "-"}</td>
                  <td className="px-4 py-2">
                    {new Date(q.quote_date).toLocaleDateString("en-IN")}
                  </td>
                  <td className="px-4 py-2">₹{q.grand_total}</td>
                  <td className="px-4 py-2">{q.created_by}</td>
                  <td className="px-4 py-2">
                    {q.has_order ? (
                      <span className="inline-flex items-center gap-1 bg-green-100 text-green-700 text-xs font-semibold px-2 py-1 rounded-full border border-green-300">
                        <span className="w-2 h-2 rounded-full bg-green-500 inline-block"></span>
                        Completed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 bg-gray-100 text-gray-500 text-xs font-medium px-2 py-1 rounded-full border border-gray-200">
                        <span className="w-2 h-2 rounded-full bg-gray-400 inline-block"></span>
                        Pending
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setModalQuote(q.quote_number)}
                        className="bg-green-600 text-white px-3 py-1 rounded text-sm hover:bg-green-700"
                      >
                        View
                      </button>
                      {!q.has_order ? (
                        <Link
                          href={`/sales-dashboard/quotations/${encodeURIComponent(q.quote_number)}/edit`}
                          className="bg-blue-600 text-white px-3 py-1 rounded text-sm hover:bg-blue-700"
                        >
                          Edit
                        </Link>
                      ) : null}
                      {q.has_prospect ? (
                        <span
                          className="inline-flex items-center justify-center rounded border border-emerald-300 bg-emerald-100 p-1.5 text-emerald-700 cursor-not-allowed"
                          title="Prospect already added"
                          aria-label="Prospect already added"
                        >
                          <Check size={16} strokeWidth={2.75} />
                        </span>
                      ) : (
                        <Link
                          href={getAddProspectHref(q)}
                          className="inline-flex items-center justify-center rounded bg-teal-600 p-1.5 text-white transition hover:bg-teal-700"
                          title="Add Prospect"
                          aria-label="Add Prospect"
                        >
                          <TrendingUp size={16} />
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan="8"
                  className="text-center text-gray-500 px-4 py-6 italic"
                >
                  No entries found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="md:hidden space-y-4">
        {displayed.length > 0 ? (
          displayed.map((q) => (
            <div
              key={q.quote_number}
              className="border rounded shadow-sm p-4 bg-white space-y-2"
            >
              <div>
                <strong>Quotation ID:</strong> {q.quote_number}
              </div>
              <div>
                <strong>Client:</strong> {q.client_name || q.company_name}
              </div>
              <div>
                <strong>Email:</strong> {q.email || "-"}
              </div>
              <div>
                <strong>Phone:</strong> {q.phone || "-"}
              </div>
              <div>
                <strong>Date:</strong>{" "}
                {new Date(q.quote_date).toLocaleDateString("en-IN")}
              </div>
              <div>
                <strong>Total:</strong> ₹{q.grand_total}
              </div>
              <div>
                <strong>Created By:</strong> {q.created_by}
              </div>
              <div>
                {q.has_order ? (
                  <span className="inline-flex items-center gap-1 bg-green-100 text-green-700 text-xs font-semibold px-2 py-1 rounded-full border border-green-300">
                    <span className="w-2 h-2 rounded-full bg-green-500 inline-block"></span>
                    Completed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 bg-gray-100 text-gray-500 text-xs font-medium px-2 py-1 rounded-full border border-gray-200">
                    <span className="w-2 h-2 rounded-full bg-gray-400 inline-block"></span>
                    Pending
                  </span>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalQuote(q.quote_number)}
                  className="inline-block bg-green-600 text-white px-3 py-1 rounded text-sm hover:bg-green-700"
                >
                  View
                </button>
                {!q.has_order ? (
                  <Link
                    href={`/sales-dashboard/quotations/${encodeURIComponent(q.quote_number)}/edit`}
                    className="inline-block bg-blue-600 text-white px-3 py-1 rounded text-sm hover:bg-blue-700"
                  >
                    Edit
                  </Link>
                ) : null}
                {q.has_prospect ? (
                  <span
                    className="inline-flex items-center justify-center rounded border border-emerald-300 bg-emerald-100 p-1.5 text-emerald-700 cursor-not-allowed"
                    title="Prospect already added"
                    aria-label="Prospect already added"
                  >
                    <Check size={16} strokeWidth={2.75} />
                  </span>
                ) : (
                  <Link
                    href={getAddProspectHref(q)}
                    className="inline-flex items-center justify-center rounded bg-teal-600 p-1.5 text-white transition hover:bg-teal-700"
                    title="Add Prospect"
                    aria-label="Add Prospect"
                  >
                    <TrendingUp size={16} />
                  </Link>
                )}
              </div>
            </div>
          ))
        ) : (
          <p className="text-center text-gray-500 italic">No entries found.</p>
        )}
      </div>
    </>
  );
}
