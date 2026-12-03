import "./globals.css";
import "./dashboard.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DashboardHeader } from "@/components/DashboardHeader";

export const metadata: Metadata = {
  title: "UK Planning Constraints Visualiser",
  description: "Planning constraints and housing costs for England at MSOA level.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="dashboard">
          <DashboardHeader />
          {children}
        </div>
      </body>
    </html>
  );
}
