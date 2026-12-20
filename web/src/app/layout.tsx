import type { Metadata } from "next";
import { Be_Vietnam_Pro, Inter } from "next/font/google";
import "./globals.css";
import ClickTracker from "@/components/ClickTracker";

const beVietnam = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-be-vietnam",
});

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Rada Deal — Săn Deal Giá Thật & Mã Giảm Giá Hôm Nay",
  description:
    "Tổng hợp sản phẩm giảm giá sâu và mã giảm giá Shopee, Tiki chọn lọc tự động 24/7 — Không sale ảo, copy mã 1 chạm.",
  icons: {
    icon: "/assets/avatar.jpg",
  },
  openGraph: {
    title: "Rada Deal — Săn Deal Giá Thật Mỗi Ngày",
    description:
      "Sản phẩm giảm sâu & kho mã giảm giá Shopee, Tiki cập nhật tự động 24/7.",
    images: ["/assets/cover.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${beVietnam.variable} ${inter.variable}`}>
      <body className="min-h-screen bg-[#FAFAFA] text-zinc-950 antialiased selection:bg-[#FF4D1C]/15 selection:text-[#FF4D1C]">
        <ClickTracker />
        {children}
      </body>
    </html>
  );
}
