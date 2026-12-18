# PULSE — Daily Resilience & Pressure Gauge Specification

**Document Status:** Implementation Specification (Step 0 – Phase 4)  
**Target Codebase:** `pulse-hybrid-app` (`c:\Projects\my-fitness-app\project-handoff`)  
**Primary Authoritative Modules:**  
- **Backend:** `backend/db.py`, `backend/resilience_service.py` *(new)*, `backend/resilience_pdf.py` *(new)*, `backend/main.py`, `backend/time_utils.py`
- **Frontend:** `css/theme/resilienceTokens.css` *(existing)*, `css/styles.css`, `js/resilience.js` *(new)*, `js/state.js`, `js/workout-verdict.js`, `index.html`, `sw.js`, `build.js`

---

## Step 0: Codebase Alignment & Schema Mapping

This section maps the Daily Resilience & Pressure Gauge feature onto PULSE's actual runtime, storage, authentication, styling, and deployment constraints so implementation introduces zero schema drift or infrastructure overhead.

### 1. Database Layer (`backend/db.py`)
- **Engine & Pragmas:** SQLite `3.45.1` at `DATA_DIR/pulse.db` (`WAL` journal mode, `PRAGMA synchronous=NORMAL`, `PRAGMA busy_timeout=10000`).
- **Idempotent Initialization:** All table, index, and trigger DDL executes inside `_init_db_unlocked()` (guarded by `_INIT_LOCK` and `_managed_conn()`).
- **Single-User Model:** PULSE has no `users` table. Both new tables (`daily_resilience_checkins` and `workout_deload_events`) include `user_id TEXT NOT NULL DEFAULT 'default'` with `UNIQUE(user_id, checkin_date)` and `UNIQUE(user_id, workout_date)` respectively. This preserves future multi-user readiness while keeping queries single-user clean (`user_id = 'default'`).
- **Generated Column & Update Triggers:**
  - `daily_resilience_checkins.pressure_score` uses SQLite `GENERATED ALWAYS AS (...) STORED` to guarantee server-side arithmetic consistency across direct writes, migrations, and exports.
  - Both tables use `AFTER UPDATE` triggers (`WHEN NEW.updated_at = OLD.updated_at`) to stamp `updated_at` in UTC/ISO-8601 when callers omit an explicit timestamp bump, without infinite recursion.

### 2. Existing Episodes Table (`paroxysmal_episodes`)
- **Authoritative Table:** `paroxysmal_episodes` in `backend/db.py`:
  - Primary Key: `id TEXT PRIMARY KEY`
  - Core Timestamp: `onset_time TEXT NOT NULL` (aware ISO-8601 string, canonicalized via `backend/time_utils.py`)
  - Existing Fields: `state`, `date_str`, `acute_peak_end_time`, `full_recovery_time`, `user_recovered_at`, `biometric_recovered_at`, `acute_duration_mins`, `total_recovery_duration_mins`, `severity`, `symptoms_json`, `triggers_json`, `pathway_tags_json`, `illness_active`, `notes`, `biometric_snapshot_json`, `biometric_snapshot_status`, `spike_auto_detected`, `client_event_id`, `created_at`, `updated_at`.
- **Timezone-Aware Date Bucketing:** Episodes are **not** bucketed by trusting `date_str` blindly across travel or DST shifts. Instead, `/api/v1/resilience/*` endpoints accept `?tz=` query parameter or `X-Timezone` request header (validated via Python `zoneinfo.ZoneInfo`, defaulting to `"Europe/London"`), parse `onset_time` as an aware timestamp, convert to `ZoneInfo(tz)`, and extract `.date().isoformat()` as the episode's local `checkin_date`.

### 3. Existing Garmin Daily Metrics Table (`daily_biometrics`)
- **Authoritative Table:** `daily_biometrics` in `backend/db.py` (`date_str TEXT PRIMARY KEY`):
  - `hrv_last_night REAL` → exposed in Resilience API responses and charts as `hrv_overnight` (ms)
  - `avg_stress REAL` → exposed as `avg_stress` (`0–100` Garmin daily stress score, filtered against negative sentinel values)
- **Join Strategy:** Left-joined on `daily_biometrics.date_str = calendar_date` for any requested check-in or clinical-summary date range so missing wearable days render cleanly as `null` gaps.

### 4. Auth, CORS & Caching (`backend/main.py`)
- **Authentication Middleware:** All `/api/v1/resilience/*` routes fall under `/api/` and are automatically protected by `api_auth_and_cache_middleware` (`PULSE_API_SECRET` via `pulse_session` HttpOnly cookie, `Authorization: Bearer <secret>`, or `X-API-Key`).
- **CORS Update:** `CORSMiddleware` in `backend/main.py` currently restricts `allow_methods` to `["GET", "POST", "OPTIONS"]` and `allow_headers` to `["Authorization", "Content-Type", "X-API-Key"]`. Implementation **must** update `CORSMiddleware` to:
  - `allow_methods=["GET", "POST", "PUT", "OPTIONS"]`
  - `allow_headers=["Authorization", "Content-Type", "X-API-Key", "X-Timezone"]`
