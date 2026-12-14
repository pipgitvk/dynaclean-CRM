import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";
import { ensureGemAssignableCrmCustomer } from "@/lib/scheduleVisitScope";
import { isSuperAdminRole } from "@/lib/roleKeyUtils";
import { ensureGemBidFollowupsTables } from "@/lib/gemBidFollowups";
import {
  ensureBidSupportCrmCustomerIdColumn,
  ensureGemCustomersTable,
  formatGemCustomerCode,
  GEM_CUSTOMER_JOIN_ON_SUPPORT_CRM_SQL,
} from "@/lib/gemCustomers";

function departmentFromBid(bid) {
  return {
    company: bid.dept_company?.trim() || null,
    client_name: bid.dept_client_name?.trim() || null,
    contact: bid.dept_contact?.trim() || null,
    email: bid.dept_email?.trim() || null,
    designation: bid.dept_designation?.trim() || null,
  };
}

function linkedCrmCustomerPayload(bid) {
  const id = String(bid.support_crm_customer_id ?? "").trim();
  if (!id) {
    return { support_crm_customer_id: null, linked_crm_customer: null };
  }
  const name = String(bid.crm_contact_name || "").trim();
  const gemRaw = bid.support_crm_gem_customer_id;
  const gemId =
    gemRaw != null && String(gemRaw).trim() !== "" ? Number(gemRaw) : null;
  const gemCustomerCode =
    gemId != null && !Number.isNaN(gemId) ? formatGemCustomerCode(gemId) : null;
  return {
    support_crm_customer_id: id,
    support_crm_gem_customer_id: Number.isNaN(gemId) ? null : gemId,
    linked_crm_customer: {
      customer_id: id,
      company: bid.crm_company?.trim() || null,
      phone: bid.crm_phone?.trim() || null,
      email: bid.crm_email?.trim() || null,
      contact_name: name || null,
      customer_name: name || null,
      gem_customer_id: Number.isNaN(gemId) ? null : gemId,
      gem_customer_code: gemCustomerCode,
    },
  };
}

async function loadFollowupBid(conn, bidId) {
  const [bidRows] = await conn.execute(
    `SELECT
        b.bid_id,
        b.bid_number,
        b.gem_bid_no,
        b.bid_title,
        b.bid_status,
        b.bid_submit_status,
        b.call_status,
        b.next_followup_date,
        b.bid_value,
        b.estimated_bid_value,
        b.bid_open_date,
        b.customer_id,
        b.support_crm_customer_id,
        b.dept_company,
        b.dept_client_name,
        b.dept_contact,
        b.dept_email,
        b.dept_designation,
        b.model_id,
        b.order_id,
        b.financial_our_position,
        b.financial_our_price,
        b.financial_l1_name,
        b.financial_l1_price,
        b.financial_l2_name,
        b.financial_l2_price,
        b.financial_l3_name,
        b.financial_l3_price,
        b.created_at,
        sc.company AS crm_company,
        sc.phone AS crm_phone,
        sc.email AS crm_email,
        TRIM(CONCAT(COALESCE(sc.first_name,''), ' ', COALESCE(sc.last_name,''))) AS crm_contact_name,
        gc_sc.gem_customer_id AS support_crm_gem_customer_id
       FROM bids b
       ${GEM_CUSTOMER_JOIN_ON_SUPPORT_CRM_SQL}
       WHERE b.bid_id = ?
       LIMIT 1`,
    [bidId],
  );
  return bidRows[0] || null;
}

