import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { ensureServiceReportStepsTable } from "@/lib/ensureServiceReportStepsTable";
import { ensureServiceRecordsInstallationManualColumns } from "@/lib/ensureServiceRecordsInstallationManualColumns";
import {
  canShowInstallationManualBackofficeFields,
  parseInstallationManualMetaFromForm,
} from "@/lib/installationManualReportMeta";
import {
  isServiceVideoCloudinaryEnabled,
  uploadServiceReportVideo,
} from "@/lib/uploadServiceReportVideo";
import { ensureInstallationReportPrefillTables } from "@/lib/ensureInstallationReportPrefillTables";
import {
  existingGoogleFeedbackProofForPrefill,
  hasInstallationByVideoPrefill,
  loadInstallationReportPrefill,
  mergeServiceRowWithPrefill,
  saveInstallationReportByVideo,
  saveInstallationReportUploadPrefill,
} from "@/lib/installationReportPrefillDb";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const VIDEO_STEPS = ["video_360", "video_problem", "video_damaged", "video_completion"];
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const MAX_MANUAL_REPORT_BYTES = 25 * 1024 * 1024;
const MANUAL_REPORT_EXT = new Set([".pdf", ".jpg", ".jpeg", ".png", ".webp"]);

const EXT_BY_MIME = {
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
  "video/3gpp": ".3gp",
  "video/3gpp2": ".3gp",
  "video/x-matroska": ".mkv",
  "video/x-msvideo": ".avi",
  "video/avi": ".avi",
};

function videoExtension(file) {
  const fromName = String(file?.name || "").match(/\.[a-z0-9]+$/i)?.[0]?.toLowerCase();
  const allowed = new Set([".mp4", ".mov", ".webm", ".3gp", ".mkv", ".m4v", ".avi"]);
  if (fromName && allowed.has(fromName)) return fromName;
  if (EXT_BY_MIME[file?.type]) return EXT_BY_MIME[file.type];
  if (String(file?.type || "").startsWith("video/")) return ".mp4";
  return null;
}

function manualReportExtension(file) {
  const fromName = String(file?.name || "").match(/\.[a-z0-9]+$/i)?.[0]?.toLowerCase();
  if (fromName && MANUAL_REPORT_EXT.has(fromName)) return fromName;
  const mime = String(file?.type || "").toLowerCase();
  if (mime === "application/pdf") return ".pdf";
  if (mime === "image/jpeg") return ".jpg";
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  return null;
}

