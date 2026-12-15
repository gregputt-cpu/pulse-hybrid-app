# PULSE Hybrid Athlete OS v6.40 — Red Overtime Timer, Today 3-Sub-Tab Restructure & Cleanup

*   **Author:** Greg Putt
*   **Status:** Approved
*   **Date:** 2026-12-15

--------------------------------------------------------------------------------

## Overview

PULSE Hybrid Athlete OS `v6.40` resolves three daily friction points in the mobile PWA (360–390px viewports):

1. **Red `+MM:SS` Overtime Timer (`kb_flow` & `amrap` inline conditioning timers):** Prevents losing an in-progress final round when the countdown reaches `00:00` by switching into a bounded red count-up overtime mode (`+00:01` up to `+03:00`) backed by a `00:00` `localStorage` snapshot and one-tap concrete-total finish buttons.
2. **Today Tab 3-Sub-Tab Restructure (`Action` | `Coach` | `Vitals`) & Minimised Completed Workout:** Cuts vertical scrolling on `#tab-today` from ~4–5 mobile screens down to ~1 screen per subview by adopting the Fuel tab's CSS-toggled subview architecture, decoupling continuous Daily Steps and active training alerts from the collapsed completed workout receipt, and minimising today's completed workout once training is finished for the day (unless a second session is recommended).
3. **Today & Boot Cleanup:** Removes unused/duplicate Today chrome (Today's `+500ml` hydration button and the bottom `Garmin Cloud Sync` card), converts `#todayMacroRemainingPill` into a direct Fuel (`Today` subview) shortcut, fixes a rest-day mislabeling defect, and suppresses the noisy `"Restored in-progress workout session"` boot toast and `'🔄 Restored'` badge when zero work has been recorded while still restoring custom or swapped plans silently.

## The Problem

1. **Hard-stop timer cutoff drops the final round:** In `js/workout-player.js`, `_stepInlineTimerSeconds()` immediately halts and logs `kb_flow` and `amrap` workouts the instant `secsLeft` hits `0`. When an athlete is 10–30 seconds from finishing a kettlebell flow round at the buzzer, the session closes before they can tap `+1 Round`.
2. **Excessive Today tab vertical sprawl & monolithic DOM rendering:** `#tab-today` (`index.html`) stacks 12 vertical blocks above and inside a single monolithic `#todayTrainingDynamicSlot` dump (`js/workout-verdict.js`). Users scroll past four biometric/scale cards to reach today's workout decision, and once today's workout is done, a large completed-session card still dominates the screen. Meanwhile, `#tab-today` carries an inline `padding: 14px 16px 85px` override that misaligns with sibling tabs and clips beneath `#floatingRestPill`.
3. **Spurious boot restore toast & dead Today chrome:** Browsing or previewing workouts writes a zero-work `pulse_active_session` record to `localStorage`, causing every subsequent same-day reload to display `"🔄 Restored in-progress workout session"` (occluding top status chips) and stamp `'🔄 Restored'`. Today also displays an unused `+500ml` hydration button and a bottom `Garmin Cloud Sync` banner that duplicates `#syncFreshnessStrip` and `#btnHeaderSync`.

## Goals

*   Keep `kb_flow` and `amrap` inline workouts active past `00:00` in red `+MM:SS` overtime across both the inline player (`#setRows`) and the Full-Screen KB Flow Stage HUD (`#kbFlowStageOverlay`), with silent cancellation of both KB and global rest timers, concrete-total finish buttons (`Finish with N+1 Round(s) (+1)` and `Finish with N Round(s)` / `Discard (0 Rounds)`), swipe/navigation/reset/pause protection, a `0`-round expiry abort guard, and a wall-clock `+03:00` (180s) auto-finalize cap reverting to the `00:00` snapshot.
*   Split `#tab-today` into three CSS-toggled mounted subviews (`Action` | `Coach` | `Vitals`) with ARIA tablist semantics, keeping all existing Vitals and Coach DOM IDs mounted and live-updated.
*   Keep `Action` near one mobile screen: a 2-tier Compact Glance Strip synced from a single helper across biometric mutation paths, pinned medical/autonomic safety banners above the switchable panels, Today's Training collapsed via a native `<details data-details-key="today_completed_workout">` when done for the day (remaining expanded pre-workout or when `roomForMore && secondSession`), standalone Daily Steps outside the collapsed receipt, and a compact 2-line Evening Close-Out & Tomorrow Preview strip jumping straight to `Coach`.
*   Move Weekly Hybrid Scorecard (including Daily Baseline Habits: Creatine, Electrolytes, Mobility, plus all three 7-day ledger metrics), Intraday/Evening Close-Out detail, static Overall Coach Assessment, and Tomorrow's Training Forecast (rendered both pre- and post-workout) into `Coach`, and move full Readiness Ring, 3-Pillar Gauges, 7D Sparklines, Renpho BIA, and read-only 72h Muscle Recovery Map into `Vitals`.
*   Remove Today's `+500ml` hydration button and bottom Garmin Cloud Sync banner (plus dead JS/CSS writers), turn `#todayMacroRemainingPill` into a Fuel (`Today` subview) button, fix logged Rest Days so they render `"Rest / Recovery Day Logged"` with zero phantom duration/burn, and gate the restore toast and `'🔄 Restored'` badge on a canonical `hasLoggedSessionWork()` helper while keeping silent plan restoration intact.
*   Pass all 11 backend and frontend test suites (including all three EOF zero-hex CSS checks and atomic `v6.40` PWA/Service Worker cache parity).

## Non-Goals

*   **Post-finish conditioning round editing (`+/-` after finalization):** Out of scope; rare edge case once the red overtime flow captures in-progress final rounds.
*   **Unbounded overtime without a cap:** Out of scope; forgotten timers would drain Wake Lock battery, inflate session duration/calorie estimates, and leave sessions unfinalized.
*   **Two-step overtime finish (`+1 Round` followed by separate `Finish & Save`):** Out of scope; adds tap friction and double-count risk when fatigued post-buzzer.
*   **Overtime on `emom`, `interval`, `for_time`, `steady`, or the standalone Timer tab (`#trainViewTimer`):** Out of scope; existing automatic stop behavior (`tests/test_v61_frontend.js` `PASS [15]`) remains unchanged.
*   **Removing `quickAddHydration()` from the Fuel tab:** Out of scope; Fuel hydration controls remain untouched.
*   **2-sub-tab Today layout, single-page drawers without sub-tabs, minimalist `Action` without the 2-line Evening/Tomorrow strip, Daily Baseline Habits on `Action`, or promoting full Coach Assessment onto `Action` post-workout:** Out of scope; Option 1 (`Action | Coach | Vitals`) with the compact Evening/Tomorrow strip and habits in `Coach` was selected for screen density.
*   **Retiring duplicated Sparklines/Coach/Renpho cards on `#tab-body`:** Deferred out of `v6.40` to limit blast radius.

## Open Questions

None.

## Critical User Journeys (CUJs)

### CUJ 1: Finishing a Final KB Flow Round in Red Overtime

*   **Given**: The athlete is running a 20:00 `kb_flow` workout (inline or Full-Screen KB Flow Stage HUD) with 8 completed rounds and `00:05` remaining.
*   **When**: The countdown reaches `00:00`, the athlete finishes the last 25 seconds of Round 9, and taps **`Finish with 9 Rounds (+1)`** at `+00:25`.
*   **Then**:
    *   At `00:00`, the app snapshots `8` rounds and `overtimeStartedAtMs` to `pulse_active_session`, silently cancels any active KB or global rest countdown without speaking `"Rest skipped"`, keeps Wake Lock active, plays the overtime cue (`"Time's up — overtime active. Finish your round or tap finish."`), turns the clock red showing `OVERTIME` + `+00:01` upward (tabular monospace, single-line fit on 360px), locks swipe/pause/reset/plan-swap/`+1`/`−`, and shows **`Finish with 9 Rounds (+1)`** (primary `>=48px`) and **`Finish with 8 Rounds`** (separated secondary).
    *   On tapping **`Finish with 9 Rounds (+1)`**, the app commits once with `9` rounds, records actual duration `20:25` (`1225s`) in `sessionLoggedSets`, history (`totalSeconds`), burn, and summary modal while keeping planned `durationSec: 1200` (20:00) in `conditioning_progression`, clears overtime state before releasing Wake Lock, closes the Stage HUD, and opens the Session Complete summary.

### CUJ 2: Unattended Overtime Timeout (+03:00 Cap) and 0-Round Guard

*   **Given**: A 20:00 `kb_flow` or `amrap` timer crosses `00:00` (either live, across a live-tab screen lock / `visibilitychange`, or after a PWA tab reload while `overtimeActive` was persisted).
*   **When**: Wall-clock overtime reaches `+03:00` (`180s`) without user input.
*   **Then**:
    *   If `checkpointedRounds > 0`: overtime state clears, the timer stops, Wake Lock releases, and the workout commits once using `checkpointedRounds`, nominal `durationSec` (`1200s`, zero idle inflation), `completedAtIso = overtimeStartedAtMs`, and `overtimeFinalizedBy = 'auto_revert_3m'` (or `'crash_recovery_revert'`), displaying an explanatory cap toast (and suppressing modal popup on cold boot recovery).
    *   If `checkpointedRounds === 0`: overtime state clears, Wake Lock releases, `pulse_active_session` is cleared only if no other strength sets were logged (otherwise re-saved without overtime), and no 0-round record is written to progression or history.

### CUJ 3: Morning & Post-Workout Home Screen on Today (`Action` | `Coach` | `Vitals`)

*   **Given**: The user opens PULSE on a 360–390px phone.
*   **When**:
    1. Pre-workout morning: the user lands on `Today -> Action`.
    2. After finishing today's sole workout (no second session recommended) or logging a Rest Day: telemetry refreshes.
    3. The user taps the remaining-macros button, the 2-line Evening/Tomorrow strip, or the `Coach` / `Vitals` sub-tab pills.
*   **Then**:
    1. Pre-workout `Action` displays the 2-tier Compact Glance Strip, urgent training alerts (with any active medical/autonomic safety banner pinned above the switchable panels), the expanded Training Recommendation (including a compact `"✓ Mark Complete"` link on non-rest days), standalone Daily Steps, and the 2-line Evening/Tomorrow strip.
    2. Post-workout (when `completed && !(verdict.roomForMore && verdict.secondSession)`), the completed workout collapses into a native `<details data-details-key="today_completed_workout">` with a clean non-interactive `<summary>` (showing `"Rest / Recovery Day Logged"` on rest days with no phantom `45m / 320 kcal`), placing the workout-context feel/gear selectors, protection callout, and `View Logged Sessions` / `Open Tomorrow's Focus ➔` buttons inside the expanded body while keeping Daily Steps and active Plateau/Cut-Removal alerts visible outside. If `roomForMore && secondSession` is true, Today's Training stays expanded.
    3. Tapping Remaining Macros navigates directly to `Fuel -> Today`; tapping the Evening/Tomorrow strip or `"Open Tomorrow's Focus ➔"` switches Today to `Coach` and scrolls safely after layout; tapping `Vitals` shows full Readiness Ring, 3-Pillar Gauges, 7D Sparklines, Renpho BIA, and read-only 72h Muscle Recovery Map; manual metric overrides or weigh-ins sync immediately back to the Action Glance Strip.

### CUJ 4: Reloading After Browsing Workouts Without Logging Work

*   **Given**: The user opened the Workout tab earlier today and viewed or swapped an exercise without logging any sets, conditioning rounds, or elapsed timer seconds.
*   **When**: The user reloads or reopens the PWA later the same day.
*   **Then**: `restoreActiveSessionFromLocalStorage()` silently restores the saved `activeWorkoutPlan` and returns `true`, suppressing both the `"🔄 Restored in-progress workout session"` toast and the `'🔄 Restored'` indicator badge. If any set, round, elapsed time, or active non-expired overtime exists, the restore toast and badge still display normally.

## Technical Plan (Architecture)

### 1. Overtime Timer State Machine (`js/workout-player.js`, `js/workout-timers.js`, `js/state.js`)

Overtime uses a **deferred single-commit model** paired with a **wall-clock `00:00` snapshot** persisted in `pulse_active_session` (zero rollback complexity, zero duplicate conditioning history entries):

```mermaid
stateDiagram-v2
    [*] --> Countdown: Start kb_flow / amrap
    Countdown --> Overtime: secsLeft hits 0\n[Snapshot 00:00, cancel both rest timers silently]
    Overtime --> FinalizedPlus1: Tap "Finish with N+1 Round(s) (+1)"\n[rounds=N+1, dur=planned+overtime]
    Overtime --> FinalizedExact: Tap "Finish with N Round(s)"\n[rounds=N, dur=planned, ts=00:00]
    Overtime --> AutoCap: wall overtime >= 180s (live / catch-up / boot)\n[rounds>0: commit N at planned dur]
    Overtime --> AutoAbort: (wall overtime >= 180s OR Discard) AND rounds==0\n[Clear overtime only; preserve prior strength sets]
    FinalizedPlus1 --> [*]
    FinalizedExact --> [*]
    AutoCap --> [*]
    AutoAbort --> [*]
```

*   **Ownership & invariants:**
    *   `js/workout-player.js` owns the overtime state lifecycle, `clearInlineOvertimeState()`, `finalizeInlineOvertime()`, and boot recovery `recoverPendingInlineOvertime()`.
    *   Overtime state clears strictly **before** stopping the timer, releasing Wake Lock, closing the Stage HUD, or persisting session state so Wake Lock never leaks and Stage HUD teardown never re-renders stale overtime controls.
    *   `js/workout-timers.js` parameterizes `skipRest({ silent = false })` to provide silent global rest teardown without duplicating cleanup logic, and routes `finishSession()` through `finalizeInlineOvertime()` whenever overtime is active.
    *   Background telemetry polls (`_hasInProgressWorkout`) treat active timers and overtime as in-progress workouts so live syncs never overwrite an active overtime block.
    *   Planned preset duration (`durationSec`) stays strictly separate from recorded actual work duration (`durationSec + overtimeSec`) so progression benchmarks never drift to non-standard times.

### 2. Today Tab 3-Sub-Tab Architecture (`index.html`, `css/styles.css`, `js/workout-verdict.js`, `js/telemetry.js`, `js/fuel-engine.js`)

```mermaid
flowchart TD
    Main["#tab-today (inherits .tab-panel)"]
    Main --> PWA["#pwaInstallBanner"]
    Main --> Sync["#syncFreshnessStrip"]
    Main --> Safety["Pinned Safety Banners: #autonomicSafetyBanner, #autonomicSpikeBanner, #illnessStatusBannerToday"]
    Main --> Nav[".today-subview-nav (Action | Coach | Vitals)"]
    Nav --> Action["#todayViewAction (.today-subview.active)"]
    Nav --> Coach["#todayViewCoach (.today-subview)"]
    Nav --> Vitals["#todayViewVitals (.today-subview)"]

    Action --> Glance["#todayGlanceStrip (Row1: Readiness/Sleep/Battery/RHR | Row2: Weight/BF + Fuel macro btn)"]
    Action --> ActionAlerts["#todayActionCoachAlertPill + #todayOverreachBanner + #activeInjuryBannerToday"]
    Action --> TrainBox["#todayTrainingContainer -> #todayTrainingDynamicSlot (Training or collapsed details + Daily Steps + Plateau levers)"]
    Action --> Preview["#todayActionCloseoutPreviewSlot (2-line Evening/Tomorrow strip -> Coach)"]

    Coach --> CoachCard["#todayCoachAssessmentSlot (static DOM node)"]
    Coach --> Scorecard["#todayCoachScorecardSlot (Weekly Hybrid Scorecard + Habits + 7D Ledger)"]
    Coach --> Closeout["#todayCoachCloseoutSlot (Intraday Battery / Evening Close-Out detail)"]
    Coach --> Tomorrow["#todayCoachTomorrowSlot (#tomorrowForecastCard pre & post workout)"]

    Vitals --> HeroRing["Readiness Ring + 3-Pillar Gauges"]
    Vitals --> Spark["#todayBiometricSparklinesCard"]
    Vitals --> Renpho["Renpho Smart Scale BIA Card"]
    Vitals --> Rec72["#todayVitalsRecoverySlot (read-only 72h Muscle Recovery Map)"]
```

*   **Module boundaries & single-source data flow:**
    *   All three subview containers remain mounted in the DOM and switch via CSS `.active` toggles (`switchTodayView(viewKey, scrollTargetId)` in `js/telemetry.js`), mirroring the Fuel tab pattern.
    *   `#todayCoachAssessmentSlot` becomes a permanent static node inside `#todayViewCoach`; dynamic injections inside `js/workout-verdict.js` are deleted to prevent duplicate DOM IDs, and `renderWeeklyCoachReviewCard()` directly updates `#todayActionCoachAlertPill` (and hides it cleanly when status is green/absent).
    *   `syncTodayActionGlanceStrip()` lives inside `js/telemetry.js` and runs strictly at biometric/weight mutation sites (`applyLiveStateToDom`, `saveManualWeight`, and the 3 metric override configs), with strict per-field precedence so offline manual weigh-ins never revert to stale cached scale readings.
    *   `renderTodayTrainingRecommendations()` computes `tomorrowRec` once (honoring `window.tomorrowSleepScenario`) and shares both `tomorrowRec` and the close-out `{ html, headline }` across `Action`'s 2-line preview strip and `Coach`'s full cards, using canonical macro targets from Fuel.
    *   Completed workouts wrap in `<details data-details-key="today_completed_workout">` with a strictly non-interactive `<summary>` and `_withPreservedDetails()` persistence across 5-minute background polls; continuous Daily Steps and active Plateau/Cut-Removal alerts render outside the collapsed `<details>`.

### 3. Canonical Work Detection & Cleanup (`js/state.js`, `js/telemetry.js`, `index.html`, `css/styles.css`)

*   A single `hasLoggedSessionWork(setsObj, inlineObj)` predicate in `js/state.js` governs boot restore toast and `'🔄 Restored'` badge visibility, replacing scattered inline checks.
*   Dead Today markup, CSS, and JS writers for `#todayHydrationVal` and `#garminBanner*` are deleted cleanly while preserving `quickAddHydration()` on Fuel and `.macro-remaining-pill` CSS invariants.

## Alternatives Considered

### Alternative A: Commit Workout at `00:00` and Rollback / Overwrite at `+03:00`
*   **Pros**: Session already appears in `pulse_conditioning_history` the instant `00:00` passes.
*   **Cons**: `completeInlineConditioning()` prepends to `pulse_conditioning_history` and mutates `conditioning_progression`; committing at `00:00` and revising at `+01:15` or rolling back at `+03:00` risks duplicate history records, broken Garmin-to-PULSE matching, and complex rollback logic.
*   **Reason for Rejection**: Deferred single commit backed by a `00:00` wall-clock `localStorage` snapshot achieves identical crash durability with zero duplicate-history risk.

### Alternative B: Relative Overtime Button Labels (`+1 Final Round & Finish` / `Finish Now`)
*   **Pros**: Shorter labels without dynamic round interpolation.
*   **Cons**: Because post-finish round editing is out of scope, a fatigued athlete unsure whether they tapped `+1 Rd` right before `00:00` risks irreversible double-counting or dropping a round.
*   **Reason for Rejection**: Concrete resulting totals (`Finish with N+1 Round(s) (+1)` / `Finish with N Round(s)`) eliminate mental arithmetic and mis-tap ambiguity.

### Alternative C: Post-Finish Conditioning Round Editor (`+/-` After Finalization)
*   **Pros**: Recovers missed taps even after a session has finalized.
*   **Cons**: Adds UI chrome, history mutation plumbing, and server sync complexity for a rare event once overtime is present.
*   **Reason for Rejection**: Out of scope relative to frequency; the bounded overtime flow addresses the root cutoff cause directly.

### Alternative D: Unbounded Overtime Without Cap or 2-Step Overtime Finish
*   **Pros**: Never auto-closes regardless of elapsed time; allows logging multiple extra rounds past `00:00`.
*   **Cons**: Forgotten timers drain Wake Lock battery, inflate calorie/duration metrics, and add an extra tap while fatigued.
*   **Reason for Rejection**: Single-tap concrete finish plus a `+03:00` checkpoint cap protects battery and telemetry integrity.

### Alternative E: 2-Sub-Tab Today Layout, Single-Page Drawers, Minimalist Action (No Strip), or Daily Habits on Action
*   **Pros**: Fewer sub-tabs or 1 fewer tap for specific secondary widgets.
*   **Cons**: Retains long scrolling, hides evening close-out/tomorrow context from the opening view, or crowds the `Action` screen with extra check-off controls.
*   **Reason for Rejection**: Option 1 (`Action | Coach | Vitals`) with the compact 2-line Evening/Tomorrow strip and habits inside `Coach` balances ~1-screen Action clarity with 1-tap access to Coach and Vitals.

--------------------------------------------------------------------------------

## Risks & Mitigations

*   **Wall-clock jumps (NTP/DST) during overtime:** Derive `overtimeSec` with monotonic floor protection (`Math.max(st.overtimeSec + steps, wallElapsed)`) while clamping at `180s` so small clock adjustments cannot produce negative overtime.
*   **OS background tab eviction before `00:00`:** Live screen-lock wakeups are handled in O(1) via `visibilitychange` catch-up; if an OS fully kills an inactive tab *before* `00:00`, `pulse_active_session` restores the last saved countdown snapshot (acceptable limitation since active `kb_flow` workouts keep Wake Lock held).
*   **`localStorage` `QuotaExceededError` on `00:00` snapshot:** Existing `try/catch` around `localStorage.setItem` in `saveActiveSessionToLocalStorage()` ensures overtime continues cleanly in memory even if storage quota is full.
*   **Query parameter validation (`?tab=today&view=...`):** Allow-list strictly `'action' | 'coach' | 'vitals'` and default any unknown value to `'action'` (zero DOM/XSS injection surface).
*   **5-minute background poll performance across 3 mounted subviews:** All 3 subviews already rendered on `#tab-today` previously, so splitting them into CSS-toggled containers adds zero net render cost while static `#todayCoachAssessmentSlot` eliminates redundant Coach DOM destruction.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **CSS Token Hygiene (Zero-Hex Gate):** `tests/test_v61_frontend.js` `PASS [26]` (`/* ==================== FLEX, REFEED & SCALE SHIELD TOKENS`), `tests/test_diagnostics_frontend.js` `PASS [9]` (`/* INJURY DIAGNOSTICS & ADAPTOR TOKENS`), and `tests/test_autonomic_frontend.js` `PASS [1]` (`/* ==================== AUTONOMIC EPISODE & ILLNESS TRACKER TOKENS`) scan `css/styles.css` to EOF and fail on ANY `#RGB`/`#RRGGBB` literal. All new `v6.40` CSS MUST strictly use CSS variables (`var(--crimson)`, `var(--crimson-text)`, `var(--crimson-glow)`, `var(--amber)`, `var(--surface)`, `var(--surface-elevated)`, `var(--text)`, `var(--text-secondary)`, `var(--text-muted)`, `var(--primary)`, `var(--border)`, `rgba(...)`). All interactive buttons must meet `>= 40px` (`>= 48px` for primary overtime finish CTAs) with `@media (prefers-reduced-motion: reduce)` guarding animations.
*   **Backward Compatibility & Migration (`pulse_active_session`):** All new `inlineState` overtime properties (`overtimeActive`, `overtimeSec`, `overtimeStartedAtMs`, `checkpointedRounds`) must be optional on read with safe defaults, and `secsLeft` must stay `>= 0` (`0` during overtime, never negative).
*   **PWA Cache Atomicity & Rollback (`sw.js`):** Bump `v6.39` → `v6.40` (`pulse-hybrid-v6.40-20261215`) atomically across `index.html` and `sw.js`. Any rollback MUST use a new monotonic `CACHE_NAME`.
*   **Observability:** Persist `totalSeconds`, `overtimeSec` (elapsed overtime seconds for audit on all paths), `overtimeFinalizedBy`, and `checkpointedRounds` on conditioning logs; emit structured `[Overtime]` and `[Boot]` `console.info` logs; expose `window.activeTodayView` and `?view=action|coach|vitals`.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Phased Execution & Checkpoints

*   **Phase 1 — Boot Work-Detection & Red Overtime Timer Core:** `js/state.js`, `js/workout-timers.js`, `js/workout-player.js`, overtime CSS in `css/styles.css`, boot recovery hook at `js/telemetry.js:4914`. *Checkpoint:* `node tests/test_v61_frontend.js` passes existing `PASS [1]`–`[55]` and all 3 EOF zero-hex checks pass.
*   **Phase 2 — Today 3-Sub-Tab Restructure, Minimised Completed Card, Rest-Day Fix & Cleanup:** `index.html` (structure + remove hydration/Garmin banner), `css/styles.css` (Today subview/glance/vitals), `js/workout-verdict.js`, `js/telemetry.js`, `js/fuel-engine.js`. *Checkpoint:* `PASS [22]` HTML tag integrity + all 3 EOF zero-hex checks green.
*   **Phase 3 — Atomic `v6.40` Bump & Automated Verification:** `index.html` (16 version refs), `sw.js` (`CACHE_NAME` + 11 paths), `tests/test_v60_frontend.js` (`PASS [9]`), `tests/test_v61_frontend.js` (`PASS [17]`, `[21]`, `[29]`, `[33]`, `[44]`, `[46]`, and new `PASS [56]`). *Checkpoint:* all 5 Node suites + all 6 Python suites pass with zero errors.

### Target Files to Create/Modify

#### 1. `js/state.js` (Modify)

*   **Type / Scope**: Frontend State & LocalStorage Persistence
*   **Proposed Changes**:
    *   Add `hasLoggedSessionWork(setsObj, inlineObj)` returning `true` iff any entry in `setsObj` has `s && s.logged !== false` OR `inlineObj` has `Number(inlineObj.amrapRounds || 0) > 0 || Number(inlineObj.elapsedSec || 0) > 0 || Boolean(inlineObj.overtimeActive)` (exported on `window`).
    *   Update `hasActivePulseTimer()` (`L844-850`) to return `true` whenever `Boolean(inlineTimerState && (inlineTimerState.running || inlineTimerState.overtimeActive))`.
    *   Update `saveActiveSessionToLocalStorage()` (`L983-1013`) to serialize optional `overtimeActive`, `overtimeSec`, `overtimeStartedAtMs`, `checkpointedRounds` inside `inlineState` (keeping `secsLeft >= 0`).
    *   Update `restoreActiveSessionFromLocalStorage()` (`L1015-1061`):
        *   Restore optional overtime fields safely when present; if `overtimeActive && overtimeStartedAtMs > 0`, compute `elapsedOt = Math.max(0, Math.floor((Date.now() - overtimeStartedAtMs) / 1000))` and set `isExpiredOvertime = elapsedOt >= 180`.
        *   Compute `hadWork = hasLoggedSessionWork(sessionLoggedSets, session.inlineState)` and set `window._lastRestoredHadWork = hadWork && !isExpiredOvertime` (suppressing the restore toast/badge when an expired overtime block is about to immediately finalize/abort on boot).
        *   Gate `showToast('🔄 Restored in-progress workout session')` on `window._lastRestoredHadWork`; emit `console.info('[Boot] Silently restored 0-work workout plan', { archetype: currentArchetypeKey, count: activeWorkoutPlan.length })` otherwise. Always return `true`, preserve `activeWorkoutPlan` with `applyJointSafeSwaps()`, and preserve `window._userManualArchetype = true` (`PASS [7]`).
    *   Update `resetActiveSession()` (`L1099-1108`) to call `if (typeof clearInlineOvertimeState === 'function') clearInlineOvertimeState();` BEFORE `stopInlineTimer()` and close Stage HUD (`if (typeof closeKbFlowStage === 'function') closeKbFlowStage();`).

#### 2. `js/workout-timers.js` (Modify)

*   **Type / Scope**: Global Rest Timer & Session Finish Orchestration
*   **Proposed Changes**:
    *   Parameterize `skipRest(opts = {})` (`L104-118`) so `skipRest({ silent: true })` clears `restTimerInterval`, resets `restSecs = 0` and `restEndTimeMs = 0`, removes `.active` on `#floatingRestPill`, and updates display with zero toast, zero TTS, zero beep, and zero vibration. Reuse `skipRest({ silent: true })` inside `finishSession()` (`L132-141`).
    *   Update `finishSession()` (`L120-225`):
        *   If `inlineTimerState && inlineTimerState.overtimeActive`, call `finalizeInlineOvertime(inlineTimerState.exId, 'manual_no_extra', { silentModal: true, silentToast: true })`. If that aborts at `0` rounds and `Object.keys(sessionLoggedSets || {}).length === 0`, clear `pulse_active_session` cleanly, emit `"Discarded 0-round block"`, and return early (preventing conflicting double toast).
        *   At `L195-198`, invoke `if (typeof clearInlineOvertimeState === 'function') clearInlineOvertimeState();`.
        *   At `L205-206`, remove `pulse_workout_completed_type` and `pulse_workout_completed_type_date` so a real finished workout never inherits a prior `'rest'` flag.
    *   Keep `stepMainTimerSeconds()` (`#trainViewTimer`) strictly untouched (`tests/test_v61_frontend.js` `PASS [15]`).

#### 3. `js/workout-player.js` (Modify)

*   **Type / Scope**: Inline Conditioning Player & Full-Screen KB Flow Stage HUD
*   **Proposed Changes**:
    *   Add `overtimeActive: false`, `overtimeSec: 0`, `overtimeStartedAtMs: 0`, `checkpointedRounds: null`, `isFinalizingOvertime: false` to both `inlineTimerState` (`L5-20`) and `initInlineTimerForExercise()` (`L181-218`).
    *   Add `clearInlineOvertimeState()` (exported on `window`) resetting all 5 overtime fields cleanly. Invoke it BEFORE `stopInlineTimer()` / `releaseWakeLockIfIdle()` in `resetInlineTimer()`, `setInlinePreset()`, `completeInlineConditioning()`, and `renderCurrentExercise()` when switching to a non-timed strength exercise.
    *   Add `formatOvertimeMMSS(sec)` (`+${formatClockMMSS(sec)}`), `formatInlineDisplayClock(st)`, and pluralization helper `_formatOvertimeBtnLabel(rounds, isPlusOne)` (`Finish with ${n} ${n === 1 ? 'Round' : 'Rounds'}${isPlusOne ? ' (+1)' : ''}`).
    *   Add `finalizeInlineOvertime(exId, mode, opts = {})` (exported on `window`) wrapped in `try { ... } finally { st.isFinalizingOvertime = false; }`:
        *   Snapshot `cp = Number(st.checkpointedRounds ?? st.amrapRounds ?? 0)`, `otSec = Number(st.overtimeSec || 0)`, `otStartMs = Number(st.overtimeStartedAtMs || Date.now())`, `plannedDur = Number(st.durationSec || 1200)`.
        *   Clear overtime state BEFORE `stopInlineTimer()` so `releaseWakeLockIfIdle()` releases Wake Lock cleanly.
        *   `'manual_plus_one'`: set `st.amrapRounds = cp + 1`; call `completeInlineConditioning(exId, { ...opts, durationSecOverride: plannedDur + otSec, overtimeSec: otSec, overtimeFinalizedBy: 'manual_plus_one', checkpointedRounds: cp })`.
        *   `'manual_no_extra'`: if `cp === 0`, stop timer, close Stage HUD, re-render inline player, remove `pulse_active_session` ONLY if `!hasLoggedSessionWork(sessionLoggedSets, null)` (else `saveActiveSessionToLocalStorage()`), and toast `"Discarded 0-round block"` (unless `opts.silentToast`); else commit with `st.amrapRounds = cp`, `durationSecOverride: plannedDur`, `completedAtIsoOverride: new Date(otStartMs).toISOString()`, `overtimeSec: otSec`, `overtimeFinalizedBy: 'manual_no_extra'`, `checkpointedRounds: cp`.
        *   `'auto_revert_3m'` / `'crash_recovery_revert'`: if `cp === 0`, stop timer, close Stage HUD, re-render inline player, remove `pulse_active_session` ONLY if `!hasLoggedSessionWork(sessionLoggedSets, null)` (else `saveActiveSessionToLocalStorage()`), and toast `"Timer expired with 0 rounds — not logged"`; else commit with `st.amrapRounds = cp`, `durationSecOverride: plannedDur`, `completedAtIsoOverride: new Date(otStartMs).toISOString()`, `overtimeSec: otSec`, `overtimeFinalizedBy: mode`, `checkpointedRounds: cp`, `silentModal: mode === 'crash_recovery_revert' || Boolean(opts.silentModal)`, `toastMessage: "⏱ Overtime cap (+03:00) reached — saved 00:00 checkpoint (" + cp + (cp === 1 ? " round)" : " rounds)")`.
    *   Add `recoverPendingInlineOvertime()` (exported on `window`): inspects `inlineTimerState`; if `overtimeActive && overtimeStartedAtMs > 0`, computes `elapsedOt = Math.max(0, Math.floor((Date.now() - overtimeStartedAtMs) / 1000))`; if `elapsedOt >= 180`, calls `finalizeInlineOvertime(inlineTimerState.exId, 'crash_recovery_revert', { silentModal: true })`; if `< 180`, sets `overtimeSec = elapsedOt`, `running = true`, `lastTickMs = Date.now()`, starts `intervalId = setInterval(_tickInlineTimerFromClock, 250)`, calls `requestWakeLock()`, and logs `[Overtime] checkpoint_recovered`.
    *   Update `_stepInlineTimerSeconds(deltaSec, isCatchUp)` (`L1156-1247`) for `amrap` and `kb_flow`: O(1) `00:00` + `+03:00` split math, align `st.lastTickMs = Date.now()` upon entering overtime, cancel both rest timers (`stopKbFlowRestCountdown(true)` + `skipRest({ silent: true })` + `st.inIntermission = false`), call `saveActiveSessionToLocalStorage()`, play `beep(880, 0.35)`, `pulseHaptic([120, 60, 120])`, `speak("Time's up — overtime active. Finish your round or tap finish.")` (when `!isCatchUp || st.overtimeSec < 180`), trigger one-time re-render of BOTH `renderInlineConditioningPlayer()` and (when open) `renderKbFlowStageHud()`, and patch only `#inlineTimerDigits` / `#kbStageClockDigits` (`+${formatClockMMSS(st.overtimeSec)}`) on subsequent ticks.
    *   Guard during `st.overtimeActive`: `logInlineCondRound()`, `stepInlineRound()`, `startKbFlowRestCountdown()`, `adjustKbFlowRestSeconds()`, `setKbFlowRestSeconds()`, `setKbFlowIntermission()`, `finishKbFlowIntermission()`, `toggleInlineTimer()`, `resetInlineTimer()`, `setInlinePreset()`, `handleExerciseBoxSwipeDelta()`, `jumpToExercise()`, `nextExercise()`, `prevExercise()` (toast `"Finish or discard overtime first"`). Also update normal `toggleInlineTimer()` play/pause to call `if (inlineTimerState.kbStageOpen) renderKbFlowStageHud()`.
    *   Update `renderInlineConditioningPlayer()` (`L303-607`) and `renderKbFlowStageHud()` (`L830-978`): remove inline `color:#fff;` from `#inlineTimerDigits` (`L559`) and use class `.inline-timer-digits` / `.is-overtime`; during `st.overtimeActive`, show red `+MM:SS` + `OVERTIME` label (hiding `Spotlight`, bell weight, and `⏸` in `.kb-stage-top` so 360px never wraps, keeping `✕` collapse-only), hide inline `↺`, `⇄ Swap Session`, `−`, `+1 Rd`, presets, rest controls, and `✓ Complete & Log Session` / `✓ Finish & Save`, and render stacked `>= 48px` primary (`Finish with N+1 Round(s) (+1)`) and `>= 44px` secondary (`Finish with N Round(s)` or `Discard (0 Rounds)`).
    *   Update `completeInlineConditioning(exId, opts)` (`L1306-1415`) to snapshot/clear overtime BEFORE `stopInlineTimer()`, honor `opts.durationSecOverride`, `opts.completedAtIsoOverride`, `opts.toastMessage`, `opts.overtimeSec`, `opts.overtimeFinalizedBy`, `opts.checkpointedRounds`, always save nominal `st.durationSec` into `saveConditioningProgression()`, persist `totalSeconds` + overtime audit metadata into `sessionLoggedSets` and `_appendConditioningHistoryEntry()`, and format `openSessionSummaryModal()` duration as `${mins}m (+${formatClockMMSS(opts.overtimeSec)} OT)` when `opts.overtimeSec > 0 && opts.overtimeFinalizedBy === 'manual_plus_one'`.

#### 4. `index.html` (Modify)

*   **Type / Scope**: PWA Shell & Today Tab 3-Sub-Tab DOM Architecture
*   **Proposed Changes**:
    *   Remove inline `style="padding: 14px 16px 85px; gap: 14px; overflow-y: auto;"` from `#tab-today` (`L101`) so it inherits `.tab-panel`.
    *   Keep `#pwaInstallBanner`, `#syncFreshnessStrip`, and pinned medical/autonomic safety banners (`#autonomicSafetyBanner`, `#autonomicSpikeBanner`, `#illnessStatusBannerToday`) above `.today-subview-nav`.
    *   Add `.today-subview-nav` (`role="tablist"`) with `#btnTodayAction`, `#btnTodayCoach`, `#btnTodayVitals` (`role="tab"`, `aria-selected`, `aria-controls`).
    *   Mount 3 `.today-subview` `<section>` tabpanels (`role="tabpanel"`, `aria-labelledby`):
        *   `#todayViewAction.active`: `#todayGlanceStrip` (Row 1: 4 `<button type="button">` chips for `#glanceReadinessVal` → `openReadinessOverridePrompt()`, `#glanceSleepVal` → `openSleepOverridePrompt()`, `#glanceBatteryVal` → `openBodyBatteryOverridePrompt()`, `#glanceRhrVal` → `switchTodayView('vitals')`; Row 2: Weight/BF `<button type="button">` (`#glanceWeightVal`, `#glanceBfVal`) → `openWeightModal()`, plus semantic `<button type="button" class="macro-remaining-pill macro-remaining-btn" onclick="switchTab('fuel'); if (typeof switchFuelView === 'function') switchFuelView('today');"><span id="todayMacroRemainingPill">-- kcal</span><span aria-hidden="true">➔</span></button>`), `#todayActionCoachAlertPill` (`style="display:none;"`), `#todayOverreachBanner`, `#activeInjuryBannerToday`, `#todayTrainingContainer` (`#todayTrainingHeaderRow` + `#todayTrainingDynamicSlot`), and `#todayActionCloseoutPreviewSlot`.
        *   `#todayViewCoach`: static `#todayCoachAssessmentSlot`, `#todayCoachScorecardSlot`, `#todayCoachCloseoutSlot`, `#todayCoachTomorrowSlot`.
        *   `#todayViewVitals`: `.vitals-hero-card` (Readiness Ring), `.vitals-gauge-grid` (3 Gauges), `#todayBiometricSparklinesCard`, Renpho BIA card (wrappable header, strip duplicate inline `display:grid` on `.renpho-pillar-grid`), and `#todayVitalsRecoverySlot`.
    *   Remove Today's `+500ml` hydration button (`#todayHydrationVal`) and bottom Garmin Cloud Sync card (`#garminBanner*`).
    *   Bump all 16 `v6.39` references to `v6.40`.

#### 5. `css/styles.css` (Modify)

*   **Type / Scope**: Zero-Hex Token-Only Styles for Overtime, Today Subviews & Responsive Mobile Layout
*   **Proposed Changes**:
    *   Remove dead `.hydration-quick-btn` rules (`L2280-2317`), preserving `.macro-remaining-pill` (`PASS [16]`) and `.renpho-pillar-grid` (`PASS [16]`).
    *   Append strictly token-only (zero `#RGB`/`#RRGGBB` literals) v6.40 CSS:
        *   Group `.today-subview-nav`, `.today-subview`, `.today-subview.active`, `.today-subview > *` with Fuel's flex-column subview pattern, plus `.today-subview-nav .btn-subview { min-height: 40px; flex: 1 1 0; }`.
        *   `.today-glance-card`, `.today-glance-metrics` (`repeat(4, minmax(0, 1fr))`), `.today-glance-chip`, `.today-glance-bottom`, `.macro-remaining-btn` (`min-height: 44px`, full-width flex with `min-width: 0`), `.today-action-coach-pill` (`.is-amber`, `.is-red`), `.today-action-preview-strip`, `.today-completed-details`.
        *   `.vitals-hero-card`, `.vitals-gauge-grid` (`repeat(3, minmax(0, 1fr))`), `.renpho-header-row` (`flex-wrap: wrap`).
        *   `.inline-timer-digits`, `.inline-timer-digits.is-overtime`, `.kb-stage-clock.is-overtime`, `.kb-stage-top.is-overtime`, `.overtime-badge`, `.overtime-btn-primary` (`min-height: 48px`), `.overtime-btn-secondary` (`min-height: 44px`), `font-variant-numeric: tabular-nums; white-space: nowrap`, and `@media (prefers-reduced-motion: reduce)`.

#### 6. `js/workout-verdict.js` (Modify)

*   **Type / Scope**: Today Verdict Split, Minimised Completed Card, Rest-Day Fix & Overtime Plan Guards
*   **Proposed Changes**:
    *   Guard `loadDailyArchetype()`, `setKbSubMode()`, `loadSavedWorkoutTemplate()`, `pivotToPlanB()`, and `applyPreset()` against `inlineTimerState?.overtimeActive` (toast `"Finish or discard overtime first"`; when non-overtime, call `clearInlineOvertimeState()`).
    *   Update `_hasInProgressWorkout` (`L4416`) to `hasLoggedSessionWork(sessionLoggedSets, inlineTimerState) || hasActivePulseTimer()`.
    *   Update `toggleWorkoutCompleteManual(isComplete, type = 'workout')` (`L5278-5292`) and `getTodayCompletedWorkout()` (`L2260, L2353-2370`): use `getLocalDateStr()`, persist date-scoped `pulse_workout_completed_type` + `pulse_workout_completed_type_date`, update `✓ Log Rest Day` (`L5094`) to pass `'rest'`, return `{ title: 'Rest / Recovery Day Logged', isRestDay: true, isStrength: false, isLightOrNonStrength: false, durationMin: 0, calories: 0, sessionCount: 0, sessionSummaries: [], source: 'manual_rest' }` for rest days, guard `roomForMore` against `completed.isRestDay`, and branch completed card copy (`L5060`) so rest days never fall back to `45m / 320 kcal` and omit `View Logged Sessions`.
    *   Delete ~115-line dead `weeklyExecutiveBriefHtml` computation (`L4765-4878`) and remove all 3 dynamic `<div id="todayCoachAssessmentSlot">` injections (`L5005`, `L5085`, `L5139`).
    *   Update `renderIntradayAndEveningCloseoutHtml()` (`L4710-4763`) to use canonical targets (`getCanonicalDailyCalorieTarget()`, `myNetDiaryData?.targets?.protein || BAKED_LIVE_STATE?.nutrition?.protein_target_g || 200`, `...fat || ...fat_target_g || 75`, fixing hardcoded `/ 200g` and `/ 75g` at `L4757`), add `data-details-key="today_evening_closeout"`, and return `{ html, headline }`.
    *   Update `generateTomorrowRecommendation(completedToday, scenarioOverride)` to guard against past-tense `"Today delivered..."` copy when `completedToday === null`, and update `renderTomorrowPreviewCard(completedToday, recOpt = null)` (`L3365-3497`) to accept precomputed `recOpt`, render `"Tentative (Pre-Workout)"` as a companion pill when `!completedToday` (preserving `${rec.badge}` e.g. `SYSTEMIC DELOAD`), and add `data-details-key="tomorrow_rationale"` and `data-details-key="tomorrow_blueprint"`.
    *   Refactor `renderTodayTrainingRecommendations()` (`L4406-5146`) wrapped in `_withPreservedDetails()`:
        *   Compute `const tomorrowRec = generateTomorrowRecommendation(completed || null)` once.
        *   `#todayTrainingDynamicSlot` (`Action`):
            *   If `completed && !(verdict.roomForMore && verdict.secondSession)`: render `<details data-details-key="today_completed_workout" class="today-completed-details">` with strictly non-interactive `<summary>` (badge + title + duration/kcal when `!completed.isRestDay` + chevron) and expanded body holding session chips, `#tomorrowProtectionCallout`, `contextPillsHtml`, `View Logged Sessions` (when `!completed.isRestDay`), `Open Tomorrow's Focus ➔` (`switchTodayView('coach', 'tomorrowForecastCard')`), and `↺ Log Another Session`. Render slim Daily Steps bar + `plateauDualHtml` OUTSIDE the collapsed `<details>`.
            *   If `completed && verdict.roomForMore && verdict.secondSession` or `!completed`: keep Training card expanded (with slim Daily Steps + `plateauDualHtml` outside/below, and add compact `"✓ Mark Complete"` link on `!completed && !verdict.isRest`).
        *   `#todayActionCloseoutPreviewSlot` (`Action`): 2-line interactive button card (`Line 1`: closeout headline; `Line 2`: `Tomorrow: ${tomorrowRec.title} ➔`) invoking `switchTodayView('coach')`.
        *   `#todayCoachScorecardSlot` (`Coach`): `weeklyScorecardHtml` (with Daily Baseline Habits + Deload toggle) + all three 7-day ledger metrics (`7d Active Burn`, `7d Strength: X / 3 Sessions`, `7d Deficit Pace`).
        *   `#todayCoachCloseoutSlot` (`Coach`): `closeoutObj.html`.
        *   `#todayCoachTomorrowSlot` (`Coach`): `renderTomorrowPreviewCard(completed || null, tomorrowRec)`.
        *   `#todayVitalsRecoverySlot` (`Vitals`): read-only 72h Biometrics & Muscle Recovery Map card (stripping misplaced `⚙ Tailor Equipment` / `✓ Mark Complete` buttons).
    *   Expose lightweight `refreshTodayCloseoutPreviews()` so `renderMyNetDiaryEngine()` keeps Action/Coach close-out numbers synced after meal logs.

#### 7. `js/telemetry.js` & `js/fuel-engine.js` (Modify)

*   **Type / Scope**: Subview Navigation, Glance Sync, Alert Pill, Cleanup & Boot Recovery
*   **Proposed Changes**:
    *   In `js/telemetry.js`:
        *   Add `switchTodayView(viewKey, scrollTargetId = null)` (exported on `window`, maintains `window.activeTodayView = 'action'`), allow-listing `'action' | 'coach' | 'vitals'`, toggling explicit button/panel IDs + `aria-selected`, scrolling `scrollTargetId` via `requestAnimationFrame` (with synchronous fallback) or resetting `#tab-today.scrollTop = 0`. Parse `?view=action|coach|vitals` on boot (`L5058-5073`).
        *   Add `syncTodayActionGlanceStrip()` (exported on `window`) with strict per-field precedence: Readiness/Sleep/Battery/RHR from `BAKED_LIVE_STATE.garmin` (honoring `getEffectiveTodayOverride`), Weight/BF% from `athleteProfile` / `BAKED_LIVE_STATE.renpho`. Invoke ONLY at biometric mutation sites (`applyLiveStateToDom()`, `saveManualWeight()`, and all 3 `TELEMETRY_OVERRIDE_CONFIGS.*.apply()`).
        *   Fix `saveManualWeight()` (`L5189-5201`) to patch `window.BAKED_LIVE_STATE.renpho` optimistically and write plain numbers into `#vitalScale` / `#vitalScaleSub` (eliminating double `kg`/`%` units).
        *   Wrap `renderWeeklyCoachReviewCard()` (`L3644-3658`) in `_withPreservedDetails()` and update `#todayActionCoachAlertPill` directly inside it (showing amber/red status or active overnight scale spike with `onclick="switchTodayView('coach')"`, or setting `display: none; innerHTML = ''` when green/absent).
        *   Invoke `if (typeof recoverPendingInlineOvertime === 'function') recoverPendingInlineOvertime();` at `L4914` right after `restoreActiveSessionFromLocalStorage()` (before `renderCurrentExercise()` at `L4916`), and gate `#saveStatusIndicator = '🔄 Restored'` (`L5075-5078`) on `window._lastRestoredHadWork`.
        *   Delete dead `#garminBanner*` block (`L4245-4258` including `syncDateStr`, and `L4360-4417`) and dead `#todayHydrationVal` write (`L4444-4445`).
    *   In `js/fuel-engine.js`:
        *   Remove dead `#todayHydrationVal` write (`L3567-3568`) while keeping `quickAddHydration()` intact for Fuel.
        *   Call `if (typeof refreshTodayCloseoutPreviews === 'function') refreshTodayCloseoutPreviews();` inside `renderMyNetDiaryEngine()`.

#### 8. `sw.js`, `tests/test_v60_frontend.js`, `tests/test_v61_frontend.js` (Modify)

*   **Type / Scope**: Service Worker Cache & Automated Verification Suite
*   **Proposed Changes**:
    *   `sw.js`: bump `CACHE_NAME = 'pulse-hybrid-v6.40-20261215'` and all 11 `?v=6.40` asset paths.
    *   `tests/test_v60_frontend.js`: update all 11 `6.39` references in `PASS [9]` to `6.40`.
    *   `tests/test_v61_frontend.js`:
        *   Update `PASS [17]` and `PASS [21]` to `v6.40` / `pulse-hybrid-v6.40-20261215`.
        *   Update `PASS [29]` (`todayCoachScorecardSlot.innerHTML` for `'2 / 3 Sessions'`), `PASS [33]` (`todayCoachScorecardSlot.innerHTML` for `'WEEKLY HYBRID SCORECARD'` & `'Week Score'`), `PASS [44]` (static `indexHtml` order of `#todayCoachAssessmentSlot` before `#todayCoachTomorrowSlot` inside `#todayViewCoach` + leaf slot assertions + zero duplicate `#todayCoachAssessmentSlot` in `#todayTrainingDynamicSlot`), and `PASS [46]` (`todayCoachTomorrowSlot.innerHTML` for `'SYSTEMIC DELOAD'`).
        *   Add `PASS [56] v6.40 Red Overtime Timer, Today 3-Sub-Tab Restructure, Minimised Completed Workout & Boot Cleanup` covering all CUJs and edge cases (overtime entry, dual silent rest cancel, concrete singular/plural buttons, `+1` vs exact commit, planned vs actual duration, swipe/pause/reset locks, background catch-up past `+03:00`, 0-round abort preserving logged strength sets, `emom`/`interval`/standalone Timer non-overtime, Today `Action | Coach | Vitals` switching, Glance Strip sync on overrides & offline `saveManualWeight`, minimised completed workout vs `roomForMore`, Rest-Day label fix, pre-workout Coach Tomorrow Forecast, silent 0-work restore vs with-work toast, and removal of Today hydration/Garmin banner).

### Verification Plan

*   **Frontend Unit & Integration Suites (5 Node suites):** Run all `tests/test_*.js` via Node, verifying zero errors, all 3 EOF zero-hex CSS checks green, `PASS [22]` HTML integrity green, and `PASS [1]`–`PASS [56]` green.
*   **Backend Regression Suites (6 Python suites):** Run all `tests/test_*.py` via `.\.venv\Scripts\python.exe`, verifying zero regressions.
*   **Deployment Verification:** Commit to `main`, push to `origin main`, and confirm live Railway deployment `[SUCCESS]`.

--------------------------------------------------------------------------------

*Drafted with EGM*
