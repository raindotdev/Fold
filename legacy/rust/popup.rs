use std::{cell::RefCell, collections::HashMap, rc::Rc};

use js_sys::{Array, Date, Function, Promise, Reflect};
use serde::{Deserialize, Serialize};
use wasm_bindgen::{JsCast, prelude::*};
use wasm_bindgen_futures::{JsFuture, spawn_local};
use web_sys::{Document, Element, Event, HtmlButtonElement, HtmlElement, HtmlTemplateElement};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Pdf {
    id: String,
    filename: String,
    expires_at: f64,
}

#[derive(Deserialize)]
struct PdfList {
    pdfs: Vec<Pdf>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Request<'a> {
    action: &'static str,
    tab_id: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    id: Option<&'a str>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Action {
    Ready,
    Pending(u64),
    Succeeded,
    Failed,
}

#[derive(PartialEq, Eq)]
struct Display {
    minutes: i64,
    action: Action,
    disabled: bool,
}

struct Row {
    pdf: Pdf,
    element: Element,
    name: HtmlElement,
    meta: Element,
    button: HtmlButtonElement,
    action: Action,
    display: Option<Display>,
}

impl Row {
    fn create(pdf: Pdf, template: &HtmlTemplateElement) -> Result<Self, JsValue> {
        let element: Element = template
            .content()
            .first_element_child()
            .ok_or_else(|| JsValue::from_str("Missing PDF row"))?
            .clone_node_with_deep(true)?
            .dyn_into()?;
        let query = |selector| {
            element
                .query_selector(selector)?
                .ok_or_else(|| JsValue::from_str("Incomplete PDF row"))
        };

        let name: HtmlElement = query(".row-name")?.dyn_into()?;
        let meta = query(".row-meta")?;
        let button: HtmlButtonElement = query("button")?.dyn_into()?;
        button.set_attribute("data-pdf-id", &pdf.id)?;
        let row = Self {
            pdf,
            element,
            name,
            meta,
            button,
            action: Action::Ready,
            display: None,
        };
        row.render_name();
        Ok(row)
    }

    fn render_name(&self) {
        self.name.set_text_content(Some(&self.pdf.filename));
        self.name.set_title(&self.pdf.filename);
    }

    fn update(&mut self, pdf: Pdf) {
        let filename_changed = self.pdf.filename != pdf.filename;
        if self.pdf.expires_at != pdf.expires_at {
            self.action = Action::Ready;
        }
        self.pdf = pdf;
        if filename_changed {
            self.render_name();
            self.display = None;
        }
    }

    fn paint(&mut self, now: f64, can_download: bool, clearing: bool) {
        let minutes = ((self.pdf.expires_at - now) / 60_000.0).ceil() as i64;
        let expired = minutes <= 0;
        let disabled =
            clearing || expired || matches!(self.action, Action::Pending(_) | Action::Succeeded);
        let next = Display {
            minutes,
            action: self.action,
            disabled,
        };
        if self.display.as_ref() == Some(&next) {
            return;
        }

        if self
            .display
            .as_ref()
            .is_none_or(|previous| previous.minutes != minutes || previous.action != self.action)
        {
            let saved = self.action == Action::Succeeded;
            let status = if saved {
                if can_download {
                    "Download started"
                } else {
                    "Opened in Safari"
                }
                .into()
            } else if expired {
                "Link expired. Reopen the PDF.".into()
            } else {
                format!("{minutes} min remaining")
            };
            self.meta.set_text_content(Some(&status));
            let classes = self.meta.class_list();
            let _ = classes.toggle_with_force("saved", saved);
            let _ = classes.toggle_with_force("expired", expired && !saved);
            let _ = classes.toggle_with_force("soon", !saved && (1..=5).contains(&minutes));
        }

        if self.display.as_ref().is_none_or(|previous| {
            previous.action != self.action || (previous.minutes <= 0) != expired
        }) {
            let text = match self.action {
                Action::Ready if can_download => "",
                Action::Ready => "Open",
                Action::Pending(_) => "…",
                Action::Succeeded => "✓",
                Action::Failed if expired => "Expired",
                Action::Failed => "Retry",
            };
            self.button.set_text_content(Some(text));
            let _ = self
                .button
                .class_list()
                .toggle_with_force("download", can_download && self.action == Action::Ready);
            let _ = self
                .button
                .class_list()
                .toggle_with_force("ok", self.action == Action::Succeeded);
            let _ = self
                .button
                .class_list()
                .toggle_with_force("fail", self.action == Action::Failed);
            let verb = match (self.action, can_download) {
                (Action::Succeeded, true) => "Download started for",
                (Action::Succeeded, false) => "Opened",
                (_, true) => "Download",
                (_, false) => "Open",
            };
            let label = format!("{verb} {}", self.pdf.filename);
            let _ = self.button.set_attribute("aria-label", &label);
            self.button.set_title(&label);
        }

        self.button.set_disabled(disabled);
        self.display = Some(next);
    }
}

