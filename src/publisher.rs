use anyhow::{Context, Result, bail};
use serde_json::{Value, json};

use crate::accesstrade::CouponDeal;

const FB_GRAPH_API: &str = "https://graph.facebook.com/v21.0";
const THREADS_GRAPH_API: &str = "https://graph.threads.net/v1.0";
const TIKTOK_API: &str = "https://open.tiktokapis.com/v2";

/// Strip redundant `[Shop Name]-` prefix from ACCESSTRADE voucher titles.
fn clean_deal_title(title: &str) -> String {
    if let Some(rest) = title.strip_prefix('[')
        && let Some(end) = rest.find(']')
    {
        let after = rest[end + 1..].trim_start_matches(['-', ':', ' ', '–']);
        if !after.is_empty() {
            return after.trim().to_string();
        }
    }
    title.trim().to_string()
}

/// Format a full post (with link) for Telegram or preview.
pub fn format_post(deal: &CouponDeal) -> String {
    let mut lines = vec![format!(
        "🔥 [{}] {}",
        deal.merchant.to_uppercase(),
        clean_deal_title(&deal.title)
    )];

    if let Some(code) = &deal.coupon_code {
        lines.push(format!("🎟 Mã giảm giá: {code}"));
    }

    if let Some(end) = &deal.end_time {
        lines.push(format!("⏳ Hết hạn: {end}"));
    }

    if !deal.aff_link.is_empty() {
        lines.push(format!("👉 Mua ngay: {}", deal.aff_link));
    }

    lines.join("\n")
}

/// Format Facebook main post caption WITHOUT external link (avoids reach penalty).
/// Uses a natural hook, clean scannable details, and an engagement question.
pub fn format_fb_caption(deal: &CouponDeal) -> String {
    let mut lines = if deal.merchant == "radadeal" {
        vec![clean_deal_title(&deal.title), String::new()]
    } else {
        vec![
            format!(
                "Deal thật hôm nay bên {}: {}",
                deal.shop_name,
                clean_deal_title(&deal.title)
            ),
            String::new(),
        ]
    };

    if let Some(code) = &deal.coupon_code {
        lines.push(format!("Mã giảm: {code}"));
    }

    if let Some(end) = &deal.end_time {
        let short_end = end.get(..10).unwrap_or(end);
        lines.push(format!("Hạn dùng: {short_end}"));
    }

    lines.push(String::new());
    lines.push("Mọi người hay mua bên này không? Link xem chi tiết mình ghim ở bình luận đầu tiên nha 👇".to_string());
    lines.push("#radadeal #sandeal #tietkiem".to_string());

    lines.join("\n")
}

/// Format Facebook first comment containing the shortened affiliate link.
pub fn format_fb_comment(deal: &CouponDeal) -> String {
    let link = deal.short_link.as_deref().unwrap_or(&deal.aff_link);
    let mut lines = vec![format!("👉 Link săn deal chính hãng: {link}")];
    if let Some(code) = &deal.coupon_code {
        lines.push(format!("🎟 Mã giảm giá (copy nhanh): {code}"));
    }
    lines.join("\n")
}

