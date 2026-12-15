import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { ensureGemSupportSubmissionRejectColumns } from "@/lib/gemSupportSubmissionManage";
import { resolveGemSupportOwnerIds } from "@/lib/gemCrmAuth";

/** Bids rejected by reporting manager — shown to GEM user who owns the same gem_bid_no. */
export async function GET() {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized", success: false }, { status: 401 });
    }

    const ownerIds = await resolveGemSupportOwnerIds(payload);
    if (!ownerIds.length) {
      return NextResponse.json({ success: true, data: [] });
    }

    const conn = await getDbConnection();
    await ensureGemSupportSubmissionRejectColumns(conn);

    const idPh = ownerIds.map(() => "?").join(", ");
    const [rows] = await conn.execute(
      `SELECT
        rej.bid_id,
        rej.gem_bid_no,
        rej.bid_number,
        rej.bid_title,
        rej.support_rm_rejected_at,
        rej.support_rm_rejected_by,
        rej.support_rm_reject_remark
       FROM bids rej
       WHERE rej.support_rm_rejected_at IS NOT NULL
         AND TRIM(COALESCE(rej.gem_bid_no, '')) <> ''
         AND (
           rej.created_by IN (${idPh})
           OR LOWER(TRIM(rej.gem_bid_no)) IN (
             SELECT LOWER(TRIM(COALESCE(m.gem_bid_no, '')))
             FROM bids m
             WHERE m.created_by IN (${idPh})
               AND TRIM(COALESCE(m.gem_bid_no, '')) <> ''
           )
         )
       ORDER BY rej.support_rm_rejected_at DESC
       LIMIT 50`,
      [...ownerIds, ...ownerIds],
    );

    const byGemNo = new Map();
    for (const row of rows || []) {
      const key = String(row.gem_bid_no || "").trim().toLowerCase();
      if (!key || byGemNo.has(key)) continue;
      byGemNo.set(key, row);
    }

    return NextResponse.json({
      success: true,
      data: [...byGemNo.values()],
    });
  } catch (err) {
    console.error("[gem-crm/support/rejected-bids-for-me]", err);
    return NextResponse.json(
      { error: err.message || "Server error", success: false },
      { status: 500 },
    );
  }
}