struct Views {
    captures: Element,
    empty: HtmlElement,
    footer: HtmlElement,
    count: Element,
    status: Element,
    notice: Element,
    open_hint: HtmlElement,
    clear: HtmlButtonElement,
    all: HtmlButtonElement,
    refresh: HtmlButtonElement,
    heading: HtmlElement,
    template: HtmlTemplateElement,
}

impl Views {
    fn load(document: &Document) -> Result<Self, JsValue> {
        let get = |id: &str| {
            document
                .get_element_by_id(id)
                .ok_or_else(|| JsValue::from_str(id))
        };
        Ok(Self {
            captures: get("captures")?,
            empty: get("emptyState")?.dyn_into()?,
            footer: get("footer")?.dyn_into()?,
            count: get("pdfCount")?,
            status: get("statusText")?,
            notice: get("notice")?,
            open_hint: get("openHint")?.dyn_into()?,
            clear: get("clearBtn")?.dyn_into()?,
            all: get("dlAllBtn")?.dyn_into()?,
            refresh: get("refreshBtn")?.dyn_into()?,
            heading: get("listHeading")?.dyn_into()?,
            template: get("rowTemplate")?.dyn_into()?,
        })
    }

    fn announce(&self, message: &str, error: bool) {
        self.notice.set_text_content(Some(message));
        let _ = self.notice.class_list().toggle_with_force("error", error);
    }

    fn set_status(&self, text: &str, live: bool) {
        self.status.set_text_content(Some(text));
        let _ = self.status.class_list().toggle_with_force("live", live);
    }
}

type App = Rc<RefCell<Popup>>;

struct Popup {
    views: Views,
    rows: Vec<Row>,
    send: Function,
    can_download: bool,
    tab: Option<i32>,
    clearing: bool,
    refresh_in_flight: bool,
    refresh_requested: bool,
    refresh_version: u64,
    action_version: u64,
}

impl Popup {
    fn paint_actions(&mut self) {
        let now = Date::now();
        for row in &mut self.rows {
            row.paint(now, self.can_download, self.clearing);
        }
        self.views
            .all
            .set_disabled(self.rows.iter().all(|row| row.button.disabled()));
        self.views.clear.set_disabled(self.clearing);
        self.views.refresh.set_disabled(self.clearing);
    }

    fn render(&mut self, pdfs: Vec<Pdf>) -> Result<(), JsValue> {
        let mut old_rows: HashMap<String, Row> = self
            .rows
            .drain(..)
            .map(|row| (row.pdf.id.clone(), row))
            .collect();
        let mut next_element = self.views.captures.first_element_child();

        for pdf in pdfs {
            let row = match old_rows.remove(&pdf.id) {
                Some(mut row) => {
                    row.update(pdf);
                    row
                }
                None => Row::create(pdf, &self.views.template)?,
            };

            if next_element.as_ref() == Some(&row.element) {
                next_element = row.element.next_element_sibling();
            } else {
                self.views.captures.insert_before(
                    &row.element,
                    next_element.as_ref().map(|element| element.as_ref()),
                )?;
            }
            self.rows.push(row);
        }

        for row in old_rows.into_values() {
            row.element.remove();
        }

        let count = self.rows.len();
        self.views.empty.set_hidden(count != 0);
        self.views.heading.set_hidden(count == 0);
        self.views.footer.set_hidden(count == 0);
        self.views
            .open_hint
            .set_hidden(self.can_download || count == 0);
        self.views.count.set_text_content(Some(&count.to_string()));
        self.views.set_status("Listening", true);
        self.paint_actions();
        Ok(())
    }
}

fn message(send: &Function, request: Request<'_>) -> Result<Promise, JsValue> {
    let argument = serde_wasm_bindgen::to_value(&request)?;
    send.call1(&JsValue::UNDEFINED, &argument)?.dyn_into()
}

