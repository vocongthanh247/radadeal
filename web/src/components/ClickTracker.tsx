"use client";

import { useEffect } from "react";

const AFFILIATE_HOSTS = [
  "fast.accesstrade.com.vn",
  "click.accesstrade.vn",
  "go.isclix.com",
  "shorten.asia",
];

function inferMerchant(href: string): string {
  const low = href.toLowerCase();
  if (low.includes("5204532880919025215") || low.includes("concung")) return "Con Cưng";
  if (low.includes("cellphones")) return "CellphoneS";
  if (low.includes("5229340396064683522") || low.includes("hoangha")) return "Hoàng Hà Mobile";
  if (low.includes("6800497735607325103") || low.includes("shopdunk")) return "ShopDunk";
  if (low.includes("wmmtrxed") || low.includes("highlands")) return "Highlands Coffee";
  if (low.includes("6699917486599106569") || low.includes("coffee")) return "The Coffee House";
  if (low.includes("5006861524131124430") || low.includes("vascara")) return "Vascara";
  if (low.includes("4679977611385258995") || low.includes("thefaceshop")) return "THEFACESHOP";
  if (low.includes("6455552313033835511") || low.includes("trip")) return "Trip.com";
  if (low.includes("4348614230663030600") || low.includes("gotadi")) return "Gotadi";
  if (low.includes("5199030632523966380") || low.includes("lug")) return "LUG.vn";
  if (low.includes("tiki")) return "Tiki";
  if (low.includes("shopee")) return "Shopee";
  return "Đối tác";
}

export default function ClickTracker() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href") || "";
      if (!AFFILIATE_HOSTS.some((h) => href.includes(h))) return;

      const card = anchor.closest("article, main, section");
      const heading = card?.querySelector("h1, h2, h3")?.textContent?.trim();
      const label = heading || anchor.textContent?.trim() || "Ưu đãi";

      const payload = JSON.stringify({
        label: label.slice(0, 120),
        merchant: inferMerchant(href),
        page: window.location.pathname,
      });

      try {
        if (navigator.sendBeacon) {
          const blob = new Blob([payload], { type: "application/json" });
          navigator.sendBeacon("/api/track", blob);
        } else {
          fetch("/api/track", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload,
            keepalive: true,
          }).catch(() => {});
        }
      } catch {
        // never interfere with navigation
      }
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}
