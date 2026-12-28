#[cfg(target_arch = "wasm32")]
pub const LIFETIME_MS: f64 = 55.0 * 60_000.0;

#[cfg_attr(target_arch = "wasm32", derive(serde::Deserialize, serde::Serialize))]
#[cfg_attr(target_arch = "wasm32", serde(rename_all = "camelCase"))]
pub struct Pdf {
    pub id: String,
    pub url: String,
    pub filename: String,
    pub expires_at: f64,
}

#[cfg_attr(target_arch = "wasm32", derive(serde::Serialize))]
#[cfg_attr(target_arch = "wasm32", serde(rename_all = "camelCase"))]
pub struct Summary<'a> {
    pub id: &'a str,
    pub filename: &'a str,
    pub expires_at: f64,
}

#[derive(Default)]
pub struct Captures {
    pub pdfs: Vec<Pdf>,
}

impl Captures {
    pub fn prune(&mut self, now: f64) -> bool {
        let count = self.pdfs.len();
        self.pdfs.retain(|pdf| pdf.expires_at > now);
        self.pdfs.len() != count
    }

    pub fn record(&mut self, pdf: Pdf) -> bool {
        if let Some(existing) = self.pdfs.iter_mut().find(|entry| entry.id == pdf.id) {
            if existing.url == pdf.url {
                return false;
            }
            *existing = pdf;
        } else {
            self.pdfs.push(pdf);
        }
        true
    }

    pub fn summaries(&self) -> Vec<Summary<'_>> {
        self.pdfs
            .iter()
            .map(|pdf| Summary {
                id: &pdf.id,
                filename: &pdf.filename,
                expires_at: pdf.expires_at,
            })
            .collect()
    }
}

pub fn filename(decoded_segment: &str) -> String {
    let without_prefix = decoded_segment
        .get(..37)
        .filter(|prefix| {
            prefix.bytes().enumerate().all(|(index, byte)| {
                if matches!(index, 8 | 13 | 18 | 23 | 36) {
                    byte == b'-'
                } else {
                    byte.is_ascii_hexdigit()
                }
            })
        })
        .map_or(decoded_segment, |_| &decoded_segment[37..]);

    let stem = without_prefix
        .get(..without_prefix.len().saturating_sub(4))
        .filter(|&stem| without_prefix[stem.len()..].eq_ignore_ascii_case(".pdf"))
        .unwrap_or(without_prefix)
        .replace(
            |character: char| {
                matches!(
                    character,
                    '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*'
                ) || character.is_ascii_control()
            },
            "_",
        );
    let stem = stem.trim_matches(|character: char| character == '.' || character.is_whitespace());
    let first_part = stem
        .split('.')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase();
    let reserved = matches!(first_part.as_str(), "con" | "prn" | "aux" | "nul")
        || matches!(
            first_part.as_bytes(),
            [b'c', b'o', b'm', b'1'..=b'9'] | [b'l', b'p', b't', b'1'..=b'9']
        );

    if stem.is_empty() {
        return "document.pdf".into();
    }

    let mut name = String::new();
    if reserved {
        name.push('_');
    }
    name.extend(stem.chars().take(116 - usize::from(reserved)));
    name.push_str(".pdf");
    name
}

pub fn iso_signed_stamp(stamp: &str) -> Option<String> {
    let bytes = stamp.as_bytes();
    if bytes.len() != 16
        || bytes[8] != b'T'
        || bytes[15] != b'Z'
        || !bytes[..8]
            .iter()
            .chain(&bytes[9..15])
            .all(u8::is_ascii_digit)
    {
        return None;
    }
    Some(format!(
        "{}-{}-{}T{}:{}:{}Z",
        &stamp[..4],
        &stamp[4..6],
        &stamp[6..8],
        &stamp[9..11],
        &stamp[11..13],
        &stamp[13..15]
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_pdf_filenames_and_preserves_unicode() {
        assert_eq!(
            filename("12345678-1234-1234-1234-123456789abc-Week 2.PDF"),
            "Week 2.pdf"
        );
        assert_eq!(filename("CON"), "_CON.pdf");
        assert_eq!(filename("../日本語 <>.pdf"), "_日本語 __.pdf");
        assert_eq!(filename(""), "document.pdf");
        assert_eq!(filename(&"💡".repeat(150)).chars().count(), 120);
    }

    #[test]
    fn converts_only_google_timestamp_shape() {
        assert_eq!(
            iso_signed_stamp("20260101T010203Z").as_deref(),
            Some("2026-01-01T01:02:03Z")
        );
        assert_eq!(iso_signed_stamp("20260101t010203Z"), None);
        assert_eq!(iso_signed_stamp("20260101T010203é"), None);
    }

    #[test]
    fn renews_links_in_place_and_prunes_expired_entries() {
        let mut captures = Captures::default();
        let pdf = |url: &str, expires_at| Pdf {
            id: "file".into(),
            url: url.into(),
            filename: "file.pdf".into(),
            expires_at,
        };
        assert!(captures.record(pdf("first", 100.0)));
        assert!(!captures.record(pdf("first", 110.0)));
        assert!(captures.record(pdf("second", 150.0)));
        assert!(!captures.prune(149.0));
        let summaries = captures.summaries();
        assert_eq!(summaries[0].id, "file");
        assert_eq!(summaries[0].filename, "file.pdf");
        assert_eq!(summaries[0].expires_at, 150.0);
        assert!(captures.prune(150.0));
        assert!(captures.pdfs.is_empty());
    }
}
