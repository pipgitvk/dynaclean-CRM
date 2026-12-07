import { ensureInstallationReportPrefillTables } from "@/lib/ensureInstallationReportPrefillTables";
import { parseInstallationManualMetaFromForm } from "@/lib/installationManualReportMeta";

function installationOutcomeSql(manualMeta) {
  if (manualMeta.installationOutcome === "incompleted") {
    return { fragment: ", status = 'PENDING'", params: [] };
  }
  return { fragment: "", params: [] };
}

/** Mirror google + date fields on service_records for dashboards that still read sr.* */
async function mirrorPrefillToServiceRecords(conn, serviceId, fields) {
  const {
    installationCompletionDate,
    completedByServiceEngineer,
    googleFeedbackCollected,
    googleFeedbackCollection,
    googleFeedbackProof,
    installationOutcome = null,
    installationReportFile = null,
    manualMeta = null,
  } = fields;

  const { fragment, params: outcomeParams } = manualMeta
    ? installationOutcomeSql(manualMeta)
    : { fragment: "", params: [] };

  const sets = [
    "installation_completion_date = ?",
    "completed_by_service_engineer = ?",
    "google_feedback_collected = ?",
    "google_feedback_collection = ?",
    "google_feedback_proof = ?",
  ];
  const values = [
    installationCompletionDate,
    completedByServiceEngineer,
    googleFeedbackCollected,
    googleFeedbackCollection,
    googleFeedbackProof || null,
  ];

  if (installationOutcome != null) {
    sets.push("installation_outcome = ?");
    values.push(installationOutcome);
  }
  if (installationReportFile != null) {
    sets.push("installation_report = ?");
    values.push(installationReportFile);
  }

  await conn.execute(
    `UPDATE service_records SET ${sets.join(", ")}${fragment} WHERE service_id = ?`,
    [...values, ...outcomeParams, serviceId],
  );
}

export async function loadInstallationReportPrefill(conn, serviceId, { serviceRow = null } = {}) {
  await ensureInstallationReportPrefillTables(conn);
  if (serviceRow) {
    await backfillPrefillTablesFromServiceRecords(conn, serviceId, serviceRow);
  }
  const [[byVideo]] = await conn.execute(
    `SELECT * FROM installation_report_by_video WHERE service_id = ? LIMIT 1`,
    [serviceId],
  );
  const [[upload]] = await conn.execute(
    `SELECT * FROM installation_report_upload_prefill WHERE service_id = ? LIMIT 1`,
    [serviceId],
  );
  return {
    byVideo: byVideo || null,
    upload: upload || null,
  };
}

/** One-time style backfill for rows saved before dedicated tables existed. */
async function backfillPrefillTablesFromServiceRecords(conn, serviceId, row) {
  const [[byVideo]] = await conn.execute(
    `SELECT service_id FROM installation_report_by_video WHERE service_id = ? LIMIT 1`,
    [serviceId],
  );
  if (!byVideo?.service_id) {
    const outcome = String(row.installation_outcome || "")
      .trim()
      .toLowerCase();
    const looksLikeByVideo =
      row.installation_by_video_meta_at ||
      outcome === "completed" ||
      outcome === "incompleted";
    if (
      looksLikeByVideo &&
      row.installation_completion_date &&
      row.completed_by_service_engineer &&
      row.google_feedback_collected
    ) {
      await conn.execute(
        `INSERT IGNORE INTO installation_report_by_video (
            service_id,
            installation_completion_date,
            completed_by_service_engineer,
            google_feedback_collected,
            google_feedback_collection,
            google_feedback_proof,
            installation_outcome,
            created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          serviceId,
          row.installation_completion_date,
          row.completed_by_service_engineer,
          row.google_feedback_collected,
          row.google_feedback_collection || null,
          row.google_feedback_proof || null,
          outcome || "completed",
          row.installation_by_video_meta_at || new Date(),
        ],
      );
    }
  }

  const [[uploadRow]] = await conn.execute(
    `SELECT service_id FROM installation_report_upload_prefill WHERE service_id = ? LIMIT 1`,
    [serviceId],
  );
  const reportFile = String(row.installation_report || "").trim();
  if (
    !uploadRow?.service_id &&
    reportFile &&
    reportFile !== "uploadFO" &&
    row.installation_completion_date &&
    row.completed_by_service_engineer &&
    row.google_feedback_collected &&
    !byVideo?.service_id
  ) {
    const [[byAfter]] = await conn.execute(
      `SELECT service_id FROM installation_report_by_video WHERE service_id = ? LIMIT 1`,
      [serviceId],
    );
    if (!byAfter?.service_id) {
      await conn.execute(
        `INSERT IGNORE INTO installation_report_upload_prefill (
            service_id,
            installation_completion_date,
            completed_by_service_engineer,
            google_feedback_collected,
            google_feedback_collection,
            google_feedback_proof,
            uploaded_report_file
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          serviceId,
          row.installation_completion_date,
          row.completed_by_service_engineer,
          row.google_feedback_collected,
          row.google_feedback_collection || null,
          row.google_feedback_proof || null,
          reportFile.split(",")[0].trim(),
        ],
      );
    }
  }
}

