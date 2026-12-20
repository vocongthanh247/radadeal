mod accesstrade;
mod publisher;
mod site;
mod storage;

use std::path::Path;

use anyhow::{Context, Result};
use clap::{Parser, Subcommand, ValueEnum};

use crate::accesstrade::AccessTradeClient;
use crate::storage::DealStorage;

#[derive(Parser)]
#[command(name = "deal-engine", about = "Rada Deal — Rust Affiliate Deal Monitor & Publisher")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Copy, Clone, Debug, ValueEnum)]
enum PublishTarget {
    Facebook,
    Instagram,
    Threads,
    Tiktok,
    Telegram,
}

#[derive(Subcommand)]
enum Commands {
    /// List merchants available on ACCESSTRADE
    Merchants,

    /// Fetch coupons/deals, deduplicate via SQLite, and preview (or publish)
    Coupons {
        /// Optional merchant filter (e.g., shopee, tikivn)
        #[arg(short, long)]
        merchant: Option<String>,

        /// Optional keyword filter (e.g., "sữa", "laptop", "chính hãng")
        #[arg(short, long)]
        keyword: Option<String>,

        /// Maximum number of coupons to fetch
        #[arg(short, long, default_value_t = 5)]
        limit: usize,

        /// Actually publish new deals to the selected target
        #[arg(long, default_value_t = false)]
        publish: bool,

        /// Publishing target(s) when --publish is set (comma-separated, e.g. facebook,threads,instagram)
        #[arg(short, long, value_enum, value_delimiter = ',', default_values_t = [PublishTarget::Facebook])]
        target: Vec<PublishTarget>,

        /// Ignore SQLite deduplication (useful for testing)
        #[arg(long, default_value_t = false)]
        force: bool,

        /// Maximum number of new deals to actually publish per run (prevents spam)
        #[arg(long)]
        max_publish: Option<usize>,
    },

    /// Convert a product URL into an ACCESSTRADE affiliate tracking link
    Link {
        /// ACCESSTRADE campaign ID
        #[arg(short, long)]
        campaign_id: String,

        /// Original product URL
        #[arg(short, long)]
        url: String,
    },

    /// Generate the static website (dist/) for radadeal.pages.dev
    BuildSite {
        /// Maximum number of deals to include on the homepage
        #[arg(short, long, default_value_t = 24)]
        limit: usize,

        /// Output directory for generated static files
        #[arg(short, long, default_value = "dist")]
        out_dir: String,
    },

    /// Export live vouchers + discounted products JSON for the Next.js web app
    ExportData {
        /// Output JSON path
        #[arg(short, long, default_value = "web/public/data/catalog.json")]
        out: String,
    },

    /// Publish a single high-density Digest of the Top 3 best vouchers from catalog.json
    /// (follows twitter/the-algorithm anti-spam / Digest vs Spam best practice)
    PublishDigest {
        /// Path to catalog.json
        #[arg(short, long, default_value = "web/public/data/catalog.json")]
        catalog: String,

        /// Publishing target(s) (comma-separated, e.g. facebook,threads)
        #[arg(short, long, value_enum, value_delimiter = ',', default_values_t = [PublishTarget::Facebook, PublishTarget::Threads])]
        target: Vec<PublishTarget>,

        /// Actually publish (without this flag, prints dry-run preview)
        #[arg(long, default_value_t = false)]
        publish: bool,
    },
    PublishCatalog {
        /// Path to catalog.json
        #[arg(short, long, default_value = "web/public/data/catalog.json")]
        catalog: String,

        /// Publishing target(s) (comma-separated, e.g. facebook,threads,instagram)
        #[arg(short, long, value_enum, value_delimiter = ',', default_values_t = [PublishTarget::Facebook])]
        target: Vec<PublishTarget>,

        /// Actually publish (without this flag, prints dry-run preview)
        #[arg(long, default_value_t = false)]
        publish: bool,
    },
}

