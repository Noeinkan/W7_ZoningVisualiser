"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";

export function DashboardHeader() {
  const pathname = usePathname();
  const planningHash = useRef("");

  return (
    <header className="dashboard-header">
      <div className="dashboard-header-inner">
        <div className="dashboard-brand">
          <span className="dashboard-mark" aria-hidden="true">✳</span>
          <span>Site Design Dashboard</span>
        </div>
        <nav className="dashboard-tabs" aria-label="Dashboard features">
          <Link href={"/" + planningHash.current} aria-current={pathname === "/" ? "page" : undefined}
            onClick={(event) => {
              if (pathname === "/") event.preventDefault();
            }}>
            Planning Constraints
          </Link>
          <Link href="/garden" aria-current={pathname === "/garden" ? "page" : undefined}
            onClick={() => {
              if (pathname === "/") planningHash.current = window.location.hash;
            }}>
            Garden Design
          </Link>
        </nav>
      </div>
    </header>
  );
}
