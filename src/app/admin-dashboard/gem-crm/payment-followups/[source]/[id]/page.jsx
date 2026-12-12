"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, usePathname } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  labelPaymentSource,
  paymentStatusNeedsExpectedDate,
  paymentStatusNeedsPartialAmount,
  normalizePaymentStatus,
} from "@/lib/gemPaymentFollowups";
import GemPaymentFollowupDetailView from "@/components/gem-crm/GemPaymentFollowupDetailView";

export default function GemPaymentFollowupDetailPage() {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const gemCrmBase = getGemCrmBasePath(pathname);
  const source = params?.source;
  const id = params?.id;
  const [loading, setLoading] = useState(true);
  const [row, setRow] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [followupNote, setFollowupNote] = useState("");
  const [followupCallType, setFollowupCallType] = useState("");
  const [followupNextDate, setFollowupNextDate] = useState("");
  const [followupSaving, setFollowupSaving] = useState(false);

  const load = useCallback(async () => {
    if (!source || !id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/gem-crm/support/payment-followups/${source}/${id}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Not found");
      const data = json.data;
      setRow({
        ...data,
        payment_status: normalizePaymentStatus(data.payment_status),
      });
      setDocuments(json.data.documents || []);
      const nextDate = data.next_followup_date ? String(data.next_followup_date).slice(0, 10) : "";
      setFollowupNextDate(nextDate);
    } catch (e) {
      toast.error(e.message || "Failed to load");
      setRow(null);
    } finally {
      setLoading(false);
    }
  }, [source, id]);

  useEffect(() => {
    load();
  }, [load]);

  const updateField = (name, value) => {
    setRow((r) => (r ? { ...r, [name]: value } : r));
  };

  const patchPaymentFields = async () => {
    const ps = normalizePaymentStatus(row.payment_status);
    if (paymentStatusNeedsPartialAmount(ps) && row.payment_remaining_amount == null) {
      const amt = row.payment_paid_entry;
      if (amt == null || amt === "" || !Number.isFinite(Number(amt)) || Number(amt) <= 0) {
        throw new Error("Enter partial paid amount");
      }
    }
    if (paymentStatusNeedsPartialAmount(ps) && row.payment_paid_entry != null && row.payment_paid_entry !== "") {
      const amt = Number(row.payment_paid_entry);
      if (!Number.isFinite(amt) || amt <= 0) {
        throw new Error("Enter a valid partial paid amount");
      }
    }
    if (paymentStatusNeedsExpectedDate(ps)) {
      if (!row.payment_expected_date) {
        throw new Error("Enter expected payment date");
      }
    }
    const res = await fetch(`/api/gem-crm/support/payment-followups/${source}/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        po_number: row.po_number,
        payment_status: ps,
        partial_paid_amount:
          paymentStatusNeedsPartialAmount(ps) &&
          row.payment_paid_entry != null &&
          row.payment_paid_entry !== ""
            ? row.payment_paid_entry
            : undefined,
        payment_expected_date: paymentStatusNeedsExpectedDate(ps)
          ? row.payment_expected_date
          : null,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) throw new Error(json.error || "Save failed");
    setRow((r) =>
      r ? { ...r, ...json.data, payment_status: ps, payment_paid_entry: null } : r,
    );
  };

  const saveFollowup = async () => {
    if (!row) return;
    if (!followupCallType) {
      toast.error("Select call type");
      return;
    }
    const next_followup_date = followupNextDate.trim();
    if (!next_followup_date) {
      toast.error("Enter next follow-up date");
      return;
    }
    const note = followupNote.trim();
    const partialPaidReceived =
      row.payment_paid_entry != null && row.payment_paid_entry !== ""
        ? row.payment_paid_entry
        : null;
    try {
      setFollowupSaving(true);
      await patchPaymentFields();
      const res = await fetch(
        `/api/gem-crm/support/payment-followups/${source}/${id}/followups`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            note,
            call_type: followupCallType,
            next_followup_date,
            partial_paid_received: partialPaidReceived,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to save follow-up");
      setFollowupNote("");
      setFollowupCallType("");
      setFollowupNextDate(next_followup_date);
      setRow((r) => (r ? { ...r, next_followup_date } : r));
      toast.success("Follow-up saved");
      router.push(`${gemCrmBase}/payment-followups`);
    } catch (e) {
      toast.error(e.message || "Failed to save follow-up");
    } finally {
      setFollowupSaving(false);
    }
  };

  const onUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const fd = new FormData();
      fd.append("file", file);
      fd.append("document_name", "Supporting Document — order proof");
      const res = await fetch(
        `/api/gem-crm/support/payment-followups/${source}/${id}/documents`,
        { method: "POST", body: fd },
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Upload failed");
      setDocuments(json.data || []);
      toast.success("Document uploaded");
    } catch (err) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-10 w-10 animate-spin text-emerald-600" aria-hidden />
      </div>
    );
  }

  if (!row) {
    return (
      <p className="py-16 text-center text-slate-500">
        Not found. Only won Sales L1 (Converted) or Direct L1 (Won) appear here.
      </p>
    );
  }

  return (
    <GemPaymentFollowupDetailView
      backLabel="GEM payment follow-up"
      onBack={() => router.push(`${gemCrmBase}/payment-followups`)}
      heroTitle={`Payment follow-up — ${row.link_code}`}
      sourceBadge={labelPaymentSource(row.source_type)}
      heroSubtitle="Track payment for this GEM order."
      customerId={row.customer_id}
      department={row.department || {}}
      orderVariant="l1"
      row={row}
      updateField={updateField}
      followupCallType={followupCallType}
      onFollowupCallTypeChange={setFollowupCallType}
      followupNote={followupNote}
      onFollowupNoteChange={setFollowupNote}
      followupNextDate={followupNextDate}
      onFollowupNextDateChange={setFollowupNextDate}
      onSaveFollowup={saveFollowup}
      followupSaving={followupSaving}
      documents={documents}
      uploading={uploading}
      onUpload={onUpload}
    />
  );
}