export function hasInstallationByVideoPrefill(prefill) {
  return Boolean(prefill?.byVideo?.service_id);
}

export function mergeServiceRowWithPrefill(row, prefill) {
  if (!row) return null;
  const bv = prefill?.byVideo;
  const up = prefill?.upload;
  return {
    ...row,
    installation_completion_date:
      bv?.installation_completion_date ||
      up?.installation_completion_date ||
      row.installation_completion_date,
    completed_by_service_engineer:
      bv?.completed_by_service_engineer ||
      up?.completed_by_service_engineer ||
      row.completed_by_service_engineer,
    google_feedback_collected:
      bv?.google_feedback_collected ||
      up?.google_feedback_collected ||
      row.google_feedback_collected,
    google_feedback_collection:
      bv?.google_feedback_collection ||
      up?.google_feedback_collection ||
      row.google_feedback_collection,
    google_feedback_proof:
      bv?.google_feedback_proof || up?.google_feedback_proof || row.google_feedback_proof,
    installation_outcome: bv?.installation_outcome || row.installation_outcome,
    installation_by_video_meta_at: bv?.created_at || row.installation_by_video_meta_at,
    installation_report: up?.uploaded_report_file || row.installation_report,
    installation_report_by_video: bv,
    installation_report_upload_prefill: up,
  };
}

export function existingGoogleFeedbackProofForPrefill(row, prefill) {
  return (
    String(prefill?.byVideo?.google_feedback_proof || "").trim() ||
    String(prefill?.upload?.google_feedback_proof || "").trim() ||
    String(row?.google_feedback_proof || "").trim()
  );
}

export async function saveInstallationReportByVideo(
  conn,
  serviceId,
  formData,
  { existingProof = "", createdBy = "", saveAttachment } = {},
) {
  await ensureInstallationReportPrefillTables(conn);
  if (typeof saveAttachment !== "function") {
    return { error: "Attachment saver not configured." };
  }

  const manualMeta = parseInstallationManualMetaFromForm(formData);
  if (!manualMeta.installationCompletionDate) {
    return { error: "Installation completion date is required." };
  }
  if (!manualMeta.completedByServiceEngineer) {
    return { error: "Completed by service engineer is required." };
  }
  if (!manualMeta.installationOutcome) {
    return { error: "Select installation status (Completed or Incompleted)." };
  }

  const gf = await resolveGoogleFeedbackFromFormShared(formData, serviceId, existingProof, {
    saveAttachment,
  });
  if (gf.error) return gf;

  const createdByVal = String(createdBy || "").trim() || null;
  await conn.execute(
    `INSERT INTO installation_report_by_video (
        service_id,
        installation_completion_date,
        completed_by_service_engineer,
        google_feedback_collected,
        google_feedback_collection,
        google_feedback_proof,
        installation_outcome,
        created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        installation_completion_date = VALUES(installation_completion_date),
        completed_by_service_engineer = VALUES(completed_by_service_engineer),
        google_feedback_collected = VALUES(google_feedback_collected),
        google_feedback_collection = VALUES(google_feedback_collection),
        google_feedback_proof = VALUES(google_feedback_proof),
        installation_outcome = VALUES(installation_outcome),
        created_by = COALESCE(VALUES(created_by), created_by)`,
    [
      serviceId,
      manualMeta.installationCompletionDate,
      manualMeta.completedByServiceEngineer,
      gf.manualMeta.googleFeedbackCollected,
      gf.googleFeedbackCollection,
      gf.googleFeedbackProof || null,
      manualMeta.installationOutcome,
      createdByVal,
    ],
  );

  await mirrorPrefillToServiceRecords(conn, serviceId, {
    installationCompletionDate: manualMeta.installationCompletionDate,
    completedByServiceEngineer: manualMeta.completedByServiceEngineer,
    googleFeedbackCollected: gf.manualMeta.googleFeedbackCollected,
    googleFeedbackCollection: gf.googleFeedbackCollection,
    googleFeedbackProof: gf.googleFeedbackProof,
    installationOutcome: manualMeta.installationOutcome,
    manualMeta,
  });

  return { ok: true };
}

