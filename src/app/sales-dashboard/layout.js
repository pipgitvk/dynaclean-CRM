import "../globals.css";
import getSidebarMenuItems from "@/lib/getSidebarMenuItems";
import SalesLayoutShell from "@/components/layouts/SalesLayoutShell";
import IpGuard from "@/components/IpGuard";
import { getSessionPayload } from "@/lib/auth";

export default async function SalesLayout({ children }) {
  const [menuItems, session] = await Promise.all([
    getSidebarMenuItems("SALES"),
    getSessionPayload(),
  ]);
  const enableSalesTheme =
    String(session?.role || "").trim().toUpperCase() === "SALES";

  return (
    <SalesLayoutShell
      menuItems={menuItems}
      showBackButton={false}
      backButtonPath="/"
      showBackToUserCrm={false}
      enableSalesTheme={enableSalesTheme}
    >
      <IpGuard />
      <div className={enableSalesTheme ? "font-plus-jakarta w-full" : "w-full"}>
        {children}
      </div>
    </SalesLayoutShell>
  );
}
