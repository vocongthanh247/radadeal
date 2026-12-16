import DealHub from "@/components/DealHub";
import { loadCatalog } from "@/lib/catalog";

export default function HomePage() {
  const catalog = loadCatalog();
  return <DealHub catalog={catalog} />;
}
