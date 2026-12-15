/** Creator display for GEM Support bid list queries (alias `b`). */
export const GEM_SUPPORT_BID_CREATOR_JOINS = `
  LEFT JOIN emplist gem_bid_cb_emp ON (
    gem_bid_cb_emp.empId = b.created_by
    OR gem_bid_cb_emp.client_index = b.created_by
  )
  LEFT JOIN rep_list gem_bid_cb_rep ON gem_bid_cb_rep.empId = b.created_by
`;

export const GEM_SUPPORT_BID_CREATOR_SELECT = `
  b.created_by,
  COALESCE(
    NULLIF(TRIM(gem_bid_cb_emp.username), ''),
    NULLIF(TRIM(gem_bid_cb_rep.username), '')
  ) AS created_by_username,
  COALESCE(
    NULLIF(TRIM(gem_bid_cb_emp.username), ''),
    NULLIF(TRIM(gem_bid_cb_rep.username), ''),
    CASE WHEN b.created_by IS NOT NULL THEN CONCAT('Employee #', b.created_by) END
  ) AS created_by_name,
  b.support_rm_rejected_at,
  b.support_rm_rejected_by,
  b.support_rm_reject_remark,
`;