fn refresh(app: &App) {
    let (send, tab_id, generation) = {
        let mut popup = app.borrow_mut();
        let Some(tab_id) = popup.tab else { return };
        if popup.clearing {
            return;
        }
        if popup.refresh_in_flight {
            popup.refresh_requested = true;
            return;
        }
        popup.refresh_in_flight = true;
        (popup.send.clone(), tab_id, popup.refresh_version)
    };

    let app = Rc::clone(app);
    spawn_local(async move {
        let result = async {
            let reply = JsFuture::from(message(
                &send,
                Request {
                    action: "getPDFs",
                    tab_id,
                    id: None,
                },
            )?)
            .await?;
            serde_wasm_bindgen::from_value::<PdfList>(reply).map_err(JsValue::from)
        }
        .await;

        let again = {
            let mut popup = app.borrow_mut();
            popup.refresh_in_flight = false;
            if generation == popup.refresh_version {
                let render = result.and_then(|list| popup.render(list.pdfs));
                if render.is_err() {
                    popup.views.set_status("Unavailable", false);
                    popup.views.empty.set_hidden(true);
                    popup
                        .views
                        .announce("Could not load captured PDFs. Refresh to try again.", true);
                }
            }
            std::mem::take(&mut popup.refresh_requested)
        };

        if again {
            refresh(&app);
        }
    });
}

fn confirmed(reply: &JsValue, property: &str) -> bool {
    Reflect::get(reply, &JsValue::from_str(property))
        .ok()
        .and_then(|flag| flag.as_bool())
        == Some(true)
}

fn clear(app: &App) {
    let (send, tab_id) = {
        let mut popup = app.borrow_mut();
        let Some(tab_id) = popup.tab else { return };
        if popup.clearing {
            return;
        }

        popup.clearing = true;
        popup.refresh_version += 1;
        popup.action_version += 1;
        popup.paint_actions();
        (popup.send.clone(), tab_id)
    };

    let app = Rc::clone(app);
    spawn_local(async move {
        let cleared = match message(
            &send,
            Request {
                action: "clearPDFs",
                tab_id,
                id: None,
            },
        ) {
            Ok(promise) => JsFuture::from(promise)
                .await
                .is_ok_and(|reply| confirmed(&reply, "ok")),
            Err(_) => false,
        };

        {
            let mut popup = app.borrow_mut();
            if cleared && popup.render(Vec::new()).is_ok() {
                popup.views.announce("", false);
            } else {
                popup
                    .views
                    .announce("Could not clear captured PDFs. Try again.", true);
            }
            popup.clearing = false;
            popup.paint_actions();
        }

        refresh(&app);
    });
}

fn perform(app: &App, selected: Option<&str>) {
    let (send, tab_id, generation, ids) = {
        let mut popup = app.borrow_mut();
        let Some(tab_id) = popup.tab else { return };
        popup.paint_actions();
        let generation = popup.action_version + 1;
        let ids: Vec<_> = popup
            .rows
            .iter_mut()
            .filter(|row| !row.button.disabled() && selected.is_none_or(|id| row.pdf.id == id))
            .map(|row| {
                row.action = Action::Pending(generation);
                row.pdf.id.clone()
            })
            .collect();
        if ids.is_empty() {
            return;
        }

        popup.action_version = generation;
        popup.views.announce("", false);
        popup.paint_actions();
        (popup.send.clone(), tab_id, generation, ids)
    };

    let app = Rc::clone(app);
    spawn_local(async move {
        let promises = Array::new();
        for id in &ids {
            let request = Request {
                action: "download",
                tab_id,
                id: Some(id),
            };
            let promise = message(&send, request).unwrap_or_else(|error| Promise::reject(&error));
            promises.push(&promise);
        }
        let results = JsFuture::from(Promise::all_settled(&promises))
            .await
            .ok()
            .map(|value| Array::from(&value));

        let mut popup = app.borrow_mut();
        let mut completed = 0;
        let mut failed = 0;
        for (index, id) in ids.iter().enumerate() {
            let Some(row) = popup
                .rows
                .iter_mut()
                .find(|row| row.pdf.id == *id && row.action == Action::Pending(generation))
            else {
                continue;
            };
            let result = results.as_ref().map(|values| values.get(index as u32));
            let succeeded = result
                .and_then(|result| Reflect::get(&result, &JsValue::from_str("value")).ok())
                .is_some_and(|reply| confirmed(&reply, "success"));
            row.action = if succeeded {
                Action::Succeeded
            } else {
                Action::Failed
            };
            completed += 1;
            failed += usize::from(!succeeded);
        }
        popup.paint_actions();

        if completed == 0 || generation != popup.action_version {
            return;
        }
        if failed != 0 {
            let verb = if popup.can_download {
                "downloaded"
            } else {
                "opened"
            };
            popup.views.announce(
                &format!("{failed} could not be {verb}. Reopen the affected PDFs on the portal and retry."),
                true,
            );
        } else {
            let status = if popup.can_download {
                "Download started."
            } else {
                "Opened in Safari. Save from the PDF viewer."
            };
            popup.views.announce(status, false);
        }
    });
}

