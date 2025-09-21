import React, { ReactNode } from "react";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";
import { Footer } from "./Footer";
import { OfflineIndicator } from "@/components/ui/offline-indicator";

interface LayoutProps {
  children: ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  return (
    <div className="h-screen bg-background flex flex-col">
      <Header />
      <div className="flex flex-1 min-h-0">
        <div className="w-64 bg-sidebar border-r border-border overflow-y-auto">
          <Sidebar />
        </div>
        <main className="flex-1 overflow-y-auto">
          <div className="flex flex-col min-h-full">
            <div className="flex-1">{children}</div>
            <Footer />
          </div>
        </main>
      </div>

      {/* Offline Indicator */}
      <OfflineIndicator />
    </div>
  );
};
