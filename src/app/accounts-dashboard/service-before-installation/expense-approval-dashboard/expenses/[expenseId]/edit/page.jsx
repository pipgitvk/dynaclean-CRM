import ServiceBeforeInstallationExpenseEditPage from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationExpenseEditPage";

export default function Page({ params }) {
  return (
    <ServiceBeforeInstallationExpenseEditPage
      dashboardBase="accounts-dashboard"
      params={params}
    />
  );
}