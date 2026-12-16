use anyhow::{Context, Result};
use chrono::Utc;
use rusqlite::{Connection, params};

use crate::accesstrade::CouponDeal;

pub struct DealStorage {
    conn: Connection,
}

impl DealStorage {
    pub fn open(path: &str) -> Result<Self> {
        let conn = Connection::open(path).context("Failed to open SQLite database")?;
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS seen_deals (
                id TEXT PRIMARY KEY,
                merchant TEXT NOT NULL,
                title TEXT NOT NULL,
                coupon_code TEXT,
                aff_link TEXT NOT NULL,
                first_seen_at TEXT NOT NULL
            );",
        )
        .context("Failed to initialize database schema")?;
        Ok(Self { conn })
    }

    /// Returns true if the deal is NEW (not seen before) and records it.
    pub fn record_if_new(&self, deal: &CouponDeal) -> Result<bool> {
        let now = Utc::now().to_rfc3339();
        let inserted = self
            .conn
            .execute(
                "INSERT OR IGNORE INTO seen_deals (id, merchant, title, coupon_code, aff_link, first_seen_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![
                    deal.id,
                    deal.merchant,
                    deal.title,
                    deal.coupon_code,
                    deal.aff_link,
                    now
                ],
            )
            .context("Failed to insert deal into SQLite")?;
        Ok(inserted > 0)
    }

    pub fn total_seen(&self) -> Result<i64> {
        let count: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM seen_deals", [], |row| row.get(0))?;
        Ok(count)
    }
}
