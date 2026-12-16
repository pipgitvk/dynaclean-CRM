import {
  SerialReportsTableHead,
  SerialReportsTableRows,
} from "@/components/ServiceBeforeInstallation/SerialReportsComplaintTable";

export function MachineReportsTableHead() {
  return <SerialReportsTableHead showSerialColumn />;
}

export function MachineReportsTableRows({ rows, dashboardBase, highlightSerial }) {
  return (
    <SerialReportsTableRows
      rows={rows}
      dashboardBase={dashboardBase}
      showSerialColumn
      highlightSerial={highlightSerial}
    />
  );
}