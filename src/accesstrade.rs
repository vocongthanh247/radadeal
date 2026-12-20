use std::collections::{HashMap, HashSet};

use anyhow::{Context, Result, bail};
use base64::Engine as _;
use reqwest::header::{AUTHORIZATION, CONTENT_TYPE, HeaderMap, HeaderValue};
use serde::{Deserialize, Serialize};
use serde_json::Value;

const BASE_URL: &str = "https://api.accesstrade.vn/v1";

pub struct AccessTradeClient {
    http: reqwest::Client,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CouponDeal {
    pub id: String,
    pub merchant: String,
    pub shop_name: String,
    pub title: String,
    pub content: String,
    pub coupon_code: Option<String>,
    pub aff_link: String,
    pub short_link: Option<String>,
    pub image: Option<String>,
    pub end_time: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProductDeal {
    pub id: String,
    pub slug: String,
    pub merchant: String,
    pub domain: String,
    pub name: String,
    pub price: u64,
    pub sale_price: u64,
    pub discount_pct: u32,
    pub image: String,
    pub aff_link: String,
}

#[derive(Debug, Serialize)]
struct CreateLinkRequest<'a> {
    campaign_id: &'a str,
    urls: Vec<&'a str>,
    utm_source: &'a str,
    url_enc: bool,
}

/// Extract `[Shop Name]` prefix from ACCESSTRADE titles like `[WMF Official Store]-Giảm 13%...`
fn extract_shop_name(title: &str, fallback_merchant: &str) -> String {
    if let Some(rest) = title.strip_prefix('[') {
        if let Some(end) = rest.find(']') {
            let name = rest[..end].trim();
            if !name.is_empty() {
                return name.to_string();
            }
        }
    }
    fallback_merchant.to_string()
}

/// Check if a coupon title looks like a genuinely attractive deal (not tiny or 0 VND).
fn is_good_deal(title: &str) -> bool {
    let lower = title.to_lowercase();
    if lower.contains("tối đa 0 vnđ") || lower.contains("giảm 0") {
        return false;
    }

    // Parse percentage discount if present (e.g. "giảm 15%" -> 15)
    if let Some(idx) = lower.find('%') {
        let before = &lower[..idx];
        let digits: String = before
            .chars()
            .rev()
            .take_while(|c| c.is_ascii_digit())
            .collect::<String>()
            .chars()
            .rev()
            .collect();
        if let Ok(pct) = digits.parse::<u32>() {
            if pct >= 10 {
                return true;
            }
        }
    }

    // Parse VND amount right after "giảm " (e.g. "giảm 50,000 vnđ" -> 50000)
    if let Some(pos) = lower.find("giảm ") {
        let after = &lower[pos + "giảm ".len()..];
        let digits: String = after
            .chars()
            .take_while(|c| c.is_ascii_digit() || *c == ',' || *c == '.')
            .filter(|c| c.is_ascii_digit())
            .collect();
        if let Ok(amount) = digits.parse::<u64>() {
            if amount >= 30_000 {
                return true;
            }
        }
    }

    false
}

/// Upgrade legacy ACCESSTRADE `go.isclix.com/deep_link/<pub_id>?url=...` links
/// to the modern `fast.accesstrade.com.vn/deep_link/v6/<pub_id>/<campaign_id>?sub4=radadeal&url_enc=<b64>`
/// format so redirects succeed with HTTP 200 instead of v2 500/404.
pub fn upgrade_to_v6_deeplink(raw_aff_link: &str, origin_url: &str, campaign_id: &str) -> String {
    let pub_id = raw_aff_link
        .split("/deep_link/")
        .nth(1)
        .and_then(|rest| rest.split(['/', '?']).next())
        .filter(|s| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit()));

    let Some(pub_id) = pub_id else {
        return raw_aff_link.to_string();
    };

    let b64 = base64::engine::general_purpose::STANDARD.encode(origin_url.as_bytes());
    let encoded: String = reqwest::Url::parse_with_params(
        &format!("https://fast.accesstrade.com.vn/deep_link/v6/{pub_id}/{campaign_id}"),
        &[("sub4", "radadeal"), ("url_enc", b64.as_str())],
    )
    .map(|u| u.to_string())
    .unwrap_or_else(|_| raw_aff_link.to_string());