/// Publish to a Facebook Page: photo (or text) post + affiliate link in the first comment.
/// Returns the created Facebook Post ID.
pub async fn publish_facebook_page(
    page_id: &str,
    page_access_token: &str,
    deal: &CouponDeal,
) -> Result<String> {
    let client = reqwest::Client::new();
    let caption = format_fb_caption(deal);

    // 1. Create the main post (with image if available, else text feed post)
    let post_id = if let Some(image_url) = &deal.image {
        let url = format!("{FB_GRAPH_API}/{page_id}/photos");
        let resp = client
            .post(&url)
            .json(&json!({
                "url": image_url,
                "caption": caption,
                "published": true,
                "access_token": page_access_token,
            }))
            .send()
            .await
            .context("Failed to call Facebook /photos API")?;

        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        if !status.is_success() {
            bail!("Facebook /photos error ({status}): {body}");
        }

        let parsed: Value = serde_json::from_str(&body)?;
        // /photos returns both `id` (photo id) and `post_id` (page_post id)
        parsed
            .get("post_id")
            .or_else(|| parsed.get("id"))
            .and_then(|v| v.as_str())
            .context("Missing post_id in Facebook /photos response")?
            .to_string()
    } else {
        let url = format!("{FB_GRAPH_API}/{page_id}/feed");
        let resp = client
            .post(&url)
            .json(&json!({
                "message": caption,
                "access_token": page_access_token,
            }))
            .send()
            .await
            .context("Failed to call Facebook /feed API")?;

        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        if !status.is_success() {
            bail!("Facebook /feed error ({status}): {body}");
        }

        let parsed: Value = serde_json::from_str(&body)?;
        parsed
            .get("id")
            .and_then(|v| v.as_str())
            .context("Missing id in Facebook /feed response")?
            .to_string()
    };

    // 2. Drop the affiliate link in the first comment to avoid reach penalty
    let comment_url = format!("{FB_GRAPH_API}/{post_id}/comments");
    let comment_text = format_fb_comment(deal);
    let comment_resp = client
        .post(&comment_url)
        .json(&json!({
            "message": comment_text,
            "access_token": page_access_token,
        }))
        .send()
        .await
        .context("Failed to call Facebook /comments API")?;

    if !comment_resp.status().is_success() {
        let status = comment_resp.status();
        let body = comment_resp.text().await.unwrap_or_default();
        bail!("Post created ({post_id}), but failed to post first comment ({status}): {body}");
    }

    Ok(post_id)
}

/// Format an Instagram feed caption (Save-friendly, directs users to Bio link radadeal.pages.dev).
pub fn format_ig_caption(deal: &CouponDeal) -> String {
    let mut lines = vec![
        format!(
            "{} đang có ưu đãi thật: {}",
            deal.shop_name,
            clean_deal_title(&deal.title)
        ),
        String::new(),
    ];

    if let Some(code) = &deal.coupon_code {
        lines.push(format!("Mã giảm: {code}"));
    }

    if let Some(end) = &deal.end_time {
        let short_end = end.get(..10).unwrap_or(end);
        lines.push(format!("Hạn dùng: {short_end}"));
    }

    lines.push(String::new());
    lines.push("Lưu lại dùng sau kẻo hết suất — link chính hãng mình để sẵn ở Bio nha.".to_string());
    lines.push("#radadeal #sandeal #tietkiem #magiamgia".to_string());

    lines.join("\n")
}

/// Publish a photo post to an Instagram Business/Creator account via Meta Graph API.
/// Requires `instagram_basic` and `instagram_content_publish` permissions.
pub async fn publish_instagram(
    ig_user_id: &str,
    access_token: &str,
    deal: &CouponDeal,
) -> Result<String> {
    let image_url = deal
        .image
        .as_deref()
        .context("Instagram requires a public image_url; this deal has no image")?;

    let client = reqwest::Client::new();
    let caption = format_ig_caption(deal);

    // Step 1: Create media container
    let create_url = format!("{FB_GRAPH_API}/{ig_user_id}/media");
    let create_resp = client
        .post(&create_url)
        .json(&json!({
            "image_url": image_url,
            "caption": caption,
            "access_token": access_token,
        }))
        .send()
        .await
        .context("Failed to call Instagram /media API")?;

    let create_status = create_resp.status();
    let create_body = create_resp.text().await.unwrap_or_default();
    if !create_status.is_success() {
        bail!("Instagram /media error ({create_status}): {create_body}");
    }

    let parsed: Value = serde_json::from_str(&create_body)?;
    let creation_id = parsed
        .get("id")
        .and_then(|v| v.as_str())
        .context("Missing creation_id in Instagram /media response")?;

    // Brief pause so Meta finishes fetching the remote image before publishing
    tokio::time::sleep(std::time::Duration::from_secs(3)).await;

    // Step 2: Publish media container
    let pub_url = format!("{FB_GRAPH_API}/{ig_user_id}/media_publish");
    let pub_resp = client
        .post(&pub_url)
        .json(&json!({
            "creation_id": creation_id,
            "access_token": access_token,
        }))
        .send()
        .await
        .context("Failed to call Instagram /media_publish API")?;

    let pub_status = pub_resp.status();
    let pub_body = pub_resp.text().await.unwrap_or_default();
    if !pub_status.is_success() {
        bail!("Instagram /media_publish error ({pub_status}): {pub_body}");
    }

    let pub_parsed: Value = serde_json::from_str(&pub_body)?;
    let media_id = pub_parsed
        .get("id")
        .and_then(|v| v.as_str())
        .context("Missing id in Instagram /media_publish response")?
        .to_string();

    Ok(media_id)
}

