

// "use client";
// import dayjs from "dayjs";

// export default function FollowUpHistory({ entries, cust_analysis_external }) {
//   const uploads = cust_analysis_external?.uploads || [];

//   const combinedData = [];


//   entries.forEach((e) => {
//     combinedData.push({
//       next_followup_date: e.next_followup_date || "-",
//       followed_by: e.followed_by || "-",
//       followed_date: e.followed_date || "-",
//       mode: e.comm_mode || "-",
//       remarks: e.notes || "-",
//       datetime: "-",
//       user_name: "-",
//       summary: "-",
//       keypoints: "-",
//       sortDate: e.followed_date,
//     });
//   });

//   // Add external uploads
//   uploads.forEach((u) => {
//     combinedData.push({
//       next_followup_date: "-",
//       followed_by: "-",
//       followed_date: "-",
//       mode: "-",
//       remarks: "-",
//       datetime: u.datetime || "-",
//       user_name: u.user_name || "-",
//       summary: u.summary || "-",
//       keypoints: u.keypoints || "-",
//       sortDate: u.datetime,
//     });
//   });

//   // Sort by latest date
//   combinedData.sort(
//     (a, b) =>
//       dayjs(b.sortDate || 0).valueOf() -
//       dayjs(a.sortDate || 0).valueOf()
//   );

//   return (
//     <div className="overflow-x-auto bg-white shadow rounded w-full">
//       <table className="min-w-full divide-y divide-gray-200 text-sm">
//         <thead className="bg-gray-100 text-gray-700 uppercase text-xs tracking-wide">
//           <tr>
//             <th className="px-4 py-3">Next Follow-up</th>
//             <th className="px-4 py-3">Followed By</th>
//             <th className="px-4 py-3">Followed Date</th>
//             <th className="px-4 py-3">Mode</th>
//             <th className="px-4 py-3">Remarks</th>
//             <th className="px-4 py-3">Date & Time</th>
//             <th className="px-4 py-3">User</th>
//             <th className="px-4 py-3">Summary</th>
//             <th className="px-4 py-3">Key Points</th>
//           </tr>
//         </thead>

//         <tbody className="bg-white divide-y divide-gray-200">
//           {combinedData.map((row, i) => (
//             <tr key={i} className="hover:bg-gray-50">
//               <td className="px-4 py-2">
//                 {row.next_followup_date !== "-"
//                   ? dayjs(row.next_followup_date).format(
//                       "DD-MM-YYYY hh:mm A"
//                     )
//                   : "-"}
//               </td>

//               <td className="px-4 py-2">{row.followed_by}</td>

//               <td className="px-4 py-2">
//                 {row.followed_date !== "-"
//                   ? dayjs(row.followed_date).format(
//                       "DD-MM-YYYY hh:mm A"
//                     )
//                   : "-"}
//               </td>

//               <td className="px-4 py-2">{row.mode}</td>

//               <td className="px-4 py-2">{row.remarks}</td>

//               <td className="px-4 py-2">
//                 {row.datetime !== "-"
//                   ? dayjs(row.datetime).format(
//                       "DD-MM-YYYY hh:mm A"
//                     )
//                   : "-"}
//               </td>

//               <td className="px-4 py-2">{row.user_name}</td>

//               <td className="px-4 py-2 max-w-xs">
//                 <div className="whitespace-pre-wrap break-words">
//                   {row.summary}
//                 </div>
//               </td>

//               <td className="px-4 py-2">
//                 {Array.isArray(row.keypoints) ? (
//                   <ul className="list-disc list-inside space-y-1">
//                     {row.keypoints.map((point, index) => (
//                       <li key={index}>{point}</li>
//                     ))}
//                   </ul>
//                 ) : (
//                   row.keypoints
//                 )}
//               </td>
//             </tr>
//           ))}
//         </tbody>
//       </table>
//     </div>
//   );
// }


// "use client";
// import dayjs from "dayjs";

// export default function FollowUpHistory({ entries = [], cust_analysis_external }) {
//   const uploads = cust_analysis_external?.uploads || [];

//   // Normalize date (remove time for matching)
//   const normalizeDate = (date) =>
//     dayjs(date).format("YYYY-MM-DD");

//   // Create map grouped by date
//   const mergedMap = {};

//   // Add followups
//   entries.forEach((entry) => {
//     const dateKey = entry.followed_date
//       ? normalizeDate(entry.followed_date)
//       : "no-date";

