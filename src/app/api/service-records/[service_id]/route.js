


// // app/api/service-records/[service_id]/route.js
// import { NextResponse } from "next/server";
// import { getDbConnection } from "@/lib/db";

// export async function GET(request, context) {
//   try {
//     const { params } = context;
//     const serviceId = params.service_id;

//     if (!serviceId) {
//       return NextResponse.json(
//         { error: "Service ID is required" },
//         { status: 400 }
//       );
//     }

//     const db = await getDbConnection();

//     // Get service record
//     const [records] = await db.query(
//       "SELECT * FROM service_records WHERE service_id = ?",
//       [serviceId]
//     );

//     const serviceRecord = records[0];
//     if (!serviceRecord) {
//       return NextResponse.json(
//         { error: "Service record not found" },
//         { status: 404 }
//       );
//     }



//               const [installdata] = await db.query(
//       "SELECT * FROM installation_reports WHERE service_id = ?",
//       [records[0].service_id]
//     );



//     let installedData = installdata[0];
//       if (!installedData) {
//      installedData = "";
//     }


    

//     const serialNumber = serviceRecord.serial_number;

//     // Get warranty product details based on serial_number
//     const [warrantyProducts] = await db.query(
//       `SELECT product_name, model, customer_name, email, contact, 
//               customer_address, installed_address, installation_date, 
//               invoice_number, invoice_date
//        FROM warranty_products 
//        WHERE serial_number = ?`,
//       [serialNumber]
//     );

//     const warrantyProduct = warrantyProducts[0] || {};

//     return NextResponse.json({
//       record: serviceRecord,
//       product: warrantyProduct,
//       install: installedData,
//     });
//   } catch (error) {
//     console.error("Error fetching service record:", error);
//     return NextResponse.json(
//       { error: "Failed to fetch service record" },
//       { status: 500 }
//     );
//   }
// }




// app/api/service-records/[service_id]/route.js
import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { ensureServiceQuickReportsTable } from "@/lib/ensureServiceQuickReportsTable";
import {
  ensureServiceRecordsAssignFollowupModeColumn,
  ensureServiceRecordsInstallationModeColumn,
  ensureWarrantySitePersonDesignationColumn,
} from "@/lib/ensureOpenInstallationAssignColumns";
import { ensureWarrantyProductRelocateAddressColumn } from "@/lib/ensureWarrantyProductRelocateAddressColumn";
import {
  buildInstallFromIncompleteServiceReport,
  buildRecordFromIncompleteServiceReport,
  loadIncompleteServiceReportViewPayload,
} from "@/lib/incompleteServiceReportViewPayload";

export const dynamic = "force-dynamic";

const noStoreHeaders = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
};

function computeWarrantyExpiryLabel(product) {
  if (!product?.installation_date) return "";
  const months = Number(product.warranty_period);
  if (!Number.isFinite(months) || months <= 0) return "";
  const installed = new Date(product.installation_date);
  if (Number.isNaN(installed.getTime())) return "";
  const expiry = new Date(installed);
  expiry.setMonth(expiry.getMonth() + months);
  return expiry.toLocaleDateString("en-IN");
}

function mergeServiceReportRow(serviceRecord, reportRow) {
  if (!reportRow) return serviceRecord;

  const pickStr = (a, b) => {
    const ta = a != null && String(a).trim() !== "" ? String(a).trim() : "";
    const tb = b != null && String(b).trim() !== "" ? String(b).trim() : "";
    return ta || tb || null;
  };

  return {
    ...serviceRecord,
    report_db_id: reportRow.id,
    checklist: pickStr(reportRow.checklist, serviceRecord.checklist),
    nature_of_complaints: pickStr(
      reportRow.nature_of_complaint,
      serviceRecord.nature_of_complaints
    ),
    observation: pickStr(reportRow.observation, serviceRecord.observation),
    action_taken: pickStr(reportRow.action_taken, serviceRecord.action_taken),
    replaced: pickStr(reportRow.spare_replaced, serviceRecord.replaced),
    to_be_replaced: pickStr(
      reportRow.spare_to_be_replaced,
      serviceRecord.to_be_replaced
    ),
    service_rate: pickStr(reportRow.service_rating, serviceRecord.service_rate),
    feedback: pickStr(reportRow.customer_feedback, serviceRecord.feedback),
    authorised_person_name: pickStr(
      reportRow.authorized_person_name,
      serviceRecord.authorised_person_name
    ),
    authorised_person_sign: pickStr(
      reportRow.authorized_person_sign,
      serviceRecord.authorised_person_sign
    ),
    authorised_person_designation: pickStr(
      reportRow.authorized_person_designation,
      serviceRecord.authorised_person_designation
    ),
    authorised_person_mobile: pickStr(
      reportRow.authorized_person_mobile,
      serviceRecord.authorised_person_mobile
    ),
    customer_name: pickStr(reportRow.customer_name, serviceRecord.customer_name),
    customer_sign: pickStr(reportRow.customer_sign, serviceRecord.customer_sign),
    customer_designation: pickStr(
      reportRow.customer_designation,
      serviceRecord.customer_designation
    ),
    customer_mobile: pickStr(reportRow.customer_mobile, serviceRecord.customer_mobile),
    completed_date: pickStr(reportRow.service_date, serviceRecord.completed_date),
    final_report_path: pickStr(
      reportRow.final_report_path,
      serviceRecord.final_report_path
    ),
  };
}

