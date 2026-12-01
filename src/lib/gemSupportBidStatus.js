/** Outcome status on GEM Support add/edit (maps to bids.bid_status when won/lost). */
export const SUPPORT_BID_STATUSES = ["pending", "won", "lost"];

export const SUPPORT_BID_STATUS_LABELS = {
  pending: "Pending",
  won: "Won",
  lost: "Lost",
};

/** Legacy pipeline statuses — shown as tags; stored in bids.bid_status when outcome is pending. */
export const WORKFLOW_BID_STATUSES = [
  "new",
  "under_review",
  "technical_preparation",
  "submitted",
  "technical_qualified",
  "opened",
  "ra_participated",
  "cancelled",
];

export const WORKFLOW_BID_STATUS_LABELS = {
  new: "New",
  under_review: "Under Review",
  technical_preparation: "Technical Preparation",
  submitted: "Submitted",
  technical_qualified: "Technical Qualified",
  opened: "Opened",
  ra_participated: "RA Participated",
  cancelled: "Cancelled",
};

export const WORKFLOW_BID_STATUS_TAG_STYLES = {
  new: "border-blue-200 bg-blue-50 text-blue-800",
  under_review: "border-amber-200 bg-amber-50 text-amber-900",
  technical_preparation: "border-violet-200 bg-violet-50 text-violet-900",
  submitted: "border-indigo-200 bg-indigo-50 text-indigo-900",
  technical_qualified: "border-teal-200 bg-teal-50 text-teal-900",
  opened: "border-sky-200 bg-sky-50 text-sky-900",
  ra_participated: "border-orange-200 bg-orange-50 text-orange-900",
  cancelled: "border-slate-200 bg-slate-100 text-slate-700",
};

export function bidStatusToSupportForm(dbStatus) {
  const s = String(dbStatus || "").toLowerCase();
  if (s === "won") return "won";
  if (s === "lost") return "lost";
  return "pending";
}

export function workflowStatusFromDb(dbStatus) {
  const s = String(dbStatus || "").toLowerCase();
  if (s === "won" || s === "lost") return "";
  if (WORKFLOW_BID_STATUSES.includes(s)) return s;
  return "new";
}

export function resolveBidStatusForSave(outcomeStatus, workflowTag) {
  const outcome = String(outcomeStatus || "pending").toLowerCase();
  if (outcome === "won" || outcome === "lost") return outcome;
  const tag = String(workflowTag || "").toLowerCase();
  if (tag && WORKFLOW_BID_STATUSES.includes(tag)) return tag;
  return "opened";
}

export function isLostBidOutcome(outcomeStatus) {
  return String(outcomeStatus || "").toLowerCase() === "lost";
}

/** @returns {string|null} Error message if invalid */
export function validateLostRemarkRequired(outcomeStatus, remarks) {
  if (!isLostBidOutcome(outcomeStatus)) return null;
  if (!String(remarks || "").trim()) {
    return "Remark is required when status is Lost";
  }
  return null;
}

/** @deprecated use resolveBidStatusForSave */
export function supportFormToBidStatus(formStatus) {
  return resolveBidStatusForSave(formStatus, "opened");
}