//     if (!mergedMap[dateKey]) {
//       mergedMap[dateKey] = {
//         followup: null,
//         upload: null,
//       };
//     }

//     mergedMap[dateKey].followup = entry;
//   });

//   // Add uploads
//   uploads.forEach((upload) => {
//     const dateKey = upload.datetime
//       ? normalizeDate(upload.datetime)
//       : "no-date";

//     if (!mergedMap[dateKey]) {
//       mergedMap[dateKey] = {
//         followup: null,
//         upload: null,
//       };
//     }

//     mergedMap[dateKey].upload = upload;
//   });

//   const mergedData = Object.values(mergedMap);

//   return (
//     <div className="overflow-x-auto bg-white shadow rounded w-full">
//       <table className="min-w-full divide-y divide-gray-200 text-sm">
//         <thead className="bg-gray-100 text-gray-700 uppercase text-xs tracking-wide">
//           <tr>
//             <th className="px-4 py-3">Next Follow-up</th>
//             <th className="px-4 py-3">Followed By</th>
//             <th className="px-4 py-3">Followed Date</th>
//             <th className="px-4 py-3">Mode</th>
//             <th className="px-4 py-3">Remarks</th>

//             <th className="px-4 py-3">Date & Time</th>
//             <th className="px-4 py-3">User</th>
//             <th className="px-4 py-3">Summary</th>
//             <th className="px-4 py-3">Key Points</th>
//           </tr>
//         </thead>

//         <tbody className="bg-white divide-y divide-gray-200">
//           {mergedData.length === 0 ? (
//             <tr>
//               <td colSpan={9} className="text-center py-4 text-gray-500">
//                 No Data Available
//               </td>
//             </tr>
//           ) : (
//             mergedData.map((row, index) => (
//               <tr key={index}>
//                 {/* Followup Columns */}
//                 <td className="px-4 py-2">
//                   {row.followup?.next_followup_date
//                     ? dayjs(row.followup.next_followup_date).format("DD-MM-YYYY hh:mm A")
//                     : "-"}
//                 </td>

//                 <td className="px-4 py-2">
//                   {row.followup?.followed_by || "-"}
//                 </td>

//                 <td className="px-4 py-2">
//                   {row.followup?.followed_date
//                     ? dayjs(row.followup.followed_date).format("DD-MM-YYYY hh:mm A")
//                     : "-"}
//                 </td>

//                 <td className="px-4 py-2">
//                   {row.followup?.comm_mode || "-"}
//                 </td>

//                 <td className="px-4 py-2">
//                   {row.followup?.notes || "-"}
//                 </td>

//                 {/* Upload Columns */}
//                 <td className="px-4 py-2">
//                   {row.upload?.datetime
//                     ? dayjs(row.upload.datetime).format("DD-MM-YYYY hh:mm A")
//                     : "-"}
//                 </td>

//                 <td className="px-4 py-2">
//                   {row.upload?.user_name || "-"}
//                 </td>

//                 <td className="px-4 py-2 max-w-xs">
//                   <div className="whitespace-pre-wrap break-words">
//                     {row.upload?.summary || "-"}
//                   </div>
//                 </td>

//                 <td className="px-4 py-2">
//                   {row.upload?.keypoints?.length > 0 ? (
//                     <ul className="list-disc list-inside space-y-1">
//                       {row.upload.keypoints.map((point, i) => (
//                         <li key={i}>{point}</li>
//                       ))}
//                     </ul>
//                   ) : (
//                     "-"
//                   )}
//                 </td>
//               </tr>
//             ))
//           )}
//         </tbody>
//       </table>
//     </div>
//   );
// }

"use client";
import { useMemo, useState } from "react";
import {
  formatCrmDatetimeForISTDisplay,
  getCrmDateKeyIST,
  getCrmInstantMs,
} from "@/lib/timezone";
import { isGemRole } from "@/lib/isGemRole";

function pickNextFollowupField(entry, userRole) {
  if (entry.followup_source === "TL") return entry.next_followup_date;
  if (userRole === "SERVICE SUPPORT") return entry.service_next_followup;
  if (isGemRole(userRole)) return entry.gem_next_followup;
  return entry.next_followup_date;
}

function getContactDisplayName(entry) {
  return (
    String(entry.contact_name || entry.contact_label || "")
      .replace(/\s*\(ID:\s*\d+\)\s*$/i, "")
      .trim() || ""
  );
}

