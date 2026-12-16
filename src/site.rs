use std::fs;
use std::path::Path;

use anyhow::{Context, Result};

use crate::accesstrade::CouponDeal;

fn html_escape(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

struct ParsedOffer {
    headline_badge: String,
    short_value: String,
    max_cap: Option<String>,
    min_order: Option<String>,
    is_percent: bool,
    is_official: bool,
    score: u64,
}

fn parse_offer(deal: &CouponDeal) -> ParsedOffer {
    let lower = deal.title.to_lowercase();
    let is_official = lower.contains("official")
        || lower.contains("mall")
        || lower.contains("chính hãng")
        || deal.shop_name.to_lowercase().contains("official");

    let mut headline_badge = "DEAL HOT".to_string();
    let mut short_value = "HOT".to_string();
    let mut is_percent = false;
    let mut score: u64 = 10;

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
        if let Ok(pct) = digits.parse::<u64>() {
            if pct > 0 && pct <= 99 {
                headline_badge = format!("Giảm {pct}%");
                short_value = format!("-{pct}%");
                is_percent = true;
                score = pct * 15_000;
            }
        }
    }

    if !is_percent {
        if let Some(pos) = lower.find("giảm ") {
            let after = &lower[pos + "giảm ".len()..];
            let digits: String = after
                .chars()
                .take_while(|c| c.is_ascii_digit() || *c == ',' || *c == '.')
                .filter(|c| c.is_ascii_digit())
                .collect();
            if let Ok(amount) = digits.parse::<u64>() {
                if amount >= 1_000_000 {
                    let m = amount as f64 / 1_000_000.0;
                    short_value = format!("-{m:.1}TR");
                    headline_badge = format!("Giảm {m:.1}TR");
                    score = amount;
                } else if amount >= 1_000 {
                    short_value = format!("-{}K", amount / 1_000);
                    headline_badge = format!("Giảm {}K", amount / 1_000);
                    score = amount;
                }
            }
        }
    }

    let max_cap = lower.find("tối đa ").and_then(|pos| {
        let after = &lower[pos + "tối đa ".len()..];
        let digits: String = after
            .chars()
            .take_while(|c| c.is_ascii_digit() || *c == ',' || *c == '.')
            .filter(|c| c.is_ascii_digit())
            .collect();
        digits.parse::<u64>().ok().filter(|&v| v >= 1_000).map(|v| {
            if v >= 1_000_000 {
                format!("Tối đa {:.0}TR", v as f64 / 1_000_000.0)
            } else {
                format!("Tối đa {}K", v / 1_000)
            }
        })
    });

    let min_order = lower.find("tối thiểu ").and_then(|pos| {
        let after = &lower[pos + "tối thiểu ".len()..];
        let digits: String = after
            .chars()
            .take_while(|c| c.is_ascii_digit() || *c == ',' || *c == '.')
            .filter(|c| c.is_ascii_digit())
            .collect();
        digits.parse::<u64>().ok().map(|v| {
            if v == 0 {
                "Đơn từ 0Đ".to_string()
            } else if v >= 1_000_000 {
                format!("Đơn từ {:.1}TR", v as f64 / 1_000_000.0)
            } else if v >= 1_000 {
                format!("Đơn từ {}K", v / 1_000)
            } else {
                format!("Đơn từ {v}Đ")
            }
        })
    });

    if is_official {
        score = score.saturating_add(35_000);
    }

    ParsedOffer {
        headline_badge,
        short_value,
        max_cap,
        min_order,
        is_percent,
        is_official,
        score,
    }
}

fn clean_offer_title(title: &str) -> String {
    if let Some(rest) = title.strip_prefix('[') {
        if let Some(end) = rest.find(']') {
            let after = rest[end + 1..].trim_start_matches(['-', ':', ' ', '–']);
            if !after.is_empty() {
                return after.trim().to_string();
            }
        }
    }
    title.trim().to_string()
}

fn short_date(raw: Option<&str>) -> String {
    match raw {
        Some(s) if s.len() >= 10 => {
            let parts: Vec<&str> = s[..10].split('-').collect();
            if parts.len() == 3 {
                format!("{}/{}", parts[2], parts[1])
            } else {
                s.to_string()
            }
        }
        Some(s) => s.to_string(),
        None => "Sắp hết".to_string(),
    }
}

pub fn deal_slug(deal: &CouponDeal) -> String {
    let raw = deal.coupon_code.as_deref().unwrap_or(&deal.id);
    let mut slug: String = raw
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect();
    while slug.contains("--") {
        slug = slug.replace("--", "-");
    }
    let trimmed = slug.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "deal".to_string()
    } else {
        trimmed
    }
}

pub fn deal_public_url(base_url: &str, deal: &CouponDeal) -> String {
    let base = base_url.trim_end_matches('/');
    let slug = deal_slug(deal);
    format!("{base}/d/{slug}/")
}

pub fn generate_site(deals: &[CouponDeal], out_dir: &Path, base_url: &str) -> Result<usize> {
    fs::create_dir_all(out_dir.join("d")).context("Failed to create dist/d directory")?;
    fs::create_dir_all(out_dir.join("assets")).context("Failed to create dist/assets directory")?;

    for asset in ["avatar.jpg", "cover.jpg"] {
        let src = Path::new("assets").join(asset);
        if src.exists() {
            fs::copy(&src, out_dir.join("assets").join(asset)).ok();
        }
    }

    let json_data = serde_json::to_string_pretty(deals)?;
    fs::write(out_dir.join("deals.json"), json_data)?;

    for (idx, deal) in deals.iter().enumerate() {
        let slug = deal_slug(deal);
        let dir = out_dir.join("d").join(&slug);
        fs::create_dir_all(&dir)?;
        let related: Vec<&CouponDeal> = deals
            .iter()
            .enumerate()
            .filter(|(i, _)| *i != idx)
            .take(4)
            .map(|(_, d)| d)
            .collect();
        let html = render_deal_page(deal, &related, base_url);
        fs::write(dir.join("index.html"), html)?;
    }

    let index_html = render_index_page(deals, base_url);
    fs::write(out_dir.join("index.html"), index_html)?;

    Ok(deals.len())
}

const FONTS: &str = r##"<link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@500;600;700;800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />"##;

