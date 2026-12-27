//! Durable classroom storage for V-Class.
//!
//! The teaching logic lives in the TypeScript engine; this crate owns what survives a crash: the
//! teacher's saved classes, an append-only log of every snapshot written, a hash chain over that log,
//! and an audit trail. It never interprets board content — it stores the snapshot the app produced,
//! refuses snapshots that are not JSON, and can prove later that nothing was edited underneath it.

pub mod protocol;
pub mod store;

pub use store::{SavedSession, SessionSummary, Store, StoreError, VerifyReport};