function isTlFollowupEntry(entry) {
  return String(entry?.followup_source || "").trim().toUpperCase() === "TL";
}

function TlRemarksCell({ entry }) {
  const notes = String(entry?.notes || "").trim();
  if (!notes) {
    return <span className="text-gray-500">—</span>;
  }
  const followedBy = String(entry?.followed_by || "").trim();
  const byAdmin = followedBy.toLowerCase() === "admin";
  return (
    <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed text-yellow-950">
      <div className="mb-1 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-yellow-900">
        <span>TL Remark</span>
        {byAdmin ? (
          <span className="rounded border border-yellow-600 bg-yellow-300 px-1.5 py-0.5 text-yellow-950">
            Admin
          </span>
        ) : followedBy ? (
          <span className="font-normal normal-case text-yellow-900/90">
            — {followedBy}
          </span>
        ) : null}
      </div>
      {notes}
    </div>
  );
}

function tlRowHighlight(entry) {
  return isTlFollowupEntry(entry) && String(entry?.notes || "").trim().length > 0;
}

function FollowupTagsCell({ multiTag }) {
  const raw = String(multiTag || "").trim();
  if (!raw) {
    return <span className="text-gray-400">—</span>;
  }
  const parts = raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  if (!parts.length) {
    return <span className="text-gray-400">—</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {parts.map((tag, i) => (
        <span
          key={`${tag}-${i}`}
          className="inline-block text-xs px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 break-words"
        >
          {tag}
        </span>
      ))}
    </div>
  );
}

