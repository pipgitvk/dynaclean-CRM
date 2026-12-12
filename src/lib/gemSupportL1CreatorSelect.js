/** Creator display for GEM Support L1 list queries (table alias `l`). */
export const GEM_SUPPORT_L1_CREATOR_JOINS = `
  LEFT JOIN emplist gem_l1_cb_emp ON (
    gem_l1_cb_emp.empId = l.created_by
    OR gem_l1_cb_emp.client_index = l.created_by
  )
  LEFT JOIN rep_list gem_l1_cb_rep ON gem_l1_cb_rep.empId = l.created_by
`;

export const GEM_SUPPORT_L1_CREATOR_SELECT = `
  l.created_by,
  DATE(l.created_at) AS record_created_date,
  COALESCE(
    NULLIF(TRIM(gem_l1_cb_emp.username), ''),
    NULLIF(TRIM(gem_l1_cb_rep.username), ''),
    CASE WHEN l.created_by IS NOT NULL THEN CONCAT('Employee #', l.created_by) END
  ) AS created_by_name
`;

export function parseL1ListCreatedDateParam(raw) {
  const s = String(raw || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  return s;
}