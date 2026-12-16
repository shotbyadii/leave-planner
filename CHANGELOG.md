# Changelog

All notable changes to the **Leave Planner** project will be documented in this file using [Semantic Versioning](https://semver.org/).

## [v0.9.7] - 2026-12-16
### Added
- **Unified Edge-Proxied Open-Source AI (`ai-proxy`)**:
  - Deployed [`supabase/functions/ai-proxy/index.ts`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/supabase/functions/ai-proxy/index.ts) and [`unifiedAiClient.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/unifiedAiClient.js) routing Assistant Chat, Optimizer AI, and Holiday Sheet parsing through a single shared model (`qwen/qwen3.8-27b` via Groq) with zero client-side API key setup.
  - Kept the legacy client-side BYOK cloud API system separate and disabled internally via `LEGACY_CLOUD_AI_ENABLED = false`.
- **Free Client-Side Holiday OCR**:
  - Added lazy-loaded `tesseract.js` image OCR (using `4.0.0_fast` tessdata, `1200px` grayscale/contrast preprocessing, and an 18s timeout guard) plus pure-JS text-PDF extraction in [`holidayExtractionService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/holidayExtractionService.js).

### Changed
- **Unified Chat Cards & Settings Polish**:
  - Synced Desktop AI chat cards in [`OptimizerPanel.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/OptimizerPanel.jsx) to match Mobile's Slate Design System styling (`AiAssistantModal.jsx`), and filtered balance cards to only the discussed leave type(s).
  - Removed the **AI Integration** settings tab while legacy BYOK is disabled, moved **AI & OCR Models** cleanly above **Legal & Compliance** in **Data & Alerts**, and updated [`public/privacy.html`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/privacy.html) and [`public/terms.html`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/terms.html).
  - Removed the Interactive Walkthrough button from Profile, removed the duplicate sidebar close button in [`SettingsModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/SettingsModal.jsx), added dirty-state styling for Save/Cancel in [`MobileSettingsSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileSettingsSheet.jsx) and [`SettingsModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/SettingsModal.jsx), and unified purple scan/confirm states in [`HolidayManager.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/HolidayManager.jsx).

### Fixed
- **Leave Persistence, Mobile Holiday Save & UI Polish**:
  - Added `localStorage` cache hydration in [`leaveService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/leaveService.js) and [`useLeaveManagement.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useLeaveManagement.js), guarded `loadLeaves` against overwriting state with `null` on transient errors, and stabilized `onAuthStateChange` in [`useAuthUser.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useAuthUser.js) so leaves and LOP status load immediately and never vanish mid-session.
  - Fixed recurring weekday WFH parsing (`"all upcoming Tuesdays and Thursdays"`), mobile `confirmStaging` holiday saving, year-scoped holiday upload merging + `2026` default backfill in [`holidays.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/data/holidays.js), dynamic `List View (N)` count, duplicate calendar month label, uniform list chit padding, and inside-stroke color swatch rings.

---

## [v0.9.6] - 2026-12-15
### Added
- **Slate Custom Dropdowns & 3-Item Time Scroller**:
  - Added [`SlateSelect.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/SlateSelect.jsx) (portaled to `document.body` at `z-[999]` with a `wheel={true}` 3-item snap ticker-scroller for `Check-in Prompt Time`), replacing native browser `<select>` menus across [`MobileSettingsSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileSettingsSheet.jsx).
- **Progressive Scroll Blur Indicators**:
  - Added [`ScrollFadeContainer.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/ScrollFadeContainer.jsx) with dynamic `ResizeObserver`/`MutationObserver` top & bottom progressive `backdrop-blur` + gradient fades across all scrollable modals and [`HolidayManager.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/HolidayManager.jsx).
- **Seamless Chat Progress-Bar Button & Auto-Collapsed History**:
  - Added [`InlineActionProgressButton.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/InlineActionProgressButton.jsx) for color-coded horizontal fill transitions (`1550ms`) between Confirm and Logged states in [`AiAssistantModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/AiAssistantModal.jsx) and [`OptimizerPanel.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/OptimizerPanel.jsx).
  - Defaulted prior session conversations to a 1-line collapsed summary on chat reopen with smooth expand and bottom `Collapse ^` control.
- **Expanded E2E Regression Suite (26/26)**:
  - Added Tests `11`–`13` in [`tests/e2e-audit.spec.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/tests/e2e-audit.spec.js) covering Settings Save Isolation, Chat Action Progress & Calendar Sync, and Booking Modal Ticker Auto-Dismissal.

### Changed
- **Settings Architecture, Parity & Legal Pages**:
  - Integrated Web Push Alerts into the renamed **Data & Alerts** tab and renamed `Calendar AI` to **AI Integration** across Desktop ([`SettingsModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/SettingsModal.jsx)) and Mobile ([`MobileSettingsSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileSettingsSheet.jsx)); styled mobile `CSV Report` emerald green and reduced purple button overload in [`HolidayManager.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/HolidayManager.jsx).
  - Locked consistent sheet heights across [`MobileSettingsSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileSettingsSheet.jsx) (`72dvh`), [`MobileMenuSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileMenuSheet.jsx) (`80dvh`), and [`MobileLeaveBookingSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileLeaveBookingSheet.jsx) (`82dvh`), plus sibling opacity dimming when editing items in Annual, Remote/WFH, Special Benefits, and Public Holidays.
  - Unified WFH balance display in [`MobileBottomNav.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileBottomNav.jsx) to show remaining days (`WFH X/Y left`).
  - Redesigned [`public/privacy.html`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/privacy.html), [`public/terms.html`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/terms.html), and [`public/cookies.html`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/cookies.html) with shared [`public/legal.css`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/legal.css) matching the Slate Design System.
  - Replaced save toast banners with inline green checkmark CTA animations and added directional `tabSlideVariants` + `yearDirection` transitions in [`Calendar.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/Calendar.jsx), [`OptimizerPanel.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/OptimizerPanel.jsx), [`HolidayManager.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/HolidayManager.jsx), and [`LeaveTracker.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/LeaveTracker.jsx).

### Fixed
- **Save CTA AI Key Verification & Chat Calendar Sync**:
  - Fixed `SettingsModal` and `MobileSettingsSheet` running AI key verification (`Testing Key...`) when saving unrelated tabs (`keyChanged` check).
  - Fixed chat `log_wfh` range expansion and optimistic `bookedDates` sync in [`useLeaveManagement.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useLeaveManagement.js), hardened [`AppleBalanceTicker.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/AppleBalanceTicker.jsx) and [`useMobileBooking.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useMobileBooking.js) against modal stalls, portaled [`ThemeSelector.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/ThemeSelector.jsx) above headers/snow, and tuned [`WinterSnowfallOverlay.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/WinterSnowfallOverlay.jsx) + [`MobileFloatingDock.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileFloatingDock.jsx) layering, corner feathering, and top/bottom accumulation balance.

---

## [v0.9.5] - 2026-12-15
### Changed
- **AI Chat UI Synced to Slate Design System**:
  - Removed gaudy blue/purple gradients and colored user bubbles/inputs in both Desktop ([`OptimizerPanel.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/OptimizerPanel.jsx)) and Mobile ([`AiAssistantModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/AiAssistantModal.jsx)), aligning the Assistant tab, Filters & Picks search bar, message bubbles, action cards, and input footer with the neutral Slate Design System tokens (`bg-card`, `bg-muted`, `border-border`, `bg-primary`).

### Fixed
- **Calendar Not Refreshing After Add / Delete (Service Worker API Caching)**:
  - Fixed [`public/sw.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/sw.js) intercepting cross-origin `GET` requests (such as Supabase REST `fetchBookedLeaves` / `fetchLeavePlans`) with a cache-first strategy, which caused newly added or deleted leaves to return stale cached data until a page refresh or second delete.
  - Added `reqUrl.origin !== self.location.origin` bypass in `sw.js` and bumped `CACHE_NAME` to `leave-vault-v0.9.5` so stale API caches are purged on activation.
- **Chat Action Card Badge Wrapping & Misleading Monthly Summary**:
  - Added `gap-2`, `min-w-0`, `truncate`, and `whitespace-nowrap flex-shrink-0` to the `Restored ✓`, `Saved ✓`, `Low Quota ⚠️`, and `Quota Full ⚠️` status headers in [`OptimizerPanel.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/OptimizerPanel.jsx) so badges no longer wrap or collide.
  - Guarded monthly leave inquiry overrides in [`aiAssistantService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/aiAssistantService.js) so delete/cancel/book commands with a staged action no longer get overwritten with `"You have no leaves booked in [Month]."`.
- **Mobile Dock Snowdrift Corner Geometry**:
  - Updated [`WinterSnowfallOverlay.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/WinterSnowfallOverlay.jsx) so accumulated snow on `mobile-floating-dock` follows the `28px` rounded corner arc, tapers smoothly to zero at the outer edges, and omits the flat bottom seam stroke.
- **Mobile Morph Physics, Directional Tab Slides & Year-Scoped Holidays**:
  - Replaced `layout="size"` FLIP projection on [`MobileFloatingDock.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileFloatingDock.jsx) with `ResizeObserver`-measured pure vertical `height` morphing, and added smooth vertical `height` transitions for `Booking Duration` and `LOP` banners in [`MobileLeaveBookingSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileLeaveBookingSheet.jsx).
  - Added directional left/right horizontal slide transitions (`tabSlideVariants` + `useTabDirection`) across [`SegmentedPolicyTabs.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/SegmentedPolicyTabs.jsx) and all [`MobileSettingsSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileSettingsSheet.jsx) tabs/sub-tiers.
  - Prevented mid-session `WfhCheckinModal` auto-open on leave deletion in [`useAttendanceManager.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useAttendanceManager.js), fixed `AppleBalanceTicker` prop-jitter stall loops, parallelized AI DB mutations, and added commit-style Changes History ([`AssistantChangesTimeline.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/AssistantChangesTimeline.jsx)).
  - Scoped `company_holidays` by `user_id` and `year` in Supabase and [`holidays.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/data/holidays.js).

---

## [v0.9.4] - 2026-12-15
### Added
- **App Version Tag in Settings**:
  - Injected `__APP_VERSION__` from `package.json` in [`vite.config.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/vite.config.js) and displayed a `v0.9.4` version badge in both Desktop ([`SettingsModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/SettingsModal.jsx)) and Mobile ([`MobileSettingsSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileSettingsSheet.jsx)) settings for quick PWA version cross-checking.

