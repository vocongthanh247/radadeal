export interface PinnedPromo {
  id: string;
  brand: string;
  category: "fnb" | "tech" | "fashion";
  categoryLabel: string;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  aff_link: string;
  accent: "amber" | "orange" | "zinc" | "rose" | "emerald";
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
  {
    id: "the-coffee-house-promo",
    brand: "The Coffee House",
    category: "fnb",
    categoryLabel: "Ăn uống · F&B",
    badge: "ƯU ĐÃI HOT",
    title: "Săn voucher giảm giá & combo nước The Coffee House",
    subtitle: "Áp dụng đặt giao tận nơi hoặc mang đi toàn quốc",
    ctaLabel: "Nhận ưu đãi ngay",
    aff_link:
      "https://fast.accesstrade.com.vn/deep_link/v6/5343932115220665411/6699917486599106569?sub4=radadeal&url_enc=aHR0cHM6Ly9wcm9tb3RoZWNvZmZlZWVob3VzZS5jb20udm4v",
    accent: "orange",
  },
  {
    id: "shopdunk-apple-official",
    brand: "ShopDunk Apple",
    category: "tech",
    categoryLabel: "Công nghệ · Apple",
    badge: "ĐẠI LÝ ỦY QUYỀN",
    title: "Ưu đãi iPhone, MacBook, iPad chính hãng VN/A tại ShopDunk",
    subtitle: "Trả góp 0% · Thu cũ đổi mới trợ giá cao nhất thị trường",
    ctaLabel: "Xem giá ưu đãi",
    aff_link:
      "https://fast.accesstrade.com.vn/deep_link/v6/5343932115220665411/6800497735607325103?sub4=radadeal&url_enc=aHR0cHM6Ly9zaG9wZHVuay5jb20v",
    accent: "zinc",
  },
  {
    id: "vascara-fashion-sale",
    brand: "Vascara",
    category: "fashion",
    categoryLabel: "Thời trang · Phụ kiện",
    badge: "CHÍNH HÃNG",
    title: "Ưu đãi túi xách, giày dép & phụ kiện thời trang Vascara",
    subtitle: "Bộ sưu tập mới & các mẫu sale cuối năm chính hãng",
    ctaLabel: "Săn sale Vascara",
    aff_link:
      "https://fast.accesstrade.com.vn/deep_link/v6/5343932115220665411/5006861524131124430?sub4=radadeal&url_enc=aHR0cHM6Ly93d3cudmFzY2FyYS5jb20v",
    accent: "rose",
  },
  {
    id: "thefaceshop-beauty-sale",
    brand: "THEFACESHOP",
    category: "fashion",
    categoryLabel: "Mỹ phẩm · Làm đẹp",
    badge: "CHÍNH HÃNG",
    title: "Ưu đãi mỹ phẩm thiên nhiên & chăm sóc da THEFACESHOP",
    subtitle: "Hàng chính hãng Hàn Quốc · Nhiều combo quà tặng hấp dẫn",
    ctaLabel: "Săn ưu đãi ngay",
    aff_link:
      "https://fast.accesstrade.com.vn/deep_link/v6/5343932115220665411/4679977611385258995?sub4=radadeal&url_enc=aHR0cHM6Ly90aGVmYWNlc2hvcC5jb20udm4v",
    accent: "emerald",
  },
];