- **Cache Control:** Every response from `/api/v1/resilience/*` must explicitly emit `Cache-Control: no-store, private` (plus `Pragma: no-cache`, `Expires: 0` from existing middleware) so clinical/subjective logs are never cached by intermediaries or the service worker.

### 5. PDF Export (`backend/resilience_pdf.py`)
- **Zero-Dependency Pure-Python PDF 1.4 Generator:** PULSE deploys on Railway in a lightweight Python/Docker container (`railway.json`, `Dockerfile`). Running headless Chromium or Puppeteer would violate memory budgets and bloat container builds.
- `backend/resilience_pdf.py` generates a valid PDF 1.4 document using only Python standard library primitives (`zlib` stream compression, built-in Type1 `Helvetica` / `Helvetica-Bold`, vector paths for the pressure-gauge chart and bands) plus a browser `@media print` light-theme stylesheet fallback.

### 6. Theme Tokens (`css/theme/resilienceTokens.css`)
- **Zero-Hex CSS Invariant:** Existing frontend tests (`tests/test_diagnostics_frontend.js`) assert zero hardcoded `#hex` literals in `css/styles.css` after the diagnostics token marker.
- **Token Isolation:** `css/theme/resilienceTokens.css` is the **sole** file permitted to declare Resilience color values (`#14181C`, `#EEF2F6`, `#6B9E8A`, `#D4A359`, `#D9776C`, etc., plus `@media print` overrides). All component rules in `css/styles.css` (or `css/resilience.css`) and JS-generated inline styles must reference `var(--resilience-*)` custom properties exclusively.

### 7. Frontend Routing & Build Pipeline
- **Single-Page PWA Route:** FastAPI (`backend/main.py`) serves `static/index.html` for `/clinical-summary` alongside `/` and `/index.html`.
- **Client Handling:** `js/resilience.js` inspects `window.location.pathname` on boot and `popstate` events; navigating to `/clinical-summary` activates the Clinical Summary view directly without losing PWA state, and in-app triggers use `history.pushState`.
- **Asset Pipeline:** `index.html`, `sw.js` (`STATIC_ASSETS` + bumped `CACHE_NAME`), and `build.js` (which mirrors `css/`, `js/`, and `index.html` into `.vercel/output/static`, `dist`, `public`, and `backend/static`) must include `css/theme/resilienceTokens.css` and `js/resilience.js`.

---

## Core Product & UX Rules (Strict)

1. **Zero-Streak / Anti-Perfectionism Policy**
   - **Never** display consecutive-day streaks ("7-day streak!"), completion percentages ("82% logged"), missed-day badges, red warning dots for unlogged days, or guilt-inducing copy ("You missed yesterday").
   - Unlogged days appear silently as neutral gaps in charts and timelines.
   - Logging is framed as a **compassionate pressure check**, not a compliance chore.

2. **No Hardcoded Hex Leaks**
   - Every Resilience UI surface, border, pill, banner, chart stroke, and print rule **must** consume `var(--resilience-*)` tokens defined in `css/theme/resilienceTokens.css`.
   - Automated frontend tests must verify zero raw `#RGB` / `#RRGGBB` literals in any Resilience component CSS outside `css/theme/resilienceTokens.css`.

3. **WCAG AA/AAA & Colour-Blind Safety**
   - **Active `1–5` Pill Contrast:** Selected rating pills render `--resilience-text-on-fill` (`#14181C`) dark text on top of semantic fill backgrounds (`--resilience-steady` `#6B9E8A`, `--resilience-building` `#D4A359`, `--resilience-high-strain` `#D9776C`), yielding high contrast (`>= 5.8:1` to `>= 8.0:1`, AAA/AA compliant) rather than low-contrast white-on-amber.
   - **Never Color-Only:** Every status band (`Steady`, `Building`, `High Strain`) pairs color with an explicit text label. Clinical charts encode series with distinct line styles and markers (solid line + filled circle for `pressure_score`, dashed line for `hrv_overnight`, dotted line for `avg_stress`, hatched/striped vertical band + diamond/triangle marker for `episode_occurred`).
   - **Touch Targets & Motion:** All interactive rating pills, toggles, and action buttons enforce `min-width: 44px; min-height: 44px` tap targets. Zero flashing/strobing UI; all transitions respect `@media (prefers-reduced-motion: reduce)`.

4. **No Puppeteer / Chromium**
   - Server-side PDF generation uses `backend/resilience_pdf.py` (pure-Python PDF 1.4) exclusively. Browser print uses native `window.print()` styled via `@media print`.

---

## Shared Canonical Dictionary (`RESILIENCE_METRICS`)

Both backend (`backend/resilience_service.py`) and frontend (`js/resilience.js`) share the exact canonical metric keys, labels, prompts, and `1–5` scale anchors below.

### 1. The 6 Subjective Load Metrics (`1–5` Integer Scale)

| Order | Key | Short Label | Evening Check-In Prompt |
| :---: | :--- | :--- | :--- |
| 1 | `broken_sleep` | Broken Sleep | *Woke repeatedly, unrefreshing sleep, or woke wired/tired* |
| 2 | `deep_fatigue` | Deep Fatigue | *Heavy physical or mental depletion beneath the surface* |
| 3 | `push_through_urge` | Push-Through Urge | *Feeling driven to override fatigue and keep pushing* |
| 4 | `mask_withdrawal` | Mask / Withdrawal | *Masking how stretched you feel or pulling back from people* |
| 5 | `brain_fog_edge` | Brain Fog / On Edge | *Mental fuzziness, sensory edge, or low stress tolerance* |
| 6 | `inner_critic` | Inner Critic | *Harsh self-talk, guilt over resting, or internal pressure* |