### Fixed
- **WFH Check-in & Mobile Ticker Hang**:
  - Hardened [`AppleBalanceTicker.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/AppleBalanceTicker.jsx) with finite-number coercion so non-numeric quota inputs can never stall the ticker interval.
  - Cleared `selectedAction` immediately on completion in [`WfhCheckinModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/WfhCheckinModal.jsx), checked `addLeave` persistence in [`useAttendanceManager.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useAttendanceManager.js) (reverting `attendance_logged_<date>` on failure), and wrapped `handleMobileTickerComplete` in `try/finally` in [`useMobileBooking.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useMobileBooking.js) so mobile sheets never get stuck on the animation card.
- **Cross-Device Special Benefits / Menstrual Leave Sync**:
  - Wired `onSyncProfile` in [`App.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/App.jsx) to `syncProfileConfig` in [`useLeaveManagement.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useLeaveManagement.js) so `leave_configs` (including enabled Special Benefits like Menstrual Leave), quotas, names, colors, and `wfh_prompt_hour` sync from Supabase profiles onto new/mobile devices.
- **iOS Push Delivery Latency & PWA Cache Sync**:
  - Added `{ urgency: "high", TTL: 86400 }` to `webpush.sendNotification` in [`supabase/functions/send-push/index.ts`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/supabase/functions/send-push/index.ts) so APNs delivers background Web Push immediately instead of throttling/batching.
  - Bumped `CACHE_NAME` to `leave-vault-v0.9.4` in [`public/sw.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/sw.js) and added `Cache-Control: no-cache, no-store, must-revalidate` headers for `/sw.js` and `/manifest.webmanifest` in [`vercel.json`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/vercel.json).

---

## [v0.9.3] - 2026-12-11
### Added
- **Compliance & Legal Pages**:
  - Created [`public/cookies.html`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/cookies.html) (**Cookies & Local Storage Notice**) and added `/cookies` rewrite in [`vercel.json`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/vercel.json).
  - Updated [`public/privacy.html`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/privacy.html) and [`public/terms.html`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/terms.html) with Multi-Provider BYOK AI, Web Push, IndexedDB, and GDPR/CCPA/DPDP disclosures.
  - Added accessible **Privacy Policy**, **Terms of Service**, and **Cookies & Storage** links across Desktop ([`SettingsModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/SettingsModal.jsx)), Mobile ([`MobileSettingsSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileSettingsSheet.jsx), [`MobileMenuSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileMenuSheet.jsx)), [`AuthModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/AuthModal.jsx), and [`SplashScreen.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/SplashScreen.jsx).

