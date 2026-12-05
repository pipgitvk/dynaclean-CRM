"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { ArrowLeft, Loader2, Save, Video } from "lucide-react";

const STATUS_OPTIONS = [
  "Solved Successfully",
  "Not Resolved Issue",
  "Visiting Still Required",
];

const inputClass =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100";
const labelClass = "block text-sm font-semibold text-slate-700";

export default function ServiceVideoCallReportPage() {
  const params = useParams();
  const pathname = usePathname();
  const serviceId = String(params?.service_id || "");
  const dashboardBase = pathname?.split("/").filter(Boolean)[0] || "admin-dashboard";
  const listHref =
    `/${dashboardBase}/service-before-installation/open-completions?openCompletionsBucket=total_registered`;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({
    service_id: serviceId,
    complaint_completed_by: "",
    date_of_completion: "",
    training_attended_name: "",
    contact: "",
    designation: "",
    nature_of_complaint: "",
    action_taken: "",
    status: "",
  });

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setSaved(false);
  }

  async function saveReport(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const response = await fetch(
        `/api/service-video/${encodeURIComponent(form.service_id)}`,
        {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not save report.");
      setSaved(true);
    } catch (saveError) {
      setError(saveError.message || "Could not save report.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <Link
          href={listHref}
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-violet-700 hover:text-violet-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Open Complaints
        </Link>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <header className="flex items-start gap-4 border-b border-slate-200 bg-violet-50 px-5 py-5 sm:px-7">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white">
              <Video className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Video Call Service Report</h1>
              <p className="mt-1 text-sm text-slate-600">
                Fill in the service report details manually.
              </p>
            </div>
          </header>

          <form onSubmit={saveReport} className="space-y-6 p-5 sm:p-7">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Service ID *
                  <input
                    required
                    inputMode="numeric"
                    pattern="[0-9]+"
                    name="service_id"
                    value={form.service_id}
                    onChange={updateField}
                    className={inputClass}
                    placeholder="Enter service ID"
                  />
                </label>
                <label className={labelClass}>
                  Complaint Completed By *
                  <input
                    required
                    name="complaint_completed_by"
                    value={form.complaint_completed_by}
                    onChange={updateField}
                    className={inputClass}
                    placeholder="Enter name"
                  />
                </label>
                <label className={labelClass}>
                  Date of Completion *
                  <input
                    required
                    type="date"
                    name="date_of_completion"
                    value={form.date_of_completion}
                    onChange={updateField}
                    className={inputClass}
                  />
                </label>
                <label className={labelClass}>
                  Training Attended Name
                  <input
                    name="training_attended_name"
                    value={form.training_attended_name}
                    onChange={updateField}
                    className={inputClass}
                    placeholder="Enter attendee name"
                  />
                </label>
                <label className={labelClass}>
                  Contact
                  <input
                    name="contact"
                    value={form.contact}
                    onChange={updateField}
                    className={inputClass}
                    placeholder="Enter contact number"
                  />
                </label>
                <label className={labelClass}>
                  Designation
                  <input
                    name="designation"
                    value={form.designation}
                    onChange={updateField}
                    className={inputClass}
                    placeholder="Enter designation"
                  />
                </label>
                <label className={labelClass}>
                  Status *
                  <select
                    required
                    name="status"
                    value={form.status}
                    onChange={updateField}
                    className={inputClass}
                  >
                    <option value="">Select status</option>
                    {STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={`${labelClass} sm:col-span-2`}>
                  Nature of Complaint *
                  <textarea
                    required
                    rows={3}
                    name="nature_of_complaint"
                    value={form.nature_of_complaint}
                    onChange={updateField}
                    className={inputClass}
                    placeholder="Describe the complaint"
                  />
                </label>
                <label className={`${labelClass} sm:col-span-2`}>
                  Action Taken *
                  <textarea
                    required
                    rows={4}
                    name="action_taken"
                    value={form.action_taken}
                    onChange={updateField}
                    className={inputClass}
                    placeholder="Describe the action taken during the video call"
                  />
                </label>
              </div>

              {error ? (
                <p role="alert" className="text-sm font-medium text-rose-700">
                  {error}
                </p>
              ) : null}
              {saved ? (
                <p role="status" className="text-sm font-semibold text-emerald-700">
                  Report saved successfully.
                  {String(form.status || "").toLowerCase() === "solved successfully"
                    ? " Service status is now Completed."
                    : " Service status remains unchanged."}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {saving ? "Saving..." : "Save Report"}
                </button>
                <Link
                  href={listHref}
                  className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Back to Open Complaints
                </Link>
              </div>
          </form>
        </section>
      </div>
    </main>
  );
}
