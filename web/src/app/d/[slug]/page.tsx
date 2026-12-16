import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { loadCatalog } from "@/lib/catalog";
import { cleanVoucherTitle, parseVoucher, shortDate, voucherSlug } from "@/lib/format";
import DealActionButtons from "@/components/DealActionButtons";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export function generateStaticParams() {
  const catalog = loadCatalog();
  return catalog.vouchers.map((v) => ({ slug: voucherSlug(v) }));
}

export default async function DealDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const catalog = loadCatalog();
  const voucher = catalog.vouchers.find((v) => voucherSlug(v) === slug);

  if (!voucher) {
    notFound();
  }

  const meta = parseVoucher(voucher);
  const cleanTitle = cleanVoucherTitle(voucher.title);
  const isTiki = voucher.merchant.toLowerCase() === "tikivn";
  const platform = isTiki ? "Tiki" : "Shopee";
  const related = catalog.vouchers.filter((v) => v.id !== voucher.id).slice(0, 4);

  return (
    <div className="min-h-screen bg-[#FAFAFA] px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-lg">
        <nav className="mb-5 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <img src={`${BASE_PATH}/assets/avatar.jpg`} alt="Rada Deal" className="h-8 w-8 rounded-lg" />
            <span className="font-display text-base font-extrabold text-zinc-950">
              RADA DEAL
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-bold text-zinc-700 hover:border-zinc-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kho deal hôm nay
          </Link>
        </nav>

        <main className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-md">
          <div className="flex items-center gap-4 bg-zinc-950 p-6 text-white">
            {voucher.image && (
              <img
                src={voucher.image}
                alt={voucher.shop_name}
                className="h-16 w-16 shrink-0 rounded-2xl bg-white object-cover"
              />
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Voucher {platform}
              </div>
              <div className="font-display text-3xl font-extrabold text-[#FF4D1C]">
                {meta.badge}
              </div>
              <div className="truncate text-sm font-semibold text-zinc-200">
                {voucher.shop_name}
              </div>
            </div>
          </div>

          <div className="p-6">
            <div className="mb-3 flex flex-wrap gap-2">
              {meta.isOfficial && (
                <span className="inline-flex items-center gap-1 rounded-md bg-zinc-950 px-2 py-0.5 text-[11px] font-bold text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Official Store
                </span>
              )}
              {meta.maxCap && (
                <span className="rounded-md bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700">
                  {meta.maxCap}
                </span>
              )}
              {meta.minOrder && (
                <span className="rounded-md bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700">
                  {meta.minOrder}
                </span>
              )}
              <span className="rounded-md bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700">
                HSD: {shortDate(voucher.end_time)}
              </span>
            </div>

            <h1 className="font-display text-lg font-bold leading-snug text-zinc-950">
              {cleanTitle}
            </h1>

            <DealActionButtons
              code={voucher.coupon_code}
              affLink={voucher.aff_link}
              platform={platform}
              shareUrl={`${catalog.base_url.replace(/\/$/, "")}/d/${slug}/`}
            />
          </div>
        </main>

        <section className="mt-8">
          <h2 className="mb-3 font-display text-xs font-extrabold uppercase tracking-wider text-zinc-500">
            Mã giảm giá khác hôm nay
          </h2>
          <div className="space-y-2.5">
            {related.map((r) => {
              const rm = parseVoucher(r);
              return (
                <Link
                  key={r.id}
                  href={`/d/${voucherSlug(r)}/`}
                  className="flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 transition hover:border-zinc-900"
                >
                  <span className="min-w-14 rounded-lg bg-[#FFF1EC] px-2.5 py-1.5 text-center font-display text-xs font-extrabold text-[#FF4D1C]">
                    {rm.badge}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-zinc-500">{r.shop_name}</div>
                    <div className="truncate text-sm font-semibold text-zinc-900">
                      {cleanVoucherTitle(r.title)}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