#[tokio::main]
async fn main() -> Result<()> {
    dotenvy::dotenv().ok();

    let api_key = std::env::var("ACCESSTRADE_API_KEY")
        .context("Missing ACCESSTRADE_API_KEY in environment or .env file")?;

    let client = AccessTradeClient::new(&api_key)?;
    let cli = Cli::parse();

    match cli.command {
        Commands::Merchants => {
            let data = client.list_merchants().await?;
            println!("{}", serde_json::to_string_pretty(&data)?);
        }

        Commands::Coupons {
            merchant,
            keyword,
            limit,
            publish,
            target,
            force,
            max_publish,
        } => {
            let storage = DealStorage::open("deals.db")?;
            let base_url = std::env::var("SITE_BASE_URL")
                .unwrap_or_else(|_| "https://radadeal.pages.dev".to_string());
            let approved = client.approved_campaigns().await?;
            let mut deals = client
                .fetch_coupons(merchant.as_deref(), limit, keyword.as_deref(), &approved)
                .await?;
            for d in &mut deals {
                d.short_link = Some(site::deal_public_url(&base_url, d));
            }

            println!("Fetched {} quality deal(s) from ACCESSTRADE.\n", deals.len());

            let mut processed = 0usize;
            for deal in &deals {
                if let Some(cap) = max_publish
                    && processed >= cap
                {
                    break;
                }
                let is_new = storage.record_if_new(deal)?;
                if !is_new && !force {
                    continue;
                }
                processed += 1;

                println!("========================================");
                if publish {
                    for t in &target {
                        match t {
                            PublishTarget::Facebook => {
                                let page_id = std::env::var("FB_PAGE_ID")
                                    .context("Missing FB_PAGE_ID in .env")?;
                                let page_token = std::env::var("FB_PAGE_ACCESS_TOKEN")
                                    .context("Missing FB_PAGE_ACCESS_TOKEN in .env")?;

                                println!("{}", publisher::format_fb_caption(deal));
                                match publisher::publish_facebook_page(&page_id, &page_token, deal)
                                    .await
                                {
                                    Ok(post_id) => println!(
                                        "\n✅ Published to Facebook Page! Post ID: {post_id} (affiliate link dropped in 1st comment)"
                                    ),
                                    Err(e) => eprintln!("\n⚠️ Facebook publish failed: {e}"),
                                }
                            }
                            PublishTarget::Instagram => {
                                let ig_id = std::env::var("IG_USER_ID")
                                    .context("Missing IG_USER_ID in .env")?;
                                let page_token = std::env::var("FB_PAGE_ACCESS_TOKEN")
                                    .context("Missing FB_PAGE_ACCESS_TOKEN in .env")?;

                                println!("{}", publisher::format_ig_caption(deal));
                                match publisher::publish_instagram(&ig_id, &page_token, deal).await {
                                    Ok(media_id) => {
                                        println!("\n✅ Published to Instagram! Media ID: {media_id}")
                                    }
                                    Err(e) => eprintln!("\n⚠️ Instagram publish skipped/failed: {e}"),
                                }
                            }
                            PublishTarget::Threads => {
                                let threads_id = std::env::var("THREADS_USER_ID")
                                    .context("Missing THREADS_USER_ID in .env")?;
                                let threads_token = std::env::var("THREADS_ACCESS_TOKEN")
                                    .context("Missing THREADS_ACCESS_TOKEN in .env")?;

                                println!("{}", publisher::format_threads_post(deal));
                                match publisher::publish_threads(&threads_id, &threads_token, deal)
                                    .await
                                {
                                    Ok(post_id) => println!(
                                        "\n✅ Published to Threads! Post ID: {post_id} (link dropped in 1st reply)"
                                    ),
                                    Err(e) => eprintln!("\n⚠️ Threads publish failed: {e}"),
                                }
                            }
                            PublishTarget::Tiktok => {
                                let tk_token = std::env::var("TIKTOK_ACCESS_TOKEN")
                                    .context("Missing TIKTOK_ACCESS_TOKEN in .env")?;

                                println!("{}", publisher::format_tiktok_caption(deal));
                                match publisher::publish_tiktok_draft(&tk_token, deal).await {
                                    Ok(publish_id) => println!(
                                        "\n✅ Pushed to TikTok Inbox/Drafts! Publish ID: {publish_id}"
                                    ),
                                    Err(e) => eprintln!("\n⚠️ TikTok draft failed: {e}"),
                                }
                            }
                            PublishTarget::Telegram => {
                                let token = std::env::var("TELEGRAM_BOT_TOKEN")
                                    .context("Missing TELEGRAM_BOT_TOKEN in .env")?;
                                let chat_id = std::env::var("TELEGRAM_CHAT_ID")
                                    .context("Missing TELEGRAM_CHAT_ID in .env")?;

                                let post = publisher::format_post(deal);
                                println!("{post}");
                                match publisher::send_telegram(&token, &chat_id, &post).await {
                                    Ok(()) => println!("\n✅ Sent to Telegram!"),
                                    Err(e) => eprintln!("\n⚠️ Telegram send failed: {e}"),
                                }
                            }
                        }
                    }
                } else {
                    println!("[DRY RUN — FACEBOOK CAPTION]\n");
                    println!("{}", publisher::format_fb_caption(deal));
                    println!("\n[DRY RUN — 1ST COMMENT]\n");
                    println!("{}", publisher::format_fb_comment(deal));
                    if let Some(img) = &deal.image {
                        println!("\n🖼 Image: {img}");
                    }
                }
            }

            println!("========================================");
            println!(
                "Done: {processed} deal(s) processed. Total tracked in deals.db: {}",
                storage.total_seen()?
            );
        }

        Commands::Link { campaign_id, url } => {
            let data = client.create_product_link(&campaign_id, &url).await?;
            println!("{}", serde_json::to_string_pretty(&data)?);
        }

        Commands::BuildSite { limit, out_dir } => {
            let base_url = std::env::var("SITE_BASE_URL")
                .unwrap_or_else(|_| "https://radadeal.pages.dev".to_string());
            let approved = client.approved_campaigns().await?;
            let mut deals = client
                .fetch_coupons(Some("shopee"), limit, None, &approved)
                .await?;
            if let Ok(tiki_deals) = client.fetch_coupons(Some("tikivn"), 6, None, &approved).await {
                deals.extend(tiki_deals);
            }
            for d in &mut deals {
                d.short_link = Some(site::deal_public_url(&base_url, d));
            }
            let count = site::generate_site(&deals, Path::new(&out_dir), &base_url)?;
            println!("✅ Built static site in ./{out_dir} with {count} deal(s) for {base_url}");
        }

        Commands::ExportData { out } => {
            let base_url = std::env::var("SITE_BASE_URL")
                .unwrap_or_else(|_| "https://radadeal.pages.dev".to_string());
            let approved = client.approved_campaigns().await?;
            println!("Approved campaigns ({}): {:?}", approved.len(), approved.keys().collect::<Vec<_>>());

            let mut vouchers = client
                .fetch_coupons(Some("shopee"), 24, None, &approved)
                .await?;
            if let Ok(tiki_v) = client.fetch_coupons(Some("tikivn"), 8, None, &approved).await {
                vouchers.extend(tiki_v);
            }
            for v in &mut vouchers {
                v.short_link = Some(site::deal_public_url(&base_url, v));
            }
            let mut products = client
                .fetch_products(None, Some("cellphones"), 12, &approved)
                .await
                .unwrap_or_default();
            tokio::time::sleep(std::time::Duration::from_millis(1200)).await;
            let concung_products = client
                .fetch_products(Some("concung.com"), None, 8, &approved)
                .await
                .unwrap_or_default();
            products.extend(concung_products);
            tokio::time::sleep(std::time::Duration::from_millis(1200)).await;
            let tiki_products = client
                .fetch_products(Some("tiki.vn"), None, 8, &approved)
                .await
                .unwrap_or_default();
            products.extend(tiki_products);

            let out_path = Path::new(&out);
            if let Some(parent) = out_path.parent() {
                std::fs::create_dir_all(parent)?;
            }
            let payload = serde_json::json!({
                "updated_at": chrono::Utc::now().to_rfc3339(),
                "base_url": base_url,
                "products": products,
                "vouchers": vouchers,
            });
            std::fs::write(out_path, serde_json::to_string_pretty(&payload)?)?;
            println!(
                "✅ Exported {} product(s) + {} voucher(s) to {}",
                products.len(),
                vouchers.len(),
                out
            );
        }

        Commands::PublishDigest {
            catalog,
            target,
            publish,
        } => {
            let base_url = std::env::var("SITE_BASE_URL")
                .unwrap_or_else(|_| "https://radadeal.pages.dev".to_string());
            let raw = std::fs::read_to_string(&catalog)
                .with_context(|| format!("Failed to read catalog file: {catalog}"))?;
            let parsed: serde_json::Value =
                serde_json::from_str(&raw).context("Failed to parse catalog.json")?;
            let mut vouchers: Vec<accesstrade::CouponDeal> = serde_json::from_value(
                parsed
                    .get("vouchers")
                    .cloned()
                    .unwrap_or_else(|| serde_json::json!([])),
            )
            .context("Invalid vouchers array in catalog.json")?;

            // Rank Official / copyable-code vouchers highest (Digest quality signal)
            vouchers.sort_by(|a, b| {
                let score = |v: &accesstrade::CouponDeal| -> i64 {
                    let mut s = 0i64;
                    let low = v.title.to_lowercase();
                    if low.contains("official") || low.contains("mall") {
                        s += 100;
                    }
                    if v.coupon_code.as_deref().is_some_and(|c| !c.is_empty()) {
                        s += 80;
                    }
                    s
                };
                score(b).cmp(&score(a))
            });

            let top3: Vec<&accesstrade::CouponDeal> = vouchers.iter().take(3).collect();
            if top3.is_empty() {
                println!("No vouchers found in catalog.json for Digest.");
                return Ok(());
            }

            let mut lines = vec!["Tổng hợp 3 mã giảm giá đáng dùng nhất chiều nay:".to_string()];
            for (idx, v) in top3.iter().enumerate() {
                let clean = if let Some(rest) = v.title.strip_prefix('[')
                    && let Some(end) = rest.find(']')
                {
                    rest[end + 1..].trim_start_matches(['-', ':', ' ', '–']).trim()
                } else {
                    v.title.trim()
                };
                let code_part = v
                    .coupon_code
                    .as_deref()
                    .filter(|c| !c.is_empty())
                    .map(|c| format!(" (Mã: {c})"))
                    .unwrap_or_default();
                lines.push(format!("{}. {}: {}{}", idx + 1, v.shop_name, clean, code_part));
            }
            let body_text = lines.join("\n");

            let digest_deal = accesstrade::CouponDeal {
                id: format!("digest_{}", chrono::Utc::now().format("%Y%m%d")),
                merchant: "radadeal".to_string(),
                shop_name: "Rada Deal Digest".to_string(),
                title: body_text,
                content: String::new(),
                coupon_code: None,
                aff_link: format!("{}/", base_url.trim_end_matches('/')),
                short_link: Some(format!("{}/", base_url.trim_end_matches('/'))),
                // Text-only digest avoids blurry 150px shop logos on FB/Threads
                image: None,
                end_time: None,
            };

            if !publish {
                println!("[DRY RUN — DIGEST FACEBOOK]\n{}", publisher::format_fb_caption(&digest_deal));
                println!("\n[DRY RUN — DIGEST THREADS]\n{}", publisher::format_threads_post(&digest_deal));
                return Ok(());
            }

            let mut results: Vec<String> = Vec::new();
            for t in &target {
                match t {
                    PublishTarget::Facebook => {
                        let page_id = std::env::var("FB_PAGE_ID")
                            .context("Missing FB_PAGE_ID in .env")?;
                        let page_token = std::env::var("FB_PAGE_ACCESS_TOKEN")
                            .context("Missing FB_PAGE_ACCESS_TOKEN in .env")?;
                        match publisher::publish_facebook_page(&page_id, &page_token, &digest_deal)
                            .await
                        {
                            Ok(id) => {
                                println!("✅ Published Digest to Facebook! Post ID: {id}");
                                results.push("✅ Facebook".to_string());
                            }
                            Err(e) => {
                                eprintln!("⚠️ Facebook Digest failed: {e}");
                                results.push("⚠️ Facebook (lỗi)".to_string());
                            }
                        }
                    }
                    PublishTarget::Threads => {
                        let threads_id = std::env::var("THREADS_USER_ID")
                            .context("Missing THREADS_USER_ID in .env")?;
                        let threads_token = std::env::var("THREADS_ACCESS_TOKEN")
                            .context("Missing THREADS_ACCESS_TOKEN in .env")?;
                        match publisher::publish_threads(&threads_id, &threads_token, &digest_deal)
                            .await
                        {
                            Ok(id) => {
                                println!("✅ Published Digest to Threads! Post ID: {id}");
                                results.push("✅ Threads".to_string());
                            }
                            Err(e) => {
                                eprintln!("⚠️ Threads Digest failed: {e}");
                                results.push("⚠️ Threads (lỗi)".to_string());
                            }
                        }
                    }
                    _ => {
                        println!("ℹ️ Skipping {t:?} for text-only Voucher Digest.");
                    }
                }
            }
            if let (Ok(tok), Ok(cid)) = (
                std::env::var("TELEGRAM_BOT_TOKEN"),
                std::env::var("TELEGRAM_CHAT_ID"),
            ) && !tok.is_empty()
                && !cid.is_empty()
            {
                let summary = format!(
                    "📣 Rada Deal vừa đăng Digest Top 3 Voucher\nKênh: {}\nLink: {}",
                    results.join(" · "),
                    digest_deal.short_link.as_deref().unwrap_or(&base_url)
                );
                let _ = publisher::send_telegram(&tok, &cid, &summary).await;
            }
        }

        Commands::PublishCatalog {
            catalog,
            target,
            publish,
        } => {
            let storage = DealStorage::open("deals.db")?;
            let base_url = std::env::var("SITE_BASE_URL")
                .unwrap_or_else(|_| "https://radadeal.pages.dev".to_string());
            let raw = std::fs::read_to_string(&catalog)
                .with_context(|| format!("Failed to read catalog file: {catalog}"))?;
            let parsed: serde_json::Value =
                serde_json::from_str(&raw).context("Failed to parse catalog.json")?;
            let mut products: Vec<accesstrade::ProductDeal> = serde_json::from_value(
                parsed
                    .get("products")
                    .cloned()
                    .unwrap_or_else(|| serde_json::json!([])),
            )
            .context("Invalid products array in catalog.json")?;

            // Prioritize brand-new deep-discount HD product deals
            products.sort_by(|a, b| {
                let is_used = |name: &str| {
                    let l = name.to_lowercase();
                    l.contains(" - cũ") || l.contains("cũ đẹp") || l.contains("xước cấn")
                };
                let score = |p: &accesstrade::ProductDeal| -> i64 {
                    let mut s = (p.discount_pct as i64) * 10;
                    if (100_000..=1_500_000).contains(&p.sale_price) {
                        s += 40;
                    }
                    if is_used(&p.name) {
                        s -= 200;
                    }
                    s
                };
                score(b).cmp(&score(a))
            });

            let format_vnd = |n: u64| -> String {
                let s = n.to_string();
                let mut out = String::new();
                for (i, ch) in s.chars().rev().enumerate() {
                    if i > 0 && i % 3 == 0 {
                        out.push('.');
                    }
                    out.push(ch);
                }
                format!("{}đ", out.chars().rev().collect::<String>())
            };

            let mut chosen: Option<accesstrade::CouponDeal> = None;
            for p in &products {
                let m_lower = p.merchant.to_lowercase();
                let shop_label = if m_lower.contains("cellphones") {
                    "CellphoneS"
                } else if m_lower.contains("concung") {
                    "Con Cưng"
                } else {
                    "Tiki Trading"
                };
                let candidate = accesstrade::CouponDeal {
                    id: format!("prod_{}", p.id),
                    merchant: p.merchant.clone(),
                    shop_name: shop_label.to_string(),
                    title: format!(
                        "{} — giảm {}% ({} → {})",
                        p.name,
                        p.discount_pct,
                        format_vnd(p.price),
                        format_vnd(p.sale_price)
                    ),
                    content: String::new(),
                    coupon_code: None,
                    aff_link: p.aff_link.clone(),
                    // Direct link to this exact product's SSG landing page (/p/<slug>/)
                    short_link: Some(format!("{}/p/{}/", base_url.trim_end_matches('/'), p.slug)),
                    image: Some(p.image.clone()),
                    end_time: None,
                };
                if storage.record_if_new(&candidate)? || !publish {
                    chosen = Some(candidate);
                    break;
                }
            }

            let Some(deal) = chosen else {
                println!("No fresh unposted products found in catalog.json.");
                return Ok(());
            };

            if !publish {
                println!("[DRY RUN — FACEBOOK]\n{}", publisher::format_fb_caption(&deal));
                println!("\n[DRY RUN — FB COMMENT 1]\n{}", publisher::format_fb_comment(&deal));
                println!("\n[DRY RUN — THREADS]\n{}", publisher::format_threads_post(&deal));
                println!("\n[DRY RUN — THREADS REPLY 1]\n{}", publisher::format_threads_reply(&deal));
                if let Some(img) = &deal.image {
                    println!("\n🖼 HD Image: {img}");
                }
                return Ok(());
            }

            let mut results: Vec<String> = Vec::new();
            for t in &target {
                match t {
                    PublishTarget::Facebook => {
                        let page_id = std::env::var("FB_PAGE_ID")
                            .context("Missing FB_PAGE_ID in .env")?;
                        let page_token = std::env::var("FB_PAGE_ACCESS_TOKEN")
                            .context("Missing FB_PAGE_ACCESS_TOKEN in .env")?;
                        match publisher::publish_facebook_page(&page_id, &page_token, &deal).await {
                            Ok(post_id) => {
                                println!("✅ Published HD product to Facebook! Post ID: {post_id}");
                                results.push("✅ Facebook".to_string());
                            }
                            Err(e) => {
                                eprintln!("⚠️ Facebook publish failed: {e}");
                                results.push("⚠️ Facebook (lỗi)".to_string());
                            }
                        }
                    }
                    PublishTarget::Instagram => {
                        let ig_id = std::env::var("IG_USER_ID")
                            .context("Missing IG_USER_ID in .env")?;
                        let page_token = std::env::var("FB_PAGE_ACCESS_TOKEN")
                            .context("Missing FB_PAGE_ACCESS_TOKEN in .env")?;
                        match publisher::publish_instagram(&ig_id, &page_token, &deal).await {
                            Ok(media_id) => {
                                println!(
                                    "✅ Published HD product to Instagram! Media ID: {media_id}"
                                );
                                results.push("✅ Instagram".to_string());
                            }
                            Err(e) => {
                                eprintln!("⚠️ Instagram publish failed: {e}");
                                results.push("⚠️ Instagram (lỗi)".to_string());
                            }
                        }
                    }
                    PublishTarget::Threads => {
                        let threads_id = std::env::var("THREADS_USER_ID")
                            .context("Missing THREADS_USER_ID in .env")?;
                        let threads_token = std::env::var("THREADS_ACCESS_TOKEN")
                            .context("Missing THREADS_ACCESS_TOKEN in .env")?;
                        match publisher::publish_threads(&threads_id, &threads_token, &deal).await {
                            Ok(post_id) => {
                                println!("✅ Published HD product to Threads! Post ID: {post_id}");
                                results.push("✅ Threads".to_string());
                            }
                            Err(e) => {
                                eprintln!("⚠️ Threads publish failed: {e}");
                                results.push("⚠️ Threads (lỗi)".to_string());
                            }
                        }
                    }
                    PublishTarget::Tiktok => {
                        let tk_token = std::env::var("TIKTOK_ACCESS_TOKEN")
                            .context("Missing TIKTOK_ACCESS_TOKEN in .env")?;
                        match publisher::publish_tiktok_draft(&tk_token, &deal).await {
                            Ok(pid) => {
                                println!("✅ Pushed HD product to TikTok Draft: {pid}");
                                results.push("✅ TikTok Draft".to_string());
                            }
                            Err(e) => {
                                eprintln!("⚠️ TikTok draft failed: {e}");
                                results.push("⚠️ TikTok (lỗi)".to_string());
                            }
                        }
                    }
                    PublishTarget::Telegram => {
                        let token = std::env::var("TELEGRAM_BOT_TOKEN")
                            .context("Missing TELEGRAM_BOT_TOKEN in .env")?;
                        let chat_id = std::env::var("TELEGRAM_CHAT_ID")
                            .context("Missing TELEGRAM_CHAT_ID in .env")?;
                        let post = publisher::format_post(&deal);
                        match publisher::send_telegram(&token, &chat_id, &post).await {
                            Ok(()) => println!("✅ Sent HD product to Telegram!"),
                            Err(e) => eprintln!("⚠️ Telegram send failed: {e}"),
                        }
                    }
                }
            }
            if let (Ok(tok), Ok(cid)) = (
                std::env::var("TELEGRAM_BOT_TOKEN"),
                std::env::var("TELEGRAM_CHAT_ID"),
            ) && !tok.is_empty()
                && !cid.is_empty()
                && !results.is_empty()
            {
                let summary = format!(
                    "📣 Rada Deal vừa đăng bài mới\n• Deal: {}\n• Hãng: {}\n• Kênh: {}\n• Link: {}",
                    deal.title,
                    deal.shop_name,
                    results.join(" · "),
                    deal.short_link.as_deref().unwrap_or(&base_url)
                );
                let _ = publisher::send_telegram(&tok, &cid, &summary).await;
            }
        }
    }

    Ok(())
}
