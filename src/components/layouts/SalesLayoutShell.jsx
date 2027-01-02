"use client";

import { createContext, useContext, useState, useEffect } from "react";
import Navbar from "@/components/Navbar";
import Sidebar from "@/components/sales/Sidebar";
import { UserProvider } from "@/context/UserContext";
import { ThemeProvider } from "@/context/ThemeContext";
import ImpersonationWrapper from "@/components/ImpersonationWrapper";
const DEFAULT_SALES_ACCENT = "#2563eb";
const SALES_THEME_STORAGE_KEY = "sales-theme-accent";

const SalesThemeRoleContext = createContext(false);

export function useIsExactSalesFromLayout() {
  return useContext(SalesThemeRoleContext);
}

function LayoutContent({
  children,
  menuItems,
  showBackButton,
  backButtonPath,
  showBackToUserCrm,
  enableSalesTheme = false,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [accentHex, setAccentHex] = useState(DEFAULT_SALES_ACCENT);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const isSmall = window.innerWidth < 1024;
      if (isSmall) setSidebarOpen(false);
      if (enableSalesTheme) {
        const saved = window.localStorage.getItem(SALES_THEME_STORAGE_KEY);
        if (saved && /^#[0-9a-f]{6}$/i.test(saved)) {
          setAccentHex(saved);
        }
      }
    }
  }, [enableSalesTheme]);

  const handleAccentChange = (hex) => {
    if (!enableSalesTheme || !hex || !/^#[0-9a-f]{6}$/i.test(hex)) return;
    setAccentHex(hex);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SALES_THEME_STORAGE_KEY, hex);
      window.dispatchEvent(
        new CustomEvent("sales-theme-change", { detail: hex })
      );
    }
  };

  return (
    <div
      className={
        enableSalesTheme
          ? "sales-themed flex h-screen transition-colors duration-300"
          : "flex h-screen bg-[#f4f6f8] transition-colors duration-300"
      }
      style={enableSalesTheme ? { "--st-accent": accentHex } : undefined}
    >
      <Sidebar
        isOpen={sidebarOpen}
        menuItems={menuItems}
        onCloseSidebar={() => setSidebarOpen(false)}
        onToggleSidebar={() => setSidebarOpen(false)}
        showBackButton={showBackButton}
        backButtonPath={backButtonPath}
        showBackToUserCrm={showBackToUserCrm}
        enableSalesTheme={enableSalesTheme}
        accentHex={accentHex}
        onAccentChange={enableSalesTheme ? handleAccentChange : undefined}
      />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden transition-all duration-300">
        <Navbar
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          showSalesMeta
          salesTheme={enableSalesTheme}
        />
        <UserProvider>
          <ImpersonationWrapper>
            <main
              className={
                enableSalesTheme
                  ? "min-h-0 min-w-0 w-full flex-1 overflow-auto bg-white p-3.5 sm:p-4 md:p-5 text-slate-900"
                  : "min-h-0 min-w-0 w-full flex-1 overflow-auto p-3.5 sm:p-4 md:p-5 text-slate-900"
              }
            >
              {children}
            </main>
          </ImpersonationWrapper>
        </UserProvider>
      </div>
    </div>
  );
}

export default function SalesLayoutShell({
  children,
  menuItems,
  showBackButton,
  backButtonPath,
  showBackToUserCrm,
  enableSalesTheme = false,
}) {
  return (
    <SalesThemeRoleContext.Provider value={enableSalesTheme}>
      <ThemeProvider>
        <LayoutContent
          menuItems={menuItems}
          showBackButton={showBackButton}
          backButtonPath={backButtonPath}
          showBackToUserCrm={showBackToUserCrm}
          enableSalesTheme={enableSalesTheme}
        >
          {children}
        </LayoutContent>
      </ThemeProvider>
    </SalesThemeRoleContext.Provider>
  );
}
