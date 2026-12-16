import { NextResponse } from "next/server";
import { getDbConnection, withPool, dbExecute } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { parseFormData } from "@/lib/parseForm";
import {
  resolveGemCrmEmployeeId,
  isGemCrmAdmin,
  isGemSupportSuperAdmin,
} from "@/lib/gemCrmAuth";
import {
  BID_DOCUMENT_PARSE_OPTIONS,
  normalizeFormidableFiles,
  stringifyBidDocuments,
} from "@/lib/bidDocuments";
import { DEFAULT_BID_SUBMIT_STATUS } from "@/lib/gemBidSubmitStatus";
import { countActiveBidsWithBidNumber } from "@/lib/gemSupportSubmissionManage";
import { WORKFLOW_BID_STATUSES } from "@/lib/gemSupportBidStatus";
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

async function saveBidDocumentList(fileField) {
  const uploadedFiles = normalizeFormidableFiles(fileField);
  const savedDocs = [];
  for (let i = 0; i < uploadedFiles.length; i++) {
    const url = await saveBidDocument(uploadedFiles[i], i);
    savedDocs.push({
      url,
      name: uploadedFiles[i].originalFilename || `document-${i + 1}`,
    });
  }
  return stringifyBidDocuments(savedDocs);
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

// GET - List all bids with pagination, search, and filters
export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get("page")) || 1;
    const limit = parseInt(searchParams.get("limit")) || 20;
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "";
    const technicalStatus = searchParams.get("technicalStatus") || "";
    const financialStatus = searchParams.get("financialStatus") || "";
    const platform = searchParams.get("platform") || "";
    const employeeId = searchParams.get("employeeId") || "";
    const organisationId = searchParams.get("organisationId") || "";
    const dateFrom = searchParams.get("dateFrom") || "";
    const dateTo = searchParams.get("dateTo") || "";
    const raParticipated = searchParams.get("raParticipated") || "";
    const endingSoon = searchParams.get("endingSoon") === "true";
    const activeRA = searchParams.get("activeRA") === "true";

    const offset = (page - 1) * limit;
    const currentEmpId = await resolveGemCrmEmployeeId(payload);

    console.log("DEBUG: User Info", {
      username: payload?.username,
      role: payload?.role,
      empId: payload?.empId,
      id: payload?.id,
      resolvedEmpId: currentEmpId
    });

    const result = await withPool(async (conn) => {
      // Build WHERE clause
      const conditions = [];
      const params = [];

      // Only SUPERADMIN can see all bids, others can only see their own assigned bids
      if (!isGemCrmAdmin(payload.role)) {
        // Try to filter by employee ID first
        if (currentEmpId) {
          console.log("DEBUG: Using resolved employee ID:", currentEmpId);
          conditions.push("assigned_employee_id = ?");
          params.push(currentEmpId);
        } else {
          // Fallback: try to get employee ID from username
          const username = payload?.username;
          console.log("DEBUG: Trying to resolve employee ID from username:", username);
          if (username) {
            const empRows = await dbExecute(
              "SELECT empId FROM emplist WHERE LOWER(username) = LOWER(?) LIMIT 1",
              [username]
            );
            if (empRows?.[0]?.empId) {
              console.log("DEBUG: Found employee ID in emplist:", empRows[0].empId);
              conditions.push("assigned_employee_id = ?");
              params.push(empRows[0].empId);
            } else {
              const repRows = await dbExecute(
                "SELECT empId FROM rep_list WHERE LOWER(username) = LOWER(?) LIMIT 1",
                [username]
              );
              if (repRows?.[0]?.empId) {
                console.log("DEBUG: Found employee ID in rep_list:", repRows[0].empId);
                conditions.push("assigned_employee_id = ?");
                params.push(repRows[0].empId);
              } else {
                console.log("DEBUG: Employee ID not found for username:", username);
              }
            }
          }
        }
      }

      if (search) {
        conditions.push(
          "(bid_number LIKE ? OR gem_bid_no LIKE ? OR bid_title LIKE ?)"
        );
        const searchPattern = `%${search}%`;
        params.push(searchPattern, searchPattern, searchPattern);
      }

      if (status) {
        conditions.push("bid_status = ?");
        params.push(status);
      }

      if (technicalStatus) {
        conditions.push("technical_status = ?");
        params.push(technicalStatus);
      }

      if (financialStatus) {
        conditions.push("financial_status = ?");
        params.push(financialStatus);
      }

      if (platform) {
        conditions.push("bidding_platform = ?");
        params.push(platform);
      }

      if (employeeId && isGemCrmAdmin(payload.role)) {
        conditions.push("assigned_employee_id = ?");
        params.push(employeeId);
      }

      if (organisationId) {
        conditions.push("organisation_id = ?");
        params.push(organisationId);
      }

      if (dateFrom) {
        conditions.push("bid_start_date >= ?");
        params.push(dateFrom);
      }

      if (dateTo) {
        conditions.push("bid_end_date <= ?");
        params.push(dateTo);
      }

      if (raParticipated) {
        conditions.push("ra_participated = ?");
        params.push(raParticipated);
      }

      // Filter for bids ending within 1 week
      if (endingSoon) {
        conditions.push("bid_end_date >= CURDATE()");
        conditions.push("bid_end_date <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)");
      }

      // Filter for bids with RA period overlapping with the next 1 week (today to 7 days)
      // Overlap condition: RA starts before/at end of window AND RA ends after/at start of window
      if (activeRA) {
        conditions.push("ra_start_date IS NOT NULL");
        conditions.push("ra_end_date IS NOT NULL");
        conditions.push("ra_start_date <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)");
        conditions.push("ra_end_date >= CURDATE()");
      }

      const whereClause = conditions.length > 0
        ? "WHERE " + conditions.join(" AND ")
        : "";

      // Get total count
      const countRows = await dbExecute(
        `SELECT COUNT(*) as total FROM bids ${whereClause}`,
        params
      );
      const total = countRows[0].total;

      // Get bids with employee name (safe query - try without dd_management first)
      let bids = [];
      try {
        const [bidsResult] = await conn.execute(
          `SELECT b.*, 
            COALESCE(r.username, e.username, CONCAT('Employee #', b.assigned_employee_id)) as assigned_employee_name,
            b.assigned_employee_id as assigned_employee_empid,
            dd.party_name as dd_party_name,
            dd.amount as dd_amount,
            dd.status as dd_status
          FROM bids b
          LEFT JOIN emplist e ON b.assigned_employee_id = e.empId
          LEFT JOIN rep_list r ON b.assigned_employee_id = r.empId
          LEFT JOIN dd_management dd ON b.dd_id = dd.id
          ${whereClause}
          ORDER BY b.created_at DESC
          LIMIT ? OFFSET ?`,
          [...params, limit, offset]
        );
        bids = bidsResult;
      } catch (e) {
        console.log("Bids query with dd_management failed, trying without:", e.message);
        // Fallback query without dd_management
        const [bidsResult] = await conn.execute(
          `SELECT b.*, 
            COALESCE(r.username, e.username, CONCAT('Employee #', b.assigned_employee_id)) as assigned_employee_name,
            b.assigned_employee_id as assigned_employee_empid
          FROM bids b
          LEFT JOIN emplist e ON b.assigned_employee_id = e.empId
          LEFT JOIN rep_list r ON b.assigned_employee_id = r.empId
          ${whereClause}
          ORDER BY b.created_at DESC
          LIMIT ? OFFSET ?`,
          [...params, limit, offset]
        );
        bids = bidsResult;
      }

      return { total, bids };
    });

    return NextResponse.json({
      success: true,
      data: result.bids,
      pagination: {
        page,
        limit,
        total: result.total,
        totalPages: Math.ceil(result.total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching bids:", error);
    return NextResponse.json(
      { error: error.message, success: false },
      { status: 500 }
    );
  }
}

// POST - Create new bid
export async function POST(req) {
  console.log("POST /api/gem-crm/bids called");
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { fields, files } = await parseFormData(req, BID_DOCUMENT_PARSE_OPTIONS);
    console.log("Parsed formData, fields:", Object.keys(fields));
    
    // Normalize field values
    for (const key in fields) {
      if (Array.isArray(fields[key])) {
        fields[key] = fields[key][0];
      }
    }

    const {
      bidding_platform,
      bid_number,
      bid_title,
      bid_link,
      item_category,
      organisation_id,
      bid_start_date,
      bid_end_date,
      bid_open_date,
      bid_validity_days,
      model_id,
      specification,
      total_quantity,
      bid_type,
      evaluation_method,
      estimated_bid_value,
      bid_value,
      emd_required,
      emd_amount,
      epbg_percentage,
      epbg_duration_months,
      reverse_auction,
      turnover_required,
      oem_turnover_required,
      assigned_employee_id,
      dd_id,
      remarks,
      ra_participated,
      ra_start_date,
      ra_end_date,
      ra_last_price,
      customer_id,
      sd_deduction,
      ld_deduction,
      epbg_deduction,
      tds_under_ita,
      tds_under_gst,
      other_deduction,
      selected_level,
      l1_level,
      l1_price,
      l2_level,
      l2_price,
      l3_level,
      l3_price,
      dept_company,
      dept_client_name,
      dept_contact,
      dept_email,
      dept_designation,
      call_status,
      bid_status: bid_status_input,
      support_submission_flow,
      product_upload_status,
      document_prepared_status,
      ra_availability,
      ra_quantity,
      epbg_required,
      epbg_amount,
      bid_employee_type,
    } = fields;

    const supportSubmissionFlow = String(support_submission_flow || "") === "1";

    const callStatusValues = ["call", "message", "mail", "google_meet"];
    let normalizedCallStatus = call_status ? String(call_status).toLowerCase() : null;
    if (normalizedCallStatus && !callStatusValues.includes(normalizedCallStatus)) {
      normalizedCallStatus = null;
    }

    const bidStatusKey = String(bid_status_input || "pending").toLowerCase();
    const initialBidStatus =
      bidStatusKey === "won" || bidStatusKey === "lost"
        ? bidStatusKey
        : WORKFLOW_BID_STATUSES.includes(bidStatusKey)
          ? bidStatusKey
          : "new";

    if (initialBidStatus === "lost" && !String(remarks || "").trim()) {
      return NextResponse.json(
        { error: "Remark is required when bid is marked as Lost", success: false },
        { status: 400 },
      );
    }

    console.log("DEBUG: Received fields:", {
      ra_participated,
      ra_start_date,
      ra_end_date,
      reverse_auction
    });

  let product_upload_document = null;
  let document_prepared_document = null;
  const empTypeNormalized = String(bid_employee_type || "").toLowerCase();

    if (supportSubmissionFlow) {
      const puStatus = String(product_upload_status || "").toLowerCase();
      const docStatus = String(document_prepared_status || "").toLowerCase();
      if (
        !puStatus ||
        !docStatus ||
        !String(ra_availability || "").toLowerCase() ||
        !["current_employee", "old_employee"].includes(empTypeNormalized)
      ) {
        return NextResponse.json(
          {
            error:
              "Employee type, product upload status, document prepared status, and RA availability are required.",
            success: false,
          },
          { status: 400 },
        );
      }
      if (puStatus === "yes" && files.product_upload_document) {
        product_upload_document = await saveBidDocumentList(files.product_upload_document);
      }
      if (docStatus === "yes") {
        document_prepared_document = await saveBidDocumentList(
          files.document_prepared_document,
        );
        if (!document_prepared_document || document_prepared_document === "[]") {
          return NextResponse.json(
            {
              error: "Prepared document upload is required when status is Yes.",
              success: false,
            },
            { status: 400 },
          );
        }
      }
    }

    // Handle bid document upload (multiple files)
    const bid_document = supportSubmissionFlow
      ? "[]"
      : await saveBidDocumentList(files.bid_document);

    const currentEmpId = await resolveGemCrmEmployeeId(payload);
    if (payload.role === "GEM" && !currentEmpId) {
      return NextResponse.json({ error: "Employee id missing in session." }, { status: 403 });
    }

    const result = await withPool(async (conn) => {
      // Get actual table structure
      const [tableInfo] = await conn.execute("DESCRIBE bids");
      const existingColumns = tableInfo.map(row => row.Field);
      console.log("Existing columns in bids table:", existingColumns);

      const bidDocCol = tableInfo.find((row) => row.Field === "bid_document");
      if (bidDocCol && !String(bidDocCol.Type).toLowerCase().includes("text")) {
        try {
          await conn.execute("ALTER TABLE bids MODIFY COLUMN bid_document TEXT NULL");
          console.log("✅ Widened bid_document column to TEXT");
        } catch (alterError) {
          console.error("❌ Failed to widen bid_document column:", alterError.message);
        }
      }

      // Ensure all required columns exist
      const columnsToCheck = [
        { name: 'bidding_platform', type: 'VARCHAR(255) NULL' },
        { name: 'bid_number', type: 'VARCHAR(255) NULL' },
        { name: 'bid_title', type: 'VARCHAR(500) NULL' },
        { name: 'bid_link', type: 'TEXT NULL' },
        { name: 'bid_document', type: 'TEXT NULL' },
        { name: 'item_category', type: 'VARCHAR(255) NULL' },
        { name: 'organisation_id', type: 'INT NULL' },
        { name: 'bid_start_date', type: 'DATE NULL' },
        { name: 'bid_end_date', type: 'DATE NULL' },
        { name: 'bid_open_date', type: 'DATE NULL' },
        { name: 'bid_validity_days', type: 'INT NULL' },
        { name: 'model_id', type: 'VARCHAR(255) NULL' },
        { name: 'specification', type: 'TEXT NULL' },
        { name: 'total_quantity', type: 'DECIMAL(10,2) NULL' },
        { name: 'bid_type', type: 'VARCHAR(50) NULL' },
        { name: 'evaluation_method', type: 'VARCHAR(50) NULL' },
        { name: 'estimated_bid_value', type: 'DECIMAL(10,2) NULL' },
        { name: 'bid_value', type: 'DECIMAL(10,2) NULL' },
        { name: 'emd_required', type: 'ENUM("yes", "no") DEFAULT "no"' },
        { name: 'emd_amount', type: 'DECIMAL(10,2) NULL' },
        { name: 'epbg_percentage', type: 'DECIMAL(5,2) NULL' },
        { name: 'epbg_duration_months', type: 'INT NULL' },
        { name: 'reverse_auction', type: 'ENUM("yes", "no") DEFAULT "no"' },
        { name: 'turnover_required', type: 'DECIMAL(10,2) NULL' },
        { name: 'oem_turnover_required', type: 'DECIMAL(10,2) NULL' },
        { name: 'technical_status', type: 'VARCHAR(50) NULL' },
        { name: 'financial_status', type: 'VARCHAR(50) NULL' },
        { name: 'bid_status', type: 'VARCHAR(50) NULL' },
        { name: 'assigned_employee_id', type: 'INT NULL' },
        { name: 'dd_id', type: 'INT NULL' },
        { name: 'remarks', type: 'TEXT NULL' },
        { name: 'ra_start_date', type: 'DATE NULL' },
        { name: 'ra_end_date', type: 'DATE NULL' },
        { name: 'order_id', type: 'VARCHAR(255) NULL' },
        { name: 'created_by', type: 'INT NULL' },
        { name: 'ra_participated', type: 'ENUM("yes", "no") DEFAULT "no"' },
        { name: 'ra_last_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'customer_id', type: 'VARCHAR(255) NULL' },
        { name: 'sd_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'ld_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'epbg_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'tds_under_ita', type: 'DECIMAL(10,2) NULL' },
        { name: 'tds_under_gst', type: 'DECIMAL(10,2) NULL' },
        { name: 'other_deduction', type: 'DECIMAL(10,2) NULL' },
        { name: 'selected_level', type: 'VARCHAR(10) NULL' },
        { name: 'l1_level', type: 'VARCHAR(50) NULL' },
        { name: 'l1_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'l2_level', type: 'VARCHAR(50) NULL' },
        { name: 'l2_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'l3_level', type: 'VARCHAR(50) NULL' },
        { name: 'l3_price', type: 'DECIMAL(10,2) NULL' },
        { name: 'dept_company', type: 'VARCHAR(255) NULL' },
        { name: 'dept_client_name', type: 'VARCHAR(255) NULL' },
        { name: 'dept_contact', type: 'VARCHAR(128) NULL' },
        { name: 'dept_email', type: 'VARCHAR(255) NULL' },
        { name: 'dept_designation', type: 'VARCHAR(128) NULL' },
        { name: 'call_status', type: "ENUM('call', 'message', 'mail', 'google_meet') NULL" },
        { name: 'product_upload_status', type: 'ENUM("yes", "no") NULL' },
        { name: 'product_upload_document', type: 'TEXT NULL' },
        { name: 'document_prepared_status', type: 'ENUM("yes", "no") NULL' },
        { name: 'document_prepared_document', type: 'TEXT NULL' },
        { name: 'ra_availability', type: 'ENUM("yes", "no") NULL' },
        { name: 'ra_quantity', type: 'DECIMAL(10,2) NULL' },
        { name: 'epbg_required', type: 'ENUM("yes", "no") DEFAULT "no"' },
        { name: 'epbg_amount', type: 'DECIMAL(10,2) NULL' },
        { name: 'bid_submit_status', type: 'VARCHAR(64) NULL' },
        {
          name: 'bid_employee_type',
          type: "ENUM('current_employee', 'old_employee') NULL",
        },
      ];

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

      // Build INSERT statement dynamically based on actual columns
      const insertColumns = columnsToCheck.map(c => c.name).join(', ');
      const placeholders = columnsToCheck.map(() => '?').join(', ');
      const values = [
        bidding_platform || null,
        (bid_number && String(bid_number).trim()) || null,
        bid_title || null,
        bid_link || null,
        bid_document,
        item_category || null,
        organisation_id || null,
        bid_start_date || null,
        bid_end_date || null,
        bid_open_date || null,
        bid_validity_days || null,
        model_id || null,
        specification || null,
        total_quantity || null,
        bid_type || null,
        evaluation_method || null,
        estimated_bid_value || null,
        bid_value || null,
        emd_required || 'no',
        emd_amount || null,
        epbg_percentage || null,
        epbg_duration_months || null,
        reverse_auction || 'no',
        turnover_required || null,
        oem_turnover_required || null,
        'pending',
        'pending',
        initialBidStatus,
        isGemSupportSuperAdmin(payload.role)
          ? assigned_employee_id || null
          : currentEmpId || assigned_employee_id || null,
        dd_id || null,
        remarks || null,
        ra_start_date || null,
        ra_end_date || null,
        null,
        payload.empId || payload.id || null,
        ra_participated || 'no',
        ra_last_price || null,
        customer_id || null,
        sd_deduction || null,
        ld_deduction || null,
        epbg_deduction || null,
        tds_under_ita || null,
        tds_under_gst || null,
        other_deduction || null,
        selected_level || null,
        l1_level || null,
        l1_price || null,
        l2_level || null,
        l2_price || null,
        l3_level || null,
        l3_price || null,
        dept_company || null,
        dept_client_name || null,
        dept_contact || null,
        dept_email || null,
        dept_designation || null,
        normalizedCallStatus,
        supportSubmissionFlow ? product_upload_status || null : null,
        supportSubmissionFlow ? product_upload_document : null,
        supportSubmissionFlow ? document_prepared_status || null : null,
        supportSubmissionFlow ? document_prepared_document : null,
        supportSubmissionFlow
          ? String(ra_availability || ra_participated || "").toLowerCase() || null
          : null,
        supportSubmissionFlow ? ra_quantity || null : null,
        epbg_required || "no",
        epbg_amount || null,
        supportSubmissionFlow ? DEFAULT_BID_SUBMIT_STATUS : null,
        supportSubmissionFlow ? empTypeNormalized : null,
      ];

      const bidNoTrimmed = String(bid_number || "").trim();
      if (bidNoTrimmed) {
        const activeDup = await countActiveBidsWithBidNumber(conn, bidNoTrimmed);
        if (activeDup > 0) {
          return { duplicateBidNumber: true, bid_number: bidNoTrimmed };
        }
      }

      console.log("INSERT columns:", insertColumns);
      console.log("VALUES count:", values.length);
      console.log("VALUES for INSERT:", values.slice(-10)); // Last 10 values including RA fields
      console.log("Full VALUES array:", values);

      const [result] = await conn.execute(
        `INSERT INTO bids (${insertColumns}) VALUES (${placeholders})`,
        values
      );

      // Log initial status
      await conn.execute(
        `INSERT INTO bid_logs (bid_id, old_status, new_status, remarks, updated_by)
         VALUES (?, NULL, ?, 'Bid created', ?)`,
        [result.insertId, initialBidStatus, payload.empId || payload.id || null]
      );

      // Create/update customer in customers table if customer_id is provided
      if (customer_id && customer_id.trim() !== "") {
        try {
          // Check if customer already exists
          const [existingCustomer] = await conn.execute(
            `SELECT customer_id FROM customers WHERE customer_id = ?`,
            [customer_id]
          );

          if (existingCustomer.length === 0) {
            // Create new customer entry
            await conn.execute(
              `INSERT INTO customers (customer_id, first_name, last_name, email, phone, company)
               VALUES (?, '', '', '', '', '')`,
              [customer_id]
            );
            console.log(`✅ Created customer entry with ID: ${customer_id}`);
          } else {
            console.log(`ℹ️ Customer with ID ${customer_id} already exists`);
          }
        } catch (customerError) {
          console.error("❌ Failed to create/update customer:", customerError.message);
          // Don't fail the bid creation if customer creation fails
        }
      }

      return { insertResult: result };
    });

    if (result?.duplicateBidNumber) {
      return NextResponse.json(
        {
          error: `Bid number "${result.bid_number}" already exists in the system`,
          success: false,
        },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Bid created successfully",
      bid_id: result.insertResult?.insertId,
    });
  } catch (error) {
    console.error("Error creating bid:", error);
    return NextResponse.json(
      { error: error.message, success: false },
      { status: 500 }
    );
  }
}
