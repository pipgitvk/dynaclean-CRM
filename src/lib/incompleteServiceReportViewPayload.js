import { fetchIncompleteServiceReportById } from "@/lib/incompleteServiceReportsQueries";
import { parseIsrTrainees } from "@/lib/incompleteServiceReportDisplay";
import { parseIncompleteServiceReportSparesList } from "@/lib/incompleteServiceReportsHub";

function normalizeChecklistForView(raw) {
  const items = parseIncompleteServiceReportSparesList(raw);
  if (items.length) return items.join(",");
  return String(raw ?? "").trim();
}

function pickStr(...values) {
  for (const v of values) {
    const s = v != null ? String(v).trim() : "";
    if (s) return s;
  }
  return "";
}

function traineesJsonToInstallFields(traineesJson) {
  const rows = parseIsrTrainees(traineesJson);
  if (!rows.length) return {};
  const names = [];
  const designations = [];
  const contacts = [];
  for (const row of rows) {
    if (row && typeof row === "object") {
      names.push(pickStr(row.name, row.trainee_name, row.full_name));
      designations.push(pickStr(row.designation, row.department, row.dept));
      contacts.push(pickStr(row.contact, row.mobile, row.phone));
    } else {
      names.push(pickStr(row));
    }
  }
  const out = {};
  if (names.some(Boolean)) out.trainee_names = names.join(",");
  if (designations.some(Boolean)) out.trainee_departments = designations.join(",");
  if (contacts.some(Boolean)) out.trainee_contacts = contacts.join(",");
  return out;
}

function mergeIsrWithServiceReportFallback(isr, serviceReport, serviceRecord) {
  if (!serviceReport && !serviceRecord) return isr || {};
  const isrRow = isr || {};
  const srep = serviceReport || {};
  const sr = serviceRecord || {};
  return {
    ...isrRow,
    checklist: pickStr(isrRow.checklist, srep.checklist),
    nature_of_complaint: pickStr(isrRow.nature_of_complaint, srep.nature_of_complaint),
    observation: pickStr(isrRow.observation, srep.observation),
    action_taken: pickStr(isrRow.action_taken, srep.action_taken),
    spare_replaced: pickStr(isrRow.spare_replaced, srep.spare_replaced),
    spare_to_be_replaced: pickStr(isrRow.spare_to_be_replaced, srep.spare_to_be_replaced),
    service_rating: pickStr(isrRow.service_rating, srep.service_rating),
    customer_feedback: pickStr(isrRow.customer_feedback, srep.customer_feedback),
    authorized_person_name: pickStr(isrRow.authorized_person_name, srep.authorized_person_name),
    authorized_person_sign: pickStr(
      isrRow.authorized_person_sign,
      srep.authorized_person_sign,
      sr.authorised_person_sign,
      sr.authorized_person_sign,
    ),
    authorized_person_designation: pickStr(
      isrRow.authorized_person_designation,
      srep.authorized_person_designation,
    ),
    authorized_person_mobile: pickStr(
      isrRow.authorized_person_mobile,
      srep.authorized_person_mobile,
    ),
    customer_name: pickStr(isrRow.customer_name, srep.customer_name),
    customer_sign: pickStr(
      isrRow.customer_sign,
      srep.customer_sign,
      sr.customer_sign,
    ),
    customer_designation: pickStr(isrRow.customer_designation, srep.customer_designation),
    customer_mobile: pickStr(isrRow.customer_mobile, srep.customer_mobile),
    defects_on_inspection: pickStr(isrRow.defects_on_inspection, srep.defects_on_inspection),
    engineer_remarks: pickStr(isrRow.engineer_remarks, srep.engineer_remarks),
    engineer_notes: pickStr(isrRow.engineer_notes, srep.engineer_notes),
  };
}

