import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { canAccessProspectsRole } from "@/lib/prospectAccess";
import { getQuotationPrefillForProspects } from "@/lib/getQuotationPrefillForProspects";
import { userMayUseCustomerForProspect } from "@/lib/prospectCustomerAccess";
import { getCustomerDisplayNamesByCustomerIds } from "@/lib/getCustomerDisplayNamesByCustomerIds";

export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload || !canAccessProspectsRole(payload.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const quoteNumber = String(searchParams.get("quote_number") ?? "").trim();
    if (!quoteNumber) {
      return NextResponse.json(
        { success: false, error: "quote_required" },
        { status: 400 },
      );
    }

    const conn = await getDbConnection();
    const [heads] = await conn.execute(
      `SELECT customer_id, quote_number, grand_total
       FROM quotations_records
       WHERE TRIM(quote_number) = TRIM(?)
          OR UPPER(TRIM(quote_number)) = UPPER(TRIM(?))
       LIMIT 1`,
      [quoteNumber, quoteNumber],
    );
    const head = heads?.[0];
    if (!head) {
      return NextResponse.json({
        success: false,
        error: "not_found",
        customer_id: null,
        quote_number: null,
        lines: [],
        grand_total: null,
      });
    }

    const customerId = String(head.customer_id ?? "").trim();
    const canonicalQuote = String(head.quote_number ?? "").trim();
    if (!customerId || !canonicalQuote) {
      return NextResponse.json({
        success: false,
        error: "not_found",
        customer_id: null,
        quote_number: null,
        lines: [],
        grand_total: null,
      });
    }

    const allowed = await userMayUseCustomerForProspect(
      conn,
      customerId,
      payload,
    );
    if (!allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "not_allowed",
          customer_id: customerId,
          quote_number: canonicalQuote,
          lines: [],
          grand_total: null,
        },
        { status: 403 },
      );
    }

    const pre = await getQuotationPrefillForProspects(
      conn,
      canonicalQuote,
      [customerId],
      payload,
    );
    const block = pre.quotationLinesByCustomer?.[customerId];
    const lines = block?.lines?.length ? block.lines : [];

    const names = await getCustomerDisplayNamesByCustomerIds(conn, [customerId]);
    let grand_total =
      head.grand_total != null ? Number(head.grand_total) : null;
    if (grand_total != null && Number.isNaN(grand_total)) grand_total = null;

    return NextResponse.json({
      success: true,
      customer_id: customerId,
      customer_name: names[String(customerId)] ?? null,
      quote_number: canonicalQuote,
      grand_total,
      lines,
    });
  } catch (e) {
    console.error("quotation-prefill:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 },
    );
  }
}