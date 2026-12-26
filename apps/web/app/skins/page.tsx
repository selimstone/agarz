import type { Metadata } from "next";
import SkinsClient from "./skins-client";

export const metadata: Metadata = {
  title: "Skin Galerisi | AGARZ",
  description: "Herkese açık ve onaylanmış AGARZ skin koleksiyonu.",
  robots: { index: true, follow: true },
};

export default function SkinsPage() {
  return <SkinsClient />;
}