    encoded
}

impl AccessTradeClient {
    pub fn new(api_key: &str) -> Result<Self> {
        let mut headers = HeaderMap::new();
        let auth_val = HeaderValue::from_str(&format!("Token {}", api_key.trim()))
            .context("Invalid ACCESSTRADE_API_KEY format")?;
        headers.insert(AUTHORIZATION, auth_val);
        headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));

        let http = reqwest::Client::builder()
            .default_headers(headers)
            .timeout(std::time::Duration::from_secs(20))
            .build()
            .context("Failed to build HTTP client")?;

        Ok(Self { http })
    }

    /// Fetch approved campaigns mapped by merchant login_name -> campaign_id.
    pub async fn approved_campaigns(&self) -> Result<HashMap<String, String>> {
        let url = format!("{BASE_URL}/campaigns?approval=successful&limit=50");
        let resp = self.http.get(&url).send().await.context("Request failed")?;
        let status = resp.status();
        let body = resp.text().await.context("Failed to read response body")?;

        if !status.is_success() {
            bail!("ACCESSTRADE /campaigns error ({status}): {body}");
        }

        let raw: Value = serde_json::from_str(&body).context("Failed to parse JSON response")?;
        let mut map = HashMap::new();
        if let Some(items) = raw.get("data").and_then(|d| d.as_array()) {
            for item in items {
                let merchant = item
                    .get("merchant")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_lowercase();
                let id = item
                    .get("id")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                if !merchant.is_empty() && !id.is_empty() {
                    map.insert(merchant, id);
                }
            }
        }
        Ok(map)
    }

    /// List available merchants that have active offers/coupons.
    pub async fn list_merchants(&self) -> Result<Value> {
        let url = format!("{BASE_URL}/offers_informations/merchant_list");
        let resp = self.http.get(&url).send().await.context("Request failed")?;
        let status = resp.status();
        let body = resp.text().await.context("Failed to read response body")?;

        if !status.is_success() {
            bail!("ACCESSTRADE API error ({status}): {body}");
        }

        serde_json::from_str(&body).context("Failed to parse JSON response")
    }

    /// Fetch active offers/coupons from ACCESSTRADE with quality filtering & shop diversity.
    pub async fn fetch_coupons(
        &self,
        merchant: Option<&str>,
        limit: usize,
        keyword: Option<&str>,
        approved_campaigns: &HashMap<String, String>,
    ) -> Result<Vec<CouponDeal>> {
        let fetch_limit = (limit * 6).clamp(30, 100);
        let mut url = format!("{BASE_URL}/offers_informations?limit={fetch_limit}");
        if let Some(m) = merchant {
            url.push_str(&format!("&merchant={m}"));
        }

        let resp = self.http.get(&url).send().await.context("Request failed")?;
        let status = resp.status();
        let body = resp.text().await.context("Failed to read response body")?;

        if !status.is_success() {
            bail!("ACCESSTRADE API error ({status}): {body}");
        }

        let raw: Value = serde_json::from_str(&body).context("Failed to parse JSON response")?;
        let items = raw
            .get("data")
            .and_then(|d| d.as_array())
            .cloned()
            .unwrap_or_default();

        let kw_lower = keyword.map(|k| k.to_lowercase());
        let mut seen_shops: HashSet<String> = HashSet::new();
        let mut deals = Vec::new();

        for item in items {
            let id = item
                .get("id")
                .map(|v| v.to_string().trim_matches('"').to_string())
                .unwrap_or_default();
            if id.is_empty() {
                continue;
            }

            let merchant_name = item
                .get("merchant")
                .and_then(|v| v.as_str())
                .unwrap_or("unknown")
                .to_string();

            let title = item
                .get("name")
                .or_else(|| item.get("title"))
                .and_then(|v| v.as_str())
                .unwrap_or("(No title)")
                .trim()
                .to_string();

            if !is_good_deal(&title) {
                continue;
            }

            let content = item
                .get("content")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();

            if let Some(ref kw) = kw_lower {
                if !title.to_lowercase().contains(kw) && !content.to_lowercase().contains(kw) {
                    continue;
                }
            }

            let shop_name = extract_shop_name(&title, &merchant_name);
            let shop_key = shop_name.to_lowercase();
            // Avoid posting multiple deals from the exact same shop in one run
            if !seen_shops.insert(shop_key) {
                continue;
            }

            let coupon_code = item
                .get("coupons")
                .and_then(|c| c.as_array())
                .and_then(|arr| arr.first())
                .and_then(|c| c.get("coupon_code"))
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string());

            let aff_link_raw = item
                .get("aff_link")
                .or_else(|| item.get("link"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();

            if aff_link_raw.is_empty() {
                continue;
            }

            let origin_url = item
                .get("link")
                .and_then(|v| v.as_str())
                .filter(|s| s.starts_with("http"))
                .unwrap_or(&aff_link_raw);

            let aff_link = if let Some(cid) = approved_campaigns.get(&merchant_name.to_lowercase()) {
                upgrade_to_v6_deeplink(&aff_link_raw, origin_url, cid)
            } else {
                aff_link_raw
            };

            let image = item
                .get("image")
                .and_then(|v| v.as_str())
                .filter(|s| s.starts_with("http"))
                .map(|s| s.to_string());

            let end_time = item
                .get("end_time")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());

            deals.push(CouponDeal {
                id,
                merchant: merchant_name,
                shop_name,
                title,
                content,
                coupon_code,
                aff_link,
                short_link: None,
                image,
                end_time,
            });

            if deals.len() >= limit {
                break;
            }
        }

        Ok(deals)
    }

    /// Fetch real discounted products from ACCESSTRADE Datafeeds by domain or merchant.
    /// Only returns products whose merchant has an approved campaign (upgraded to deep_link/v6).
    pub async fn fetch_products(
        &self,
        domain: Option<&str>,
        merchant_query: Option<&str>,
        limit: usize,
        approved_campaigns: &HashMap<String, String>,
    ) -> Result<Vec<ProductDeal>> {
        let fetch_limit = (limit * 2).clamp(20, 80);
        let mut url = format!("{BASE_URL}/datafeeds?status_discount=1&limit={fetch_limit}");
        if let Some(d) = domain {
            url.push_str(&format!("&domain={d}"));
        }
        if let Some(m) = merchant_query {
            url.push_str(&format!("&merchant={m}"));
        }
        let resp = self.http.get(&url).send().await.context("Request failed")?;
        let status = resp.status();
        let body = resp.text().await.context("Failed to read response body")?;

        if !status.is_success() {
            bail!("ACCESSTRADE Datafeeds error ({status}): {body}");
        }

        let raw: Value = serde_json::from_str(&body).context("Failed to parse JSON response")?;
        let items = raw
            .get("data")
            .and_then(|d| d.as_array())
            .cloned()
            .unwrap_or_default();

        let mut seen_names: HashSet<String> = HashSet::new();
        let mut products = Vec::new();

        for item in items {
            let name = item
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let image = item
                .get("image")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let aff_link_raw = item
                .get("aff_link")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let origin_url = item
                .get("url")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let merchant_str = item
                .get("merchant")
                .and_then(|v| v.as_str())
                .or(merchant_query)
                .or(domain)
                .unwrap_or("unknown")
                .to_string();
            let domain_str = item
                .get("domain")
                .and_then(|v| v.as_str())
                .or(domain)
                .unwrap_or("")
                .to_string();
            let m_key = merchant_str.to_lowercase();
            let d_key = domain_str
                .to_lowercase()
                .split('.')
                .next()
                .unwrap_or("")
                .to_string();
            let cid = approved_campaigns
                .get(&m_key)
                .or_else(|| approved_campaigns.get(&format!("{m_key}_cps")))
                .or_else(|| approved_campaigns.get(&d_key))
                .or_else(|| approved_campaigns.get(&format!("{d_key}_cps")));
            let Some(cid) = cid else {
                // Skip unapproved merchants so broken go.isclix.com links never leak to the site
                continue;
            };
            if origin_url.is_empty() {
                continue;
            }
            let aff_link = upgrade_to_v6_deeplink(&aff_link_raw, &origin_url, cid);
            let price = item.get("price").and_then(|v| v.as_f64()).unwrap_or(0.0) as u64;
            let sale_price = item.get("discount").and_then(|v| v.as_f64()).unwrap_or(0.0) as u64;

            if name.is_empty()
                || !image.starts_with("http")
                || aff_link.is_empty()
                || price == 0
                || sale_price == 0
                || sale_price >= price
            {
                continue;
            }

            if !seen_names.insert(name.to_lowercase()) {
                continue;
            }

            let discount_pct = (((price - sale_price) as f64 / price as f64) * 100.0).round() as u32;
            if discount_pct < 10 {
                continue;
            }

            let raw_id = item
                .get("product_id")
                .or_else(|| item.get("sku"))
                .and_then(|v| v.as_str())
                .unwrap_or("item");
            let slug: String = format!("p-{raw_id}")
                .chars()
                .map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_lowercase() } else { '-' })
                .collect();

            products.push(ProductDeal {
                id: raw_id.to_string(),
                slug,
                merchant: merchant_str,
                domain: domain_str,
                name,
                price,
                sale_price,
                discount_pct,
                image,
                aff_link,
            });

            if products.len() >= limit {
                break;
            }
        }

        Ok(products)
    }

    /// Convert a product URL into an ACCESSTRADE affiliate tracking link.
    pub async fn create_product_link(&self, campaign_id: &str, product_url: &str) -> Result<Value> {
        let url = format!("{BASE_URL}/product_link/create");
        let payload = CreateLinkRequest {
            campaign_id,
            urls: vec![product_url],
            utm_source: "radadeal",
            url_enc: true,
        };

        let resp = self
            .http
            .post(&url)
            .json(&payload)
            .send()
            .await
            .context("Request failed")?;
        let status = resp.status();
        let body = resp.text().await.context("Failed to read response body")?;

        if !status.is_success() {
            bail!("ACCESSTRADE API error ({status}): {body}");
        }

        serde_json::from_str(&body).context("Failed to parse JSON response")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_shop_name_from_bracket_prefix() {
        assert_eq!(
            extract_shop_name("[WMF Official Store]-Giảm 13%", "shopee"),
            "WMF Official Store"
        );
        assert_eq!(
            extract_shop_name("Giảm 50,000 VNĐ toàn sàn", "shopee"),
            "shopee"
        );
    }

    #[test]
    fn filters_out_zero_and_tiny_deals() {
        assert!(!is_good_deal("[GOSUMO]-Giảm 10%-tối đa 0 VNĐ cho đơn tối thiểu 0 VNĐ"));
        assert!(!is_good_deal("[Shop A]-Giảm 5% cho đơn 100,000 VNĐ"));
        assert!(!is_good_deal("[Shop B]-Giảm 10,000 VNĐ cho đơn 99,000 VNĐ"));
        assert!(is_good_deal("[WMF Official Store]-Giảm 13%-tối đa 4,000,000 VNĐ"));
        assert!(is_good_deal("[HLA Garment Store]-Giảm 180,000 VNĐ cho đơn tối thiểu 399,000 VNĐ"));
    }

    #[test]
    fn upgrades_legacy_isclix_link_to_v6_deeplink() {
        let legacy = "https://go.isclix.com/deep_link/5343932115220665411?url=https%3A%2F%2Ftiki.vn%2F";
        let upgraded = upgrade_to_v6_deeplink(legacy, "https://tiki.vn/", "4348614231480407268");
        assert!(upgraded.starts_with(
            "https://fast.accesstrade.com.vn/deep_link/v6/5343932115220665411/4348614231480407268?"
        ));
        assert!(upgraded.contains("url_enc=aHR0cHM6Ly90aWtpLnZuLw%3D%3D"));
    }
}