fn click(target: &Element, handler: impl FnMut(Event) + 'static) -> Result<(), JsValue> {
    let callback = Closure::<dyn FnMut(Event)>::new(handler).into_js_value();
    target.add_event_listener_with_callback("click", callback.unchecked_ref())
}

#[wasm_bindgen]
pub fn start_popup(
    can_download: bool,
    send: Function,
    active_tab: Function,
    subscribe: Function,
) -> Result<(), JsValue> {
    let window = web_sys::window().ok_or_else(|| JsValue::from_str("Missing popup window"))?;
    let views = Views::load(
        &window
            .document()
            .ok_or_else(|| JsValue::from_str("Missing popup document"))?,
    )?;
    views.all.set_text_content(Some(if can_download {
        "Download all"
    } else {
        "Open all"
    }));
    views
        .all
        .class_list()
        .toggle_with_force("download", can_download)?;

    let popup = Rc::new(RefCell::new(Popup {
        views,
        rows: Vec::new(),
        send,
        can_download,
        tab: None,
        clearing: false,
        refresh_in_flight: false,
        refresh_requested: false,
        refresh_version: 0,
        action_version: 0,
    }));

    {
        let popup_view = popup.borrow();
        let app = Rc::clone(&popup);
        click(&popup_view.views.clear, move |_| clear(&app))?;
        let app = Rc::clone(&popup);
        click(&popup_view.views.all, move |_| perform(&app, None))?;
        let app = Rc::clone(&popup);
        click(&popup_view.views.captures, move |event| {
            let target = event
                .target()
                .and_then(|target| target.dyn_into::<Element>().ok());
            let id = target
                .and_then(|element| element.closest("[data-pdf-id]").ok().flatten())
                .and_then(|element| element.get_attribute("data-pdf-id"));
            if let Some(id) = id {
                perform(&app, Some(&id));
            }
        })?;
        let app = Rc::clone(&popup);
        click(&popup_view.views.refresh, move |_| {
            let popup = app.borrow();
            popup.views.announce("", false);
            popup.views.set_status("Refreshing…", false);
            drop(popup);
            refresh(&app);
        })?;
    }

    let app = Rc::clone(&popup);
    let on_capture = Closure::<dyn FnMut(JsValue)>::new(move |message| {
        let action = Reflect::get(&message, &JsValue::from_str("action"))
            .ok()
            .and_then(|value| value.as_string());
        let tab_id = Reflect::get(&message, &JsValue::from_str("tabId"))
            .ok()
            .and_then(|value| value.as_f64());
        if action.as_deref() == Some("pdfCaptured")
            && tab_id.is_some()
            && app.borrow().tab.map(f64::from) == tab_id
        {
            app.borrow().views.announce("", false);
            refresh(&app);
        }
    })
    .into_js_value();
    subscribe.call1(&JsValue::UNDEFINED, &on_capture)?;

    let app = Rc::clone(&popup);
    let pulse =
        Closure::<dyn FnMut()>::new(move || app.borrow_mut().paint_actions()).into_js_value();
    window.set_interval_with_callback_and_timeout_and_arguments_0(pulse.unchecked_ref(), 15_000)?;

    spawn_local(async move {
        let promise = active_tab
            .call0(&JsValue::UNDEFINED)
            .and_then(|value| value.dyn_into::<Promise>());
        let tab_id = match promise {
            Ok(promise) => JsFuture::from(promise)
                .await
                .ok()
                .and_then(|value| value.as_f64()),
            Err(_) => None,
        };
        if let Some(tab_id) =
            tab_id.filter(|id| *id >= 0.0 && *id <= f64::from(i32::MAX) && id.fract() == 0.0)
        {
            popup.borrow_mut().tab = Some(tab_id as i32);
            popup.borrow().views.refresh.set_disabled(false);
            refresh(&popup);
        } else {
            let popup = popup.borrow();
            popup.views.set_status("Unavailable", false);
            popup
                .views
                .announce("Switch to an e-learning tab and reopen zzz.", true);
        }
    });

    Ok(())
}
