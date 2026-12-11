"use client";

import { forwardRef, useMemo } from "react";
import { numberToWords } from "@/utils/NumbertoWord";
import {
  computeCreditNoteTotals,
  formatCreditNoteDate,
  formatCreditNoteMoney,
} from "@/lib/creditNoteTotals";
import { CREDIT_NOTE_DOCUMENT_CSS } from "@/components/credit-notes/creditNoteDocumentStyles";
import {
  CreditNoteLogoImg,
  CreditNoteSignatureImg,
} from "@/components/credit-notes/CreditNoteBrandImages";

const SHIPPING_LINES = [
  "Dynaclean Indsutries Pvt Ltd",
  "Plot no 1 Ranhola Road Mundka",
  "Village Delhi 110041",
];

const FROM_ADDRESS_LINES = [
  "4th Floor, PLOT No-9, Block-B, Pocket-3, Sector-17,",
  "Dwarka., Pincode:110078",
];

function CreditNoteDocumentInner({ cn, company }, ref) {
  const totals = useMemo(() => computeCreditNoteTotals(cn), [cn]);
  const { items, taxableAmount, totalTax, cgstTotal, sgstTotal, igstTotal, grandTotal } =
    totals;

  const wordsRaw = numberToWords(grandTotal) || "";
  const amountWords = wordsRaw.replace(/\s+ONLY\s*$/i, "").trim();

  const fillerCount = Math.max(0, 3 - items.length);

  return (
    <div ref={ref} className="cn-doc" data-credit-note-doc>
      <style dangerouslySetInnerHTML={{ __html: CREDIT_NOTE_DOCUMENT_CSS }} />

      <h1 className="cn-doc-title">Credit Note</h1>

      <table className="cn-doc-table cn-hdr" role="presentation">
        <tbody>
          <tr>
            <td>
              <div className="cn-logo-row">
                <CreditNoteLogoImg />
              </div>
              <p className="cn-lbl">Credit Note From</p>
              <p className="cn-strong">{company?.name || "—"}</p>
              {FROM_ADDRESS_LINES.map((line) => (
                <p key={line} className="cn-muted" style={{ margin: "2px 0" }}>
                  {line}
                </p>
              ))}
              <p style={{ margin: "4px 0 0 0" }}>GSTIN/UIN: {company?.gstin || "—"}</p>
              <p style={{ margin: "2px 0 0 0" }}>Contact No.: +91 9220454360</p>
            </td>
            <td>
              <p className="cn-lbl">Credit Note to</p>
              <p className="cn-strong">{cn?.company_name || "-"}</p>
              <p className="cn-muted" style={{ margin: "4px 0 0 0", whiteSpace: "pre-wrap" }}>
                {cn?.company_address || "-"}
              </p>
              {cn?.customer_gstin ? (
                <p style={{ margin: "6px 0 0 0" }}>GSTIN : {cn.customer_gstin}</p>
              ) : null}
            </td>
            <td>
              <p className="cn-lbl">Shipping to</p>
              {SHIPPING_LINES.map((line, i) => (
                <p key={line} className={i === 0 ? "cn-strong" : "cn-muted"} style={{ margin: i ? "2px 0 0 0" : 0 }}>
                  {line}
                </p>
              ))}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="cn-bar">Credit Note Details</div>
      <table className="cn-doc-table cn-meta" role="presentation">
        <tbody>
          <tr>
            <td className="cn-meta-l">
              <span className="cn-strong">Credit Note No.: </span>
              {cn?.credit_note_number}
            </td>
            <td>
              <span className="cn-strong">Credit Note Date: </span>
              {formatCreditNoteDate(cn?.credit_note_date)}
            </td>
          </tr>
          <tr>
            <td className="cn-meta-l">
              <span className="cn-strong">Invoice No.: </span>
              {cn?.invoice_no || "-"}
            </td>
            <td>
              <span className="cn-strong">Invoice Date: </span>
              {formatCreditNoteDate(cn?.invoice_date)}
            </td>
          </tr>
          <tr>
            <td colSpan={2}>
              <span className="cn-strong">Payment Date: </span>
              {formatCreditNoteDate(cn?.payment_date)}
            </td>
          </tr>
        </tbody>
      </table>

      <table className="cn-doc-table cn-items" role="presentation">
        <thead>
          <tr>
            <th style={{ width: "32px" }}>#</th>
            <th>Description</th>
            <th className="cn-c" style={{ width: "88px" }}>
              HSN/SAC Code
            </th>
            <th className="cn-c" style={{ width: "56px" }}>
              Quantity
            </th>
            <th className="cn-c" style={{ width: "48px" }}>
              Unit
            </th>
            <th className="cn-r" style={{ width: "72px" }}>
              Rate
            </th>
            <th className="cn-r" style={{ width: "88px" }}>
              Taxable Amount
            </th>
            <th className="cn-r" style={{ width: "64px" }}>
              Tax
            </th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={8} className="cn-c" style={{ padding: "24px", color: "#6b7280" }}>
                No items
              </td>
            </tr>
          ) : (
            items.map((item, idx) => {
              const taxableAmt = Number(item.taxable_price || 0);
              const gstRate = Number(item.gst_rate || 0);
              const tax = (taxableAmt * gstRate) / 100;
              return (
                <tr key={item.id ?? idx}>
                  <td className="cn-c">{idx + 1}</td>
                  <td>
                    <span className="cn-strong">{item.item_name || "-"}</span>
                    {item.item_code ? (
                      <span className="cn-sm"> ({item.item_code})</span>
                    ) : null}
                    {item.specification ? (
                      <p className="cn-sm">{item.specification}</p>
                    ) : null}
                  </td>
                  <td className="cn-c">{item.hsn_sac || "-"}</td>
                  <td className="cn-c">{item.quantity ?? 1}</td>
                  <td className="cn-c">{item.unit || "Nos"}</td>
                  <td className="cn-r">{formatCreditNoteMoney(item.price_per_unit)}</td>
                  <td className="cn-r">{formatCreditNoteMoney(item.taxable_price)}</td>
                  <td className="cn-r">{formatCreditNoteMoney(tax)}</td>
                </tr>
              );
            })
          )}
          {Array.from({ length: fillerCount }).map((_, i) => (
            <tr key={`f-${i}`} className="cn-filler">
              <td colSpan={8}>&nbsp;</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="cn-doc-table cn-totals" role="presentation">
        <tbody>
          <tr>
            <td>
              <p style={{ margin: "0 0 8px 0" }}>
                <span className="cn-strong">Taxable Amount : </span>
                {formatCreditNoteMoney(taxableAmount)}
              </p>
              <p className="cn-words">{amountWords} ONLY</p>
            </td>
            <td>
              <p className="cn-strong" style={{ margin: "0 0 4px 0" }}>
                Total (before tax):
              </p>
              <table className="cn-tax-mini" role="presentation">
                <thead>
                  <tr>
                    <th>CGST</th>
                    <th>SGST</th>
                    <th>IGST</th>
                    <th>Cess</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{cgstTotal > 0 ? formatCreditNoteMoney(cgstTotal) : "-"}</td>
                    <td>{sgstTotal > 0 ? formatCreditNoteMoney(sgstTotal) : "-"}</td>
                    <td>{igstTotal > 0 ? formatCreditNoteMoney(igstTotal) : "-"}</td>
                    <td>-</td>
                  </tr>
                </tbody>
              </table>
              <p style={{ margin: "0 0 4px 0", fontSize: "11.5px" }}>
                <span className="cn-strong">Total Tax: </span>
                {formatCreditNoteMoney(totalTax)}
              </p>
              <p style={{ margin: "0 0 4px 0", fontSize: "12px" }}>
                Total (after tax): {formatCreditNoteMoney(grandTotal)}
              </p>
              <div className="cn-grand">Grand Total:&nbsp; Rs. {formatCreditNoteMoney(grandTotal)}</div>
            </td>
          </tr>
        </tbody>
      </table>

      <table className="cn-doc-table cn-foot" role="presentation">
        <tbody>
          <tr>
            <td>
              <p className="cn-strong" style={{ margin: 0 }}>
                Terms and Conditions:
              </p>
            </td>
            <td className="cn-sign">
              <div className="cn-sign-inner">
                <CreditNoteSignatureImg />
                <p className="cn-strong" style={{ margin: 0 }}>
                  Authorized Signatory
                </p>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const CreditNoteDocument = forwardRef(CreditNoteDocumentInner);
export default CreditNoteDocument;