export async function saveInstallationReportUploadPrefill(
  conn,
  serviceId,
  formData,
  uploadedReportFile,
  { existingProof = "", createdBy = "", saveAttachment } = {},
) {
  await ensureInstallationReportPrefillTables(conn);
  if (typeof saveAttachment !== "function") {
    return { error: "Attachment saver not configured." };
  }

  const manualMeta = parseInstallationManualMetaFromForm(formData);
  if (!manualMeta.installationCompletionDate) {
    return { error: "Installation completion date is required." };
  }
  if (!manualMeta.completedByServiceEngineer) {
    return { error: "Completed by service engineer is required." };
  }
  if (!uploadedReportFile) {
    return { error: "Upload report file is required." };
  }

  const gf = await resolveGoogleFeedbackFromFormShared(formData, serviceId, existingProof, {
    saveAttachment,
  });
  if (gf.error) return gf;

  const createdByVal = String(createdBy || "").trim() || null;
  await conn.execute(
    `INSERT INTO installation_report_upload_prefill (
        service_id,
        installation_completion_date,
        completed_by_service_engineer,
        google_feedback_collected,
        google_feedback_collection,
        google_feedback_proof,
        uploaded_report_file,
        created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        installation_completion_date = VALUES(installation_completion_date),
        completed_by_service_engineer = VALUES(completed_by_service_engineer),
        google_feedback_collected = VALUES(google_feedback_collected),
        google_feedback_collection = VALUES(google_feedback_collection),
        google_feedback_proof = VALUES(google_feedback_proof),
        uploaded_report_file = VALUES(uploaded_report_file),
        created_by = COALESCE(VALUES(created_by), created_by)`,
    [
      serviceId,
      manualMeta.installationCompletionDate,
      manualMeta.completedByServiceEngineer,
      gf.manualMeta.googleFeedbackCollected,
      gf.googleFeedbackCollection,
      gf.googleFeedbackProof || null,
      uploadedReportFile,
      createdByVal,
    ],
  );

  await mirrorPrefillToServiceRecords(conn, serviceId, {
    installationCompletionDate: manualMeta.installationCompletionDate,
    completedByServiceEngineer: manualMeta.completedByServiceEngineer,
    googleFeedbackCollected: gf.manualMeta.googleFeedbackCollected,
    googleFeedbackCollection: gf.googleFeedbackCollection,
    googleFeedbackProof: gf.googleFeedbackProof,
    installationReportFile: uploadedReportFile,
  });

  return { ok: true };
}

async function resolveGoogleFeedbackFromFormShared(
  formData,
  serviceId,
  existingProof,
  { saveAttachment },
) {
  const manualMeta = parseInstallationManualMetaFromForm(formData);
  if (!manualMeta.googleFeedbackCollected) {
    return { error: "Please select Yes or No for Google feedback collected." };
  }
  let googleFeedbackProof = String(existingProof || "").trim();
  let googleFeedbackCollection = manualMeta.googleFeedbackCollection;

  if (manualMeta.googleFeedbackCollected === "yes") {
    if (!googleFeedbackCollection) {
      googleFeedbackCollection = "collected_at_site_by_engineer";
    }
    const gfFile = formData.get("google_feedback_file");
    if (gfFile && typeof gfFile !== "string" && gfFile.size > 0) {
      const gfSaved = await saveAttachment(gfFile, serviceId, "google-feedback");
      if (gfSaved.error) return { error: gfSaved.error };
      googleFeedbackProof = gfSaved.fileName;
    } else if (!googleFeedbackProof) {
      return {
        error: "Google feedback proof upload is required when feedback is Yes.",
      };
    }
  } else {
    googleFeedbackProof = "";
    googleFeedbackCollection = "not_collected";
  }

  return { manualMeta, googleFeedbackProof, googleFeedbackCollection };
}