const TOKENS_CSS: &str = r##"
    :root {
      --canvas: #FAFAFA;
      --surface: #FFFFFF;
      --surface-muted: #F4F4F5;
      --obsidian: #111113;
      --obsidian-2: #1C1C20;
      --accent: #FF4D1C;
      --accent-hover: #E53E10;
      --accent-soft: #FFF1EC;
      --tiki: #0B74E5;
      --tiki-soft: #EFF6FF;
      --emerald: #10B981;
      --emerald-soft: #ECFDF5;
      --border: #E4E4E7;
      --border-strong: #D4D4D8;
      --ink: #09090B;
      --ink-2: #3F3F46;
      --ink-3: #71717A;
      --r-xl: 22px;
      --r-lg: 16px;
      --r-md: 12px;
      --r-sm: 8px;
      --shadow-xs: 0 1px 2px rgba(9, 9, 11, 0.04);
      --shadow-md: 0 12px 32px -8px rgba(9, 9, 11, 0.08), 0 4px 12px -4px rgba(9, 9, 11, 0.04);
      --spring: cubic-bezier(0.16, 1, 0.3, 1);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: var(--canvas);
      color: var(--ink);
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }
    h1, h2, h3, .display { font-family: "Be Vietnam Pro", sans-serif; }
    .nums { font-variant-numeric: tabular-nums; }
    a, button { cursor: pointer; font-family: inherit; }
    :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { transition: none !important; animation: none !important; }
    }
"##;

