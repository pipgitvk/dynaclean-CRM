"use client";
import { useState, useEffect } from "react";
import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import { History, Eye, X, ClipboardList, MessageCircle } from "lucide-react";
import toast from "react-hot-toast";
import {
  SERVICE_RECORD_FOLLOWUP_STATUS_OPTIONS,
  serviceRecordStatusDisplayLabel,
} from "@/lib/serviceRecordStatusPermissions";

dayjs.extend(utc);
dayjs.extend(timezone);

export const IST = "Asia/Kolkata";

export function getISTNow() {
  return new Date(new Date().toLocaleString("en-US", { timeZone: IST }));
}

export function toLocalDT(date) {
  const d = new Date(date.toLocaleString("en-US", { timeZone: IST }));
  const Y = d.getFullYear();
  const M = String(d.getMonth() + 1).padStart(2, "0");
  const D = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  return `${Y}-${M}-${D}T${h}:00`;
}

export function followupStatusLabel(value) {
  return serviceRecordStatusDisplayLabel(value);
}

const FOLLOWUP_STATUS_OPTIONS = Array.from(
  new Set(
    SERVICE_RECORD_FOLLOWUP_STATUS_OPTIONS.map((s) => String(s || "").trim()).filter(Boolean),
  ),
);

export function toFollowupTarget(product) {
  return {
    machine_id: product.machine_id ?? product.id ?? "",
    service_id: product.service_id || "",
    serial_number: product.serial_number || "",
    product_model: product.product_model || product.model || "",
    contact: product.contact || product.email || "",
  };
}