export async function GET(request, context) {
  try {
    const { params } = await context;
    const serviceId = (await params).service_id;
    const reportId = request.nextUrl.searchParams.get("reportId");
    const isrId = request.nextUrl.searchParams.get("isrId");

    if (!serviceId) {
      return NextResponse.json(
        { error: "Service ID is required" },
        { status: 400 }
      );
    }

    const db = await getDbConnection();

    // ✅ Get service record (including PDF path)
    const [records] = await db.query(
      "SELECT *, pdf_path FROM service_records WHERE service_id = ?",
      [serviceId]
    );

    const serviceRecord = records[0];
    if (!serviceRecord) {
      return NextResponse.json(
        { error: "Service record not found" },
        { status: 404 }
      );
    }

    await ensureServiceQuickReportsTable();
    const [quickReportRows] = await db.query(
      `SELECT * FROM service_quick_reports WHERE service_id = ? LIMIT 1`,
      [serviceId],
    );
    const quickReport = quickReportRows[0] || null;

    let installationData = null;
    let reportRow = null;
    let isrSnapshot = null;

    if (isrId) {
      isrSnapshot = await loadIncompleteServiceReportViewPayload(serviceId, isrId, db);
      if (!isrSnapshot) {
        return NextResponse.json(
          { error: "Incomplete service report snapshot not found" },
          { status: 404, headers: noStoreHeaders },
        );
      }
    }

    if (isrSnapshot) {
      reportRow = null;
    } else if (reportId) {
      const [specificServiceReportRows] = await db.query(
        `SELECT * FROM service_reports WHERE id = ? AND service_id = ? LIMIT 1`,
        [reportId, serviceId],
      );
      reportRow = specificServiceReportRows[0] || null;

      const [specificInstallationRows] = await db.query(
        `SELECT * FROM installation_reports WHERE id = ? AND service_id = ? LIMIT 1`,
        [reportId, serviceId],
      );
      if (specificInstallationRows[0]) {
        installationData = specificInstallationRows[0];
      }

      if (!reportRow && !installationData) {
        return NextResponse.json(
          { error: "Service report not found" },
          { status: 404, headers: noStoreHeaders },
        );
      }
    } else {
      const [latestReportRows] = await db.query(
        `SELECT * FROM service_reports WHERE service_id = ? ORDER BY id DESC LIMIT 1`,
        [serviceId],
      );
      reportRow = latestReportRows[0] || null;
    }

    if (!installationData && !isrSnapshot) {
      const [installationRows] = await db.query(
        `SELECT * FROM installation_reports WHERE service_id = ? ORDER BY id DESC LIMIT 1`,
        [serviceRecord.service_id],
      );
      installationData = installationRows.length > 0 ? installationRows[0] : null;
    }

    let isrServiceReportRow = null;
    if (isrSnapshot) {
      const [isrSrepRows] = await db.query(
        `SELECT * FROM service_reports WHERE service_id = ? ORDER BY id DESC LIMIT 1`,
        [serviceId],
      );
      isrServiceReportRow = isrSrepRows?.[0] || null;
      installationData = buildInstallFromIncompleteServiceReport(
        isrSnapshot,
        installationData,
        isrServiceReportRow,
      );
    }

    const mergedRecord = isrSnapshot
      ? buildRecordFromIncompleteServiceReport(
          isrSnapshot,
          serviceRecord,
          isrServiceReportRow,
        )
      : mergeServiceReportRow(serviceRecord, reportRow);
    if (installationData?.id != null) {
      mergedRecord.report_db_id = installationData.id;
      mergedRecord.installation_report_id = installationData.id;
    }

    // ✅ Get warranty product details using serial number
    const serialNumber = serviceRecord.serial_number;
    let warrantyProduct = {};

    if (serialNumber) {
      await ensureWarrantySitePersonDesignationColumn(db);
      await ensureWarrantyProductRelocateAddressColumn(db);
      await ensureServiceRecordsAssignFollowupModeColumn(db);
      await ensureServiceRecordsInstallationModeColumn(db);
      const [warrantyRows] = await db.query(
        `SELECT product_name, model, customer_name, email, contact, 
                customer_address, installed_address, relocate_address, installation_date, 
                invoice_number, invoice_date,
                contact_person, site_person, site_contact, site_email,
                site_person_designation
         FROM warranty_products 
         WHERE serial_number = ?`,
        [serialNumber]
      );
      warrantyProduct = warrantyRows.length > 0 ? warrantyRows[0] : {};
      try {
        const [histRows] = await db.query(
          `SELECT previous_address, relocate_address, site_person, site_contact,
                  site_email, site_person_designation, assign_followup_mode
           FROM warranty_product_relocation_history
           WHERE serial_number = ?
           ORDER BY relocated_at DESC, id DESC
           LIMIT 1`,
          [serialNumber],
        );
        if (histRows?.[0]) {
          warrantyProduct.assign_snapshot = histRows[0];
        }
      } catch (err) {
        console.warn("[service-records] assign snapshot skipped:", err?.message || err);
      }
    }

    const warranty_expiry = computeWarrantyExpiryLabel(warrantyProduct);

    return NextResponse.json(
      {
        record: mergedRecord,
        product: warrantyProduct,
        install: installationData,
        installationReport: installationData,
        quickReport,
        reportSource: isrSnapshot
          ? "incomplete_service_reports"
          : installationData && String(reportId) === String(installationData.id)
            ? "installation_reports"
            : reportRow
              ? "service_reports"
              : installationData
                ? "installation_reports"
                : null,
        fetchedAt: Date.now(),
        // Flat fields for legacy service-report / update pages
        ...mergedRecord,
        warranty_info: warrantyProduct,
        warranty_expiry,
      },
      { headers: noStoreHeaders }
    );
  } catch (error) {
    console.error("Error fetching service record:", error);
    return NextResponse.json(
      { error: "Failed to fetch service record" },
      { status: 500, headers: noStoreHeaders }
    );
  }
}
