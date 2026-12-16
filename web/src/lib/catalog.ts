import fs from "fs";
import path from "path";
import type { CatalogData } from "@/types/deal";

export function loadCatalog(): CatalogData {
  const filePath = path.join(process.cwd(), "public", "data", "catalog.json");
  if (!fs.existsSync(filePath)) {
    return {
      updated_at: new Date().toISOString(),
      base_url: "https://radadeal.pages.dev",
      products: [],
      vouchers: [],
    };
  }
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as CatalogData;
}