/// Format a concise, natural Threads post (max 500 chars) WITHOUT a link in the main body
/// so Threads' algorithm keeps organic reach healthy. Drop the link in the 1st reply.
pub fn format_threads_post(deal: &CouponDeal) -> String {
    let mut lines = if deal.merchant == "radadeal" {
        vec![clean_deal_title(&deal.title)]
    } else {
        vec![format!(
            "Vừa lọc được kèo {} đang giảm khá ổn: {}",
            deal.shop_name,
            clean_deal_title(&deal.title)
        )]
    };
    if let Some(code) = &deal.coupon_code {
        lines.push(format!("Mã giảm: {code}"));
    }
    lines.push("Mọi người hay mua bên này không? Mình để link check giá dưới bình luận nha 👇".to_string());
    lines.join("\n\n")
}

/// Format the 1st reply on Threads containing the branded radadeal.pages.dev link.
pub fn format_threads_reply(deal: &CouponDeal) -> String {
    let link = deal.short_link.as_deref().unwrap_or("https://radadeal.pages.dev");
    format!("Lối vào xem chi tiết & copy mã 1 chạm: {link}")
}

/// Publish a post (with optional image) to Threads via the official Threads Graph API.
pub async fn publish_threads(
    threads_user_id: &str,
    access_token: &str,
    deal: &CouponDeal,
) -> Result<String> {
    let client = reqwest::Client::new();
    let text = format_threads_post(deal);

    let mut payload = json!({
        "text": text,
        "access_token": access_token,
    });
    if let Some(img) = &deal.image {
        payload["media_type"] = json!("IMAGE");
        payload["image_url"] = json!(img);
    } else {
        payload["media_type"] = json!("TEXT");
    }

    // Step 1: Create Threads container
    let create_url = format!("{THREADS_GRAPH_API}/{threads_user_id}/threads");
    let create_resp = client
        .post(&create_url)
        .json(&payload)
        .send()
        .await
        .context("Failed to call Threads /threads API")?;

    let create_status = create_resp.status();
    let create_body = create_resp.text().await.unwrap_or_default();
    if !create_status.is_success() {
        bail!("Threads /threads error ({create_status}): {create_body}");
    }

    let parsed: Value = serde_json::from_str(&create_body)?;
    let creation_id = parsed
        .get("id")
        .and_then(|v| v.as_str())
        .context("Missing creation_id in Threads response")?;

    tokio::time::sleep(std::time::Duration::from_secs(2)).await;

    // Step 2: Publish container
    let pub_url = format!("{THREADS_GRAPH_API}/{threads_user_id}/threads_publish");
    let pub_resp = client
        .post(&pub_url)
        .json(&json!({
            "creation_id": creation_id,
            "access_token": access_token,
        }))
        .send()
        .await
        .context("Failed to call Threads /threads_publish API")?;

    let pub_status = pub_resp.status();
    let pub_body = pub_resp.text().await.unwrap_or_default();
    if !pub_status.is_success() {
        bail!("Threads /threads_publish error ({pub_status}): {pub_body}");
    }

    let pub_parsed: Value = serde_json::from_str(&pub_body)?;
    let post_id = pub_parsed
        .get("id")
        .and_then(|v| v.as_str())
        .context("Missing id in Threads publish response")?
        .to_string();

    // Step 3 (best effort): Post branded link as the 1st reply to keep main post reach healthy
    let reply_text = format_threads_reply(deal);
    if let Ok(reply_create) = client
        .post(&create_url)
        .json(&json!({
            "media_type": "TEXT",
            "text": reply_text,
            "reply_to_id": post_id,
            "access_token": access_token,
        }))
        .send()
        .await
        && reply_create.status().is_success()
        && let Ok(reply_json) = reply_create.json::<Value>().await
        && let Some(reply_cid) = reply_json.get("id").and_then(|v| v.as_str())
    {
        tokio::time::sleep(std::time::Duration::from_secs(2)).await;
        let _ = client
            .post(&pub_url)
            .json(&json!({
                "creation_id": reply_cid,
                "access_token": access_token,
            }))
            .send()
            .await;
    }

    Ok(post_id)
}