export function FollowUpModal({ fu, onClose, onSaved, allowEditIdentity = false }) {
  const nowIST = getISTNow();
  const minDT = toLocalDT(new Date(nowIST.getTime() - 24 * 3600 * 1000));
  const maxDT = toLocalDT(new Date(nowIST.getTime() - 60 * 1000));

  const [serialSearch, setSerialSearch] = useState(fu.serial_number || "");
  const [suggestions, setSuggestions] = useState([]);
  const [showSugg, setShowSugg] = useState(false);
  const [form, setForm] = useState({
    machine_id: fu.machine_id || "",
    service_id: fu.service_id || "",
    serial_number: fu.serial_number || "",
    product_model: fu.product_model || "",
    contact: fu.contact || "",
    followed_at: maxDT,
    notes: "",
    next_followup_date: "",
    image: null,
    contact_mode: fu.contact_mode || "",
    purpose: fu.purpose || "",
    status: "",
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!allowEditIdentity || serialSearch.length < 2) {
      setSuggestions([]);
      setShowSugg(false);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/machines-followup", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ search: serialSearch }),
        });
        const data = await res.json();
        if (data.success) {
          setSuggestions(data.products || []);
          setShowSugg(true);
        }
      } catch {
        toast.error("Failed to search serial numbers");
      }
    }, 300);
    return () => clearTimeout(t);
  }, [serialSearch, allowEditIdentity]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (
      form.followed_at &&
      form.next_followup_date &&
      form.next_followup_date < form.followed_at
    ) {
      toast.error("Next follow-up date cannot be before followed date");
      return;
    }
    setSubmitting(true);
    const fd = new FormData();
    if (form.machine_id) fd.append("machine_id", form.machine_id);
    if (form.service_id) fd.append("service_id", form.service_id);
    fd.append("serial_number", form.serial_number);
    fd.append("product_model", form.product_model);
    fd.append("contact", form.contact);
    fd.append("followed_at", form.followed_at);
    fd.append("contact_mode", form.contact_mode);
    fd.append("purpose", form.purpose);
    fd.append("status", form.status);
    fd.append("notes", form.notes);
    fd.append("next_followup_date", form.next_followup_date);
    if (form.image) fd.append("image", form.image);
    try {
      const res = await fetch("/api/machines-followup", { method: "POST", body: fd });
      const data = await res.json();
      if (data.success) {
        toast.success("Follow-up added!");
        onSaved?.();
        onClose();
      } else {
        toast.error(data.error || "Something went wrong");
      }
    } catch {
      toast.error("Submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-transparent">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b">
          <h3 className="text-xl font-bold text-gray-800">Service Follow-up</h3>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-200">
            <X size={22} />
          </button>
        </div>

        <div className="px-6 py-4 bg-gray-50 border-b grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[["Machine ID", fu.machine_id || "—"], ["Service ID", fu.service_id || "—"], ["Serial Number", fu.serial_number], ["Product Model", fu.product_model || "—"], ["Contact", fu.contact || "—"]].map(
            ([label, val]) => (
              <div key={label}>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">{label}</p>
                <p className="mt-1 text-sm font-bold text-gray-800">{val}</p>
              </div>
            )
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {allowEditIdentity ? (
            <div className="relative">
              <label className="block text-sm font-medium text-gray-700 mb-1">Serial Number *</label>
              <input
                type="text"
                value={serialSearch}
                required
                onChange={(e) => {
                  setSerialSearch(e.target.value);
                  setForm((p) => ({ ...p, serial_number: e.target.value }));
                }}
                placeholder="Search serial number..."
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {showSugg && suggestions.length > 0 && (
                <div className="absolute z-30 w-full bg-white border border-gray-300 rounded-lg shadow-lg mt-1 max-h-48 overflow-y-auto">
                  {suggestions.map((p, i) => (
                    <div
                      key={i}
                      className="p-2 hover:bg-gray-100 cursor-pointer"
                      onClick={() => {
                        setSerialSearch(p.serial_number);
                        setForm((prev) => ({
                          ...prev,
                          machine_id: p.id || "",
                          serial_number: p.serial_number,
                          product_model: p.model,
                          contact: p.contact || p.email || "",
                        }));
                        setShowSugg(false);
                      }}
                    >
                      <div className="font-medium">{p.serial_number}</div>
                      <div className="text-sm text-gray-500">
                        {p.model} — {p.product_name}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Serial Number *</label>
              <input
                type="text"
                value={form.serial_number}
                readOnly
                disabled
                className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-gray-100 text-gray-600 cursor-not-allowed"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Product Model</label>
            <input
              type="text"
              value={form.product_model}
              readOnly={!allowEditIdentity}
              disabled={!allowEditIdentity}
              onChange={allowEditIdentity ? set("product_model") : undefined}
              className={`w-full px-4 py-2 border border-gray-300 rounded-lg ${
                allowEditIdentity
                  ? "focus:outline-none focus:ring-2 focus:ring-blue-500"
                  : "bg-gray-100 text-gray-600 cursor-not-allowed"
              }`}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Contact</label>
            <input
              type="text"
              value={form.contact}
              readOnly={!allowEditIdentity}
              disabled={!allowEditIdentity}
              onChange={allowEditIdentity ? set("contact") : undefined}
              placeholder="Email or phone"
              className={`w-full px-4 py-2 border border-gray-300 rounded-lg ${
                allowEditIdentity
                  ? "focus:outline-none focus:ring-2 focus:ring-blue-500"
                  : "bg-gray-100 text-gray-600 cursor-not-allowed"
              }`}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Followed At (within last 24h) *</label>
            <input
              type="datetime-local"
              value={form.followed_at}
              min={minDT}
              max={maxDT}
              required
              onChange={(e) => {
                const followed_at = e.target.value;
                setForm((p) => {
                  let next_followup_date = p.next_followup_date;
                  if (
                    next_followup_date &&
                    followed_at &&
                    next_followup_date < followed_at
                  ) {
                    next_followup_date = followed_at;
                  }
                  return { ...p, followed_at, next_followup_date };
                });
              }}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Contact Mode *</label>
            <select
              value={form.contact_mode}
              onChange={set("contact_mode")}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select contact mode...</option>
              <option value="Call">Call</option>
              <option value="Email">Email</option>
              <option value="WhatsApp">WhatsApp</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Purpose *</label>
            <select
              value={form.purpose}
              onChange={set("purpose")}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select purpose...</option>
              <option value="Feedback">Feedback</option>
              <option value="Service">Service</option>
              <option value="Complaint">Complaint</option>
              <option value="Installation">Installation</option>
              <option value="Preventive Maintenance">Preventive Maintenance</option>
              <option value="AMC">AMC</option>
              <option value="Spare Parts">Spare Parts</option>
              <option value="Consumables">Consumables</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status *</label>
            <select
              value={form.status}
              onChange={set("status")}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select status...</option>
              {FOLLOWUP_STATUS_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {followupStatusLabel(value)}
                </option>
              ))}
              {form.status &&
              !FOLLOWUP_STATUS_OPTIONS.some(
                (v) => v.toUpperCase() === String(form.status).trim().toUpperCase(),
              ) ? (
                <option value={form.status}>{followupStatusLabel(form.status)}</option>
              ) : null}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={set("notes")}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Next Follow-up Date *</label>
            <input
              type="datetime-local"
              value={form.next_followup_date}
              min={form.followed_at || undefined}
              required
              onChange={(e) => {
                const v = e.target.value;
                if (form.followed_at && v && v < form.followed_at) {
                  toast.error("Next follow-up date cannot be before followed date");
                  return;
                }
                setForm((p) => ({ ...p, next_followup_date: v }));
              }}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Upload Image</label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setForm((p) => ({ ...p, image: e.target.files[0] || null }))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 bg-gray-300 hover:bg-gray-400 text-gray-800 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white rounded-lg transition-colors"
            >
              {submitting ? "Submitting..." : "Submit Follow-up"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function HistoryModal({
  serialNumber,
  machineId,
  onClose,
  onPreviewImage,
  contact,
  email,
  includeCustomerFollowups = false,
}) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const qs = new URLSearchParams();
        if (serialNumber) qs.set("serial", serialNumber);
        const mid =
          machineId != null && String(machineId).trim() !== ""
            ? String(machineId).trim()
            : "";
        if (mid) qs.set("machine_id", mid);
        if (!serialNumber && !mid) {
          setRecords([]);
          setLoading(false);
          return;
        }
        if (includeCustomerFollowups) {
          qs.set("customer_followups", "1");
          if (contact) qs.set("contact", contact);
          if (email) qs.set("email", email);
        }
        const res = await fetch(`/api/machines-followup?${qs.toString()}`);
        const data = await res.json();
        if (!data.success) {
          toast.error(data.error || "Failed to load history");
          return;
        }

        const machineRows = (data.history || []).map((rec) => ({
          ...rec,
          source: "machine",
          sortAt: rec.followed_at || rec.created_at,
        }));
        const customerRows = (data.customerHistory || []).map((rec) => ({
          ...rec,
          source: "customer",
          id: rec.s_no,
          sortAt: rec.followed_date || rec.time_stamp,
        }));
        const merged = [...machineRows, ...customerRows].sort(
          (a, b) => new Date(b.sortAt || 0).getTime() - new Date(a.sortAt || 0).getTime()
        );
        setRecords(merged);
      } catch {
        toast.error("Failed to load history");
      } finally {
        setLoading(false);
      }
    })();
  }, [serialNumber, machineId, contact, email, includeCustomerFollowups]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-transparent">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b flex-shrink-0">
          <div>
            <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2">
              <History size={20} className="text-purple-600" /> Follow-up History
            </h3>
            <p className="text-sm text-gray-400 mt-0.5">
              Serial: <span className="font-semibold text-gray-700">{serialNumber || "—"}</span>
              {includeCustomerFollowups ? (
                <span className="ml-2 text-gray-400">· includes customer follow-ups</span>
              ) : null}
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-200">
            <X size={22} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5">
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className="w-3 h-3 rounded-full bg-gray-300 mt-1" />
                    {i < 3 && <div className="w-0.5 h-16 bg-gray-200 mt-1" />}
                  </div>
                  <div className="flex-1 pb-4 space-y-2">
                    <div className="h-4 bg-gray-300 rounded w-1/3" />
                    <div className="h-3 bg-gray-200 rounded w-1/2" />
                    <div className="h-3 bg-gray-200 rounded w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : records.length === 0 ? (
            <p className="text-center text-gray-400 py-8">No history found.</p>
          ) : (
            <ol className="relative border-l-2 border-purple-200 ml-3">
              {records.map((rec, idx) => (
                <li key={`${rec.source}-${rec.id}-${idx}`} className="mb-6 ml-5">
                  <span
                    className={`absolute -left-[11px] flex items-center justify-center w-5 h-5 rounded-full ring-4 ring-white ${
                      rec.source === "customer"
                        ? idx === 0 ? "bg-blue-600" : "bg-blue-400"
                        : idx === 0 ? "bg-purple-600" : "bg-gray-400"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-white" />
                  </span>
                  <div
                    className={`p-4 rounded-lg border ${
                      rec.source === "customer"
                        ? "bg-blue-50 border-blue-200"
                        : idx === 0
                          ? "bg-purple-50 border-purple-200"
                          : "bg-gray-50 border-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        {idx === 0 && (
                          <span className={`text-xs font-bold text-white px-2 py-0.5 rounded-full ${rec.source === "customer" ? "bg-blue-600" : "bg-purple-600"}`}>
                            Latest
                          </span>
                        )}
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            rec.source === "customer"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-purple-100 text-purple-800"
                          }`}
                        >
                          {rec.source === "customer" ? "Customer" : "Machine"}
                        </span>
                        <span className="text-xs text-gray-400">#{rec.id}</span>
                        {rec.machine_id ? (
                          <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-mono">
                            Machine ID {rec.machine_id}
                          </span>
                        ) : null}
                        {rec.service_id ? (
                          <span className="text-xs bg-teal-100 text-teal-700 px-2 py-0.5 rounded-full font-mono">
                            Service ID {rec.service_id}
                          </span>
                        ) : null}
                        {rec.customer_id ? (
                          <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-mono">
                            Cust {rec.customer_id}
                          </span>
                        ) : null}
                      </div>
                      <span className="text-xs text-gray-500">
                        Added by{" "}
                        <span className="font-semibold text-gray-700">
                          {rec.added_by || rec.followed_by || "—"}
                        </span>
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                      <div>
                        <span className="text-gray-500">Followed At:</span>{" "}
                        <span className="font-medium">
                          {rec.sortAt ? dayjs(rec.sortAt).tz(IST).format("DD-MM-YYYY HH:mm") : "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-500">Next Follow-up:</span>{" "}
                        <span className="font-medium">
                          {rec.service_next_followup || rec.next_followup_date
                            ? dayjs(rec.service_next_followup || rec.next_followup_date).tz(IST).format("DD-MM-YYYY HH:mm")
                            : "—"}
                        </span>
                      </div>
                      {rec.comm_mode && (
                        <div>
                          <span className="text-gray-500">Mode:</span>{" "}
                          <span className="font-medium">{rec.comm_mode}</span>
                        </div>
                      )}
                      {rec.purpose && (
                        <div>
                          <span className="text-gray-500">Purpose:</span>{" "}
                          <span className="font-medium">{rec.purpose}</span>
                        </div>
                      )}
                      {rec.status && (
                        <div>
                          <span className="text-gray-500">Status:</span>{" "}
                          <span className="font-medium">{followupStatusLabel(rec.status)}</span>
                        </div>
                      )}
                      {rec.contact && (
                        <div>
                          <span className="text-gray-500">Contact:</span>{" "}
                          <span className="font-medium">{rec.contact}</span>
                        </div>
                      )}
                      {rec.name && rec.source === "customer" && (
                        <div>
                          <span className="text-gray-500">Name:</span>{" "}
                          <span className="font-medium">{rec.name}</span>
                        </div>
                      )}
                      {rec.product_model && (
                        <div>
                          <span className="text-gray-500">Model:</span>{" "}
                          <span className="font-medium">{rec.product_model}</span>
                        </div>
                      )}
                      {rec.notes && (
                        <div className="sm:col-span-2">
                          <span className="text-gray-500">Notes:</span>{" "}
                          <span className="font-medium">{rec.notes}</span>
                        </div>
                      )}
                      {rec.image && (
                        <div className="sm:col-span-2">
                          <span className="text-gray-500">Image:</span>{" "}
                          <button
                            onClick={() => {
                              onClose();
                              onPreviewImage(rec.image);
                            }}
                            className="text-blue-600 hover:underline inline-flex items-center gap-1 text-sm"
                          >
                            <Eye size={14} /> View Image
                          </button>
                        </div>
                      )}
                    </div>
                    {rec.created_at || rec.time_stamp ? (
                      <div className="mt-2 text-xs text-gray-400">
                        Recorded: {dayjs(rec.created_at || rec.time_stamp).tz(IST).format("DD-MM-YYYY HH:mm")}
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="p-4 border-t flex-shrink-0">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function ImagePreviewModal({ image, onClose }) {
  if (!image) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-transparent">
      <div className="relative">
        <button onClick={onClose} className="absolute -top-10 right-0 text-white hover:text-gray-300">
          <X size={24} />
        </button>
        <img src={image} alt="Follow-up preview" className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg" />
      </div>
    </div>
  );
}

export function FollowUpActionButtons({
  onFollowUp,
  onHistory,
  className = "",
  variant = "button",
  action = "followup",
}) {
  if (variant === "single-icon") {
    const showHistory = action === "history";
    return (
      <button
        type="button"
        onClick={showHistory ? onHistory : onFollowUp}
        title={showHistory ? "Follow-up history" : "Do follow-up"}
        aria-label={showHistory ? "Follow-up history" : "Do follow-up"}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg shadow-sm transition-colors ${
          showHistory
            ? "bg-violet-100 text-violet-800 hover:bg-violet-200"
            : "bg-sky-100 text-sky-800 hover:bg-sky-200"
        } ${className}`}
      >
        {showHistory ? <History size={16} /> : <MessageCircle size={16} />}
      </button>
    );
  }

  if (variant === "icon") {
    return (
      <div className={`flex items-center gap-1 ${className}`}>
        <button
          type="button"
          onClick={onFollowUp}
          title="Follow Up"
          aria-label="Follow Up"
          className="inline-flex items-center justify-center p-1.5 rounded-md bg-green-600 hover:bg-green-700 text-white transition-colors"
        >
          <ClipboardList size={14} />
        </button>
        <button
          type="button"
          onClick={onHistory}
          title="Follow-up History"
          aria-label="Follow-up History"
          className="inline-flex items-center justify-center p-1.5 rounded-md bg-purple-600 hover:bg-purple-700 text-white transition-colors"
        >
          <History size={14} />
        </button>
      </div>
    );
  }

  return (
    <div className={`flex flex-wrap gap-1 mt-2 ${className}`}>
      <button
        onClick={onFollowUp}
        className="flex items-center gap-1 bg-green-600 hover:bg-green-700 text-white px-2 py-1 rounded text-xs whitespace-nowrap"
      >
        <ClipboardList size={12} /> Follow Up
      </button>
      <button
        onClick={onHistory}
        className="flex items-center gap-1 bg-purple-600 hover:bg-purple-700 text-white px-2 py-1 rounded text-xs whitespace-nowrap"
      >
        <History size={12} /> History
      </button>
    </div>
  );
}
