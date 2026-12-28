use js_sys::{Date, decode_uri_component};
use wasm_bindgen::prelude::*;
use web_sys::Url;

use crate::pdf::{Captures, LIFETIME_MS, Pdf, filename, iso_signed_stamp};

const PORTAL: &str = "https://elearning.paruluniversity.ac.in";
const API: &str = "https://api.paruluniversity.ac.in";
const CLOUD: &str = "https://storage.googleapis.com";

#[wasm_bindgen]
pub enum Source {
    Portal,
    Other,
    CheckTab,
}

#[wasm_bindgen]
pub fn is_portal_url(value: &str) -> bool {
    matches!(value, PORTAL | API)
        || Url::new(value).is_ok_and(|url| matches!(url.origin().as_str(), PORTAL | API))
}

#[wasm_bindgen]
pub fn response_source(
    main_frame: bool,
    url: &str,
    document_url: Option<String>,
    initiator: Option<String>,
    origin_url: Option<String>,
) -> Source {
    if main_frame && is_portal_url(url) {
        return Source::Portal;
    }

    let sources = [document_url, initiator, origin_url];
    if sources.iter().flatten().any(|value| is_portal_url(value)) {
        Source::Portal
    } else if sources
        .iter()
        .flatten()
        .any(|value| !value.is_empty() && value != "null")
    {
        Source::Other
    } else {
        Source::CheckTab
    }
}

#[wasm_bindgen]
pub struct Capture(Pdf);

#[wasm_bindgen]
pub fn pdf_from_response(raw_url: &str, status: u16, mime: &str, now: f64) -> Option<Capture> {
    if !(200..300).contains(&status)
        || !matches!(mime, "application/pdf" | "application/octet-stream")
    {
        return None;
    }

    let url = Url::new(raw_url).ok()?;
    let origin = url.origin();
    if !matches!(origin.as_str(), PORTAL | API | CLOUD) {
        return None;
    }

    let path = url.pathname();
    let signed_params = (origin == CLOUD)
        .then(|| url.search_params())
        .filter(|params| params.has("X-Goog-Signature"));
    let has_pdf_extension = path
        .as_bytes()
        .last_chunk()
        .is_some_and(|suffix: &[u8; 4]| suffix.eq_ignore_ascii_case(b".pdf"));
    if mime != "application/pdf" && !(signed_params.is_some() && has_pdf_extension) {
        return None;
    }

    let signed_expiry = || {
        let params = signed_params.as_ref()?;
        let stamp = iso_signed_stamp(&params.get("X-Goog-Date")?)?;
        let expires = params.get("X-Goog-Expires")?;
        if expires.is_empty() || !expires.bytes().all(|byte| byte.is_ascii_digit()) {
            return None;
        }
        let issued_at = Date::parse(&stamp);
        issued_at
            .is_finite()
            .then(|| issued_at + expires.parse::<f64>().unwrap_or(f64::INFINITY) * 1000.0)
    };

    let expires_at = (now + LIFETIME_MS).min(signed_expiry().unwrap_or(f64::INFINITY));
    if expires_at <= now {
        return None;
    }

    let segment = path.rsplit('/').next().unwrap_or_default();
    let decoded = decode_uri_component(segment)
        .ok()
        .and_then(|value| value.as_string());
    Some(Capture(Pdf {
        id: origin + &path,
        filename: filename(decoded.as_deref().unwrap_or(segment)),
        url: raw_url.into(),
        expires_at,
    }))
}

#[wasm_bindgen]
pub struct CaptureList {
    captures: Captures,
    summaries: Option<JsValue>,
}

#[wasm_bindgen]
impl CaptureList {
    #[wasm_bindgen(constructor)]
    pub fn new(snapshot: JsValue) -> Result<CaptureList, JsValue> {
        Ok(Self {
            captures: Captures {
                pdfs: serde_wasm_bindgen::from_value(snapshot)?,
            },
            summaries: None,
        })
    }

    pub fn record(&mut self, capture: Capture) -> bool {
        let changed = self.captures.record(capture.0);
        if changed {
            self.summaries = None;
        }
        changed
    }

    pub fn prune(&mut self, now: f64) -> bool {
        let changed = self.captures.prune(now);
        if changed {
            self.summaries = None;
        }
        changed
    }

    pub fn snapshot(&self) -> Result<JsValue, JsValue> {
        Ok(serde_wasm_bindgen::to_value(&self.captures.pdfs)?)
    }

    pub fn summaries(&mut self) -> Result<JsValue, JsValue> {
        if let Some(summaries) = &self.summaries {
            return Ok(summaries.clone());
        }
        let summaries = serde_wasm_bindgen::to_value(&self.captures.summaries())?;
        self.summaries = Some(summaries.clone());
        Ok(summaries)
    }

    pub fn download(&self, id: &str) -> Result<JsValue, JsValue> {
        let pdf = self.captures.pdfs.iter().find(|pdf| pdf.id == id);
        Ok(serde_wasm_bindgen::to_value(&pdf)?)
    }
}
