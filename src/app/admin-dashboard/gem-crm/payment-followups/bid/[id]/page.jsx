"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, usePathname } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { normalizePaymentStatus } from "@/lib/gemPaymentFollowups";
import GemPaymentFollowupDetailView from "@/components/gem-crm/GemPaymentFollowupDetailView";

export default function GemBidsPaymentFollowupDetailPage() {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const gemCrmBase = getGemCrmBasePath(pathname);
  const id = params?.id;
  const backHref = `${gemCrmBase}/payment-followups?view=bids`;

  const [loading, setLoading] = useState(true);
  const [row, setRow] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [deletingDocumentId, setDeletingDocumentId] = useState(null);
  const [followupNote, setFollowupNote] = useState("");
  const [followupCallType, setFollowupCallType] = useState("");
  const [followupNextDate, setFollowupNextDate] = useState("");
  const [followupSaving, setFollowupSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/gem-crm/support/bids-payment-followups/${id}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Not found");
      const data = json.data;
      setRow({
        ...data,
        payment_status: normalizePaymentStatus(data.payment_status),
        order_id: String(data.order_id || "").trim(),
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
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const updateField = (name, value) => {
    setRow((r) => (r ? { ...r, [name]: value } : r));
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
    try {
      setFollowupSaving(true);
      const res = await fetch(`/api/gem-crm/support/bids-payment-followups/${id}/followups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          note,
          call_type: followupCallType,
          next_followup_date,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to save follow-up");
      setFollowupNote("");
      setFollowupCallType("");
      setFollowupNextDate(next_followup_date);
      setRow((r) => (r ? { ...r, next_followup_date } : r));
      toast.success("Follow-up saved");
      router.push(backHref);
    } catch (e) {
      toast.error(e.message || "Failed to save follow-up");
    } finally {
      setFollowupSaving(false);
    }
  };

  const onDeleteDocument = async (documentId) => {
    if (!id) return;
    if (!window.confirm("Remove this document? This cannot be undone.")) return;
    try {
      setDeletingDocumentId(documentId);
      const res = await fetch(
        `/api/gem-crm/support/bids-payment-followups/${id}/documents/${documentId}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Delete failed");
      setDocuments(json.data || []);
      toast.success("Document removed");
    } catch (err) {
      toast.error(err.message || "Delete failed");
    } finally {
      setDeletingDocumentId(null);
    }
  };

  const onUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const fd = new FormData();
      fd.append("file", file);
      fd.append("document_name", "Payment proof");
      const res = await fetch(`/api/gem-crm/support/bids-payment-followups/${id}/documents`, {
        method: "POST",
        body: fd,
      });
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
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" aria-hidden />
      </div>
    );
  }

  if (!row) {
    return (
      <p className="py-16 text-center text-slate-500">
        Not found. Only bids with submit status Order confirmed appear here.
      </p>
    );
  }

  return (
    <GemPaymentFollowupDetailView
      backLabel="GEM payment follow-up"
      onBack={() => router.push(backHref)}
      heroTitle={`Payment follow-up — ${row.link_code}`}
      sourceBadge="Bid (Order confirmed)"
      heroSubtitle="Track payment for this GEM bid."
      customerId={row.customer_id}
      department={row.department || {}}
      orderVariant="bid"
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
      onDeleteDocument={onDeleteDocument}
      deletingDocumentId={deletingDocumentId}
    />
  );
}