### 2. Canonical `1–5` Scale Descriptions

| Rating | Anchor Label | Meaning |
| :---: | :--- | :--- |
| **1** | Minimal | Barely present or none today |
| **2** | Mild | Noticeable in moments, easily managed |
| **3** | Moderate | Clear background weight across parts of the day |
| **4** | Heavy | Persistent strain shaping energy or focus |
| **5** | Intense | Overwhelming or near-limit load today |

### 3. Composite `pressure_score` Bands (`6–30`)

`pressure_score = broken_sleep + deep_fatigue + push_through_urge + mask_withdrawal + brain_fog_edge + inner_critic`

| Score Range | Band Key | Display Label | Token | Operational Meaning |
| :---: | :--- | :--- | :--- | :--- |
| **6 – 12** | `steady` | **Steady** | `--resilience-steady` | Baseline headroom; normal training/daily rhythm |
| **13 – 19** | `building` | **Building** | `--resilience-building` | Accumulating internal load; monitor pacing & recovery |
| **20 – 30** | `high_strain` | **High Strain** | `--resilience-high-strain` | High nervous-system pressure; triggers passive deload advisory |

---

## Phase 1: Database Schema, Triggers & Theme Tokens

### 1.1 SQLite Schema (`backend/db.py` in `_init_db_unlocked()`)

```sql
CREATE TABLE IF NOT EXISTS daily_resilience_checkins (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    checkin_date TEXT NOT NULL,                  -- YYYY-MM-DD in user's local timezone
    timezone TEXT NOT NULL DEFAULT 'Europe/London',
    broken_sleep INTEGER NOT NULL CHECK (broken_sleep BETWEEN 1 AND 5),
    deep_fatigue INTEGER NOT NULL CHECK (deep_fatigue BETWEEN 1 AND 5),
    push_through_urge INTEGER NOT NULL CHECK (push_through_urge BETWEEN 1 AND 5),
    mask_withdrawal INTEGER NOT NULL CHECK (mask_withdrawal BETWEEN 1 AND 5),
    brain_fog_edge INTEGER NOT NULL CHECK (brain_fog_edge BETWEEN 1 AND 5),
    inner_critic INTEGER NOT NULL CHECK (inner_critic BETWEEN 1 AND 5),
    pressure_score INTEGER GENERATED ALWAYS AS (
        broken_sleep + deep_fatigue + push_through_urge +
        mask_withdrawal + brain_fog_edge + inner_critic
    ) STORED,
    episode_occurred INTEGER NOT NULL DEFAULT 0 CHECK (episode_occurred IN (0, 1)),
    notes TEXT NOT NULL DEFAULT '',
    logged_at TEXT NOT NULL,                     -- Aware ISO-8601 timestamp of initial log
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (user_id, checkin_date)
);

CREATE INDEX IF NOT EXISTS idx_resilience_checkins_user_date
    ON daily_resilience_checkins (user_id, checkin_date DESC);

CREATE TRIGGER IF NOT EXISTS trg_resilience_checkins_updated_at
AFTER UPDATE ON daily_resilience_checkins
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE daily_resilience_checkins
    SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = OLD.id;
END;

CREATE TABLE IF NOT EXISTS workout_deload_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    workout_date TEXT NOT NULL,                  -- YYYY-MM-DD local date
    trigger_reason TEXT NOT NULL,                -- e.g. 'high_strain_today', 'sustained_building', 'recent_episode'
    pressure_score_at_trigger INTEGER,
    action_taken TEXT NOT NULL CHECK (action_taken IN ('shown', 'accepted', 'overridden')),
    override_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (user_id, workout_date)
);

CREATE INDEX IF NOT EXISTS idx_deload_events_user_date
    ON workout_deload_events (user_id, workout_date DESC);

CREATE TRIGGER IF NOT EXISTS trg_deload_events_updated_at
AFTER UPDATE ON workout_deload_events
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE workout_deload_events
    SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = OLD.id;
END;
```

**Design Notes:**
- `updated_at` uses ISO-8601 UTC with millisecond precision (`%Y-%m-%dT%H:%M:%fZ`) for reliable optimistic-concurrency comparisons (`expected_updated_at`).
- All write helpers in `backend/db.py` explicitly set `updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')` on `UPDATE` or rely on `trg_*_updated_at` so every mutation produces a strictly newer `updated_at` value.
- `notes` is capped at 1,000 characters in Pydantic validation and sanitized against CSV formula injection on export.

### 1.2 Theme Tokens (`css/theme/resilienceTokens.css`)

`css/theme/resilienceTokens.css` defines the complete dark-mode palette and `@media print` light-mode override palette:

- **Dark Surface & Text Tokens:**
  - `--resilience-surface`: `#14181C`
  - `--resilience-card`: `#1C2228`
  - `--resilience-card-elevated`: `#212830`
  - `--resilience-text-primary`: `#EEF2F6`
  - `--resilience-text-muted`: `#A7B4C2`
  - `--resilience-text-on-fill`: `#14181C`
  - `--resilience-pill-idle-bg`: `#252D35`
  - `--resilience-pill-idle-border`: `#3A4550`
  - `--resilience-focus-ring`: `#8AB4F8`
  - `--resilience-border`: `#2F3943`
  - `--resilience-banner-bg`: `#1F262D`
  - `--resilience-sheet-backdrop`: `rgba(10, 14, 18, 0.72)`
- **Semantic Band & Chart Tokens:**
  - `--resilience-steady`: `#6B9E8A` (print: `#2E6B56`)
  - `--resilience-building`: `#D4A359` (print: `#8A5A10`)
  - `--resilience-high-strain`: `#D9776C` (print: `#A63A32`)
  - `--resilience-chart-grid`: `#2C353F` (print: `#CBD5E1`)
  - `--resilience-chart-hrv`: `#7FB3D5` (print: `#1D4ED8`)
  - `--resilience-chart-stress`: `#C792EA` (print: `#6D28D9`)
  - `--resilience-episode-band`: `rgba(217, 119, 108, 0.18)` (print: `rgba(166, 58, 50, 0.12)`)
  - `--resilience-episode-stripe`: `rgba(217, 119, 108, 0.42)` (print: `rgba(166, 58, 50, 0.35)`)

---

## Phase 2: Backend API Endpoints & 72h Pre-Episode ($E, P, B$) Math

All endpoints live under `/api/v1/resilience/*` in `backend/main.py` (backed by `backend/resilience_service.py`), require standard PULSE authentication, validate `checkin_date` (`YYYY-MM-DD`, cannot exceed tomorrow in `ZoneInfo(tz)` to permit late-night/timezone edge checks, or strictly `<= local_today`), and attach `Cache-Control: no-store, private`.

### 2.1 Timezone Resolution Helper
- Resolve `tz` from `?tz=` query param, else `X-Timezone` header, else `"Europe/London"`.
- Validate with `ZoneInfo(tz_name)`; invalid IANA names return `422 Unprocessable Entity`.

### 2.2 Endpoint Contracts

#### 1. `PUT /api/v1/resilience/checkins/{checkin_date}`
Upserts a daily evening check-in for `checkin_date` (`YYYY-MM-DD`).
- **Request Body:**
  ```json
  {
    "broken_sleep": 3,
    "deep_fatigue": 4,
    "push_through_urge": 3,
    "mask_withdrawal": 2,
    "brain_fog_edge": 4,
    "inner_critic": 3,
    "episode_occurred": false,
    "notes": "Long focus block; felt wired by 18:00",
    "timezone": "Europe/London",
    "expected_updated_at": "2026-12-17T22:10:04.123Z"
  }
  ```
- **Concurrency & Conflict Semantics (`409 Conflict`):**
  - If a row already exists for `('default', checkin_date)` and `expected_updated_at` is provided **and** `expected_updated_at != row.updated_at`, return `409 Conflict` with:
    ```json
    {
      "detail": "Check-in was updated elsewhere",
      "code": "CONFLICT_UPDATED_AT",
      "server_record": { ... }
    }
    ```
  - If no row exists and `expected_updated_at` is non-null (edge case: deleted remotely), return `409 Conflict` with `"server_record": null`.
  - If `expected_updated_at` is omitted on initial create when a row already exists on the server, return `409 Conflict` with `"server_record"` so offline replays never silently overwrite an existing device's entry without user confirmation.
- **Response (`200 OK`):** Full normalized check-in object including server-computed `pressure_score`, `pressure_band` (`steady` | `building` | `high_strain`), `episode_occurred` (also `true` if `paroxysmal_episodes` has an episode bucketed to `checkin_date`), `episodes_on_date` count, `updated_at`, and `deload_status`.

#### 2. `POST /api/v1/resilience/checkins/{checkin_date}/quick-log-episode`
One-tap sync action from the Evening Check-In Episode Sheet. Creates a `paroxysmal_episodes` record (reusing `db.create_paroxysmal_episode` + `db.claim_idempotency_key` for `client_event_id`) and sets `episode_occurred = 1` on `daily_resilience_checkins` if a check-in row exists for `checkin_date`.
- **Request Body:**
  ```json
  {
    "onset_time": "2026-12-17T19:40:00+00:00",
    "severity": "moderate",
    "symptoms": ["dizziness_vertigo", "brain_fog"],
    "triggers": ["poor_sleep"],
    "notes": "Logged via evening resilience check-in",
    "client_event_id": "resil-ep-2026-12-17-1"
  }
  ```
- **Defaults:** If `onset_time` is omitted, defaults to `checkin_date` at `12:00:00` in `ZoneInfo(tz)` (or current local time if `checkin_date == local_today`).
- **Response (`201 Created` or `200 OK` on idempotent replay):** `{ "episode": { ... }, "checkin_date": "YYYY-MM-DD", "episode_occurred": true }`.