/** Map incomplete_service_reports snapshot → view-service-report API shape. */
export function buildRecordFromIncompleteServiceReport(isr, serviceRecord, serviceReport = null) {
  const mergedIsr = mergeIsrWithServiceReportFallback(isr, serviceReport, serviceRecord);
  const sr = serviceRecord || {};
  const status =
    pickStr(
      mergedIsr?.service_record_status,
      mergedIsr?.pending_status,
      mergedIsr?.engineer_status,
      sr.status,
    ) || sr.status;

  const checklistRaw = mergedIsr?.checklist ?? sr.checklist;
  const spareToBe = pickStr(mergedIsr?.spare_to_be_replaced, sr.to_be_replaced);
  const checklistNorm = normalizeChecklistForView(checklistRaw);
  const extraFromChecklist = checklistNorm
    ? parseIncompleteServiceReportSparesList(checklistNorm).join(",")
    : "";

  return {
    ...sr,
    service_id: sr.service_id ?? mergedIsr?.service_id,
    service_type: pickStr(mergedIsr?.service_type, sr.service_type),
    serial_number: sr.serial_number,
    status,
    complaint_date: pickStr(mergedIsr?.service_date, sr.complaint_date),
    completed_date: pickStr(mergedIsr?.service_date, sr.completed_date),
    checklist: checklistNorm,
    nature_of_complaints: pickStr(mergedIsr?.nature_of_complaint, sr.nature_of_complaints),
    observation: pickStr(mergedIsr?.observation, sr.observation),
    action_taken: pickStr(mergedIsr?.action_taken, sr.action_taken),
    replaced: pickStr(mergedIsr?.spare_replaced, sr.replaced),
    to_be_replaced: pickStr(spareToBe, extraFromChecklist) || spareToBe,
    service_rate: pickStr(mergedIsr?.service_rating, sr.service_rate),
    feedback: pickStr(mergedIsr?.customer_feedback, sr.feedback),
    authorised_person_name: pickStr(
      mergedIsr?.authorized_person_name,
      sr.authorised_person_name,
    ),
    authorised_person_sign: pickStr(
      mergedIsr?.authorized_person_sign,
      sr.authorised_person_sign,
    ),
    authorised_person_designation: pickStr(
      mergedIsr?.authorized_person_designation,
      sr.authorised_person_designation,
    ),
    authorised_person_mobile: pickStr(
      mergedIsr?.authorized_person_mobile,
      sr.authorised_person_mobile,
    ),
    customer_name: pickStr(mergedIsr?.customer_name, sr.customer_name),
    customer_sign: pickStr(mergedIsr?.customer_sign, sr.customer_sign),
    customer_designation: pickStr(mergedIsr?.customer_designation, sr.customer_designation),
    customer_mobile: pickStr(mergedIsr?.customer_mobile, sr.customer_mobile),
    completion_remark: pickStr(
      mergedIsr?.engineer_notes,
      mergedIsr?.status_note,
      sr.completion_remark,
    ),
    isr_snapshot_id: mergedIsr?.id,
    report_db_id: mergedIsr?.id,
  };
}

export function buildInstallFromIncompleteServiceReport(isr, installationData, serviceReport = null) {
  const mergedIsr = mergeIsrWithServiceReportFallback(isr, serviceReport, null);
  const base = installationData && typeof installationData === "object" ? { ...installationData } : {};
  if (!mergedIsr || !Object.keys(mergedIsr).length) return base;
  return {
    ...base,
    ...traineesJsonToInstallFields(mergedIsr.trainees_json),
    defects_on_inspection: pickStr(mergedIsr.defects_on_inspection, base.defects_on_inspection),
    engineer_remarks: pickStr(mergedIsr.engineer_remarks, base.engineer_remarks),
    service_rating: pickStr(mergedIsr.service_rating, base.service_rating),
    customer_feedback: pickStr(mergedIsr.customer_feedback, base.customer_feedback),
    installation_date: pickStr(mergedIsr.service_date, base.installation_date),
  };
}

export async function loadIncompleteServiceReportViewPayload(serviceId, isrId, db) {
  const sid = Number(serviceId);
  const iid = Number(isrId);
  if (!Number.isFinite(sid) || sid <= 0 || !Number.isFinite(iid) || iid <= 0) {
    return null;
  }
  const isr = await fetchIncompleteServiceReportById(iid, db);
  if (!isr || Number(isr.service_id) !== sid) return null;
  return isr;
}