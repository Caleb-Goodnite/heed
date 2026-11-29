import type { Metadata } from "next";
import { HeedApp } from "@/components/HeedApp";

export const metadata: Metadata = { title: "Notebook" };

export default function AppPage() {
  return <HeedApp />;
}