### Changed
- **Security Hardening & Attack-Vector Mitigations**:
  - Untracked `.env` from git, added `.env` to [`.gitignore`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/.gitignore), and patched `ws` via `npm audit fix` (0 production vulnerabilities).
  - Hardened [`supabase/functions/send-push/index.ts`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/supabase/functions/send-push/index.ts): removed hardcoded `DEFAULT_VAPID_PRIVATE_KEY` fallback, added JWT verification for `log_attendance` and `test` (eliminating PostgREST `.or(...)` filter injection and IDOR), and gated cron/broadcast actions behind `service_role` or `CRON_SECRET`.
  - Added security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) in [`vercel.json`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/vercel.json).
  - Moved Gemini API keys from `?key=` URL query parameters to the `x-goog-api-key` HTTP header in [`aiAssistantService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/aiAssistantService.js) and [`holidayExtractionService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/holidayExtractionService.js), and added `validateCustomBaseUrl` SSRF/protocol validation.
  - Gated URL-triggered actions behind authenticated/demo sessions with strict parameter validation and unknown-path normalization in [`App.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/App.jsx).
  - Hardened JSON backup import validation and prototype-pollution protection in [`dataMigration.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/utils/dataMigration.js), and expanded `deleteUserAccount` in [`authService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/authService.js) to also purge `company_holidays` and `push_subscriptions`.

### Fixed
- **Attendance Deletion, WFH ↔ Office Conversion & DB Operations**:
  - Passed `currentUser?.id` and `onDeletePlan` from [`App.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/App.jsx) into [`Calendar.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/Calendar.jsx), and updated [`leaveService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/leaveService.js) (`addLeave`, `removeLeave`, `deleteLeavePlan`, `resetAllLeaves`) to return `{ success, error }`, clear `attendance_logged_<date>` on deletion, and handle null-user upserts cleanly.
  - Fixed WFH ↔ Office conversion quota enforcement, dynamic `maxWfh` propagation, `leaveConfigs` forwarding, double-click guards, and async `AppleBalanceTicker` `onComplete` ordering in [`ExistingLeaveModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/ExistingLeaveModal.jsx), [`MobileLeaveDetailSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileLeaveDetailSheet.jsx), [`MobileFloatingDock.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileFloatingDock.jsx), and [`useLeaveManagement.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useLeaveManagement.js).
  - Added cascade deletion of plan-linked leaves in [`demoService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/demoService.js) (`deleteDemoPlan`).

---

## [v0.9.2] - 2026-12-09
### Added
- **Multi-Provider AI & Live Model Discovery**:
  - Added [`AiProviderLogo.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/AiProviderLogo.jsx) with brand SVG marks for Google Gemini, OpenAI, Anthropic, DeepSeek, and Open Source/compatible endpoints (OpenRouter, Groq, Together AI, Ollama).
  - Updated [`aiAssistantService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/aiAssistantService.js) with automatic provider detection from API key prefixes (`AIza`/`AQ.`, `sk-ant-`, `sk-or-`, `gsk_`, `sk-proj-`/`sk-`), curated live model fetching (`fetchAvailableModels`), fast 5s-timeout connection verification (`testAiConnection`), and single-sentence error formatting (`formatFriendlyAiError`).
  - Updated [`SettingsModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/SettingsModal.jsx) and [`MobileSettingsSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileSettingsSheet.jsx) so saving verifies active API keys before closing and hides the model list when no key is configured.

### Changed
- **UX Tightening & Quota Policy Consolidation**:
  - Unified `Limit consecutive days` and `Require note / document` into a single animated collapsible `Rules & Policy` drawer inside [`AppleWheelPicker.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/AppleWheelPicker.jsx) with collapsible color swatches, consistent toggle switches (`bg-emerald-500`), and full Desktop/Mobile parity.
  - Tightened [`OptimizerPanel.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/OptimizerPanel.jsx) and [`MobileMenuSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileMenuSheet.jsx) by fixing single-line headers, single-column holiday cards, and verbose empty states.

