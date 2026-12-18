import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { ensureServiceRecordsThirdPartyAssignColumns } from "@/lib/ensureServiceRecordsThirdPartyAssignColumns";
import { ensureServiceRecordsEngineerAssignedByColumn } from "@/lib/ensureServiceRecordsEngineerAssignedByColumn";
import { sqlTrimUtf8Eq, sqlTrimUtf8EqColumns } from "@/lib/sqlUtf8Compare";
import { applyInstallationAssignSiteRelocation } from "@/lib/warrantyProductRelocationOnAssign";
import { relocationChangeSourceFromServiceType } from "@/lib/serviceBeforeInstallationWpList";
import {
  ensureServiceRecordsAssignFollowupModeColumn,
  ensureServiceRecordsInstallationModeColumn,
} from "@/lib/ensureOpenInstallationAssignColumns";
import { normalizeInstallationMode } from "@/lib/installationMode";
import { invalidateOpenInstallationListCaches } from "@/lib/serviceBeforeInstallationQueries";

function pickFirst(...values) {
  for (const value of values) {
    const s = String(value ?? "").trim();
    if (s) return s;
  }
  return "";
}

async function resolveInstallationSite(conn, svc, body) {
  let installation_address = pickFirst(body.installation_address);
  let site_person = pickFirst(body.site_person);
  let site_email = pickFirst(body.site_email);
  let site_contact = pickFirst(body.site_contact);

  const serial = pickFirst(svc?.serial_number);
  if (serial && (!installation_address || !site_person || !site_contact)) {
    const [wpRows] = await conn.execute(
      `SELECT installed_address, site_person, site_email, site_contact,
              contact, email, contact_person
       FROM warranty_products
       WHERE ${sqlTrimUtf8Eq("serial_number")}
       ORDER BY id DESC
       LIMIT 1`,
      [serial],
    );
    const wp = wpRows?.[0];
    if (wp) {
      installation_address = pickFirst(installation_address, wp.installed_address);
      site_person = pickFirst(site_person, wp.site_person, wp.contact_person);
      site_email = pickFirst(site_email, wp.site_email, wp.email);
      site_contact = pickFirst(site_contact, wp.site_contact, wp.contact);
    }
  }

  if (!installation_address || !site_person || !site_contact) {
    try {
      const [orderRows] = await conn.execute(
        `SELECT
           no.delivery_location,
           no.company_address,
           no.client_name,
           no.email AS order_email,
           no.contact AS order_contact,
           cust.email AS customer_email
         FROM service_records sr
         LEFT JOIN dispatch d
           ON ${sqlTrimUtf8EqColumns("d.serial_no", "sr.serial_number")}
         LEFT JOIN neworder no
           ON ${sqlTrimUtf8EqColumns("no.quote_number", "d.quote_number")}
         LEFT JOIN quotations_records qr
           ON ${sqlTrimUtf8EqColumns("qr.quote_number", "no.quote_number")}
         LEFT JOIN customers cust
           ON cust.customer_id = qr.customer_id
         WHERE sr.service_id = ?
         LIMIT 1`,
        [svc.service_id],
      );
      const order = orderRows?.[0];
      if (order) {
        installation_address = pickFirst(
          installation_address,
          order.delivery_location,
          order.company_address,
        );
        site_person = pickFirst(site_person, order.client_name);
        site_email = pickFirst(site_email, order.order_email, order.customer_email);
        site_contact = pickFirst(site_contact, order.order_contact);
      }
    } catch (err) {
      console.warn(
        "[service-status/assign] order site fallback skipped:",
        err?.message || err,
      );
    }
  }

  return { installation_address, site_person, site_email, site_contact };
}

