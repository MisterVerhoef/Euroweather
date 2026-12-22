import type { Metadata } from "next";

import { RedesignShowcase } from "@/components/redesign/RedesignShowcase";

export const metadata: Metadata = {
  title: "UI Redesign & EuroWeer — KNMI Weer",
  description:
    "UI-redesign mockups voor desktop en mobiel plus uitgewerkte architectuur voor een Europese variant (EuroWeer).",
};

export default function RedesignPage() {
  return <RedesignShowcase />;
}