async function saveManualAttachment(file, serviceId, namePrefix) {
  const ext = manualReportExtension(file);
  if (!ext) return { error: "Upload a PDF or image (jpg, png, webp)." };
  if (file.size > MAX_MANUAL_REPORT_BYTES) {
    return { error: "File is too large. Maximum size is 25 MB." };
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const fileName = `${namePrefix}-${serviceId}-${Date.now()}${ext}`;
  const uploadDir = path.join(process.cwd(), "public", "attachments");
  await mkdir(uploadDir, { recursive: true });
  await writeFile(path.join(uploadDir, fileName), buffer);
  return { fileName };
}

function installationOutcomeSql(manualMeta) {
  if (manualMeta.installationOutcome === "incompleted") {
    return { fragment: ", status = 'PENDING'", params: [] };
  }
  // "Completed" intent is stored in installation_outcome only — service_records.status
  // becomes COMPLETED only after installation_reports exists (complete-service submit).
  return { fragment: "", params: [] };
}

async function resolveGoogleFeedbackFromForm(formData, serviceId, existingProof) {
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
      const gfSaved = await saveManualAttachment(gfFile, serviceId, "google-feedback");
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

async function applyInstallationBackofficeMeta(
  conn,
  serviceId,
  formData,
  { requireOutcome = false, existingProof = "" } = {},
) {
  const manualMeta = parseInstallationManualMetaFromForm(formData);
  if (!manualMeta.installationCompletionDate) {
    return { error: "Installation completion date is required." };
  }
  if (!manualMeta.completedByServiceEngineer) {
    return { error: "Completed by service engineer is required." };
  }
  if (requireOutcome && !manualMeta.installationOutcome) {
    return { error: "Select installation status (Completed or Incompleted)." };
  }

  const gf = await resolveGoogleFeedbackFromForm(formData, serviceId, existingProof);
  if (gf.error) return gf;

  const { fragment, params: outcomeParams } = installationOutcomeSql(manualMeta);
  const installationOutcomeValue = manualMeta.installationOutcome || null;

  await conn.execute(
    `UPDATE service_records
     SET installation_completion_date = ?,
         completed_by_service_engineer = ?,
         google_feedback_collected = ?,
         google_feedback_collection = ?,
         google_feedback_proof = ?,
         installation_outcome = ?
         ${fragment}
     WHERE service_id = ?`,
    [
      manualMeta.installationCompletionDate,
      manualMeta.completedByServiceEngineer,
      gf.manualMeta.googleFeedbackCollected,
      gf.googleFeedbackCollection,
      gf.googleFeedbackProof || null,
      installationOutcomeValue,
      ...outcomeParams,
      serviceId,
    ],
  );

  return { ok: true, manualMeta: gf.manualMeta };
}

async function loadService(conn, serviceId) {
  const [[row]] = await conn.execute(
    `SELECT
        sr.service_id,
        sr.status,
        sr.complaint_summary,
        sr.complaint_number,
        sr.reg_date,
        sr.completed_date,
        sr.serial_number,
        sr.service_type,
        sr.assigned_to,
        sr.installation_report,
        sr.installation_completion_date,
        sr.completed_by_service_engineer,
        sr.google_feedback_collected,
        sr.google_feedback_collection,
        sr.google_feedback_proof,
        sr.installation_outcome,
        sr.installation_by_video_meta_at,
        s.video_360,
        s.video_problem,
        s.video_damaged,
        s.video_completion,
        s.work_started_at,
        s.work_completed_at
     FROM service_records sr
     LEFT JOIN service_report_steps s ON s.service_id = sr.service_id
     WHERE sr.service_id = ?`,
    [serviceId],
  );
  return row || null;
}

async function loadWarrantyProductForSerial(conn, serialNumber) {
  const serial = String(serialNumber || "").trim();
  if (!serial) return null;
  const [[row]] = await conn.execute(
    `SELECT product_name, model, customer_name, email, contact,
            customer_address, installed_address, installation_date,
            invoice_number, invoice_date, contact_person, site_person
     FROM warranty_products
     WHERE serial_number = ?
     LIMIT 1`,
    [serial],
  );
  return row || null;
}

function payloadFromRow(row, product = null) {
  return {
    service: {
      service_id: row.service_id,
      status: row.status,
      complaint_summary: row.complaint_summary,
      complaint_number: row.complaint_number || null,
      reg_date: row.reg_date || null,
      completed_date: row.completed_date || null,
      serial_number: row.serial_number,
      service_type: row.service_type,
      assigned_to: row.assigned_to,
      installation_report: row.installation_report || null,
      installation_completion_date: row.installation_completion_date || null,
      completed_by_service_engineer: row.completed_by_service_engineer || null,
      google_feedback_collected: row.google_feedback_collected || null,
      google_feedback_collection: row.google_feedback_collection || null,
      google_feedback_proof: row.google_feedback_proof || null,
      installation_outcome: row.installation_outcome || null,
      installation_by_video_meta_at: row.installation_by_video_meta_at || null,
      installation_report_by_video: row.installation_report_by_video || null,
      installation_report_upload_prefill: row.installation_report_upload_prefill || null,
    },
    product: product
      ? {
          product_name: product.product_name || "",
          model: product.model || "",
          customer_name: product.customer_name || "",
          email: product.email || "",
          contact: product.contact || "",
          customer_address: product.customer_address || "",
          installed_address: product.installed_address || "",
          installation_date: product.installation_date || "",
          invoice_number: product.invoice_number || "",
          invoice_date: product.invoice_date || "",
          contact_person: product.contact_person || "",
          site_person: product.site_person || "",
        }
      : null,
    steps: {
      video_360: row.video_360 || null,
      video_problem: row.video_problem || null,
      video_damaged: row.video_damaged || null,
      video_completion: row.video_completion || null,
      work_started_at: row.work_started_at || null,
      work_completed_at: row.work_completed_at || null,
    },
  };
}

function missingBefore(steps, action) {
  if (action === "video_problem" && !steps.video_360) return "Upload the 360° video first.";
  if (action === "video_damaged" && !steps.video_problem) return "Upload the problem video first.";
  if (action === "work_start" && !steps.video_damaged) return "Upload the damaged parts video first.";
  if (action === "work_complete" && !steps.work_started_at) return "Start the work first.";
  if (action === "video_completion" && !steps.work_completed_at) return "Mark the work completed first.";
  if (action === "google_feedback" && !steps.video_completion) {
    return "Upload the completion video first.";
  }
  return null;
}

export async function GET(_request, context) {
  const session = await getSessionPayload();
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { service_id: serviceId } = await context.params;
  if (!/^\d+$/.test(String(serviceId || ""))) {
    return NextResponse.json({ message: "Invalid service ID" }, { status: 400 });
  }

  try {
    const conn = await ensureServiceReportStepsTable();
    await ensureServiceRecordsInstallationManualColumns(conn);
    await ensureInstallationReportPrefillTables(conn);
    const row = await loadService(conn, serviceId);
    if (!row) {
      return NextResponse.json({ message: "Service not found" }, { status: 404 });
    }
    const prefill = await loadInstallationReportPrefill(conn, serviceId, { serviceRow: row });
    const merged = mergeServiceRowWithPrefill(row, prefill);
    const product = await loadWarrantyProductForSerial(conn, row.serial_number);
    return NextResponse.json({
      ...payloadFromRow(merged, product),
      viewer: {
        role: String(session.role ?? session.userRole ?? "").trim().toUpperCase(),
      },
    });
  } catch (error) {
    console.error("[service-report-steps GET]", error);
    return NextResponse.json({ message: "Failed to load service steps" }, { status: 500 });
  }
}

export async function POST(request, context) {
  const session = await getSessionPayload();
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { service_id: serviceId } = await context.params;
  if (!/^\d+$/.test(String(serviceId || ""))) {
    return NextResponse.json({ message: "Invalid service ID" }, { status: 400 });
  }

  try {
    const conn = await ensureServiceReportStepsTable();
    await ensureServiceRecordsInstallationManualColumns(conn);
    await ensureInstallationReportPrefillTables(conn);
    const existing = await loadService(conn, serviceId);
    if (!existing) {
      return NextResponse.json({ message: "Service not found" }, { status: 404 });
    }
    const prefillAtStart = await loadInstallationReportPrefill(conn, serviceId, {
      serviceRow: existing,
    });
    const createdBy = String(session.username || session.name || "").trim();

    const formData = await request.formData();
    const action = String(formData.get("action") || "");
    
    const isComplaintService = String(existing.service_type || "").trim().toUpperCase() === "COMPLAINT";
    const isInstallationService = String(existing.service_type || "").trim().toUpperCase() === "INSTALLATION";
    const isInstallationVideoAction = action === "installation_completion_video";
    const isManualInstallationReport = action === "manual_installation_report";
    const isInstallationByVideoMeta = action === "installation_by_video_meta";
    const isGoogleFeedbackAction = action === "google_feedback";

    if (
      (isInstallationVideoAction || isManualInstallationReport || isInstallationByVideoMeta) &&
      !isInstallationService
    ) {
      return NextResponse.json(
        { message: "This action is only for installation services." },
        { status: 400 },
      );
    }

    if (
      !isInstallationVideoAction &&
      !isManualInstallationReport &&
      !isInstallationByVideoMeta &&
      !isGoogleFeedbackAction &&
      !isComplaintService
    ) {
      return NextResponse.json(
        { message: "Video steps are only for complaint services." },
        { status: 400 },
      );
    }

    if (isGoogleFeedbackAction && !isComplaintService) {
      return NextResponse.json(
        { message: "Google feedback is only for complaint services." },
        { status: 400 },
      );
    }

    if (
      !isInstallationVideoAction &&
      !isManualInstallationReport &&
      !isInstallationByVideoMeta &&
      !isGoogleFeedbackAction
    ) {
      const current = payloadFromRow(existing).steps;
      const blocked = missingBefore(current, action);
      if (blocked) {
        return NextResponse.json({ message: blocked }, { status: 400 });
      }
    }

    if (isGoogleFeedbackAction) {
      const current = payloadFromRow(existing).steps;
      const blocked = missingBefore(current, action);
      if (blocked) {
        return NextResponse.json({ message: blocked }, { status: 400 });
      }
    }

    if (VIDEO_STEPS.includes(action)) {
      const file = formData.get("file");
      if (!file || typeof file === "string" || file.size <= 0) {
        return NextResponse.json({ message: "Choose a video to upload." }, { status: 400 });
      }
      if (file.size > MAX_VIDEO_BYTES) {
        return NextResponse.json({ message: "Video is too large. Maximum size is 200 MB." }, { status: 400 });
      }
      const ext = videoExtension(file);
      if (!ext) {
        return NextResponse.json({ message: "Upload a video file (mp4, mov, webm, or 3gp)." }, { status: 400 });
      }
      if (!isServiceVideoCloudinaryEnabled()) {
        return NextResponse.json({ message: "Cloudinary is not configured." }, { status: 500 });
      }

      const videoUrl = await uploadServiceReportVideo(
        Buffer.from(await file.arrayBuffer()),
        serviceId,
        action,
      );

      await conn.execute(
        `INSERT INTO service_report_steps (service_id, ${action})
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE ${action} = ?`,
        [serviceId, videoUrl, videoUrl],
      );
    } else if (isInstallationVideoAction) {
      const file = formData.get("file");
      if (!file || typeof file === "string" || file.size <= 0) {
        return NextResponse.json({ message: "Choose a video to upload." }, { status: 400 });
      }
      if (file.size > MAX_VIDEO_BYTES) {
        return NextResponse.json({ message: "Video is too large. Maximum size is 200 MB." }, { status: 400 });
      }
      const ext = videoExtension(file);
      if (!ext) {
        return NextResponse.json({ message: "Upload a video file (mp4, mov, webm, or 3gp)." }, { status: 400 });
      }
      if (!isServiceVideoCloudinaryEnabled()) {
        return NextResponse.json({ message: "Cloudinary is not configured." }, { status: 500 });
      }

      const videoUrl = await uploadServiceReportVideo(
        Buffer.from(await file.arrayBuffer()),
        serviceId,
        "installation_completion_video",
      );

      // Store in video_completion field (reusing existing column for consistency)
      await conn.execute(
        `INSERT INTO service_report_steps (service_id, video_completion)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE video_completion = ?`,
        [serviceId, videoUrl, videoUrl],
      );

      const reportFlow = String(formData.get("report_flow") || "").trim().toLowerCase();
      const requireOutcome = reportFlow === "video";
      const hasMeta =
        requireOutcome ||
        reportFlow === "upload" ||
        formData.get("installation_completion_date") ||
        formData.get("completed_by_service_engineer");
      if (hasMeta) {
        const applied = await applyInstallationBackofficeMeta(conn, serviceId, formData, {
          requireOutcome,
          existingProof: existing.google_feedback_proof,
        });
        if (applied.error) {
          return NextResponse.json({ message: applied.error }, { status: 400 });
        }
      }
    } else if (isManualInstallationReport) {
      const uploadReportFlow = String(formData.get("report_flow") || "")
        .trim()
        .toLowerCase();
      if (uploadReportFlow === "upload" && hasInstallationByVideoPrefill(prefillAtStart)) {
        return NextResponse.json(
          { message: "Upload report is not available after by-video details are saved." },
          { status: 409 },
        );
      }
      const file = formData.get("file");
      if (!file || typeof file === "string" || file.size <= 0) {
        return NextResponse.json({ message: "Choose a report file to upload." }, { status: 400 });
      }
      if (file.size > MAX_MANUAL_REPORT_BYTES) {
        return NextResponse.json({ message: "File is too large. Maximum size is 25 MB." }, { status: 400 });
      }
      const ext = manualReportExtension(file);
      if (!ext) {
        return NextResponse.json(
          { message: "Upload a PDF or image (jpg, png, webp)." },
          { status: 400 },
        );
      }

      const manualSaved = await saveManualAttachment(file, serviceId, "manual-install");
      if (manualSaved.error) {
        return NextResponse.json({ message: manualSaved.error }, { status: 400 });
      }
      const fileName = manualSaved.fileName;

      const viewerRole = String(session.role ?? session.userRole ?? "")
        .trim()
        .toUpperCase();
      const reportFlow = String(formData.get("report_flow") || "").trim().toLowerCase();
      const existingProof = existingGoogleFeedbackProofForPrefill(existing, prefillAtStart);

      if (reportFlow === "upload") {
        if (prefillAtStart.upload?.service_id) {
          return NextResponse.json(
            { message: "Upload report prefill was already saved for this service." },
            { status: 409 },
          );
        }
        const saved = await saveInstallationReportUploadPrefill(
          conn,
          serviceId,
          formData,
          fileName,
          {
            existingProof,
            createdBy,
            saveAttachment: saveManualAttachment,
          },
        );
        if (saved.error) {
          return NextResponse.json({ message: saved.error }, { status: 400 });
        }
      } else {
        const requireOutcome = reportFlow === "video";
        const structuredManual = reportFlow === "video" || reportFlow === "upload";
        const backofficeManual =
          canShowInstallationManualBackofficeFields(viewerRole) || structuredManual;

        if (backofficeManual) {
          const applied = await applyInstallationBackofficeMeta(conn, serviceId, formData, {
            requireOutcome,
            existingProof,
          });
          if (applied.error) {
            return NextResponse.json({ message: applied.error }, { status: 400 });
          }
          await conn.execute(
            `UPDATE service_records SET installation_report = ? WHERE service_id = ?`,
            [fileName, serviceId],
          );
        } else {
          await conn.execute(
            `UPDATE service_records
             SET installation_report = ?
             WHERE service_id = ?`,
            [fileName, serviceId],
          );
        }
      }
      await conn.execute(`INSERT IGNORE INTO service_reports (service_id) VALUES (?)`, [serviceId]);
    } else if (isInstallationByVideoMeta) {
      if (hasInstallationByVideoPrefill(prefillAtStart)) {
        return NextResponse.json(
          { message: "By-video details were already saved for this service." },
          { status: 409 },
        );
      }
      const reportFlow = String(formData.get("report_flow") || "").trim().toLowerCase();
      if (reportFlow !== "video") {
        return NextResponse.json({ message: "Invalid report flow." }, { status: 400 });
      }
      const saved = await saveInstallationReportByVideo(conn, serviceId, formData, {
        existingProof: existingGoogleFeedbackProofForPrefill(existing, prefillAtStart),
        createdBy,
        saveAttachment: saveManualAttachment,
      });
      if (saved.error) {
        return NextResponse.json({ message: saved.error }, { status: 400 });
      }
      await conn.execute(`INSERT IGNORE INTO service_reports (service_id) VALUES (?)`, [serviceId]);
    } else if (isGoogleFeedbackAction) {
      const manualMeta = parseInstallationManualMetaFromForm(formData);
      if (!manualMeta.googleFeedbackCollected) {
        return NextResponse.json(
          { message: "Please select Yes or No for Google feedback collected." },
          { status: 400 },
        );
      }
      let googleFeedbackProof = String(existing.google_feedback_proof || "").trim();
      let googleFeedbackCollection = manualMeta.googleFeedbackCollection;

      if (manualMeta.googleFeedbackCollected === "yes") {
        if (!googleFeedbackCollection) {
          return NextResponse.json(
            { message: "Please select Google feedback collection status." },
            { status: 400 },
          );
        }
        const gfFile = formData.get("google_feedback_file");
        if (gfFile && typeof gfFile !== "string" && gfFile.size > 0) {
          const gfSaved = await saveManualAttachment(gfFile, serviceId, "google-feedback");
          if (gfSaved.error) {
            return NextResponse.json({ message: gfSaved.error }, { status: 400 });
          }
          googleFeedbackProof = gfSaved.fileName;
        } else if (!googleFeedbackProof) {
          return NextResponse.json(
            { message: "Google feedback proof upload is required when feedback is Yes." },
            { status: 400 },
          );
        }
      } else {
        googleFeedbackProof = "";
        googleFeedbackCollection = "not_collected";
      }

      await conn.execute(
        `UPDATE service_records
         SET google_feedback_collected = ?,
             google_feedback_collection = ?,
             google_feedback_proof = ?
         WHERE service_id = ?`,
        [
          manualMeta.googleFeedbackCollected,
          googleFeedbackCollection,
          googleFeedbackProof || null,
          serviceId,
        ],
      );
    } else if (action === "work_start") {
      await conn.execute(
        `INSERT INTO service_report_steps (service_id, work_started_at)
         VALUES (?, NOW())
         ON DUPLICATE KEY UPDATE work_started_at = IFNULL(work_started_at, NOW())`,
        [serviceId],
      );
      if (String(existing.status || "").toUpperCase() !== "COMPLETED") {
        await conn.execute(
          `UPDATE service_records SET status = 'WORKED' WHERE service_id = ?`,
          [serviceId],
        );
      }
    } else if (action === "work_complete") {
      await conn.execute(
        `INSERT INTO service_report_steps (service_id, work_completed_at)
         VALUES (?, NOW())
         ON DUPLICATE KEY UPDATE work_completed_at = IFNULL(work_completed_at, NOW())`,
        [serviceId],
      );
    } else {
      return NextResponse.json({ message: "Unknown step." }, { status: 400 });
    }

    const row = await loadService(conn, serviceId);
    const prefill = await loadInstallationReportPrefill(conn, serviceId, { serviceRow: row });
    const merged = mergeServiceRowWithPrefill(row, prefill);
    const product = await loadWarrantyProductForSerial(conn, row?.serial_number);
    return NextResponse.json({
      ...payloadFromRow(merged, product),
      viewer: {
        role: String(session.role ?? session.userRole ?? "").trim().toUpperCase(),
      },
    });
  } catch (error) {
    console.error("[service-report-steps POST]", error);
    return NextResponse.json({ message: "Could not save this step." }, { status: 500 });
  }
}
