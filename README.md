<div align="center">

<br/>

<img src="public/banner.svg" alt="Leave Planner &amp; Vault banner" width="100%" />

<br/>
<br/>

# Leave Vault (Leave Planner)

### Corporate leave planner, WFH attendance tracker, and holiday optimizer — built with [Google Antigravity](https://antigravity.google).

<br/>

[![Live Application](https://img.shields.io/badge/Live_App-sba--leaveplanner.vercel.app-10b981?style=for-the-badge&logo=vercel&logoColor=white&labelColor=0d1117)](https://sba-leaveplanner.vercel.app)
[![Built with Antigravity](https://img.shields.io/badge/Built_with-Google_Antigravity-4285F4?style=for-the-badge&logo=google&logoColor=white&labelColor=0d1117)](https://antigravity.google)
[![Release v0.9.6](https://img.shields.io/badge/Release-v0.9.6-3b82f6?style=for-the-badge&labelColor=0d1117)](https://github.com/shotbyadii/leave-planner/releases/tag/v0.9.6)
[![React 19](https://img.shields.io/badge/React-19.2-61dafb?style=for-the-badge&logo=react&logoColor=black&labelColor=0d1117)](https://react.dev/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth_%26_Database-3ecf8e?style=for-the-badge&logo=supabase&logoColor=white&labelColor=0d1117)](https://supabase.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-71717a?style=for-the-badge&labelColor=0d1117)](LICENSE)

<br/>

[**Live App**](https://sba-leaveplanner.vercel.app) · [**Features**](#features) · [**Tech Stack**](#tech-stack) · [**Design System**](#design-system) · [**Getting Started**](#getting-started) · [**Changelog**](CHANGELOG.md) · [**License**](#license)

<br/>

</div>

---

<div align="center">

<h1><a id="features"></a>What It Does</h1>

</div>

<table>
  <tr>
    <td width="50%" valign="top">

#### Interactive Calendar & 3-Tier Leave Policy
- **Multi-day & focused calendar views** with click-and-drag selection and bridge/long-weekend suggestions.
- **3-Tier Policy engine**: Annual Bank (PL, EL, RH, and custom categories), Remote / WFH monthly allowance, and Special Benefits (e.g., Menstrual Leave) with automatic Loss of Pay (LOP) fallback.
- **Year-scoped public holidays** with interactive calendar/list management and optional PDF/image schedule extraction.
- **Consecutive leave alerts** and half-day booking support.

#### Accounts, Alerts & Multi-Device Sync
- **Supabase Authentication** supporting Email/Password, Google OAuth, and Magic Links.
- **WFH Check-in & Web Push Alerts**: Daily attendance prompts, catch-up cards, and background Web Push reminders on desktop and mobile PWA.
- **Guest Sandbox / Demo Mode**: Explore all features with session-isolated mock data without signing in.
- **Row-Level Security (RLS)** isolating every user's leave, holiday, and plan records.

</td>
<td width="50%" valign="top">

#### Slate Design System & Mobile Shell
- **Monochrome Slate interface** with light, dark, and system theme support, paired with **Geist Sans** and **Geist Mono**.
- **Fluid mobile floating dock** with vertical height-morphing bottom sheets, directional tab transitions, and progressive scroll blurs.
- **Optional BYOK Assistant**: Connect your own Gemini, OpenAI, Anthropic, or local OpenAI-compatible key for itinerary planning and natural-language leave actions.

#### Backups, Exports & Verification
- **JSON backup & restore** for full account portability across devices.
- **CSV spreadsheet export** for leave logs, WFH records, and trip plans.
- **Installable PWA** for iOS, Android, and desktop.
- **26-test Playwright E2E audit suite** covering Desktop and Mobile parity, balance isolation, and layout stability.

</td>
  </tr>
</table>

---

## <a id="tech-stack"></a>Tech Stack

- **Frontend**: React 19, Vite 8, Tailwind CSS, Framer Motion, Lucide Icons
- **Typography**: `@fontsource/geist-sans` and `@fontsource/geist-mono`
- **Backend & Auth**: Supabase (PostgreSQL, GoTrue Auth, Row-Level Security, Edge Functions for Web Push)
- **Testing & QA**: Playwright (`npm run test:audit`)
- **Hosting**: Vercel

---

## <a id="design-system"></a>Design System

Leave Planner uses the custom **Slate Design System**:
- **Palette**: Dark canvas (`#09090b`), surface card (`#121214`), muted background (`#18181b`), and borders (`#27272a`).
- **Typography**: `Geist Sans` for structural UI and `Geist Mono` for numbers, dates, and quotas.
- **Motion**: Framer Motion layout transitions without layout distortion.

Check out [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) for full design system details.

---

## <a id="getting-started"></a>Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v18.0.0 or higher)
- [npm](https://www.npmjs.com/) or [yarn](https://yarnpkg.com/)
- A free [Supabase](https://supabase.com) project (for cloud sync & auth)

### 1. Clone the repository
```bash
git clone https://github.com/shotbyadii/leave-planner.git
cd leave-planner
```

### 2. Install dependencies
```bash
npm install
```

### 3. Add environment variables
Create a `.env.local` file in the root folder:
```env
# Supabase Configuration
VITE_SUPABASE_URL="https://your-project.supabase.co"
VITE_SUPABASE_ANON_KEY="your-anon-key"

# Optional: Supabase Management API (for automatic email template syncing)
SUPABASE_ACCESS_TOKEN="sbp_xxxxxxxxxxxx"
SUPABASE_PROJECT_REF="your-project-ref"
```

### 4. Run the development server
```bash
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

### 5. Build for production
```bash
npm run build
```

---

## 🛠️ Project Scripts

| Script | Purpose |
| :--- | :--- |
| `npm run dev` | Runs the local development server. |
| `npm run build` | Builds the production bundle to `dist/`. |
| `npm run preview` | Previews the production build locally. |
| `npm run sync:emails` | Syncs branded email templates directly to your Supabase project. |
| `npm run lint` | Runs ESLint. |

---

## <a id="privacy"></a>Privacy

- Your leaves are private to your account and protected by PostgreSQL Row Level Security (RLS).
- No tracking scripts, analytics cookies, or third-party ad networks.
- [Privacy Policy](https://sba-leaveplanner.vercel.app/privacy) · [Terms of Service](https://sba-leaveplanner.vercel.app/terms)

---

## <a id="license"></a>License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for details.

```
Copyright (c) 2026 Aditya (shotbyadii)
```

---

<div align="center">
  <sub>A vibe-coded experiment built with Google Antigravity &amp; Gemini Flash.</sub>
</div>
