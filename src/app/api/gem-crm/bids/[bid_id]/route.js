import { NextResponse } from "next/server";
import { withPool } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { parseFormData } from "@/lib/parseForm";
import { resolveGemCrmEmployeeId, isGemCrmAdmin } from "@/lib/gemCrmAuth";
import { canManageGemSupportSubmission } from "@/lib/gemSupportSubmissionManage";
import {
  BID_DOCUMENT_PARSE_OPTIONS,
  normalizeFormidableFiles,
  parseBidDocuments,
  stringifyBidDocuments,
} from "@/lib/bidDocuments";
import { v2 as cloudinary } from "cloudinary";
import fs from "fs/promises";
import path from "path";

// Cloudinary config
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "bid-documents");

// Helper function to check if file is an image
function isImageFile(file) {
  const fileName = file.originalFilename || file.newFilename || "";
  const mimeType = file.mimetype || "";
  const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp'];
  const extension = fileName.toLowerCase().split('.').pop();
  return mimeType.startsWith('image/') || imageExtensions.includes(`.${extension}`);
}

// Helper function to save bid document (images to Cloudinary, PDFs locally)
async function saveBidDocument(file, index = 0) {
  if (!file || !file.filepath || !file.originalFilename) {
    throw new Error("File is missing or invalid");
  }

  // If it's an image, upload to Cloudinary
  if (isImageFile(file)) {
    const buffer = await fs.readFile(file.filepath);
    
    const upload = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        { 
          folder: 'bid-documents',
          resource_type: "auto"
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result.secure_url);
        }
      ).end(buffer);
    });
    
    console.log("✅ Bid image uploaded to Cloudinary:", upload);
    return upload;
  }

  // For PDFs and other documents, save locally
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const fileName = `${Date.now()}-${index}-${file.originalFilename}`;
  const targetPath = path.join(UPLOAD_DIR, fileName);

  try {
    const fileContent = await fs.readFile(file.filepath);
    await fs.writeFile(targetPath, fileContent);
    console.log("✅ Bid document saved locally:", targetPath);
    return `/uploads/bid-documents/${fileName}`;
  } finally {
    await fs.unlink(file.filepath).catch((err) => {
      console.error("Failed to delete temp file:", err);
    });
  }
}

async function deleteStoredBidFile(documentFile) {
  if (!documentFile) return;

  if (documentFile.includes("cloudinary.com")) {
    try {
      const urlObj = new URL(documentFile);
      const pathname = urlObj.pathname;
      const parts = pathname.split("/");
      const versionIndex = parts.findIndex((p) => p.startsWith("v"));
      if (versionIndex !== -1 && versionIndex < parts.length - 1) {
        const publicIdWithFolder = parts.slice(versionIndex + 1).join("/").replace(/\.[^/.]+$/, "");
        await cloudinary.uploader.destroy(publicIdWithFolder, { resource_type: "auto" });
        console.log("✅ Deleted bid document from Cloudinary:", publicIdWithFolder);
      }
    } catch (err) {
      console.error("Failed to delete bid document from Cloudinary:", err);
    }
  } else if (documentFile.startsWith("/uploads/")) {
    const oldPath = path.join(process.cwd(), "public", documentFile);
    await fs.unlink(oldPath).catch(() => {});
  }
}