fn render_deal_page(deal: &CouponDeal, related: &[&CouponDeal], base_url: &str) -> String {
    let parsed = parse_offer(deal);
    let clean_title = html_escape(&clean_offer_title(&deal.title));
    let full_title = html_escape(&deal.title);
    let shop = html_escape(&deal.shop_name);
    let is_tiki = deal.merchant.eq_ignore_ascii_case("tikivn");
    let platform = if is_tiki { "Tiki" } else { "Shopee" };
    let aff_link = html_escape(&deal.aff_link);
    let hsd = html_escape(&short_date(deal.end_time.as_deref()));
    let slug = deal_slug(deal);
    let share_url = html_escape(&deal_public_url(base_url, deal));
    let og_image = deal
        .image
        .as_deref()
        .map(html_escape)
        .unwrap_or_else(|| format!("{}/assets/cover.jpg", base_url.trim_end_matches('/')));

    let mut chips = String::new();
    if parsed.is_official {
        chips.push_str(r##"<span class="chip mall">Official Store</span>"##);
    }
    if let Some(c) = &parsed.max_cap {
        chips.push_str(&format!(r##"<span class="chip">{}</span>"##, html_escape(c)));
    }
    if let Some(m) = &parsed.min_order {
        chips.push_str(&format!(r##"<span class="chip">{}</span>"##, html_escape(m)));
    }
    chips.push_str(&format!(r##"<span class="chip">HSD: {hsd}</span>"##));

    let logo = if let Some(img) = &deal.image {
        format!(r##"<img class="shop-logo" src="{}" alt="{shop}" />"##, html_escape(img))
    } else {
        format!(r##"<div class="shop-logo fb">{platform}</div>"##)
    };

    let code_area = if let Some(code) = &deal.coupon_code {
        let esc = html_escape(code);
        format!(
            r##"<div class="vault">
              <div class="vault-left">
                <span class="vault-lbl">MÃ GIẢM GIÁ</span>
                <code id="codeVal">{esc}</code>
              </div>
              <button type="button" class="btn-dark" onclick="copyOnly('{esc}', this)">Copy mã</button>
            </div>
            <button type="button" class="btn-go" onclick="copyAndGo('{esc}', '{aff_link}')">
              <span>Copy mã &amp; Mở {platform} ngay</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
            </button>"##
        )
    } else {
        format!(
            r##"<a class="btn-go" href="{aff_link}" rel="noopener noreferrer">
              <span>Mở {platform} &amp; Dùng ưu đãi</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
            </a>"##
        )
    };

    let mut rel_html = String::new();
    for r in related {
        let rp = parse_offer(r);
        let rs = deal_slug(r);
        rel_html.push_str(&format!(
            r##"<a class="rel-row" href="/d/{rs}/">
              <span class="rel-val nums">{}</span>
              <div class="rel-mid">
                <div class="rel-shop">{}</div>
                <div class="rel-t">{}</div>
              </div>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg>
            </a>"##,
            html_escape(&rp.short_value),
            html_escape(&r.shop_name),
            html_escape(&clean_offer_title(&r.title))
        ));
    }

    format!(
        r##"<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{} • {full_title} — Rada Deal</title>
  <meta property="og:title" content="{} • {full_title}" />
  <meta property="og:description" content="Copy mã giảm giá {shop} & mở {platform} chính hãng tại radadeal.pages.dev" />
  <meta property="og:image" content="{og_image}" />
  <link rel="icon" href="/assets/avatar.jpg" />
  {FONTS}
  <style>
    {TOKENS_CSS}
    body {{ padding: 20px 16px 64px; }}
    .wrap {{ max-width: 560px; margin: 0 auto; }}
    .nav {{ display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; }}
    .brand {{ display: inline-flex; align-items: center; gap: 10px; text-decoration: none; color: var(--ink); }}
    .brand img {{ width: 32px; height: 32px; border-radius: 8px; }}
    .brand strong {{ font-family: "Be Vietnam Pro", sans-serif; font-weight: 800; font-size: 15.5px; letter-spacing: -0.3px; }}
    .back {{ font-size: 13px; font-weight: 600; color: var(--ink-2); text-decoration: none; padding: 7px 12px; border: 1px solid var(--border); background: var(--surface); border-radius: 999px; }}
    .back:hover {{ border-color: var(--ink); color: var(--ink); }}

    .panel {{ background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-xl); overflow: hidden; box-shadow: var(--shadow-md); }}
    .panel-dark {{ background: var(--obsidian); color: #FFFFFF; padding: 24px; display: flex; align-items: center; gap: 16px; }}
    .shop-logo {{ width: 64px; height: 64px; border-radius: 14px; object-fit: cover; background: #FFFFFF; flex-shrink: 0; }}
    .shop-logo.fb {{ display: flex; align-items: center; justify-content: center; color: var(--ink); font-weight: 800; font-size: 13px; }}
    .kicker {{ font-size: 11px; font-weight: 700; letter-spacing: 0.8px; color: #A1A1AA; text-transform: uppercase; }}
    .big-num {{ font-family: "Be Vietnam Pro", sans-serif; font-size: 32px; font-weight: 800; color: var(--accent); line-height: 1.1; margin: 3px 0; }}
    .shop-name {{ font-size: 14px; font-weight: 600; color: #E4E4E7; }}

    .panel-body {{ padding: 22px 24px 24px; }}
    h1 {{ font-size: 18px; font-weight: 700; line-height: 1.45; margin-bottom: 12px; }}
    .chips {{ display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 18px; }}
    .chip {{ font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 6px; background: var(--surface-muted); color: var(--ink-2); }}
    .chip.mall {{ background: #FEF2F2; color: #DC2626; }}
    .vault {{ display: flex; align-items: center; justify-content: space-between; gap: 12px; background: var(--canvas); border: 1.5px dashed var(--border-strong); border-radius: var(--r-md); padding: 12px 14px; margin-bottom: 12px; }}
    .vault-lbl {{ display: block; font-size: 10px; font-weight: 700; letter-spacing: 0.6px; color: var(--ink-3); }}
    .vault code {{ font-family: "Be Vietnam Pro", monospace; font-size: 21px; font-weight: 800; color: var(--ink); letter-spacing: 0.6px; }}
    .btn-dark {{ background: var(--obsidian); color: #FFFFFF; border: none; border-radius: var(--r-sm); padding: 10px 14px; font-size: 13px; font-weight: 700; }}
    .btn-go {{ display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; background: var(--accent); color: #FFFFFF; border: none; text-decoration: none; font-family: "Be Vietnam Pro", sans-serif; font-size: 15px; font-weight: 700; padding: 15px; border-radius: var(--r-md); transition: background 150ms, transform 150ms; }}
    .btn-go:hover {{ background: var(--accent-hover); transform: translateY(-1px); }}
    .share-row {{ display: flex; align-items: center; justify-content: space-between; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--border); font-size: 12.5px; color: var(--ink-3); }}
    .share-btn {{ border: 1px solid var(--border); background: var(--surface); color: var(--ink-2); font-size: 12px; font-weight: 600; padding: 5px 10px; border-radius: 6px; }}
    .share-btn:hover {{ border-color: var(--ink); color: var(--ink); }}

    .rel {{ margin-top: 28px; }}
    .rel h2 {{ font-size: 14px; font-weight: 800; color: var(--ink-2); margin-bottom: 10px; text-transform: uppercase; letter-spacing: 0.5px; }}
    .rel-list {{ display: flex; flex-direction: column; gap: 8px; }}
    .rel-row {{ display: flex; align-items: center; gap: 12px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-md); padding: 12px 14px; text-decoration: none; color: var(--ink); transition: border-color 150ms; }}
    .rel-row:hover {{ border-color: var(--ink); }}
    .rel-val {{ min-width: 58px; text-align: center; font-family: "Be Vietnam Pro", sans-serif; font-size: 13px; font-weight: 800; color: var(--accent); background: var(--accent-soft); padding: 6px 8px; border-radius: 8px; }}
    .rel-mid {{ flex: 1; min-width: 0; }}
    .rel-shop {{ font-size: 11.5px; font-weight: 700; color: var(--ink-3); }}
    .rel-t {{ font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }}

    .toast {{ position: fixed; bottom: 22px; left: 50%; transform: translateX(-50%) translateY(14px); background: var(--obsidian); color: #FFFFFF; font-size: 13px; font-weight: 600; padding: 10px 18px; border-radius: 999px; opacity: 0; pointer-events: none; transition: opacity 180ms, transform 180ms; }}
    .toast.show {{ opacity: 1; transform: translateX(-50%) translateY(0); }}
  </style>
</head>
<body>
  <div class="wrap">
    <nav class="nav">
      <a class="brand" href="/"><img src="/assets/avatar.jpg" alt="Rada Deal" /><strong>RADA DEAL</strong></a>
      <a class="back" href="/">← Kho deal hôm nay</a>
    </nav>
    <main class="panel">
      <div class="panel-dark">
        {logo}
        <div>
          <div class="kicker">Rada Deal • {platform}</div>
          <div class="big-num nums">{}</div>
          <div class="shop-name">{shop}</div>
        </div>
      </div>
      <div class="panel-body">
        <h1>{clean_title}</h1>
        <div class="chips">{chips}</div>
        {code_area}
        <div class="share-row">
          <span>radadeal.pages.dev/d/{slug}/</span>
          <button type="button" class="share-btn" onclick="copyShare('{share_url}')">Copy link deal</button>
        </div>
      </div>
    </main>
    <section class="rel">
      <h2>Deal khác đang mở</h2>
      <div class="rel-list">{rel_html}</div>
    </section>
  </div>
  <div class="toast" id="toast">Đã copy!</div>
  <script>
    function showToast(m) {{ const t = document.getElementById('toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 1800); }}
    function copyOnly(c, b) {{ navigator.clipboard.writeText(c).then(() => {{ b.textContent = 'Đã copy ✓'; showToast('Đã copy mã ' + c); setTimeout(() => b.textContent = 'Copy mã', 1600); }}); }}
    function copyAndGo(c, u) {{ if (navigator.clipboard) navigator.clipboard.writeText(c).catch(() => {{}}); showToast('Đã copy mã ' + c + ' — Đang mở sàn...'); setTimeout(() => window.location.href = u, 300); }}
    function copyShare(u) {{ navigator.clipboard.writeText(u).then(() => showToast('Đã copy link chia sẻ!')); }}
  </script>
</body>
</html>"##,
        html_escape(&parsed.headline_badge),
        html_escape(&parsed.headline_badge),
        html_escape(&parsed.short_value)
    )
}

fn render_index_page(deals: &[CouponDeal], base_url: &str) -> String {
    let mut shopee_count = 0usize;
    let mut tiki_count = 0usize;
    let mut official_count = 0usize;

    let indexed: Vec<(usize, &CouponDeal, ParsedOffer)> = deals
        .iter()
        .enumerate()
        .map(|(i, d)| (i, d, parse_offer(d)))
        .collect();

    for (_, d, p) in &indexed {
        if d.merchant.eq_ignore_ascii_case("tikivn") {
            tiki_count += 1;
        } else {
            shopee_count += 1;
        }
        if p.is_official {
            official_count += 1;
        }
    }

    // Pick #1 Editor's Pick for the obsidian Bento spotlight card
    let best = indexed
        .iter()
        .max_by_key(|(_, _, p)| p.score)
        .or_else(|| indexed.first());

    let best_card_html = if let Some((_, d, p)) = best {
        let slug = deal_slug(d);
        let shop = html_escape(&d.shop_name);
        let clean = html_escape(&clean_offer_title(&d.title));
        let val = html_escape(&p.short_value);
        let aff = html_escape(&d.aff_link);
        let cta = if let Some(code) = &d.coupon_code {
            let esc = html_escape(code);
            format!(
                r##"<div class="pick-actions">
                  <button type="button" class="pick-cta" onclick="copyAndOpen('{esc}', '{aff}')">Copy {esc} &amp; Săn ngay →</button>
                </div>"##
            )
        } else {
            format!(r##"<a class="pick-cta" href="/d/{slug}/">Săn deal ngay →</a>"##)
        };
        format!(
            r##"<div class="bento-pick">
              <div class="pick-top">
                <span class="pick-eyebrow">DEAL ĐỈNH NHẤT HÔM NAY</span>
                <span class="pick-dot"></span>
              </div>
              <div class="pick-val nums">{val}</div>
              <div class="pick-shop">{shop}</div>
              <p class="pick-title">{clean}</p>
              {cta}
            </div>"##
        )
    } else {
        String::new()
    };

    // Live ticker items (top 8 deals)
    let mut ticker_items = String::new();
    for (_, d, p) in indexed.iter().take(8) {
        ticker_items.push_str(&format!(
            r##"<span class="tk-item"><strong>{}</strong> {} <em>({})</em></span>"##,
            html_escape(&p.short_value),
            html_escape(&d.shop_name),
            html_escape(d.coupon_code.as_deref().unwrap_or("DEAL"))
        ));
    }

    // Build interactive deal cards + client JSON metadata for instant Quick-View Drawer
    let mut cards_html = String::new();
    let mut drawer_entries = Vec::new();

    for (idx, deal, parsed) in &indexed {
        let slug = deal_slug(deal);
        let clean_title = html_escape(&clean_offer_title(&deal.title));
        let shop = html_escape(&deal.shop_name);
        let merchant_lower = deal.merchant.to_lowercase();
        let is_tiki = merchant_lower == "tikivn";
        let plat_label = if is_tiki { "Tiki" } else { "Shopee" };
        let plat_cls = if is_tiki { "tiki" } else { "shopee" };
        let hsd = html_escape(&short_date(deal.end_time.as_deref()));
        let aff_link = html_escape(&deal.aff_link);
        let short_val = html_escape(&parsed.short_value);
        let pub_url = html_escape(&deal_public_url(base_url, deal));
        let code_raw = deal.coupon_code.as_deref().unwrap_or("");
        let code_esc = html_escape(code_raw);

        let search_blob = html_escape(&format!(
            "{} {} {} {}",
            deal.title.to_lowercase(),
            deal.shop_name.to_lowercase(),
            code_raw.to_lowercase(),
            merchant_lower
        ));

        let img_html = if let Some(img) = &deal.image {
            format!(r##"<img class="d-logo" src="{}" alt="{shop}" loading="lazy" />"##, html_escape(img))
        } else {
            format!(r##"<div class="d-logo fb">{plat_label}</div>"##)
        };

        let mall_badge = if parsed.is_official {
            r##"<span class="b-mall">Official</span>"##
        } else {
            ""
        };

        let mut conds = Vec::new();
        if let Some(c) = &parsed.max_cap {
            conds.push(html_escape(c));
        }
        if let Some(m) = &parsed.min_order {
            conds.push(html_escape(m));
        }
        let cond_text = if conds.is_empty() {
            format!("HSD: {hsd}")
        } else {
            format!("{} · HSD {hsd}", conds.join(" · "))
        };

        let code_btn = if !code_raw.is_empty() {
            format!(
                r##"<button type="button" class="btn-code" onclick="event.stopPropagation(); copyCode(this, '{code_esc}')">
                  <span class="c-val">{code_esc}</span>
                  <span class="c-act">Copy</span>
                </button>"##
            )
        } else {
            r##"<span class="no-code">Tự áp khi mở sàn</span>"##.to_string()
        };

        let vtype = if parsed.is_percent { "percent" } else { "cash" };
        let official_flag = if parsed.is_official { "1" } else { "0" };

        cards_html.push_str(&format!(
            r##"<article class="d-card" data-idx="{idx}" data-slug="{slug}" data-merchant="{merchant_lower}" data-type="{vtype}" data-official="{official_flag}" data-search="{search_blob}" data-score="{}" data-order="{idx}" data-exp="{hsd}" onclick="openDrawer({idx})">
              <div class="d-left">
                {img_html}
                <div class="d-metric {plat_cls} nums">{short_val}</div>
              </div>
              <div class="d-mid">
                <div class="d-meta">
                  <span class="b-plat {plat_cls}">{plat_label}</span>
                  {mall_badge}
                  <span class="d-shop">{shop}</span>
                </div>
                <h3 class="d-title">{clean_title}</h3>
                <div class="d-cond">{cond_text}</div>
                <div class="d-foot">
                  {code_btn}
                  <button type="button" class="btn-go-sm" onclick="event.stopPropagation(); copyAndOpen('{code_esc}', '{aff_link}')">Dùng ngay →</button>
                  <button type="button" class="btn-save" data-save="{slug}" onclick="event.stopPropagation(); toggleSave('{slug}', this)" aria-label="Lưu deal" title="Lưu deal dùng sau">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                  </button>
                </div>
              </div>
            </article>"##,
            parsed.score
        ));

        drawer_entries.push(serde_json::json!({
            "slug": slug,
            "shop": deal.shop_name,
            "platform": plat_label,
            "official": parsed.is_official,
            "val": parsed.short_value,
            "title": clean_offer_title(&deal.title),
            "cond": cond_text,
            "hsd": short_date(deal.end_time.as_deref()),
            "code": code_raw,
            "aff": deal.aff_link,
            "share": pub_url,
            "img": deal.image.as_deref().unwrap_or("")
        }));
    }

    let drawer_json = serde_json::to_string(&drawer_entries).unwrap_or_else(|_| "[]".to_string());
    let total = deals.len();
    let og_image = format!("{}/assets/cover.jpg", base_url.trim_end_matches('/'));

    format!(
        r##"<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Rada Deal — Trạm Radar Săn Mã Giảm Giá Thật | radadeal.pages.dev</title>
  <meta name="description" content="Trạm săn mã giảm giá Shopee & Tiki chọn lọc 24/7 — Không sale ảo, lưu deal dùng sau, copy 1 chạm tại radadeal.pages.dev." />
  <meta property="og:title" content="Rada Deal — Săn Mã Giảm Giá Thật Mỗi Ngày" />
  <meta property="og:image" content="{og_image}" />
  <link rel="icon" href="/assets/avatar.jpg" />
  {FONTS}
  <style>
    {TOKENS_CSS}
    .wrap {{ max-width: 1200px; margin: 0 auto; padding: 0 20px; }}

    /* Minimal Floating Glass Header */
    .hdr {{
      position: sticky;
      top: 0;
      z-index: 40;
      background: rgba(250, 250, 250, 0.85);
      backdrop-filter: blur(14px);
      border-bottom: 1px solid var(--border);
    }}
    .hdr-in {{ height: 62px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }}
    .brand {{ display: inline-flex; align-items: center; gap: 10px; text-decoration: none; color: var(--ink); }}
    .brand img {{ width: 32px; height: 32px; border-radius: 8px; }}
    .brand-title {{ font-family: "Be Vietnam Pro", sans-serif; font-weight: 800; font-size: 16.5px; letter-spacing: -0.4px; }}
    .brand-domain {{ font-size: 11.5px; font-weight: 600; color: var(--ink-3); border-left: 1px solid var(--border-strong); padding-left: 10px; }}
    .hdr-right {{ display: flex; align-items: center; gap: 8px; }}
    .hdr-pill {{
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      font-weight: 600;
      color: var(--ink-2);
      text-decoration: none;
      padding: 7px 12px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface);
      transition: border-color 150ms, color 150ms;
    }}
    .hdr-pill:hover {{ border-color: var(--ink); color: var(--ink); }}

    /* Asymmetric Editorial Bento Hero */
    .bento-hero {{ padding: 24px 0 18px; }}
    .bento-grid {{
      display: grid;
      grid-template-columns: 1.55fr 1fr;
      gap: 16px;
      align-items: stretch;
    }}
    .bento-main {{
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--r-xl);
      padding: 28px 28px 22px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-shadow: var(--shadow-xs);
    }}
    .live-pill {{
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 12px;
      font-weight: 700;
      color: var(--emerald);
      background: var(--emerald-soft);
      padding: 4px 11px;
      border-radius: 999px;
      width: fit-content;
      margin-bottom: 14px;
    }}
    .live-dot {{ width: 7px; height: 7px; border-radius: 50%; background: var(--emerald); }}
    .bento-main h1 {{
      font-size: clamp(26px, 3.4vw, 38px);
      font-weight: 800;
      line-height: 1.14;
      letter-spacing: -0.9px;
      color: var(--ink);
      margin-bottom: 10px;
    }}
    .bento-main h1 span {{ color: var(--accent); }}
    .bento-sub {{ font-size: 14.5px; color: var(--ink-2); max-width: 520px; margin-bottom: 20px; }}

    /* Command-Style Search Input */
    .cmd-search {{
      position: relative;
      display: flex;
      align-items: center;
    }}
    .cmd-search svg {{ position: absolute; left: 15px; color: var(--ink-3); pointer-events: none; }}
    .cmd-search input {{
      width: 100%;
      padding: 13px 68px 13px 44px;
      border: 1.5px solid var(--border);
      border-radius: 12px;
      background: var(--canvas);
      font-size: 14.5px;
      color: var(--ink);
      transition: border-color 150ms, background 150ms, box-shadow 150ms;
    }}
    .cmd-search input:focus {{
      outline: none;
      border-color: var(--ink);
      background: var(--surface);
      box-shadow: 0 0 0 4px rgba(9, 9, 11, 0.06);
    }}
    .kbd-hint {{
      position: absolute;
      right: 12px;
      font-size: 11px;
      font-weight: 700;
      color: var(--ink-3);
      background: var(--surface);
      border: 1px solid var(--border-strong);
      padding: 2px 7px;
      border-radius: 6px;
      pointer-events: none;
    }}

    /* Live Signal Ticker */
    .ticker-wrap {{
      margin-top: 18px;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      overflow: hidden;
      mask-image: linear-gradient(to right, transparent, black 6%, black 94%, transparent);
    }}
    .ticker-track {{
      display: flex;
      gap: 24px;
      width: max-content;
      animation: ticker 34s linear infinite;
    }}
    .ticker-wrap:hover .ticker-track {{ animation-play-state: paused; }}
    @keyframes ticker {{
      from {{ transform: translateX(0); }}
      to {{ transform: translateX(-50%); }}
    }}
    .tk-item {{ font-size: 12.5px; color: var(--ink-2); white-space: nowrap; }}
    .tk-item strong {{ color: var(--accent); font-family: "Be Vietnam Pro", sans-serif; margin-right: 4px; }}
    .tk-item em {{ font-style: normal; color: var(--ink-3); font-family: monospace; font-size: 11.5px; }}

    /* Right Bento Stack */
    .bento-side {{ display: flex; flex-direction: column; gap: 16px; }}
    .bento-pick {{
      flex: 1;
      background: var(--obsidian);
      color: #FFFFFF;
      border-radius: var(--r-xl);
      padding: 22px 24px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      position: relative;
      overflow: hidden;
    }}
    .pick-top {{ display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }}
    .pick-eyebrow {{ font-size: 11px; font-weight: 700; letter-spacing: 0.8px; color: #A1A1AA; }}
    .pick-dot {{ width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }}
    .pick-val {{ font-family: "Be Vietnam Pro", sans-serif; font-size: 38px; font-weight: 800; color: var(--accent); line-height: 1; letter-spacing: -1px; }}
    .pick-shop {{ font-size: 13px; font-weight: 700; color: #E4E4E7; margin-top: 8px; }}
    .pick-title {{ font-size: 13.5px; color: #A1A1AA; margin: 4px 0 16px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }}
    .pick-cta {{
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      background: var(--accent);
      color: #FFFFFF;
      border: none;
      text-decoration: none;
      font-family: "Be Vietnam Pro", sans-serif;
      font-size: 13.5px;
      font-weight: 700;
      padding: 11px 14px;
      border-radius: 10px;
      transition: background 150ms;
    }}
    .pick-cta:hover {{ background: var(--accent-hover); }}

    .bento-clock {{
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--r-xl);
      padding: 16px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      box-shadow: var(--shadow-xs);
    }}
    .clk-lbl {{ font-size: 11.5px; font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: 0.4px; }}
    .clk-next {{ font-family: "Be Vietnam Pro", sans-serif; font-size: 14px; font-weight: 800; color: var(--ink); margin-top: 2px; }}
    .clk-digits {{
      display: flex;
      align-items: center;
      gap: 5px;
      font-family: "Be Vietnam Pro", monospace;
      font-size: 20px;
      font-weight: 800;
      color: var(--ink);
    }}
    .clk-box {{ background: var(--surface-muted); padding: 6px 9px; border-radius: 8px; min-width: 40px; text-align: center; }}

    /* Sticky Filter & View Toolbar */
    .toolbar {{
      margin: 10px 0 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }}
    .seg-tabs {{ display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }}
    .seg-btn {{
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink-2);
      padding: 8px 14px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 600;
      transition: all 150ms;
    }}
    .seg-btn:hover {{ border-color: var(--ink); color: var(--ink); }}
    .seg-btn.active {{ background: var(--obsidian); border-color: var(--obsidian); color: #FFFFFF; }}
    .seg-btn .cnt {{ font-size: 11.5px; opacity: 0.72; margin-left: 4px; }}

    .tb-right {{ display: flex; align-items: center; gap: 8px; }}
    .sort-sel {{
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      font-size: 13px;
      font-weight: 600;
      padding: 8px 12px;
      border-radius: 10px;
    }}
    .view-toggle {{
      display: inline-flex;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 3px;
    }}
    .vt-btn {{
      border: none;
      background: transparent;
      color: var(--ink-3);
      width: 32px;
      height: 30px;
      border-radius: 7px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }}
    .vt-btn.active {{ background: var(--obsidian); color: #FFFFFF; }}

    /* Deal Grid (Card View & Compact List View) */
    .d-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px;
      padding-bottom: 56px;
    }}
    .d-grid.list-mode {{
      grid-template-columns: 1fr;
      gap: 10px;
    }}
    .d-card {{
      display: flex;
      gap: 16px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--r-lg);
      padding: 16px;
      cursor: pointer;
      transition: transform 220ms var(--spring), box-shadow 220ms var(--spring), border-color 150ms;
    }}
    .d-card:hover {{
      transform: translateY(-2px);
      box-shadow: var(--shadow-md);
      border-color: var(--border-strong);
    }}
    .d-left {{
      width: 82px;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }}
    .d-logo {{
      width: 60px;
      height: 60px;
      border-radius: 13px;
      object-fit: cover;
      border: 1px solid var(--border);
      background: var(--canvas);
    }}
    .d-logo.fb {{ display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 800; color: var(--ink-2); }}
    .d-metric {{
      width: 100%;
      text-align: center;
      font-family: "Be Vietnam Pro", sans-serif;
      font-size: 13.5px;
      font-weight: 800;
      padding: 4px 6px;
      border-radius: 7px;
    }}
    .d-metric.shopee {{ background: var(--accent-soft); color: var(--accent); }}
    .d-metric.tiki {{ background: var(--tiki-soft); color: var(--tiki); }}

    .d-mid {{ flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }}
    .d-meta {{ display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }}
    .b-plat {{ font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 5px; }}
    .b-plat.shopee {{ background: var(--accent-soft); color: var(--accent); }}
    .b-plat.tiki {{ background: var(--tiki-soft); color: var(--tiki); }}
    .b-mall {{ font-size: 10.5px; font-weight: 700; background: var(--obsidian); color: #FFFFFF; padding: 2px 7px; border-radius: 5px; }}
    .d-shop {{ font-size: 12px; font-weight: 600; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 210px; }}
    .d-title {{
      font-size: 15px;
      font-weight: 700;
      line-height: 1.38;
      color: var(--ink);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }}
    .d-cond {{ font-size: 12px; font-weight: 500; color: var(--ink-3); margin-bottom: 4px; }}
    .d-foot {{ margin-top: auto; display: flex; align-items: center; gap: 7px; }}
    .btn-code {{
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      background: var(--canvas);
      border: 1px dashed var(--border-strong);
      border-radius: 9px;
      padding: 7px 10px;
      transition: all 150ms;
    }}
    .btn-code:hover {{ border-color: var(--accent); background: var(--accent-soft); }}
    .btn-code.copied {{ background: var(--emerald-soft); border-color: var(--emerald); }}
    .c-val {{ font-family: "Be Vietnam Pro", monospace; font-size: 13px; font-weight: 800; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }}
    .btn-code.copied .c-val {{ color: var(--emerald); }}
    .c-act {{ font-size: 11px; font-weight: 700; color: var(--ink-3); flex-shrink: 0; }}
    .btn-code.copied .c-act {{ color: var(--emerald); }}
    .no-code {{ flex: 1; font-size: 12px; color: var(--ink-3); font-weight: 600; }}
    .btn-go-sm {{
      flex-shrink: 0;
      background: var(--obsidian);
      color: #FFFFFF;
      border: none;
      border-radius: 9px;
      padding: 8px 13px;
      font-size: 12.5px;
      font-weight: 700;
      transition: background 150ms;
    }}
    .btn-go-sm:hover {{ background: var(--accent); }}
    .btn-save {{
      width: 34px;
      height: 34px;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink-3);
      transition: all 150ms;
    }}
    .btn-save:hover {{ border-color: var(--ink); color: var(--ink); }}
    .btn-save.saved {{ border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }}
    .btn-save.saved svg {{ fill: var(--accent); }}

    /* Compact List Mode Overrides */
    .d-grid.list-mode .d-card {{ align-items: center; padding: 12px 16px; }}
    .d-grid.list-mode .d-left {{ width: auto; flex-direction: row; gap: 10px; }}
    .d-grid.list-mode .d-logo {{ width: 42px; height: 42px; border-radius: 10px; }}
    .d-grid.list-mode .d-metric {{ width: 68px; }}
    .d-grid.list-mode .d-mid {{ flex-direction: row; align-items: center; gap: 16px; }}
    .d-grid.list-mode .d-title {{ -webkit-line-clamp: 1; flex: 1; font-size: 14px; }}
    .d-grid.list-mode .d-meta {{ width: 190px; flex-shrink: 0; }}
    .d-grid.list-mode .d-cond {{ display: none; }}
    .d-grid.list-mode .d-foot {{ margin-top: 0; width: 290px; flex-shrink: 0; }}

    /* Slide-over Quick-View Drawer */
    .drawer-backdrop {{
      position: fixed;
      inset: 0;
      background: rgba(9, 9, 11, 0.45);
      backdrop-filter: blur(4px);
      z-index: 80;
      opacity: 0;
      pointer-events: none;
      transition: opacity 220ms ease;
    }}
    .drawer-backdrop.open {{ opacity: 1; pointer-events: auto; }}
    .drawer {{
      position: fixed;
      top: 0;
      right: 0;
      height: 100vh;
      width: min(440px, 100vw);
      background: var(--surface);
      z-index: 90;
      transform: translateX(100%);
      transition: transform 300ms var(--spring);
      display: flex;
      flex-direction: column;
      box-shadow: -16px 0 40px rgba(9, 9, 11, 0.14);
    }}
    .drawer.open {{ transform: translateX(0); }}
    .dr-head {{ padding: 18px 20px; border-bottom: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; }}
    .dr-head strong {{ font-family: "Be Vietnam Pro", sans-serif; font-size: 15px; }}
    .dr-close {{ width: 32px; height: 32px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--ink); font-size: 18px; line-height: 1; }}
    .dr-body {{ padding: 22px 20px; overflow-y: auto; flex: 1; display: flex; flex-direction: column; gap: 16px; }}
    .dr-hero {{ background: var(--obsidian); color: #FFFFFF; border-radius: 16px; padding: 20px; display: flex; align-items: center; gap: 14px; }}
    .dr-hero img {{ width: 58px; height: 58px; border-radius: 12px; object-fit: cover; background: #FFFFFF; }}
    .dr-val {{ font-family: "Be Vietnam Pro", sans-serif; font-size: 28px; font-weight: 800; color: var(--accent); line-height: 1.1; }}
    .dr-shop {{ font-size: 13px; color: #D4D4D8; font-weight: 600; }}
    .dr-title {{ font-size: 17px; font-weight: 700; line-height: 1.45; }}
    .dr-cond {{ font-size: 13px; color: var(--ink-2); background: var(--surface-muted); padding: 10px 12px; border-radius: 10px; }}
    .dr-codebox {{ display: flex; align-items: center; justify-content: space-between; background: var(--canvas); border: 1.5px dashed var(--accent); border-radius: 12px; padding: 12px 14px; }}
    .dr-codebox code {{ font-family: "Be Vietnam Pro", monospace; font-size: 20px; font-weight: 800; color: var(--accent); }}
    .dr-cta {{ width: 100%; background: var(--accent); color: #FFFFFF; border: none; border-radius: 12px; padding: 14px; font-family: "Be Vietnam Pro", sans-serif; font-size: 15px; font-weight: 700; }}
    .dr-cta:hover {{ background: var(--accent-hover); }}
    .dr-share {{ display: flex; gap: 8px; }}
    .dr-share a, .dr-share button {{ flex: 1; text-align: center; text-decoration: none; border: 1px solid var(--border); background: var(--surface); color: var(--ink-2); font-size: 13px; font-weight: 600; padding: 9px; border-radius: 10px; }}

    .empty {{
      display: none;
      text-align: center;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--r-lg);
      padding: 44px 20px;
      margin-bottom: 52px;
    }}
    .empty h3 {{ font-size: 16px; margin-bottom: 6px; }}
    .empty p {{ font-size: 13.5px; color: var(--ink-3); margin-bottom: 14px; }}
    .btn-reset {{ background: var(--obsidian); color: #FFFFFF; border: none; border-radius: 999px; padding: 9px 18px; font-size: 13px; font-weight: 700; }}

    footer {{ border-top: 1px solid var(--border); background: var(--surface); padding: 26px 20px; text-align: center; font-size: 13px; color: var(--ink-3); }}
    footer strong {{ color: var(--ink); }}

    .toast {{
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%) translateY(14px);
      background: var(--obsidian);
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 600;
      padding: 10px 18px;
      border-radius: 999px;
      opacity: 0;
      pointer-events: none;
      transition: opacity 180ms, transform 180ms;
      z-index: 100;
    }}
    .toast.show {{ opacity: 1; transform: translateX(-50%) translateY(0); }}

    @media (max-width: 960px) {{
      .bento-grid {{ grid-template-columns: 1fr; }}
      .d-grid {{ grid-template-columns: 1fr; }}
      .d-grid.list-mode .d-mid {{ flex-direction: column; align-items: stretch; gap: 6px; }}
      .d-grid.list-mode .d-meta, .d-grid.list-mode .d-foot {{ width: auto; }}
    }}
    @media (max-width: 560px) {{
      .brand-domain, .hdr-pill span, .kbd-hint, .view-toggle {{ display: none; }}
      .bento-main {{ padding: 20px 18px; }}
      .d-card {{ padding: 13px; gap: 12px; }}
      .d-left {{ width: 68px; }}
      .d-logo {{ width: 52px; height: 52px; }}
    }}
  </style>
</head>
<body>
  <header class="hdr">
    <div class="wrap hdr-in">
      <a class="brand" href="/">
        <img src="/assets/avatar.jpg" alt="Rada Deal" />
        <span class="brand-title">RADA DEAL</span>
        <span class="brand-domain">radadeal.pages.dev</span>
      </a>
      <div class="hdr-right">
        <a class="hdr-pill" href="https://www.facebook.com/radadealvn/" target="_blank" rel="noopener">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="#1877F2"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>
          <span>Facebook</span>
        </a>
        <a class="hdr-pill" href="https://www.instagram.com/radadealvn/" target="_blank" rel="noopener">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#E1306C" stroke-width="2.2"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
          <span>Instagram</span>
        </a>
      </div>
    </div>
  </header>

  <section class="bento-hero">
    <div class="wrap bento-grid">
      <div class="bento-main">
        <div>
          <span class="live-pill"><span class="live-dot"></span> Radar đang hoạt động · {total} mã đã lọc sạch</span>
          <h1>Săn deal <span>giá thật</span>,<br />không tốn thời gian lọc rác.</h1>
          <p class="bento-sub">Tự động gom mã giảm giá Shopee &amp; Tiki chính hãng 24/7. Bấm vào bất kỳ thẻ nào để xem nhanh hoặc copy mã trong 1 chạm.</p>
          <div class="cmd-search">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input id="searchInput" type="search" placeholder="Tìm shop, mã giảm giá, từ khóa..." oninput="applyFilters()" aria-label="Tìm kiếm mã giảm giá" />
            <span class="kbd-hint">⌘ K</span>
          </div>
        </div>
        <div class="ticker-wrap" aria-label="Deal mới nhất">
          <div class="ticker-track">{ticker_items}{ticker_items}</div>
        </div>
      </div>

      <div class="bento-side">
        {best_card_html}
        <div class="bento-clock">
          <div>
            <div class="clk-lbl">Khung giờ tung mã kế tiếp</div>
            <div class="clk-next" id="nextSlotLabel">Khung --:00</div>
          </div>
          <div class="clk-digits nums">
            <span class="clk-box" id="cdH">00</span>:<span class="clk-box" id="cdM">00</span>:<span class="clk-box" id="cdS">00</span>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="wrap">
    <div class="toolbar">
      <div class="seg-tabs">
        <button type="button" class="seg-btn active" onclick="setFilter('all', this)">Tất cả <span class="cnt">{total}</span></button>
        <button type="button" class="seg-btn" onclick="setFilter('shopee', this)">Shopee <span class="cnt">{shopee_count}</span></button>
        <button type="button" class="seg-btn" onclick="setFilter('tikivn', this)">Tiki <span class="cnt">{tiki_count}</span></button>
        <button type="button" class="seg-btn" onclick="setFilter('official', this)">Official Store <span class="cnt">{official_count}</span></button>
        <button type="button" class="seg-btn" onclick="setFilter('saved', this)">Đã lưu <span class="cnt" id="savedCnt">0</span></button>
      </div>
      <div class="tb-right">
        <select class="sort-sel" id="sortSelect" onchange="applySort()" aria-label="Sắp xếp">
          <option value="default">Mới cập nhật</option>
          <option value="discount">Giảm sâu nhất</option>
          <option value="expiry">Sắp hết hạn</option>
        </select>
        <div class="view-toggle" aria-label="Chế độ hiển thị">
          <button type="button" class="vt-btn active" id="btnGrid" onclick="setView('grid')" title="Dạng lưới">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
          </button>
          <button type="button" class="vt-btn" id="btnList" onclick="setView('list')" title="Danh sách gọn">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
          </button>
        </div>
      </div>
    </div>

    <main class="d-grid" id="dealGrid">{cards_html}</main>

    <div class="empty" id="emptyState">
      <h3>Không có deal phù hợp</h3>
      <p>Thử xóa từ khóa hoặc chuyển lại sang mục Tất cả để xem toàn bộ mã đang mở hôm nay.</p>
      <button type="button" class="btn-reset" onclick="resetAll()">Xem tất cả {total} deal</button>
    </div>
  </section>

  <!-- Quick-View Slide-over Drawer -->
  <div class="drawer-backdrop" id="drBg" onclick="closeDrawer()"></div>
  <aside class="drawer" id="drawer" aria-label="Chi tiết deal">
    <div class="dr-head">
      <strong>Chi tiết ưu đãi</strong>
      <button type="button" class="dr-close" onclick="closeDrawer()" aria-label="Đóng">×</button>
    </div>
    <div class="dr-body" id="drBody"></div>
  </aside>

  <footer>
    <strong>Rada Deal</strong> (radadeal.pages.dev) — Trạm radar tự động săn deal &amp; mã giảm giá chính hãng.
  </footer>

  <div class="toast" id="toast" role="status" aria-live="polite">Đã copy!</div>

  <script>
    const DEALS = {drawer_json};
    let activeFilter = 'all';
    let savedSlugs = new Set(JSON.parse(localStorage.getItem('radadeal_saved') || '[]'));

    function syncSavedUI() {{
      document.getElementById('savedCnt').textContent = savedSlugs.size;
      document.querySelectorAll('.btn-save').forEach(b => {{
        b.classList.toggle('saved', savedSlugs.has(b.dataset.save));
      }});
    }}

    function toggleSave(slug, btn) {{
      if (savedSlugs.has(slug)) {{
        savedSlugs.delete(slug);
        showToast('Đã bỏ lưu deal');
      }} else {{
        savedSlugs.add(slug);
        showToast('Đã lưu vào mục Đã lưu');
      }}
      localStorage.setItem('radadeal_saved', JSON.stringify([...savedSlugs]));
      syncSavedUI();
      if (activeFilter === 'saved') applyFilters();
    }}

    function showToast(m) {{
      const t = document.getElementById('toast');
      t.textContent = m;
      t.classList.add('show');
      setTimeout(() => t.classList.remove('show'), 1900);
    }}

    function setFilter(mode, btn) {{
      activeFilter = mode;
      document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyFilters();
    }}

    function setView(mode) {{
      const grid = document.getElementById('dealGrid');
      grid.classList.toggle('list-mode', mode === 'list');
      document.getElementById('btnGrid').classList.toggle('active', mode === 'grid');
      document.getElementById('btnList').classList.toggle('active', mode === 'list');
    }}

    function resetAll() {{
      document.getElementById('searchInput').value = '';
      activeFilter = 'all';
      document.querySelectorAll('.seg-btn').forEach((b, i) => b.classList.toggle('active', i === 0));
      applyFilters();
    }}

    function applyFilters() {{
      const q = document.getElementById('searchInput').value.trim().toLowerCase();
      const cards = document.querySelectorAll('.d-card');
      let visible = 0;
      cards.forEach(c => {{
        let ok = true;
        if (activeFilter === 'shopee') ok = c.dataset.merchant === 'shopee';
        else if (activeFilter === 'tikivn') ok = c.dataset.merchant === 'tikivn';
        else if (activeFilter === 'official') ok = c.dataset.official === '1';
        else if (activeFilter === 'saved') ok = savedSlugs.has(c.dataset.slug);
        const matchQ = !q || c.dataset.search.includes(q);
        const show = ok && matchQ;
        c.style.display = show ? 'flex' : 'none';
        if (show) visible++;
      }});
      document.getElementById('emptyState').style.display = visible === 0 ? 'block' : 'none';
    }}

    function applySort() {{
      const mode = document.getElementById('sortSelect').value;
      const grid = document.getElementById('dealGrid');
      const cards = Array.from(grid.querySelectorAll('.d-card'));
      cards.sort((a, b) => {{
        if (mode === 'discount') return Number(b.dataset.score) - Number(a.dataset.score);
        if (mode === 'expiry') return (a.dataset.exp || '').localeCompare(b.dataset.exp || '');
        return Number(a.dataset.order) - Number(b.dataset.order);
      }});
      cards.forEach(c => grid.appendChild(c));
    }}

    function copyCode(btn, code) {{
      navigator.clipboard.writeText(code).then(() => {{
        btn.classList.add('copied');
        const lbl = btn.querySelector('.c-act');
        if (lbl) lbl.textContent = 'Đã copy';
        showToast('Đã copy mã ' + code);
        setTimeout(() => {{
          btn.classList.remove('copied');
          if (lbl) lbl.textContent = 'Copy';
        }}, 1600);
      }});
    }}

    function copyAndOpen(code, url) {{
      if (code && navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {{}});
      showToast(code ? 'Đã copy mã ' + code + ' — Đang mở sàn...' : 'Đang mở sàn...');
      setTimeout(() => window.open(url, '_blank', 'noopener'), 260);
    }}

    function openDrawer(idx) {{
      const d = DEALS[idx];
      if (!d) return;
      const img = d.img ? `<img src="${{d.img}}" alt="" />` : '';
      const codeHtml = d.code
        ? `<div class="dr-codebox"><code>${{d.code}}</code><button type="button" class="btn-go-sm" onclick="navigator.clipboard.writeText('${{d.code}}').then(() => showToast('Đã copy mã ${{d.code}}'))">Copy mã</button></div>`
        : '';
      document.getElementById('drBody').innerHTML = `
        <div class="dr-hero">
          ${{img}}
          <div>
            <div class="dr-val nums">${{d.val}}</div>
            <div class="dr-shop">${{d.platform}} · ${{d.shop}}</div>
          </div>
        </div>
        <div class="dr-title">${{d.title}}</div>
        <div class="dr-cond">${{d.cond}}</div>
        ${{codeHtml}}
        <button type="button" class="dr-cta" onclick="copyAndOpen('${{d.code}}', '${{d.aff}}')">${{d.code ? 'Copy mã & Mở ' + d.platform + ' ngay →' : 'Mở ' + d.platform + ' ngay →'}}</button>
        <div class="dr-share">
          <a href="/d/${{d.slug}}/">Mở trang riêng</a>
          <button type="button" onclick="navigator.clipboard.writeText('${{d.share}}').then(() => showToast('Đã copy link radadeal.pages.dev!'))">Copy link chia sẻ</button>
        </div>
      `;
      document.getElementById('drBg').classList.add('open');
      document.getElementById('drawer').classList.add('open');
    }}

    function closeDrawer() {{
      document.getElementById('drBg').classList.remove('open');
      document.getElementById('drawer').classList.remove('open');
    }}

    // Keyboard shortcuts: Cmd/Ctrl+K or '/' focuses search, Escape closes drawer
    document.addEventListener('keydown', e => {{
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {{
        e.preventDefault();
        document.getElementById('searchInput').focus();
      }} else if (e.key === 'Escape') {{
        closeDrawer();
      }}
    }});

    function updateCountdown() {{
      const slots = [0, 9, 12, 15, 18, 20];
      const now = new Date();
      let target = new Date(now);
      let nextH = slots.find(h => h > now.getHours());
      if (nextH === undefined) {{ nextH = 0; target.setDate(target.getDate() + 1); }}
      target.setHours(nextH, 0, 0, 0);
      const diff = Math.max(0, Math.floor((target - now) / 1000));
      document.getElementById('cdH').textContent = String(Math.floor(diff / 3600)).padStart(2, '0');
      document.getElementById('cdM').textContent = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
      document.getElementById('cdS').textContent = String(diff % 60).padStart(2, '0');
      document.getElementById('nextSlotLabel').textContent = `Khung ${{nextH}}:00 hôm nay`;
    }}

    syncSavedUI();
    updateCountdown();
    setInterval(updateCountdown, 1000);
  </script>
</body>
</html>"##
    )
}
