import type { Metadata } from "next";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { GardenStudio } from "@/components/garden/GardenStudio";
import "./studio.css";

export const metadata: Metadata = {
  title: "Garden Design Studio",
  description: "Generate a garden layout, preview it in isometric 3D, and estimate costs from the measured plan.",
};

export default function GardenPage() {
  return (
    <ErrorBoundary fallbackMessage="The garden editor could not load. Refresh to try again.">
      <GardenStudio />
    </ErrorBoundary>
  );
}
