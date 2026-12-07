// app/api/complaints/route.js
import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { sendTemplatedEmail } from "@/lib/template-utils";
import { uploadComplaintAttachmentsToCloudinary } from "@/lib/uploadComplaintAttachments";
import { ensureServiceRecordsCreatedByColumn } from "@/lib/ensureServiceRecordsCreatedByColumn";
import { ensureWarrantyProductRelocateAddressColumn } from "@/lib/ensureWarrantyProductRelocateAddressColumn";

function normalizeAddressForComparison(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export async function POST(req) {
  try {
    const formData = await req.formData();

    const serial_number = formData.get("serial_number");
    const service_type = formData.get("service_type");
    const complaint_date = formData.get("complaint_date");
    const complaint_summary = formData.get("complaint_summary");
    const status = formData.get("status");
    const assigned_to = formData.get("assigned_to");
    const legacy_relocation_choice = String(formData.get("relocation_choice") || "SAME")
      .trim()
      .toUpperCase();
    let address_relocation_choice = String(
      formData.get("address_relocation_choice") || "",
    )
      .trim()
      .toUpperCase();
    let site_relocation_choice = String(formData.get("site_relocation_choice") || "")
      .trim()
      .toUpperCase();
    if (!address_relocation_choice) {
      address_relocation_choice = legacy_relocation_choice;
    }
    if (!site_relocation_choice) {
      site_relocation_choice = legacy_relocation_choice;
    }
    const relocated_address = String(formData.get("relocated_address") || "").trim();
    const relocated_site_person = String(formData.get("relocated_site_person") || "").trim();
    const relocated_site_contact = String(formData.get("relocated_site_contact") || "").trim();

    console.log("serial_number:", serial_number);
    console.log("service_type:", service_type);
    console.log("complaint_date:", complaint_date);
    console.log("complaint_summary:", complaint_summary);
    console.log("status:", status);
    console.log("assigned_to:", assigned_to);

    if (
      !serial_number ||
      !service_type ||
      !complaint_date ||
      !complaint_summary ||
      !status ||
      !assigned_to
    ) {
      return NextResponse.json(
        { error: "Missing 1 required form fields." },
        { status: 400 },
      );
    }

    if (
      !["SAME", "DIFFERENT"].includes(address_relocation_choice) ||
      !["SAME", "DIFFERENT"].includes(site_relocation_choice)
    ) {
      return NextResponse.json(
        { error: "Select a valid same/different option for address and site contact." },
        { status: 400 },
      );
    }
    if (address_relocation_choice === "DIFFERENT" && !relocated_address) {
      return NextResponse.json(
        { error: "Enter the new delivery address." },
        { status: 400 },
      );
    }
    if (
      site_relocation_choice === "DIFFERENT" &&
      (!relocated_site_person || !relocated_site_contact)
    ) {
      return NextResponse.json(
        { error: "Enter site person name and contact for the different site." },
        { status: 400 },
      );
    }

    const conn = await getDbConnection();
    await ensureWarrantyProductRelocateAddressColumn(conn);

    const files = formData.getAll("attachments").filter((f) => f?.size > 0);
    const preUploaded = String(formData.get("attachment_urls") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    let attachments = [...preUploaded];
    if (files.length > 0) {
      const uploaded = await uploadComplaintAttachmentsToCloudinary(
        files,
        serial_number,
      );
      attachments = attachments.concat(uploaded);
    }

    const attachmentsString = attachments.join(",");

    await ensureServiceRecordsCreatedByColumn(conn);
    const payload = await getSessionPayload();
    const createdBy = String(payload?.username || payload?.name || "").trim() || null;

    // Insert data into service_records table
    let serviceId;
    const dbConnection = await conn.getConnection();
    try {
      await dbConnection.beginTransaction();

      if (
        address_relocation_choice === "DIFFERENT" ||
        site_relocation_choice === "DIFFERENT"
      ) {
        const [productRows] = await dbConnection.execute(
          `SELECT installed_address, relocate_address, site_person, site_contact
           FROM warranty_products
           WHERE serial_number = ?
           FOR UPDATE`,
          [serial_number],
        );
        if (productRows.length === 0) {
          throw new Error("Warranty product not found for relocated address.");
        }

        const currentProduct = productRows[0];
        const previousAddress = String(
          currentProduct.relocate_address || currentProduct.installed_address || "",
        ).trim();
        const currentSitePerson = String(currentProduct.site_person || "").trim();
        const currentSiteContact = String(currentProduct.site_contact || "").trim();
        const currentRelocateColumn = String(currentProduct.relocate_address || "").trim();

        const nextSitePerson =
          site_relocation_choice === "DIFFERENT"
            ? relocated_site_person
            : currentSitePerson;
        const nextSiteContact =
          site_relocation_choice === "DIFFERENT"
            ? relocated_site_contact
            : currentSiteContact;
        const nextRelocateColumn =
          address_relocation_choice === "DIFFERENT"
            ? relocated_address
            : currentRelocateColumn || null;

        const historyRelocateAddress =
          address_relocation_choice === "DIFFERENT"
            ? relocated_address
            : previousAddress;

        const addressChanged =
          address_relocation_choice === "DIFFERENT" &&
          normalizeAddressForComparison(previousAddress) !==
            normalizeAddressForComparison(relocated_address);
        const personChanged =
          site_relocation_choice === "DIFFERENT" && nextSitePerson !== currentSitePerson;
        const contactChanged =
          site_relocation_choice === "DIFFERENT" && nextSiteContact !== currentSiteContact;

        // Append-only: har change par nayi history row add hoti hai, purani rows
        // kabhi update/replace nahi hoti.
        if (addressChanged || personChanged || contactChanged) {
          await dbConnection.execute(
            `INSERT INTO warranty_product_relocation_history
              (serial_number, previous_address, relocate_address, site_person, site_contact,
               relocated_by, change_source)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              serial_number,
              previousAddress || null,
              historyRelocateAddress,
              nextSitePerson || null,
              nextSiteContact || null,
              createdBy,
              "COMPLAINT",
            ],
          );
          await dbConnection.execute(
            `UPDATE warranty_products
                SET relocate_address = ?, site_person = ?, site_contact = ?
              WHERE serial_number = ?`,
            [
              nextRelocateColumn,
              nextSitePerson || null,
              nextSiteContact || null,
              serial_number,
            ],
          );
        }
      }

      const [result] = await dbConnection.execute(
        `INSERT INTO service_records (serial_number, service_type, complaint_date, complaint_summary, status, attachments, assigned_to, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          serial_number,
          service_type,
          complaint_date,
          complaint_summary,
          status,
          attachmentsString,
          assigned_to,
          createdBy,
        ],
      );
      serviceId = result.insertId;

      await dbConnection.commit();
    } catch (error) {
      await dbConnection.rollback();
      throw error;
    } finally {
      dbConnection.release();
    }

    // Fetch installed_address and email from warranty_products
    const [warrantyRows] = await conn.execute(
      `SELECT COALESCE(NULLIF(relocate_address, ''), installed_address) AS installed_address,
              email, site_email
       FROM warranty_products
       WHERE serial_number = ?`,
      [serial_number],
    );

    let location = "N/A";
    let recipientEmail = "";
    let siteEmail = "";

    if (warrantyRows.length > 0) {
      location = warrantyRows[0].installed_address || "N/A";
      recipientEmail = warrantyRows[0].email || "";
      siteEmail = warrantyRows[0].site_email || "";
    }

    // Fetch assigned user's email from rep_list
    const [repRows] = await conn.execute(
      `SELECT email FROM rep_list WHERE username = ?`,
      [assigned_to],
    );

    const assignedEmail = repRows.length > 0 ? repRows[0].email : "";

    // Prepare recipient list (filtering out invalid emails)
    const toEmails = [recipientEmail, siteEmail, assignedEmail].filter(
      (email) =>
        email &&
        typeof email === "string" &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    );

    if (toEmails.length === 0) {
      console.warn("No valid recipient emails found for sending notification.");
      return NextResponse.json({
        success: true,
        message:
          "Complaint added, but no email sent due to invalid recipient addresses.",
      });
    }

    // Prepare template data
    const templateData = {
      service_id: serviceId,
      complaint_date,
      service_type,
      serial_number,
      location,
      complaint_summary,
      assigned_to,
      status,
      current_year: new Date().getFullYear(),
    };

    // Send email using template system
    try {
      await sendTemplatedEmail("COMPLAINT", templateData, {
        to: toEmails.join(","),
        cc: "service@dynacleanindustries.com",
        attachments: attachments.map((att) => ({
          path: path.join(
            process.cwd(),
            "public",
            typeof att === "string" ? att.replace(/^\/+/, "") : att,
          ),
        })),
      });
    } catch (emailError) {
      console.error(
        "Email sending failed (but complaint was saved):",
        emailError,
      );
      return NextResponse.json({
        success: true,
        serviceId,
        message:
          "Complaint added successfully, but email notification could not be sent.",
      });
    }

    // await conn.end();
    return NextResponse.json({ success: true, serviceId: serviceId });
  } catch (error) {
    console.error("Complaint submission failed:", error);
    return NextResponse.json(
      { error: "Failed to submit complaint." },
      { status: 500 },
    );
  }
}

// GET: Fetch available users for the "Assign to" dropdown
// Queries both emplist and rep_list (login uses both tables)
export async function GET(req) {
  try {
    const conn = await getDbConnection();
    const [rows] = await conn.execute(
      `(SELECT username FROM rep_list 
        WHERE userRole IN ('SERVICE ENGINEER', 'SERVICE HEAD', 'SERVICE SUPPORT ') 
        AND (status = 1 OR status IS NULL))
       UNION
       (SELECT username FROM emplist 
        WHERE userRole IN ('SERVICE ENGINEER', 'SERVICE HEAD', 'SERVICE SUPPORT ') 
        AND (status = 1 OR status IS NULL))
       ORDER BY username`,
    );
    return NextResponse.json(rows.map((row) => row.username));
  } catch (error) {
    console.error("Failed to fetch users:", error);
    return NextResponse.json(
      { error: "Failed to fetch users." },
      { status: 500 },
    );
  }
}
