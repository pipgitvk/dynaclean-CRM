"use client";

import Link from "next/link";
import dayjs from "dayjs";
import ServiceAttachmentLink from "@/components/services/ServiceAttachmentLink";
import { openInstallationServiceReportHref } from "@/components/installation/OpenInstallationReportButton";

export default function OrderInstallationReportsCard({
  installationReports = { digital: [], files: [] },
  dashboardBase = "admin-dashboard",
}) {
  const digital = installationReports?.digital || [];
  const files = installationReports?.files || [];
  const hasAny = digital.length > 0 || files.length > 0;

  return (
    <div className="p-4 border rounded-lg bg-white">
      <h4 className="text-sm font-semibold mb-2">Installation Report</h4>
      {!hasAny ? (
        <p className="text-gray-500 text-xs">Not uploaded</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {digital.map((row) => {
            const href = openInstallationServiceReportHref(
              dashboardBase,
              row.serviceId,
              row.reportId,
            );
            const when = row.installationDate
              ? dayjs(row.installationDate).format("DD-MM-YYYY")
              : "";
            const label = `Service ${row.serviceId}${when ? ` · ${when}` : ""}`;
            return (
              <li key={`d-${row.reportId}-${row.serviceId}`} className="flex flex-wrap gap-2">
                <span className="text-gray-700 text-xs flex-1 min-w-0 truncate">{label}</span>
                {href ? (
                  <Link
                    href={href}
                    className="text-blue-600 hover:underline text-sm shrink-0"
                  >
                    View
                  </Link>
                ) : null}
              </li>
            );
          })}
          {files.map((row, idx) => (
            <li
              key={`f-${row.serviceId}-${idx}-${row.filePath}`}
              className="flex flex-wrap items-center gap-2"
            >
              <span className="text-gray-700 text-xs shrink-0">
                Service {row.serviceId}
              </span>
              <ServiceAttachmentLink
                filePath={row.filePath}
                className="text-blue-600 hover:underline text-sm"
              />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-gray-500">
        Digital reports open in the service report viewer.
      </p>
    </div>
  );
}