#### 3. `GET /api/v1/resilience/checkins`
Fetches daily check-ins, bucketed episodes, and Garmin biometrics over a date range.
- **Query Params:** `from` (`YYYY-MM-DD`, default `today - 29d`), `to` (`YYYY-MM-DD`, default `today`), `tz` (default `Europe/London`). Max span bounded to `365` days.
- **Data Joining:**
  - Queries `daily_resilience_checkins` between `from` and `to`.
  - Queries `paroxysmal_episodes` with a `±1 day` UTC buffer around `[from, to]`, parses each `onset_time`, converts to `ZoneInfo(tz)`, and buckets into local `date_str` inside `[from, to]`.
  - Queries `daily_biometrics` between `from` and `to`, mapping `hrv_last_night` → `hrv_overnight` and filtering `avg_stress` (`>= 0`).
- **Response (`200 OK`):**
  ```json
  {
    "from": "2026-11-18",
    "to": "2026-12-17",
    "timezone": "Europe/London",
    "metrics_catalog": [ ... ],
    "days": [
      {
        "date": "2026-12-17",
        "checkin": { ... } | null,
        "episode_occurred": true,
        "episodes": [ { "id": "...", "onset_time": "...", "severity": "moderate" } ],
        "biometrics": { "hrv_overnight": 44.0, "avg_stress": 34.0 }
      }
    ]
  }
  ```

#### 4. `GET /api/v1/resilience/deload-status`
Evaluates passive workout deload guidance for `workout_date` (query param `?date=YYYY-MM-DD`, defaults to local today in `ZoneInfo(tz)`).
- **Trigger Rules (Evaluated in Priority Order):**
  1. `recent_episode`: An episode occurred on `workout_date` or `workout_date - 1d` (from `paroxysmal_episodes` or `daily_resilience_checkins.episode_occurred = 1`).
  2. `high_strain_today`: Most recent check-in (`workout_date` or `workout_date - 1d` evening check-in) has `pressure_score >= 20` (`High Strain`).
  3. `sustained_building`: At least `2` of the trailing `3` days (`workout_date - 3d .. workout_date - 1d` or including today) have `pressure_score >= 18`.
- **Override State:** Looks up `workout_deload_events` for `('default', workout_date)`. If `action_taken == 'overridden'`, sets `is_overridden: true` and suppresses the intrusive banner while leaving a subtle indicator available.
- **Response (`200 OK`):**
  ```json
  {
    "workout_date": "2026-12-18",
    "deload_recommended": true,
    "trigger_reason": "high_strain_today",
    "pressure_score": 22,
    "pressure_band": "high_strain",
    "recommendation": {
      "headline": "High internal load — consider an easier session today",
      "guidance": "Swap heavy top sets for lighter technique work (-25% volume, RPE <= 7) or Zone 2 mobility.",
      "volume_modifier_pct": -25,
      "rpe_cap": 7
    },
    "is_overridden": false,
    "event": null
  }
  ```

#### 5. `POST /api/v1/resilience/deload-override`
Records user acknowledgment or override for `workout_date` in `workout_deload_events`.
- **Request Body:**
  ```json
  {
    "workout_date": "2026-12-18",
    "action_taken": "overridden",
    "trigger_reason": "high_strain_today",
    "pressure_score_at_trigger": 22,
    "override_reason": "Feeling physically fine once warmed up"
  }
  ```
- **Validation:** `action_taken` must be `'shown' | 'accepted' | 'overridden'`. Upserts on `UNIQUE(user_id, workout_date)`.
- **Response (`200 OK`):** Updated `workout_deload_events` record + refreshed `deload_status`.

#### 6. `GET /api/v1/resilience/clinical-summary`
Computes the clinical review dataset over `[from, to]` (default trailing `30` days, bounded `7–365` days) in `ZoneInfo(tz)`.
- **Includes:**
  - `summary_window`: `{ from, to, timezone, total_days, logged_days, episode_days_count, pre_episode_days_count, baseline_days_count }`
  - `pre_episode_analysis`: Exact $E$, $P$, $B$ comparative stats (see Section 2.3 below)
  - `daily_series`: Chronological array of `{ date, pressure_score, pressure_band, metrics, episode_occurred, episode_count, window_tag ('E'|'P'|'B'|null), hrv_overnight, avg_stress, notes }`
  - `episodes`: Detailed list of bucketed episodes in the window (`id`, `local_date`, `onset_time`, `severity`, `symptoms`, `triggers`, `notes`)
  - `clinical_disclaimer`: Neutral non-diagnostic copy.

