"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { useEffect, useState } from "react";
import dayjs from "dayjs";
import toast from "react-hot-toast";
import Link from "next/link";
import { Pencil } from "lucide-react";
// import ScheduleVisitModal from "./ScheduleVisitModal";

const STATUS_STYLES = {
  pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
  approved: "bg-blue-100 text-blue-800 border-blue-200",
  rejected: "bg-red-100 text-red-800 border-red-200",
  canceled: "bg-red-100 text-red-700 border-red-200",
  rescheduled: "bg-orange-100 text-orange-700 border-orange-200",
  visited: "bg-purple-100 text-purple-800 border-purple-200",
  completed: "bg-green-100 text-green-800 border-green-200",
};

function StatusBadge({ status }) {
  const s = status || "pending";
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold uppercase border ${STATUS_STYLES[s] || STATUS_STYLES.pending}`}
    >
      {s}
    </span>
  );
}

export default function ScheduleVisitsClient({
  dashboardPrefix = "user-dashboard",
  variant = "default",
}) {
  const isSalesView = variant === "sales";
  const [data, setData] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [reportees, setReportees] = useState([]);
  const [username, setUsername] = useState("");
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    date_from: "",
    date_to: "",
  });

  const [modal, setModal] = useState(null);
  const [assignedTo, setAssignedTo] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [discussionSummary, setDiscussionSummary] = useState("");
  const [editStatus, setEditStatus] = useState("completed");
  const [rescheduledDate, setRescheduledDate] = useState("");
  const [statusDescription, setStatusDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.search) params.set("search", filters.search);
      if (filters.status) params.set("status", filters.status);
      if (filters.date_from) params.set("date_from", filters.date_from);
      if (filters.date_to) params.set("date_to", filters.date_to);

      const res = await fetch(`/api/schedule-visit?${params.toString()}`, {
        credentials: "include",
        cache: "no-store",
      });
      const result = await res.json();
      if (result.success) {
        setData(result.data || []);
        setEmployees(result.employees || []);
        setReportees(result.reportees || []);
        setUsername(result.username || "");
        setRole(result.role || "");
      } else {
        toast.error(result.error || "Failed to load visits");
        setData([]);
      }
    } catch {
      toast.error("Failed to load visits");
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const isPrivileged = ["SUPERADMIN", "DIRECTOR", "ADMIN"].includes(
    String(role).toUpperCase()
  );

  const canApprove = (row) =>
    row.visit_status === "pending" &&
    (isPrivileged || reportees.includes(row.created_by));

  const canRecordVisit = (row) =>
    row.visit_status === "approved" &&
    (isPrivileged ||
      row.assigned_to === username ||
      row.created_by === username ||
      reportees.includes(row.created_by));

  const canComplete = (row) =>
    row.visit_status === "visited" &&
    (isPrivileged || reportees.includes(row.created_by));

  const handleAction = async (id, action, extra = {}) => {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/schedule-visit/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const result = await res.json();
      if (result.success) {
        toast.success(result.message || "Updated successfully");
        setModal(null);
        setAssignedTo("");
        setRejectionReason("");
        setVisitDate("");
        setDiscussionSummary("");
        setEditStatus("completed");
        setRescheduledDate("");
        setStatusDescription("");
        fetchData();
      } else {
        toast.error(result.error || "Update failed");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setSubmitting(false);
    }
  };

  const isExactSales = String(role || "").trim().toUpperCase() === "SALES";
  const customerLinkPrefix =
    dashboardPrefix === "admin-dashboard"
      ? "admin-dashboard"
      : isExactSales
        ? "sales-dashboard"
        : "user-dashboard";

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
        <input
          type="text"
          placeholder="Search name, contact, purpose..."
          value={filters.search}
          onChange={(e) => setFilters({ ...filters, search: e.target.value })}
          className="border border-gray-300 rounded-md px-3 py-2 text-sm flex-1 min-w-[200px]"
        />
        <select
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          className="border border-gray-300 rounded-md px-3 py-2 text-sm"
        >
          <option value="">All Status</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="visited">Visited</option>
          <option value="completed">Completed</option>
          {isSalesView && <option value="rescheduled">Rescheduled</option>}
          {isSalesView && <option value="canceled">Canceled</option>}
        </select>
        <TypeableDateFilterInput value={filters.date_from} onChange={(v) => setFilters({ ...filters, date_from: v })} className="border border-gray-300 rounded-md px-3 py-2 text-sm"/>
        <TypeableDateFilterInput value={filters.date_to} onChange={(v) => setFilters({ ...filters, date_to: v })} className="border border-gray-300 rounded-md px-3 py-2 text-sm"/>
        <button
          onClick={fetchData}
          className="px-4 py-2 bg-gray-600 text-white rounded-md text-sm hover:bg-gray-700"
        >
          Apply Filters
        </button>
        {/* + Schedule Visit — use customer profile page instead
        <ScheduleVisitModal
          buttonLabel="+ Schedule Visit"
          variant="primary"
          onCreated={fetchData}
        />
        */}
      </div>

      <div className="overflow-x-auto bg-white rounded-lg shadow">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-gray-600 uppercase text-xs">
            {isSalesView ? (
              <tr>
                <th className="p-3 text-left whitespace-nowrap">Scheduled Plan Date</th>
                <th className="p-3 text-left">Customer Details</th>
                <th className="p-3 text-left">Model</th>
                <th className="p-3 text-left whitespace-nowrap">Date of Visit</th>
                <th className="p-3 text-left whitespace-nowrap">Scheduled Visit Location</th>
                <th className="p-3 text-left">Status</th>
                <th className="p-3 text-left">Actions</th>
              </tr>
            ) : (
              <tr>
                <th className="p-3 text-left">Customer</th>
                <th className="p-3 text-left">Contact</th>
                <th className="p-3 text-left whitespace-nowrap">Scheduled Visit Location</th>
                <th className="p-3 text-left">Address</th>
                <th className="p-3 text-left">Purpose</th>
                <th className="p-3 text-left">Scheduled</th>
                <th className="p-3 text-left">Status</th>
                <th className="p-3 text-left">Assigned To</th>
                <th className="p-3 text-left">Visited By</th>
                <th className="p-3 text-left">Visit Date</th>
                <th className="p-3 text-left">Summary</th>
                <th className="p-3 text-left">Created By</th>
                <th className="p-3 text-left">Approved By</th>
                <th className="p-3 text-left">Actions</th>
              </tr>
            )}
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={isSalesView ? 7 : 14} className="p-8 text-center text-gray-500">Loading...</td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={isSalesView ? 7 : 14} className="p-8 text-center text-gray-500">No visits found</td>
              </tr>
            ) : (
              data.map((row) =>
                isSalesView ? (
                  <tr key={row.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="p-3 whitespace-nowrap text-gray-700">
                      {row.created_at
                        ? dayjs(row.created_at).format("DD-MM-YYYY hh:mm A")
                        : "—"}
                    </td>
                    <td className="p-3">
                      <Link
                        href={`/${customerLinkPrefix}/view-customer/${row.customer_id}`}
                        className="font-semibold text-violet-700 hover:underline block"
                      >
                        {row.customer_name || "—"}
                      </Link>
                      <div className="text-xs text-gray-600 mt-0.5 tabular-nums">
                        <span className="font-semibold text-gray-800">
                          ID: {row.customer_id}
                        </span>
                        {row.contact && String(row.contact).trim()
                          ? ` · ${row.contact}`
                          : ""}
                      </div>
                      {row.customer_email && String(row.customer_email).trim() && (
                        <div className="text-xs text-gray-500">
                          {row.customer_email}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      {row.model && String(row.model).trim() ? (
                        <div className="flex flex-wrap gap-1 max-w-[14rem]">
                          {String(row.model)
                            .split(",")
                            .map((m) => m.trim())
                            .filter(Boolean)
                            .map((code, idx) => (
                              <span
                                key={`${row.id}-m-${idx}`}
                                className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 border border-blue-200"
                              >
                                {code}
                              </span>
                            ))}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap text-gray-800 font-medium">
                      <div>
                        {row.scheduled_date
                          ? dayjs(row.scheduled_date).format("DD-MM-YYYY hh:mm A")
                          : "—"}
                      </div>
                      {row.rescheduled_date && (
                        <div className="text-[10px] text-orange-700 font-bold mt-1 bg-orange-100 inline-block px-1 rounded">
                          RESCHEDULED TO: {dayjs(row.rescheduled_date).format("DD-MM-YYYY")}
                        </div>
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      {row.location ? (
                        <span className="inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700 border border-teal-200">
                          {row.location}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-3"><StatusBadge status={row.visit_status} /></td>
                    <td className="p-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          disabled={
                            row.visit_status === "completed" ||
                            row.visit_status === "canceled"
                          }
                          onClick={() => {
                            setEditStatus("completed");
                            setRescheduledDate(
                              row.rescheduled_date
                                ? dayjs(row.rescheduled_date).format("YYYY-MM-DD")
                                : ""
                            );
                            setStatusDescription("");
                            setModal({ type: "update_status", row });
                          }}
                          title="Edit Visit Status"
                          className={`p-2 rounded-lg transition ${
                            row.visit_status === "completed" ||
                            row.visit_status === "canceled"
                              ? "text-gray-300 bg-gray-50 cursor-not-allowed"
                              : "text-blue-600 bg-white shadow-sm border border-blue-100 hover:bg-blue-50 cursor-pointer"
                          }`}
                        >
                          <Pencil size={18} />
                        </button>
                        {canApprove(row) && (
                          <>
                            <button
                              onClick={() => setModal({ type: "approve", row })}
                              className="text-xs px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => setModal({ type: "reject", row })}
                              className="text-xs px-2 py-1 bg-red-600 text-white rounded hover:bg-red-700"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {canRecordVisit(row) && (
                          <button
                            onClick={() => setModal({ type: "record_visit", row })}
                            className="text-xs px-2 py-1 bg-purple-600 text-white rounded hover:bg-purple-700"
                          >
                            Record Visit
                          </button>
                        )}
                        {canComplete(row) && (
                          <button
                            onClick={() => handleAction(row.id, "complete")}
                            className="text-xs px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700"
                          >
                            Complete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr key={row.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="p-3">
                      <Link
                        href={`/${customerLinkPrefix}/view-customer/${row.customer_id}`}
                        className="text-violet-600 hover:underline"
                      >
                        {row.customer_name}
                      </Link>
                      <span className="text-gray-400 text-xs block">#{row.customer_id}</span>
                    </td>
                    <td className="p-3">{row.contact || "—"}</td>
                    <td className="p-3 whitespace-nowrap">
                      {row.location ? (
                        <span className="inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700 border border-teal-200">
                          {row.location}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-3 max-w-[150px] truncate" title={row.visit_address}>
                      {row.visit_address}
                    </td>
                    <td className="p-3 max-w-[120px] truncate" title={row.purpose}>
                      {row.purpose}
                    </td>
                    <td className="p-3">
                      {row.scheduled_date
                        ? dayjs(row.scheduled_date).format("DD-MM-YYYY hh:mm A")
                        : "—"}
                    </td>
                    <td className="p-3"><StatusBadge status={row.visit_status} /></td>
                    <td className="p-3">{row.assigned_to || "—"}</td>
                    <td className="p-3">{row.visited_by || "—"}</td>
                    <td className="p-3">
                      {row.visit_date
                        ? dayjs(row.visit_date).format("DD-MM-YYYY hh:mm A")
                        : "—"}
                    </td>
                    <td className="p-3 max-w-[150px] truncate" title={row.discussion_summary}>
                      {row.discussion_summary || "—"}
                    </td>
                    <td className="p-3">{row.created_by}</td>
                    <td className="p-3">{row.approved_by || "—"}</td>
                    <td className="p-3">
                      <div className="flex flex-col gap-1">
                        {canApprove(row) && (
                          <>
                            <button
                              onClick={() => setModal({ type: "approve", row })}
                              className="text-xs px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => setModal({ type: "reject", row })}
                              className="text-xs px-2 py-1 bg-red-600 text-white rounded hover:bg-red-700"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {canRecordVisit(row) && (
                          <button
                            onClick={() => setModal({ type: "record_visit", row })}
                            className="text-xs px-2 py-1 bg-purple-600 text-white rounded hover:bg-purple-700"
                          >
                            Record Visit
                          </button>
                        )}
                        {canComplete(row) && (
                          <button
                            onClick={() => handleAction(row.id, "complete")}
                            className="text-xs px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700"
                          >
                            Complete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              )
            )}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md space-y-4">
            <h3 className="text-lg font-semibold text-gray-800">
              {modal.type === "approve" && "Approve Visit"}
              {modal.type === "reject" && "Reject Visit"}
              {modal.type === "record_visit" && "Record Visit"}
              {modal.type === "update_status" && "Update Visit Status"}
            </h3>
            <p className="text-sm text-gray-600">
              {modal.type === "update_status" ? (
                <>
                  Select a status for{" "}
                  <span className="font-medium text-gray-900">
                    {modal.row.customer_name}
                  </span>
                  &apos;s visit.
                </>
              ) : (
                <>
                  Customer: <strong>{modal.row.customer_name}</strong>
                </>
              )}
            </p>

            {modal.type === "approve" && (
              <div>
                <label className="block text-sm font-medium mb-1">Assign To</label>
                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                >
                  <option value="">Select employee</option>
                  {employees.map((e) => (
                    <option key={e} value={e}>{e}</option>
                  ))}
                </select>
              </div>
            )}

            {modal.type === "reject" && (
              <div>
                <label className="block text-sm font-medium mb-1">Rejection Reason</label>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm h-20"
                  placeholder="Optional reason"
                />
              </div>
            )}

            {modal.type === "record_visit" && (
              <>
                <div>
                  <label className="block text-sm font-medium mb-1">Visit Date & Time</label>
                  <input
                    type="datetime-local"
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Discussion Summary</label>
                  <textarea
                    value={discussionSummary}
                    onChange={(e) => setDiscussionSummary(e.target.value)}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm h-24"
                    placeholder="Summary of discussion during visit"
                  />
                </div>
              </>
            )}

            {modal.type === "update_status" && (
              <>
                <div className="space-y-2">
                  <label
                    htmlFor="visit-edit-status"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Status
                  </label>
                  <select
                    id="visit-edit-status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="p-2 border rounded w-full text-sm"
                  >
                    <option value="completed">Complete</option>
                    <option value="rescheduled">Rescheduled</option>
                    <option value="canceled">Canceled</option>
                  </select>
                </div>

                {editStatus === "rescheduled" && (
                  <div className="space-y-2">
                    <label
                      htmlFor="visit-rescheduled-date"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Rescheduled Date
                    </label>
                    <TypeableDateFilterInput
                      id="visit-rescheduled-date"
                      value={rescheduledDate}
                      onChange={setRescheduledDate}
                      className="p-2 border rounded w-full text-sm"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <label
                    htmlFor="visit-status-description"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Description (required)
                  </label>
                  <textarea
                    id="visit-status-description"
                    rows="3"
                    value={statusDescription}
                    onChange={(e) => setStatusDescription(e.target.value)}
                    className="p-2 border rounded w-full text-sm"
                    placeholder="Enter a brief description"
                  />
                </div>
              </>
            )}

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => {
                  setModal(null);
                  setEditStatus("completed");
                  setRescheduledDate("");
                  setStatusDescription("");
                }}
                className="px-4 py-2 text-sm border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                disabled={
                  submitting ||
                  (modal.type === "update_status" &&
                    (!statusDescription.trim() ||
                      (editStatus === "rescheduled" && !rescheduledDate)))
                }
                onClick={() => {
                  if (modal.type === "approve") {
                    if (!assignedTo) {
                      toast.error("Please select assignee");
                      return;
                    }
                    handleAction(modal.row.id, "approve", { assignedTo });
                  } else if (modal.type === "reject") {
                    handleAction(modal.row.id, "reject", { rejectionReason });
                  } else if (modal.type === "record_visit") {
                    handleAction(modal.row.id, "record_visit", {
                      visitDate: visitDate || new Date().toISOString(),
                      discussionSummary,
                    });
                  } else if (modal.type === "update_status") {
                    handleAction(modal.row.id, "update_status", {
                      status: editStatus,
                      description: statusDescription.trim(),
                      rescheduledDate:
                        editStatus === "rescheduled" ? rescheduledDate : null,
                    });
                  }
                }}
                className={`px-4 py-2 text-sm text-white rounded-md disabled:opacity-50 ${
                  modal.type === "update_status"
                    ? !statusDescription.trim() ||
                      (editStatus === "rescheduled" && !rescheduledDate)
                      ? "bg-gray-400 cursor-not-allowed"
                      : "bg-green-600 hover:bg-green-700"
                    : "bg-violet-600 hover:bg-violet-700"
                }`}
              >
                {submitting
                  ? "Saving..."
                  : modal.type === "update_status"
                    ? "Save"
                    : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
