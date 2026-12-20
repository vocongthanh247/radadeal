export type PromoCategory = "fnb" | "tech" | "mom_baby" | "fashion" | "travel";

export interface PinnedPromo {
  id: string;
  brand: string;
  category: PromoCategory;
  categoryLabel: string;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  aff_link: string;
  accent: "amber" | "orange" | "zinc" | "rose" | "emerald" | "sky" | "pink" | "indigo";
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
    id: "hoanghamobile-tech-sale",
    brand: "Hoàng Hà Mobile",
    category: "tech",
    categoryLabel: "Công nghệ · Điện thoại",
    badge: "GIÁ TỐT NHẤT",
    title: "Flash sale smartphone, laptop & phụ kiện tại Hoàng Hà Mobile",
    subtitle: "Hệ thống bán lẻ chính hãng toàn quốc · Bảo hành ủy quyền",
    ctaLabel: "Xem giá tốt nhất",
    aff_link:
      "https://fast.accesstrade.com.vn/deep_link/v6/5343932115220665411/5229340396064683522?sub4=radadeal&url_enc=aHR0cHM6Ly9ob2FuZ2hhbW9iaWxlLmNvbS8%3D",
    accent: "emerald",
  },
  {
    id: "concung-mom-baby",
    brand: "Con Cưng",
    category: "mom_baby",
    categoryLabel: "Mẹ & Bé · Sữa tã",
    badge: "CHÍNH HÃNG",
    title: "Siêu ưu đãi bỉm tã, sữa bột & đồ dùng mẹ bé tại Con Cưng",
    subtitle: "Giao siêu tốc 30 phút · Cam kết hàng chính hãng 100%",
    ctaLabel: "Săn deal Mẹ & Bé",
    aff_link:
      "https://fast.accesstrade.com.vn/deep_link/v6/5343932115220665411/5204532880919025215?sub4=radadeal&url_enc=aHR0cHM6Ly9jb25jdW5nLmNvbS8%3D",
    accent: "pink",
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
  {
    id: "tripcom-travel-deals",
    brand: "Trip.com",
    category: "travel",
    categoryLabel: "Du lịch · Khách sạn",
    badge: "DEAL DU LỊCH",
    title: "Đặt phòng khách sạn, vé máy bay & vé vui chơi giá tốt trên Trip.com",
    subtitle: "So sánh giá toàn cầu · Hỗ trợ tiếng Việt 24/7",
    ctaLabel: "Tìm deal du lịch",
    aff_link:
      "https://fast.accesstrade.com.vn/deep_link/v6/5343932115220665411/6455552313033835511?sub4=radadeal&url_enc=aHR0cHM6Ly92bi50cmlwLmNvbS8%2FbG9jYWxlPXZpLXZu",
    accent: "sky",
  },
  {
    id: "gotadi-flight-hotel",
    brand: "Gotadi",
    category: "travel",
    categoryLabel: "Du lịch · Vé máy bay",
    badge: "VÉ GIÁ TỐT",
    title: "Săn vé máy bay nội địa, quốc tế & combo khách sạn tại Gotadi",
    subtitle: "Đặt vé trực tiếp hãng bay · Nhiều ưu đãi combo tiết kiệm",
    ctaLabel: "Săn vé máy bay",
    aff_link:
      "https://fast.accesstrade.com.vn/deep_link/v6/5343932115220665411/4348614230663030600?sub4=radadeal&url_enc=aHR0cHM6Ly93d3cuZ290YWRpLmNvbS9kdS1saWNoLw%3D%3D",
    accent: "indigo",
  },
  {
    id: "lug-vn-luggage-sale",
    brand: "LUG.vn",
    category: "travel",
    categoryLabel: "Vali · Balo du lịch",
    badge: "GIẢM SÂU",
    title: "Sale vali kéo, balo & phụ kiện du lịch chính hãng tại LUG.vn",
    subtitle: "Bảo hành toàn cầu · Phân phối độc quyền 25+ thương hiệu quốc tế",
    ctaLabel: "Xem vali giảm giá",
    aff_link:
      "https://fast.accesstrade.com.vn/deep_link/v6/5343932115220665411/5199030632523966380?sub4=radadeal&url_enc=aHR0cHM6Ly9sdWcudm4v",
    accent: "orange",
  },
];
