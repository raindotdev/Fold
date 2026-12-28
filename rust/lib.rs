#[cfg(any(target_arch = "wasm32", test))]
mod pdf;

#[cfg(target_arch = "wasm32")]
mod background;
#[cfg(target_arch = "wasm32")]
mod popup;
