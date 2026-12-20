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
    }

    Ok(())
}