// GET - Get single bid by ID
export async function GET(req, { params }) {
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Handle async params in Next.js 15+
    const resolvedParams = await params;
    const bid_id = resolvedParams.bid_id;

    if (!bid_id) {
      return NextResponse.json({ error: "Bid ID is required" }, { status: 400 });
    }

    const result = await withPool(async (conn) => {
      const currentEmpId = await resolveGemCrmEmployeeId(payload);

      // Build WHERE clause for filtering
      let whereClause = "WHERE b.bid_id = ?";
      let queryParams = [bid_id];

      let reportingManagerMayView = false;
      if (!isGemCrmAdmin(payload.role)) {
        const [rmProbe] = await conn.execute(
          `SELECT b.*,
            COALESCE(
              NULLIF(TRIM(gem_bid_cb_emp.username), ''),
              NULLIF(TRIM(gem_bid_cb_rep.username), '')
            ) AS created_by_username
           FROM bids b
           LEFT JOIN emplist gem_bid_cb_emp ON (
             gem_bid_cb_emp.empId = b.created_by
             OR gem_bid_cb_emp.client_index = b.created_by
           )
           LEFT JOIN rep_list gem_bid_cb_rep ON gem_bid_cb_rep.empId = b.created_by
           WHERE b.bid_id = ?
           LIMIT 1`,
          [bid_id],
        );
        if (rmProbe[0]) {
          reportingManagerMayView = await canManageGemSupportSubmission(
            payload,
            rmProbe[0],
          );
        }
      }

      if (!isGemCrmAdmin(payload.role) && !reportingManagerMayView) {
        if (currentEmpId) {
          whereClause += " AND b.assigned_employee_id = ?";
          queryParams.push(currentEmpId);
        } else {
          const username = payload?.username;
          if (username) {
            const empRows = await resolveGemCrmEmployeeId({ username });
            if (empRows) {
              whereClause += " AND b.assigned_employee_id = ?";
              queryParams.push(empRows);
            }
          }
        }
      }

      // Ensure RA columns exist in database
      const columnsToCheck = [
        { name: 'ra_participated', type: 'ENUM("yes", "no") DEFAULT "no"' },
        { name: 'ra_start_date', type: 'DATE NULL' },
        { name: 'ra_end_date', type: 'DATE NULL' },
        { name: 'ra_last_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'customer_id', type: 'VARCHAR(255) NULL' },
        { name: 'sd_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'ld_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'epbg_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'tds_under_ita', type: 'DECIMAL(10,2) NULL' },
        { name: 'tds_under_gst', type: 'DECIMAL(10,2) NULL' },
        { name: 'other_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'l1_level', type: 'VARCHAR(50) NULL' },
        { name: 'l1_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'l2_level', type: 'VARCHAR(50) NULL' },
        { name: 'l2_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'l3_level', type: 'VARCHAR(50) NULL' },
        { name: 'l3_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'selected_level', type: 'VARCHAR(10) NULL' },
        { name: 'dept_company', type: 'VARCHAR(255) NULL' },
        { name: 'dept_client_name', type: 'VARCHAR(255) NULL' },
        { name: 'dept_contact', type: 'VARCHAR(128) NULL' },
        { name: 'dept_email', type: 'VARCHAR(255) NULL' },
        { name: 'call_status', type: "ENUM('call', 'message', 'mail', 'google_meet') NULL" },
        {
          name: 'bid_employee_type',
          type: "ENUM('current_employee', 'old_employee') NULL",
        },
      ];

      const [tableInfo] = await conn.execute("DESCRIBE bids");
      const existingColumns = tableInfo.map(row => row.Field);

      for (const { name, type } of columnsToCheck) {
        if (!existingColumns.includes(name)) {
          try {
            await conn.execute(`ALTER TABLE bids ADD COLUMN ${name} ${type}`);
            console.log(`✅ Added column ${name} to bids table`);
          } catch (alterError) {
            console.error(`❌ Failed to add column ${name}:`, alterError.message);
          }
        }
      }

      // Get bid details with safe joins
      let bids = [];
      try {
        const [bidsResult] = await conn.execute(
          `SELECT b.*, 
            e.username as assigned_employee_name,
            e.empId as assigned_employee_empid,
            e.email as assigned_employee_email,
            dd.party_name as dd_party_name,
            dd.amount as dd_amount,
            dd.status as dd_status,
            dd.dd_number as dd_number,
            dd.bg_number as dd_bg_number
          FROM bids b
          LEFT JOIN emplist e ON b.assigned_employee_id = e.empId
          LEFT JOIN dd_management dd ON b.dd_id = dd.id
          ${whereClause}`,
          queryParams
        );
        bids = bidsResult;
      } catch (e) {
        console.log("Bid details query with joins failed, trying with only emplist:", e.message);
        try {
          const [bidsResult] = await conn.execute(
            `SELECT b.*, 
              e.username as assigned_employee_name,
              e.empId as assigned_employee_empid,
              e.email as assigned_employee_email
            FROM bids b
            LEFT JOIN emplist e ON b.assigned_employee_id = e.empId
            ${whereClause}`,
            queryParams
          );
          bids = bidsResult;
        } catch (e2) {
          console.log("Bid details query with emplist also failed, trying without joins:", e2.message);
          const [bidsResult] = await conn.execute(
            `SELECT b.*
            FROM bids b
            ${whereClause}`,
            queryParams
          );
          bids = bidsResult;
        }
      }

      if (bids.length === 0) {
        return { notFound: true };
      }

      bids[0].bid_documents = parseBidDocuments(bids[0].bid_document);

      // Get bid documents (safe query)
      let documents = [];
      try {
        const [docsResult] = await conn.execute(
          `SELECT bd.*, e.username as uploaded_by_name
           FROM bid_documents bd
           LEFT JOIN emplist e ON bd.uploaded_by = e.empId
           WHERE bd.bid_id = ?
           ORDER BY bd.created_at DESC`,
          [bid_id]
        );
        documents = docsResult;
      } catch (e) {
        console.log("Bid documents query failed, trying without emplist:", e.message);
        const [docsResult] = await conn.execute(
          `SELECT bd.*
           FROM bid_documents bd
           WHERE bd.bid_id = ?
           ORDER BY bd.created_at DESC`,
          [bid_id]
        );
        documents = docsResult;
      }

      // Get bid logs (safe query)
      let logs = [];
      try {
        const [logsResult] = await conn.execute(
          `SELECT bl.*, e.username as updated_by_name
           FROM bid_logs bl
           LEFT JOIN emplist e ON bl.updated_by = e.empId
           WHERE bl.bid_id = ?
           ORDER BY bl.created_at DESC`,
          [bid_id]
        );
        logs = logsResult;
      } catch (e) {
        console.log("Bid logs query failed, trying without emplist:", e.message);
        const [logsResult] = await conn.execute(
          `SELECT bl.*
           FROM bid_logs bl
           WHERE bl.bid_id = ?
           ORDER BY bl.created_at DESC`,
          [bid_id]
        );
        logs = logsResult;
      }

      return { bids, documents, logs };
    });

    if (result.notFound) {
      return NextResponse.json({ error: "Bid not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: result.bids[0],
      documents: result.documents,
      logs: result.logs,
    });
  } catch (error) {
    console.error("Error fetching bid:", error);
    return NextResponse.json(
      { error: error.message, success: false },
      { status: 500 }
    );
  }
}

// PUT - Update bid
export async function PUT(req, { params }) {
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Handle async params in Next.js 15+
    const resolvedParams = await params;
    const bid_id = resolvedParams.bid_id;

    if (!bid_id) {
      return NextResponse.json({ error: "Bid ID is required" }, { status: 400 });
    }
    const { fields, files } = await parseFormData(req, BID_DOCUMENT_PARSE_OPTIONS);
    
    // Normalize field values
    for (const key in fields) {
      if (Array.isArray(fields[key])) {
        fields[key] = fields[key][0];
      }
    }

    const result = await withPool(async (conn) => {
      const currentEmpId = await resolveGemCrmEmployeeId(payload);

      // Build WHERE clause for filtering
      let whereClause = "WHERE bid_id = ?";
      let queryParams = [bid_id];

      let reportingManagerMayEdit = false;
      if (!isGemCrmAdmin(payload.role)) {
        const [rmProbe] = await conn.execute(
          `SELECT b.*,
            COALESCE(
              NULLIF(TRIM(gem_bid_cb_emp.username), ''),
              NULLIF(TRIM(gem_bid_cb_rep.username), '')
            ) AS created_by_username
           FROM bids b
           LEFT JOIN emplist gem_bid_cb_emp ON (
             gem_bid_cb_emp.empId = b.created_by
             OR gem_bid_cb_emp.client_index = b.created_by
           )
           LEFT JOIN rep_list gem_bid_cb_rep ON gem_bid_cb_rep.empId = b.created_by
           WHERE b.bid_id = ?
           LIMIT 1`,
          [bid_id],
        );
        if (rmProbe[0]) {
          reportingManagerMayEdit = await canManageGemSupportSubmission(
            payload,
            rmProbe[0],
          );
        }
      }

      // Only SUPERADMIN can update all bids, others can only update their own assigned bids
      if (!isGemCrmAdmin(payload.role) && !reportingManagerMayEdit) {
        if (currentEmpId) {
          whereClause += " AND assigned_employee_id = ?";
          queryParams.push(currentEmpId);
        } else {
          // Fallback: try to get employee ID from username
          const username = payload?.username;
          if (username) {
            const empRows = await resolveGemCrmEmployeeId({ username });
            if (empRows) {
              whereClause += " AND assigned_employee_id = ?";
              queryParams.push(empRows);
            }
          }
        }
      }

      // Get current bid to check for status change
      const [currentBids] = await conn.execute(
        `SELECT bid_status, bid_document, remarks, document_prepared_document FROM bids ${whereClause}`,
        queryParams
      );

      if (currentBids.length === 0) {
        return { notFound: true };
      }

      const currentBid = currentBids[0];

      const nextStatus = fields.bid_status != null ? String(fields.bid_status).toLowerCase() : null;
      if (nextStatus === "lost") {
        const remarkText = String(fields.remarks ?? currentBid.remarks ?? "").trim();
        if (!remarkText) {
          return {
            validationError: "Remark is required when bid is marked as Lost",
          };
        }
      }

      // Ensure RA columns exist in database
      const columnsToCheck = [
        { name: 'ra_participated', type: 'ENUM("yes", "no") DEFAULT "no"' },
        { name: 'ra_start_date', type: 'DATE NULL' },
        { name: 'ra_end_date', type: 'DATE NULL' },
        { name: 'ra_last_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'customer_id', type: 'VARCHAR(255) NULL' },
        { name: 'sd_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'ld_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'epbg_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'tds_under_ita', type: 'DECIMAL(10,2) NULL' },
        { name: 'tds_under_gst', type: 'DECIMAL(10,2) NULL' },
        { name: 'other_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'l1_level', type: 'VARCHAR(50) NULL' },
        { name: 'l1_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'l2_level', type: 'VARCHAR(50) NULL' },
        { name: 'l2_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'l3_level', type: 'VARCHAR(50) NULL' },
        { name: 'l3_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'selected_level', type: 'VARCHAR(10) NULL' },
        { name: 'dept_company', type: 'VARCHAR(255) NULL' },
        { name: 'dept_client_name', type: 'VARCHAR(255) NULL' },
        { name: 'dept_contact', type: 'VARCHAR(128) NULL' },
        { name: 'dept_email', type: 'VARCHAR(255) NULL' },
        { name: 'call_status', type: "ENUM('call', 'message', 'mail', 'google_meet') NULL" },
        { name: 'dept_designation', type: 'VARCHAR(128) NULL' },
        { name: 'product_upload_status', type: 'ENUM("yes", "no") NULL' },
        { name: 'document_prepared_status', type: 'ENUM("yes", "no") NULL' },
        { name: 'document_prepared_document', type: 'TEXT NULL' },
        { name: 'ra_availability', type: 'ENUM("yes", "no") NULL' },
        { name: 'epbg_required', type: 'ENUM("yes", "no") DEFAULT "no"' },
        { name: 'epbg_amount', type: 'DECIMAL(10,2) NULL' },
        {
          name: 'bid_employee_type',
          type: "ENUM('current_employee', 'old_employee') NULL",
        },
      ];

      const [tableInfo] = await conn.execute("DESCRIBE bids");
      const existingColumns = tableInfo.map(row => row.Field);

      const bidDocCol = tableInfo.find((row) => row.Field === "bid_document");
      if (bidDocCol && !String(bidDocCol.Type).toLowerCase().includes("text")) {
        try {
          await conn.execute("ALTER TABLE bids MODIFY COLUMN bid_document TEXT NULL");
          console.log("✅ Widened bid_document column to TEXT");
        } catch (alterError) {
          console.error("❌ Failed to widen bid_document column:", alterError.message);
        }
      }

      for (const { name, type } of columnsToCheck) {
        if (!existingColumns.includes(name)) {
          try {
            await conn.execute(`ALTER TABLE bids ADD COLUMN ${name} ${type}`);
            console.log(`✅ Added column ${name} to bids table`);
          } catch (alterError) {
            console.error(`❌ Failed to add column ${name}:`, alterError.message);
          }
        }
      }

      const supportSubmissionFlow =
        String(fields.support_submission_flow || "") === "1";

      if (supportSubmissionFlow) {
        const puStatus = String(fields.product_upload_status || "").toLowerCase();
        const docStatus = String(fields.document_prepared_status || "").toLowerCase();
        const raAvail = String(fields.ra_availability || "").toLowerCase();
        const empType = String(
          fields.bid_employee_type ?? currentBid.bid_employee_type ?? "",
        ).toLowerCase();
        if (
          !puStatus ||
          !docStatus ||
          !raAvail ||
          !["current_employee", "old_employee"].includes(empType)
        ) {
          return {
            validationError:
              "Employee type, product upload status, document prepared status, and RA availability are required.",
          };
        }

        let existingPrepared = parseBidDocuments(currentBid.document_prepared_document);
        if (fields.keep_document_prepared_document !== undefined) {
          const keepDocs = parseBidDocuments(fields.keep_document_prepared_document);
          const keepUrls = new Set(keepDocs.map((doc) => doc.url));
          const removedDocs = existingPrepared.filter((doc) => !keepUrls.has(doc.url));
          for (const doc of removedDocs) {
            await deleteStoredBidFile(doc.url);
          }
          existingPrepared = keepDocs;
        }

        const preparedUploads = normalizeFormidableFiles(files.document_prepared_document);
        const newPreparedDocs = [];
        for (let i = 0; i < preparedUploads.length; i++) {
          const url = await saveBidDocument(preparedUploads[i], i);
          newPreparedDocs.push({
            url,
            name: preparedUploads[i].originalFilename || `document-${i + 1}`,
          });
        }
        fields.document_prepared_document = stringifyBidDocuments([
          ...existingPrepared,
          ...newPreparedDocs,
        ]);

        if (docStatus === "yes") {
          const kept = parseBidDocuments(fields.document_prepared_document);
          if (!kept.length) {
            return {
              validationError:
                "Prepared document upload is required when status is Yes.",
            };
          }
        }

        if (fields.ra_availability !== undefined) {
          fields.ra_participated =
            String(fields.ra_availability).toLowerCase() === "yes" ? "yes" : "no";
        }
      }

      // Handle bid document upload if provided (append, keep remaining files)
      let existingDocs = parseBidDocuments(currentBid.bid_document);
      if (fields.keep_bid_documents !== undefined) {
        const keepDocs = parseBidDocuments(fields.keep_bid_documents);
        const keepUrls = new Set(keepDocs.map((doc) => doc.url));
        const removedDocs = existingDocs.filter((doc) => !keepUrls.has(doc.url));
        for (const doc of removedDocs) {
          await deleteStoredBidFile(doc.url);
        }
        existingDocs = keepDocs;
      }

      const uploadedFiles = normalizeFormidableFiles(files.bid_document);
      const newDocs = [];
      for (let i = 0; i < uploadedFiles.length; i++) {
        const url = await saveBidDocument(uploadedFiles[i], i);
        newDocs.push({
          url,
          name: uploadedFiles[i].originalFilename || `document-${i + 1}`,
        });
      }

      fields.bid_document = stringifyBidDocuments([...existingDocs, ...newDocs]);

      // Build update query dynamically
      const updateFields = [];
      const updateValues = [];

      const allowedFields = [
        'bidding_platform', 'bid_number', 'gem_bid_no', 'bid_title', 'bid_link',
        'bid_document', 'item_category', 'organisation_id', 'bid_start_date',
        'bid_end_date', 'bid_open_date', 'bid_validity_days', 'model_id',
        'specification', 'total_quantity', 'bid_type', 'evaluation_method',
        'estimated_bid_value', 'bid_value', 'emd_required', 'emd_amount', 'epbg_percentage',
        'epbg_duration_months', 'reverse_auction', 'turnover_required',
        'oem_turnover_required', 'experience_required_years', 'delivery_days',
        'inspection_required', 'technical_status', 'financial_status',
        'bid_status', 'assigned_employee_id', 'dd_id', 'remarks', 'ra_participated',
        'ra_start_date', 'ra_end_date', 'ra_last_price', 'order_id', 'customer_id',
        'sd_deduction', 'ld_deduction', 'epbg_deduction', 'tds_under_ita',
        'tds_under_gst', 'other_deduction', 'l1_level', 'l1_price', 'l2_level',
        'l2_price', 'l3_level', 'l3_price', 'selected_level',
        'dept_company', 'dept_client_name', 'dept_contact', 'dept_email', 'call_status',
        'dept_designation', 'product_upload_status', 'document_prepared_status',
        'document_prepared_document', 'ra_availability', 'epbg_required', 'epbg_amount',
        'bid_employee_type',
      ];

      for (const field of allowedFields) {
        if (!isGemCrmAdmin(payload.role) && field === "assigned_employee_id") continue;
        if (fields[field] !== undefined) {
          updateFields.push(`${field} = ?`);
          updateValues.push(fields[field]);
        }
      }

      if (updateFields.length === 0) {
        return { noFieldsToUpdate: true };
      }

      updateValues.push(...queryParams);

      await conn.execute(
        `UPDATE bids SET ${updateFields.join(', ')} ${whereClause}`,
        updateValues
      );

      // Log status change if status changed
      if (fields.bid_status && fields.bid_status !== currentBid.bid_status) {
        await conn.execute(
          `INSERT INTO bid_logs (bid_id, old_status, new_status, remarks, updated_by)
           VALUES (?, ?, ?, ?, ?)`,
          [
            bid_id,
            currentBid.bid_status,
            fields.bid_status,
            fields.status_remarks || 'Status updated',
            payload.empId || payload.id || null,
          ]
        );

        // If bid status is "won", create order entry
        if (fields.bid_status === 'won') {
          await createOrderFromBid(conn, bid_id, payload);
        }
      }

      return { success: true };
    });

    if (result.notFound) {
      return NextResponse.json({ error: "Bid not found" }, { status: 404 });
    }

    if (result.validationError) {
      return NextResponse.json(
        { error: result.validationError, success: false },
        { status: 400 },
      );
    }

    if (result.noFieldsToUpdate) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: "Bid updated successfully",
    });
  } catch (error) {
    console.error("Error updating bid:", error);
    return NextResponse.json(
      { error: error.message, success: false },
      { status: 500 }
    );
  }
}

// DELETE - Delete bid
export async function DELETE(req, { params }) {
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Handle async params in Next.js 15+
    const resolvedParams = await params;
    const bid_id = resolvedParams.bid_id;

    if (!bid_id) {
      return NextResponse.json({ error: "Bid ID is required" }, { status: 400 });
    }

    const result = await withPool(async (conn) => {
      const currentEmpId = await resolveGemCrmEmployeeId(payload);

      // Build WHERE clause for filtering
      let whereClause = "WHERE bid_id = ?";
      let queryParams = [bid_id];

      // Only SUPERADMIN can delete all bids, others can only delete their own assigned bids
      if (!isGemCrmAdmin(payload.role)) {
        if (currentEmpId) {
          whereClause += " AND assigned_employee_id = ?";
          queryParams.push(currentEmpId);
        } else {
          // Fallback: try to get employee ID from username
          const username = payload?.username;
          if (username) {
            const empRows = await resolveGemCrmEmployeeId({ username });
            if (empRows) {
              whereClause += " AND assigned_employee_id = ?";
              queryParams.push(empRows);
            }
          }
        }
      }

      // Get bid to delete document
      const [bids] = await conn.execute(
        `SELECT bid_document FROM bids ${whereClause}`,
        queryParams
      );
      if (bids.length === 0) {
        return { notFound: true };
      }

      // Get all bid documents to delete their files
      const [documents] = await conn.execute(
        "SELECT document_file FROM bid_documents WHERE bid_id = ?",
        [bid_id]
      );

      // Delete main bid documents
      for (const doc of parseBidDocuments(bids[0].bid_document)) {
        await deleteStoredBidFile(doc.url);
      }

      // Delete all additional bid documents' files
      for (const doc of documents) {
        const documentFile = doc.document_file;
        if (documentFile) {
          if (documentFile.includes("cloudinary.com")) {
            try {
              const urlObj = new URL(documentFile);
              const pathname = urlObj.pathname;
              const parts = pathname.split('/');
              const versionIndex = parts.findIndex(p => p.startsWith('v'));
              if (versionIndex !== -1 && versionIndex < parts.length - 1) {
                const publicIdWithFolder = parts.slice(versionIndex + 1).join('/').replace(/\.[^/.]+$/, "");
                await cloudinary.uploader.destroy(publicIdWithFolder, { resource_type: "auto" });
                console.log("✅ Deleted additional bid document from Cloudinary:", publicIdWithFolder);
              }
            } catch (err) {
              console.error("Failed to delete additional bid document from Cloudinary:", err);
            }
          } else if (documentFile.startsWith('/uploads/')) {
            const docPath = path.join(process.cwd(), "public", documentFile);
            await fs.unlink(docPath).catch(() => {});
          }
        }
      }

      // Delete bid (cascade will delete documents and logs)
      await conn.execute(
        `DELETE FROM bids ${whereClause}`,
        queryParams
      );

      return { success: true };
    });

    if (result.notFound) {
      return NextResponse.json({ error: "Bid not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: "Bid deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting bid:", error);
    return NextResponse.json(
      { error: error.message, success: false },
      { status: 500 }
    );
  }
}

// Helper function to create order from won bid
async function createOrderFromBid(conn, bidId, payload) {
  try {
    const [bids] = await conn.execute(
      "SELECT * FROM bids WHERE bid_id = ?",
      [bidId]
    );

    if (bids.length === 0) return;

    const bid = bids[0];

    // Check if order already exists for this bid
    const [existingOrders] = await conn.execute(
      "SELECT order_id FROM neworder WHERE bid_id = ?",
      [bidId]
    );

    if (existingOrders.length > 0) return;

    // Generate order ID
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const [orderCount] = await conn.execute(
      `SELECT COUNT(*) as count FROM neworder WHERE order_id LIKE ?`,
      [`${today}%`]
    );
    const orderId = today + String(orderCount[0].count + 1).padStart(3, "0");

    // Insert order
    await conn.execute(
      `INSERT INTO neworder (
        order_id, bid_id, bid_number, gem_bid_no, bidding_platform,
        client_name, phone, email, delivery_location, company_name,
        total_amount, approval_status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        bidId,
        bid.bid_number,
        bid.gem_bid_no,
        bid.bidding_platform,
        bid.bid_title || 'Government Bid',
        null,
        null,
        null,
        null,
        bid.estimated_bid_value || 0,
        'pending',
        payload.empId || payload.id || null,
      ]
    );

    console.log(`✅ Order created from bid ${bidId}: ${orderId}`);
  } catch (error) {
    console.error("Error creating order from bid:", error);
    // Don't throw - allow the bid update to succeed even if order creation fails
  }
}