#### 7. `GET /api/v1/resilience/clinical-summary/export`
Exports the clinical summary in `?format=pdf|csv|json` (default `pdf`) for `[from, to]` and `tz`.
- **`format=pdf`:** Invokes `backend/resilience_pdf.generate_clinical_summary_pdf(summary_data)` returning `application/pdf` with `Content-Disposition: attachment; filename="pulse-resilience-summary-{from}-to-{to}.pdf"`.
- **`format=csv`:** Exports daily rows + metrics + Garmin HRV/stress + episode flags, with leading `=`, `+`, `-`, `@`, `\t`, `\r` characters neutralized via `'` prefix (matching PULSE's CSV injection guard).
- **`format=json`:** Returns `allow_nan=False` formatted JSON attachment.

---

### 2.3 72-Hour Pre-Episode ($E, P, B$) Mathematical Specification

Let $D = [d_{\text{from}}, d_{\text{to}}]$ be the calendar dates in the requested analysis window (in `ZoneInfo(tz)`), and let $D_{\text{logged}} \subseteq D$ be the subset of dates that have a `daily_resilience_checkins` entry.

1. **Episode Day Set ($E$):**
   $$E = \{ d \in D \mid \text{has\_episode}(d) \}$$
   where $\text{has\_episode}(d)$ is true if **either** at least one `paroxysmal_episodes` row maps its `onset_time` in `ZoneInfo(tz)` to $d$, **or** `daily_resilience_checkins` for $d$ has `episode_occurred = 1`.
   *(Note: To properly classify $d_{\text{from}} .. d_{\text{from}}+2$, the backend also checks episodes up to `d_to + 3d`? Specifically, to know if a day $x \in D$ precedes an episode that occurs on $d_{\text{to}}+1 .. d_{\text{to}}+3$, the episode query extends to `d_to + 3d` when building $P$, while reporting episode counts strictly for $d \in D$.)*

2. **72-Hour Pre-Episode Window ($P$):**
   $$P_{\text{candidates}} = \bigcup_{d \in E_{\text{extended}}} \{ d - 3\text{ days},\; d - 2\text{ days},\; d - 1\text{ day} \}$$
   $$P = (P_{\text{candidates}} \cap D_{\text{logged}}) \setminus E$$
   Any day that itself had an episode is excluded from $P$ so acute-day ratings never contaminate pre-episode prodrome averages.

3. **Baseline Window ($B$):**
   $$B = D_{\text{logged}} \setminus (E \cup P)$$
   All logged days in the analysis window that are neither episode days nor within 72 hours preceding an episode.

4. **Comparative Statistics (Computed for `pressure_score`, each of the 6 metrics, `hrv_overnight`, and `avg_stress`):**
   - For any variable $X$:
     - $\mu_P = \frac{1}{|P_X|} \sum_{d \in P_X} X_d$ (when $|P_X| \ge 1$, else `null`)
     - $\mu_B = \frac{1}{|B_X|} \sum_{d \in B_X} X_d$ (when $|B_X| \ge 1$, else `null`)
     - $\mu_E = \frac{1}{|E_X|} \sum_{d \in E_X} X_d$ (when $|E_X| \ge 1$, else `null`)
     - $\Delta_{P-B} = \mu_P - \mu_B$ (rounded to 2 decimals)
     - $\text{pct\_change}_{P-B} = \left(\frac{\mu_P - \mu_B}{\mu_B}\right) \times 100$ (when $\mu_B > 0$)
   - **Sufficiency Guard:** `has_sufficient_comparison = (len(P_logged) >= 2 and len(B_logged) >= 3)`. When false, the UI/PDF displays the observed counts neutrally ("Insufficient baseline or pre-episode samples for pattern comparison yet") rather than exaggerating small-$N$ noise.
   - **Top Prodrome Drivers:** Metrics in `RESILIENCE_METRICS` sorted descending by $\Delta_{P-B}$ (filtering $\Delta_{P-B} > 0$), surfacing the top 2–3 subjective load signals that tended to rise in the 72h prior to episodes.

---

## Phase 3: Mobile Evening Check-In, Offline Queue & Passive Deload Banner

### 3.1 Mobile Evening Check-In Card (`js/resilience.js` + `index.html`)
- **Placement:** Accessible as a dedicated calm card on the Today dashboard (below primary biometric status, collapsible once logged for the target date) and via a quick-access action.
- **Smart `00:00–03:59` Local-Time Date Default:**
  - When local time (`new Date()`) is between `00:00` and `03:59`, `getDefaultCheckinDate()` automatically targets **yesterday** (`local_today - 1 day`) because late-night check-ins reflect the ending waking day.
  - Displays a clear pill switcher: `Logging for Yesterday (YYYY-MM-DD)` with a 1-tap toggle to `Switch to Today` (and a compact date picker for reviewing/editing past days without any missed-day badges).
- **Accessible `1–5` Segmented Controls:**
  - Each of the 6 `RESILIENCE_METRICS` renders a label, subtle prompt, and 5 horizontally balanced segmented buttons (`1` to `5`) using `role="radiogroup"` and `role="radio" aria-checked="true|false"`.
  - Every button satisfies `min-width: 44px; min-height: 44px;`.
  - Active pill fill corresponds to its pressure intensity (`1–2` → `--resilience-steady`, `3` → `--resilience-building`, `4–5` → `--resilience-high-strain`) with `--resilience-text-on-fill` (`#14181C`) text and `--resilience-focus-ring` focus outline.
- **Live Pressure Gauge:**
  - Updates immediately as pills are tapped (`6–30`), showing numeric score + band text label (`Steady` / `Building` / `High Strain`) + horizontal progress bar using `--resilience-*` tokens.
- **Episode Sync Sheet:**
  - Includes a binary toggle: *"Did you experience an episode on this day?"* (`No` / `Yes`).
  - If episodes already exist in `paroxysmal_episodes` for that date, displays them as read-only pills and sets `episode_occurred = true`.
  - Tapping `Yes` (when none logged yet) opens a lightweight **Episode Sync Sheet** allowing either:
    1. Quick-logging an episode (`POST /api/v1/resilience/checkins/{date}/quick-log-episode`) with severity, optional onset time, and symptom chips, OR
    2. Marking the day's `episode_occurred` flag directly if already tracked externally.
- **Anti-Perfectionism Copy:** Save button reads `"Save Pressure Check"` (or `"Update Check-In"`). Confirmation toast uses calm neutral language (`"Pressure check saved"`), never streak counts.

### 3.2 IndexedDB Offline Queue & `409 Conflict` Handling (`js/resilience.js`)
- **Database:** `indexedDB` database `pulse_resilience_offline_v1`, object store `pending_mutations` (keyPath: `id`, index on `checkin_date`).
- **Cached Snapshot:** Latest fetched check-ins stored in `localStorage` (`pulse_resilience_cache_v1`) or IndexedDB `checkin_cache` store for instant offline rendering.
- **Write Flow:**
  1. Attempt `PUT /api/v1/resilience/checkins/{date}` (including `expected_updated_at` from cached record, if any) or `POST .../quick-log-episode` / `POST .../deload-override`.
  2. On network failure (`TypeError` / `navigator.onLine === false`) or `5xx` server error: enqueue mutation into `pending_mutations` with `created_at`, `attempts`, `payload`, and `expected_updated_at`. Show calm subtle status: `"Saved locally — will sync when online"`.
- **Replay & `409 Conflict` Resolution:**
  - Triggers automatically on `window.addEventListener('online', ...)`, `document.visibilitychange` (when `visible`), and app startup.
  - Sequential FIFO replay per `checkin_date`.
  - If the server returns `409 Conflict` (`CONFLICT_UPDATED_AT`):
    - Pause replay for that item and present a non-alarming **Sync Conflict Sheet** comparing:
      - **This Device** (local `pressure_score`, timestamp, notes)
      - **Saved on Server** (`server_record.pressure_score`, `server_record.updated_at`, `server_record.notes`)
    - User chooses **"Keep This Device's Version"** (resubmits `PUT` with `expected_updated_at = server_record.updated_at`) or **"Use Server Version"** (discards queued local mutation and refreshes cache).

### 3.3 Passive Workout Deload Banner (`js/resilience.js` + `js/workout-verdict.js`)
- **Non-Blocking Placement:** Rendered cleanly at the top of the Today / Workout view when `deload_recommended === true` and `is_overridden === false`.
- **Visual Rules:** Uses `--resilience-banner-bg`, `--resilience-building` or `--resilience-high-strain` left accent border + explicit text badge (`Building` / `High Strain` / `Recent Episode`), `--resilience-text-primary`, and zero alarmist icons or flashing borders.
- **Actions:**
  1. **"Adjust Today's Session"** (`action_taken: 'accepted'`): Applies the suggested volume/RPE modifier (`-25%` volume / RPE `<= 7` cap) in the active workout session UI and posts `POST /api/v1/resilience/deload-override`.
  2. **"Train as planned"** (`action_taken: 'overridden'`): Immediately dismisses the banner for `workout_date` and posts `POST /api/v1/resilience/deload-override` (queued offline if unreachable). Zero guilt or friction.

---

## Phase 4: Clinical Summary View (`/clinical-summary`) & PDF/Print Export

### 4.1 Routing & Navigation (`backend/main.py`, `js/resilience.js`, `index.html`)
- **Backend Route:** `backend/main.py` serves `static/index.html` for `@app.get("/clinical-summary")` (matching `/` and `/index.html`).
- **Frontend SPA Router:** `js/resilience.js` hooks `window.location.pathname === '/clinical-summary'` on `DOMContentLoaded` and `popstate`, toggling the `#clinicalSummaryView` container cleanly and providing a `"← Back to Today"` navigation button (`history.pushState({}, '', '/')`).
- **Entry Points:** Link button `"Clinical Summary"` inside the Evening Check-In card footer and Autonomic Tracker modal.

### 4.2 Clinical Summary Screen Layout (`/clinical-summary`)
1. **Header & Controls:**
   - Title: `Resilience & Episode Clinical Summary`
   - Range Selector pills (`14D`, `30D`, `90D`) + custom `From` / `To` date inputs (all `>= 44px` height)
   - Export actions: **"Download PDF"** (triggers `GET /api/v1/resilience/clinical-summary/export?format=pdf...`), **"Print View"** (`window.print()`), and **"Export CSV"**.
   - **Non-Diagnostic Banner:** Neutral clinical context statement noting that data reflects self-reported subjective pressure and Garmin consumer biometrics (`hrv_overnight`, `avg_stress`) and is intended as a structured aid for clinician discussion, not a diagnostic tool.
2. **72-Hour Pre-Episode ($P$ vs $B$) Comparison Cards:**
   - Displays counts: `Episode Days (E)`, `72h Pre-Episode Days (P)`, `Baseline Days (B)` (and total logged days, **no** missed-day percentages or streak metrics).
   - Summary delta cards for `Pressure Score`, `Overnight HRV (ms)`, `Daily Avg Stress`, and the top elevated subjective metrics in $P$ vs $B$ (e.g., `Broken Sleep: 4.1 in 72h pre-episode vs 2.3 baseline (+1.8)`).
3. **Multi-Layer Clinical Timeline Chart (Accessible SVG):**
   - **Primary Series:** `pressure_score` (`6–30`) drawn as a solid line (`--resilience-text-primary` / band-colored segments) with filled circular nodes (`r=4`), horizontal band reference lines at `12` (`Steady`/`Building`) and `19` (`Building`/`High Strain`), and `--resilience-chart-grid` gridlines.
   - **Episode Markers:** Vertical translucent band (`--resilience-episode-band` + diagonal stripe `--resilience-episode-stripe`) and a distinct diamond/triangle marker above the axis with text tag `"EP"` for every day in $E$.
   - **72h Pre-Episode Highlight:** Subtle shaded/bracketed window label `"72h Pre"` beneath days in $P$.
   - **Wearable Overlays (Toggleable):**
     - `hrv_overnight` (ms): dashed line (`stroke-dasharray="6 4"`, `--resilience-chart-hrv`) on secondary right axis.
     - `avg_stress` (`0–100`): dotted line (`stroke-dasharray="2 4"`, `--resilience-chart-stress`).
   - **Gaps:** Unlogged days break the `pressure_score` path cleanly (`null` gap) rather than interpolating across missing days.
4. **Structured Timeline Table:**
   - Reverse-chronological table of days in range showing Date, Window Tag (`Episode`, `72h Pre`, `Baseline`, or `—`), `Pressure Score` + Band Label, top elevated metrics, `HRV` / `Stress`, and Reflection/Episode Notes.

### 4.3 Pure-Python PDF 1.4 Specification (`backend/resilience_pdf.py`)
- **Zero External Dependencies:** Uses only Python stdlib (`zlib`, `datetime`, `io`, `math`).
- **Page Geometry:** A4 portrait (`595.28 x 841.89 pt`), `36 pt` margins, clean light-print palette matching `css/theme/resilienceTokens.css` `@media print` values (`#14181C` primary text, `#475569` muted text, `#CBD5E1` borders, `#2E6B56` steady, `#8A5A10` building, `#A63A32` high strain / episode, `#1D4ED8` HRV, `#6D28D9` stress).
- **Document Structure:**
  1. **Page 1 Header:** Title, date range, timezone, generation timestamp, and non-diagnostic clinical notice box.
  2. **72h Pre-Episode ($P$ vs $B$) Summary Table:** Side-by-side table of $P$ mean, $B$ mean, $\Delta$, and sample sizes ($|E|, |P|, |B|$) for `pressure_score`, all 6 `RESILIENCE_METRICS`, `hrv_overnight`, and `avg_stress`.
  3. **Vector Timeline Chart:** PDF vector operators (`m`, `l`, `S`, `re`, `f`, `d`) rendering the `pressure_score` trajectory, `Steady`/`Building`/`High Strain` threshold dashed rules, episode shaded columns + diamond markers, and optional HRV dashed overlay.
  4. **Paginated Daily & Episode Log Table:** Automatic page-break calculation when vertical cursor `y < 60 pt`, repeating table headers on continuation pages, and footer page numbering (`Page X of Y`).

### 4.4 `@media print` Fallback (`css/styles.css` + `css/theme/resilienceTokens.css`)
- Hides app chrome (`.app-header`, floating rest pill, bottom tabs, export buttons, mobile check-in controls).
- Forces `background: var(--resilience-surface)` (`#FFFFFF`) and `color: var(--resilience-text-primary)` (`#14181C`) via `@media print` token overrides in `css/theme/resilienceTokens.css`.
- Sets `break-inside: avoid` on summary cards, chart SVG, and table rows.

---

## Verification & Test Plan

1. **Backend Unit & Integration Tests (`tests/test_resilience_backend.py`):**
   - Schema initialization (`daily_resilience_checkins`, `workout_deload_events`), `GENERATED ALWAYS AS` `pressure_score` accuracy, and `AFTER UPDATE` `updated_at` trigger behavior.
   - `PUT /checkins/{date}` create, update, and `409 Conflict` on stale `expected_updated_at`.
   - Timezone-aware bucketing of `paroxysmal_episodes.onset_time` across UTC/BST/travel (`?tz=` and `X-Timezone`).
   - Exact 72h Pre-Episode ($E, P, B$) math verification (including overlapping pre-episode windows and exclusion of $E$ days from $P$).
   - `deload-status` trigger priority (`recent_episode`, `high_strain_today`, `sustained_building`) and `deload-override` persistence.
   - PDF 1.4 export validity (`%PDF-1.4` header, `%%EOF` trailer, multi-page pagination), CSV formula-injection neutralization, and `Cache-Control: no-store, private` headers on all `/api/v1/resilience/*` routes.
2. **Frontend Tests (`tests/test_resilience_frontend.js` + existing VM suites):**
   - Zero-Hex CSS invariant check across `css/styles.css` and any Resilience stylesheets (confirming all colors resolve from `css/theme/resilienceTokens.css`).
   - Smart `00:00–03:59` yesterday default date logic, `RESILIENCE_METRICS` dictionary parity, pressure band mapping (`6–12`, `13–19`, `20–30`), IndexedDB offline queue enqueue/replay + `409 Conflict` state transitions, and zero-streak/anti-perfectionism assertion (no streak counters in rendered DOM).
   - Asset sync check: `index.html`, `sw.js`, and `node build.js` output verification.
