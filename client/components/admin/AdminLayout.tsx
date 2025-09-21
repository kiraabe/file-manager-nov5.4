import React from "react";
import { Header } from "@/components/layout/Header";
import { AdminNavbar } from "@/components/admin/AdminNavbar";
import { AdminFooter } from "@/components/admin/AdminFooter";

interface AdminLayoutProps {
  children: React.ReactNode;
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  children,
  activeTab,
  onTabChange,
}) => {
  return (
    <div className="h-screen bg-background flex flex-col">
      <Header />
      {/* Admin Status Bar */}
      <div className="border-b bg-muted/50 px-4 py-2">
        <div className="text-sm text-muted-foreground">Admin Dashboard</div>
      </div>
      <div className="flex flex-1 min-h-0">
        <AdminNavbar activeTab={activeTab} onTabChange={onTabChange} />
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
      <AdminFooter />
    </div>
  );
};
