import { ensureWarrantyProductRelocateAddressColumn } from "@/lib/ensureWarrantyProductRelocateAddressColumn";
import {
  RELOCATION_CHANGE_SOURCES,
  normalizeRelocationChangeSource,
} from "@/lib/serviceBeforeInstallationWpList";

export function normalizeAddressForComparison(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function normText(value) {
  return String(value ?? "").trim();
}

function buildHistoryEntry(row) {
  if (!row) return null;
  return {
    previous_address: row.previous_address ?? null,
    relocate_address: row.relocate_address ?? null,
    site_person: row.site_person ?? null,
    site_contact: row.site_contact ?? null,
    site_email: row.site_email ?? null,
    site_person_designation: row.site_person_designation ?? null,
    assign_followup_mode: row.assign_followup_mode ?? null,
    relocated_by: row.relocated_by ?? null,
    relocated_at: row.relocated_at ?? new Date().toISOString(),
    change_source: normalizeRelocationChangeSource(row.change_source) || null,
  };
}

/**
 * On installation assign: never overwrite warranty registration
 * (installed_address, site_person, site_contact). Append relocation history
 * and set relocate_address when the delivery address changes.
 */
export async function applyInstallationAssignSiteRelocation(
  conn,
  {
    serial_number,
    nextAddress,
    nextPerson,
    nextContact,
    relocatedBy,
    siteEmail = "",
    siteDesignation = "",
    assignFollowupMode = "",
    recordFullAssignSnapshot = false,
    changeSource = "",
  },
) {
  const serial = normText(serial_number);
  if (!serial) return { applied: false };

  await ensureWarrantyProductRelocateAddressColumn(conn);

  const [wpRows] = await conn.execute(
    `SELECT installed_address, relocate_address, site_person, site_contact
     FROM warranty_products
     WHERE TRIM(serial_number) = TRIM(?)
     LIMIT 1`,
    [serial],
  );
  const wp = wpRows?.[0];
  if (!wp) return { applied: false };

  const registeredPerson = normText(wp.site_person);
  const registeredContact = normText(wp.site_contact);
  const previousAddress = normText(wp.relocate_address || wp.installed_address);

  const nextAddr = normText(nextAddress);
  const nextPers = normText(nextPerson);
  const nextCont = normText(nextContact);
  const nextEmail = normText(siteEmail);
  const nextDesignation = normText(siteDesignation);
  const nextFollowup = normText(assignFollowupMode).toLowerCase();

  const addressChanged =
    normalizeAddressForComparison(nextAddr) !==
    normalizeAddressForComparison(previousAddress);
  const personChanged = nextPers !== registeredPerson;
  const contactChanged = nextCont !== registeredContact;

  if (
    !recordFullAssignSnapshot &&
    !addressChanged &&
    !personChanged &&
    !contactChanged
  ) {
    return { applied: false };
  }

  const relocatedByName = normText(relocatedBy) || null;
  const historyRelocateAddress = nextAddr || previousAddress;
  const historyChangeSource =
    normalizeRelocationChangeSource(changeSource) ||
    RELOCATION_CHANGE_SOURCES.INSTALLATION;
  let historyEntry = null;

  if (
    recordFullAssignSnapshot ||
    addressChanged ||
    personChanged ||
    contactChanged
  ) {
    await conn.execute(
      `INSERT INTO warranty_product_relocation_history
        (serial_number, previous_address, relocate_address, site_person, site_contact,
         site_email, site_person_designation, assign_followup_mode, relocated_by, change_source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        serial,
        previousAddress || null,
        historyRelocateAddress || previousAddress || nextAddr,
        nextPers || null,
        nextCont || null,
        nextEmail || null,
        nextDesignation || null,
        nextFollowup || null,
        relocatedByName,
        historyChangeSource,
      ],
    );
    historyEntry = buildHistoryEntry({
      previous_address: previousAddress || null,
      relocate_address: historyRelocateAddress || null,
      site_person: nextPers || null,
      site_contact: nextCont || null,
      site_email: nextEmail || null,
      site_person_designation: nextDesignation || null,
      assign_followup_mode: nextFollowup || null,
      relocated_by: relocatedByName,
      change_source: historyChangeSource,
    });
  }

  let relocateColumn = normText(wp.relocate_address);
  if (addressChanged) {
    relocateColumn = nextAddr;
    await conn.execute(
      `UPDATE warranty_products
       SET relocate_address = ?
       WHERE TRIM(serial_number) = TRIM(?)`,
      [relocateColumn || null, serial],
    );
  }

  return {
    applied: true,
    relocation_history: Boolean(historyEntry),
    relocate_address: addressChanged ? relocateColumn || null : undefined,
    history_entry: historyEntry,
  };
}