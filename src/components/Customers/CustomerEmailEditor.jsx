"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Loader2, Plus, Save, X } from "lucide-react";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseEmails(raw) {
  const seen = new Set();
  const list = [];
  for (const part of String(raw || "").split(/[,;\n]+/)) {
    const email = part.trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(email);
  }
  return list;
}

export default function CustomerEmailEditor({
  customerId,
  initialEmail = "",
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [savedEmails, setSavedEmails] = useState(() => parseEmails(initialEmail));
  const [newEmails, setNewEmails] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);

  const addDraftEmail = () => {
    const cleaned = draft.trim();
    if (!cleaned) return null;
    if (!EMAIL_REGEX.test(cleaned)) {
      toast.error("Please enter a valid email address.");
      return false;
    }
    const lower = cleaned.toLowerCase();
    if (
      savedEmails.some((e) => e.toLowerCase() === lower) ||
      newEmails.some((e) => e.toLowerCase() === lower)
    ) {
      toast.error("This email is already added.");
      setDraft("");
      return false;
    }
    const next = [...newEmails, cleaned];
    setNewEmails(next);
    setDraft("");
    return next;
  };

  const handleSave = async () => {
    let pendingNew = newEmails;
    if (draft.trim()) {
      const added = addDraftEmail();
      if (added === false) return;
      if (Array.isArray(added)) pendingNew = added;
    }

    if (pendingNew.length === 0) {
      toast.error("Please enter at least one new email.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/customer/update-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          emails: [...savedEmails, ...pendingNew],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        toast.error(data?.error || "Failed to save emails.");
        return;
      }

      setSavedEmails(
        Array.isArray(data.emails) ? data.emails : [...savedEmails, ...pendingNew]
      );
      setNewEmails([]);
      setDraft("");
      setAdding(false);
      toast.success("Email(s) added!");
      router.refresh();
    } catch {
      toast.error("Network error while saving emails.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-1 space-y-1.5">
      {savedEmails.length > 0 && (
        <div className="space-y-0.5">
          {savedEmails.map((email) => (
            <div
              key={email}
              className="text-sm text-gray-600 break-words leading-snug"
            >
              {email}
            </div>
          ))}
        </div>
      )}

      {!adding ? (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Plus className="h-3 w-3" />
          Add Email
        </button>
      ) : (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
          {newEmails.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {newEmails.map((email) => (
                <span
                  key={email}
                  className="inline-flex max-w-full items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800"
                >
                  <span className="truncate">{email}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewEmails((prev) => prev.filter((item) => item !== email))
                    }
                    aria-label={`Remove ${email}`}
                    className="shrink-0 rounded p-0.5 text-blue-500 hover:bg-blue-100 hover:text-blue-800 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex gap-1.5">
            <input
              type="email"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addDraftEmail();
                }
              }}
              placeholder="Enter new email address"
              disabled={loading}
              className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="button"
              onClick={addDraftEmail}
              disabled={loading || !draft.trim()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={loading}
              className="sales-theme-btn inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {loading ? "Saving..." : "Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setNewEmails([]);
                setDraft("");
                setAdding(false);
              }}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