export default function FollowUpHistory({
  entries = [],
  cust_analysis_external,
  userRole = "",
  /** Same phone → multiple customer_id rows; first column highlights ID per follow-up. */
  mergedByPhone = false,
}) {
  const isServiceSupport = userRole === "SERVICE SUPPORT";
  const isGEM = isGemRole(userRole);
  const nextFollowupLabel = isServiceSupport
    ? "Service Next Follow-up"
    : isGEM
      ? "GEM Next Follow-up"
      : "Next Follow-up";
  const uploads = isServiceSupport ? [] : (cust_analysis_external?.uploads || []);
  const hasUploads = uploads.length > 0;

  const uploadsByDate = {};
  uploads.forEach((upload) => {
    const dateKey = upload.datetime
      ? getCrmDateKeyIST(upload.datetime)
      : "no-date";
    if (!uploadsByDate[dateKey]) uploadsByDate[dateKey] = [];
    uploadsByDate[dateKey].push(upload);
  });

  const followupDateKeys = new Set(
    entries
      .map((entry) =>
        entry.followed_date ? getCrmDateKeyIST(entry.followed_date) : null,
      )
      .filter(Boolean),
  );

  const showNameColumn = mergedByPhone
    ? entries.some((entry) => entry.customer_id != null && entry.customer_id !== "")
    : entries.some((entry) => entry.contact_name || entry.contact_label);

  const nameOptions = useMemo(() => {
    const map = new Map();
    for (const entry of entries) {
      const id = entry.customer_id;
      if (!id) continue;
      const name = getContactDisplayName(entry);
      if (mergedByPhone) {
        map.set(String(id), name || `Customer ${id}`);
        continue;
      }
      if (!name) continue;
      map.set(String(id), name);
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) =>
        mergedByPhone
          ? Number(a.id) - Number(b.id)
          : a.name.localeCompare(b.name),
      );
  }, [entries, mergedByPhone]);

  const [nameFilter, setNameFilter] = useState("all");

  const followupRows = useMemo(
    () =>
      [...entries].sort(
        (a, b) =>
          getCrmInstantMs(b.time_stamp || b.followed_date) -
          getCrmInstantMs(a.time_stamp || a.followed_date),
      ),
    [entries],
  );

  const visibleFollowupRows = useMemo(() => {
    if (nameFilter === "all") return followupRows;
    return followupRows.filter(
      (entry) => String(entry.customer_id || "") === nameFilter,
    );
  }, [followupRows, nameFilter]);

  const uploadOnlyRows = uploads
    .filter((upload) => {
      const dateKey = upload.datetime
        ? getCrmDateKeyIST(upload.datetime)
        : "no-date";
      return !followupDateKeys.has(dateKey);
    })
    .sort(
      (a, b) => getCrmInstantMs(b.datetime) - getCrmInstantMs(a.datetime),
    );

  const totalColumns = (hasUploads ? 10 : 6) + (showNameColumn ? 1 : 0);
  const showUploadOnlyRows = nameFilter === "all";

  const getRowUploads = (entry) => {
    if (!hasUploads || !entry?.followed_date) return [];
    const dateKey = getCrmDateKeyIST(entry.followed_date);
    return uploadsByDate[dateKey] || [];
  };

  const tableMinWidth = hasUploads
    ? showNameColumn
      ? "min-w-[1180px]"
      : "min-w-[1040px]"
    : showNameColumn
      ? "min-w-[880px]"
      : "min-w-[720px]";

  return (
    <div className="overflow-x-auto bg-white shadow rounded w-full max-w-full">
      <table
        className={`w-full divide-y divide-gray-200 text-sm table-auto ${tableMinWidth}`}
      >
        <thead className="bg-gray-100 text-gray-700 uppercase text-xs tracking-wide">
          <tr>
            {showNameColumn && (
              <th className="px-3 py-2 text-left normal-case">
                <select
                  value={nameFilter}
                  onChange={(e) => setNameFilter(e.target.value)}
                  className="w-full min-w-[120px] max-w-[180px] rounded border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-700 normal-case"
                  aria-label={mergedByPhone ? "Filter by customer ID" : "Filter by name"}
                >
                  <option value="all">
                    {mergedByPhone ? "All customer IDs" : "All Names"}
                  </option>
                  {nameOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {mergedByPhone
                        ? `ID ${option.id}${option.name ? ` — ${option.name}` : ""}`
                        : `${option.name} (${option.id})`}
                    </option>
                  ))}
                </select>
              </th>
            )}
            <th className="px-3 py-2 text-left whitespace-nowrap min-w-[7.5rem]">
              {nextFollowupLabel}
            </th>
            <th className="px-3 py-2 text-left whitespace-nowrap min-w-[6rem]">
              Followed By
            </th>
            <th className="px-3 py-2 text-left whitespace-nowrap min-w-[7.5rem]">
              Followed Date
            </th>
            <th className="px-3 py-2 text-left whitespace-nowrap min-w-[4.5rem]">
              Mode
            </th>
            <th className="px-3 py-2 text-left min-w-[5.5rem]">Tags</th>
            <th className="px-3 py-2 text-left min-w-[12rem] max-w-[22rem]">
              Remarks
            </th>
            {hasUploads && (
              <>
                <th className="px-3 py-2 text-left whitespace-nowrap min-w-[7rem]">
                  Date & Time
                </th>
                <th className="px-3 py-2 text-left min-w-[5rem]">User</th>
                <th className="px-3 py-2 text-left min-w-[10rem] max-w-[18rem]">
                  Summary
                </th>
                <th className="px-3 py-2 text-left min-w-[8rem] max-w-[14rem]">
                  Key Points
                </th>
              </>
            )}
          </tr>
        </thead>

        <tbody className="bg-white divide-y divide-gray-200">
          {visibleFollowupRows.length === 0 &&
          (!showUploadOnlyRows || uploadOnlyRows.length === 0) ? (
            <tr>
              <td colSpan={totalColumns} className="text-center py-4 text-gray-500">
                No Data Available
              </td>
            </tr>
          ) : (
            <>
              {visibleFollowupRows.map((entry, index) => {
                const rowUploads = getRowUploads(entry);
                const nextFollowup = pickNextFollowupField(entry, userRole);
                const rowKey = `${entry.time_stamp || entry.followed_date || "f"}-${index}`;
                const yellowRow = tlRowHighlight(entry);
                const cellBg = yellowRow ? "bg-yellow-200" : "";

                return (
                  <tr
                    key={rowKey}
                    className={`align-top ${yellowRow ? "bg-yellow-200" : ""}`}
                  >
                    {showNameColumn && (
                      <td className={`px-3 py-2 text-gray-700 align-top ${cellBg}`}>
                        {mergedByPhone && entry.customer_id ? (
                          <>
                            <div className="font-semibold tabular-nums text-gray-900">
                              ID {entry.customer_id}
                            </div>
                            {getContactDisplayName(entry) ? (
                              <div className="text-xs text-gray-500 mt-0.5">
                                {getContactDisplayName(entry)}
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <>
                            <div className="font-medium text-gray-800">
                              {getContactDisplayName(entry) || "-"}
                            </div>
                            {entry.customer_id ? (
                              <div className="text-xs text-gray-500">
                                ID: {entry.customer_id}
                              </div>
                            ) : null}
                          </>
                        )}
                      </td>
                    )}
                    <td className={`px-3 py-2 align-top ${cellBg}`}>
                      {nextFollowup
                        ? formatCrmDatetimeForISTDisplay(nextFollowup)
                        : "-"}
                    </td>
                    <td className={`px-3 py-2 align-top ${cellBg}`}>
                      <div className="flex flex-wrap items-center gap-1">
                        <span>{entry.followed_by || "-"}</span>
                        {entry.followup_source === "TL" ? (
                          <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                            TL
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className={`px-3 py-2 align-top ${cellBg}`}>
                      {entry.followed_date
                        ? formatCrmDatetimeForISTDisplay(entry.followed_date)
                        : "-"}
                    </td>
                    <td className={`px-3 py-2 align-top ${cellBg}`}>
                      {entry.comm_mode || "-"}
                    </td>
                    <td className={`px-3 py-2 min-w-0 align-top ${cellBg}`}>
                      <FollowupTagsCell multiTag={entry.multi_tag} />
                    </td>
                    <td className={`px-3 py-2 min-w-0 align-top ${cellBg}`}>
                      {yellowRow ? (
                        <TlRemarksCell entry={entry} />
                      ) : (
                        <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-snug text-gray-800">
                          {entry.notes || "-"}
                        </div>
                      )}
                    </td>
                    {hasUploads && (
                      <>
                        <td className={`px-3 py-2 align-top ${cellBg}`}>
                          {rowUploads.length > 0
                            ? rowUploads.map((upload, uploadIndex) => (
                                <div key={uploadIndex} className="mb-2 last:mb-0">
                                  {upload.datetime
                                    ? formatCrmDatetimeForISTDisplay(upload.datetime)
                                    : "-"}
                                </div>
                              ))
                            : "-"}
                        </td>
                        <td className={`px-3 py-2 align-top ${cellBg}`}>
                          {rowUploads.length > 0
                            ? rowUploads.map((upload, uploadIndex) => (
                                <div key={uploadIndex} className="mb-2 last:mb-0">
                                  {upload.user_name || "-"}
                                </div>
                              ))
                            : "-"}
                        </td>
                        <td className={`px-3 py-2 min-w-0 align-top ${cellBg}`}>
                          {rowUploads.length > 0
                            ? rowUploads.map((upload, uploadIndex) => (
                                <div
                                  key={uploadIndex}
                                  className="mb-2 last:mb-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                                >
                                  {upload.summary || "-"}
                                </div>
                              ))
                            : "-"}
                        </td>
                        <td className={`px-3 py-2 align-top ${cellBg}`}>
                          {rowUploads.length > 0
                            ? rowUploads.map((upload, uploadIndex) => (
                                <div key={uploadIndex} className="mb-2 last:mb-0">
                                  {upload.keypoints?.length > 0 ? (
                                    <ul className="list-disc list-inside space-y-1">
                                      {upload.keypoints.map((point, pointIndex) => (
                                        <li key={pointIndex}>{point}</li>
                                      ))}
                                    </ul>
                                  ) : (
                                    "-"
                                  )}
                                </div>
                              ))
                            : "-"}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}

              {showUploadOnlyRows &&
                uploadOnlyRows.map((upload, index) => (
                <tr key={`upload-${upload.datetime || index}`} className="align-top">
                  {showNameColumn && <td className="px-3 py-2">-</td>}
                  <td className="px-3 py-2">-</td>
                  <td className="px-3 py-2">-</td>
                  <td className="px-3 py-2">-</td>
                  <td className="px-3 py-2">-</td>
                  <td className="px-3 py-2">-</td>
                  <td className="px-3 py-2">-</td>
                  <td className="px-3 py-2">
                    {upload.datetime
                      ? formatCrmDatetimeForISTDisplay(upload.datetime)
                      : "-"}
                  </td>
                  <td className="px-3 py-2">{upload.user_name || "-"}</td>
                  <td className="px-3 py-2 min-w-0">
                    <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                      {upload.summary || "-"}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {upload.keypoints?.length > 0 ? (
                      <ul className="list-disc list-inside space-y-1">
                        {upload.keypoints.map((point, pointIndex) => (
                          <li key={pointIndex}>{point}</li>
                        ))}
                      </ul>
                    ) : (
                      "-"
                    )}
                  </td>
                </tr>
              ))}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}
