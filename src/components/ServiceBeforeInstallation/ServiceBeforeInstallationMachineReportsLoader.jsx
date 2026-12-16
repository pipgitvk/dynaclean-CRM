"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

const ServiceBeforeInstallationMachineReportsClient = dynamic(
  () =>
    import("@/components/ServiceBeforeInstallation/ServiceBeforeInstallationMachineReportsClient"),
  {
    ssr: true,
    loading: () => (
      <div className="flex min-h-[40vh] items-center justify-center text-teal-700">
        <Loader2 className="h-8 w-8 animate-spin" aria-hidden />
        <span className="sr-only">Loading machine reports…</span>
      </div>
    ),
  },
);

export default function ServiceBeforeInstallationMachineReportsLoader(props) {
  return <ServiceBeforeInstallationMachineReportsClient {...props} />;
}