### Fixed
- **Assistant Intent Routing & Optimizer Leave Cost Display**:
  - Fixed month-query override in [`aiAssistantService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/aiAssistantService.js) so prompts like `"best leave window in jan'27?"` return optimal leave window recommendations instead of `"You have no leaves booked"`.
  - Fixed missing `L COST` numbers in [`OptimizerPanel.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/OptimizerPanel.jsx) by reading `leavesRequired`.
  - Updated [`public/sw.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/sw.js) (`leave-vault-v0.9.2`) to bypass caching for `localhost` / Vite dev modules.

---

## [v0.9.1] - 2026-12-07
### Changed
- **Notification Action Deep-Link into Attendance Modal**:
  - Updated [`public/sw.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/sw.js) so tapping any attendance notification action (`🏠 WFH`, `🏢 Office`, `🌴 Leave`, `🏢 All Office`, or `🗂️ Review`) dismisses stale attendance notifications, opens or focuses the app, and dispatches `TRIGGER_ATTENDANCE_ACTION` (or URL params `/?action=attendance&status=...`).
  - Updated [`useAttendanceManager.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useAttendanceManager.js), [`App.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/App.jsx), [`AppModals.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/modals/AppModals.jsx), and [`WfhCheckinModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/WfhCheckinModal.jsx) so the Attendance Modal opens and visibly executes the chosen action (including the `AppleBalanceTicker` animation, quota update, and auto-advance/dismissal).

---

