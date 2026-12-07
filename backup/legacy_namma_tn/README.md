# Namma TN Guide (நம்ம தமிழ்நாடு வழிகாட்டி)

A single-page, zero-build web application for exploring all 38 districts of Tamil Nadu and generating personalized, verified travel itineraries. Built with vanilla HTML5, CSS3, and JavaScript, and ready to deploy directly to **Vercel** with serverless webhook proxying.

---

## 🌟 Key Features

- **38 Tamil Nadu Districts**: Curated config of all 38 districts with legal Unsplash/Wikimedia photography, Tamil & English names, regional taglines, and coordinates.
- **Multilingual Search**: Live search supporting English names, Tamil script (e.g., *மதுரை*, *சென்னை*), and colloquial aliases (*Nellai, Trichy, Tanjore, Ooty, Tuticorin*).
- **Smart Trip Planning**: Configurable travel dates, group size (adults/children), pacing, transport modes, budget tiers, and travel vibes.
- **"What's Near Me?" Geolocation**: GPS-assisted nearest district discovery using Haversine calculation with graceful fallback on permission denial.
- **Dynamic Progress Stepper**: 7-stage animated progress indicator that runs while the itinerary is computed.
- **Interactive Route Map**: Leaflet.js + OpenStreetMap integration plotting verified coordinates with custom numbered pins and sequence polylines.
- **Missing Coordinates Drawer**: Places without verified coordinates appear in a clean manual exploration drawer with search links—strictly no fake coordinates.
- **Local Guides Directory**: Connects travelers directly to verified local cultural hosts and guides via WhatsApp.
- **Export & Sharing**: Web Share API, clipboard link copying (`/guide/:district/:id`), dynamic QR Code modal, and a dedicated `@media print` PDF stylesheet.
- **Bilingual UI**: Instant toggle between English and தமிழ் without page reload.
- **LocalStorage Persistence**: Auto-saves travel preferences with safe `try/catch` error handling.
- **Offline / Deterministic Fallback**: Bundled sample dataset ensures the full flow can be tested even when the upstream webhook is offline.

---

## 📁 Repository Structure

```
tourist_guide/
├── index.html            # Main single-page web app (HTML + CSS + Vanilla JS)
├── vercel.json           # Vercel routing rewrites & security headers
├── mock_guide.json       # Canonical mock response conforming to Prompt 1 schema
├── README.md             # Deployment instructions & QA test checklist
└── api/
    ├── generate.js       # Serverless proxy for POST /api/generate with 30s timeout & CORS
    └── guide.js          # Serverless endpoint for fetching saved guides for shareable links
```

---

## 🚀 Deploying to Vercel

Follow these steps to deploy the application to Vercel:

### 1. Push to GitHub
Initialize your Git repository and push the files to GitHub:
```bash
git init
git add .
git commit -m "Initial commit: Namma TN Guide single-page web app"
git branch -M main
git remote add origin https://github.com/<your-username>/namma-tn-guide.git
git push -u origin main
```