export async function POST(req) {
  try {
    const {
      service_id,
      assigned_to,
      third_party_engineer_id,
      installation_address,
      site_person,
      site_email,
      site_contact,
      site_person_designation,
      followup_by,
      installation_mode: installationModeRaw,
      open_installation_assign: openInstallationAssign,
    } = await req.json();

    if (!service_id || !assigned_to) {
      return NextResponse.json(
        { success: false, message: "service_id and assigned_to are required" },
        { status: 400 }
      );
    }

    const conn = await getDbConnection();

    await ensureServiceRecordsAssignFollowupModeColumn(conn);
    await ensureServiceRecordsInstallationModeColumn(conn);
    const installationMode = normalizeInstallationMode(installationModeRaw);
    const [svcRows] = await conn.execute(
      `SELECT service_id, serial_number, assign_followup_mode, installation_mode,
              UPPER(TRIM(COALESCE(service_type, ''))) AS service_type
       FROM service_records WHERE service_id = ? LIMIT 1`,
      [service_id],
    );
    const svc = svcRows?.[0];
    const isInstallation = svc?.service_type === "INSTALLATION";
    const openInstallationDeliveredAssign = Boolean(openInstallationAssign);
    let site = {
      installation_address,
      site_person,
      site_email,
      site_contact,
    };

    const designation = pickFirst(site_person_designation);
    const followupMode = String(followup_by || "")
      .trim()
      .toLowerCase();
    const savedFollowup = String(svc?.assign_followup_mode || "")
      .trim()
      .toLowerCase();
    const siteAlreadySaved =
      savedFollowup === "call" || savedFollowup === "message";
    const usesDeliveredSiteFlow =
      isInstallation ||
      (openInstallationDeliveredAssign && Boolean(svc?.serial_number));

    if (usesDeliveredSiteFlow && !siteAlreadySaved) {
      site = await resolveInstallationSite(conn, svc, {
        installation_address,
        site_person,
        site_email,
        site_contact,
      });
      const missing = [];
      if (!site.installation_address) missing.push("installation_address");
      if (!site.site_person) missing.push("site_person");
      if (!site.site_contact) missing.push("site_contact");
      if (openInstallationDeliveredAssign) {
        if (!designation) missing.push("designation");
        if (followupMode !== "call" && followupMode !== "message") {
          missing.push("followup_by");
        }
        const modeToSave =
          installationMode ||
          normalizeInstallationMode(svc?.installation_mode);
        if (!modeToSave) {
          missing.push("installation_mode");
        }
      }
      if (missing.length) {
        return NextResponse.json(
          {
            success: false,
            message: `Missing: ${missing.join(", ")}`,
          },
          { status: 400 },
        );
      }
      if (String(assigned_to).trim().toUpperCase() === "NOT ASSIGNED") {
        return NextResponse.json(
          { success: false, message: "Please select an engineer to assign." },
          { status: 400 },
        );
      }
    } else if (
      usesDeliveredSiteFlow &&
      String(assigned_to).trim().toUpperCase() === "NOT ASSIGNED"
    ) {
      return NextResponse.json(
        { success: false, message: "Please select an engineer to assign." },
        { status: 400 },
      );
    }

    if (usesDeliveredSiteFlow && openInstallationDeliveredAssign) {
      const modeToSave =
        installationMode ||
        normalizeInstallationMode(svc?.installation_mode);
      if (!modeToSave) {
        return NextResponse.json(
          {
            success: false,
            message: "installation_mode is required (By Video Call / By Site Visit).",
          },
          { status: 400 },
        );
      }
    }
    await ensureServiceRecordsThirdPartyAssignColumns(conn);
    await ensureServiceRecordsEngineerAssignedByColumn(conn);

    const payload = await getSessionPayload();
    const engineerAssignedBy =
      String(payload?.username || payload?.name || "").trim() || "admin";

    const tpIdRaw = third_party_engineer_id;
    const tpId =
      tpIdRaw === "" || tpIdRaw === null || tpIdRaw === undefined
        ? null
        : Number(tpIdRaw);
    const hasThirdParty = Number.isFinite(tpId) && tpId > 0;

    let assignedToType = hasThirdParty ? "third_party" : "internal";
    let assignedToId = hasThirdParty ? tpId : null;

    if (hasThirdParty) {
      const [engRows] = await conn.execute(
        `SELECT engineer_id, name FROM third_party_service_engineers
         WHERE engineer_id = ? AND status = 'active' LIMIT 1`,
        [tpId]
      );
      if (!engRows.length) {
        return NextResponse.json(
          { success: false, message: "Third-party engineer not found or inactive" },
          { status: 400 }
        );
      }
    }

    const [result] = await conn.execute(
      `UPDATE service_records
       SET assigned_to = ?,
           assigned_to_type = ?,
           assigned_to_id = ?,
           third_party_engineer_id = ?,
           engineer_assigned_by = ?
       WHERE service_id = ?`,
      [
        String(assigned_to).trim(),
        assignedToType,
        assignedToId,
        hasThirdParty ? tpId : null,
        engineerAssignedBy,
        service_id,
      ]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { success: false, message: "No record found with that Service ID." },
        { status: 404 }
      );
    }

    let relocation = { applied: false };
    if (usesDeliveredSiteFlow && svc?.serial_number && !siteAlreadySaved) {
      relocation = await applyInstallationAssignSiteRelocation(conn, {
        serial_number: svc.serial_number,
        nextAddress: site.installation_address,
        nextPerson: site.site_person,
        nextContact: site.site_contact,
        relocatedBy: engineerAssignedBy,
        siteEmail: pickFirst(site_email, site.site_email),
        siteDesignation: designation,
        assignFollowupMode: followupMode,
        recordFullAssignSnapshot: openInstallationDeliveredAssign,
        changeSource: relocationChangeSourceFromServiceType(svc.service_type),
      });
      if (openInstallationDeliveredAssign && designation) {
        try {
          await conn.execute(
            `UPDATE warranty_products
             SET site_person_designation = ?
             WHERE TRIM(serial_number) = TRIM(?)`,
            [designation, svc.serial_number],
          );
        } catch (err) {
          console.warn("[service-status/assign] designation:", err?.message);
        }
      }
    }

    if (
      openInstallationDeliveredAssign &&
      !siteAlreadySaved &&
      (followupMode === "call" || followupMode === "message")
    ) {
      try {
        await conn.execute(
          `UPDATE service_records SET assign_followup_mode = ? WHERE service_id = ?`,
          [followupMode, service_id],
        );
      } catch (err) {
        console.warn("[service-status/assign] followup mode:", err?.message);
      }
    }

    if (usesDeliveredSiteFlow) {
      const modeToPersist =
        installationMode ||
        normalizeInstallationMode(svc?.installation_mode);
      if (modeToPersist) {
        try {
          await conn.execute(
            `UPDATE service_records SET installation_mode = ? WHERE service_id = ?`,
            [modeToPersist, service_id],
          );
        } catch (err) {
          console.warn("[service-status/assign] installation_mode:", err?.message);
        }
      }
    }

    invalidateOpenInstallationListCaches();

    return NextResponse.json({
      success: true,
      message: "Assigned successfully",
      engineer_assigned_by: engineerAssignedBy,
      relocation,
    });
  } catch (error) {
    console.error("Error assigning service:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}
