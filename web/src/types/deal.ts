export interface ProductDeal {
  id: string;
  slug: string;
  merchant: string;
  domain: string;
  name: string;
  price: number;
  sale_price: number;
  discount_pct: number;
  image: string;
  aff_link: string;
}

export interface VoucherDeal {
  id: string;
  merchant: string;
  shop_name: string;
  title: string;
  content: string;
  coupon_code: string | null;
  aff_link: string;
  short_link: string | null;
  image: string | null;
  end_time: string | null;
}

export interface CatalogData {
  updated_at: string;
  base_url: string;
  products: ProductDeal[];
  vouchers: VoucherDeal[];
}