### 2. Import into Vercel
1. Log in to [vercel.com](https://vercel.com) and click **Add New...** → **Project**.
2. Select your `namma-tn-guide` GitHub repository and click **Import**.
3. Under **Build and Output Settings**:
   - **Framework Preset**: Select **Other**.
   - **Build Command**: Leave empty (no build step required).
   - **Output Directory**: Leave empty or set to root `./`.

### 3. Configure Environment Variables
Under **Project Settings** → **Environment Variables**, configure:
- `WEBHOOK_URL`: `https://namma-tn-guide-tourist-guide-generator-v1-1-10ae4218.crewai.com` (Your live CrewAI Enterprise automation endpoint).
- `BEARER_TOKEN`: `73e786169942` (The user Bearer token for authenticating against the CrewAI kickoff API).
- `GUIDE_STORAGE_URL` *(Optional)*: If you store generated guides in an external database, enter the lookup endpoint.

> **Note**: The proxy function `api/generate.js` automatically manages CrewAI's asynchronous execution cycle (`/kickoff` followed by `/status/{id}` polling) and standardizes the output schema for the client.

### 4. Deploy and Verify
1. Click **Deploy**. Vercel will complete deployment in seconds.
2. Open the generated `https://<your-project>.vercel.app` URL and test with a sample trip.
3. *(Optional)* Connect your custom domain in **Project Settings** → **Domains**.

---

## 🧪 Testing Checklist

Use this QA checklist to verify all aspects of the application before production:

| # | Test Case | Action / Inputs | Expected Result |
|---|-----------|-----------------|-----------------|
| 1 | **District Search (English)** | Type `"Madurai"` or `"Tanjore"` in district search bar | Correct district cards appear instantly; counter updates. |
| 2 | **District Search (Tamil)** | Type `"மதுரை"` or `"சென்னை"` in search bar | Matches districts in native Tamil script without character corruption. |
| 3 | **District Search (Colloquial Alias)** | Type `"Nellai"` or `"Trichy"` | Correctly resolves to Tirunelveli and Tiruchirappalli. |
| 4 | **Hero Background Sync** | Click on any district card (e.g., Nilgiris) | Hero background image fades smoothly; photographer credit badge updates. |
| 5 | **Form Validation** | Leave starting location or date blank and click Generate | Native HTML5 validation prompts for required inputs. |
| 6 | **Bilingual Switch** | Click the **தமிழ்** button in navbar | All UI headings, buttons, interest tags, and progress messages translate instantly to Tamil without page reload. |
| 7 | **What's Near Me? (Allowed)** | Click **What's Near Me?** and allow browser geolocation | Computes Haversine distance to all 38 districts, selects nearest district, fills starting location, and displays success toast. |
| 8 | **What's Near Me? (Denied)** | Deny location permission in browser prompt | Shows a non-blocking toast warning and shifts focus to manual starting location input. |
| 9 | **Progress Display** | Submit valid trip form | 7-stage progress indicator animates sequentially (*Finding destinations → Checking info → ... → Guide ready*). |
| 10 | **API Failure / Offline Fallback** | Disconnect network or trigger invalid webhook | App catches error and loads bundled deterministic sample guide (*"Sample Guide"* notice displayed; never a blank page). |
| 11 | **Route Map (Verified Coords)** | View Day 1 & Day 2 itinerary stops | Leaflet map displays numbered pins and connecting polylines matching place sequence. |
| 12 | **Map with Missing Coords** | View Day 2 Stop 4 (Vandiyur Teppakulam has `null` coords in mock) | Place is cleanly excluded from map pins and listed under *"Places without coordinates"* with an OpenStreetMap search link. Strictly no fake coordinates. |
| 13 | **Share & Copy Link** | Click **[Copy Link]** or **[Share]** | URL updates to `/guide/:district/:id` via `history.pushState`; link copied to clipboard with confirmation toast. |
| 14 | **QR Code Modal** | Click **[QR Code]** | Modal renders a scannable QR code generated from current URL. |
| 15 | **Print / Download PDF** | Click **[Download PDF]** or press Ctrl+P | Clean print layout activates via `@media print`: navbar, search, and form are stripped away; clean place cards and budget summary remain. |

---

## 🔒 Security & Performance Best Practices

- **Zero Client Secrets**: The `WEBHOOK_URL` remains protected inside Vercel serverless environment variables.
- **XSS Prevention**: All dynamic text and API responses pass through `escapeHtml()` prior to DOM rendering.
- **Resource Optimization**: Google Fonts and Leaflet assets are preconnected; images use `loading="lazy"` and graceful error fallback placeholders.
- **Accessibility**: Includes semantic tags (`<header>`, `<nav>`, `<main>`, `<section>`, `<article>`), ARIA attributes (`aria-label`, `role="listbox"`, `aria-selected`), and high-contrast color combinations.
