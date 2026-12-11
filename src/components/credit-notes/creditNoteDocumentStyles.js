/** Self-contained CSS (hex/rgb only) — safe for html2canvas; no Tailwind. */
export const CREDIT_NOTE_DOCUMENT_CSS = `
.cn-doc {
  width: 900px;
  max-width: 100%;
  margin: 0 auto;
  background: #ffffff;
  color: #000000;
  border: 1px solid #9ca3af;
  font-family: Arial, Helvetica, sans-serif;
  font-size: 13px;
  line-height: 1.45;
  box-sizing: border-box;
}
.cn-doc * { box-sizing: border-box; }
.cn-doc-title {
  text-align: center;
  padding: 8px 4px;
  border-bottom: 1px solid #9ca3af;
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  color: #1d4ed8;
  letter-spacing: 0.02em;
}
.cn-doc-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}
.cn-doc-table td,
.cn-doc-table th {
  vertical-align: top;
  word-wrap: break-word;
  overflow-wrap: break-word;
}
.cn-hdr td {
  padding: 12px;
  border-right: 1px solid #9ca3af;
  border-bottom: 1px solid #9ca3af;
  font-size: 12.5px;
  line-height: 1.45;
  width: 33.33%;
}
.cn-hdr td:last-child { border-right: none; }
.cn-logo-row { margin-bottom: 8px; }
.cn-logo-img {
  display: block;
  width: 110px;
  height: auto;
  max-height: 64px;
  object-fit: contain;
}
.cn-lbl { font-weight: 700; font-size: 12px; margin: 0 0 4px 0; }
.cn-strong { font-weight: 700; }
.cn-muted { color: #374151; }
.cn-sm { font-size: 11px; color: #4b5563; line-height: 1.35; margin: 4px 0 0 0; }
.cn-bar {
  background: #f3f4f6;
  text-align: center;
  font-weight: 700;
  padding: 4px 8px;
  border-bottom: 1px solid #9ca3af;
  font-size: 13px;
}
.cn-meta td {
  padding: 6px 12px;
  border-bottom: 1px solid #9ca3af;
  font-size: 12.5px;
  width: 50%;
}
.cn-meta td.cn-meta-l { border-right: 1px solid #9ca3af; }
.cn-items th {
  background: #1d4ed8;
  color: #ffffff;
  font-weight: 700;
  font-size: 12px;
  padding: 6px 8px;
  border: 1px solid #2563eb;
  text-align: left;
}
.cn-items th.cn-c { text-align: center; }
.cn-items th.cn-r { text-align: right; }
.cn-items td {
  padding: 6px 8px;
  border: 1px solid #d1d5db;
  font-size: 12px;
  vertical-align: top;
  line-height: 1.4;
}
.cn-items td.cn-c { text-align: center; }
.cn-items td.cn-r { text-align: right; }
.cn-filler td { padding: 8px; border: 1px solid #e5e7eb; height: 28px; }
.cn-totals td {
  padding: 12px;
  border-bottom: 1px solid #9ca3af;
  font-size: 12px;
  vertical-align: top;
  width: 50%;
}
.cn-totals td:first-child { border-right: 1px solid #9ca3af; }
.cn-tax-mini { width: 100%; border-collapse: collapse; margin: 4px 0 8px 0; font-size: 11.5px; }
.cn-tax-mini th, .cn-tax-mini td {
  border: 1px solid #9ca3af;
  padding: 3px 6px;
  text-align: center;
}
.cn-grand {
  background: #fde047;
  padding: 6px 8px;
  margin-top: 6px;
  font-weight: 700;
  font-size: 13px;
}
.cn-foot td {
  padding: 12px;
  vertical-align: top;
  width: 50%;
  min-height: 90px;
  font-size: 12px;
}
.cn-foot td:first-child { border-right: 1px solid #9ca3af; }
.cn-sign {
  text-align: right;
  vertical-align: bottom;
}
.cn-sign-inner {
  display: inline-block;
  text-align: center;
}
.cn-sign-inner img { display: block; margin: 0 auto 4px auto; }
.cn-words { font-weight: 700; font-size: 11.5px; text-transform: uppercase; margin-top: 12px; line-height: 1.4; }
`;