/** Bid summary + follow-up history for GEM Support follow modal. */
export async function GET(_req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const resolved = await params;
    const bidId = parseInt(resolved.bid_id, 10);
    if (!bidId) return NextResponse.json({ error: "Invalid bid id" }, { status: 400 });

    const conn = await getDbConnection();
    await ensureGemBidFollowupsTables(conn);
    await ensureBidSupportCrmCustomerIdColumn(conn);
    await ensureGemCustomersTable(conn);

    const bid = await loadFollowupBid(conn, bidId);
    if (!bid) {
      return NextResponse.json({ error: "Bid not found" }, { status: 404 });
    }

    const [followups] = await conn.execute(
      `SELECT * FROM gem_bid_followups WHERE bid_id = ? ORDER BY created_at DESC`,
      [bidId],
    );

    const linked = linkedCrmCustomerPayload(bid);

    return NextResponse.json({
      success: true,
      data: {
        ...bid,
        ...linked,
        display_bid_no: bid.bid_number?.trim() || bid.gem_bid_no?.trim() || `#${bidId}`,
        department: departmentFromBid(bid),
        followups,
      },
    });
  } catch (error) {
    console.error("[gem-crm/support/bids followup GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load follow-up", success: false },
      { status: 500 },
    );
  }
}

/** Set or clear CRM customer link (`bids.support_crm_customer_id`). */
export async function PATCH(req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const resolved = await params;
    const bidId = parseInt(resolved.bid_id, 10);
    if (!bidId) return NextResponse.json({ error: "Invalid bid id" }, { status: 400 });

    const body = await req.json().catch(() => ({}));
    const raw = body.support_crm_customer_id;
    let supportCrmCustomerId = null;
    if (raw !== null && raw !== undefined && String(raw).trim() !== "") {
      supportCrmCustomerId = String(raw).trim();
    }

    const conn = await getDbConnection();
    await ensureBidSupportCrmCustomerIdColumn(conn);
    await ensureGemCustomersTable(conn);

    const [bidCheck] = await conn.execute(
      `SELECT bid_id, support_crm_customer_id FROM bids WHERE bid_id = ? LIMIT 1`,
      [bidId],
    );
    if (!bidCheck.length) {
      return NextResponse.json({ error: "Bid not found" }, { status: 404 });
    }

    const role = auth.payload?.role ?? auth.payload?.userRole;
    const existingLink = String(bidCheck[0].support_crm_customer_id ?? "").trim();
    const hadLink = existingLink !== "";
    if (hadLink) {
      const clearing = !supportCrmCustomerId;
      const replacing =
        supportCrmCustomerId && supportCrmCustomerId !== existingLink;
      if (clearing && !isSuperAdminRole(role)) {
        return NextResponse.json(
          {
            error: "Only Super Admin can remove a linked CRM customer.",
            success: false,
          },
          { status: 403 },
        );
      }
      if (replacing) {
        return NextResponse.json(
          {
            error:
              "CRM customer is locked on this bid. Super Admin must remove the link before assigning another.",
            success: false,
          },
          { status: 403 },
        );
      }
      if (!clearing && supportCrmCustomerId === existingLink) {
        const bid = await loadFollowupBid(conn, bidId);
        const linked = linkedCrmCustomerPayload(bid);
        return NextResponse.json({
          success: true,
          data: {
            bid_id: bidId,
            ...linked,
            department: departmentFromBid(bid),
          },
        });
      }
    }

    if (supportCrmCustomerId) {
      const [crm] = await conn.execute(
        `SELECT customer_id FROM customers WHERE customer_id = ? LIMIT 1`,
        [supportCrmCustomerId],
      );
      if (!crm.length) {
        return NextResponse.json({ error: "CRM customer not found" }, { status: 404 });
      }
      const assignCheck = await ensureGemAssignableCrmCustomer(
        conn,
        supportCrmCustomerId,
        auth.payload,
      );
      if (!assignCheck.ok) {
        return NextResponse.json(
          { error: assignCheck.error, success: false },
          { status: assignCheck.status },
        );
      }
    }

    await conn.execute(`UPDATE bids SET support_crm_customer_id = ? WHERE bid_id = ?`, [
      supportCrmCustomerId,
      bidId,
    ]);

    const bid = await loadFollowupBid(conn, bidId);
    const linked = linkedCrmCustomerPayload(bid);

    return NextResponse.json({
      success: true,
      data: {
        bid_id: bidId,
        ...linked,
        department: departmentFromBid(bid),
      },
    });
  } catch (error) {
    console.error("[gem-crm/support/bids followup PATCH]", error);
    return NextResponse.json(
      { error: error.message || "Failed to update CRM customer", success: false },
      { status: 500 },
    );
  }
}