## [v0.9.0] - 2026-12-04
### Added
- **2027 Year Transition, Previous Year Archive & New Year Rewind**:
  - Added global `selectedYear` state in [`App.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/App.jsx) with a Slate-styled **Segmented Year Switcher (`2026` | `2027`)** in both [`Calendar.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/Calendar.jsx) and [`LeaveTracker.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/LeaveTracker.jsx) for seamless Desktop and Mobile access to the 2026 archive, plus year-scoped Tracker badge counts in `DesktopHeader` and [`MobileBottomNav.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileBottomNav.jsx).
  - Scoped annual leave balances, LOP tracking, and Leave Tracker utilization metrics to `selectedYear` in [`useLeaveManagement.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useLeaveManagement.js) so `2027` starts with a fresh annual bank while preserving `2026` history.
  - Added default 2027 public holidays in [`holidays.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/data/holidays.js) and dynamic year support in [`leaveOptimizer.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/utils/leaveOptimizer.js), [`OptimizerPanel.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/OptimizerPanel.jsx), [`aiAssistantService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/services/aiAssistantService.js), [`AiAssistantModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/AiAssistantModal.jsx), and [`HolidayManager.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/HolidayManager.jsx) (strictly scoped to the selected/current year on both Desktop and Mobile).
  - Created a 5-slide Spotify Wrapped / Story-style [`NewYearSplashModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/modals/NewYearSplashModal.jsx) (mounted in [`AppModals.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/modals/AppModals.jsx)) with count-up numeral animations, horizontal drag-to-swipe, differentiated haptics, Bridge Day Mastery insights, Work Rhythm & Persona analysis, and quick actions to start planning `2027`, update `2027` holidays, or view the `2026` archive.
  - Added [`WinterSnowfallOverlay.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/WinterSnowfallOverlay.jsx) (active Dec 1 – Jan 7) featuring interactive falling snow that accumulates into a brushable snow layer along the bottom of the topbar (Desktop & Mobile) and top of the Mobile bottom navbar.
  - Added a **"Preview 2027 New Year Splash"** trigger in [`DevToolsModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/DevToolsModal.jsx).

### Fixed
- **Calendar Highlight Clipping & Desktop Booking Modal Scroll**:
  - Added inner padding in [`Calendar.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/Calendar.jsx) so first-row and outer-column `ring` / `scale-105` highlights are no longer clipped.
  - Fixed flex-scroll constraints in [`LeaveSelectionBar.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/LeaveSelectionBar.jsx) so the **Reason / Note** field scrolls cleanly above the footer buttons without overlap.

---

## [v0.8.15] - 2026-11-20
### Fixed
- **Notification Action Check-in Logging & Redundant Prompting**:
  - Resolved issue where tapping notification action buttons ("🏠 WFH" or "🏢 Office") failed to log attendance to the database and repeatedly re-prompted the user:
    - **PostgREST Schema Alignment**: Corrected column payload mapping in [`public/sw.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/sw.js) from `type` to `leave_type` and added `?on_conflict=user_id,date` with `Prefer: resolution=merge-duplicates,return=minimal`.
    - **Direct Client Action Execution**: Updated [`src/App.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/App.jsx) to directly invoke `handleWfhStatusSelect` and `handleBatchWfhStatusSelect` upon receiving `QUICK_ATTENDANCE_LOGGED` messages from the ServiceWorker or BroadcastChannel, properly updating application state, quota counters, and calendar views.
    - **Service Role Edge Function Check-in Handler**: Enhanced `send-push` Edge Function with `action: 'log_attendance'` to securely upsert attendance records into `leaves` and update `push_subscriptions` idempotency markers even when the main app is closed.
    - **Offline & Closed-App IndexedDB Queue**: Implemented [`src/utils/pendingAttendance.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/utils/pendingAttendance.js) and integrated background IndexedDB recording in the Service Worker; automatically drains and registers pending check-ins when the app launches or returns to the foreground.
    - **Stale Notification Tray Cleanup**: Tapping WFH or Office now proactively queries `registration.getNotifications()` and clears all existing attendance, reminder, and catch-up notifications from the system notification tray.
    - **Session Token Relay & Idempotency Flags**: Attached active user JWT `accessToken` to notification options in [`src/utils/notificationService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/utils/notificationService.js) and established immediate `attendance_logged_<date>` localStorage flags to eliminate notification re-prompting.

---

## [v0.8.14] - 2026-11-13
### Fixed
- **Multi-Day Attendance Check-in Optimistic Status & Stack Stability**:
  - Resolved race condition where logging an attendance card (e.g. marking Nov 11 as WFH) did not reflect on the mini calendar overview, WFH monthly quota counters, or balance tickers before the next card (Nov 12) auto-swiped in:
    - Added synchronous `sessionMarkedStatus` tracking in [`WfhCheckinModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/WfhCheckinModal.jsx) that optimistically overlays newly logged dates onto `bookedMap` and `effectiveBookedDates` before advancing to the next card.
    - Updated the mini calendar cell renderer so that any date logged in the current session immediately displays its status styling (cyan for WFH, muted for In-Office, category color for leaves) instead of remaining marked as pending/unmarked amber (`isMissingStackDay`).
    - Made the session day stack (`sessionDays` / `effectiveDayStack`) stable for the lifetime of the open modal session, eliminating auto-swipe index jumping, skipping subsequent days (e.g., Nov 12 skipping directly to Nov 13), and race condition card shifting while database writes resolve in the background.
    - Bound `effectiveWfhUsedThisMonth` to include newly logged session days without double-counting, ensuring the mini calendar badge, banner quota, and subsequent balance tickers display accurate deduction values.
    - Added interactive checkmark indicators (`CheckCircle2`) and status badges when reviewing previously logged days within the carousel.
    - Added optimistic removal of logged dates in [`useAttendanceManager.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useAttendanceManager.js) to keep parent attendance state instantly synchronized.

---

## [v0.8.13] - 2026-11-13
### Added
- **Per-User Attendance Time Window & Reminder Offset Dispatching**:
  - Upgraded Edge Function `send-push` to Version 6 with per-user timezone and check-in time gating:
    - Queries each subscriber's profile preferences (`wfh_prompt_hour`, `timezone`).
    - Dispatches the daily check-in prompt only during the user's selected hour slot (e.g. 9:00 AM, 10:00 AM, 12:00 PM).
    - Automatically calculates the reminder offset (3 hours after prompt time, capped at 7:00 PM) and sends the reminder if attendance remains unrecorded.
    - Uses `Intl.DateTimeFormat` with local user timezone calculations to guard against weekend notifications.
    - Integrated zero-leak calendar date deduplication (`last_prompt_date`, `last_reminder_date`) on `push_subscriptions`.
- **Dynamic Half-Hourly Cron Dispatcher**:
  - Replaced static daily `pg_cron` jobs with `attendance-hourly-dispatcher` running `0,30 2-14 * * 1-5`.
  - Accurately triggers both whole-hour and half-hour offset timezones (e.g. IST UTC+5:30) throughout the workday without redundant dispatches.
  - Updated GitHub Actions backup scheduler (`.github/workflows/scheduled-attendance-push.yml`) to invoke `cron_attendance` every 30 minutes on weekdays.
- **Client Timezone Sync**:
  - Enhanced [`subscribeUserToPush`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/utils/notificationService.js) to detect and persist `Intl.DateTimeFormat().resolvedOptions().timeZone` directly with subscription payloads.
- **Automated Function Deployment Script**:
  - Added [`scripts/deploy-edge-function.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/scripts/deploy-edge-function.js) to programmatically deploy Supabase edge functions via the Management API without external CLI dependencies.

---

## [v0.8.12] - 2026-11-13
### Added
- **Automated Cloud Attendance Push Schedulers**:
  - Enabled `pg_cron` and `pg_net` extensions in Supabase PostgreSQL and configured 3 recurring cron jobs:
    - 9:00 AM IST (`daily-attendance-checkin`): sends daily check-in prompt to all registered devices.
    - 12:00 PM IST (`daily-attendance-reminder`): sends follow-up reminder if today's attendance remains unrecorded.
    - 5:30 PM IST (`daily-attendance-evening`): sends final evening catch-up reminder for any unrecorded days.
  - Added GitHub Actions cron workflow (`.github/workflows/scheduled-attendance-push.yml`) as an external cloud dispatcher.

### Fixed
- **Service Role Subscriptions Access**:
  - Updated `scripts/send-attendance-reminders.js` to use `SUPABASE_SERVICE_ROLE_KEY` to prevent Row Level Security (RLS) from filtering out registered user push endpoints during background dispatches.

---

## [v0.8.11] - 2026-11-07
### Added
- **PWA Update Ready Dismissable Modal**:
  - Implemented [`UpdateAvailableModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/modals/UpdateAvailableModal.jsx) with a dismissable Slate-styled prompt providing instant **"Refresh App"** and **"Later"** options whenever a new build is detected in memory.
  - Wired `pwa-update-available` custom event listeners and `SKIP_WAITING` service worker message handlers in [`src/main.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/main.jsx) and [`public/sw.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/public/sw.js).
- **Automated Follow-Up Attendance Reminder**:
  - Added smart follow-up reminder notification in [`useAttendanceManager.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useAttendanceManager.js) scheduled 3 hours after the user's preferred check-in time if today's attendance has still not been recorded.
  - Added `showAttendanceReminderNotification` in [`notificationService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/utils/notificationService.js) and updated `send-push` edge function (v5) with support for reminder dispatches.

---

## [v0.8.10] - 2026-11-07
### Fixed
- **VAPID Public Key Fallback for Production PWA**:
  - Added embedded `DEFAULT_VAPID_PUBLIC_KEY` fallback in [`notificationService.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/utils/notificationService.js) and generated root `.env` client configuration so production PWA builds never fail with `missing_vapid_key` when hosting environments do not inject `.env.local`.
- **Mobile Quotas Tumbler Stepper & Add Button Collision**:
  - Removed rogue `sticky bottom-0 z-10` container on "Add Custom Annual Category" and "Add Custom Special Benefit" in [`MobileSettingsSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileSettingsSheet.jsx).
  - Restored natural in-flow spacing below the last quota card, eliminating visual overlap with the AppleWheelPicker stepper buttons (`-` and `+`).

---

## [v0.8.9] - 2026-11-06
### Added
- **Mobile Dual-Surface Web Push Parity**:
  - Integrated the **Web Push Background Alerts** control card into [`MobileSettingsSheet.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/mobile/MobileSettingsSheet.jsx), ensuring 1:1 dual-surface feature parity with desktop settings.
  - Added live subscription status badge (`Active ✓` vs `Inactive`), **"Enable Background Web Push"** permission and registration trigger, **"Send Test Push"** dispatcher, and **"Disable"** action.
- **Passive Web Push Registration & Session Resilience**:
  - Added passive push subscription auto-sync in [`useAttendanceManager.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useAttendanceManager.js) to ensure granted notification permissions automatically register the device push endpoint with Supabase without requiring user navigation into settings.
  - Hardened [`subscribeUserToPush`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/utils/notificationService.js) and `triggerTestWebPush` to automatically resolve authenticated Supabase user IDs.

### Fixed
- **Edge Function Push Target Resolution**:
  - Deployed version 4 of the `send-push` Edge Function to query subscriptions matching either explicit `user_id` or anonymous endpoints (`user_id.is.null`), ensuring test pushes are reliably dispatched to newly registered PWA devices.
- **Late-Night Audit Test Timing**:
  - Fixed test 10 in [`tests/e2e-audit.spec.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/tests/e2e-audit.spec.js) to isolate the WFH prompt hour during late-night test executions, ensuring 20/20 tests pass cleanly.

---
### Fixed
- **Multi-Day Attendance Catch-Up Parameter & Calculation Fix**:
  - Fixed an invocation mismatch in [`useAttendanceManager.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/hooks/useAttendanceManager.js) where `getMissingAttendanceDays` was called with positional arguments `(bookedDates, todayStr, 14)` instead of the structured options object `{ todayDate, bookedDates, holidays, ... }`. Because `bookedDates` was destructured as an options object, `bookedDates` evaluated to `undefined` and defaulted to an empty array, treating all 18 working days of the month as unlogged.
  - Made [`getMissingAttendanceDays`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/utils/attendanceCatchupUtils.js) polymorphic and backwards-compatible to gracefully support both named options objects and positional argument calls.
  - Added strict date-normalization in `attendanceCatchupUtils` to handle string date prefixes and avoid timezone discrepancies.
  - Added an active synchronization effect in `useAttendanceManager` to keep `missingAttendanceDays` state reactive and immediately dismiss/update the modal as dates are logged.
  - Added defensive filtering in [`WfhCheckinModal.jsx`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/src/components/WfhCheckinModal.jsx) to ensure dates already present in `bookedDates` (whether WFH, Planned Leave, or other leave categories) are never surfaced in the catch-up stack, auto-closing the modal once all unlogged days are resolved.
  - Added `webServer` configuration to [`playwright.config.js`](file:///c:/Users/anush/.gemini/antigravity/scratch/leave-planner/playwright.config.js) to automate dev server lifecycle during audit test execution.

---

## [v0.8.7] - 2026-10-16
### Added
- **Domain Hook & Layout Architecture Modularization**:
  - Dismantled the 5,072-line `App.jsx` "God Component" down to 926 lines (82% reduction).
  - Extracted 4 focused custom hooks: `useAuthUser.js`, `useAttendanceManager.js`, `useLeaveManagement.js`, and `useMobileBooking.js`.
  - Extracted 8 dedicated mobile bottom-dock sheets (`MobileBottomNav`, `MobileFloatingDock`, `MobileLeaveBookingSheet`, `MobileLeaveDetailSheet`, `MobileMenuSheet`, `MobileProfileSheet`, `MobileSelectionBar`, `MobileSettingsSheet`).
  - Extracted isolated layout shells: `DesktopHeader.jsx`, `MobileHeader.jsx`, and modal coordinator `AppModals.jsx`.
- **Database & Security Hardening**:
  - Added `supabase_security_hardening.sql` production migration with strict per-user Row Level Security (`auth.uid() = user_id`), unique compound index `leaves_user_date_idx (user_id, date)`, performance indexes, and automatic profile provisioning trigger.
  - Scoped data reset actions in `leaveService.js` to prevent unauthenticated wildcard deletion.

### Fixed
- **Bottom-Up Mobile Morphing & Physics**:
  - Anchored transform origin to `bottom center` with harmonized directional vectors (`y: 12` on entry and exit), ensuring all modal sheets expand from the navbar upwards and collapse back down into the navbar in the exact same direction.
  - Adopted Apple fluid spring-curve easing (`cubic-bezier(0.32, 0.72, 0, 1)`) with `layout="size"` on the dock capsule for stable, zero-jitter transitions.
- **Tracker Auto-Scroll Isolation**:
  - Replaced native `scrollIntoView()` on policy tabs with container-confined `scrollTo()`, eliminating rogue page-down auto-scrolling when opening the Tracker tab on mobile.
  - Added reliable scroll-to-top resets upon view switching in `App.jsx` and `LeaveTracker.jsx`.

---

## [v0.8.6] - 2026-10-16
### Added
- **Smart Notification Suite**:
  - Service worker background notifications for single-day attendance check-ins, multi-day catch-up reminders, evening-before leave departure reminders, and holiday announcements.
  - ColorOS 15/16 Fluid Cloud & Live Alert capsule styling tailored for Android/Oppo devices.
- **Unpaid Leave (Loss of Pay / LOP) Fallback**:
  - Dynamic automatic fallback to Unpaid Leave (LOP) with dedicated Zinc styling when the annual vacation bank is exhausted.
  - Real-time annual bank calculation and LOP tracking across Desktop Topbar, Mobile Drawer, and Leave Tracker dashboard.

### Fixed
- **Optimizer Zero-Leave Guard**: Prevented empty recommendation states and crashes when annual leave balance is zero.

---

## [v0.8.5] - 2026-10-14
### Added
- **Multi-Card Attendance Swipe Carousel**:
  - Side-peeking 3D tilted card stack with visual depth, drag elasticity, and interactive pagination indicators.
- **Focused Month Carousel**:
  - Seamless horizontal paging between consecutive calendar months with fluid Framer Motion slide transitions.
- **Tactile Web Haptics**:
  - Integrated `navigator.vibrate` feedback patterns across calendar date picks, swipe dismissals, and quick check-in actions.

### Fixed
- **Ultra-Compact Viewport Layout**: Resolved clipping and scroll paddings on small-screen mobile devices.

---

## [v0.8.4] - 2026-10-12
### Added
- **Multi-Day Attendance Catch-Up Cards**:
  - Month-scanning engine (`attendanceCatchupUtils.js`) to detect all unlogged working days in the current month.
  - Interactive 3D tilted card stack in `WfhCheckinModal` with horizontal swipe gestures (`dragElastic`, flick velocity, and distance thresholds).
  - Visual side-peeking preview cards on left and right flanks (scaled down, half-opacity with day and weekday badges) indicating horizontal swipe affordance.
  - Interactive pagination pill bar below the card stack for direct day jumping.
  - Configurable in Settings (`attendanceCatchupMode`): toggle between `Multi-Day Catch-up` and `Current Day Only`.
- **Mobile AI & API Key Management**:
  - Full desktop feature parity in mobile settings drawer with dedicated Calendar AI tab (custom key input, test connection, model selection).
- **Automated Zero-Click Error Diagnostics**:
  - Integrated `public.error_logs` table in Supabase with RLS policies.
  - Automatic background error logging on unhandled application failures without requiring any user action.
  - Privacy-preserving error boundary: raw stack trace hidden in production, visible only to developer (`krshnaditya2@gmail.com`, localhost, or `?dev=true`).
  - Pre-filled "Report to Dev" direct email action with diagnostic context.

### Changed
- **Decluttered Check-In Modal UX**:
  - Simplified header title to `Day X of Y` (removed verbose `Catch-up` and `remaining` text).
  - Removed duplicate navigation counter between chevrons.
  - Removed redundant `Skip` and batch action buttons for high CTA clarity.
  - Cleaned up bottom navigation hints, keeping only the minimal pagination dots.

### Fixed
- **API Key Scoping**: Removed accidental global development API key assignment across new accounts.
- **Missing Imports**: Fixed `ReferenceError: ExternalLink is not defined` in `HolidayManager.jsx`.

---

## [v0.8.3] - 2026-10-12
### Added
- **Desktop Header Redesign**: Compact topbar architecture with segmented policy tier switchers (`Annual`, `Special`, `Remote`), user profile dropdown, and streamlined actions.
- **Mobile Leave Duration Selector**: Desktop-parity duration selector on mobile with quick `Full Day (1.0)` and `Half Day (0.5)` pills.
- **Auto-Scroll for AI Suggestions**: Non-AI suggested leave picks panel on mobile automatically scrolls down smoothly upon search icon activation.
- **Robust Error Boundary**: Copy-friendly error screen with one-click full stack trace copying and user-selectable diagnostics text.

### Changed
- **Leave Tracker WFH Balance**: Updated monthly tracker card to display remaining days (`6/10 left`) instead of utilized counts, ensuring visual consistency across desktop and mobile headers.
- **Zero-Balance Lockout**: Prevented taking half-day leaves when quota balance is zero across mobile and desktop.
- **Policy Selection Polish**: Removed redundant policy warning banners for a cleaner UX.

### Fixed
- **Mobile Ring Clipping**: Eliminated highlight outline clipping on segmented policy pills and mobile selection bars.
- **Acronym Parsing**: Normalized Work From Home category short code to `WFH` (resolving `WF` fallback issue).
- **Initialization TDZ**: Fixed `ReferenceError: Cannot access 'getTodayStr' before initialization` in `App.jsx`.

---

## [v0.8.2] - 2026-09-15
### Added
- **Dynamic Vacation Policies & Tier Grouping**: Support for categorized tiers, custom annual leave types, and company leave quotas.
- **Push Notification & PWA Branding**: Custom application branding icon in push notifications and standalone mobile shells.

### Fixed
- **Mobile Settings Spacing**: Resolved cutoffs and excessive scroll paddings in mobile settings dialogs and quota sheets.

---

## [v0.8.1] - 2026-08-22
### Added
- **PWA & Standalone App Support**: Added web app manifest, custom service worker caching, and an ambient installation prompt modal (`InstallPromptModal.jsx`).
- **Interactive Sandbox & Demo Mode**: Added demo dataset generator (`demoService.js`) and sticky non-intrusive demo banner (`DemoBanner.jsx`) to explore all features safely.
- **Apple-Style Quota Balance Ticker**: Integrated a tactile, spring-animated numeric ticker (`AppleBalanceTicker.jsx`) for live quota counter updates.
- **Slate Design System Documentation & Skill**: Codified typography, color tokens, and motion guidelines in `DESIGN_SYSTEM.md` and project agent skill.

### Changed
- **Refined Modal & Surface Polish**: Upgraded `LeaveSelectionBar`, `ExistingLeaveModal`, `WfhCheckinModal`, `AuthModal`, `OnboardingModal`, and `SplashScreen` with seamless spring morphing, tactile touch scaling, and improved contrast.
- **Leave Service Resilience**: Hardened Supabase and local data synchronization in `leaveService.js` with fallback query handling and offline safety.

---

## [v0.8.0] - 2026-08-17
### Added
- **Skeleton Loader**: Full-screen skeleton preview for lightning-fast perceived loading times (`AppSkeleton.jsx`).
- **Seamless Calendar Switching**: Fluid transitions when navigating between month and annual views.
- **Unified Mobile Modal Morphing**: Refactored sheet and modal transitions using shared layout tags.

---

## [v0.7.1] - 2026-08-16
### Fixed
- **Mobile Tutorial Positioning**: Docked the guided hint card dynamically 8px above the mobile confirmation modal for Step 5 and Step 6.
- **Step 4 Alignment**: Repositioned the Step 4 hint card to the bottom (`bottom-24`), placing instructions directly adjacent to the floating "Confirm" action pill.
- **Desktop Plan Highlighting**: Added robust multi-staggered DOM target matching in `TutorialOverlay` and `LeaveTracker` so the demo plan card (`#tutorial-demo-plan-card`) immediately highlights with glowing pulse effects on desktop.
- **Database Sandboxing**: Intercepted `handleMobileApply` during walkthrough mode to ensure demo leaves exist purely in temporary memory (`tutorial-demo-plan-temp`) with zero database writes or pollution.

---

## [v0.7.0] - 2026-08-16
### Added
- **Interactive Guided Tour (7-Step Walkthrough)**: Complete self-executing walkthrough tour covering Month view focus, date range selection, PL category picking, leave plan application, and Leave Tracker review.
- **Dedicated Profile & Dev Tour Launchers**: Added "Launch Interactive Tour" quick actions inside the mobile Profile drawer and the local Developer Suite panel.
- **Memory Sandbox Engine**: In-memory demo plan generator that simulates full end-to-end plan creation without affecting live Supabase/LocalStorage records.

---

## [v0.6.0] - 2026-08-16
### Added
- **Multimodal AI Public Holidays Manager**: Upload and parse company holiday calendar PDFs and images using the Google Gemini 2.5 API.
- **Zero-Duplication Normalization**: Strict `YYYY-MM-DD` date parsing and deduplication across database queries and bulk document uploads.
- **Dual-Pane Desktop & Sliding-Pill Mobile Manager**: Full-length dual-pane layout on desktop with interactive month overview and swipe navigation on mobile.
- **Floating Add Holiday Action**: Floating bottom "+ Add Holiday" button with subtle upward fade backdrop.

---

## [v0.5.5] - 2026-08-05
### Changed
- **Calendar Transitions & Card Polish**: Smoothed spring layout transitions across focused calendar views, refined leave plan card typography, and styled profile avatar borders.

---

## [v0.5.4] - 2026-08-05
### Fixed
- **Safari Theme Overscroll & Morphing**: Resolved theme color overscroll clipping on iOS Safari, improved step morphing, and prevented form autofill interference.

---

## [v0.5.0] - 2026-08-03
### Added
- **Interactive 4-Step User Onboarding**: Guided setup modal for new users capturing name, company workspace, and custom leave quotas.
- **Dynamic Quota Shortforms**: Live customizable leave category names and shortcodes (PL, EL, RH) with synchronized theme colors.
- **52px Capsule Aesthetic**: Re-engineered month date cells with rounded capsule indicators and 52px cell height defaults.

---

## [v0.4.0] - 2026-08-01
### Added
- **iPadOS Dual-Pane Settings Layout**: Responsive multi-column settings modal for tablet and desktop viewports.
- **Smart Multi-Leave Search**: Search bar across booked dates, plan names, and holiday titles.
- **Automatic Brand & Logo Extraction**: Real-time company domain and brand icon scraping.

---

## [v0.3.0] - 2026-07-28
### Added
- **Authentication & Cloud Sync Gateway**: Google OAuth & Supabase authentication suite with password encryption and user session persistence.
- **Multi-User Schema Isolation**: Row-level database security ensuring strict data isolation per user account.
- **Persistent Splash Gateway**: Smooth brand splash introduction on first visit.

---

## [v0.2.0] - 2026-07-24
### Added
- **WFH Monthly Quota Tracker**: Monthly work-from-home allowance tracking with over-quota status alerts.
- **12 PM Attendance Check-in Modal**: Scheduled daily check-in prompt for logging in-office vs remote presence.
- **In-Office / WFH Status Separation**: Dedicated visual styling and database tagging for attendance logs.

---

## [v0.1.0] - 2026-05-15
### Added
- **Initial Leave Planner Core**: 12-month interactive yearly grid, date range drag/click selection, leave balance summary, and basic trip logging.