/// Format a TikTok Photo Draft title/caption (hook-first, clean Bio CTA).
pub fn format_tiktok_caption(deal: &CouponDeal) -> String {
    let mut parts = vec![format!(
        "Deal thật {} — {}",
        deal.shop_name,
        clean_deal_title(&deal.title)
    )];
    if let Some(code) = &deal.coupon_code {
        parts.push(format!("Mã: {code}"));
    }
    parts.push("Link gom sẵn ở Bio · #radadeal #sandeal #tietkiem".to_string());
    parts.join(" | ")
}

/// Push a photo deal to TikTok Inbox/Drafts (`MEDIA_UPLOAD`) via Content Posting API v2.
/// Requires `TIKTOK_ACCESS_TOKEN` with `video.upload` scope.
pub async fn publish_tiktok_draft(access_token: &str, deal: &CouponDeal) -> Result<String> {
    let image_url = deal
        .image
        .as_deref()
        .context("TikTok Photo Draft requires a public image URL; this deal has no image")?;

    let client = reqwest::Client::new();
    let url = format!("{TIKTOK_API}/post/publish/content/init/");
    let title = format_tiktok_caption(deal);

    let resp = client
        .post(&url)
        .bearer_auth(access_token.trim())
        .json(&json!({
            "post_info": {
                "title": title,
                "description": title
            },
            "source_info": {
                "source": "PULL_FROM_URL",
                "photo_cover_index": 0,
                "photo_images": [image_url]
            },
            "post_mode": "MEDIA_UPLOAD",
            "media_type": "PHOTO"
        }))
        .send()
        .await
        .context("Failed to call TikTok Content Posting API")?;

    let status = resp.status();
    let body = resp.text().await.unwrap_or_default();
    if !status.is_success() {
        bail!("TikTok API error ({status}): {body}");
    }

    let parsed: Value = serde_json::from_str(&body)?;
    if let Some(err_code) = parsed
        .pointer("/error/code")
        .and_then(|v| v.as_str())
        .filter(|c| *c != "ok")
    {
        bail!("TikTok API returned error ({err_code}): {body}");
    }

    let publish_id = parsed
        .pointer("/data/publish_id")
        .and_then(|v| v.as_str())
        .unwrap_or("draft_uploaded")
        .to_string();

    Ok(publish_id)
}

/// Send a formatted message to a Telegram channel/group if credentials are configured.
pub async fn send_telegram(bot_token: &str, chat_id: &str, text: &str) -> Result<()> {
    let url = format!("https://api.telegram.org/bot{bot_token}/sendMessage");
    let client = reqwest::Client::new();
    let resp = client
        .post(&url)
        .json(&json!({
            "chat_id": chat_id,
            "text": text,
            "disable_web_page_preview": false
        }))
        .send()
        .await
        .context("Failed to call Telegram API")?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        bail!("Telegram API error ({status}): {body}");
    }

    Ok(())
}
