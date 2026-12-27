    // ==================== ELEPHANT-GOLDFISH ADAPTIVE FUEL & RUNWAY ENGINE ====================
    let athleteDailyBudget = 2741;
    let athleteProteinAnchor = 200;
    let dailyLoggedCalories = 0;
    let dailyLoggedProtein = 0;
    let dailyLoggedMealsList = [];
    let activeDietStrategy = 'balanced';
    let currentCarbCycleLevel = 'high';
    const PULSE_FASTING_STORAGE_KEY = 'pulse_fasting_timer_state';
    let currentFastingProtocol = '16_8';
    let fastingTimerState = { running: false, startedAtMs: null, accumulatedSec: 0 };
    let fastingTimerInterval = null;
    let solverProteinTarget = 45;
    let activeRetailStore = 'tesco';
    let activeFuelView = 'today';
    let fuelMacroDisplayMode = 'remaining';
    try {
      const savedMacroMode = localStorage.getItem('pulse_fuel_macro_mode');
      if (savedMacroMode === 'consumed' || savedMacroMode === 'remaining') {
        fuelMacroDisplayMode = savedMacroMode;
      }
    } catch (e) {}
    const _openMealSlots = new Set();

    function switchFuelView(viewKey) {
      const resolved = (viewKey === 'trends' || viewKey === 'plan') ? viewKey : 'today';
      activeFuelView = resolved;
      if (typeof window !== 'undefined') window.activeFuelView = resolved;
      const viewMap = {
        today: ['btnFuelToday', 'fuelViewToday'],
        trends: ['btnFuelTrends', 'fuelViewTrends'],
        plan: ['btnFuelPlan', 'fuelViewPlan']
      };
      Object.entries(viewMap).forEach(([k, [btnId, panelId]]) => {
        const isActive = k === resolved;
        const btn = document.getElementById(btnId);
        const panel = document.getElementById(panelId);
        if (btn) btn.classList.toggle('active', isActive);
        if (panel) panel.classList.toggle('active', isActive);
      });
      if (typeof beep === 'function') beep(520, 0.03);
    }

    function toggleFuelMacroDisplayMode() {
      fuelMacroDisplayMode = fuelMacroDisplayMode === 'remaining' ? 'consumed' : 'remaining';
      try {
        localStorage.setItem('pulse_fuel_macro_mode', fuelMacroDisplayMode);
      } catch (e) {}
      updateRunwayUI();
      if (typeof beep === 'function') beep(560, 0.03);
    }

    function updateDietStrategyCopy() {
      let strat = 'balanced';
      try {
        strat = activeDietStrategy || localStorage.getItem('pulse_diet_strategy') || 'balanced';
      } catch (e) {
        strat = activeDietStrategy || 'balanced';
      }
      const badgeLabels = {
        balanced: 'BALANCED HYBRID',
        lowcarb: 'LOW CARB',
        carbcycle: 'CARB CYCLING',
        fasting: 'FASTING HUB',
        custom: 'PRO-DIAL CUSTOM'
      };
      const badgeEl = document.getElementById('dietStrategyBadge');
      if (badgeEl) badgeEl.innerText = badgeLabels[strat] || 'BALANCED HYBRID';

      const balTargets = _resolveComputedFuelTargets({ dietStrategy: 'balanced' });
      const lcTargets = _resolveComputedFuelTargets({ dietStrategy: 'lowcarb' });
      const elBalProt = document.getElementById('dietBalancedProt');
      if (elBalProt) elBalProt.innerText = `${balTargets.protein_target_g}g`;
      const elBalCarbs = document.getElementById('dietBalancedCarbs');
      if (elBalCarbs) elBalCarbs.innerText = `${balTargets.carbs_target_g}g`;
      const elLcCarbs = document.getElementById('dietLowCarbCarbs');
      if (elLcCarbs) elLcCarbs.innerText = `${lcTargets.carbs_target_g}g`;
      const elLcProt = document.getElementById('dietLowCarbProt');
      if (elLcProt) elLcProt.innerText = `${lcTargets.protein_target_g}g`;
    }

    if (typeof window !== 'undefined') {
      window.activeFuelView = activeFuelView;
      window.switchFuelView = switchFuelView;
      window.toggleFuelMacroDisplayMode = toggleFuelMacroDisplayMode;
      window.updateDietStrategyCopy = updateDietStrategyCopy;
    }

    const DEFAULT_MND_10D_HISTORY = {
      "window_days": 0,
      "start_date": null,
      "end_date": null,
      "averages_10d": { "calories": 0, "protein": 0, "carbs": 0, "fat": 0.0, "fiber": 0.0, "sodium": 0, "sugar_g": 0.0, "sat_fat_g": 0.0 },
      "averages_7d": { "calories": 0, "protein": 0, "carbs": 0, "fat": 0.0, "fiber": 0.0, "sodium": 0, "sugar_g": 0.0, "sat_fat_g": 0.0 },
      "days": []
    };

    function _createEmptyMndMeals() {
      return {
        "breakfast": { "name": "Breakfast", "time": "Pending", "calories": 0, "protein": 0, "carbs": 0, "fat": 0, "items": [] },
        "lunch": { "name": "Lunch", "time": "Pending", "calories": 0, "protein": 0, "carbs": 0, "fat": 0, "items": [] },
        "dinner": { "name": "Dinner", "time": "Pending", "calories": 0, "protein": 0, "carbs": 0, "fat": 0, "items": [] },
        "snacks": { "name": "Snacks & Hydration", "time": "Pending", "calories": 0, "protein": 0, "carbs": 0, "fat": 0, "items": [] }
      };
    }

    function _createEmptyMndTotals() {
      return {
        "calories": 0,
        "protein": 0,
        "carbs": 0,
        "fat": 0,
        "fiber": 0,
        "sodium": 0,
        "water": 0.0,
        "sugar_g": 0.0,
        "sat_fat_g": 0.0
      };
    }

    // ==================== MYNETDIARY ENGINE STATE & DATA STORE ====================
    let myNetDiaryData = {
      "date": (typeof getLocalDateStr === 'function' ? getLocalDateStr() : null),
      "totals": _createEmptyMndTotals(),
      "history": DEFAULT_MND_10D_HISTORY,
      "meals": _createEmptyMndMeals()
    };

    function _readFuelJsonPref(lsKey) {
      try {
        const raw = localStorage.getItem(lsKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      } catch (e) {}
      return null;
    }

    function computeMacroTargets({
      baseCalories = 2092,
      activeCalories = 0,
      baseProtein = 200,
      dietStrategy = 'balanced',
      carbCycleLevel = 'mod',
      customGoalMacros = null,
      proDialMacros = null,
      goalKey = null
    } = {}) {
      const nBaseCals = Number(baseCalories);
      const bCals = (baseCalories !== null && baseCalories !== undefined && Number.isFinite(nBaseCals) && nBaseCals > 0) ? nBaseCals : 2092;
      const nActCals = Number(activeCalories);
      const aCals = (activeCalories !== null && activeCalories !== undefined && Number.isFinite(nActCals)) ? Math.max(0, nActCals) : 0;
      const nBaseProt = Number(baseProtein);
      const bProt = (baseProtein !== null && baseProtein !== undefined && Number.isFinite(nBaseProt) && nBaseProt > 0) ? nBaseProt : 200;

      const calorieTarget = Math.round(bCals + aCals);

      let proteinTarget = null;
      if (dietStrategy === 'custom' && proDialMacros && typeof proDialMacros === 'object') {
        const pdP = Number(proDialMacros.protein);
        if (Number.isFinite(pdP) && pdP > 0) proteinTarget = Math.round(pdP);
      }
      if (proteinTarget === null && goalKey === 'custom' && customGoalMacros && typeof customGoalMacros === 'object') {
        const cgP = Number(customGoalMacros.protein);
        if (Number.isFinite(cgP) && cgP > 0) proteinTarget = Math.round(cgP);
      }
      if (proteinTarget === null) proteinTarget = Math.round(bProt);

      const remCals = Math.max(0, calorieTarget - proteinTarget * 4);
      const strategy = String(dietStrategy || 'balanced').trim().toLowerCase();

      let carbsG;
      let fatG;
      if (strategy === 'lowcarb') {
        carbsG = 75;
        fatG = Math.max(40, Math.round(Math.max(0, remCals - 75 * 4) / 9));
      } else if (strategy === 'carbcycle') {
        const carbMap = { high: 300, mod: 200, low: 80 };
        const lvl = String(carbCycleLevel || 'mod').trim().toLowerCase();
        carbsG = carbMap[lvl] !== undefined ? carbMap[lvl] : 200;
        fatG = Math.max(30, Math.round(Math.max(0, remCals - carbsG * 4) / 9));
      } else if (strategy === 'fasting') {
        carbsG = Math.max(50, Math.round((remCals * 0.55) / 4));
        fatG = Math.max(35, Math.round((remCals * 0.45) / 9));
      } else if (strategy === 'custom') {
        const rawFp = (proDialMacros && typeof proDialMacros === 'object' && proDialMacros.fat_pct !== undefined && proDialMacros.fat_pct !== null)
          ? Number(proDialMacros.fat_pct)
          : NaN;
        const fatPct = Number.isFinite(rawFp) ? Math.max(15, Math.min(65, rawFp)) : 30;
        fatG = Math.max(20, Math.round((calorieTarget * (fatPct / 100)) / 9));
        carbsG = Math.max(20, Math.round((calorieTarget - proteinTarget * 4 - calorieTarget * (fatPct / 100)) / 4));
      } else {
        carbsG = Math.max(50, Math.round((remCals * 0.62) / 4));
        fatG = Math.max(30, Math.round((remCals * 0.38) / 9));
      }

      return {
        calorie_target: calorieTarget,
        protein_target_g: proteinTarget,
        carbs_target_g: carbsG,
        fat_target_g: fatG
      };
    }
    if (typeof window !== 'undefined') window.computeMacroTargets = computeMacroTargets;

    function _getActiveTodayFlex() {
      const state = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const fa = (state && state.nutrition && state.nutrition.flex_active && typeof state.nutrition.flex_active === 'object')
        ? state.nutrition.flex_active
        : null;
      if (!fa) return null;
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : '';
      if (fa.date && todayIso && String(fa.date).slice(0, 10) !== todayIso) return null;
      const adj = Number(fa.adjustment_kcal);
      if (!Number.isFinite(adj) || adj === 0) return null;
      return {
        ...fa,
        adjustment_kcal: Math.round(adj),
        carb_delta_g: Math.round(Number(fa.carb_delta_g) || 0),
        fat_delta_g: Math.round(Number(fa.fat_delta_g) || 0)
      };
    }

    function getPlateauKcalTrimState(todayIsoOpt = null) {
      const todayIso = String(todayIsoOpt || ((typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10))).slice(0, 10);
      let pref = _readFuelJsonPref('pulse_plateau_kcal_trim');
      if (!pref || typeof pref !== 'object') {
        const srv = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.nutrition)
          ? window.BAKED_LIVE_STATE.nutrition.plateau_trim
          : null;
        if (srv && typeof srv === 'object') pref = srv;
      }
      const active = Boolean(pref && pref.active === true);
      const rawTrim = active ? Math.round(Number(pref.trim_kcal) || 0) : 0;
      const trimKcal = (active && rawTrim >= 50 && rawTrim <= 500) ? rawTrim : 0;
      const effFrom = (active && pref.effective_from) ? String(pref.effective_from).slice(0, 10) : '';
      const setAt = (pref && pref.set_at) ? String(pref.set_at) : '';
      const rawBaseW = (pref && pref.baseline_weight_kg !== undefined && pref.baseline_weight_kg !== null) ? Number(pref.baseline_weight_kg) : NaN;
      const rawBaseL = (pref && pref.baseline_lean_kg !== undefined && pref.baseline_lean_kg !== null) ? Number(pref.baseline_lean_kg) : NaN;
      const baselineWeightKg = (Number.isFinite(rawBaseW) && rawBaseW > 20 && rawBaseW < 300) ? Number(rawBaseW.toFixed(2)) : null;
      const baselineLeanKg = (Number.isFinite(rawBaseL) && rawBaseL > 20 && rawBaseL < 200) ? Number(rawBaseL.toFixed(2)) : null;
      const state = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const n = state.nutrition || {};
      const illnessToday = Boolean(n.illness_active === true && (!state.date || state.date === todayIso));
      const holidayToday = Boolean(typeof getHolidayModeState === 'function' && getHolidayModeState(todayIso).active_today);
      const scheduledFuture = Boolean(active && trimKcal > 0 && effFrom && todayIso && todayIso < effFrom);
      const appliedToday = Boolean(active && trimKcal > 0 && !scheduledFuture && !illnessToday && !holidayToday);
      return {
        active: Boolean(active && trimKcal > 0),
        trim_kcal: trimKcal,
        effective_from: effFrom,
        set_at: setAt,
        baseline_weight_kg: baselineWeightKg,
        baseline_lean_kg: baselineLeanKg,
        applied_today: appliedToday,
        scheduled_future: scheduledFuture
      };
    }

    function evaluatePlateauTrimRemovalSignal(todayIsoOpt = null) {
      const todayIso = String(todayIsoOpt || ((typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10))).slice(0, 10);
      const trim = getPlateauKcalTrimState(todayIso);
      if (!trim.active) {
        return { shouldRemove: false, code: null, tone: 'none', badge: '', reason: '' };
      }

      const liveState = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const renpho = (liveState.renpho && typeof liveState.renpho === 'object') ? liveState.renpho : {};
      const athlete = (liveState.athlete && typeof liveState.athlete === 'object') ? liveState.athlete : {};
      const nut = (liveState.nutrition && typeof liveState.nutrition === 'object') ? liveState.nutrition : {};
      const summary = (typeof window !== 'undefined' && window.PULSE_ANALYTICS_SUMMARY) ? window.PULSE_ANALYTICS_SUMMARY : {};
      const tdee = (summary && summary.adaptive_tdee && typeof summary.adaptive_tdee === 'object') ? summary.adaptive_tdee : null;
      const ov = (summary && summary.overreaching && typeof summary.overreaching === 'object') ? summary.overreaching : null;
      const auto = (summary && summary.autonomic && typeof summary.autonomic === 'object') ? summary.autonomic : null;

      const rawW = renpho.weight_kg ?? athlete.weight_kg ?? null;
      const liveW = (rawW !== null && rawW !== undefined && Number.isFinite(Number(rawW)) && Number(rawW) > 0) ? Number(rawW) : null;
      const rawBf = renpho.body_fat_pct ?? athlete.body_fat_pct ?? null;
      const liveBf = (rawBf !== null && rawBf !== undefined && Number.isFinite(Number(rawBf)) && Number(rawBf) > 0) ? Number(rawBf) : null;
      const bfEstimated = Boolean(renpho.bf_estimated || String(renpho.weight_source || renpho.source || '') === 'live_mynetdiary_weight');
      const rawLean = (!bfEstimated) ? (renpho.lean_mass_kg ?? athlete.lean_mass_kg ?? null) : null;
      const liveLean = (rawLean !== null && rawLean !== undefined && Number.isFinite(Number(rawLean)) && Number(rawLean) > 0) ? Number(rawLean) : null;
      const targetBf = Number(athlete.target_body_fat_pct ?? (typeof window !== 'undefined' && window.athleteProfile && window.athleteProfile.targetBfPct) ?? 15.0) || 15.0;
      const trendWk = (tdee && tdee.status === 'ready' && Number.isFinite(Number(tdee.weight_trend_kg_per_week)))
        ? Number(tdee.weight_trend_kg_per_week)
        : null;

      // 1. Target body fat reached
      if (!bfEstimated && liveBf !== null && liveBf <= targetBf) {
        return {
          shouldRemove: true,
          code: 'goal_reached',
          tone: 'success',
          badge: '🎯 Goal Reached',
          reason: `Body fat reached ${liveBf.toFixed(1)}% (<= ${targetBf.toFixed(1)}% target) — restore your normal calorie target.`
        };
      }

      // 2. Muscle protection: losing too fast (>0.75 kg/wk) or lean mass dipping >=0.4 kg
      const leanDrop = (trim.baseline_lean_kg !== null && liveLean !== null)
        ? Number((trim.baseline_lean_kg - liveLean).toFixed(2))
        : null;
      if ((trendWk !== null && trendWk <= -0.75) || (leanDrop !== null && leanDrop >= 0.4)) {
        const parts = [];
        if (trendWk !== null && trendWk <= -0.75) parts.push(`losing ${Math.abs(trendWk).toFixed(2)} kg/wk`);
        if (leanDrop !== null && leanDrop >= 0.4) parts.push(`lean mass down ${leanDrop.toFixed(2)} kg`);
        return {
          shouldRemove: true,
          code: 'muscle_protection',
          tone: 'danger',
          badge: '🛡️ Protect Lean Mass',
          reason: `Deficit is steep (${parts.join(' & ')}) — clear the -${trim.trim_kcal} kcal cut to protect muscle.`
        };
      }

      // 3. Recovery / autonomic / systemic deload strain
      const illnessToday = Boolean(nut.illness_active === true && (!liveState.date || liveState.date === todayIso));
      const hrvWatch = Boolean(auto && Number(auto.alert_level || 0) >= 1);
      const acwrVal = (ov && Number.isFinite(Number(ov.acwr))) ? Number(ov.acwr) : null;
      const acwrHigh = Boolean(ov && (ov.status === 'deload_recommended' || (acwrVal !== null && acwrVal >= 1.25)));
      if (illnessToday || hrvWatch || acwrHigh) {
        const drivers = [];
        if (illnessToday) drivers.push('Illness active');
        if (hrvWatch) drivers.push(Number(auto.alert_level || 0) >= 2 ? 'Autonomic alert' : 'HRV Watch');
        if (acwrHigh) drivers.push(acwrVal !== null ? `ACWR ${acwrVal.toFixed(2)}` : 'Systemic deload');
        return {
          shouldRemove: true,
          code: 'recovery_strain',
          tone: 'warning',
          badge: '⚠️ Recovery Guard',
          reason: `Recovery strained (${drivers.join(' • ')}) — restore normal calories until HRV & readiness bounce back.`
        };
      }

      // 4. Plateau broken (weight dropped >=0.5 kg since cut started OR Adaptive TDEE loss >=0.35 kg/wk)
      const weightDrop = (trim.baseline_weight_kg !== null && liveW !== null)
        ? Number((trim.baseline_weight_kg - liveW).toFixed(2))
        : null;
      if ((weightDrop !== null && weightDrop >= 0.5) || (trendWk !== null && trendWk <= -0.35)) {
        const proof = (weightDrop !== null && weightDrop >= 0.5)
          ? `down ${weightDrop.toFixed(2)} kg since cut started`
          : `losing ${Math.abs(trendWk).toFixed(2)} kg/wk`;
        return {
          shouldRemove: true,
          code: 'plateau_broken',
          tone: 'success',
          badge: '✅ Plateau Broken',
          reason: `Fat loss is moving again (${proof}) — safe to restore your normal calorie target.`
        };
      }

      // 5. 14-day review check-in so a cut never stays forgotten indefinitely
      const startIso = trim.effective_from || (trim.set_at ? String(trim.set_at).slice(0, 10) : '');
      if (startIso && /^\d{4}-\d{2}-\d{2}$/.test(startIso)) {
        const daysActive = Math.floor((Date.parse(`${todayIso}T12:00:00Z`) - Date.parse(`${startIso}T12:00:00Z`)) / 86400000);
        if (daysActive >= 14) {
          return {
            shouldRemove: true,
            code: 'review_14d',
            tone: 'warning',
            badge: '📅 14D Cut Review',
            reason: `You've run the -${trim.trim_kcal} kcal/d cut for ${daysActive} days — review progress or restore normal calories.`
          };
        }
      }

      return { shouldRemove: false, code: null, tone: 'none', badge: '', reason: '' };
    }

    function _syncLocalNutritionWithPlateauTrim(trimState) {
      if (typeof window === 'undefined' || !window.BAKED_LIVE_STATE) return;
      const st = window.BAKED_LIVE_STATE;
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      if (!st.nutrition || typeof st.nutrition !== 'object') st.nutrition = {};
      st.nutrition.plateau_trim = trimState.active ? {
        active: true,
        trim_kcal: trimState.trim_kcal,
        effective_from: trimState.effective_from,
        applied_today: trimState.applied_today
      } : null;
      const computed = _resolveComputedFuelTargets();
      if (computed && Number(computed.calorie_target) > 0) {
        const inAppBurn = (typeof getTodayInAppBurn === 'function') ? getTodayInAppBurn(st.garmin) : 0;
        st.nutrition.calorie_target = Math.max(1200, Math.round(computed.calorie_target - inAppBurn));
        st.nutrition.protein_target_g = computed.protein_target_g;
        st.nutrition.carbs_target_g = computed.carbs_target_g;
        st.nutrition.fat_target_g = computed.fat_target_g;
        if (!st.date) st.date = todayIso;
      }
    }

    function setPlateauKcalTrim(nextObj, opts = {}) {
      const normalized = (nextObj && typeof nextObj === 'object' && nextObj.active === true && Number(nextObj.trim_kcal) >= 50)
        ? {
            active: true,
            trim_kcal: Math.min(500, Math.max(50, Math.round(Number(nextObj.trim_kcal) || 250))),
            effective_from: nextObj.effective_from ? String(nextObj.effective_from).slice(0, 10) : '',
            set_at: nextObj.set_at ? String(nextObj.set_at) : new Date().toISOString(),
            baseline_weight_kg: (nextObj.baseline_weight_kg !== undefined && nextObj.baseline_weight_kg !== null && Number.isFinite(Number(nextObj.baseline_weight_kg)) && Number(nextObj.baseline_weight_kg) > 20)
              ? Number(Number(nextObj.baseline_weight_kg).toFixed(2))
              : null,
            baseline_lean_kg: (nextObj.baseline_lean_kg !== undefined && nextObj.baseline_lean_kg !== null && Number.isFinite(Number(nextObj.baseline_lean_kg)) && Number(nextObj.baseline_lean_kg) > 20)
              ? Number(Number(nextObj.baseline_lean_kg).toFixed(2))
              : null
          }
        : {
            active: false,
            trim_kcal: 0,
            effective_from: '',
            set_at: (nextObj && nextObj.set_at) ? String(nextObj.set_at) : new Date().toISOString(),
            baseline_weight_kg: null,
            baseline_lean_kg: null
          };
      try {
        localStorage.setItem('pulse_plateau_kcal_trim', JSON.stringify(normalized));
      } catch (e) {}
      const trimState = getPlateauKcalTrimState();
      _syncLocalNutritionWithPlateauTrim(trimState);
      if (!(opts && opts.fromBoot) && typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud('plateau_kcal_trim', true);
      }
      if (typeof renderMyNetDiaryEngine === 'function') {
        try { renderMyNetDiaryEngine(); } catch (e) {}
      }
      if (typeof renderTodayTrainingRecommendations === 'function') {
        try { renderTodayTrainingRecommendations(); } catch (e) {}
      }
      return trimState;
    }

    function clearPlateauEatLessLever() {
      const res = setPlateauKcalTrim({ active: false, trim_kcal: 0, effective_from: '' });
      if (typeof beep === 'function') beep(520, 0.08);
      if (typeof showToast === 'function') showToast('✓ -250 kcal cut cleared — normal calorie target restored');
      return res;
    }

    function applyPlateauEatLessLever(trimKcal = 250) {
      const cur = getPlateauKcalTrimState();
      if (cur.active) {
        return clearPlateauEatLessLever();
      }
      const trimAmt = Math.min(500, Math.max(50, Math.round(Number(trimKcal) || 250)));
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      const tmrDt = new Date(`${todayIso}T12:00:00Z`);
      tmrDt.setUTCDate(tmrDt.getUTCDate() + 1);
      const tomorrowIso = tmrDt.toISOString().slice(0, 10);

      const currentTarget = getCanonicalDailyCalorieTarget();
      const tighterCap = Math.max(1600, currentTarget - trimAmt);
      const consumedCals = Number((typeof myNetDiaryData !== 'undefined' && myNetDiaryData?.totals?.calories) || 0);
      const startTomorrow = consumedCals >= tighterCap;
      const effectiveFrom = startTomorrow ? tomorrowIso : todayIso;

      const liveSt = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const renpho = (liveSt.renpho && typeof liveSt.renpho === 'object') ? liveSt.renpho : {};
      const athlete = (liveSt.athlete && typeof liveSt.athlete === 'object') ? liveSt.athlete : {};
      const bfEst = Boolean(renpho.bf_estimated || String(renpho.weight_source || renpho.source || '') === 'live_mynetdiary_weight');
      const snapW = Number(renpho.weight_kg ?? athlete.weight_kg);
      const snapL = (!bfEst) ? Number(renpho.lean_mass_kg ?? athlete.lean_mass_kg) : NaN;

      const applied = setPlateauKcalTrim({
        active: true,
        trim_kcal: trimAmt,
        effective_from: effectiveFrom,
        set_at: new Date().toISOString(),
        baseline_weight_kg: (Number.isFinite(snapW) && snapW > 20 && snapW < 300) ? Number(snapW.toFixed(2)) : null,
        baseline_lean_kg: (Number.isFinite(snapL) && snapL > 20 && snapL < 200) ? Number(snapL.toFixed(2)) : null
      });
      if (typeof beep === 'function') beep(780, 0.08);
      if (typeof showToast === 'function') {
        if (startTomorrow) {
          showToast(`✓ -${trimAmt} kcal/d cut scheduled from tomorrow onwards (today already at ${consumedCals.toLocaleString()} kcal)`);
        } else {
          showToast(`✓ -${trimAmt} kcal/d cut active today & going forwards (~${tighterCap.toLocaleString()} kcal today)`);
        }
      }
      return applied;
    }

    function renderFuelPlanPlateauCutCard() {
      const card = typeof document !== 'undefined' ? document.getElementById('fuelPlanPlateauCutCard') : null;
      if (!card) return;
      const trim = getPlateauKcalTrimState();
      const removal = evaluatePlateauTrimRemovalSignal();
      const currentTarget = getCanonicalDailyCalorieTarget();
      const normalTarget = trim.applied_today ? (currentTarget + trim.trim_kcal) : currentTarget;
      const tighterCap = Math.max(1600, normalTarget - 250);
      const consumedCals = Number((typeof myNetDiaryData !== 'undefined' && myNetDiaryData?.totals?.calories) || 0);
      const startsTomorrowIfActivated = consumedCals >= tighterCap;

      let statusLabel = 'Baseline';
      let statusColor = 'var(--text-muted)';
      let statusBg = 'rgba(255,255,255,0.06)';
      let statusBorder = 'rgba(255,255,255,0.12)';
      if (trim.active && removal.shouldRemove) {
        statusLabel = removal.badge || 'Removal Suggested';
        statusColor = removal.tone === 'danger' ? '#fca5a5' : (removal.tone === 'success' ? '#6ee7b7' : '#fcd34d');
        statusBg = removal.tone === 'danger' ? 'rgba(239,68,68,0.14)' : (removal.tone === 'success' ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.14)');
        statusBorder = removal.tone === 'danger' ? 'rgba(239,68,68,0.4)' : (removal.tone === 'success' ? 'rgba(16,185,129,0.4)' : 'rgba(245,158,11,0.4)');
      } else if (trim.active) {
        statusLabel = trim.applied_today ? `Active (-${trim.trim_kcal}/d)` : `Starts ${trim.effective_from || 'Tomorrow'}`;
        statusColor = '#c4b5fd';
        statusBg = 'rgba(139,92,246,0.16)';
        statusBorder = 'rgba(139,92,246,0.45)';
      }

      const btnLabel = trim.active
        ? (removal.shouldRemove ? 'Restore Normal Target' : `Clear -${trim.trim_kcal} kcal/d Cut`)
        : (startsTomorrowIfActivated ? 'Schedule -250 kcal/d From Tomorrow' : 'Activate -250 kcal/d Cut');
      const btnBg = trim.active
        ? (removal.shouldRemove ? 'rgba(16,185,129,0.22)' : 'rgba(255,255,255,0.08)')
        : 'rgba(139,92,246,0.25)';
      const btnColor = trim.active && removal.shouldRemove ? '#a7f3d0' : '#fff';
      const btnBorder = trim.active
        ? (removal.shouldRemove ? 'rgba(16,185,129,0.5)' : 'rgba(255,255,255,0.2)')
        : 'rgba(139,92,246,0.5)';

      const removalHtml = (trim.active && removal.shouldRemove)
        ? `<div style="margin-top:8px; padding:8px 10px; border-radius:8px; background:${statusBg}; border:1px solid ${statusBorder}; font-size:11.5px; color:#fff; line-height:1.4;"><strong>${_escFlex(removal.badge)}:</strong> ${_escFlex(removal.reason)}</div>`
        : '';

      card.innerHTML = `
<div class="card" style="padding:12px 14px; margin-bottom:12px; border:1px solid ${trim.active ? statusBorder : 'var(--border)'}; background:var(--surface-card, #14161e); border-radius:12px;">
<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
<div style="font-size:12.5px; font-weight:800; color:#fff;">📉 Manual Deficit Cut (-250 kcal/d)</div>
<span style="font-size:10px; font-weight:800; color:${statusColor}; background:${statusBg}; border:1px solid ${statusBorder}; padding:2px 8px; border-radius:5px;">${_escFlex(statusLabel)}</span>
</div>
<div style="font-size:11.5px; color:var(--text-secondary); margin-top:6px; line-height:1.45;">
Trims 250 kcal/d from carbs &amp; fats going forwards while keeping your <strong>protein anchor locked</strong> (auto-pauses if sick; suggests removal once weight moves or recovery strains).
</div>
${removalHtml}
<button type="button" id="btnFuelPlanTogglePlateauCut" onclick="applyPlateauEatLessLever(250)" style="margin-top:9px; width:100%; padding:9px 12px; font-size:12px; font-weight:800; border-radius:8px; background:${btnBg}; color:${btnColor}; border:1px solid ${btnBorder}; cursor:pointer;">${_escFlex(btnLabel)}</button>
</div>
      `;
    }

    // ==================== HOLIDAY / PAUSE TRACKING MODE ====================
    function _shiftIsoDays(isoStr, deltaDays) {
      const base = isoStr && /^\d{4}-\d{2}-\d{2}$/.test(isoStr) ? isoStr : ((typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10));
      const dt = new Date(`${base}T12:00:00Z`);
      dt.setUTCDate(dt.getUTCDate() + Math.round(Number(deltaDays || 0)));
      return dt.toISOString().slice(0, 10);
    }

    function _isoDayDiff(fromIso, toIso) {
      if (!fromIso || !toIso) return 0;
      const a = new Date(`${fromIso}T12:00:00Z`).getTime();
      const b = new Date(`${toIso}T12:00:00Z`).getTime();
      return Math.round((b - a) / 86400000);
    }

    function getHolidayModeState(todayIsoOpt = null) {
      const todayIso = String(todayIsoOpt || ((typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10))).slice(0, 10);
      let pref = null;
      try {
        const raw = localStorage.getItem('pulse_holiday_mode');
        if (raw) pref = JSON.parse(raw);
      } catch (e) {}
      if (!pref || typeof pref !== 'object') {
        const st = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
        const sum = (typeof window !== 'undefined' && window.PULSE_ANALYTICS_SUMMARY) ? window.PULSE_ANALYTICS_SUMMARY : {};
        pref = (st.nutrition && st.nutrition.holiday_mode) || sum.holiday_mode || null;
      }
      if (!pref || typeof pref !== 'object' || pref.active !== true) {
        return {
          active: false,
          active_today: false,
          post_holiday_shield: false,
          scale_shield_active: false,
          shield_hours_remaining: 0,
          days_remaining: 0,
          start_date: '',
          end_date: '',
          label: ''
        };
      }
      const startDate = pref.start_date ? String(pref.start_date).slice(0, 10) : '';
      let endDate = pref.end_date ? String(pref.end_date).slice(0, 10) : '';
      if (startDate && endDate && endDate < startDate) endDate = startDate;
      const label = String(pref.label || '').trim().slice(0, 40) || 'Holiday Break';
      const activeToday = Boolean((!startDate || todayIso >= startDate) && (!endDate || todayIso <= endDate));
      let postHolidayShield = false;
      let shieldHoursRemaining = 0;
      if (!activeToday && endDate) {
        const daysAfter = _isoDayDiff(endDate, todayIso);
        if (daysAfter >= 1 && daysAfter <= 2) {
          postHolidayShield = true;
          shieldHoursRemaining = Math.max(24, (3 - daysAfter) * 24);
        }
      } else if (activeToday) {
        shieldHoursRemaining = 48;
      }
      const daysRemaining = (activeToday && endDate) ? Math.max(0, _isoDayDiff(todayIso, endDate) + 1) : 0;
      return {
        active: true,
        active_today: activeToday,
        post_holiday_shield: postHolidayShield,
        scale_shield_active: Boolean(activeToday || postHolidayShield),
        shield_hours_remaining: shieldHoursRemaining,
        days_remaining: daysRemaining,
        start_date: startDate,
        end_date: endDate,
        label
      };
    }

    function setHolidayModeState(nextObj, opts = {}) {
      const normalized = (nextObj && typeof nextObj === 'object' && nextObj.active === true)
        ? {
            active: true,
            start_date: nextObj.start_date ? String(nextObj.start_date).slice(0, 10) : '',
            end_date: nextObj.end_date ? String(nextObj.end_date).slice(0, 10) : '',
            label: String(nextObj.label || 'Holiday Break').trim().slice(0, 40) || 'Holiday Break'
          }
        : {
            active: false,
            start_date: '',
            end_date: '',
            label: ''
          };
      if (normalized.active && normalized.start_date && normalized.end_date && normalized.end_date < normalized.start_date) {
        normalized.end_date = normalized.start_date;
      }
      try {
        localStorage.setItem('pulse_holiday_mode', JSON.stringify(normalized));
      } catch (e) {}
      const computed = getHolidayModeState();
      if (typeof window !== 'undefined') {
        if (!window.BAKED_LIVE_STATE) window.BAKED_LIVE_STATE = {};
        if (!window.BAKED_LIVE_STATE.nutrition) window.BAKED_LIVE_STATE.nutrition = {};
        window.BAKED_LIVE_STATE.nutrition.holiday_mode = computed;
      }
      if (!(opts && opts.fromBoot) && typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud('holiday_mode', true);
      }
      renderFuelPlanHolidayCard();
      renderFuelPlateauTrimBanner();
      if (typeof _updateFuelTodayFlexBanner === 'function') {
        _updateFuelTodayFlexBanner((typeof window !== 'undefined' && window._lastFlexRefeedStatus) || null);
      }
      if (typeof renderMyNetDiaryEngine === 'function') {
        try { renderMyNetDiaryEngine(); } catch (e) {}
      }
      if (typeof renderTodayTrainingRecommendations === 'function') {
        try { renderTodayTrainingRecommendations(); } catch (e) {}
      }
      return computed;
    }

    function activateHolidayMode(daysCount = 4, labelOpt = 'Holiday Break') {
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      const span = Math.max(1, Math.min(30, Math.round(Number(daysCount || 4))));
      const endIso = _shiftIsoDays(todayIso, span - 1);
      const lbl = String(labelOpt || 'Holiday Break').trim().slice(0, 40) || 'Holiday Break';
      const st = setHolidayModeState({ active: true, start_date: todayIso, end_date: endIso, label: lbl });
      if (typeof beep === 'function') beep(720, 0.06);
      if (typeof showToast === 'function') showToast(`🎄 Holiday Mode on through ${endIso} — food tracking paused & Scale Shield active`);
      return st;
    }

    function applyCustomHolidayModeDates() {
      const startEl = typeof document !== 'undefined' ? document.getElementById('holidayStartInput') : null;
      const endEl = typeof document !== 'undefined' ? document.getElementById('holidayEndInput') : null;
      const labelEl = typeof document !== 'undefined' ? document.getElementById('holidayLabelInput') : null;
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      const sVal = (startEl && startEl.value) ? String(startEl.value).slice(0, 10) : todayIso;
      const eVal = (endEl && endEl.value) ? String(endEl.value).slice(0, 10) : _shiftIsoDays(sVal, 3);
      if (eVal < sVal) {
        if (typeof showToast === 'function') showToast('End date must be on or after start date');
        return null;
      }
      const lbl = (labelEl && labelEl.value) ? String(labelEl.value).trim().slice(0, 40) : 'Holiday Break';
      const st = setHolidayModeState({ active: true, start_date: sVal, end_date: eVal, label: lbl || 'Holiday Break' });
      if (typeof showToast === 'function') showToast(`🎄 ${st.label} saved (${sVal} → ${eVal})`);
      return st;
    }

    function endHolidayMode(keepShield = true) {
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      if (keepShield) {
        const cur = getHolidayModeState(todayIso);
        const yestIso = _shiftIsoDays(todayIso, -1);
        const startIso = (cur.start_date && cur.start_date <= yestIso) ? cur.start_date : yestIso;
        const st = setHolidayModeState({
          active: true,
          start_date: startIso,
          end_date: yestIso,
          label: cur.label || 'Holiday Break'
        });
        if (typeof showToast === 'function') showToast('✓ Resumed normal tracking — 48h Post-Holiday Scale Shield stays on');
        return st;
      }
      const st = setHolidayModeState({ active: false, start_date: '', end_date: '', label: '' });
      if (typeof showToast === 'function') showToast('✓ Holiday Mode cleared');
      return st;
    }

    function renderFuelPlanHolidayCard() {
      const card = typeof document !== 'undefined' ? document.getElementById('fuelPlanHolidayModeCard') : null;
      if (!card) return;
      const h = getHolidayModeState();
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      const defEnd = _shiftIsoDays(todayIso, 3);

      if (h.active_today) {
        const untilText = h.end_date ? `through ${_escFlex(h.end_date)}` : 'until you resume';
        card.innerHTML = `
<div class="holiday-card holiday-card-active">
  <div class="holiday-card-head">
    <div class="holiday-card-title">🎄 ${_escFlex(h.label)}</div>
    <span class="holiday-pill holiday-pill-active">Paused ${untilText}</span>
  </div>
  <div class="holiday-card-copy">
    No need to log food. Macro/deficit nudges, <strong>-250 kcal cuts</strong>, and Flex Bank deductions are paused, and the <strong>Scale Shield</strong> stays active through the break + 48h afterward. Keep protein loosely anchored at meals, hydrate, and enjoy easy walks.
  </div>
  <div class="holiday-btn-row">
    <button type="button" class="holiday-btn holiday-btn-primary" onclick="endHolidayMode(true)">Resume Tracking (Keep 48h Shield)</button>
    <button type="button" class="holiday-btn" onclick="endHolidayMode(false)">Clear</button>
  </div>
</div>`;
        return;
      }

      if (h.post_holiday_shield) {
        card.innerHTML = `
<div class="holiday-card holiday-card-shield">
  <div class="holiday-card-head">
    <div class="holiday-card-title">🛡️ 48h Post-Holiday Scale Shield</div>
    <span class="holiday-pill holiday-pill-shield">~${h.shield_hours_remaining}h left</span>
  </div>
  <div class="holiday-card-copy">
    Normal tracking is back on. Temporary post-holiday water &amp; glycogen weight won't trigger plateau or extra-cardio alerts — just resume your regular targets with no payback restriction.
  </div>
  <div class="holiday-btn-row">
    <button type="button" class="holiday-btn" onclick="endHolidayMode(false)">Clear Shield</button>
  </div>
</div>`;
        return;
      }

      card.innerHTML = `
<div class="holiday-card">
  <div class="holiday-card-head">
    <div class="holiday-card-title">🎄 Holiday / Pause Tracking Mode</div>
    <span class="holiday-pill">Off</span>
  </div>
  <div class="holiday-card-copy">
    Pause food tracking for holidays or trips without skewing Adaptive TDEE, Flex Bank, or plateau alerts — includes a 48h post-break Scale Shield.
  </div>
  <div class="holiday-btn-row">
    <button type="button" class="holiday-btn holiday-btn-primary" onclick="activateHolidayMode(4, 'Christmas Break')">Pause 4 Days (Christmas)</button>
    <button type="button" class="holiday-btn" onclick="activateHolidayMode(7, 'Holiday Break')">Pause 7 Days</button>
  </div>
  <details class="holiday-dates-details">
    <summary>Choose custom dates</summary>
    <div class="holiday-dates-grid">
      <label class="holiday-input-group"><span>Start</span><input type="date" id="holidayStartInput" value="${_escFlex(todayIso)}"></label>
      <label class="holiday-input-group"><span>End</span><input type="date" id="holidayEndInput" value="${_escFlex(defEnd)}"></label>
      <label class="holiday-input-group holiday-input-wide"><span>Label</span><input type="text" id="holidayLabelInput" maxlength="40" placeholder="Christmas Break" value="Holiday Break"></label>
    </div>
    <button type="button" class="holiday-btn" style="width:100%; margin-top:6px;" onclick="applyCustomHolidayModeDates()">Pause Selected Dates</button>
  </details>
</div>`;
    }

    function renderFuelPlateauTrimBanner() {
      renderFuelPlanHolidayCard();
      renderFuelPlanPlateauCutCard();
      const el = typeof document !== 'undefined' ? document.getElementById('fuelPlateauTrimBanner') : null;
      if (!el) return;
      const trim = getPlateauKcalTrimState();
      const hol = getHolidayModeState();
      if (!trim.active || hol.active_today) {
        el.style.display = 'none';
        el.innerHTML = '';
        return;
      }
      const removal = evaluatePlateauTrimRemovalSignal();
      if (removal.shouldRemove) {
        const borderCol = removal.tone === 'danger' ? 'rgba(239,68,68,0.5)' : (removal.tone === 'success' ? 'rgba(16,185,129,0.5)' : 'rgba(245,158,11,0.5)');
        const bgCol = removal.tone === 'danger' ? 'rgba(239,68,68,0.14)' : (removal.tone === 'success' ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.14)');
        const txtCol = removal.tone === 'danger' ? '#fecaca' : (removal.tone === 'success' ? '#d1fae5' : '#fef3c7');
        el.style.display = 'block';
        el.innerHTML = `<div class="fuel-today-flex-banner" style="margin-top:6px; border-color:${borderCol}; background:${bgCol}; color:${txtCol}; flex-wrap:wrap; gap:8px;"><span style="flex:1; min-width:180px; line-height:1.35;"><strong>${_escFlex(removal.badge)}:</strong> ${_escFlex(removal.reason)}</span><button type="button" onclick="clearPlateauEatLessLever()" style="background:rgba(255,255,255,0.18); color:#fff; border:1px solid rgba(255,255,255,0.32); border-radius:6px; padding:5px 10px; font-size:11px; font-weight:800; cursor:pointer; white-space:nowrap;">Restore Normal Target</button></div>`;
        return;
      }
      const label = trim.applied_today
        ? `📉 Eat Less Active: -${trim.trim_kcal} kcal/d going forwards (Protein locked)`
        : `📅 Eat Less Scheduled: -${trim.trim_kcal} kcal/d from ${trim.effective_from || 'tomorrow'} (Protein locked)`;
      el.style.display = 'block';
      el.innerHTML = `<div class="fuel-today-flex-banner tone-banking" style="margin-top:6px; border-color:rgba(139,92,246,0.45); background:rgba(139,92,246,0.12); color:#ede9fe;"><span>${_escFlex(label)}</span><button type="button" onclick="clearPlateauEatLessLever()" style="background:rgba(255,255,255,0.12); color:#fff; border:1px solid rgba(255,255,255,0.24); border-radius:5px; padding:3px 8px; font-size:10.5px; font-weight:800; cursor:pointer;">Clear ✕</button></div>`;
    }

    function _resolveComputedFuelTargets(overrides = {}) {
      const gKey = overrides.goalKey || ((typeof currentGoalKey !== 'undefined' && currentGoalKey) ? currentGoalKey : 'recomp');
      const goalObj = (typeof athleteGoals !== 'undefined' && athleteGoals && athleteGoals[gKey]) ? athleteGoals[gKey] : null;
      const state = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const n = state.nutrition || {};
      const activeBurn = (typeof getTodayActiveBurn === 'function') ? getTodayActiveBurn(state) : 0;
      const customGoal = overrides.customGoalMacros !== undefined ? overrides.customGoalMacros : _readFuelJsonPref('pulse_custom_goal_macros');
      const proDial = overrides.proDialMacros !== undefined ? overrides.proDialMacros : _readFuelJsonPref('pulse_pro_dial_macros');
      const baseCals = (overrides.baseCalories !== undefined)
        ? overrides.baseCalories
        : ((Number(n.base_calorie_target) > 0) ? Number(n.base_calorie_target) : ((goalObj && Number(goalObj.calories)) || 2092));
      const baseProt = (overrides.baseProtein !== undefined)
        ? overrides.baseProtein
        : ((Number(n.base_protein_target_g) > 0) ? Number(n.base_protein_target_g) : ((goalObj && Number(goalObj.protein)) || athleteProteinAnchor || 200));
      let strat = overrides.dietStrategy;
      if (!strat) {
        try { strat = activeDietStrategy || localStorage.getItem('pulse_diet_strategy') || 'balanced'; } catch (e) { strat = activeDietStrategy || 'balanced'; }
      }
      let ccLvl = overrides.carbCycleLevel;
      if (!ccLvl) {
        try { ccLvl = currentCarbCycleLevel || localStorage.getItem('pulse_carb_cycle_level') || 'mod'; } catch (e) { ccLvl = currentCarbCycleLevel || 'mod'; }
      }
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : '';
      const illnessToday = Boolean(n && n.illness_active === true && Number(n.illness_maintenance_kcal) > 0 && state.date === todayIso);
      const plateauTrim = getPlateauKcalTrimState(todayIso);
      const effectiveBaseCals = (!illnessToday && plateauTrim.applied_today)
        ? Math.max(1600, baseCals - plateauTrim.trim_kcal)
        : baseCals;
      const baseRes = computeMacroTargets({
        baseCalories: effectiveBaseCals,
        activeCalories: activeBurn,
        baseProtein: baseProt,
        dietStrategy: strat,
        carbCycleLevel: ccLvl,
        customGoalMacros: customGoal,
        proDialMacros: proDial,
        goalKey: gKey
      });
      if (illnessToday) {
        const maintTarget = Math.max(baseRes.calorie_target, Math.round(Number(n.illness_maintenance_kcal)));
        const extra = Math.max(0, maintTarget - baseRes.calorie_target);
        return {
          calorie_target: maintTarget,
          protein_target_g: baseRes.protein_target_g,
          carbs_target_g: Math.max(20, baseRes.carbs_target_g + Math.round((extra * 0.60) / 4)),
          fat_target_g: Math.max(20, baseRes.fat_target_g + Math.round((extra * 0.40) / 9))
        };
      }
      const activeFlex = _getActiveTodayFlex();
      if (activeFlex) {
        return {
          calorie_target: Math.max(1200, baseRes.calorie_target + activeFlex.adjustment_kcal),
          protein_target_g: baseRes.protein_target_g,
          carbs_target_g: Math.max(20, baseRes.carbs_target_g + activeFlex.carb_delta_g),
          fat_target_g: Math.max(20, baseRes.fat_target_g + activeFlex.fat_delta_g)
        };
      }
      return baseRes;
    }

    function getCanonicalDailyCalorieTarget() {
      const state = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : '';
      const n = state.nutrition || null;
      const inAppBurn = (typeof getTodayInAppBurn === 'function') ? getTodayInAppBurn(state.garmin) : 0;
      const localTrim = getPlateauKcalTrimState(todayIso);
      if (n && Number(n.calorie_target) > 0 && state.date === todayIso) {
        const srvApplied = Boolean(n.plateau_trim && n.plateau_trim.applied_today);
        const srvTrimAmt = srvApplied ? Math.round(Number(n.plateau_trim.trim_kcal) || 0) : 0;
        const localTrimAmt = localTrim.applied_today ? localTrim.trim_kcal : 0;
        const trimDelta = srvTrimAmt - localTrimAmt;
        return Math.max(1200, Math.round(Number(n.calorie_target) + inAppBurn + trimDelta));
      }
      const gKey = (typeof currentGoalKey !== 'undefined' && currentGoalKey) ? currentGoalKey : 'recomp';
      const goalBase = (n && Number(n.base_calorie_target) > 0) ? Number(n.base_calorie_target) : ((typeof athleteGoals !== 'undefined' && athleteGoals && athleteGoals[gKey] && Number(athleteGoals[gKey].calories)) || 2092);
      const effectiveBase = localTrim.applied_today ? Math.max(1600, goalBase - localTrim.trim_kcal) : goalBase;
      const activeBurn = (typeof getTodayActiveBurn === 'function') ? getTodayActiveBurn(state) : inAppBurn;
      const activeFlex = _getActiveTodayFlex();
      const flexAdj = activeFlex ? activeFlex.adjustment_kcal : 0;
      return Math.max(1200, Math.round(effectiveBase + activeBurn + flexAdj));
    }
    if (typeof window !== 'undefined') {
      window.getCanonicalDailyCalorieTarget = getCanonicalDailyCalorieTarget;
      window.getPlateauKcalTrimState = getPlateauKcalTrimState;
      window.evaluatePlateauTrimRemovalSignal = evaluatePlateauTrimRemovalSignal;
      window.setPlateauKcalTrim = setPlateauKcalTrim;
      window.applyPlateauEatLessLever = applyPlateauEatLessLever;
      window.clearPlateauEatLessLever = clearPlateauEatLessLever;
      window.renderFuelPlateauTrimBanner = renderFuelPlateauTrimBanner;
      window.renderFuelPlanPlateauCutCard = renderFuelPlanPlateauCutCard;
      window.getHolidayModeState = getHolidayModeState;
      window.setHolidayModeState = setHolidayModeState;
      window.activateHolidayMode = activateHolidayMode;
      window.applyCustomHolidayModeDates = applyCustomHolidayModeDates;
      window.endHolidayMode = endHolidayMode;
      window.renderFuelPlanHolidayCard = renderFuelPlanHolidayCard;
      window.evaluateCanIEatThisMeal = evaluateCanIEatThisMeal;
      window.renderFuelMealCheckerCard = renderFuelMealCheckerCard;
      window.selectStapleForMealCheck = selectStapleForMealCheck;
      window.checkCanIEatThisMeal = checkCanIEatThisMeal;
      window.logCheckedMealToFuel = logCheckedMealToFuel;
    }

    // ==================== MYNETDIARY ENGINE & MACRO BREAKDOWN ====================
    function initMyNetDiaryEngine() {
      restoreMndFromLocalStorage();
      initFastingTimer();
      renderMyNetDiaryEngine();
    }

    function renderMyNetDiaryEngine() {
      const activeBurn = (typeof getTodayActiveBurn === 'function') ? getTodayActiveBurn() : 0;
      const computed = _resolveComputedFuelTargets();
      const totalBudget = getCanonicalDailyCalorieTarget();
      athleteDailyBudget = totalBudget;
      athleteProteinAnchor = computed.protein_target_g;
      if (!myNetDiaryData.targets) myNetDiaryData.targets = {};
      myNetDiaryData.targets.calories = totalBudget;
      myNetDiaryData.targets.protein = computed.protein_target_g;
      myNetDiaryData.targets.carbs = computed.carbs_target_g;
      myNetDiaryData.targets.fat = computed.fat_target_g;

      const fbEl = document.getElementById('fuelBudgetNum');
      if (fbEl) fbEl.innerText = totalBudget;

      // 2. Macro Targets
      const pTarget = myNetDiaryData.targets.protein || 200;
      const cTarget = myNetDiaryData.targets.carbs || 200;
      const fTarget = myNetDiaryData.targets.fat || 55;

      // Current Consumed Totals
      if (!myNetDiaryData.totals) {
        myNetDiaryData.totals = _createEmptyMndTotals();
      }
      const cals = myNetDiaryData.totals.calories || 0;
      const prot = myNetDiaryData.totals.protein || 0;
      const carbs = myNetDiaryData.totals.carbs || 0;
      const fats = myNetDiaryData.totals.fat || 0;

      // 3. Update 4 Macro Gauges
      const calsLeft = Math.max(0, totalBudget - cals);
      const protLeft = Math.max(0, pTarget - prot);
      const carbsLeft = Math.max(0, cTarget - carbs);
      const fatsLeft = Math.max(0, fTarget - fats);

      const elCalsVal = document.getElementById('mndCalsVal');
      if (elCalsVal) elCalsVal.innerText = cals.toLocaleString();

      const elCalsTarget = document.getElementById('mndCalsTarget');
      if (elCalsTarget) elCalsTarget.innerText = totalBudget.toLocaleString();

      const elCalsRem = document.getElementById('mndCalsRemainingBadge');
      if (elCalsRem) elCalsRem.innerText = `${calsLeft.toLocaleString()} left`;

      const elBarCals = document.getElementById('mndBarCals');
      if (elBarCals) elBarCals.style.width = `${Math.min(100, Math.round((cals / totalBudget) * 100))}%`;

      const elProtVal = document.getElementById('mndProteinVal');
      if (elProtVal) elProtVal.innerText = prot;

      const elProtRem = document.getElementById('mndProteinRemainingBadge');
      if (elProtRem) {
        if (prot >= pTarget) {
          const surplus = prot - pTarget;
          elProtRem.innerText = surplus > 0 ? `Target Met (+${surplus}g)` : 'Target Met';
        } else {
          elProtRem.innerText = `${protLeft}g left`;
        }
      }

      const elBarProt = document.getElementById('mndBarProtein');
      if (elBarProt) elBarProt.style.width = `${Math.min(100, Math.round((prot / pTarget) * 100))}%`;

      const elCarbsVal = document.getElementById('mndCarbsVal');
      if (elCarbsVal) elCarbsVal.innerText = carbs;

      const elCarbsRem = document.getElementById('mndCarbsRemainingBadge');
      if (elCarbsRem) elCarbsRem.innerText = `${carbsLeft}g left`;

      const elBarCarbs = document.getElementById('mndBarCarbs');
      if (elBarCarbs) elBarCarbs.style.width = `${Math.min(100, Math.round((carbs / cTarget) * 100))}%`;

      const elFatVal = document.getElementById('mndFatVal');
      if (elFatVal) elFatVal.innerText = fats;

      const elFatRem = document.getElementById('mndFatRemainingBadge');
      if (elFatRem) elFatRem.innerText = `${fatsLeft}g left`;

      const elBarFat = document.getElementById('mndBarFat');
      if (elBarFat) elBarFat.style.width = `${Math.min(100, Math.round((fats / fTarget) * 100))}%`;

      // 4. Macro Energy Distribution Split
      const pKcal = prot * 4;
      const cKcal = carbs * 4;
      const fKcal = fats * 9;
      const totalMacroKcal = Math.max(1, pKcal + cKcal + fKcal);

      const pPct = Math.round((pKcal / totalMacroKcal) * 100);
      const cPct = Math.round((cKcal / totalMacroKcal) * 100);
      const fPct = Math.max(0, 100 - pPct - cPct);

      const elMacroText = document.getElementById('mndMacroRatioText');
      if (elMacroText) elMacroText.innerText = `${pPct}% Protein • ${cPct}% Carbs • ${fPct}% Fat`;

      const elSplitP = document.getElementById('mndSplitP');
      if (elSplitP) elSplitP.style.width = `${pPct}%`;

      const elSplitC = document.getElementById('mndSplitC');
      if (elSplitC) elSplitC.style.width = `${cPct}%`;

      const elSplitF = document.getElementById('mndSplitF');
      if (elSplitF) elSplitF.style.width = `${fPct}%`;

      // 5. Micronutrients Strip & Today Inline Micro Strip
      const fiberVal = Math.round(Number(myNetDiaryData.totals.fiber) || 0);
      const sodiumVal = Math.round(Number(myNetDiaryData.totals.sodium) || 0);
      const waterVal = Number(myNetDiaryData.totals.water || 0);
      const waterStr = `${waterVal.toFixed(1)}L`;

      const elFiber = document.getElementById('mndFiberVal');
      if (elFiber) elFiber.innerText = `${fiberVal}g`;

      const elSodium = document.getElementById('mndSodiumVal');
      if (elSodium) elSodium.innerText = `${sodiumVal.toLocaleString()}mg`;

      const elWater = document.getElementById('mndWaterVal');
      if (elWater) elWater.innerText = `${waterVal}L`;

      const elMicroWater = document.getElementById('fuelMicroWaterVal');
      if (elMicroWater) elMicroWater.innerText = waterStr;

      const elMicroFiber = document.getElementById('fuelMicroFiberVal');
      if (elMicroFiber) elMicroFiber.innerText = `${fiberVal}g`;

      const elMicroSodium = document.getElementById('fuelMicroSodiumVal');
      if (elMicroSodium) elMicroSodium.innerText = `${sodiumVal.toLocaleString()}mg`;

      const elHydSum = document.getElementById('fuelHydrationSummary');
      if (elHydSum) elHydSum.innerText = `${waterStr} Water • ${fiberVal}g Fiber`;

      // Update #todayMacroRemainingPill element (Goldfish 3-second glance pill on Today tab)
      const macroPill = document.getElementById('todayMacroRemainingPill');
      if (macroPill) {
        if (prot >= pTarget) {
          macroPill.innerText = `${calsLeft.toLocaleString()} kcal • ✓ P Met • C: ${carbsLeft}g • F: ${fatsLeft}g`;
        } else {
          macroPill.innerText = `${calsLeft.toLocaleString()} kcal • P: ${protLeft}g • C: ${carbsLeft}g • F: ${fatsLeft}g left`;
        }
      }
      if (typeof refreshTodayCloseoutPreviews === 'function') {
        try { refreshTodayCloseoutPreviews(); } catch (e) {}
      }

      // 6. Chronological Meal Stream (Collapsed by default)
      renderMndMealStream();

      // 7. Concise 1-line Coach Status
      updateMndCoachAdvice(calsLeft, protLeft, carbsLeft, fatsLeft, totalBudget);

      // 7.1. Dynamic Strategy Copy
      updateDietStrategyCopy();

      // 7.5. Nutritional Quality, Micronutrient & Food Gap Audit
      renderNutritionQualityAudit(
        myNetDiaryData.totals,
        myNetDiaryData.meals || {},
        cals,
        prot,
        carbs,
        fats,
        myNetDiaryData.totals.fiber || 0,
        myNetDiaryData.totals.sodium || 0,
        myNetDiaryData.totals.water || 0,
        totalBudget,
        pTarget,
        cTarget,
        fTarget
      );

      // 7.6. Evening Macro & Protein Gap Closer
      renderMacroGapCloser(totalBudget, cals, pTarget, prot);
      renderFuelMealCheckerCard();
      _captureLocalMndFoods(myNetDiaryData.meals || {});
      renderEveningMndCloseoutCard(
        totalBudget,
        cals,
        pTarget,
        prot,
        Number(myNetDiaryData.totals.sugar_g ?? myNetDiaryData.totals.sugar ?? 0) || 0
      );
      if (typeof renderRecompAdherenceStrip === 'function') renderRecompAdherenceStrip();

      // 8. Synchronize Runway UI
      dailyLoggedCalories = cals;
      dailyLoggedProtein = prot;
      updateRunwayUI();
    }

    function _shiftIsoDateLocal(isoStr, deltaDays) {
      const m = String(isoStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const base = m
        ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays))
        : new Date(Date.now() + deltaDays * 86400000);
      return base.toISOString().slice(0, 10);
    }

    function _buildClientWorkoutBurnByDate(acts) {
      const map = {};
      if (!Array.isArray(acts)) return map;
      const seen = {};
      acts.forEach((a) => {
        if (!a || typeof a !== 'object') return;
        const src = String(a.source || '').toLowerCase();
        const nm = String(a.name || '').toLowerCase();
        const aid = String(a.id || '');
        if ((src === 'garmin_via_mnd_bridge' && nm.includes('daily steps')) || aid.startsWith('990')) return;
        const rawDt = String(a.rawDate || a.date || '').trim();
        const iso = rawDt.slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
        const cals = Number(a.calories || a.workout_calories || 0);
        if (!Number.isFinite(cals) || cals <= 0) return;
        if (!seen[iso]) seen[iso] = [];
        const aidKey = aid || `${nm}_${Math.round(cals)}`;
        if (seen[iso].some((x) => (aid && x.aid === aid) || Math.abs(x.cals - cals) <= 15)) return;
        seen[iso].push({ aid: aidKey, cals });
        map[iso] = (map[iso] || 0) + Math.round(cals);
      });
      return map;
    }

    function computeClientRollingFuelLedger(todayCalsOpt, todayTargetOpt) {
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      const yestIso = _shiftIsoDateLocal(todayIso, -1);
      const sevenAgoIso = _shiftIsoDateLocal(todayIso, -7);

      const todayC = (todayCalsOpt !== undefined && todayCalsOpt !== null && Number.isFinite(Number(todayCalsOpt)))
        ? Number(todayCalsOpt)
        : Number((myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.calories) || 0);
      const todayT = (todayTargetOpt !== undefined && todayTargetOpt !== null && Number.isFinite(Number(todayTargetOpt)))
        ? Number(todayTargetOpt)
        : (typeof getCanonicalDailyCalorieTarget === 'function' ? getCanonicalDailyCalorieTarget() : 2092);
      const todayDelta = Math.round(todayC - todayT);

      const acts = (typeof recentActivitiesData !== 'undefined' && Array.isArray(recentActivitiesData)) ? recentActivitiesData : [];
      const localBurnMap = _buildClientWorkoutBurnByDate(acts);
      const yestLocalBurn = Number(localBurnMap[yestIso] || 0);

      const cachedSummary = (typeof window !== 'undefined'
        && (window._lastFlexRefeedStatus || (window.PULSE_ANALYTICS_SUMMARY && window.PULSE_ANALYTICS_SUMMARY.flex_refeed))) || null;
      const rb = (cachedSummary && cachedSummary.date === todayIso && cachedSummary.rolling_balance && cachedSummary.rolling_balance.yesterday_date === yestIso)
        ? cachedSummary.rolling_balance
        : null;

      let hasYesterday = false;
      let yesterdayCals = 0;
      let yesterdayBurn = yestLocalBurn;
      let yesterdayTarget = Math.max(1200, Math.round(todayT));
      let yesterdayDelta = 0;
      let priorDaysCount = 0;
      let priorDaysNet = 0;

      if (rb) {
        hasYesterday = Boolean(rb.yesterday_logged);
        yesterdayCals = Number(rb.yesterday_calories || 0);
        yesterdayBurn = Math.max(Number(rb.yesterday_burn_kcal || 0), yestLocalBurn);
        yesterdayTarget = Number(rb.yesterday_target_kcal || 0);
        yesterdayDelta = hasYesterday ? Number(rb.yesterday_vs_target_kcal ?? (yesterdayCals - yesterdayTarget)) : 0;

        const rbTodayIncluded = Number(rb.today_calories || 0) >= 800 ? 1 : 0;
        const rbTodayDelta = rbTodayIncluded ? (Number(rb.today_calories || 0) - Number(rb.today_target_kcal || 0)) : 0;
        priorDaysCount = Math.max(0, Number(rb.days_7d || 0) - rbTodayIncluded);
        priorDaysNet = Number(rb.net_7d_vs_target_kcal || 0) - rbTodayDelta;
      } else {
        const activeFlex = _getActiveTodayFlex();
        const flexAdj = activeFlex ? Number(activeFlex.adjustment_kcal || 0) : 0;
        const resolvedBase = (typeof _resolveComputedFuelTargets === 'function')
          ? Math.max(1200, Number(_resolveComputedFuelTargets().calorie_target || 2092) - flexAdj)
          : 2092;
        const histObj = (typeof getResolvedMndHistory === 'function') ? getResolvedMndHistory() : [];
        const histDays = Array.isArray(histObj) ? histObj : (Array.isArray(histObj && histObj.days) ? histObj.days : []);
        histDays.forEach((d) => {
          if (!d || !d.date) return;
          const iso = String(d.date).slice(0, 10);
          if (iso >= todayIso || iso < sevenAgoIso) return;
          const dCals = Math.round(Number(d.calories || 0));
          if (!Number.isFinite(dCals) || dCals < 800) return;
          const dBurn = Number(localBurnMap[iso] || 0);
          const dTarget = Math.round(resolvedBase + dBurn);
          const dDelta = Math.round(dCals - dTarget);
          priorDaysCount += 1;
          priorDaysNet += dDelta;
          if (iso === yestIso) {
            hasYesterday = true;
            yesterdayCals = dCals;
            yesterdayBurn = dBurn;
            yesterdayTarget = dTarget;
            yesterdayDelta = dDelta;
          }
        });
      }

      const net48h = hasYesterday ? Math.round(yesterdayDelta + todayDelta) : null;
      const includeTodayIn7d = todayC >= 800;
      const days7d = priorDaysCount + (includeTodayIn7d ? 1 : 0);
      const net7d = Math.round(priorDaysNet + (includeTodayIn7d ? todayDelta : 0));
      let status = 'building';
      if (days7d > 0 && net7d <= 250) {
        status = 'on_track';
      } else if (days7d > 0 && net7d <= 350 * days7d) {
        status = 'near_maintenance';
      } else if (days7d > 0) {
        status = 'surplus';
      }

      return {
        todayIso,
        yesterdayIso: yestIso,
        hasYesterday,
        yesterdayCals,
        yesterdayBurn,
        yesterdayTarget,
        yesterdayDelta,
        todayCals: Math.round(todayC),
        todayTarget: Math.round(todayT),
        todayDelta,
        net48h,
        days7d,
        net7d,
        status
      };
    }
    if (typeof window !== 'undefined') window.computeClientRollingFuelLedger = computeClientRollingFuelLedger;

    function _fmtSignedKcal(val) {
      const n = Math.round(Number(val) || 0);
      if (n > 0) return `+${n.toLocaleString()}`;
      if (n < 0) return `-${Math.abs(n).toLocaleString()}`;
      return '0';
    }

    function renderFuelRollingLedger(todayCals, todayTarget, ledgerOpt) {
      const el = document.getElementById('fuelRollingLedger');
      if (!el) return;
      const ledger = ledgerOpt || computeClientRollingFuelLedger(todayCals, todayTarget);
      if (!ledger.hasYesterday && ledger.days7d < 2) {
        el.style.display = 'none';
        el.innerHTML = '';
        return;
      }

      const yestVal = ledger.hasYesterday
        ? `${_fmtSignedKcal(ledger.yesterdayDelta)} ${ledger.yesterdayDelta <= 0 ? 'under' : 'over'}`
        : 'Unlogged';
      const yestTone = !ledger.hasYesterday
        ? ''
        : (ledger.yesterdayDelta <= 100 ? 'tone-good' : 'tone-caution');
      const yestSub = !ledger.hasYesterday
        ? 'No full log'
        : (ledger.yesterdayBurn >= 300 ? `${ledger.yesterdayBurn.toLocaleString()}🔥 burn` : `${ledger.yesterdayCals.toLocaleString()} kcal`);

      const has48 = ledger.hasYesterday && ledger.net48h !== null;
      const net48Tone = !has48
        ? ''
        : (ledger.net48h <= 150 ? 'tone-good' : (ledger.net48h <= 350 ? 'tone-neutral' : 'tone-caution'));
      const net48Val = has48
        ? `${_fmtSignedKcal(ledger.net48h)} ${ledger.net48h <= 150 ? 'on track' : 'net'}`
        : '--';
      const net48Sub = has48
        ? (ledger.net48h <= 150 ? 'Sat+Sun deficit' : (ledger.net48h <= 350 ? 'Near maint.' : 'Above target'))
        : 'Need yesterday';

      const net7Tone = ledger.days7d < 1
        ? ''
        : (ledger.net7d <= 250 ? 'tone-good' : (ledger.net7d <= 350 * ledger.days7d ? 'tone-neutral' : 'tone-caution'));
      const net7Val = ledger.days7d > 0 ? `${_fmtSignedKcal(ledger.net7d)} net` : '--';
      const net7Sub = ledger.days7d > 0 ? `${ledger.days7d}d logged` : 'No logs';

      el.style.display = 'grid';
      el.innerHTML = `
        <div class="fuel-ledger-pill ${yestTone}">
          <div class="fuel-ledger-lbl">YESTERDAY</div>
          <div class="fuel-ledger-val">${yestVal}</div>
          <div class="fuel-ledger-sub">${yestSub}</div>
        </div>
        <div class="fuel-ledger-pill ${net48Tone}">
          <div class="fuel-ledger-lbl">2-DAY NET</div>
          <div class="fuel-ledger-val">${net48Val}</div>
          <div class="fuel-ledger-sub">${net48Sub}</div>
        </div>
        <div class="fuel-ledger-pill ${net7Tone}">
          <div class="fuel-ledger-lbl">7-DAY PACE</div>
          <div class="fuel-ledger-val">${net7Val}</div>
          <div class="fuel-ledger-sub">${net7Sub}</div>
        </div>
      `;
    }

    function updateRunwayUI() {
      const activeBurn = (typeof getTodayActiveBurn === 'function') ? getTodayActiveBurn() : 0;
      const totalBudget = getCanonicalDailyCalorieTarget();
      athleteDailyBudget = totalBudget;
      const cals = (myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.calories) || 0;
      const prot = (myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.protein) || 0;
      const carbs = (myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.carbs) || 0;
      const fats = (myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.fat) || 0;
      const fiber = (myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.fiber) || 0;
      const pTarget = (myNetDiaryData.targets && myNetDiaryData.targets.protein) || athleteProteinAnchor || 200;
      const cTarget = (myNetDiaryData.targets && myNetDiaryData.targets.carbs) || 251;
      const fTarget = (myNetDiaryData.targets && myNetDiaryData.targets.fat) || 80;

      const diff = totalBudget - cals;
      const remainingCals = Math.max(0, diff);
      const pct = Math.min(100, Math.round((cals / Math.max(1, totalBudget)) * 100));

      const ftEl = document.getElementById('fuelTargetNum');
      if (ftEl) ftEl.innerHTML = `${totalBudget.toLocaleString()} <span style="font-size:12px; color:var(--text-muted); font-weight:500;">+${activeBurn} active</span>`;
      const liveSt = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const activeFlex = _getActiveTodayFlex();
      const flexAdj = activeFlex ? activeFlex.adjustment_kcal : 0;
      const plateauTrim = getPlateauKcalTrimState();
      const appliedCut = plateauTrim.applied_today ? plateauTrim.trim_kcal : 0;
      const baseCalsVal = Math.max(0, Math.round(totalBudget - activeBurn - flexAdj + appliedCut));
      const baseActiveSubEl = document.getElementById('fuelBaseActiveSub');
      if (baseActiveSubEl) {
        const cutPart = appliedCut > 0 ? ` - ${appliedCut.toLocaleString()} Cut` : '';
        const schedPart = (!appliedCut && plateauTrim.scheduled_future) ? ` • -${plateauTrim.trim_kcal} Cut starts ${plateauTrim.effective_from}` : '';
        if (flexAdj > 0) {
          baseActiveSubEl.innerText = `Base ${baseCalsVal.toLocaleString()}${cutPart} + ${activeBurn.toLocaleString()} Active + ${flexAdj.toLocaleString()} Flex${schedPart}`;
        } else if (flexAdj < 0) {
          baseActiveSubEl.innerText = `Base ${baseCalsVal.toLocaleString()}${cutPart} + ${activeBurn.toLocaleString()} Active - ${Math.abs(flexAdj).toLocaleString()} Bank${schedPart}`;
        } else {
          baseActiveSubEl.innerText = `Base ${baseCalsVal.toLocaleString()}${cutPart} + ${activeBurn.toLocaleString()} Active${schedPart}`;
        }
      }
      renderFuelPlateauTrimBanner();

      const frEl = document.getElementById('fuelRemainingNum');
      if (frEl) {
        if (diff <= 0) {
          frEl.innerHTML = `0 <span style="font-size:13px; font-weight:600; color:var(--amber);">kcal</span>`;
        } else {
          frEl.innerHTML = `${remainingCals.toLocaleString()} <span style="font-size:13px; font-weight:600; color:var(--primary);">kcal</span>`;
        }
      }

      const fcText = document.getElementById('fuelConsumedText');
      if (fcText) fcText.innerText = `${cals.toLocaleString()} kcal`;

      const ipPct = document.getElementById('intakeProgressPercent');
      const barIntake = document.getElementById('barIntakeConsumed');
      const rollingLedger = computeClientRollingFuelLedger(cals, totalBudget);
      const multiDayOnTrack = (rollingLedger.hasYesterday && rollingLedger.net48h !== null && rollingLedger.net48h <= 150)
        || (rollingLedger.days7d >= 3 && rollingLedger.net7d <= 250);

      if (ipPct) {
        if (diff < 0) {
          const overAmt = Math.abs(Math.round(diff));
          if (multiDayOnTrack) {
            ipPct.innerHTML = `<span style="color:var(--primary); font-weight:700;">+${overAmt.toLocaleString()} kcal today • 48h/7d Net On Track</span>`;
          } else {
            ipPct.innerHTML = `<span style="color:var(--amber); font-weight:700;">+${overAmt.toLocaleString()} kcal over target</span>`;
          }
        } else if (diff === 0) {
          ipPct.innerHTML = `<span style="color:var(--amber); font-weight:700;">100% (Target Reached • At Maintenance)</span>`;
        } else {
          ipPct.innerText = `${pct}% (${remainingCals.toLocaleString()} kcal Runway)`;
        }
      }

      if (barIntake) {
        barIntake.style.width = `${pct}%`;
        if (diff < 0 && multiDayOnTrack) {
          barIntake.style.background = 'linear-gradient(90deg, var(--emerald), var(--cyan))';
          barIntake.style.boxShadow = '0 0 12px var(--primary-dim)';
        } else if (diff <= 0) {
          barIntake.style.background = 'linear-gradient(90deg, var(--amber), var(--crimson-text))';
          barIntake.style.boxShadow = '0 0 12px var(--amber-glow)';
        } else {
          barIntake.style.background = 'linear-gradient(90deg, var(--primary) 0%, var(--cyan) 60%, var(--violet-text) 100%)';
          barIntake.style.boxShadow = '0 0 12px var(--primary-dim)';
        }
      }

      renderFuelRollingLedger(cals, totalBudget, rollingLedger);

      const pBadge = document.getElementById('proteinRemainingBadge');
      if (pBadge) {
        if (prot >= pTarget) {
          pBadge.innerText = `✓ Protein Anchor Met (${prot}g • +${prot - pTarget}g)`;
          pBadge.style.color = 'var(--primary)';
        } else {
          pBadge.innerText = `${prot}g Consumed • ${pTarget - prot}g Left`;
          pBadge.style.color = '#fff';
        }
      }

      const protLeft = Math.max(0, pTarget - prot);
      const carbsLeft = Math.max(0, cTarget - carbs);
      const fatsLeft = Math.max(0, fTarget - fats);
      const pPct = pTarget > 0 ? Math.round((prot / pTarget) * 100) : 0;
      const netCarbs = fiber > 0 ? Math.max(0, carbs - fiber) : carbs;
      const isRemainingMode = fuelMacroDisplayMode !== 'consumed';

      const hintEl = document.getElementById('fuelMacroModeHint');
      if (hintEl) {
        hintEl.innerText = isRemainingMode ? 'Showing Left • Tap to flip' : 'Showing Eaten • Tap to flip';
      }

      const mp = document.getElementById('macroProtein');
      const mpSub = document.getElementById('macroProteinSub');
      if (mp) {
        if (mp.classList) {
          mp.classList.toggle('is-met', isRemainingMode && prot >= pTarget);
          mp.classList.remove('is-over');
        }
        mp.innerText = isRemainingMode ? (prot >= pTarget ? '✓ Met' : `${protLeft}g left`) : `${prot}g`;
      }
      if (mpSub) {
        mpSub.innerText = isRemainingMode
          ? (prot >= pTarget ? `${prot} / ${pTarget}g (+${prot - pTarget}g)` : `${prot} / ${pTarget}g (${pPct}%)`)
          : (prot >= pTarget ? `✓ Met (/${pTarget}g)` : `${protLeft}g left • /${pTarget}g`);
      }

      const mc = document.getElementById('macroCarbs');
      const mcSub = document.getElementById('macroCarbsSub');
      if (mc) {
        const carbsOver = carbs > cTarget;
        if (mc.classList) {
          mc.classList.remove('is-met');
          mc.classList.toggle('is-over', isRemainingMode && carbsOver);
        }
        mc.innerText = isRemainingMode
          ? (carbsOver ? `+${carbs - cTarget}g over` : `${carbsLeft}g left`)
          : `${carbs}g`;
      }
      if (mcSub) {
        if (isRemainingMode) {
          mcSub.innerText = fiber > 0 ? `${netCarbs}g net • ${carbs}/${cTarget}g` : `${carbs} / ${cTarget}g`;
        } else {
          mcSub.innerText = fiber > 0 ? `${netCarbs}g net • ${carbsLeft}g left` : `${carbsLeft}g left • /${cTarget}g`;
        }
      }

      const mf = document.getElementById('macroFat');
      const mfSub = document.getElementById('macroFatSub');
      if (mf) {
        const fatOver = fats > fTarget;
        if (mf.classList) {
          mf.classList.remove('is-met');
          mf.classList.toggle('is-over', isRemainingMode && fatOver);
        }
        mf.innerText = isRemainingMode
          ? (fatOver ? `+${fats - fTarget}g over` : `${fatsLeft}g left`)
          : `${fats}g`;
      }
      if (mfSub) {
        mfSub.innerText = isRemainingMode ? `${fats} / ${fTarget}g` : `${fatsLeft}g left • /${fTarget}g`;
      }

      const barP = document.getElementById('barProtein');
      if (barP) barP.style.width = `${Math.min(100, Math.round((prot / Math.max(1, pTarget)) * 100))}%`;
      const barC = document.getElementById('barCarbs');
      if (barC) barC.style.width = `${Math.min(100, Math.round((carbs / Math.max(1, cTarget)) * 100))}%`;
      const barF = document.getElementById('barFat');
      if (barF) barF.style.width = `${Math.min(100, Math.round((fats / Math.max(1, fTarget)) * 100))}%`;

      // Update Progressive Disclosure Math Drawer
      const defRaw = (liveSt && liveSt.nutrition && liveSt.nutrition.deficit !== undefined && liveSt.nutrition.deficit !== null)
        ? Number(liveSt.nutrition.deficit) : 350;
      const defNum = Number.isFinite(defRaw) ? Math.round(defRaw) : 350;
      const elBmr = document.getElementById('fuelCalcBmr');
      if (elBmr) elBmr.innerText = `${(baseCalsVal + defNum).toLocaleString()} kcal`;
      const elDeficit = document.getElementById('fuelCalcDeficit');
      if (elDeficit) elDeficit.innerText = defNum >= 0 ? `-${defNum.toLocaleString()} kcal` : `+${Math.abs(defNum).toLocaleString()} kcal`;
      const flexRowEl = document.getElementById('fuelCalcFlexRow');
      const flexLabelEl = document.getElementById('fuelCalcFlexLabel');
      const flexValEl = document.getElementById('fuelCalcFlexVal');
      if (flexRowEl) {
        if (flexAdj !== 0) {
          flexRowEl.style.display = 'flex';
          if (flexLabelEl) flexLabelEl.innerText = (activeFlex && activeFlex.label) || (flexAdj > 0 ? 'Flex Boost' : 'Planned Bank Trim');
          if (flexValEl) {
            flexValEl.innerText = flexAdj > 0 ? `+${flexAdj.toLocaleString()} kcal` : `${flexAdj.toLocaleString()} kcal`;
            flexValEl.style.color = flexAdj > 0 ? 'var(--emerald)' : 'var(--primary-bright)';
          }
        } else {
          flexRowEl.style.display = 'none';
        }
      }
      const elBurn = document.getElementById('fuelCalcBurn');
      if (elBurn) elBurn.innerText = `+${activeBurn} kcal`;
      const elTarget = document.getElementById('fuelCalcTarget');
      if (elTarget) elTarget.innerText = `= ${totalBudget.toLocaleString()} kcal`;
      const elConsumed = document.getElementById('fuelCalcConsumed');
      if (elConsumed) elConsumed.innerText = `-${cals.toLocaleString()} kcal`;
      const elRem = document.getElementById('fuelCalcRemaining');
      if (elRem) {
        if (diff <= 0) {
          elRem.innerHTML = `<span style="color:var(--amber);">= 0 kcal (At Maintenance)</span>`;
        } else {
          elRem.innerHTML = `= ${remainingCals.toLocaleString()} kcal`;
        }
      }
    }

    function _syncToggleAllMealsBtn() {
      const btn = document.getElementById('btnToggleAllMeals');
      if (!btn) return;
      const loggedKeys = ['breakfast', 'lunch', 'snacks', 'dinner'].filter((k) => {
        const m = myNetDiaryData && myNetDiaryData.meals && myNetDiaryData.meals[k];
        return Boolean(m && Array.isArray(m.items) && m.items.length > 0);
      });
      if (loggedKeys.length === 0) {
        btn.innerText = 'Expand All';
        btn.disabled = true;
        return;
      }
      btn.disabled = false;
      const allOpen = loggedKeys.every((k) => _openMealSlots.has(k));
      btn.innerText = allOpen ? 'Collapse All' : 'Expand All';
    }

    function renderMndMealStream() {
      const container = document.getElementById('mndMealsStreamContainer');
      if (!container) return;
      container.innerHTML = '';

      if (!myNetDiaryData.meals) {
        myNetDiaryData.meals = {};
      }

      const mealKeys = ['breakfast', 'lunch', 'snacks', 'dinner'];
      let loggedCount = 0;

      mealKeys.forEach(mKey => {
        const meal = myNetDiaryData.meals[mKey];
        if (!meal) return;

        const hasItems = Boolean(meal.items && meal.items.length > 0);
        if (hasItems) loggedCount++;
        const itemCount = hasItems ? meal.items.length : 0;
        const isOpen = _openMealSlots.has(mKey);

        const mealCard = document.createElement('div');
        mealCard.className = isOpen ? 'meal-card-accordion is-open' : 'meal-card-accordion';
        mealCard.setAttribute('data-meal-key', mKey);
        if (mKey === 'dinner' && !hasItems) {
          mealCard.style.borderColor = 'rgba(139, 157, 181, 0.22)';
        }

        let itemsHtml = '';
        if (hasItems) {
          itemsHtml = meal.items.map((item, itemIdx) => `
<div class="mnd-item-row" style="display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid rgba(255,255,255,0.04); font-size:12px;">
<span style="color:#FFFFFF; font-weight:500;">${escapeHtml(item.name)}</span>
<div style="display:flex; align-items:center; gap:8px;">
<span style="color:var(--text-muted); font-size:11px;">${Number(item.cals) || 0} kcal</span>
<span style="color:var(--primary); font-weight:700; font-size:11px;">${Number(item.p) || 0}g P</span>
<span style="color:var(--text-muted); cursor:pointer; font-size:11px; padding:2px 4px; border-radius:3px;" title="Remove food item" data-meal-key="${escapeHtml(mKey)}" data-item-idx="${itemIdx}" onclick="event.stopPropagation(); deleteMndMealItem(this.dataset.mealKey, Number(this.dataset.itemIdx))">✕</span>
</div>
</div>
          `).join('');
        } else {
          itemsHtml = `
<div style="font-size:11.5px; color:var(--text-muted); padding:6px 0; font-style:italic;">
              ${mKey === 'dinner' ? 'Dinner pending. Auto-syncs when logged in MyNetDiary.' : 'No foods logged for this slot.'}
</div>
          `;
        }

        const isInitiallyOpen = isOpen ? 'flex' : 'none';
        const chevronRot = isOpen ? 'rotate(180deg)' : 'rotate(0deg)';
        const slotSummary = hasItems ? `${itemCount} item${itemCount === 1 ? '' : 's'}` : 'Pending';

        mealCard.innerHTML = `
<div class="meal-card-header" onclick="toggleMealAccordion(this)">
<div style="display:flex; align-items:center; gap:7px; min-width:0;">
<span class="accordion-chevron" style="transform:${chevronRot}; font-size:10px;">▼</span>
<strong style="color:#fff; font-size:12.5px; font-weight:700;">${escapeHtml(meal.name)}</strong>
<span class="fuel-meal-count-pill">${meal.time ? escapeHtml(meal.time) + ' • ' : ''}${slotSummary}</span>
</div>
<div style="display:flex; gap:5px; align-items:center; flex-shrink:0;">
<span class="macro-pill" style="color:var(--primary); font-weight:700; background:rgba(0,229,255,0.12); padding:2px 6px; border-radius:4px; font-size:11px;">${Number(meal.protein) || 0}g P</span>
<span class="macro-pill" style="color:#fff; background:rgba(255,255,255,0.06); padding:2px 6px; border-radius:4px; font-size:11px;">${Number(meal.calories) || 0} kcal</span>
</div>
</div>
<div class="meal-card-body" style="display:${isInitiallyOpen};">
            ${itemsHtml}
</div>
        `;

        container.appendChild(mealCard);
      });

      const countBadge = document.getElementById('mndMealsCountBadge');
      if (countBadge) {
        const pendingCount = 4 - loggedCount;
        countBadge.innerText = `${loggedCount} Logged • ${pendingCount} Pending`;
      }
      _syncToggleAllMealsBtn();
    }

    function toggleMealAccordion(headerEl) {
      if (!headerEl) return;
      const card = headerEl.closest ? headerEl.closest('.meal-card-accordion') : headerEl.parentElement;
      const mKey = card && card.getAttribute ? card.getAttribute('data-meal-key') : null;
      const body = headerEl.nextElementSibling || (card && card.querySelector ? card.querySelector('.meal-card-body') : null);
      const chevron = headerEl.querySelector ? headerEl.querySelector('.accordion-chevron') : null;
      const currentlyOpen = mKey
        ? _openMealSlots.has(mKey)
        : Boolean(body && body.style && body.style.display !== 'none');
      const nextOpen = !currentlyOpen;
      if (mKey) {
        if (nextOpen) _openMealSlots.add(mKey);
        else _openMealSlots.delete(mKey);
      }
      if (card && card.classList) card.classList.toggle('is-open', nextOpen);
      if (body && body.style) body.style.display = nextOpen ? 'flex' : 'none';
      if (chevron && chevron.style) chevron.style.transform = nextOpen ? 'rotate(180deg)' : 'rotate(0deg)';
      _syncToggleAllMealsBtn();
    }

    function toggleAllMealAccordions() {
      const loggedKeys = ['breakfast', 'lunch', 'snacks', 'dinner'].filter((k) => {
        const m = myNetDiaryData && myNetDiaryData.meals && myNetDiaryData.meals[k];
        return Boolean(m && Array.isArray(m.items) && m.items.length > 0);
      });
      if (loggedKeys.length === 0) return;
      const allOpen = loggedKeys.every((k) => _openMealSlots.has(k));
      if (allOpen) {
        loggedKeys.forEach((k) => _openMealSlots.delete(k));
      } else {
        loggedKeys.forEach((k) => _openMealSlots.add(k));
      }
      renderMndMealStream();
    }
    if (typeof window !== 'undefined') {
      window.toggleMealAccordion = toggleMealAccordion;
      window.toggleAllMealAccordions = toggleAllMealAccordions;
    }

    function updateMndCoachAdvice(calsLeft, protLeft, carbsLeft, fatsLeft, totalBudget) {
      const el = document.getElementById('mndCoachAdvice');
      if (!el) return;

      const cals = (myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.calories) || 0;
      const prot = (myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.protein) || 0;
      const fiber = Math.round(Number((myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.fiber) || 0));
      const sugar = Math.round(Number((myNetDiaryData && myNetDiaryData.totals && (myNetDiaryData.totals.sugar_g ?? myNetDiaryData.totals.sugar)) || 0));
      const pTarget = (myNetDiaryData.targets && myNetDiaryData.targets.protein) || athleteProteinAnchor || 200;
      let advice = '';

      const holidayNow = (typeof getHolidayModeState === 'function') ? getHolidayModeState() : null;
      if (holidayNow && holidayNow.active_today) {
        el.innerHTML = `<strong>🎄 ${_escFlex(holidayNow.label || 'Holiday Mode')} active</strong> — no need to log food today. Anchor protein at meals, hydrate, enjoy easy walks, and resume normal tracking whenever you're back.`;
        return;
      }

      if (cals > totalBudget) {
        const overKcal = Math.round(cals - totalBudget);
        const ledger = computeClientRollingFuelLedger(cals, totalBudget);
        const protMet = prot >= Math.round(pTarget * 0.90);
        const cleanFood = protMet && (sugar <= 55 || fiber >= 20);
        const multiDayOk = (ledger.hasYesterday && ledger.net48h !== null && ledger.net48h <= 150)
          || (ledger.days7d >= 3 && ledger.net7d <= 250);

        if (multiDayOk) {
          const netPhrase = (ledger.hasYesterday && ledger.net48h !== null)
            ? `2-day net is still <strong>${_fmtSignedKcal(ledger.net48h)} kcal</strong>`
            : `${ledger.days7d}-day net is <strong>${_fmtSignedKcal(ledger.net7d)} kcal</strong>`;
          const burnClause = ledger.yesterdayBurn >= 600
            ? ` after yesterday's ${ledger.yesterdayBurn.toLocaleString()} kcal workout burn`
            : '';
          const qualityClause = cleanFood
            ? ' — quality protein &amp; whole foods refilling muscle glycogen'
            : '';
          advice = `<strong>+${overKcal.toLocaleString()} kcal today</strong>, but ${netPhrase}${burnClause}${qualityClause}. Eat normally tomorrow — no need to restrict.`;
        } else if (cleanFood) {
          advice = `<strong>+${overKcal.toLocaleString()} kcal over on quality whole foods</strong> (${prot}g P${fiber >= 20 ? `, ${fiber}g fiber` : ''}) — high thermic effect &amp; recovery value. Return to your normal target tomorrow (don't starve to compensate).`;
        } else {
          advice = `<strong>+${overKcal.toLocaleString()} kcal over target today</strong> — hydrate tonight and reset to your normal protein-first target tomorrow.`;
        }
      } else if (cals >= totalBudget && prot >= pTarget) {
        advice = `<strong>✓ Fuel banked &amp; ${pTarget}g protein met</strong> — focus on hydration tonight.`;
      } else if (protLeft > 0) {
        advice = `Prioritize lean protein (<strong>${protLeft}g left</strong>) within your <strong>${calsLeft.toLocaleString()} kcal</strong> runway.`;
      } else {
        advice = `<strong>✓ ${pTarget}g protein locked in</strong> — <strong>${calsLeft.toLocaleString()} kcal</strong> clean runway remaining.`;
      }

      el.innerHTML = advice;
    }

    window.nutritionAuditWindowMode = window.nutritionAuditWindowMode || '10d';
    window.nutritionChartMetric = window.nutritionChartMetric || 'calories';
    window.nutritionSelectedDayIso = window.nutritionSelectedDayIso || null;

    window.setNutritionAuditWindow = function(mode) {
      if (mode === '10d' || mode === '7d' || mode === '1d') {
        window.nutritionAuditWindowMode = mode;
        renderMyNetDiaryEngine();
      }
    };

    window.setNutritionChartMetric = function(metric) {
      if (metric === 'calories' || metric === 'protein' || metric === 'fat' || metric === 'fiber') {
        window.nutritionChartMetric = metric;
        renderMyNetDiaryEngine();
      }
    };

    window.selectNutritionChartDay = function(isoDate) {
      if (isoDate) {
        window.nutritionSelectedDayIso = String(isoDate).slice(0, 10);
        renderMyNetDiaryEngine();
      }
    };

    function formatShortAuditDate(isoDate) {
      if (!isoDate) return '';
      const parts = String(isoDate).split('-');
      if (parts.length !== 3) return isoDate;
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
      return `${months[mIdx]} ${parseInt(parts[2], 10)}`;
    }

    function getResolvedMndHistory(todayTotals, todayItems) {
      const bakedHist = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.mnd_history)
        ? window.BAKED_LIVE_STATE.mnd_history
        : null;
      const sourceHist = (myNetDiaryData && myNetDiaryData.history && Array.isArray(myNetDiaryData.history.days) && myNetDiaryData.history.days.length > 0)
        ? myNetDiaryData.history
        : (bakedHist && Array.isArray(bakedHist.days) && bakedHist.days.length > 0 ? bakedHist : DEFAULT_MND_10D_HISTORY);

      const days = sourceHist.days.map(d => ({
        ...d,
        items: Array.isArray(d.items) ? d.items.slice() : []
      }));

      const fallbackDate = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : '';
      const activeDate = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.date)
        ? window.BAKED_LIVE_STATE.date
        : (days.length > 0 ? days[days.length - 1].date : fallbackDate);

      if (todayTotals && todayTotals.calories > 0 && days.length > 0) {
        const idx = days.findIndex(d => d.date === activeDate);
        if (idx >= 0) {
          const prev = days[idx];
          days[idx] = {
            ...prev,
            calories: Number(todayTotals.calories) || prev.calories,
            protein: Number(todayTotals.protein) || prev.protein,
            carbs: Number(todayTotals.carbs) || prev.carbs,
            fat: Number(todayTotals.fat) || prev.fat,
            fiber: Number(todayTotals.fiber) || prev.fiber,
            sodium: Number(todayTotals.sodium) || prev.sodium,
            sugar_g: todayTotals.sugar_g !== undefined ? Number(todayTotals.sugar_g) : (prev.sugar_g || 0),
            sat_fat_g: todayTotals.sat_fat_g !== undefined ? Number(todayTotals.sat_fat_g) : (prev.sat_fat_g || 0),
            items: (Array.isArray(todayItems) && todayItems.length > 0) ? todayItems : prev.items
          };
        }
      }
      return days;
    }

    function renderNutritionQualityAudit(totals, meals, cals, p, c, f, fiber, sodium, water, calTarget, pTarget, cTarget, fTarget) {
      const auditEl = document.getElementById('nutritionQualityAuditCard');
      if (!auditEl) return;

      const allItems = [];
      ['breakfast', 'lunch', 'dinner', 'snacks'].forEach(slot => {
        const slotMeals = meals && meals[slot];
        if (slotMeals && Array.isArray(slotMeals.items)) {
          slotMeals.items.forEach(it => {
            if (it && it.name) {
              allItems.push({
                name: String(it.name),
                cals: Number(it.cals) || 0,
                p: Number(it.p) || 0,
                c: Number(it.c) || 0,
                f: Number(it.f) || 0
              });
            }
          });
        }
      });

      const histDays = getResolvedMndHistory(totals, allItems);
      const mode = (window.nutritionAuditWindowMode === '7d' || window.nutritionAuditWindowMode === '1d')
        ? window.nutritionAuditWindowMode
        : '10d';

      const fallbackToday = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : '';
      const endDateStr = histDays.length > 0 ? histDays[histDays.length - 1].date : fallbackToday;
      const endLabel = formatShortAuditDate(endDateStr) || 'Today';
      const startLabel = histDays.length > 0 ? formatShortAuditDate(histDays[0].date) : '';
      const endDayNum = endLabel.split(' ')[1] || '';
      const rangeBadgeLabel = histDays.length > 0
        ? ((startLabel && startLabel.split(' ')[0] === endLabel.split(' ')[0] && endDayNum)
          ? `${startLabel}–${endDayNum}`
          : `${startLabel}–${endLabel}`)
        : 'No history yet';

      const switcherHtml = `
<div class="fuel-window-row">
  <button type="button" class="fuel-window-pill${mode === '10d' ? ' active' : ''}" onclick="setNutritionAuditWindow('10d')">${histDays.length > 0 ? `📊 ${histDays.length}D Baseline` : '📊 10D Baseline'}</button>
  <button type="button" class="fuel-window-pill${mode === '7d' ? ' active' : ''}" onclick="setNutritionAuditWindow('7d')">📅 7 Days</button>
  <button type="button" class="fuel-window-pill${mode === '1d' ? ' active' : ''}" onclick="setNutritionAuditWindow('1d')">📍 Today (${escapeHtml(endLabel)})</button>
</div>
      `;

      const safeFTarget = fTarget > 0 ? fTarget : 80;
      const safeCalTarget = calTarget > 0 ? calTarget : 2100;
      const safePTarget = pTarget > 0 ? pTarget : 200;
      const safeCTarget = cTarget > 0 ? cTarget : 220;

      // ==================== MULTI-DAY ROLLING ENGINE (10-DAY OR 7-DAY) ====================
      if (mode !== '1d' && histDays.length > 0) {
        const windowDays = mode === '7d' ? histDays.slice(-7) : histDays.slice(-10);
        const nDays = windowDays.length;
        const winStart = formatShortAuditDate(windowDays[0].date);
        const winEnd = formatShortAuditDate(windowDays[nDays - 1].date);

        const sumCals = windowDays.reduce((s, d) => s + (Number(d.calories) || 0), 0);
        const sumP = windowDays.reduce((s, d) => s + (Number(d.protein) || 0), 0);
        const sumC = windowDays.reduce((s, d) => s + (Number(d.carbs) || 0), 0);
        const sumF = windowDays.reduce((s, d) => s + (Number(d.fat) || 0), 0);
        const sumFib = windowDays.reduce((s, d) => s + (Number(d.fiber) || 0), 0);
        const sumSug = windowDays.reduce((s, d) => s + (Number(d.sugar_g) || 0), 0);
        const sumSatF = windowDays.reduce((s, d) => s + (Number(d.sat_fat_g) || 0), 0);

        const avgCals = Math.round(sumCals / nDays);
        const avgP = Math.round(sumP / nDays);
        const avgC = Math.round(sumC / nDays);
        const avgF = Number((sumF / nDays).toFixed(1));
        const avgFib = Number((sumFib / nDays).toFixed(1));
        const avgSug = Number((sumSug / nDays).toFixed(1));
        const avgSatF = Number((sumSatF / nDays).toFixed(1));

        // Food group matchers across days
        const flaxMixRx = /flaxseed|walnut|almond|brazil nut|q10/i;
        const oilyFishRx = /salmon|mackerel|sardine|trout|tuna/i;
        const wholeEggRx = /\begg\b/i;
        const eggNoodleRx = /egg\s*noodle/i;
        const berryFruitRx = /blueberr|strawberr|summer fruit|berr|fruit|kiwi|orange|apple|banana/i;
        const vegSaladRx = /mediterranean|roasting vegetables|beansprouts|carrot|salad|lentil|broccoli|spinach/i;
        const processedRx = /flap\s*jack|protein bar|cheese bar|\bbar\b|whey|isolate|powder|shake|cookie|brownie|crisp|sweet|candy|chocolate|syrup|sauce|noodle|processed/i;

        const dayHas = (d, fn) => (d.items || []).some(it => fn(String(it.name || '')));
        const isWholeEggName = (nm) => wholeEggRx.test(nm) && !eggNoodleRx.test(nm);

        const flaxDays = windowDays.filter(d => dayHas(d, nm => flaxMixRx.test(nm)));
        const noFlaxDays = windowDays.filter(d => !dayHas(d, nm => flaxMixRx.test(nm)));
        const fishDays = windowDays.filter(d => dayHas(d, nm => oilyFishRx.test(nm)));
        const eggDays = windowDays.filter(d => dayHas(d, isWholeEggName));
        const berryDays = windowDays.filter(d => dayHas(d, nm => berryFruitRx.test(nm)));
        const vegDays = windowDays.filter(d => dayHas(d, nm => vegSaladRx.test(nm)));

        let trailingFlaxSkip = 0;
        for (let i = windowDays.length - 1; i >= 0; i--) {
          if (!dayHas(windowDays[i], nm => flaxMixRx.test(nm))) trailingFlaxSkip++;
          else break;
        }
        let trailingBerrySkip = 0;
        for (let i = windowDays.length - 1; i >= 0; i--) {
          if (!dayHas(windowDays[i], nm => berryFruitRx.test(nm))) trailingBerrySkip++;
          else break;
        }

        const startMonth = (winStart || '').split(' ')[0] || '';
        const flaxMonths = new Set(flaxDays.map(d => (formatShortAuditDate(d.date) || '').split(' ')[0]).filter(Boolean));
        const flaxDatesDisplay = flaxDays.length === 0
          ? ''
          : (flaxMonths.size === 1 && startMonth && flaxMonths.has(startMonth)
            ? `${startMonth} ${flaxDays.map(d => formatShortAuditDate(d.date).replace(`${startMonth} `, '')).join(', ')}`
            : flaxDays.map(d => formatShortAuditDate(d.date)).join(', '));
        const flaxAvgFat = flaxDays.length > 0
          ? Math.round(flaxDays.reduce((s, d) => s + (Number(d.fat) || 0), 0) / flaxDays.length)
          : 0;
        const recentSkippedFatVals = noFlaxDays.slice(-2).map(d => Number(d.fat) || 0);
        const recentLowMin = recentSkippedFatVals.length > 0 ? Math.min(...recentSkippedFatVals) : 46;
        const recentLowMax = recentSkippedFatVals.length > 0 ? Math.max(...recentSkippedFatVals) : 53;

        let estProcCals = 0;
        let barCount = 0;
        let wheyCount = 0;
        windowDays.forEach(d => {
          const items = d.items || [];
          items.forEach(it => {
            const nm = String(it.name || '');
            if (processedRx.test(nm)) {
              if (/flap\s*jack|cheese bar|protein bar|\bbar\b/i.test(nm)) barCount++;
              if (/whey|isolate/i.test(nm)) wheyCount++;
              if (Number(it.cals) > 0) {
                estProcCals += Number(it.cals);
              } else if (/flap\s*jack/i.test(nm)) {
                estProcCals += 498;
              } else if (/cheese bar/i.test(nm)) {
                estProcCals += 284;
              } else if (/whey|isolate/i.test(nm)) {
                estProcCals += 141;
              } else if (/sauce|syrup/i.test(nm)) {
                estProcCals += 80;
              } else if (/noodle/i.test(nm)) {
                estProcCals += 300;
              } else {
                estProcCals += Math.round((Number(d.calories) || 2400) / Math.max(4, items.length) * 0.65);
              }
            }
          });
        });
        const procCalPct = sumCals > 0 ? Math.min(100, Math.round((estProcCals / sumCals) * 100)) : 0;
        const wholeCalPct = Math.max(0, 100 - procCalPct);

        const medVegCount = windowDays.filter(d => dayHas(d, nm => /mediterranean.*roasting|roasting vegetables/i.test(nm))).length;
        const beansproutCount = windowDays.filter(d => dayHas(d, nm => /beansprout/i.test(nm))).length;
        const carrotHoumousCount = windowDays.filter(d => dayHas(d, nm => /carrot.*houmous/i.test(nm))).length;

        const fatDeficitAvg = Math.max(0, Number((safeFTarget - avgF).toFixed(1)));
        const avgFatPct = Math.min(100, Math.round((avgF / safeFTarget) * 100));
        const satFatSharePct = avgF > 0 ? Math.round((avgSatF / avgF) * 100) : 0;
        const avgFibPct = Math.min(100, Math.round((avgFib / 35) * 100));
        const microDaysCount = windowDays.filter(d => dayHas(d, nm => berryFruitRx.test(nm)) || dayHas(d, nm => vegSaladRx.test(nm))).length;
        const microPct = Math.min(100, Math.round((microDaysCount / nDays) * 100));

        // Compute per-day exercise-adjusted calorie targets for historical accuracy
        const summaryObj = (typeof window !== 'undefined' && window.PULSE_ANALYTICS_SUMMARY) ? window.PULSE_ANALYTICS_SUMMARY : null;
        const flexRef = (typeof window !== 'undefined' && (window._lastFlexRefeedStatus || (summaryObj && summaryObj.flex_refeed))) || null;
        const backendDailyTargets = (flexRef && flexRef.rolling_balance && flexRef.rolling_balance.daily_targets && typeof flexRef.rolling_balance.daily_targets === 'object')
          ? flexRef.rolling_balance.daily_targets
          : {};
        const adaptiveObj = (summaryObj && summaryObj.adaptive_tdee) ? summaryObj.adaptive_tdee : null;
        const adaptiveReady = Boolean(adaptiveObj && adaptiveObj.status === 'ready' && Number(adaptiveObj.recommended_recomp_target) > 0);
        const recompRef = adaptiveReady ? Number(adaptiveObj.recommended_recomp_target) : 0;

        const localBurnMap = _buildClientWorkoutBurnByDate((typeof recentActivitiesData !== 'undefined' && Array.isArray(recentActivitiesData)) ? recentActivitiesData : []);
        const activeFlex = _getActiveTodayFlex();
        const todayFlexAdj = activeFlex ? Number(activeFlex.adjustment_kcal || 0) : 0;
        const todayActiveBurn = (typeof getTodayActiveBurn === 'function') ? getTodayActiveBurn() : 0;
        const goalBaseNoFlex = Math.max(1200, Math.round(safeCalTarget - todayActiveBurn - todayFlexAdj));

        const backendAvgBurn14 = (flexRef && flexRef.rolling_balance && flexRef.rolling_balance.avg_workout_burn_14d !== undefined)
          ? Number(flexRef.rolling_balance.avg_workout_burn_14d)
          : NaN;
        const avgBurnRef = Number.isFinite(backendAvgBurn14)
          ? backendAvgBurn14
          : (windowDays.reduce((s, d) => s + Number(localBurnMap[d.date] || 0), 0) / Math.max(1, nDays));

        const dayTargetMap = {};
        const dayBurnMap = {};
        windowDays.forEach((d) => {
          if (d.date === endDateStr) {
            dayTargetMap[d.date] = Math.round(safeCalTarget);
            dayBurnMap[d.date] = Math.round(todayActiveBurn);
            return;
          }
          const bt = backendDailyTargets[d.date] || null;
          const btBurn = Number(bt && bt.burn_kcal || 0);
          const dBurn = Math.max(btBurn, Number(localBurnMap[d.date] || 0));
          const dFlex = Number(bt && bt.flex_kcal || 0);
          dayBurnMap[d.date] = Math.round(dBurn);
          if (bt && Number(bt.target_kcal) > 0 && dBurn <= btBurn) {
            dayTargetMap[d.date] = Math.round(Number(bt.target_kcal));
          } else if (adaptiveReady) {
            dayTargetMap[d.date] = Math.max(goalBaseNoFlex, Math.round(recompRef + (dBurn - avgBurnRef) + dFlex));
          } else {
            dayTargetMap[d.date] = Math.round(goalBaseNoFlex + dBurn + dFlex);
          }
        });

        const avgCalTarget = Math.round(windowDays.reduce((s, d) => s + (dayTargetMap[d.date] || safeCalTarget), 0) / Math.max(1, nDays));
        const targetsVary = windowDays.some((d) => Math.abs((dayTargetMap[d.date] || safeCalTarget) - avgCalTarget) >= 50);

        // Interactive Multi-Metric Bar Chart
        const metricMap = {
          calories: {
            label: 'Calories',
            field: 'calories',
            target: avgCalTarget,
            targetLabel: targetsVary ? `Avg Target ${avgCalTarget.toLocaleString()}` : `Target ${avgCalTarget.toLocaleString()}`,
            isOk: (v, d) => {
              const t = (d && dayTargetMap[d.date]) ? dayTargetMap[d.date] : avgCalTarget;
              return v >= t * 0.75 && v <= t + 150;
            },
            fmt: (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`
          },
          protein: {
            label: 'Protein',
            field: 'protein',
            target: safePTarget,
            targetLabel: `Anchor ${safePTarget}g`,
            isOk: (v) => v >= Math.round(safePTarget * 0.85),
            fmt: (v) => `${Math.round(v)}g`
          },
          fat: {
            label: 'Fat',
            field: 'fat',
            target: 65,
            targetLabel: 'Floor 65g',
            isOk: (v) => v >= 65,
            fmt: (v) => `${Math.round(v)}g`
          },
          fiber: {
            label: 'Fiber',
            field: 'fiber',
            target: 30,
            targetLabel: 'Floor 30g',
            isOk: (v) => v >= 30,
            fmt: (v) => `${Math.round(v)}g`
          }
        };
        const activeMetric = metricMap[window.nutritionChartMetric] ? window.nutritionChartMetric : 'calories';
        const mCfg = metricMap[activeMetric];
        const seriesVals = windowDays.map(d => Number(d[mCfg.field]) || 0);
        const maxCalTarget = activeMetric === 'calories'
          ? Math.max(mCfg.target, ...windowDays.map(d => dayTargetMap[d.date] || 0))
          : mCfg.target;
        const maxScale = Math.max(maxCalTarget * 1.15, ...seriesVals, 1);
        const refBottomPx = 18 + Math.max(4, Math.min(52, Math.round((mCfg.target / maxScale) * 52)));

        const hasValidSelection = windowDays.some(d => d.date === window.nutritionSelectedDayIso);
        const selectedIso = hasValidSelection ? window.nutritionSelectedDayIso : endDateStr;
        const selectedDay = windowDays.find(d => d.date === selectedIso) || windowDays[windowDays.length - 1];
        const selBurn = dayBurnMap[selectedDay.date] || 0;
        const selTarget = dayTargetMap[selectedDay.date] || avgCalTarget;
        const selCalVal = Math.round(Number(selectedDay.calories) || 0);
        const selDiff = selCalVal - selTarget;
        const selDiffStr = selDiff > 0 ? `+${selDiff.toLocaleString()}` : (selDiff < 0 ? `-${Math.abs(selDiff).toLocaleString()}` : '0');

        const selTags = [];
        if (selBurn >= 200) selTags.push(`${selBurn.toLocaleString()}🔥 burn`);
        if (dayHas(selectedDay, nm => flaxMixRx.test(nm))) selTags.push('Flax/Nuts');
        if (dayHas(selectedDay, nm => berryFruitRx.test(nm))) selTags.push('Berries');
        if (dayHas(selectedDay, nm => vegSaladRx.test(nm))) selTags.push('Veg');
        if (dayHas(selectedDay, nm => oilyFishRx.test(nm))) selTags.push('Fish');
        if (dayHas(selectedDay, isWholeEggName)) selTags.push('Eggs');

        const chartColsHtml = windowDays.map(d => {
          const val = Number(d[mCfg.field]) || 0;
          const barH = Math.max(6, Math.min(52, Math.round((val / maxScale) * 52)));
          const ok = mCfg.isOk(val, d);
          const dTgt = dayTargetMap[d.date] || avgCalTarget;
          const shortD = formatShortAuditDate(d.date).replace(/^[A-Za-z]+\s+/, '');
          const isTodayCol = d.date === endDateStr;
          const isSelCol = d.date === selectedIso;
          return `
<button type="button" class="fuel-chart-col${isTodayCol ? ' is-today' : ''}${isSelCol ? ' is-selected' : ''}" onclick="selectNutritionChartDay('${escapeHtml(d.date)}')" title="${escapeHtml(d.date)}: ${Math.round(Number(d.calories) || 0)} / ${dTgt} kcal target • ${Math.round(Number(d.protein) || 0)}g P">
  <span class="fuel-chart-val">${mCfg.fmt(val)}</span>
  <div class="fuel-chart-bar-wrap">
    <div class="fuel-chart-bar ${ok ? 'is-ok' : 'is-warn'}" style="height:${barH}px;"></div>
  </div>
  <span class="fuel-chart-day-lbl">${escapeHtml(shortD)}</span>
</button>
          `;
        }).join('');

        const chartHtml = `
<div class="fuel-chart-box">
  <div class="fuel-metric-tabs">
    <button type="button" class="fuel-metric-pill${activeMetric === 'calories' ? ' active' : ''}" onclick="setNutritionChartMetric('calories')">Calories</button>
    <button type="button" class="fuel-metric-pill${activeMetric === 'protein' ? ' active' : ''}" onclick="setNutritionChartMetric('protein')">Protein</button>
    <button type="button" class="fuel-metric-pill${activeMetric === 'fat' ? ' active' : ''}" onclick="setNutritionChartMetric('fat')">Fat</button>
    <button type="button" class="fuel-metric-pill${activeMetric === 'fiber' ? ' active' : ''}" onclick="setNutritionChartMetric('fiber')">Fiber</button>
  </div>
  <div class="fuel-chart-plot">
    <div class="fuel-chart-ref-line" style="bottom:${refBottomPx}px;">
      <span class="fuel-chart-ref-label">${escapeHtml(mCfg.targetLabel)}</span>
    </div>
    <div class="fuel-chart-bars" style="grid-template-columns:repeat(${nDays}, minmax(0, 1fr));">
      ${chartColsHtml}
    </div>
  </div>
  <div id="fuelTrendDayInspector" class="fuel-chart-day-inspector">
    <div><strong style="color:var(--text);">${escapeHtml(formatShortAuditDate(selectedDay.date))}:</strong> ${selCalVal.toLocaleString()} / ${selTarget.toLocaleString()} kcal (${selDiffStr}) • ${Math.round(Number(selectedDay.protein) || 0)}g P • ${Math.round(Number(selectedDay.carbs) || 0)}g C • ${Math.round(Number(selectedDay.fat) || 0)}g F • ${Math.round(Number(selectedDay.fiber) || 0)}g Fib</div>
    <div class="fuel-day-tags">${selTags.length > 0 ? selTags.map(t => `<span class="fuel-day-tag">${t}</span>`).join('') : '<span class="fuel-day-tag">Baseline</span>'}</div>
  </div>
</div>
        `;

        // Today vs Rolling Avg Comparison Table (Δ Target = Avg - Target)
        const fmtDelta = (val, unit = '') => {
          const r = Math.round(val * 10) / 10;
          return `${r > 0 ? '+' : (r < 0 ? '-' : '')}${Math.abs(r)}${unit}`;
        };
        const calAvgOk = avgCals >= avgCalTarget * 0.75 && avgCals <= avgCalTarget + 150;
        const compareTableHtml = `
<div class="fuel-compare-table-wrap">
  <table class="fuel-compare-table">
    <thead>
      <tr>
        <th>Metric</th>
        <th>Today</th>
        <th>${nDays}d Avg</th>
        <th>Avg Target</th>
        <th>Δ Target</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Calories</td>
        <td>${Math.round(cals).toLocaleString()}</td>
        <td>${avgCals.toLocaleString()}</td>
        <td>${avgCalTarget.toLocaleString()}</td>
        <td class="${calAvgOk ? 'fuel-delta-ok' : 'fuel-delta-warn'}">${fmtDelta(avgCals - avgCalTarget)}</td>
      </tr>
      <tr>
        <td>Protein</td>
        <td>${Math.round(p)}g</td>
        <td>${avgP}g</td>
        <td>${safePTarget}g</td>
        <td class="${avgP >= Math.round(safePTarget * 0.85) ? 'fuel-delta-ok' : 'fuel-delta-warn'}">${fmtDelta(avgP - safePTarget, 'g')}</td>
      </tr>
      <tr>
        <td>Carbs</td>
        <td>${Math.round(c)}g</td>
        <td>${avgC}g</td>
        <td>${safeCTarget}g</td>
        <td>${fmtDelta(avgC - safeCTarget, 'g')}</td>
      </tr>
      <tr>
        <td>Fat</td>
        <td>${Math.round(f)}g</td>
        <td>${avgF}g</td>
        <td>${safeFTarget}g</td>
        <td class="${avgF >= 65 ? 'fuel-delta-ok' : 'fuel-delta-warn'}">${fmtDelta(avgF - safeFTarget, 'g')}</td>
      </tr>
      <tr>
        <td>Fiber</td>
        <td>${Math.round(fiber)}g</td>
        <td>${avgFib}g</td>
        <td>35g</td>
        <td class="${avgFib >= 30 ? 'fuel-delta-ok' : 'fuel-delta-warn'}">${fmtDelta(avgFib - 35, 'g')}</td>
      </tr>
    </tbody>
  </table>
</div>
        `;

        // 2x2 Quality Scorecard
        const fatTone = avgF < 65 ? 'is-warn' : 'is-ok';
        const procTone = wholeCalPct >= 80 ? 'is-ok' : 'is-info';
        const vitTone = berryDays.length >= Math.ceil(nDays * 0.5) ? 'is-ok' : 'is-info';
        const fibTone = avgFib >= 30 ? 'is-ok' : 'is-warn';

        const scorecardHtml = `
<div class="fuel-scorecard-grid">
  <div class="fuel-score-tile">
    <div class="fuel-score-top">
      <span class="fuel-score-lbl">Fat &amp; Omega-3</span>
      <span class="fuel-score-pill ${fatTone}">${avgF < 65 ? `-${fatDeficitAvg}g` : 'OK'}</span>
    </div>
    <div class="fuel-score-val">${avgF}g<span class="fuel-micro-target"> /${safeFTarget}g</span></div>
    <div class="fuel-score-bar-track"><div class="fuel-score-bar-fill ${fatTone}" style="width:${avgFatPct}%;"></div></div>
    <div class="fuel-score-sub">Flax ${flaxDays.length}/${nDays}d • Fish ${fishDays.length}/${nDays}d</div>
  </div>
  <div class="fuel-score-tile">
    <div class="fuel-score-top">
      <span class="fuel-score-lbl">Whole Foods</span>
      <span class="fuel-score-pill ${procTone}">${wholeCalPct >= 80 ? 'Elite' : `${procCalPct}% Pkg`}</span>
    </div>
    <div class="fuel-score-val">${wholeCalPct}%</div>
    <div class="fuel-score-bar-track"><div class="fuel-score-bar-fill ${procTone}" style="width:${wholeCalPct}%;"></div></div>
    <div class="fuel-score-sub">Bars ${barCount}x • Whey ${wheyCount}x</div>
  </div>
  <div class="fuel-score-tile">
    <div class="fuel-score-top">
      <span class="fuel-score-lbl">Produce &amp; Vit C</span>
      <span class="fuel-score-pill ${vitTone}">${berryDays.length}/${nDays}d Berry</span>
    </div>
    <div class="fuel-score-val">${vegDays.length}/${nDays}d<span class="fuel-micro-target"> Veg</span></div>
    <div class="fuel-score-bar-track"><div class="fuel-score-bar-fill ${vitTone}" style="width:${Math.max(12, microPct)}%;"></div></div>
    <div class="fuel-score-sub">${trailingBerrySkip > 0 ? `No berries last ${trailingBerrySkip}d` : 'Steady Vit C intake'}</div>
  </div>
  <div class="fuel-score-tile">
    <div class="fuel-score-top">
      <span class="fuel-score-lbl">Gut &amp; Sugar</span>
      <span class="fuel-score-pill ${fibTone}">${avgFib >= 30 ? 'Optimal' : 'Low'}</span>
    </div>
    <div class="fuel-score-val">${avgFib}g<span class="fuel-micro-target"> Fib</span></div>
    <div class="fuel-score-bar-track"><div class="fuel-score-bar-fill ${fibTone}" style="width:${avgFibPct}%;"></div></div>
    <div class="fuel-score-sub">Sug ${avgSug}g • Sat ${avgSatF}g</div>
  </div>
</div>
        `;

        // Crisp 3-bullet action list (no hardcoded Nov 8!)
        const upg1 = avgF < safeFTarget
          ? `Lock in morning Flax/Nuts daily (${flaxDays.length}/${nDays}d logged) to lift ${avgF}g avg toward ${safeFTarget}g.`
          : `Fat floor on target (${avgF}g/day avg across ${flaxDays.length}/${nDays} flax/nut days).`;
        const upg2 = `Oily fish ${fishDays.length}/${nDays}d &amp; whole eggs ${eggDays.length}/${nDays}d — target 2x/wk salmon or mackerel for EPA/DHA.`;
        const upg3 = trailingBerrySkip > 0
          ? `Berries skipped last ${trailingBerrySkip}d — add 80g blueberries/strawberries to oats or yogurt for tendon Vitamin C.`
          : `Strong ${wholeCalPct}% whole-food base (${vegDays.length}/${nDays}d veg) — keep berries rotating daily.`;

        // Detailed Pillar Explanations (collapsed inside drawer; preserves exact flax dates formatting)
        const trailingSkipText = trailingFlaxSkip > 0
          ? ` (skipped last ${trailingFlaxSkip} day${trailingFlaxSkip > 1 ? 's' : ''}, dropping fat to <strong>${recentLowMin}–${recentLowMax}g</strong> on recent days)`
          : '';
        const fatBody = `<strong>Flaxseed/Almonds/Brazil Nuts/Walnuts &amp; Q10</strong> logged <strong>${flaxDays.length}/${nDays} days</strong>${flaxDatesDisplay ? ` (${flaxDatesDisplay})` : ''}${trailingSkipText}. On days with it, fat reaches ~<strong>${flaxAvgFat}g+</strong>/day. <strong>Oily Fish:</strong> <strong>${fishDays.length}/${nDays} days</strong> • <strong>Whole Eggs:</strong> <strong>${eggDays.length}/${nDays} days</strong>.`;
        const procBody = `Across ${nDays} days (<strong>${sumCals.toLocaleString()} kcal</strong> total • <strong>${avgCals.toLocaleString()} kcal/day</strong>, <strong>${avgP}g P/day</strong>), whole foods drive <strong>~${wholeCalPct}%</strong> of energy. Bars (${barCount}x) &amp; Whey (${wheyCount}x) represent <strong>~${procCalPct}%</strong>.`;
        const berryGapNote = trailingBerrySkip > 0
          ? ` (0/${trailingBerrySkip} in last ${trailingBerrySkip} day${trailingBerrySkip > 1 ? 's' : ''})`
          : '';
        const vitCBody = `<strong>Veg &amp; Salad:</strong> <strong>${vegDays.length}/${nDays} days</strong> (Med Roasting Veg ${medVegCount}x, Beansprouts ${beansproutCount}x, Carrot &amp; Houmous ${carrotHoumousCount}x). <strong>Berries &amp; Fruit:</strong> <strong>${berryDays.length}/${nDays} days</strong>${berryGapNote}.`;
        const glyBody = `<strong>${avgFib}g fiber/day</strong> vs 30–40g gut target. Sugar averages <strong>${avgSug}g/day</strong> and saturated fat is <strong>${avgSatF}g/day</strong> (<strong>${satFatSharePct}%</strong> of total fat).`;

        auditEl.innerHTML = `
<div class="fuel-audit-card">
  <div class="fuel-audit-head">
    <div class="fuel-audit-title"><span>🧬</span><span>Trends &amp; Quality Audit</span></div>
    <span class="fuel-audit-range-badge">${escapeHtml(winStart)} → ${escapeHtml(winEnd)}</span>
  </div>
  ${switcherHtml}
  ${chartHtml}
  ${compareTableHtml}
  ${scorecardHtml}
  <div class="fuel-upgrade-box">
    <div class="fuel-upgrade-title">🛒 ${nDays}-Day Trend Upgrades</div>
    <div class="fuel-upgrade-list">
      <div class="fuel-upgrade-row"><span class="fuel-upgrade-tag">Fat</span><span>${upg1}</span></div>
      <div class="fuel-upgrade-row"><span class="fuel-upgrade-tag">Omega-3</span><span>${upg2}</span></div>
      <div class="fuel-upgrade-row"><span class="fuel-upgrade-tag">Vit C</span><span>${upg3}</span></div>
    </div>
  </div>
  <details class="fuel-accordion" data-details-key="fuel_audit_details">
    <summary>
      <span>📋 Detailed Pillar Notes (${nDays}-Day Breakdown)</span>
      <span class="accordion-chevron">▼</span>
    </summary>
    <div class="fuel-accordion-content" style="font-size:11.5px; color:var(--text-secondary); line-height:1.45;">
      <div>${fatBody}</div>
      <div>${procBody}</div>
      <div>${vitCBody}</div>
      <div>${glyBody}</div>
    </div>
  </details>
</div>
        `;
        return;
      }

      if (allItems.length === 0 && cals <= 0) {
        auditEl.innerHTML = `
<div class="fuel-audit-card">
  <div class="fuel-audit-head">
    <div class="fuel-audit-title"><span>🧬</span><span>Trends &amp; Quality Audit</span></div>
    <span class="fuel-audit-range-badge">Awaiting Food Logs</span>
  </div>
  ${switcherHtml}
  <div style="font-size:11.5px; color:var(--text-secondary);">Sync MyNetDiary or log meals to unlock multi-day trend charts, fat floor tracking, and micronutrient audits.</div>
</div>
        `;
        return;
      }

      // ==================== TODAY-ONLY AUDIT VIEW ====================
      const healthyFatRx = /salmon|mackerel|sardine|trout|anchov|egg|avocado|olive oil|extra virgin|walnut|almond|macadamia|chia|flax|peanut butter|almond butter|cheese|steak|beef/i;
      const ultraLowFatRx = /fat free|0%|isolate|breast/i;
      const fatSources = allItems.filter(it => healthyFatRx.test(it.name)).map(it => it.name);
      const ultraLowFatChoices = allItems.filter(it => ultraLowFatRx.test(it.name)).map(it => it.name);
      const fatPct = Math.round((f / safeFTarget) * 100);
      const fatCalPct = cals > 0 ? Math.round(((f * 9) / cals) * 100) : 0;

      let fatStatusPill, fatTone, fatBody;
      if (f < 55) {
        fatStatusPill = 'Low Floor';
        fatTone = 'is-warn';
        const lowFatNote = ultraLowFatChoices.length > 0
          ? ` Selecting <strong>${escapeHtml(ultraLowFatChoices.slice(0, 2).join(' + '))}</strong> kept fat low.`
          : '';
        const curWtKg = (window.athleteProfile && Number(window.athleteProfile.weightKg)) ? `${Number(window.athleteProfile.weightKg).toFixed(1)}kg` : 'your bodyweight';
        fatBody = `At ${curWtKg}, dropping below <strong>60–65g</strong> fat restricts endocrine synthesis &amp; fat-soluble vitamins.${lowFatNote}`;
      } else if (f <= safeFTarget + 15) {
        fatStatusPill = 'Optimal';
        fatTone = 'is-ok';
        fatBody = `Dietary fat covers <strong>${fatCalPct}%</strong> of calories (${fatSources.length} lipid source${fatSources.length === 1 ? '' : 's'} detected).`;
      } else {
        fatStatusPill = 'High';
        fatTone = 'is-warn';
        fatBody = `Fat intake sits at <strong>${fatCalPct}%</strong> of daily energy (+${f - safeFTarget}g over target).`;
      }

      const processedRx = /flap\s*jack|protein bar|cheese bar|\bbar\b|whey|isolate|powder|shake|cookie|brownie|crisp|sweet|candy|chocolate|syrup|sauce|noodle|processed/i;
      const processedItems = allItems.filter(it => processedRx.test(it.name));
      const procCals = processedItems.reduce((sum, it) => sum + it.cals, 0);
      const procProtein = processedItems.reduce((sum, it) => sum + it.p, 0);
      const procCalPct = cals > 0 ? Math.min(100, Math.round((procCals / cals) * 100)) : 0;
      const wholeCalPct = Math.max(0, 100 - procCalPct);

      let procStatusPill, procTone, procBody;
      const procNamesPreview = processedItems.map(it => `<strong>${escapeHtml(it.name)}</strong>`).join(' + ');
      const highCarbBar = processedItems.find(it => it.c >= 50);
      if (procCalPct >= 35) {
        procStatusPill = `${procCalPct}% Pkg`;
        procTone = 'is-warn';
        procBody = `${procNamesPreview} supply <strong>${procCals} kcal</strong> &amp; <strong>${Math.round(procProtein)}g P</strong> today.${highCarbBar ? ` Watch hidden sugars in ${escapeHtml(highCarbBar.name)} (${highCarbBar.c}g C).` : ''}`;
      } else if (procCalPct >= 20) {
        procStatusPill = `${procCalPct}% Supp`;
        procTone = 'is-info';
        procBody = `<strong>${wholeCalPct}%</strong> whole foods (${processedItems.length} packaged item${processedItems.length === 1 ? '' : 's'}: ${procCals} kcal).`;
      } else {
        procStatusPill = 'Dense';
        procTone = 'is-ok';
        procBody = `<strong>${wholeCalPct}%</strong> of today's energy comes from minimally processed whole foods.`;
      }

      const vitCAnyRx = /berr|blueberr|strawberr|raspberr|blackberr|orange|citrus|lemon|lime|kiwi|pepper|capsicum|broccoli|spinach|kale|tomato|apple|banana|mango|pineapple|fruit|veg|greens|salad/i;
      const vitCPowerRx = /kiwi|berr|blueberr|strawberr|raspberr|blackberr|orange|citrus|pepper|capsicum|broccoli/i;
      const vitCAnyItems = allItems.filter(it => vitCAnyRx.test(it.name));
      const vitCPowerItems = allItems.filter(it => vitCPowerRx.test(it.name));
      const garnishItems = vitCAnyItems.filter(it => !vitCPowerRx.test(it.name));
      const vitCPct = Math.min(100, Math.round((vitCPowerItems.length / 2) * 100));

      let vitStatusPill, vitTone, vitCBody;
      if (vitCPowerItems.length === 0) {
        vitStatusPill = '0 Sources';
        vitTone = 'is-warn';
        const garnishNote = garnishItems.length > 0 ? ` Only garnish logged (${escapeHtml(garnishItems.map(x => x.name).join(', '))}).` : '';
        vitCBody = `Zero berries, citrus, kiwi, or peppers logged today.${garnishNote} Vitamin C supports tendon collagen synthesis.`;
      } else if (vitCPowerItems.length === 1) {
        vitStatusPill = '1 Source';
        vitTone = 'is-info';
        vitCBody = `1 Vitamin-C source logged (<strong>${escapeHtml(vitCPowerItems[0].name)}</strong>). Add a second berry or citrus serving.`;
      } else {
        vitStatusPill = 'High';
        vitTone = 'is-ok';
        vitCBody = `${vitCPowerItems.length} Vitamin-C sources logged (${escapeHtml(vitCPowerItems.map(x => x.name).slice(0, 3).join(', '))}).`;
      }

      const loggedSugar = Number(totals && (totals.sugar_g !== undefined ? totals.sugar_g : totals.sugar)) || 0;
      const sweetCarbRx = /flap\s*jack|brownie|snickers|sweet|chocolate|sugar|honey|syrup|jam|yogurt/i;
      const estSweetCarbs = allItems
        .filter(it => sweetCarbRx.test(it.name))
        .reduce((sum, it) => sum + Math.round(it.c * (/yogurt/i.test(it.name) ? 0.55 : 0.45)), 0);
      const effectiveSugar = loggedSugar > 0 ? Math.round(loggedSugar) : estSweetCarbs;
      const sugarLabel = loggedSugar > 0 ? `${effectiveSugar}g` : `~${effectiveSugar}g est.`;
      const maxSingleCarbItem = allItems.reduce((best, it) => (!best || it.c > best.c ? it : best), null);
      const bigProcessedCarbHit = allItems.find(it => processedRx.test(it.name) && it.c >= 50) || (maxSingleCarbItem && maxSingleCarbItem.c >= 80 && processedRx.test(maxSingleCarbItem.name) ? maxSingleCarbItem : null);
      const fiberPct = Math.min(100, Math.round((fiber / 35) * 100));

      let fibStatusPill, fibTone, glyBody;
      if (bigProcessedCarbHit) {
        fibStatusPill = fiber >= 30 ? 'High-GI' : 'Spike';
        fibTone = 'is-warn';
        glyBody = `Fiber is <strong>${fiber}g</strong>, but <strong>${escapeHtml(bigProcessedCarbHit.name)}</strong> packs <strong>${bigProcessedCarbHit.c}g carbs</strong> (sugar ${sugarLabel}).`;
      } else if (fiber >= 30) {
        fibStatusPill = 'Steady';
        fibTone = 'is-ok';
        glyBody = `<strong>${fiber}g fiber</strong> hits the 30–40g target with controlled sugar (${sugarLabel}).`;
      } else {
        fibStatusPill = 'Low';
        fibTone = 'is-warn';
        glyBody = `Only <strong>${fiber}g fiber</strong> logged (sugar ${sugarLabel}). Add oats, flax, berries, or greens toward 30g+.`;
      }

      const fatDeficit = Math.max(0, 75 - f);
      const flapjackItem = allItems.find(it => /flap\s*jack|brownie|protein bar/i.test(it.name));
      const upg1 = fatDeficit > 0
        ? `Add +${fatDeficit}g fat (whole eggs, flaxseed/nuts, ½ avocado, or olive oil) for hormone &amp; joint support.`
        : `Fat target covered (${f}g) — keep favoring salmon, walnuts, and extra-virgin olive oil.`;
      const upg2 = vitCPowerItems.length < 2
        ? `Add 80g berries, 1 kiwi, or bell peppers for tendon Vitamin C &amp; collagen synthesis.`
        : `Strong Vitamin C &amp; polyphenol diversity logged today.`;
      const upg3 = flapjackItem
        ? `Swap <code>${escapeHtml(flapjackItem.name)}</code> (${flapjackItem.c}g C) for banana + nuts or cottage cheese next time.`
        : `Whole-food density locked in (${wholeCalPct}%) — keep dinner anchored on lean protein + veg.`;

      auditEl.innerHTML = `
<div class="fuel-audit-card">
  <div class="fuel-audit-head">
    <div class="fuel-audit-title"><span>🧬</span><span>Today's Quality Audit</span></div>
    <span class="fuel-audit-range-badge">${escapeHtml(endLabel)} • ${wholeCalPct}% Whole</span>
  </div>
  ${switcherHtml}
  <div class="fuel-scorecard-grid">
    <div class="fuel-score-tile">
      <div class="fuel-score-top">
        <span class="fuel-score-lbl">Fat Floor</span>
        <span class="fuel-score-pill ${fatTone}">${fatStatusPill}</span>
      </div>
      <div class="fuel-score-val">${f}g<span class="fuel-micro-target"> /${safeFTarget}g</span></div>
      <div class="fuel-score-bar-track"><div class="fuel-score-bar-fill ${fatTone}" style="width:${Math.min(100, fatPct)}%;"></div></div>
      <div class="fuel-score-sub">${fatCalPct}% kcal • ${fatSources.length} lipid src</div>
    </div>
    <div class="fuel-score-tile">
      <div class="fuel-score-top">
        <span class="fuel-score-lbl">Whole Foods</span>
        <span class="fuel-score-pill ${procTone}">${procStatusPill}</span>
      </div>
      <div class="fuel-score-val">${wholeCalPct}%</div>
      <div class="fuel-score-bar-track"><div class="fuel-score-bar-fill ${procTone}" style="width:${wholeCalPct}%;"></div></div>
      <div class="fuel-score-sub">${processedItems.length} packaged (${procCals} kcal)</div>
    </div>
    <div class="fuel-score-tile">
      <div class="fuel-score-top">
        <span class="fuel-score-lbl">Vit C &amp; Tendon</span>
        <span class="fuel-score-pill ${vitTone}">${vitStatusPill}</span>
      </div>
      <div class="fuel-score-val">${vitCPowerItems.length}<span class="fuel-micro-target"> /2 src</span></div>
      <div class="fuel-score-bar-track"><div class="fuel-score-bar-fill ${vitTone}" style="width:${Math.max(10, vitCPct)}%;"></div></div>
      <div class="fuel-score-sub">Sugar ${sugarLabel}</div>
    </div>
    <div class="fuel-score-tile">
      <div class="fuel-score-top">
        <span class="fuel-score-lbl">Gut Fiber</span>
        <span class="fuel-score-pill ${fibTone}">${fibStatusPill}</span>
      </div>
      <div class="fuel-score-val">${fiber}g<span class="fuel-micro-target"> /35g</span></div>
      <div class="fuel-score-bar-track"><div class="fuel-score-bar-fill ${fibTone}" style="width:${fiberPct}%;"></div></div>
      <div class="fuel-score-sub">${fiber >= 30 ? 'Target met' : `${Math.max(0, 30 - fiber)}g to 30g floor`}</div>
    </div>
  </div>
  <div class="fuel-upgrade-box">
    <div class="fuel-upgrade-title">🛒 Today's Smart Upgrades</div>
    <div class="fuel-upgrade-list">
      <div class="fuel-upgrade-row"><span class="fuel-upgrade-tag">Fat</span><span>${upg1}</span></div>
      <div class="fuel-upgrade-row"><span class="fuel-upgrade-tag">Vit C</span><span>${upg2}</span></div>
      <div class="fuel-upgrade-row"><span class="fuel-upgrade-tag">Swap</span><span>${upg3}</span></div>
    </div>
  </div>
  <details class="fuel-accordion" data-details-key="fuel_audit_details">
    <summary>
      <span>📋 Detailed Pillar Notes (Today)</span>
      <span class="accordion-chevron">▼</span>
    </summary>
    <div class="fuel-accordion-content" style="font-size:11.5px; color:var(--text-secondary); line-height:1.45;">
      <div>${fatBody}</div>
      <div>${procBody}</div>
      <div>${vitCBody}</div>
      <div>${glyBody}</div>
    </div>
  </details>
</div>
      `;
    }

    // ==================== MYNETDIARY CLOUD AUTOMATION CONTROLLER ====================
    function openMndConnectModal() {
      const syncMod = document.getElementById('syncModal');
      if (syncMod) syncMod.classList.remove('open');
      const mndSyncMod = document.getElementById('mndSyncModal');
      if (mndSyncMod) mndSyncMod.classList.remove('open');

      const modal = document.getElementById('mndConnectModal');
      if (modal) modal.classList.add('open');
      const msg = document.getElementById('mndConnectMsg');
      if (msg) msg.innerHTML = '';

      const loginUser = document.getElementById('mndLoginUser');
      const savedUser = localStorage.getItem('pulse_mnd_user') || '';
      if (loginUser && !loginUser.value && savedUser) {
        loginUser.value = savedUser;
      }

      checkMndStatus();
      beep(600, 0.05);
    }

    function closeMndConnectModal() {
      const modal = document.getElementById('mndConnectModal');
      if (modal) modal.classList.remove('open');
      beep(450, 0.05);
    }

    function toggleMndPassVisibility() {
      const input = document.getElementById('mndLoginPass');
      if (input) {
        input.type = input.type === 'password' ? 'text' : 'password';
      }
    }

    function updateMndStatusBadgesUI(userLabel, isLinked) {
      const badge = document.getElementById('mndConnectionStatusBadge');
      const panelText = document.getElementById('mndSyncPanelStatusText');
      const bannerText = document.getElementById('mndBannerSummaryText');
      const t = (myNetDiaryData && myNetDiaryData.totals) ? myNetDiaryData.totals : { calories: 0, protein: 0 };
      const calsStr = (t.calories || 0).toLocaleString();
      const protStr = t.protein || 0;

      if (bannerText) {
        bannerText.innerText = `${calsStr} kcal • ${protStr}g P • ${(t.water || 0.0)}L Water`;
      }

      if (isLinked && userLabel) {
        const shortUser = userLabel.split('@')[0].toUpperCase();
        if (badge) {
          badge.innerText = `🟢 MND: ${shortUser}`;
          badge.style.color = 'var(--primary)';
          badge.style.background = 'rgba(0,229,255,0.14)';
          badge.style.border = '1px solid rgba(0,229,255,0.4)';
        }
        if (panelText) {
          panelText.innerHTML = `🟢 Connected as <strong style="color:var(--primary);">${escapeHtml(userLabel)}</strong> • ${escapeHtml(calsStr)} kcal Synced`;
        }
      } else {
        if (badge) {
          badge.innerText = `🟢 MND SYNC READY`;
          badge.style.color = 'var(--primary)';
          badge.style.background = 'rgba(0,229,255,0.12)';
          badge.style.border = '1px solid rgba(0,229,255,0.35)';
        }
        if (panelText) {
          panelText.innerHTML = `🟢 Ready • <strong style="color:#fff;">${calsStr} kcal & ${protStr}g P</strong> Synced Today`;
        }
      }
    }

    async function checkMndStatus() {
      const savedUser = localStorage.getItem('pulse_mnd_user') || '';
      const loginUser = document.getElementById('mndLoginUser');
      if (loginUser && savedUser && !loginUser.value) {
        loginUser.value = savedUser;
      }

      updateMndStatusBadgesUI(savedUser, Boolean(savedUser));

      try {
        const res = await (typeof pulseApiFetch === 'function' ? pulseApiFetch : fetch)('/api/mnd/status', { timeoutMs: 12000, promptAuthOn401: false });
        if (!res || !res.ok) return;
        const data = await res.json();

        if (data.configured || data.has_cached_session) {
          const u = data.username || savedUser || '';
          if (u) localStorage.setItem('pulse_mnd_user', u);
          updateMndStatusBadgesUI(u, Boolean(u));
          if (loginUser && u) loginUser.value = u;
        }
      } catch(e) {
        // Offline / local mode: local status already applied
      }
    }

    async function submitMndLogin() {
      const user = document.getElementById('mndLoginUser')?.value.trim() || '';
      const pass = document.getElementById('mndLoginPass')?.value.trim();
      const msg = document.getElementById('mndConnectMsg');
      const btn = document.getElementById('btnSubmitMndLogin');

      if (!user || !pass) {
        if (msg) msg.innerHTML = '<span style="color:var(--crimson); font-weight:700;">⚠️ Please enter both your MyNetDiary email and password.</span>';
        showToast('⚠️ Please enter both email and password');
        beep(400, 0.15);
        return;
      }

      try {
        localStorage.setItem('pulse_mnd_user', user);
      } catch(err) {}

      if (btn) {
        btn.disabled = true;
        btn.innerText = '↻ Authenticating...';
      }
      if (msg) msg.innerHTML = '<span style="color:var(--cyan);">Connecting to MyNetDiary cloud service...</span>';

      try {
        const res = await (typeof pulseApiFetch === 'function' ? pulseApiFetch : fetch)('/api/mnd/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login: user, password: pass }),
          timeoutMs: 6000
        });
        if (!res || !res.ok || res.status === 404) {
          throw new Error('Cloud backend offline');
        }
        const data = await res.json();

        if (data.status === 'success' || data.success) {
          updateMndStatusBadgesUI(data.username || user, true);
          const syncData = data.sync_data || data.pull_result || data;
          if (syncData && (syncData.totals || syncData.data)) {
            applyMndSyncData(syncData);
          } else {
            renderMyNetDiaryEngine();
          }
          closeMndConnectModal();
          beep(880, 0.2);
          speak(`Connected to MyNetDiary. Synchronizing today's nutrition.`);
          showToast(`✓ MyNetDiary Connected as ${data.username || user}!`);
        } else {
          const err = data.message || data.error || 'Verify MyNetDiary email/password.';
          if (msg) msg.innerHTML = `<span style="color:var(--amber); font-weight:700;">⚠️ ${escapeHtml(err)}</span>`;
          showToast(`⚠️ ${err}`);
          beep(400, 0.2);
        }
      } catch(e) {
        // Backend offline fallback: cache user and open Macro Hub
        updateMndStatusBadgesUI(user, true);
        renderMyNetDiaryEngine();
        closeMndConnectModal();
        beep(720, 0.15);
        showToast(`Linked ${user}. Local mode active — use "📥 Edit" to paste or enter meals.`);
        openMndSyncModal();
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerText = 'Connect & Pull Today\'s Log';
        }
      }
    }

    function applyMndSyncData(raw) {
      if (!raw) return;
      const data = raw.totals ? raw : (raw.mnd || raw.data || raw.sync_data || raw);

      let totals = data.totals;
      if (!totals && raw.state) {
        const ml = raw.state.mnd_logged || (raw.state.garmin && raw.state.garmin.mnd_logged);
        if (ml) {
          totals = {
            calories: ml.calories,
            protein: ml.protein_g,
            carbs: ml.carbs_g,
            fat: ml.fat_g,
            fiber: ml.fiber_g,
            sodium: ml.sodium_mg,
            water: ml.water_l
          };
        }
      }

      if (totals) {
        myNetDiaryData.totals = {
          calories: parseInt(totals.calories) || 0,
          protein: parseInt(totals.protein !== undefined ? totals.protein : totals.protein_g) || 0,
          carbs: parseInt(totals.carbs !== undefined ? totals.carbs : totals.carbs_g) || 0,
          fat: parseInt(totals.fat !== undefined ? totals.fat : totals.fat_g) || 0,
          fiber: parseInt(totals.fiber !== undefined ? totals.fiber : totals.fiber_g) || 0,
          sodium: parseInt(totals.sodium !== undefined ? totals.sodium : totals.sodium_mg) || 0,
          water: parseFloat(totals.water !== undefined ? totals.water : totals.water_l) || 0.0,
          sugar_g: parseFloat(totals.sugar_g !== undefined ? totals.sugar_g : totals.sugar) || 0.0,
          sat_fat_g: parseFloat(totals.sat_fat_g !== undefined ? totals.sat_fat_g : totals.sat_fat) || 0.0
        };
      }

      const meals = data.meals || (raw.state && raw.state.mnd_meals);
      if (meals && typeof meals === 'object') {
        myNetDiaryData.meals = meals;
      }

      const hist = data.history || raw.history || (raw.state && raw.state.mnd_history);
      if (hist && Array.isArray(hist.days) && hist.days.length > 0) {
        myNetDiaryData.history = hist;
      }

      saveMndToLocalStorage();
      renderMyNetDiaryEngine();
      const savedUser = localStorage.getItem('pulse_mnd_user') || '';
      updateMndStatusBadgesUI(savedUser, Boolean(savedUser));
    }

    async function triggerMndAutoPull() {
      const btnHdr = document.getElementById('btnMndAutoPull');
      const btnModal = document.getElementById('btnSyncModalPullMnd');

      [btnHdr, btnModal].forEach(b => {
        if (b) {
          b.disabled = true;
          b.innerText = '↻ SYNCING...';
        }
      });

      try {
        const res = await (typeof pulseApiFetch === 'function' ? pulseApiFetch : fetch)('/api/mnd/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
          timeoutMs: 20000
        });

        if (!res) {
          throw new Error('Cloud backend offline');
        }

        let data = {};
        try { data = await res.json(); } catch (je) {}

        if (data.status === 'auth_needed' || data.requires_auth || data.upstream_auth_required) {
          const syncMod = document.getElementById('syncModal');
          if (syncMod) syncMod.classList.remove('open');
          initMyNetDiaryEngine();
          openMndSyncModal();
          showToast('⚠️ MyNetDiary login required — tap "☁️ Cloud Account" to reconnect');
          beep(480, 0.14);
          return { ok: false, upstreamAuthRequired: true, error: data.error || 'MyNetDiary login required' };
        }
        if (!res.ok) {
          throw new Error(data.error || `Cloud backend returned HTTP ${res.status}`);
        }

        if (data.status === 'success' || data.success) {
          const payload = data.totals ? data : (data.mnd || data.data || data.sync_data || data);
          applyMndSyncData(payload);
          checkMndStatus();
          if (typeof fetchAnalyticsSummary === 'function') fetchAnalyticsSummary(true);
          closeSyncModal();
          beep(880, 0.2);
          const t = payload.totals || {};
          const cals = t.calories || 0;
          const prot = t.protein || 0;
          const mealCount = Object.keys(payload.meals || {}).length;
          speak(`MyNetDiary synchronized. ${cals} calories, ${prot} grams protein across ${mealCount} meal blocks.`);
          showToast(`✓ Ingested: ${cals} kcal • ${prot}g P • ${mealCount} meals`);
          return { ok: true, upstreamAuthRequired: false, error: null };
        }

        const errMsg = data.error || data.message || 'using cached totals';
        const syncMod = document.getElementById('syncModal');
        if (syncMod) syncMod.classList.remove('open');
        openMndSyncModal();
        showToast(`⚠️ MyNetDiary sync incomplete: ${errMsg}`);
        beep(440, 0.14);
        return { ok: false, upstreamAuthRequired: false, error: errMsg };
      } catch(e) {
        // Fallback: keep local cached log visible, but surface an honest warning
        const syncMod = document.getElementById('syncModal');
        if (syncMod) syncMod.classList.remove('open');
        initMyNetDiaryEngine();
        renderMyNetDiaryEngine();
        const savedUser = localStorage.getItem('pulse_mnd_user') || '';
        updateMndStatusBadgesUI(savedUser, Boolean(savedUser));
        beep(400, 0.16);
        const reason = e && e.name === 'AbortError' ? 'timed out' : (e && e.message ? e.message : 'offline');
        showToast(`⚠️ MyNetDiary sync ${reason} — showing cached log`);
        return { ok: false, upstreamAuthRequired: false, error: reason };
      } finally {
        if (btnHdr) {
          btnHdr.disabled = false;
          btnHdr.innerText = '⚡ Auto-Pull MND';
        }
        if (btnModal) {
          btnModal.disabled = false;
          btnModal.innerText = '⚡ PULL TODAY\'S MYNETDIARY MEALS & MACROS';
        }
      }
    }

    async function syncBothGarminAndMnd() {
      showToast('⚡ Running Dual-Sync: Garmin Workouts + MyNetDiary Food...');
      const gRes = (typeof triggerGarminCloudSync === 'function')
        ? await triggerGarminCloudSync()
        : { ok: false, upstreamAuthRequired: false, error: 'Garmin sync unavailable' };
      const mRes = await triggerMndAutoPull();
      if (gRes && gRes.ok && mRes && mRes.ok) {
        showToast('✓ Dual-Sync complete! Garmin & MyNetDiary updated.');
      } else if (gRes && gRes.ok) {
        showToast(`✓ Garmin synced • ⚠️ MND partial failure: ${(mRes && mRes.error) || 'check credentials'}`);
      } else if (mRes && mRes.ok) {
        showToast(`✓ MND synced • ⚠️ Garmin partial failure: ${(gRes && gRes.error) || 'check Garmin auth'}`);
      } else {
        showToast(`⚠️ Sync failed — Garmin: ${(gRes && gRes.error) || 'error'} • MND: ${(mRes && mRes.error) || 'error'}`);
      }
    }

    function openMndSyncModal() {
      const syncMod = document.getElementById('syncModal');
      if (syncMod) syncMod.classList.remove('open');
      const connMod = document.getElementById('mndConnectModal');
      if (connMod) connMod.classList.remove('open');

      const t = (myNetDiaryData && myNetDiaryData.totals) ? myNetDiaryData.totals : {};
      const elCals = document.getElementById('mndInputCals'); if (elCals) elCals.value = t.calories ?? 0;
      const elProt = document.getElementById('mndInputProtein'); if (elProt) elProt.value = t.protein ?? 0;
      const elCarbs = document.getElementById('mndInputCarbs'); if (elCarbs) elCarbs.value = t.carbs ?? 0;
      const elFat = document.getElementById('mndInputFat'); if (elFat) elFat.value = t.fat ?? 0;
      const elFiber = document.getElementById('mndInputFiber'); if (elFiber) elFiber.value = t.fiber ?? 0;
      const elSodium = document.getElementById('mndInputSodium'); if (elSodium) elSodium.value = t.sodium ?? 0;
      const elWater = document.getElementById('mndInputWater'); if (elWater) elWater.value = t.water ?? 0.0;
      const elPaste = document.getElementById('mndPasteInput'); if (elPaste) elPaste.value = '';

      const bannerText = document.getElementById('mndBannerSummaryText');
      if (bannerText) {
        bannerText.innerText = `${(t.calories ?? 0).toLocaleString()} kcal • ${t.protein ?? 0}g P • ${(t.water ?? 0.0)}L Water`;
      }

      const modal = document.getElementById('mndSyncModal');
      if (modal) modal.classList.add('open');
      beep(600, 0.05);
    }

    function closeMndSyncModal() {
      const modal = document.getElementById('mndSyncModal');
      if (modal) modal.classList.remove('open');
      beep(450, 0.05);
    }

    async function syncManualMndToBackend(extra = {}) {
      const hasDelta = Boolean(extra && typeof extra === 'object' && (extra.logged_item || extra.remove_item));
      const basePayload = hasDelta
        ? { date: (typeof getLocalDateStr === 'function' ? getLocalDateStr() : undefined) }
        : {
            totals: myNetDiaryData.totals || {},
            meals: myNetDiaryData.meals || {},
            date: (typeof getLocalDateStr === 'function' ? getLocalDateStr() : undefined)
          };
      const mndPayload = {
        ...basePayload,
        ...(extra && typeof extra === 'object' ? extra : {})
      };
      if (mndPayload.totals === null) delete mndPayload.totals;
      if (mndPayload.meals === null) delete mndPayload.meals;
      if (!mndPayload.client_event_id && !mndPayload.id && typeof _makeQueueItemId === 'function') {
        mndPayload.client_event_id = _makeQueueItemId();
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite('/api/mnd/manual', mndPayload, 'POST');
        if (typeof showToast === 'function') showToast('Saved locally — queued for cloud sync');
        return;
      }
      try {
        const res = await (typeof pulseApiFetch === 'function' ? pulseApiFetch : fetch)('/api/mnd/manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(mndPayload),
          timeoutMs: 5000
        });
        if (res && res.ok) {
          const data = await res.json();
          if (data && data.success && data.state) {
            window.BAKED_LIVE_STATE = data.state;
          }
          if (typeof fetchAnalyticsSummary === 'function') fetchAnalyticsSummary(true);
        } else {
          const shouldQueue = (typeof _shouldQueueOfflineResponse === 'function')
            ? _shouldQueueOfflineResponse(res)
            : (!res || res.status >= 500 || res.status === 0);
          if (shouldQueue && typeof enqueueOfflineWrite === 'function') {
            enqueueOfflineWrite('/api/mnd/manual', mndPayload, 'POST');
            if (typeof showToast === 'function') showToast('Saved locally — queued for cloud sync');
          } else if (!shouldQueue && typeof showToast === 'function') {
            showToast('Invalid nutrition payload — skipped cloud sync');
          }
        }
      } catch (e) {
        if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite('/api/mnd/manual', mndPayload, 'POST');
        if (typeof showToast === 'function') showToast('Saved locally — queued for cloud sync');
      }
    }

    function saveMndSyncTotals() {
      const prevTotals = (myNetDiaryData && myNetDiaryData.totals) ? myNetDiaryData.totals : {};
      const cals = parseInt(document.getElementById('mndInputCals')?.value) || 0;
      const prot = parseInt(document.getElementById('mndInputProtein')?.value) || 0;
      const carbs = parseInt(document.getElementById('mndInputCarbs')?.value) || 0;
      const fat = parseInt(document.getElementById('mndInputFat')?.value) || 0;
      const fiber = parseInt(document.getElementById('mndInputFiber')?.value) || 0;
      const sodium = parseInt(document.getElementById('mndInputSodium')?.value) || 0;
      const water = parseFloat(document.getElementById('mndInputWater')?.value) || 0.0;

      myNetDiaryData.totals = {
        ...prevTotals,
        calories: cals,
        protein: prot,
        carbs: carbs,
        fat: fat,
        fiber: fiber,
        sodium: sodium,
        water: water,
        sugar_g: Number(prevTotals.sugar_g) || 0,
        sat_fat_g: Number(prevTotals.sat_fat_g) || 0
      };

      saveMndToLocalStorage();
      syncManualMndToBackend();
      renderMyNetDiaryEngine();
      closeMndSyncModal();

      beep(880, 0.15);
      speak(`MyNetDiary totals updated. ${cals} calories and ${prot} grams of protein recorded.`);
      showToast(`✓ MyNetDiary Totals Synced: ${cals} kcal • ${prot}g P`);
    }

    function parseMndPastedText() {
      const txt = document.getElementById('mndPasteInput')?.value || '';
      if (!txt.trim()) {
        showToast('Please paste MyNetDiary text first');
        return;
      }

      const calsMatch =
        txt.match(/([0-9,]+)\s*(?:k?cals?|calories?)\b/i) ||
        txt.match(/\b(?:cals?|calories?|energy)\s*[:=]?\s*([0-9,]+)/i);
      const protMatch =
        txt.match(/([0-9,]+)\s*g?\s*(?:protein|prot|p)\b/i) ||
        txt.match(/\b(?:protein|prot|p)\s*[:=]?\s*([0-9,]+)\s*g?/i);
      const carbsMatch =
        txt.match(/([0-9,]+)\s*g?\s*(?:carbs?|carbohydrates?|c)\b/i) ||
        txt.match(/\b(?:carbs?|carbohydrates?|c)\s*[:=]?\s*([0-9,]+)\s*g?/i);
      const fatMatch =
        txt.match(/([0-9,]+)\s*g?\s*(?:fats?|fat|f)\b/i) ||
        txt.match(/\b(?:fats?|fat|f)\s*[:=]?\s*([0-9,]+)\s*g?/i);
      const fiberMatch =
        txt.match(/([0-9,]+)\s*g?\s*(?:fiber|fibre)\b/i) ||
        txt.match(/\b(?:fiber|fibre)\s*[:=]?\s*([0-9,]+)\s*g?/i);
      const sodiumMatch =
        txt.match(/([0-9,]+)\s*(?:mg)?\s*(?:sodium|salt)\b/i) ||
        txt.match(/\b(?:sodium|salt)\s*[:=]?\s*([0-9,]+)\s*(?:mg)?/i);
      const waterMatch =
        txt.match(/([0-9.]+)\s*(?:l|litres?)\s*(?:water|fluid)?\b/i) ||
        txt.match(/\b(?:water|fluid)\s*[:=]?\s*([0-9.]+)\s*(?:l|litres?)?/i);

      let found = 0;
      if (calsMatch) {
        document.getElementById('mndInputCals').value = parseInt(calsMatch[1].replace(/,/g, ''));
        found++;
      }
      if (protMatch) {
        document.getElementById('mndInputProtein').value = parseInt(protMatch[1].replace(/,/g, ''));
        found++;
      }
      if (carbsMatch) {
        document.getElementById('mndInputCarbs').value = parseInt(carbsMatch[1].replace(/,/g, ''));
        found++;
      }
      if (fatMatch) {
        document.getElementById('mndInputFat').value = parseInt(fatMatch[1].replace(/,/g, ''));
        found++;
      }
      if (fiberMatch) {
        document.getElementById('mndInputFiber').value = parseInt(fiberMatch[1].replace(/,/g, ''));
        found++;
      }
      if (sodiumMatch) {
        document.getElementById('mndInputSodium').value = parseInt(sodiumMatch[1].replace(/,/g, ''));
        found++;
      }
      if (waterMatch) {
        document.getElementById('mndInputWater').value = parseFloat(waterMatch[1]);
        found++;
      }

      if (found > 0) {
        beep(720, 0.1);
        showToast(`✓ Auto-detected ${found} macro metrics from text`);
      } else {
        showToast('Could not parse numbers automatically. Please enter values below.');
      }
    }

    function closeMndLogModal() {
      const modal = document.getElementById('mndLogModal');
      if (modal) modal.classList.remove('open');
      beep(450, 0.05);
    }

    const MACRO_GAP_COMBOS = [
      { id: 'whey_isolate', name: 'Whey Isolate Shake (1 Scoop)', cals: 120, p: 27, c: 2, f: 1 },
      { id: 'prawns_rice_cakes', name: 'King Prawns + 2 Rice Cakes', cals: 160, p: 28, c: 11, f: 1 },
      { id: 'protein_pudding', name: 'High-Protein Pudding Cup', cals: 150, p: 20, c: 12, f: 2 },
      { id: 'egg_whites_oats', name: 'Egg White Omelette + Oats', cals: 180, p: 26, c: 14, f: 2 },
      { id: 'cottage_berries', name: '0% Cottage Cheese + Berries', cals: 190, p: 24, c: 16, f: 3 },
      { id: 'casein_milk', name: 'Casein Shake + Skim Milk', cals: 230, p: 34, c: 18, f: 2 },
      { id: 'tuna_crackerbread', name: 'Tuna Chunks + 3 Crispbreads', cals: 240, p: 32, c: 19, f: 4 },
      { id: 'chicken_rice_cakes', name: 'Chicken Breast Slices + 2 Rice Cakes', cals: 250, p: 38, c: 20, f: 2 },
      { id: 'greek_yogurt_whey', name: '0% Greek Yogurt + Whey Isolate', cals: 280, p: 46, c: 18, f: 3 },
      { id: 'double_whey_oats', name: 'Double Whey Isolate + Overnight Oats', cals: 390, p: 54, c: 34, f: 4 }
    ];

    function _appendSnackAndSync(category, name, cals, p, c, f, itemId = null) {
      const cat = ['breakfast', 'lunch', 'dinner', 'snacks'].includes(category) ? category : 'snacks';
      if (!myNetDiaryData.meals) myNetDiaryData.meals = _createEmptyMndMeals();
      if (!myNetDiaryData.meals[cat]) {
        myNetDiaryData.meals[cat] = {
          name: cat === 'snacks' ? 'Snacks & Hydration' : (cat.charAt(0).toUpperCase() + cat.slice(1)),
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          calories: 0,
          protein: 0,
          carbs: 0,
          fat: 0,
          items: []
        };
      }
      if (!Array.isArray(myNetDiaryData.meals[cat].items)) {
        myNetDiaryData.meals[cat].items = [];
      }

      const nCals = Math.max(0, Math.round(Number(cals) || 0));
      const nP = Math.max(0, Math.round(Number(p) || 0));
      const nC = Math.max(0, Math.round(Number(c) || 0));
      const nF = Math.max(0, Math.round(Number(f) || 0));

      const entryId = `app_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const itemRecord = { id: entryId, name, cals: nCals, p: nP, c: nC, f: nF };
      if (itemId) itemRecord.combo_id = String(itemId);
      myNetDiaryData.meals[cat].items.push(itemRecord);
      myNetDiaryData.meals[cat].calories = (myNetDiaryData.meals[cat].calories || 0) + nCals;
      myNetDiaryData.meals[cat].protein = (myNetDiaryData.meals[cat].protein || 0) + nP;
      myNetDiaryData.meals[cat].carbs = (myNetDiaryData.meals[cat].carbs || 0) + nC;
      myNetDiaryData.meals[cat].fat = (myNetDiaryData.meals[cat].fat || 0) + nF;

      if (!myNetDiaryData.totals) myNetDiaryData.totals = _createEmptyMndTotals();
      myNetDiaryData.totals.calories = (myNetDiaryData.totals.calories || 0) + nCals;
      myNetDiaryData.totals.protein = (myNetDiaryData.totals.protein || 0) + nP;
      myNetDiaryData.totals.carbs = (myNetDiaryData.totals.carbs || 0) + nC;
      myNetDiaryData.totals.fat = (myNetDiaryData.totals.fat || 0) + nF;

      saveMndToLocalStorage();
      syncManualMndToBackend({
        totals: null,
        meals: null,
        meal_category: cat,
        logged_item: { id: entryId, name, cals: nCals, p: nP, c: nC, f: nF }
      });
      renderMyNetDiaryEngine();
    }

    function logMacroGapCombo(comboId) {
      const combo = MACRO_GAP_COMBOS.find((item) => item.id === comboId);
      if (!combo) return;
      _appendSnackAndSync('snacks', combo.name, combo.cals, combo.p, combo.c, combo.f, combo.id);
      if (typeof beep === 'function') beep(880, 0.12);
      if (typeof showToast === 'function') showToast(`✓ Logged ${combo.name} (${combo.cals} kcal • ${combo.p}g P)`);
    }
    if (typeof window !== 'undefined') {
      window.logMacroGapCombo = logMacroGapCombo;
    }

    // ==================== "CAN I EAT THIS?" MEAL CHECKER & REAL STAPLE CLOSE-OUT ====================
    let _lastCheckedMealState = null;

    function _getRealMndStaplesForChecker() {
      const freq = (typeof window !== 'undefined' && window.PULSE_ANALYTICS_SUMMARY && Array.isArray(window.PULSE_ANALYTICS_SUMMARY.frequent_mnd_foods))
        ? window.PULSE_ANALYTICS_SUMMARY.frequent_mnd_foods
        : [];
      const seen = new Set();
      const items = [];
      for (const f of freq) {
        if (!f || !f.name) continue;
        const key = String(f.name).trim().toLowerCase();
        if (!key || seen.has(key)) continue;
        const cals = Math.round(Number(f.cals || f.calories || 0));
        if (cals <= 20) continue;
        seen.add(key);
        items.push({
          name: String(f.name).trim(),
          cals,
          p: Math.round(Number(f.p ?? f.protein ?? 0)),
          c: Math.round(Number(f.c ?? f.carbs ?? 0)),
          f: Math.round(Number(f.f ?? f.fat ?? 0)),
          sugar: Number(f.sugar || 0),
          count: Number(f.count || 1)
        });
      }
      if (items.length === 0 && typeof myNetDiaryData !== 'undefined' && myNetDiaryData && myNetDiaryData.meals) {
        ['breakfast', 'lunch', 'dinner', 'snacks'].forEach((slot) => {
          const arr = (myNetDiaryData.meals[slot] && Array.isArray(myNetDiaryData.meals[slot].items)) ? myNetDiaryData.meals[slot].items : [];
          arr.forEach((it) => {
            if (!it || !it.name) return;
            const key = String(it.name).trim().toLowerCase();
            const cals = Math.round(Number(it.cals || 0));
            if (!key || seen.has(key) || cals <= 20) return;
            seen.add(key);
            items.push({
              name: String(it.name).trim(),
              cals,
              p: Math.round(Number(it.p || 0)),
              c: Math.round(Number(it.c || 0)),
              f: Math.round(Number(it.f || 0)),
              sugar: Number(it.sugar || 0),
              count: 1
            });
          });
        });
      }
      return items.slice(0, 8);
    }

    function evaluateCanIEatThisMeal(mealInput = {}) {
      const name = String(mealInput.name || 'Planned Meal').trim() || 'Planned Meal';
      const cals = Math.max(0, Math.round(Number(mealInput.calories ?? mealInput.cals) || 0));
      const p = Math.max(0, Math.round(Number(mealInput.protein ?? mealInput.p) || 0));
      const c = Math.max(0, Math.round(Number(mealInput.carbs ?? mealInput.c) || 0));
      const f = Math.max(0, Math.round(Number(mealInput.fat ?? mealInput.f) || 0));
      const sodiumMg = Math.max(0, Math.round(Number(mealInput.sodium_mg ?? mealInput.sodium) || 0));
      const isSalty = Boolean(mealInput.isSalty);

      const totalBudget = getCanonicalDailyCalorieTarget();
      const consumedCals = Number((typeof myNetDiaryData !== 'undefined' && myNetDiaryData?.totals?.calories) || 0);
      const consumedProt = Number((typeof myNetDiaryData !== 'undefined' && myNetDiaryData?.totals?.protein) || 0);
      const pTarget = Number((typeof myNetDiaryData !== 'undefined' && myNetDiaryData?.targets?.protein) || athleteProteinAnchor || 200);
      const protRemBefore = Math.max(0, pTarget - consumedProt);
      const afterCals = consumedCals + cals;
      const todayNet = Math.round(afterCals - totalBudget);

      const rolling = computeClientRollingFuelLedger(afterCals, totalBudget);
      const fitsToday = todayNet <= 50;
      const fits48h = Boolean(rolling.hasYesterday && rolling.net48h !== null && rolling.net48h <= 150);
      const fits7d = Boolean(rolling.days7d >= 3 && rolling.net7d <= 250);
      const fitsRolling = fits48h || fits7d;

      let level = 'red';
      let label = 'Over Budget';
      let summary = '';
      if (fitsToday) {
        level = 'green';
        label = 'Green Light';
        const leftAfter = Math.max(0, totalBudget - afterCals);
        summary = `Fits cleanly inside today's target (${leftAfter > 0 ? `${leftAfter.toLocaleString()} kcal runway left` : 'right on target'}).`;
      } else if (fitsRolling && todayNet <= 300) {
        level = 'green';
        label = 'Rolling Green Light';
        const rollPart = fits48h
          ? `48h net ${rolling.net48h > 0 ? '+' : ''}${rolling.net48h} kcal`
          : `7d net ${rolling.net7d > 0 ? '+' : ''}${rolling.net7d} kcal`;
        summary = `+${todayNet} kcal today, but your ${rollPart} stays cleanly on track.`;
      } else if (todayNet <= 300 || fitsRolling) {
        level = 'amber';
        label = 'Borderline • Trim Portion';
        summary = `Pushes today +${todayNet.toLocaleString()} kcal over target — a 2/3 portion keeps your deficit tighter.`;
      } else {
        level = 'red';
        label = 'Over Budget';
        summary = `Pushes today +${todayNet.toLocaleString()} kcal over target${rolling.hasYesterday && rolling.net48h !== null ? ` (48h net ${rolling.net48h > 0 ? '+' : ''}${rolling.net48h} kcal)` : ''}.`;
      }

      const starchyNameRx = /\b(pasta|ravioli|tortellini|noodle|pizza|lasagn|risotto|curry|takeaway|ramen|chinese|bread|bagel|wrap|chips|fries|burger)\b/i;
      const waterSpikeRisk = Boolean(c >= 55 || sodiumMg >= 800 || isSalty || starchyNameRx.test(name));
      const spikeDrivers = [];
      if (c >= 55) spikeDrivers.push(`${c}g carbs`);
      if (sodiumMg >= 800 || isSalty) spikeDrivers.push(sodiumMg >= 800 ? `${sodiumMg}mg sodium` : 'high-sodium/rich sauce');
      if (starchyNameRx.test(name) && !spikeDrivers.length) spikeDrivers.push('refined/starchy carbs');
      const spikeNote = waterSpikeRisk
        ? `Expect a temporary +0.5–1.2 kg water/glycogen bump on tomorrow's scale (${spikeDrivers.join(' + ')}) — flushes in 24–48h, not fat gain.`
        : '';

      let swapNote = '';
      if (protRemBefore >= 20 && p < 18 && cals >= 200) {
        swapNote = `You still have ${protRemBefore}g protein left — pair with Greek yogurt or whey, or swap half the portion for lean protein.`;
      } else if (level !== 'green' && c >= 45 && f >= 14) {
        swapNote = 'Higher carb + fat combo — swapping for oats/rice + lean protein or halving the portion keeps recovery cleaner.';
      }

      return {
        meal: { name, cals, p, c, f, sodium_mg: sodiumMg, isSalty },
        level,
        label,
        summary,
        todayNet,
        afterCals,
        totalBudget,
        rolling,
        waterSpikeRisk,
        spikeNote,
        swapNote
      };
    }

    function _renderMealCheckerVerdict(result) {
      const slot = typeof document !== 'undefined' ? document.getElementById('mealCheckerVerdictSlot') : null;
      if (!slot) return;
      if (!result) {
        slot.innerHTML = '';
        return;
      }
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const palette = result.level === 'green'
        ? { color: '#34d399', bg: 'rgba(16,185,129,0.12)', border: 'rgba(16,185,129,0.4)' }
        : (result.level === 'amber'
          ? { color: '#fbbf24', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.4)' }
          : { color: '#fca5a5', bg: 'rgba(239,68,68,0.12)', border: 'rgba(239,68,68,0.4)' });

      slot.innerHTML = `
<div style="margin-top:9px; padding:9px 10px; border-radius:9px; background:${palette.bg}; border:1px solid ${palette.border};">
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
<strong style="font-size:12px; color:${palette.color};">${esc(result.label)} • ${esc(result.meal.name)}</strong>
<span style="font-size:10.5px; font-weight:800; color:#fff; font-family:var(--font-mono);">${result.meal.cals} kcal • ${result.meal.p}P / ${result.meal.c}C / ${result.meal.f}F</span>
</div>
<div style="font-size:11.5px; color:#e2e8f0; margin-top:5px; line-height:1.4;">${esc(result.summary)}</div>
${result.spikeNote ? `<div style="margin-top:6px; padding:6px 8px; border-radius:6px; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.32); font-size:11px; color:#e0f2fe; line-height:1.35;"><strong style="color:#38bdf8;">💧 Scale Forecast:</strong> ${esc(result.spikeNote)}</div>` : ''}
${result.swapNote ? `<div style="margin-top:5px; font-size:11px; color:#fde68a; line-height:1.35;"><strong>💡 Tip:</strong> ${esc(result.swapNote)}</div>` : ''}
<button type="button" id="btnLogCheckedMeal" onclick="logCheckedMealToFuel()" style="margin-top:8px; width:100%; padding:7px 10px; border-radius:7px; border:none; background:var(--primary); color:#000; font-size:11.5px; font-weight:900; cursor:pointer;">+ Log This Meal (${result.meal.cals} kcal)</button>
</div>
      `;
    }

    function checkCanIEatThisMeal(overrideMeal = null) {
      const meal = overrideMeal || {
        name: (document.getElementById('mealCheckName')?.value || '').trim() || 'Planned Meal',
        calories: Number(document.getElementById('mealCheckCals')?.value || 0),
        protein: Number(document.getElementById('mealCheckProt')?.value || 0),
        carbs: Number(document.getElementById('mealCheckCarbs')?.value || 0),
        fat: Number(document.getElementById('mealCheckFat')?.value || 0),
        isSalty: Boolean(document.getElementById('mealCheckSalty')?.checked)
      };
      if (!meal.calories && !meal.cals) {
        if (typeof showToast === 'function') showToast('Enter calories (or tap a staple chip) to check a meal');
        return null;
      }
      const res = evaluateCanIEatThisMeal(meal);
      _lastCheckedMealState = res;
      _renderMealCheckerVerdict(res);
      return res;
    }

    function selectStapleForMealCheck(idx) {
      const staples = _getRealMndStaplesForChecker();
      const it = staples[Number(idx)];
      if (!it) return null;
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
      setVal('mealCheckName', it.name);
      setVal('mealCheckCals', it.cals);
      setVal('mealCheckProt', it.p);
      setVal('mealCheckCarbs', it.c);
      setVal('mealCheckFat', it.f);
      return checkCanIEatThisMeal({ name: it.name, calories: it.cals, protein: it.p, carbs: it.c, fat: it.f, isSalty: false });
    }

    function logCheckedMealToFuel() {
      if (!_lastCheckedMealState || !_lastCheckedMealState.meal) return false;
      const m = _lastCheckedMealState.meal;
      const mealItem = {
        name: m.name,
        cals: m.cals,
        p: m.p,
        c: m.c,
        f: m.f,
        fiber: 0,
        sugar: 0,
        source: 'app_meal_checker'
      };
      if (typeof myNetDiaryData !== 'undefined' && myNetDiaryData && myNetDiaryData.meals && myNetDiaryData.meals.snacks) {
        myNetDiaryData.meals.snacks.items.push(mealItem);
        myNetDiaryData.meals.snacks.cals = (myNetDiaryData.meals.snacks.cals || 0) + m.cals;
        myNetDiaryData.meals.snacks.p = (myNetDiaryData.meals.snacks.p || 0) + m.p;
        myNetDiaryData.meals.snacks.c = (myNetDiaryData.meals.snacks.c || 0) + m.c;
        myNetDiaryData.meals.snacks.f = (myNetDiaryData.meals.snacks.f || 0) + m.f;
        myNetDiaryData.totals.calories = (myNetDiaryData.totals.calories || 0) + m.cals;
        myNetDiaryData.totals.protein = (myNetDiaryData.totals.protein || 0) + m.p;
        myNetDiaryData.totals.carbs = (myNetDiaryData.totals.carbs || 0) + m.c;
        myNetDiaryData.totals.fat = (myNetDiaryData.totals.fat || 0) + m.f;
        if (typeof persistMndToLocalStorage === 'function') persistMndToLocalStorage();
        if (typeof _syncMndManualToBackend === 'function') {
          _syncMndManualToBackend('snacks', mealItem);
        }
        renderMyNetDiaryEngine();
        if (typeof showToast === 'function') showToast(`✓ Logged ${m.name} (+${m.cals} kcal)`);
        if (typeof beep === 'function') beep(820, 0.08);
        return true;
      }
      return false;
    }

    function renderFuelMealCheckerCard() {
      const card = typeof document !== 'undefined' ? document.getElementById('fuelMealCheckerCard') : null;
      if (!card) return;
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const totalBudget = getCanonicalDailyCalorieTarget();
      const consumedCals = Number((typeof myNetDiaryData !== 'undefined' && myNetDiaryData?.totals?.calories) || 0);
      const remCals = Math.round(totalBudget - consumedCals);
      const staples = _getRealMndStaplesForChecker();

      // Preserve any in-progress typed values across re-renders
      const prevName = document.getElementById('mealCheckName')?.value ?? (_lastCheckedMealState?.meal?.name || '');
      const prevCals = document.getElementById('mealCheckCals')?.value ?? (_lastCheckedMealState?.meal?.cals || '');
      const prevProt = document.getElementById('mealCheckProt')?.value ?? (_lastCheckedMealState?.meal?.p || '');
      const prevCarbs = document.getElementById('mealCheckCarbs')?.value ?? (_lastCheckedMealState?.meal?.c || '');
      const prevFat = document.getElementById('mealCheckFat')?.value ?? (_lastCheckedMealState?.meal?.f || '');
      const prevSalty = Boolean(document.getElementById('mealCheckSalty')?.checked ?? _lastCheckedMealState?.meal?.isSalty);

      const stapleChipsHtml = staples.length > 0
        ? `<div style="margin-top:8px;">
<div style="font-size:10px; font-weight:800; color:var(--text-muted); text-transform:uppercase; margin-bottom:4px;">★ Your MyNetDiary Staples (1-Tap Test):</div>
<div style="display:flex; flex-wrap:wrap; gap:5px;">
${staples.slice(0, 6).map((st, idx) => `<button type="button" onclick="selectStapleForMealCheck(${idx})" style="padding:4px 8px; border-radius:6px; border:1px solid rgba(0,229,255,0.28); background:rgba(0,229,255,0.08); color:#e0f2fe; font-size:10.5px; font-weight:700; cursor:pointer;">${esc(st.name.slice(0, 26))} (${st.cals})</button>`).join('')}
</div>
</div>`
        : '';

      const runwayBadge = remCals >= 0
        ? `${remCals.toLocaleString()} kcal left`
        : `+${Math.abs(remCals).toLocaleString()} over`;

      const applyHtml = () => {
        card.innerHTML = `
<details class="card" data-details-key="fuel_meal_checker" style="padding:11px 13px; border:1px solid rgba(0,229,255,0.26); background:var(--surface-card, #14161e); border-radius:12px;">
<summary style="list-style:none; cursor:pointer; display:flex; justify-content:space-between; align-items:center; gap:8px;">
<strong style="font-size:12px; color:#fff;">🍽️ "Can I Eat This?" Meal Check</strong>
<span style="font-size:10.5px; font-weight:800; color:${remCals >= 0 ? 'var(--primary)' : 'var(--amber)'}; font-family:var(--font-mono);">${esc(runwayBadge)} ▾</span>
</summary>
<div style="margin-top:8px; padding-top:8px; border-top:1px solid rgba(255,255,255,0.07);">
<div style="font-size:11px; color:var(--text-secondary); line-height:1.4;">Check if a meal fits today &amp; your 48h/7d deficit — plus forecast any temporary overnight water bump.</div>
${stapleChipsHtml}
<div style="display:grid; grid-template-columns:1fr; gap:6px; margin-top:8px;">
<input id="mealCheckName" type="text" placeholder="Food name (e.g. Spinach &amp; Ricotta Pasta)" value="${esc(prevName)}" style="width:100%; padding:7px 9px; border-radius:7px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:12px; box-sizing:border-box;" />
<div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:5px;">
<input id="mealCheckCals" type="number" min="0" placeholder="kcal" value="${esc(prevCals)}" style="width:100%; padding:6px; border-radius:6px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:11.5px; box-sizing:border-box;" />
<input id="mealCheckProt" type="number" min="0" placeholder="P (g)" value="${esc(prevProt)}" style="width:100%; padding:6px; border-radius:6px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:11.5px; box-sizing:border-box;" />
<input id="mealCheckCarbs" type="number" min="0" placeholder="C (g)" value="${esc(prevCarbs)}" style="width:100%; padding:6px; border-radius:6px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:11.5px; box-sizing:border-box;" />
<input id="mealCheckFat" type="number" min="0" placeholder="F (g)" value="${esc(prevFat)}" style="width:100%; padding:6px; border-radius:6px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:11.5px; box-sizing:border-box;" />
</div>
<div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
<label style="display:inline-flex; align-items:center; gap:5px; font-size:11px; color:var(--text-secondary); cursor:pointer;">
<input id="mealCheckSalty" type="checkbox" ${prevSalty ? 'checked' : ''} /> Salty / restaurant meal
</label>
<button type="button" id="btnCheckCanIEat" onclick="checkCanIEatThisMeal()" style="padding:7px 14px; border-radius:7px; border:none; background:var(--primary); color:#000; font-size:11.5px; font-weight:900; cursor:pointer;">Check Meal</button>
</div>
</div>
<div id="mealCheckerVerdictSlot"></div>
</div>
</details>
        `;
      };
      if (typeof _withPreservedDetails === 'function') {
        _withPreservedDetails(applyHtml);
      } else {
        applyHtml();
      }
      if (_lastCheckedMealState) {
        _renderMealCheckerVerdict(_lastCheckedMealState);
      }
    }

    function renderMacroGapCloser(totalBudget, cals, pTarget, prot) {
      const card = document.getElementById('macroGapCloserCard');
      if (!card) return;
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const escAttr = (typeof escapeAttr === 'function') ? escapeAttr : esc;

      const remCals = Math.round((Number(totalBudget) || 0) - (Number(cals) || 0));
      const remProt = Math.round((Number(pTarget) || 0) - (Number(prot) || 0));

      if (remProt <= 0) {
        card.innerHTML = `
<div class="card" style="padding:12px 14px; border-color:rgba(16,185,129,0.4);">
<div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
<strong style="font-size:12px; color:var(--success); text-transform:uppercase; letter-spacing:0.05em;">Evening Macro & Protein Gap Closer</strong>
<span style="font-size:11px; font-weight:800; color:var(--success);">Target Met</span>
</div>
<div style="font-size:12px; color:var(--text-secondary); margin-top:6px;">
              Protein target met — prioritize hydration/fiber.
</div>
</div>`;
        return;
      }

      let picks = [];
      let modeHint = `${remProt}g P left • ${remCals > 0 ? remCals + ' kcal runway' : '+' + Math.abs(remCals) + ' kcal over budget'}`;
      if (remCals <= 0) {
        picks = MACRO_GAP_COMBOS
          .filter((item) => item.cals < 200)
          .slice()
          .sort((a, b) => (a.cals - b.cals) || (b.p - a.p))
          .slice(0, 3);
      } else {
        const withinBudget = MACRO_GAP_COMBOS.filter((item) => item.cals <= (remCals + 60));
        const pool = withinBudget.length > 0 ? withinBudget : MACRO_GAP_COMBOS.slice();
        picks = pool
          .slice()
          .sort((a, b) => {
            const effA = Math.min(a.p, remProt) / Math.max(1, a.cals);
            const effB = Math.min(b.p, remProt) / Math.max(1, b.cals);
            if (Math.abs(effB - effA) > 1e-6) return effB - effA;
            return b.p - a.p;
          })
          .slice(0, 3);
        if (withinBudget.length === 0) {
          const minPickCals = picks[0] ? Number(picks[0].cals) || 0 : 0;
          const overBy = Math.max(1, minPickCals - remCals);
          modeHint = `${remProt}g P left • +${overBy} kcal over budget`;
        }
      }

      const rowsHtml = picks.map((item) => `
<div class="gap-closer-row" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px; background:var(--surface-elevated); border:1px solid var(--border); border-radius:8px; margin-top:6px;">
<div style="min-width:0; flex:1;">
<div style="font-size:12.5px; font-weight:700; color:#fff;">${esc(item.name)}</div>
<div style="font-size:11px; color:var(--text-muted); font-family:var(--font-mono); margin-top:2px;">
              ${item.cals} kcal • <strong style="color:var(--success);">${item.p}g P</strong> • ${item.c}g C • ${item.f}g F
</div>
</div>
<button type="button" class="btn-gap-log" data-combo-id="${escAttr(item.id)}" onclick="logMacroGapCombo(this.dataset.comboId)" style="min-height:44px; min-width:64px; padding:0 12px; border-radius:8px; background:var(--primary); color:#000; font-weight:900; font-size:12px; border:none; cursor:pointer;">+ Log</button>
</div>
      `).join('');

      card.innerHTML = `
<div class="card" style="padding:12px 14px;">
<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
<strong style="font-size:12px; color:var(--primary); text-transform:uppercase; letter-spacing:0.05em;">Evening Macro Gap Closer</strong>
<span style="font-size:11px; color:var(--text-muted); font-family:var(--font-mono);">${esc(modeHint)}</span>
</div>
          ${rowsHtml}
</div>`;
    }

    const MND_LOCAL_FREQ_KEY = 'pulse_mnd_recent_foods';
    let _lastCloseoutFoodPicks = [];

    function _captureLocalMndFoods(mealsObj) {
      if (!mealsObj || typeof mealsObj !== 'object') return;
      try {
        const raw = localStorage.getItem(MND_LOCAL_FREQ_KEY);
        const curArr = raw ? (JSON.parse(raw) || []) : [];
        const byKey = new Map();
        if (Array.isArray(curArr)) {
          curArr.forEach(it => {
            if (it && it.key) byKey.set(it.key, it);
          });
        }
        ['breakfast', 'lunch', 'dinner', 'snacks'].forEach(cat => {
          const items = (mealsObj[cat] && Array.isArray(mealsObj[cat].items)) ? mealsObj[cat].items : [];
          items.forEach(it => {
            if (!it || !it.name) return;
            const nameStr = String(it.name).trim();
            const normKey = nameStr.toLowerCase().replace(/\s+/g, ' ');
            const cals = Math.round(Number(it.cals || 0));
            const p = Math.round(Number(it.p || 0));
            const c = Math.round(Number(it.c || 0));
            const f = Math.round(Number(it.f || 0));
            const sugar = Math.round((Number(it.sugar || 0)) * 10) / 10;
            if (cals <= 0 && p <= 0) return;
            const prev = byKey.get(normKey);
            byKey.set(normKey, {
              key: normKey,
              name: nameStr.slice(0, 100),
              cals,
              p,
              c,
              f,
              sugar,
              count: prev ? Math.max(1, Number(prev.count || 1)) : 1
            });
          });
        });
        localStorage.setItem(MND_LOCAL_FREQ_KEY, JSON.stringify(Array.from(byKey.values()).slice(0, 40)));
      } catch (e) {}
    }

    function getPersonalFrequentMndFoods() {
      const merged = new Map();
      const pushFood = (it) => {
        if (!it || !it.name) return;
        const nameStr = String(it.name).trim();
        const key = (it.key || nameStr.toLowerCase().replace(/\s+/g, ' '));
        const cals = Math.round(Number(it.cals || 0));
        const p = Math.round(Number(it.p || 0));
        if (cals <= 0 && p <= 0) return;
        const prev = merged.get(key);
        const nextCount = Number(it.count || 1);
        if (!prev || nextCount >= (prev.count || 0)) {
          merged.set(key, {
            key,
            name: nameStr,
            cals,
            p,
            c: Math.round(Number(it.c || 0)),
            f: Math.round(Number(it.f || 0)),
            sugar: Number(it.sugar || 0) || 0,
            count: Math.max(nextCount, prev ? (prev.count || 1) : 1)
          });
        }
      };

      const cloudFreq = (typeof window !== 'undefined' && window.PULSE_ANALYTICS_SUMMARY && Array.isArray(window.PULSE_ANALYTICS_SUMMARY.frequent_mnd_foods))
        ? window.PULSE_ANALYTICS_SUMMARY.frequent_mnd_foods
        : [];
      cloudFreq.forEach(pushFood);

      try {
        const raw = localStorage.getItem(MND_LOCAL_FREQ_KEY);
        const localArr = raw ? JSON.parse(raw) : [];
        if (Array.isArray(localArr)) localArr.forEach(pushFood);
      } catch (e) {}

      const liveMeals = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.mnd_meals)
        ? window.BAKED_LIVE_STATE.mnd_meals
        : null;
      if (liveMeals && typeof liveMeals === 'object') {
        ['breakfast', 'lunch', 'dinner', 'snacks'].forEach(cat => {
          const items = (liveMeals[cat] && Array.isArray(liveMeals[cat].items)) ? liveMeals[cat].items : [];
          items.forEach(pushFood);
        });
      }

      return Array.from(merged.values()).sort((a, b) => (b.count - a.count) || (b.p - a.p));
    }
    if (typeof window !== 'undefined') window.getPersonalFrequentMndFoods = getPersonalFrequentMndFoods;

    function logPersonalCloseoutFood(idx) {
      const item = _lastCloseoutFoodPicks[Number(idx)];
      if (!item) return;
      _appendSnackAndSync('snacks', item.name, item.cals, item.p, item.c, item.f);
      if (typeof showToast === 'function') showToast(`✓ Logged "${item.name}" (+${item.p}g P, ${item.cals} kcal)`);
      if (typeof beep === 'function') beep(780, 0.08);
    }
    if (typeof window !== 'undefined') window.logPersonalCloseoutFood = logPersonalCloseoutFood;

    function renderEveningMndCloseoutCard(totalBudget, cals, pTarget, prot, sugarToday = 0, opts = {}) {
      const card = document.getElementById('eveningMndCloseoutCard');
      if (!card) return;
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));

      const remCals = Math.round((Number(totalBudget) || 0) - (Number(cals) || 0));
      const remProt = Math.max(0, Math.round((Number(pTarget) || 0) - (Number(prot) || 0)));
      const sugarVal = Math.round(Number(sugarToday || 0) * 10) / 10;

      let ukHour = 12;
      try {
        ukHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: 'numeric', hour12: false }).format(new Date()));
      } catch (e) {}

      const forceShow = Boolean(opts && opts.forceShow);
      if (!forceShow && ukHour < 17 && remCals > 900) {
        card.innerHTML = '';
        return;
      }

      const personalPool = getPersonalFrequentMndFoods().filter(f => f.p >= 8 && f.cals > 0 && f.cals <= Math.max(250, remCals + 80));
      const rankedPersonal = personalPool
        .slice()
        .sort((a, b) => {
          const scoreA = (a.p / Math.max(1, a.cals)) * 100 - (a.sugar * 0.6) + Math.min(8, a.count) * 0.8;
          const scoreB = (b.p / Math.max(1, b.cals)) * 100 - (b.sugar * 0.6) + Math.min(8, b.count) * 0.8;
          return scoreB - scoreA;
        })
        .slice(0, 3);

      const isUsingPersonal = rankedPersonal.length > 0;
      const picks = isUsingPersonal
        ? rankedPersonal
        : MACRO_GAP_COMBOS.filter(it => it.cals <= Math.max(250, remCals + 60)).slice(0, 3).map(it => ({
            name: it.name, cals: it.cals, p: it.p, c: it.c, f: it.f, sugar: 2, count: 0
          }));
      _lastCloseoutFoodPicks = picks;

      const sugarTone = sugarVal > 75 ? '#fbbf24' : (sugarVal > 55 ? 'var(--cyan)' : '#34d399');
      const sugarStatus = sugarVal > 75
        ? `🍬 Today Sugar: ${sugarVal}g — keep final snack zero-added-sugar`
        : `🍬 Today Sugar: ${sugarVal}g`;

      card.innerHTML = `
<div class="card" style="padding:12px 14px; border-color:rgba(139,92,246,0.32); background:rgba(15,23,42,0.85);">
<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
<strong style="font-size:12px; color:#c4b5fd; text-transform:uppercase; letter-spacing:0.05em;">🌙 Personal Evening Close-Out</strong>
<span style="font-size:10.5px; font-weight:800; color:${remCals >= 0 ? 'var(--cyan)' : '#fbbf24'}; font-family:var(--font-mono);">${remCals >= 0 ? `${remCals} kcal left` : `+${Math.abs(remCals)} over`} • ${remProt}g P left</span>
</div>
<div style="font-size:11px; color:${sugarTone}; font-weight:700; margin-top:4px;">${esc(sugarStatus)}${isUsingPersonal ? ' • Pulled from your MND favorites' : ''}</div>
${picks.map((it, idx) => `
<div class="personal-closeout-row" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 9px; background:var(--surface-elevated); border:1px solid var(--border); border-radius:8px; margin-top:6px;">
<div style="min-width:0; flex:1;">
<div style="font-size:12px; font-weight:700; color:#fff;">${esc(it.name)}${it.count > 1 ? ` <span style="font-size:10px; color:var(--text-muted);">(${it.count}× logged)</span>` : ''}</div>
<div style="font-size:10.5px; color:var(--text-muted); font-family:var(--font-mono); margin-top:2px;">${it.cals} kcal • <strong style="color:var(--success);">${it.p}g P</strong> • ${it.c}g C • ${it.f}g F</div>
</div>
<button type="button" onclick="logPersonalCloseoutFood(${idx})" style="min-height:36px; min-width:58px; padding:0 10px; border-radius:7px; background:rgba(139,92,246,0.28); border:1px solid rgba(139,92,246,0.55); color:#fff; font-weight:800; font-size:11.5px; cursor:pointer;">+ Log</button>
</div>
`).join('')}
</div>`;
    }
    if (typeof window !== 'undefined') window.renderEveningMndCloseoutCard = renderEveningMndCloseoutCard;

    function computeClientAdherence14d(summaryOpt = null) {
      const cloud = (summaryOpt && summaryOpt.adherence_14d)
        || (typeof window !== 'undefined' && window.PULSE_ANALYTICS_SUMMARY && window.PULSE_ANALYTICS_SUMMARY.adherence_14d)
        || null;
      if (cloud && Array.isArray(cloud.days) && cloud.days.length > 0) {
        return cloud;
      }
      const pTarget = (myNetDiaryData && myNetDiaryData.targets && Number(myNetDiaryData.targets.protein)) || 195;
      const calTarget = (typeof getCanonicalDailyCalorieTarget === 'function' ? getCanonicalDailyCalorieTarget() : 2200) || 2200;
      const pFloor = Math.max(150, Math.round(pTarget - 15));
      const calCeil = Math.round(calTarget + 150);

      const nutrByDate = new Map();
      const histArr = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && Array.isArray(window.BAKED_LIVE_STATE.mnd_history))
        ? window.BAKED_LIVE_STATE.mnd_history
        : [];
      histArr.forEach((h) => {
        if (h && h.date) {
          nutrByDate.set(String(h.date).slice(0, 10), {
            cals: Number(h.calories || 0),
            protein: Number(h.protein || 0),
            sugar: Number(h.sugar || 0)
          });
        }
      });
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      const liveTot = (typeof myNetDiaryData !== 'undefined' && myNetDiaryData && myNetDiaryData.totals) ? myNetDiaryData.totals : {};
      if ((Number(liveTot.calories) || 0) > 0 || (Number(liveTot.protein) || 0) > 0) {
        nutrByDate.set(todayIso, {
          cals: Number(liveTot.calories || 0),
          protein: Number(liveTot.protein || 0),
          sugar: Number(liveTot.sugar_g ?? liveTot.sugar ?? 0) || 0
        });
      }

      const trainedDates = new Set();
      const shArr = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && Array.isArray(window.BAKED_LIVE_STATE.session_history))
        ? window.BAKED_LIVE_STATE.session_history
        : [];
      shArr.forEach((s) => {
        if (s && s.date && Number(s.setsLogged || 0) > 0) trainedDates.add(String(s.date).slice(0, 10));
      });
      const actArr = (typeof recentActivitiesData !== 'undefined' && Array.isArray(recentActivitiesData)) ? recentActivitiesData : [];
      actArr.forEach((a) => {
        const dStr = String(a?.rawDate || a?.date || '').slice(0, 10);
        if (dStr) trainedDates.add(dStr);
      });

      const days = [];
      let pHits = 0;
      let cHits = 0;
      let sHits = 0;
      let tHits = 0;
      let loggedDays = 0;
      const nowMs = Date.now();
      for (let off = 13; off >= 0; off--) {
        const d = new Date(nowMs - off * 86400 * 1000);
        const dIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr(d) : d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
        const nr = nutrByDate.get(dIso) || { cals: 0, protein: 0, sugar: 0 };
        const hasFood = nr.cals > 0 || nr.protein > 0;
        if (hasFood) loggedDays++;
        const protein_hit = Boolean(hasFood && nr.protein >= pFloor);
        const cal_hit = Boolean(hasFood && nr.cals >= 1200 && nr.cals <= calCeil);
        const sugar_ok = Boolean(nr.cals > 0 && nr.sugar <= 45);
        const trained = trainedDates.has(dIso);
        if (protein_hit) pHits++;
        if (cal_hit) cHits++;
        if (sugar_ok) sHits++;
        if (trained) tHits++;
        days.push({
          date: dIso,
          label,
          protein_hit,
          cal_hit,
          sugar_ok,
          trained,
          cals: Math.round(nr.cals),
          protein: Math.round(nr.protein * 10) / 10,
          sugar: Math.round(nr.sugar * 10) / 10
        });
      }
      return {
        protein_hits_14d: pHits,
        cal_hits_14d: cHits,
        sugar_ok_14d: sHits,
        trained_days_14d: tHits,
        logged_days_14d: loggedDays,
        protein_floor_g: pFloor,
        cal_ceil: calCeil,
        days
      };
    }

    function renderRecompAdherenceStrip(summaryOpt = null) {
      const card = typeof document !== 'undefined' ? document.getElementById('recompAdherenceStripCard') : null;
      if (!card) return;
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const data = computeClientAdherence14d(summaryOpt);
      const days = Array.isArray(data.days) ? data.days : [];
      if (days.length === 0) {
        card.innerHTML = '';
        return;
      }
      const denom = Math.max(1, Number(data.logged_days_14d || 0));
      card.innerHTML = `
<div class="card" style="padding:11px 13px; border-color:rgba(16,185,129,0.28); background:rgba(15,23,42,0.82); margin-top:8px;">
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
<strong style="font-size:11.5px; color:#fff; text-transform:uppercase; letter-spacing:0.05em;">📅 14-Day Recomp Adherence Strip</strong>
<span style="font-size:10.5px; font-weight:800; color:var(--cyan); font-family:var(--font-mono);">${data.protein_hits_14d}/${denom}d P • ${data.cal_hits_14d}/${denom}d Cal • ${data.trained_days_14d}d Trained</span>
</div>
<div style="display:grid; grid-template-columns:repeat(14, minmax(0, 1fr)); gap:3px; margin-top:8px;">
${days.map(d => {
  const hasAny = d.cals > 0 || d.protein > 0 || d.trained;
  const fullHit = d.protein_hit && d.cal_hit && d.sugar_ok;
  const partialHit = d.protein_hit || d.cal_hit || d.trained;
  const bg = fullHit
    ? 'rgba(16,185,129,0.34)'
    : (partialHit ? 'rgba(0,229,255,0.22)' : (hasAny ? 'rgba(245,158,11,0.22)' : 'rgba(255,255,255,0.05)'));
  const bdr = fullHit
    ? '#10b981'
    : (partialHit ? 'rgba(0,229,255,0.5)' : (hasAny ? 'rgba(245,158,11,0.45)' : 'rgba(255,255,255,0.08)'));
  const dayNum = String(d.date || '').slice(-2);
  const titleTxt = `${d.label}: ${d.cals} kcal, ${d.protein}g P, ${d.sugar}g sugar${d.trained ? ', Trained' : ''}`;
  return `<div title="${esc(titleTxt)}" style="padding:4px 1px; border-radius:5px; text-align:center; background:${bg}; border:1px solid ${bdr};">
<div style="font-size:9px; font-weight:800; color:#fff; font-family:var(--font-mono);">${esc(dayNum)}</div>
<div style="font-size:8px; color:${d.protein_hit ? '#34d399' : 'var(--text-muted)'};">${d.trained ? '●' : (d.protein_hit ? '✓' : '·')}</div>
</div>`;
}).join('')}
</div>
<div style="margin-top:6px; font-size:10px; color:var(--text-muted); display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap;">
<span>P ≥ ${data.protein_floor_g || 180}g • Cal ≤ ${data.cal_ceil || 2350} • Sugar ≤ 45g</span>
<span>● Trained • Green = Full Target Hit</span>
</div>
</div>`;
    }
    if (typeof window !== 'undefined') {
      window.computeClientAdherence14d = computeClientAdherence14d;
      window.renderRecompAdherenceStrip = renderRecompAdherenceStrip;
    }

    function submitMndMealItem() {
      const cat = document.getElementById('mndMealCategory')?.value || 'snacks';
      const name = document.getElementById('mndItemName')?.value.trim();
      const cals = parseInt(document.getElementById('mndItemCals')?.value) || 0;
      const prot = parseInt(document.getElementById('mndItemProtein')?.value) || 0;
      const carbs = parseInt(document.getElementById('mndItemCarbs')?.value) || 0;
      const fat = parseInt(document.getElementById('mndItemFat')?.value) || 0;

      if (!name) {
        showToast('Please enter food description');
        return;
      }

      _appendSnackAndSync(cat, name, cals, prot, carbs, fat);
      closeMndLogModal();

      beep(880, 0.15);
      speak(`Logged ${name} to ${cat}. ${prot} grams of protein recorded.`);
      showToast(`✓ Logged ${name} to ${cat.toUpperCase()}`);
    }

    function deleteMndMealItem(mealKey, itemIdx) {
      const meal = myNetDiaryData.meals && myNetDiaryData.meals[mealKey];
      if (!meal || !meal.items || !meal.items[itemIdx]) return;

      const item = meal.items[itemIdx];
      const rmCals = Number(item.cals) || 0;
      const rmP = Number(item.p) || 0;
      const rmC = Number(item.c) || 0;
      const rmF = Number(item.f) || 0;

      meal.calories = Math.max(0, (Number(meal.calories) || 0) - rmCals);
      meal.protein = Math.max(0, (Number(meal.protein) || 0) - rmP);
      meal.carbs = Math.max(0, (Number(meal.carbs) || 0) - rmC);
      meal.fat = Math.max(0, (Number(meal.fat) || 0) - rmF);

      myNetDiaryData.totals.calories = Math.max(0, (Number(myNetDiaryData.totals.calories) || 0) - rmCals);
      myNetDiaryData.totals.protein = Math.max(0, (Number(myNetDiaryData.totals.protein) || 0) - rmP);
      myNetDiaryData.totals.carbs = Math.max(0, (Number(myNetDiaryData.totals.carbs) || 0) - rmC);
      myNetDiaryData.totals.fat = Math.max(0, (Number(myNetDiaryData.totals.fat) || 0) - rmF);

      meal.items.splice(itemIdx, 1);

      saveMndToLocalStorage();
      syncManualMndToBackend({
        totals: null,
        meals: null,
        meal_category: mealKey,
        remove_item: {
          id: item.id || null,
          meal_category: mealKey,
          name: item.name || '',
          cals: rmCals,
          p: rmP,
          c: rmC,
          f: rmF
        }
      });
      renderMyNetDiaryEngine();

      beep(500, 0.05);
      showToast(`Removed ${item.name}`);
    }

    // ==================== PERSISTENCE & LOCALSTORAGE ====================
    function saveMndToLocalStorage() {
      try {
        const todayStr = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().split('T')[0];
        if (myNetDiaryData && typeof myNetDiaryData === 'object') {
          myNetDiaryData.date = todayStr;
        }
        localStorage.setItem('pulse_mnd_data', JSON.stringify(myNetDiaryData));
      } catch(e) {}
    }

    function restoreMndFromLocalStorage() {
      try {
        const CURRENT_MND_VERSION = "v5.38_dated_clean";
        const todayStr = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().split('T')[0];
        if (localStorage.getItem('pulse_mnd_version') !== CURRENT_MND_VERSION) {
          localStorage.removeItem('pulse_mnd_data');
          localStorage.setItem('pulse_mnd_version', CURRENT_MND_VERSION);
          myNetDiaryData.date = todayStr;
          saveMndToLocalStorage();
          return;
        }
        const raw = localStorage.getItem('pulse_mnd_data');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.totals && parsed.meals) {
            if (parsed.date !== todayStr) {
              myNetDiaryData.date = todayStr;
              myNetDiaryData.totals = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sodium: 0, water: 0.0 };
              myNetDiaryData.meals = {
                breakfast: { name: "Breakfast", time: "", calories: 0, protein: 0, carbs: 0, fat: 0, items: [] },
                lunch: { name: "Lunch", time: "", calories: 0, protein: 0, carbs: 0, fat: 0, items: [] },
                dinner: { name: "Dinner", time: "", calories: 0, protein: 0, carbs: 0, fat: 0, items: [] },
                snacks: { name: "Snacks & Hydration", time: "", calories: 0, protein: 0, carbs: 0, fat: 0, items: [] }
              };
              if (parsed.targets && typeof parsed.targets === 'object') {
                myNetDiaryData.targets = parsed.targets;
              }
              if (parsed.history && Array.isArray(parsed.history.days) && parsed.history.days.length > 0) {
                myNetDiaryData.history = parsed.history;
              } else if (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.mnd_history) {
                myNetDiaryData.history = window.BAKED_LIVE_STATE.mnd_history;
              }
              saveMndToLocalStorage();
              return;
            }
            myNetDiaryData = parsed;
            if (!myNetDiaryData.history || !Array.isArray(myNetDiaryData.history.days) || myNetDiaryData.history.days.length === 0) {
              myNetDiaryData.history = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.mnd_history)
                ? window.BAKED_LIVE_STATE.mnd_history
                : DEFAULT_MND_10D_HISTORY;
            }
          }
        }
      } catch(e) {}
    }

    async function quickAddHydration(amountMl = 500) {
      if (!myNetDiaryData.totals) {
        myNetDiaryData.totals = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sodium: 0, water: 0.0 };
      }
      myNetDiaryData.totals.water = Number(((myNetDiaryData.totals.water || 0) + (amountMl / 1000)).toFixed(2));

      const elMndWater = document.getElementById('mndWaterVal');
      if (elMndWater) elMndWater.innerText = `${myNetDiaryData.totals.water}L`;

      const elMicroWater = document.getElementById('fuelMicroWaterVal');
      if (elMicroWater) elMicroWater.innerText = `${Number(myNetDiaryData.totals.water || 0).toFixed(1)}L`;

      saveMndToLocalStorage();
      renderMyNetDiaryEngine();

      const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
      const eventId = (typeof _makeQueueItemId === 'function') ? _makeQueueItemId() : `${Date.now()}`;
      const payload = {
        amount_ml: amountMl,
        client_event_id: eventId,
        client_date: (typeof getLocalDateStr === 'function' ? getLocalDateStr() : undefined)
      };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite('/api/hydration/add', payload, 'POST');
        showToast(`Saved +${amountMl}ml locally — queued for cloud sync`);
        return;
      }
      let syncedOk = false;
      try {
        const res = await fetcher('/api/hydration/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res && res.ok) {
          syncedOk = true;
        } else {
          const shouldQueue = (typeof _shouldQueueOfflineResponse === 'function')
            ? _shouldQueueOfflineResponse(res)
            : (!res || res.status >= 500 || res.status === 0);
          if (shouldQueue && typeof enqueueOfflineWrite === 'function') {
            enqueueOfflineWrite('/api/hydration/add', payload, 'POST');
          }
        }
      } catch(e) {
        console.warn('Hydration offline log sync notice:', e);
        if (typeof enqueueOfflineWrite === 'function') {
          enqueueOfflineWrite('/api/hydration/add', payload, 'POST');
        }
      }

      if (syncedOk) {
        showToast(`✓ +${amountMl}ml Hydration Logged`);
      } else {
        showToast(`Saved +${amountMl}ml locally — queued for cloud sync`);
      }
    }

    // ==================== FUEL TAB CONTROLS & QUICK LOG MODAL ====================

    function openQuickLogModal() {
      const modal = document.getElementById('quickLogModal');
      if (modal) modal.classList.add('open');
      const desc = document.getElementById('quickLogDesc');
      const cals = document.getElementById('quickLogCals');
      const prot = document.getElementById('quickLogProtein');
      if (desc) desc.value = '';
      if (cals) cals.value = '';
      if (prot) prot.value = '';
    }

    function closeQuickLogModal() {
      const modal = document.getElementById('quickLogModal');
      if (modal) modal.classList.remove('open');
    }

    function addQuickLogPresets(cals, prot) {
      const desc = document.getElementById('quickLogDesc');
      const calsEl = document.getElementById('quickLogCals');
      const protEl = document.getElementById('quickLogProtein');
      if (desc && !desc.value.trim()) {
        desc.value = 'Quick Protein Intake';
      }
      if (calsEl) calsEl.value = cals;
      if (protEl) protEl.value = prot;
    }

    function submitQuickLog() {
      const descEl = document.getElementById('quickLogDesc');
      const calsEl = document.getElementById('quickLogCals');
      const protEl = document.getElementById('quickLogProtein');

      const desc = (descEl && descEl.value.trim()) || 'Quick Intake';
      const cals = parseInt(calsEl && calsEl.value) || 0;
      const prot = parseInt(protEl && protEl.value) || 0;

      if (cals <= 0 && prot <= 0) return;

      const remCals = Math.max(0, cals - prot * 4);
      const carbs = Math.max(0, Math.round((remCals * 0.65) / 4));
      const fat = Math.max(0, Math.round((remCals * 0.35) / 9));

      _appendSnackAndSync('snacks', desc, cals, prot, carbs, fat);
      closeQuickLogModal();

      if (typeof showToast === 'function') {
        showToast(`✓ Quick logged ${cals} kcal • ${prot}g P`);
      }
    }

    function selectDietStrategy(key, opts = {}) {
      activeDietStrategy = key;
      const strategyMap = {
        'balanced': ['btnDietBalanced', 'panelDietBalanced'],
        'lowcarb': ['btnDietLowCarb', 'panelDietLowCarb'],
        'carbcycle': ['btnDietCarbCycle', 'panelDietCarbCycle'],
        'fasting': ['btnDietFasting', 'panelDietFasting'],
        'custom': ['btnDietCustom', 'panelDietCustom']
      };

      Object.entries(strategyMap).forEach(([sKey, [btnId, panelId]]) => {
        const btn = document.getElementById(btnId);
        const panel = document.getElementById(panelId);
        const isActive = (sKey === key);
        if (btn) btn.classList.toggle('active', isActive);
        if (panel) panel.classList.toggle('active', isActive);
      });

      if (opts && opts.fromBoot === true) {
        updateDietStrategyCopy();
        return;
      }

      try {
        localStorage.setItem('pulse_diet_strategy', key);
      } catch (e) {}

      const computed = _resolveComputedFuelTargets({ dietStrategy: key });
      if (!myNetDiaryData.targets) myNetDiaryData.targets = {};
      myNetDiaryData.targets.calories = computed.calorie_target;
      myNetDiaryData.targets.protein = computed.protein_target_g;
      myNetDiaryData.targets.carbs = computed.carbs_target_g;
      myNetDiaryData.targets.fat = computed.fat_target_g;
      athleteDailyBudget = computed.calorie_target;
      athleteProteinAnchor = computed.protein_target_g;

      saveMndToLocalStorage();
      renderMyNetDiaryEngine();
      updateDietStrategyCopy();
      if (typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud('diet_strategy');
      }
    }

    function setCarbCycleLevel(level, opts = {}) {
      currentCarbCycleLevel = level;
      try {
        localStorage.setItem('pulse_carb_cycle_level', level);
      } catch (e) {}
      const levelBtns = {
        'high': 'btnCcHigh',
        'mod': 'btnCcMod',
        'low': 'btnCcLow'
      };
      Object.entries(levelBtns).forEach(([k, btnId]) => {
        const btn = document.getElementById(btnId);
        if (btn) btn.classList.toggle('active', k === level);
      });

      const computed = _resolveComputedFuelTargets({ carbCycleLevel: level });
      if (!myNetDiaryData.targets) myNetDiaryData.targets = {};
      myNetDiaryData.targets.calories = computed.calorie_target;
      myNetDiaryData.targets.protein = computed.protein_target_g;
      myNetDiaryData.targets.carbs = computed.carbs_target_g;
      myNetDiaryData.targets.fat = computed.fat_target_g;

      saveMndToLocalStorage();
      renderMyNetDiaryEngine();
      if (!(opts && opts.fromBoot) && typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud('carb_cycle_level');
      }
    }

    let fastingTimerRunning = false;
    let fastingTimerSeconds = 0;
    let _fastingVisBound = false;

    function _loadFastingState() {
      try {
        const raw = localStorage.getItem(PULSE_FASTING_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            return {
              running: Boolean(parsed.running),
              startedAtMs: (typeof parsed.startedAtMs === 'number' && Number.isFinite(parsed.startedAtMs)) ? parsed.startedAtMs : null,
              accumulatedSec: Math.max(0, Math.floor(Number(parsed.accumulatedSec) || 0))
            };
          }
        }
      } catch (e) {}
      return { running: false, startedAtMs: null, accumulatedSec: 0 };
    }

    function _saveFastingState(st) {
      try {
        localStorage.setItem(PULSE_FASTING_STORAGE_KEY, JSON.stringify({
          running: Boolean(st.running),
          startedAtMs: st.running && st.startedAtMs ? st.startedAtMs : null,
          accumulatedSec: Math.max(0, Math.floor(Number(st.accumulatedSec) || 0))
        }));
      } catch (e) {}
    }

    function getFastingElapsedSeconds(st) {
      const state = st || _loadFastingState();
      let total = Math.max(0, Math.floor(Number(state.accumulatedSec) || 0));
      if (state.running && state.startedAtMs) {
        total += Math.max(0, Math.floor((Date.now() - state.startedAtMs) / 1000));
      }
      return total;
    }

    function updateFastingTimerDisplay() {
      const st = _loadFastingState();
      fastingTimerRunning = st.running;
      fastingTimerSeconds = getFastingElapsedSeconds(st);
      const d = document.getElementById('fastingTimerDisplay');
      if (d) {
        const h = Math.floor(fastingTimerSeconds / 3600);
        const m = Math.floor((fastingTimerSeconds % 3600) / 60);
        d.innerText = `${h}h ${m}m`;
      }
      const btn = document.getElementById('btnToggleFastTimer');
      if (btn) btn.innerText = st.running ? 'Running' : (fastingTimerSeconds > 0 ? 'Paused' : 'Start');
    }

    function _startFastingTicker() {
      if (fastingTimerInterval) {
        clearInterval(fastingTimerInterval);
        fastingTimerInterval = null;
      }
      fastingTimerInterval = setInterval(() => {
        updateFastingTimerDisplay();
      }, 1000);
    }

    function initFastingTimer() {
      const st = _loadFastingState();
      fastingTimerRunning = st.running;
      fastingTimerSeconds = getFastingElapsedSeconds(st);
      if (st.running) {
        _startFastingTicker();
      } else if (fastingTimerInterval) {
        clearInterval(fastingTimerInterval);
        fastingTimerInterval = null;
      }
      if (!_fastingVisBound && typeof document !== 'undefined') {
        _fastingVisBound = true;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            updateFastingTimerDisplay();
          }
        });
      }
      updateFastingTimerDisplay();
    }

    function toggleFastingTimer() {
      const st = _loadFastingState();
      if (st.running) {
        const elapsed = getFastingElapsedSeconds(st);
        const nextSt = { running: false, startedAtMs: null, accumulatedSec: elapsed };
        _saveFastingState(nextSt);
        fastingTimerRunning = false;
        fastingTimerSeconds = elapsed;
        if (fastingTimerInterval) {
          clearInterval(fastingTimerInterval);
          fastingTimerInterval = null;
        }
        if (typeof releaseWakeLockIfIdle === 'function') releaseWakeLockIfIdle();
      } else {
        const nextSt = { running: true, startedAtMs: Date.now(), accumulatedSec: st.accumulatedSec };
        _saveFastingState(nextSt);
        fastingTimerRunning = true;
        fastingTimerSeconds = st.accumulatedSec;
        _startFastingTicker();
      }
      updateFastingTimerDisplay();
      if (typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud('fasting_timer_state');
      }
    }

    function resetFastingTimer() {
      if (fastingTimerInterval) {
        clearInterval(fastingTimerInterval);
        fastingTimerInterval = null;
      }
      _saveFastingState({ running: false, startedAtMs: null, accumulatedSec: 0 });
      fastingTimerRunning = false;
      fastingTimerSeconds = 0;
      if (typeof releaseWakeLockIfIdle === 'function') releaseWakeLockIfIdle();
      updateFastingTimerDisplay();
      if (typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud('fasting_timer_state');
      }
    }

    if (typeof window !== 'undefined') {
      window.initFastingTimer = initFastingTimer;
      window.toggleFastingTimer = toggleFastingTimer;
      window.resetFastingTimer = resetFastingTimer;
      window.getFastingElapsedSeconds = getFastingElapsedSeconds;
      window.updateFastingTimerDisplay = updateFastingTimerDisplay;
    }

    function updateProDial() {
      const pSlider = document.getElementById('sliderProtein');
      const fSlider = document.getElementById('sliderFat');
      const rawProt = pSlider ? Number(pSlider.value) : 200;
      const prot = Math.max(50, Math.min(400, Number.isFinite(rawProt) && rawProt > 0 ? Math.round(rawProt) : 200));
      const rawFp = fSlider ? Number(fSlider.value) : 30;
      const fatPct = Math.max(15, Math.min(65, Number.isFinite(rawFp) ? Math.round(rawFp) : 30));
      const computed = _resolveComputedFuelTargets({
        dietStrategy: 'custom',
        proDialMacros: { protein: prot, fat_pct: fatPct }
      });

      const protValEl = document.getElementById('sliderValProtein');
      const fatValEl = document.getElementById('sliderValFat');
      const dialCalsEl = document.getElementById('proDialCals');
      const carbsValEl = document.getElementById('sliderValCarbs');

      if (protValEl) protValEl.innerText = `${computed.protein_target_g}g`;
      if (fatValEl) fatValEl.innerText = `${fatPct}%`;
      if (dialCalsEl) dialCalsEl.innerText = `${computed.calorie_target.toLocaleString()} kcal`;
      if (carbsValEl) carbsValEl.innerText = `${computed.carbs_target_g}g`;
    }

    function applyCustomProDial() {
      const pSlider = document.getElementById('sliderProtein');
      const fSlider = document.getElementById('sliderFat');
      const rawProt = pSlider ? Number(pSlider.value) : 200;
      const prot = Math.max(50, Math.min(400, Number.isFinite(rawProt) && rawProt > 0 ? Math.round(rawProt) : 200));
      const rawFp = fSlider ? Number(fSlider.value) : 30;
      const fatPct = Math.max(15, Math.min(65, Number.isFinite(rawFp) ? Math.round(rawFp) : 30));
      const proDialMacros = { protein: prot, fat_pct: fatPct };

      try {
        localStorage.setItem('pulse_pro_dial_macros', JSON.stringify(proDialMacros));
        localStorage.setItem('pulse_diet_strategy', 'custom');
      } catch (e) {}

      selectDietStrategy('custom', { fromBoot: true });
      const computed = _resolveComputedFuelTargets({
        dietStrategy: 'custom',
        proDialMacros
      });

      if (!myNetDiaryData.targets) myNetDiaryData.targets = {};
      myNetDiaryData.targets.calories = computed.calorie_target;
      myNetDiaryData.targets.protein = computed.protein_target_g;
      myNetDiaryData.targets.carbs = computed.carbs_target_g;
      myNetDiaryData.targets.fat = computed.fat_target_g;
      athleteDailyBudget = computed.calorie_target;
      athleteProteinAnchor = computed.protein_target_g;

      saveMndToLocalStorage();
      renderMyNetDiaryEngine();
      if (typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud({ pro_dial_macros: proDialMacros, diet_strategy: 'custom' }, true);
      }

      if (typeof showToast === 'function') {
        showToast(`✓ Targets Updated: ${computed.protein_target_g}g P • ${computed.carbs_target_g}g C • ${computed.fat_target_g}g F`);
      }
    }

    function refreshLiveNutritionTelemetry() {
      if (typeof triggerMndAutoPull === 'function') {
        triggerMndAutoPull();
      } else if (typeof loadLiveState === 'function') {
        loadLiveState();
      }
      renderMyNetDiaryEngine();
    }

    // ==================== EARNED FLEX, REFEED & PLANNED BANKING UI ====================
    let _flexBankSelectedDate = '';
    let _flexBankSelectedKcal = 550;
    let _flexActionInFlight = false;

    function _escFlex(v) {
      return (typeof escapeHtml === 'function')
        ? escapeHtml(v)
        : String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function _getNextWeekdayChips(todayIso) {
      const m = String(todayIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const baseDate = m
        ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
        : new Date();
      const targets = [
        { wd: 5, short: 'Fri' },
        { wd: 6, short: 'Sat' },
        { wd: 0, short: 'Sun' }
      ];
      return targets.map((t) => {
        const curWd = baseDate.getUTCDay();
        let diff = (t.wd - curWd + 7) % 7;
        if (diff === 0) diff = 7;
        const dObj = new Date(baseDate.getTime());
        dObj.setUTCDate(dObj.getUTCDate() + diff);
        const iso = dObj.toISOString().slice(0, 10);
        const labelShort = `${t.short} (${formatShortAuditDate(iso)})`;
        return { iso, label: labelShort, diff };
      }).sort((a, b) => a.diff - b.diff);
    }

    function _getFlexDateBounds(todayIso) {
      const m = String(todayIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const base = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : new Date();
      const minD = new Date(base.getTime());
      minD.setUTCDate(minD.getUTCDate() + 1);
      const maxD = new Date(base.getTime());
      maxD.setUTCDate(maxD.getUTCDate() + 7);
      return { minIso: minD.toISOString().slice(0, 10), maxIso: maxD.toISOString().slice(0, 10) };
    }

    function _flexModeCtaLabel(mode, kcal) {
      const k = Number(kcal || 0);
      if (mode === 'planned_flex') return `🎉 Use Planned Flex (+${k} kcal)`;
      if (mode === 'refeed_day') return `⚡ Start Maintenance Refeed (+${k} kcal)`;
      if (mode === 'glycogen_carryover') return `⚡ Claim +${k} Glycogen Carryover`;
      if (mode === 'flex_meal') return `🍽 Use Flex Meal (+${k} kcal)`;
      return `🍫 Use Flex Snack (+${k} kcal)`;
    }

    function selectFlexBankPresetDate(isoDate) {
      _flexBankSelectedDate = String(isoDate || '').slice(0, 10);
      const inp = document.getElementById('flexBankDateInput');
      if (inp) inp.value = _flexBankSelectedDate;
      document.querySelectorAll('.flex-date-preset-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-iso') === _flexBankSelectedDate);
      });
    }

    function selectFlexBankPresetKcal(kcal) {
      const n = Number(kcal);
      if (Number.isFinite(n) && n >= 200 && n <= 800) {
        _flexBankSelectedKcal = Math.round(n);
      }
      document.querySelectorAll('.flex-kcal-preset-btn').forEach((btn) => {
        btn.classList.toggle('active', Number(btn.getAttribute('data-kcal')) === _flexBankSelectedKcal);
      });
    }

    function _updateFuelTodayFlexBanner(flex) {
      const banner = document.getElementById('fuelTodayFlexBanner');
      if (!banner) return;
      const nutState = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.nutrition)
        ? window.BAKED_LIVE_STATE.nutrition
        : null;
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : '';
      if (nutState && nutState.illness_active === true && (!window.BAKED_LIVE_STATE.date || window.BAKED_LIVE_STATE.date === todayIso)) {
        banner.style.display = 'block';
        banner.innerHTML = `<div class="fuel-today-flex-banner tone-claimed" onclick="if(typeof openAutonomicModal==='function') openAutonomicModal('illness')"><span>🤒 Illness Maintenance Active (Protein Locked · Bank Paused)</span><span class="fuel-today-flex-cta">Manage →</span></div>`;
        return;
      }
      const holState = (typeof getHolidayModeState === 'function') ? getHolidayModeState(todayIso) : null;
      if (holState && holState.active_today) {
        const untilTxt = holState.end_date ? ` (through ${_escFlex(holState.end_date)})` : '';
        banner.style.display = 'block';
        banner.innerHTML = `<div class="fuel-today-flex-banner tone-claimed" onclick="switchFuelView('plan')"><span>🎄 ${_escFlex(holState.label || 'Holiday Mode')}${untilTxt} • Tracking Paused · Scale Shield On</span><span class="fuel-today-flex-cta">Manage →</span></div>`;
        return;
      }
      if (!flex) {
        if (holState && holState.post_holiday_shield) {
          banner.style.display = 'block';
          banner.innerHTML = `<div class="fuel-today-flex-banner tone-banking" onclick="switchFuelView('plan')"><span>🛡️ 48h Post-Holiday Scale Shield Active (~${holState.shield_hours_remaining}h left)</span><span class="fuel-today-flex-cta">Manage →</span></div>`;
          return;
        }
        banner.style.display = 'none';
        banner.innerHTML = '';
        return;
      }
      const status = String(flex.status || 'building');
      const activeToday = flex.active_today || {};
      const plan = flex.planned_bank || {};
      const bonuses = flex.tier_bonuses || {};
      const recMode = flex.recommended_mode;
      const recBonus = recMode && bonuses[recMode] ? Number(bonuses[recMode]) : Number(flex.suggested_bonus_kcal || 0);
      const co = flex.glycogen_carryover || {};
      const elig = Array.isArray(flex.eligible_modes) ? flex.eligible_modes : [];
      const showCarryoverDirect = Boolean(
        co.eligible
        && !activeToday.active
        && (elig.includes('glycogen_carryover') || recMode === 'glycogen_carryover')
        && !(recMode === 'planned_flex' || recMode === 'refeed_day' || recMode === 'flex_meal')
      );

      let html = '';
      if (showCarryoverDirect) {
        const unusedK = Number(co.yesterday_unused_kcal || 0);
        const burnK = Number(co.yesterday_burn_kcal || 0);
        const bonusK = Number(co.bonus_kcal || 0);
        html = `<div class="fuel-today-flex-banner tone-carryover" onclick="claimFlexRefeed('glycogen_carryover', ${bonusK})"><span>⚡ Yesterday: -${unusedK.toLocaleString()} under (${burnK.toLocaleString()} kcal burn) → +${bonusK} Glycogen Carryover</span><span class="fuel-today-flex-cta">Apply →</span></div>`;
      } else if (status === 'unlocked') {
        const modeTitle = recMode === 'refeed_day'
          ? 'Maintenance Refeed Ready'
          : (recMode === 'planned_flex'
            ? 'Planned Flex Unlocked'
            : (recMode === 'flex_meal'
              ? 'Flex Meal Earned'
              : (recMode === 'glycogen_carryover' ? 'Glycogen Carryover Ready' : 'Flex Snack Earned')));
        html = `<div class="fuel-today-flex-banner tone-unlocked" onclick="switchFuelView('plan')"><span>🎯 ${_escFlex(modeTitle)}${recBonus > 0 ? ` (+${recBonus} kcal)` : ''}</span><span class="fuel-today-flex-cta">Claim →</span></div>`;
      } else if (status === 'claimed_today' || activeToday.active) {
        const bonus = Number(activeToday.bonus_kcal || 0);
        html = `<div class="fuel-today-flex-banner tone-claimed" onclick="switchFuelView('plan')"><span>⚡ Flex Active Today${bonus > 0 ? ` (+${bonus} kcal)` : ''}</span><span class="fuel-today-flex-cta">Manage →</span></div>`;
      } else if (status === 'banking_in_progress' && plan.active) {
        const lbl = _escFlex(plan.label || 'Event Bank');
        const banked = Number(plan.actual_banked_kcal || 0);
        const target = Number(plan.target_kcal || 0);
        const trim = Number(plan.daily_deduction_today || 0);
        html = `<div class="fuel-today-flex-banner tone-banking" onclick="switchFuelView('plan')"><span>📅 Banking -${trim} kcal • ${lbl} (${banked}/${target})</span><span class="fuel-today-flex-cta">View →</span></div>`;
      }

      if (html) {
        banner.style.display = 'block';
        banner.innerHTML = html;
      } else if (holState && holState.post_holiday_shield) {
        banner.style.display = 'block';
        banner.innerHTML = `<div class="fuel-today-flex-banner tone-banking" onclick="switchFuelView('plan')"><span>🛡️ 48h Post-Holiday Scale Shield Active (~${holState.shield_hours_remaining}h left)</span><span class="fuel-today-flex-cta">Manage →</span></div>`;
      } else {
        banner.style.display = 'none';
        banner.innerHTML = '';
      }
    }

    function renderFlexRefeedCard(summary) {
      const card = document.getElementById('flexRefeedCard');
      const flex = summary && summary.flex_refeed ? summary.flex_refeed : null;
      if (typeof window !== 'undefined') window._lastFlexRefeedStatus = flex;
      _updateFuelTodayFlexBanner(flex);
      renderFuelPlateauTrimBanner();
      renderFuelMealCheckerCard();
      if (flex && flex.rolling_balance) {
        try {
          if (typeof updateRunwayUI === 'function') updateRunwayUI();
          if (typeof updateMndCoachAdvice === 'function') {
            const cals = Number((myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.calories) || 0);
            const prot = Number((myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.protein) || 0);
            const carbs = Number((myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.carbs) || 0);
            const fats = Number((myNetDiaryData && myNetDiaryData.totals && myNetDiaryData.totals.fat) || 0);
            const tBudget = (typeof getCanonicalDailyCalorieTarget === 'function') ? getCanonicalDailyCalorieTarget() : 2092;
            const pTarget = (myNetDiaryData && myNetDiaryData.targets && myNetDiaryData.targets.protein) || athleteProteinAnchor || 200;
            const cTarget = (myNetDiaryData && myNetDiaryData.targets && myNetDiaryData.targets.carbs) || 251;
            const fTarget = (myNetDiaryData && myNetDiaryData.targets && myNetDiaryData.targets.fat) || 80;
            updateMndCoachAdvice(Math.max(0, tBudget - cals), Math.max(0, pTarget - prot), Math.max(0, cTarget - carbs), Math.max(0, fTarget - fats), tBudget);
          }
        } catch (e) {}
      }
      if (!card) return;
      if (!flex) {
        card.innerHTML = `
          <div class="flex-refeed-card">
            <div class="flex-header-row">
              <div class="flex-title-wrap"><span>🎯</span><span>Flex &amp; Refeed Engine</span></div>
              <span class="flex-badge">Syncing</span>
            </div>
            <div class="flex-reason-copy">Sync MyNetDiary and Garmin telemetry to calculate your earned Flex &amp; Planned Banking status.</div>
          </div>
        `;
        return;
      }

      const todayIso = flex.date || ((typeof getLocalDateStr === 'function') ? getLocalDateStr() : '');
      const status = String(flex.status || 'building');
      const streak = flex.streak || {};
      const plan = flex.planned_bank || {};
      const activeToday = flex.active_today || {};
      const shield = flex.scale_shield || {};
      const chips = Array.isArray(streak.day_chips) ? streak.day_chips : [];
      const weekdays = _getNextWeekdayChips(todayIso);
      const bounds = _getFlexDateBounds(todayIso);

      if (plan.active && plan.target_date) {
        _flexBankSelectedDate = String(plan.target_date).slice(0, 10);
        if (Number(plan.target_kcal) >= 200) _flexBankSelectedKcal = Math.round(Number(plan.target_kcal));
      } else if (!_flexBankSelectedDate || _flexBankSelectedDate < bounds.minIso || _flexBankSelectedDate > bounds.maxIso) {
        _flexBankSelectedDate = (weekdays.find((w) => w.label.startsWith('Sat')) || weekdays[0] || {}).iso || bounds.minIso;
      }

      let badgeText = 'Building';
      let badgeTone = 'tone-building';
      if (status === 'claimed_today') {
        badgeText = 'Active Today';
        badgeTone = 'tone-claimed';
      } else if (status === 'unlocked') {
        badgeText = flex.recommended_mode === 'refeed_day'
          ? 'Refeed Ready'
          : (flex.recommended_mode === 'flex_meal'
            ? 'Flex Meal Earned'
            : (flex.recommended_mode === 'planned_flex'
              ? 'Planned Unlocked'
              : (flex.recommended_mode === 'glycogen_carryover' ? 'Carryover Ready' : 'Snack Earned')));
        badgeTone = 'tone-unlocked';
      } else if (status === 'banking_in_progress') {
        badgeText = `Banking ${Number(plan.days_remaining || 0)}d left`;
        badgeTone = 'tone-banking';
      } else if (status === 'cooldown') {
        badgeText = 'Cooldown';
        badgeTone = 'tone-cooldown';
      } else if (status === 'insufficient_data') {
        badgeText = 'Calibrating';
        badgeTone = 'tone-building';
      }

      const chipsHtml = chips.map((ch) => {
        const cls = ch.state === 'clean' ? 'is-clean' : (ch.state === 'over' ? 'is-over' : '');
        const dayNum = String(ch.date || '').slice(8, 10) || '--';
        const titleTxt = ch.state === 'unlogged'
          ? `${ch.date}: Unlogged (<800 kcal)`
          : `${ch.date}: ${ch.calories} kcal • ${ch.protein_g}g P (${ch.state})`;
        return `
          <div class="flex-day-chip ${cls}" title="${_escFlex(titleTxt)}">
            <span class="flex-day-chip-dot"></span>
            <span class="flex-day-chip-lbl">${_escFlex(dayNum)}</span>
          </div>
        `;
      }).join('');

      let ctaHtml = '';
      if (activeToday.active) {
        ctaHtml = `
          <div class="flex-actions-row">
            <button type="button" class="flex-btn-undo" onclick="undoFlexRefeed()">✕ Undo Today's Flex (+${Number(activeToday.bonus_kcal || 0)} kcal)</button>
          </div>
        `;
      } else {
        const elig = Array.isArray(flex.eligible_modes) ? flex.eligible_modes : [];
        const bonuses = flex.tier_bonuses || {};
        const btns = [];
        if (flex.recommended_mode && bonuses[flex.recommended_mode]) {
          const recMode = flex.recommended_mode;
          const recCls = (recMode === 'flex_meal' || recMode === 'planned_flex') ? 'flex-btn-primary is-emerald' : 'flex-btn-primary';
          btns.push(`<button type="button" class="${recCls}" onclick="claimFlexRefeed('${_escFlex(recMode)}', ${Number(bonuses[recMode])})">${_escFlex(_flexModeCtaLabel(recMode, bonuses[recMode]))}</button>`);
        }
        if (elig.includes('flex_snack') && flex.recommended_mode !== 'flex_snack' && bonuses.flex_snack) {
          btns.push(`<button type="button" class="flex-btn-ghost" onclick="claimFlexRefeed('flex_snack', ${Number(bonuses.flex_snack)})">+${Number(bonuses.flex_snack)} Snack</button>`);
        }
        if (elig.includes('glycogen_carryover') && flex.recommended_mode !== 'glycogen_carryover' && bonuses.glycogen_carryover) {
          btns.push(`<button type="button" class="flex-btn-ghost" onclick="claimFlexRefeed('glycogen_carryover', ${Number(bonuses.glycogen_carryover)})">+${Number(bonuses.glycogen_carryover)} Carryover</button>`);
        }
        if (btns.length > 0) {
          ctaHtml = `<div class="flex-actions-row">${btns.join('')}</div>`;
        }
      }

      const bankStatusLine = plan.active
        ? `<div class="flex-reason-copy" style="margin-bottom:6px;">Active Plan: <strong>${_escFlex(plan.label || 'Planned Flex')}</strong> on <strong>${_escFlex(plan.target_date)}</strong> • Banked <strong>${Number(plan.actual_banked_kcal || 0)} / ${Number(plan.target_kcal || 0)} kcal</strong> (Trim: -${Number(plan.daily_deduction_today || 0)} kcal today).</div>`
        : '';

      const weekdayBtnsHtml = weekdays.map((w) => {
        const act = w.iso === _flexBankSelectedDate ? 'active' : '';
        return `<button type="button" class="flex-preset-btn flex-date-preset-btn ${act}" data-iso="${_escFlex(w.iso)}" onclick="selectFlexBankPresetDate('${_escFlex(w.iso)}')">${_escFlex(w.label)}</button>`;
      }).join('');

      const kcalBtnsHtml = [400, 550, 700].map((k) => {
        const act = k === _flexBankSelectedKcal ? 'active' : '';
        return `<button type="button" class="flex-preset-btn flex-kcal-preset-btn ${act}" data-kcal="${k}" onclick="selectFlexBankPresetKcal(${k})">+${k} kcal</button>`;
      }).join('');

      const existingPlanLbl = (plan.active && plan.label) ? String(plan.label) : '';
      const cancelBtnHtml = plan.active
        ? `<button type="button" class="flex-btn-undo" onclick="cancelFlexBankPlan()">Cancel Plan</button>`
        : '';

      const midBoxLabel = plan.active ? 'EVENT BANKED' : '7D BANK';
      const midBoxVal = plan.active
        ? `${Number(plan.actual_banked_kcal || 0)}/${Number(plan.target_kcal || 0)}`
        : `${Number(streak.banked_7d_kcal || 0).toLocaleString()} kcal`;
      const rightBoxLabel = shield.active ? 'SCALE SHIELD' : 'EST. MAINT.';
      const rightBoxVal = shield.active ? `${Number(shield.hours_remaining || 0)}h left` : `${Number(flex.tdee_ref || 0).toLocaleString()} kcal`;

      card.innerHTML = `
        <div class="flex-refeed-card">
          <div class="flex-header-row">
            <div class="flex-title-wrap"><span>🎯</span><span>Earned Flex &amp; Planned Banking</span></div>
            <span class="flex-badge ${badgeTone}">${_escFlex(badgeText)}</span>
          </div>
          <div class="flex-stats-grid">
            <div class="flex-stat-box">
              <div class="flex-stat-label">7D CLEAN</div>
              <div class="flex-stat-val">${Number(streak.clean_days_7d || 0)} / 7</div>
            </div>
            <div class="flex-stat-box">
              <div class="flex-stat-label">${midBoxLabel}</div>
              <div class="flex-stat-val">${_escFlex(midBoxVal)}</div>
            </div>
            <div class="flex-stat-box">
              <div class="flex-stat-label">${rightBoxLabel}</div>
              <div class="flex-stat-val">${_escFlex(rightBoxVal)}</div>
            </div>
          </div>
          ${chipsHtml ? `<div class="flex-streak-strip">${chipsHtml}</div>` : ''}
          <div class="flex-reason-copy">${_escFlex(flex.reason || '')}</div>
          ${ctaHtml}
          <details class="flex-bank-drawer" data-details-key="fuel_flex_bank"${plan.active ? ' open' : ''}>
            <summary>
              <span>${plan.active ? `📅 Banking for ${_escFlex(plan.label || 'Event')} (${_escFlex(plan.target_date)})` : '📅 Plan Weekend / Event Bank'}</span>
              <span class="accordion-chevron">▼</span>
            </summary>
            <div class="flex-bank-body">
              ${bankStatusLine}
              <div class="flex-preset-row">${weekdayBtnsHtml}</div>
              <div class="flex-preset-row">${kcalBtnsHtml}</div>
              <div class="flex-input-grid">
                <input id="flexBankDateInput" type="date" class="flex-input" min="${_escFlex(bounds.minIso)}" max="${_escFlex(bounds.maxIso)}" value="${_escFlex(_flexBankSelectedDate)}" onchange="selectFlexBankPresetDate(this.value)" />
                <input id="flexBankLabelInput" type="text" class="flex-input" maxlength="40" placeholder="Event label (e.g. Saturday Pizza)" value="${_escFlex(existingPlanLbl)}" />
              </div>
              <div class="flex-actions-row" style="margin-bottom:0;">
                <button type="button" class="flex-btn-primary" onclick="saveFlexBankPlan()">${plan.active ? 'Update Banking Plan' : 'Save Banking Plan'}</button>
                ${cancelBtnHtml}
              </div>
            </div>
          </details>
        </div>
      `;
    }

    function renderPostRefeedScaleShield(summary) {
      const bannerEl = document.getElementById('postRefeedScaleShield');
      const pillEl = document.getElementById('todayScaleShieldPill');
      const shield = summary && summary.flex_refeed && summary.flex_refeed.scale_shield
        ? summary.flex_refeed.scale_shield
        : null;
      const isActive = Boolean(shield && shield.active);

      if (pillEl) {
        if (isActive) {
          pillEl.style.display = 'inline-block';
          const pillTitle = shield.claim_mode === 'illness_recovery' ? 'Recovery Shield' : 'Glycogen Shield';
          pillEl.innerText = `🛡 ${pillTitle} · ${Number(shield.hours_remaining || 0)}h`;
          pillEl.title = String(shield.note || '');
        } else {
          pillEl.style.display = 'none';
          pillEl.innerText = '';
        }
      }

      if (!bannerEl) return;
      if (!isActive) {
        bannerEl.innerHTML = '';
        return;
      }
      const modeName = shield.claim_mode === 'illness_recovery'
        ? 'Illness Recovery'
        : (shield.claim_mode === 'refeed_day'
          ? 'Maintenance Refeed'
          : (shield.claim_mode === 'planned_flex'
            ? 'Planned Flex'
            : (shield.claim_mode === 'glycogen_carryover' ? 'Glycogen Carryover' : 'Flex Meal')));
      bannerEl.innerHTML = `
        <div class="scale-shield-banner">
          <div class="scale-shield-title">
            <span>🛡 Post-${_escFlex(modeName)} Scale Shield Active</span>
            <span>${Number(shield.hours_remaining || 0)}h left</span>
          </div>
          <div class="scale-shield-copy">${_escFlex(shield.note || '')}</div>
        </div>
      `;
    }

    function _syncFlexResponseState(data) {
      if (!data || typeof data !== 'object') return;
      if (data.flex_refeed) {
        const nextSummary = { ...(window.PULSE_ANALYTICS_SUMMARY || {}), flex_refeed: data.flex_refeed };
        window.PULSE_ANALYTICS_SUMMARY = nextSummary;
        try { localStorage.setItem('pulse_analytics_summary_cache', JSON.stringify(nextSummary)); } catch (e) {}
      }
      if (data.state && typeof data.state === 'object') {
        if (typeof applyLiveStateToDom === 'function') {
          applyLiveStateToDom(data.state);
        } else {
          window.BAKED_LIVE_STATE = data.state;
          renderMyNetDiaryEngine();
        }
      } else {
        renderMyNetDiaryEngine();
      }
      renderFlexRefeedCard(window.PULSE_ANALYTICS_SUMMARY);
      renderPostRefeedScaleShield(window.PULSE_ANALYTICS_SUMMARY);
    }

    async function claimFlexRefeed(mode, bonusKcal) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (typeof showToast === 'function') showToast('Reconnect to claim or schedule Flex budgets');
        return;
      }
      if (_flexActionInFlight) return;
      _flexActionInFlight = true;
      try {
        const bodyObj = {
          mode: String(mode || '').trim(),
          client_event_id: `flx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
        };
        if (bonusKcal !== undefined && bonusKcal !== null && Number.isFinite(Number(bonusKcal))) {
          bodyObj.bonus_kcal = Math.round(Number(bonusKcal));
        }
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        const res = await fetcher('/api/fuel/flex/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyObj),
          timeoutMs: 10000
        });
        const data = res ? await res.json().catch(() => ({})) : {};
        if (!res || !res.ok || data.success === false) {
          if (typeof showToast === 'function') showToast(`⚠️ ${data.detail || 'Could not claim Flex boost'}`);
          return;
        }
        _syncFlexResponseState(data);
        if (typeof showToast === 'function') showToast(`✓ ${(data.claim && data.claim.label) || 'Flex boost applied'} — Protein anchor locked`);
      } catch (e) {
        if (typeof showToast === 'function') showToast('⚠️ Could not reach server for Flex claim');
      } finally {
        _flexActionInFlight = false;
      }
    }

    async function undoFlexRefeed() {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (typeof showToast === 'function') showToast('Reconnect to claim or schedule Flex budgets');
        return;
      }
      if (_flexActionInFlight) return;
      _flexActionInFlight = true;
      try {
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        const res = await fetcher('/api/fuel/flex/undo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
          timeoutMs: 10000
        });
        const data = res ? await res.json().catch(() => ({})) : {};
        if (!res || !res.ok || data.success === false) {
          if (typeof showToast === 'function') showToast(`⚠️ ${data.detail || 'Could not undo today’s Flex claim'}`);
          return;
        }
        _syncFlexResponseState(data);
        if (typeof showToast === 'function') showToast('✓ Today’s Flex boost reverted');
      } catch (e) {
        if (typeof showToast === 'function') showToast('⚠️ Could not reach server to undo Flex');
      } finally {
        _flexActionInFlight = false;
      }
    }

    async function saveFlexBankPlan() {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (typeof showToast === 'function') showToast('Reconnect to claim or schedule Flex budgets');
        return;
      }
      if (_flexActionInFlight) return;
      const dateInp = document.getElementById('flexBankDateInput');
      const labelInp = document.getElementById('flexBankLabelInput');
      const targetDate = (dateInp && dateInp.value) ? String(dateInp.value).trim() : _flexBankSelectedDate;
      const label = (labelInp && labelInp.value) ? String(labelInp.value).trim().slice(0, 40) : '';
      const targetKcal = Math.max(200, Math.min(800, Math.round(Number(_flexBankSelectedKcal) || 550)));
      if (!targetDate) {
        if (typeof showToast === 'function') showToast('⚠️ Pick a target date (1–7 days ahead)');
        return;
      }
      _flexActionInFlight = true;
      try {
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        const res = await fetcher('/api/fuel/flex/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'upsert',
            target_date: targetDate,
            target_kcal: targetKcal,
            label
          }),
          timeoutMs: 10000
        });
        const data = res ? await res.json().catch(() => ({})) : {};
        if (!res || !res.ok || data.success === false) {
          if (typeof showToast === 'function') showToast(`⚠️ ${data.detail || 'Could not save Banking Plan'}`);
          return;
        }
        _syncFlexResponseState(data);
        if (typeof showToast === 'function') showToast(`✓ Planned Bank active for ${targetDate} (+${targetKcal} kcal)`);
      } catch (e) {
        if (typeof showToast === 'function') showToast('⚠️ Could not save Banking Plan');
      } finally {
        _flexActionInFlight = false;
      }
    }

    async function cancelFlexBankPlan() {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (typeof showToast === 'function') showToast('Reconnect to claim or schedule Flex budgets');
        return;
      }
      if (_flexActionInFlight) return;
      _flexActionInFlight = true;
      try {
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        const res = await fetcher('/api/fuel/flex/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'cancel' }),
          timeoutMs: 10000
        });
        const data = res ? await res.json().catch(() => ({})) : {};
        if (!res || !res.ok || data.success === false) {
          if (typeof showToast === 'function') showToast(`⚠️ ${data.detail || 'Could not cancel Banking Plan'}`);
          return;
        }
        _syncFlexResponseState(data);
        if (typeof showToast === 'function') showToast('✓ Planned Banking cancelled');
      } catch (e) {
        if (typeof showToast === 'function') showToast('⚠️ Could not cancel Banking Plan');
      } finally {
        _flexActionInFlight = false;
      }
    }

    if (typeof window !== 'undefined') {
      window.renderFlexRefeedCard = renderFlexRefeedCard;
      window.renderPostRefeedScaleShield = renderPostRefeedScaleShield;
      window.claimFlexRefeed = claimFlexRefeed;
      window.undoFlexRefeed = undoFlexRefeed;
      window.saveFlexBankPlan = saveFlexBankPlan;
      window.cancelFlexBankPlan = cancelFlexBankPlan;
      window.selectFlexBankPresetDate = selectFlexBankPresetDate;
      window.selectFlexBankPresetKcal = selectFlexBankPresetKcal;
    }


