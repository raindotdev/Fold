# zzz

> Silent PDF capture for Parul University's e-learning platform

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-blue.svg)](https://developer.chrome.com/docs/extensions/)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-green.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)

A Chromium extension that passively intercepts PDF delivery from `elearning.paruluniversity.ac.in` and makes them downloadable. No buttons to click, no scanning, no manual steps.

##Supports all Chromium-based browsers. Contributions are welcome if anyone would like to add support for Firefox, feel free to open a pull request. Automated or agentic AI-generated pull requests will not be accepted.

---

## Table of Contents

- [Overview](#overview)
- [How It Works](#how-it-works)
- [Features](#features)
- [Installation](#installation)
  - [Download from GitHub](#1-download-from-github)
  - [Extract the ZIP](#2-extract-the-zip)
  - [Load the Extension in Chrome](#3-load-the-extension-in-chrome)
  - [Start Using](#4-start-using)
- [Project Structure](#project-structure)
- [Permissions Explained](#permissions-explained)
- [Data & Privacy](#data--privacy)
- [Limitations](#limitations)
- [Development](#development)
- [Debugging](#debugging)
- [Adding Support for Other Platforms](#adding-support-for-other-platforms)
- [Tech Stack](#tech-stack)
- [Workflow Visualization](#workflow-visualization)
- [Diagrams](#diagrams)
- [License](#license)

---

## Overview

**zzz** sits at the network layer and intercepts PDF delivery from Parul University's e-learning platform. It captures time-limited Google Cloud Storage signed URLs that the platform uses to serve PDFs, making them downloadable even when the platform explicitly disables right-click and download functionality.

**Key Point:** No decryption needed. No DOM scraping. It just captures what the browser already fetched.

---

## How It Works

Parul's e-learning platform serves PDFs through a three-step pipeline designed to block direct downloads:

```text
browser
  └─► GET /api/assets/signed-url?url=<gcs-path>
        headers: AuthorizationToken: <jwt>
        ↓
      response: AES-encrypted blob (CryptoJS)
        ↓
      decrypts to → Google Cloud Storage signed URL (1hr TTL)
        ↓
  └─► GET storage.googleapis.com/<bucket>/<file>?X-Goog-Signature=...
        ↓
      response: application/pdf
```

**zzz** intercepts the final `storage.googleapis.com` request, which is a plain, authenticated, time-limited direct link to the PDF.

---

## Features

| Feature | Description |
|---------|-------------|
| **Passive Capture** | No scan button. Open a PDF on the site, it appears in the popup automatically |
| **Signed URL Interception** | Works even when the platform explicitly disables right-click and download |
| **Expiry Countdown** | Shows how many minutes remain before the GCS signed link expires (1hr window) |
| **Batch Download** | Download all captured PDFs in one click |
| **Zero Config** | Install and forget |

---

## Installation

> **Requirements:** Chromium-based browser (Chrome, Edge, Brave, etc.). Does not work on Firefox (uses Chrome Extension APIs).

### 1. Download from GitHub

**Option A: Download ZIP directly**

1. Go to the [zzz repository](https://github.com/void1x/zzz)
2. Click the green **`<> Code`** button (top right of the file list)
3. Select **"Download ZIP"** from the dropdown menu
4. Save the `zzz-main.zip` file to your computer

**Option B: From Releases page**

1. Go to [Releases](https://github.com/void1x/zzz/releases)
2. Download the latest `zzz-ext.zip` or `Source code (zip)` file

```mermaid
graph LR
    A[GitHub Repository Page] --> B{Click Code Button}
    B --> C[Download ZIP]
    C --> D[Save to Computer]
    
    A --> E[Go to Releases]
    E --> F[Download Latest ZIP]
    F --> D
    
    style A fill:#0969da
    style D fill:#1a7f37
```

### 2. Extract the ZIP

1. Locate the downloaded `zzz-main.zip` or `zzz-ext.zip` file (usually in your **Downloads** folder)
2. **Right-click** the ZIP file
3. Select **"Extract All..."** (Windows) or **"Open"** (macOS)
4. Choose a destination folder (e.g., `Documents/Chrome Extensions/`)
5. Click **"Extract"** or **"Open"**

> **Tip:** Remember this location. You'll need it in the next step!

### 3. Load the Extension in Chrome

1. Open **Chrome** (or any Chromium-based browser)
2. Navigate to `chrome://extensions` by typing it in the address bar
3. **Enable Developer Mode** by toggling the switch in the **top-right corner**
4. Click the **"Load unpacked"** button (appears after enabling Developer Mode)
5. In the file browser, navigate to the extracted folder
6. Select the **`zzz-ext/`** folder (the one containing `manifest.json`)
7. Click **"Select Folder"** (Windows) or **"Open"** (macOS)

```mermaid
graph TD
    A[Open chrome://extensions] --> B[Enable Developer Mode]
    B --> C[Click Load Unpacked]
    C --> D[Navigate to Extracted Folder]
    D --> E[Select zzz-ext/ Folder]
    E --> F[Extension Loaded]
    
    style A fill:#4285f4
    style F fill:#0f9d58
```

**Visual Guide:**

```text
chrome://extensions
  → Toggle "Developer mode" ON (top right)
  → Click "Load unpacked" (top left)
  → Select the extracted zzz-ext/ folder
```

### 4. Start Using

1. Navigate to `elearning.paruluniversity.ac.in`
2. Open any subject and click on a PDF material
3. The extension captures it silently in the background
4. Click the **zzz** icon in your Chrome toolbar to see captured files
5. Download individual PDFs or use **"Download All"** for batch downloads

```mermaid
sequenceDiagram
    participant User
    participant Browser
    participant Extension
    participant Platform
    participant GCS

    User->>Browser: Open PDF on e-learning platform
    Browser->>Platform: Request signed URL
    Platform->>Browser: Return encrypted blob
    Browser->>Browser: Decrypt → GCS signed URL
    Browser->>GCS: GET PDF with signed URL
    Extension->>Extension: Intercept GCS request
    GCS->>Browser: PDF response
    Extension->>Extension: Store URL + metadata
    User->>Extension: Click zzz icon
    Extension->>User: Show captured PDFs
    User->>Extension: Click download
    Extension->>Browser: Trigger chrome.downloads
```

---

## Project Structure

```text
zzz-ext/
│
├── manifest.json        # Extension manifest (MV3)
│   └─ Declares permissions, entry points, host rules
│
├── background.js        # Service worker, the core
│   ├─ webRequest.onBeforeSendHeaders  → Captures AuthorizationToken JWTs
│   ├─ webRequest.onBeforeRequest      → Intercepts /api/assets/signed-url calls
│   ├─ webRequest.onBeforeRequest      → Intercepts GCS signed URL requests ← main capture
│   ├─ webRequest.onResponseStarted    → Fallback: captures any application/pdf response
│   └─ message handler                 → Responds to popup queries (getPDFs, download, clearPDFs)
│
├── popup.html           # Extension popup UI
│   └─ Minimal dark UI, DM Mono typeface, single yellow accent
│
├── popup.js             # Popup logic
│   ├─ Polls background every 2.5s for new captures
│   ├─ Renders PDF list with expiry countdowns
│   └─ Triggers chrome.downloads.download() on demand
│
└── icons/
    ├── icon16.png       # Toolbar icon
    ├── icon48.png       # Extensions page icon
    └── icon128.png      # Chrome Web Store icon
```

---

## Permissions Explained

| Permission | Why |
|------------|-----|
| `webRequest` | Intercept network requests to capture GCS signed URLs |
| `downloads` | Trigger file downloads programmatically |
| `activeTab` | Read the current tab's ID for per-tab PDF tracking |
| `tabs` | Query the active tab on popup open |
| `scripting` | Reserved for future DOM-based fallback |
| `host: api.paruluniversity.ac.in` | Intercept the signed-url API calls |
| `host: storage.googleapis.com` | Intercept the actual PDF delivery |
| `host: <all_urls>` | Catch any PDF response regardless of domain |

---

## Data & Privacy

Your data stays local:

- zzz captures URLs only. It never reads or stores the PDF content itself
- Captured URLs are held in memory in the background service worker and cleared when the tab closes or you hit "Clear"
- Your `AuthorizationToken` JWT is observed in-flight but **never stored or sent anywhere**
- **No analytics, no telemetry, no external requests**

---

## Limitations

| Scenario | Status |
|----------|--------|
| PDFs opened before the extension was installed | Not captured (already fetched) |
| GCS signed links after 1hr | Expired. Reopen the PDF to refresh |
| Non-GCS hosted PDFs (other platforms) | Fallback via content-type detection |
| Firefox | Chrome MV3 APIs only |

---

## Development

### Clone the Repository

```bash
# Clone
git clone https://github.com/void1x/zzz
cd zzz

# Load in Chrome
# chrome://extensions → Developer Mode → Load unpacked → select zzz-ext/

# Inspect the service worker
# chrome://extensions → zzz → Service worker → Inspect
```

### Local Development Workflow

```mermaid
graph LR
    A[Make Code Changes] --> B[Save Files]
    B --> C[Go to chrome://extensions]
    C --> D[Click Reload Icon]
    D --> E[Test Changes]
    E --> F{Working?}
    F -->|No| A
    F -->|Yes| G[Commit Changes]
    
    style A fill:#f0f0f0
    style G fill:#1a7f37
```

---

## Debugging

### Inspect the Service Worker

To see what the extension is intercepting:

1. Open `chrome://extensions`
2. Find **zzz** and click **"Service worker"**
3. DevTools opens for the background script
4. Check the **Console** for any logged errors

### Inspect the Popup

To debug the popup UI:

1. **Right-click** the **zzz** toolbar icon
2. Select **"Inspect popup"**
3. DevTools opens for the popup

```text
Quick Debug Checklist:
  - Check console for errors
  - Verify network requests in DevTools
  - Ensure Developer Mode is enabled
  - Check if permissions are granted
  - Reload the extension after code changes
```

---

## Adding Support for Other Platforms

The capture logic lives in `background.js`. To add a new platform, add a listener in the `webRequest.onBeforeRequest` block:

```javascript
// Example: intercept a different university's PDF API
if (details.url.includes('youruniversity.ac.in/api/pdf')) {
  // Extract and store the URL
  const pdfData = {
    url: details.url,
    timestamp: Date.now(),
    title: 'Captured PDF'
  };
  // Store using your preferred method
}
```

---

## Tech Stack

| Layer | Choice | Reason |
|-------|--------|--------|
| **Runtime** | Chrome MV3 Service Worker | Persistent background interception |
| **Network** | `chrome.webRequest` | Intercept before browser processes response |
| **UI** | Vanilla HTML/CSS/JS | Zero dependencies, fast popup load |
| **Fonts** | DM Mono (Google Fonts) | Distinctive monospace, fits the aesthetic |
| **Downloads** | `chrome.downloads` | Native download manager integration |

---

## Workflow Visualization

Here's how the entire PDF capture process works from start to finish:

```mermaid
graph TB
    Start[User Visits E-Learning Platform] --> Login[User Logs In]
    Login --> Browse[Browse Course Materials]
    Browse --> ClickPDF[Click on PDF Link]
    
    ClickPDF --> API[Platform Makes API Request]
    API --> EncryptedResponse[Receives Encrypted Blob]
    
    EncryptedResponse --> Decrypt[Browser Decrypts Response]
    Decrypt --> SignedURL[Gets GCS Signed URL]
    
    SignedURL --> ExtIntercept{Extension Intercepts Request}
    ExtIntercept --> Capture[Captures URL & Metadata]
    Capture --> Store[Stores in Memory]
    
    SignedURL --> FetchPDF[Browser Fetches PDF from GCS]
    FetchPDF --> DisplayPDF[PDF Displays in Browser]
    
    Store --> UserAction{User Opens Extension Popup}
    UserAction --> ShowList[Shows Captured PDFs List]
    ShowList --> Timer[Displays Expiry Timer]
    
    Timer --> Download{User Clicks Download}
    Download -->|Single| DownloadOne[Download One PDF]
    Download -->|Batch| DownloadAll[Download All PDFs]
    
    DownloadOne --> SaveFile[File Saved to Downloads]
    DownloadAll --> SaveFile
    
    ShowList --> Clear{User Clicks Clear}
    Clear --> RemoveMemory[Remove from Memory]
    
    Timer --> Expired{Link Expired?}
    Expired -->|Yes| MarkExpired[Mark as Expired]
    Expired -->|No| ShowList
    
    MarkExpired --> Reopen[User Must Reopen PDF]
    Reopen --> ClickPDF
    
    style Start fill:#e1f5ff
    style Capture fill:#fff4e6
    style Store fill:#fff4e6
    style SaveFile fill:#e8f5e9
    style MarkExpired fill:#ffebee
```

This diagram shows the complete journey:
1. User interaction with the platform
2. How the platform delivers encrypted PDFs
3. Where the extension intercepts the request
4. How captured PDFs are stored and displayed
5. User actions for downloading or clearing
6. The expiry and refresh cycle

---

## Diagrams

### Architecture Overview

```mermaid
graph TB
    subgraph "User Interface"
        A[Popup UI<br/>popup.html]
        B[Popup Logic<br/>popup.js]
    end
    
    subgraph "Background Layer"
        C[Service Worker<br/>background.js]
        D[WebRequest Listeners]
        E[Message Handler]
        F[In-Memory Storage]
    end
    
    subgraph "Browser APIs"
        G[chrome.webRequest]
        H[chrome.downloads]
        I[chrome.tabs]
    end
    
    subgraph "External"
        J[E-Learning Platform]
        K[Google Cloud Storage]
    end
    
    A --> B
    B --> E
    C --> D
    C --> E
    C --> F
    D --> G
    E --> H
    E --> I
    D -.Intercepts.-> J
    D -.Captures.-> K
    
    style C fill:#4285f4
    style F fill:#fbbc04
    style K fill:#34a853
```

### Data Flow

```mermaid
flowchart LR
    A[User Opens PDF] --> B[Platform API Call]
    B --> C{Extension Intercepts}
    C --> D[Capture JWT Token]
    C --> E[Capture Signed URL Request]
    E --> F[GCS Signed URL Captured]
    F --> G[Store in Memory]
    G --> H[Display in Popup]
    H --> I{User Action}
    I -->|Download| J[Trigger chrome.downloads]
    I -->|Clear| K[Remove from Memory]
    I -->|Wait| L[Check Expiry Timer]
    L -->|Expired| M[Mark as Expired]
    L -->|Valid| H
    
    style F fill:#0f9d58
    style J fill:#4285f4
    style M fill:#ea4335
```

### Installation Flow

```mermaid
stateDiagram-v2
    [*] --> DownloadZIP: Visit GitHub
    DownloadZIP --> ExtractZIP: Save to Computer
    ExtractZIP --> OpenChrome: Locate zzz-ext/
    OpenChrome --> EnableDevMode: chrome://extensions
    EnableDevMode --> LoadUnpacked: Toggle ON
    LoadUnpacked --> SelectFolder: Click Button
    SelectFolder --> ExtensionLoaded: Choose zzz-ext/
    ExtensionLoaded --> [*]: Ready to Use
    
    note right of EnableDevMode
        Must enable Developer Mode
        to load unpacked extensions
    end note
    
    note right of ExtensionLoaded
        Extension icon appears
        in toolbar
    end note
```

---

## License

**MIT** (see [LICENSE](LICENSE))

---

<div align="center">
  
**Made by [void1x](https://github.com/void1x)**

If this project helped you, consider giving it a ⭐ on GitHub!

</div>
