export interface PinnedPromo {
  id: string;
  brand: string;
  category: "fnb" | "tech" | "service";
  categoryLabel: string;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  aff_link: string;
  accent: "amber" | "red" | "emerald";
}

export const PINNED_PROMOS: PinnedPromo[] = [
  {
    id: "highlands-zalo-redeem",
    brand: "Highlands Coffee",
    category: "fnb",
    categoryLabel: "Ăn uống · F&B",
    badge: "MIỄN PHÍ",
    title: "Nhận mã ưu đãi Highlands Coffee trực tiếp trên Zalo",
    subtitle: "Đổi mã trong 10 giây · Áp dụng ngay tại quầy hoặc đặt nước",
    ctaLabel: "Nhận mã trên Zalo",
    aff_link: "https://shorten.asia/wMMtrXed",
    accent: "amber",
  },
];
