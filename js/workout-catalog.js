    // GARMIN & WORKOUT ACTIVITIES STORE (Hydrated dynamically from localStorage & /api/live_state)
    let recentActivitiesData = [];

    function restoreActivitiesFromLocalStorage() {
      try {
        const CURRENT_ACT_VERSION = "v5.38_clean";
        if (localStorage.getItem('pulse_act_version') !== CURRENT_ACT_VERSION) {
          localStorage.removeItem('pulse_recent_activities');
          localStorage.setItem('pulse_act_version', CURRENT_ACT_VERSION);
          return;
        }
        const saved = localStorage.getItem('pulse_recent_activities');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            recentActivitiesData = parsed;
          }
        }
      } catch(e) {
        console.warn("Could not load activities from localStorage:", e);
      }
    }

    // GRANULAR EQUIPMENT & WEIGHT CONFIGURATION
    let gearConfig = {
      barbell: { active: true },
      bench: { active: true },
      pullupbar: { active: true },
      landmine: { active: true },
      dipbar: { active: false },
      db: { active: false, weight: "2×22.5kg" },
      kb: { active: false, weight: "20kg" },
      slamball: { active: false, weight: "10kg" },
      sandbag: { active: false, weight: "15kg" },
      ropes: { active: false },
      speedrope: { active: true },
      lowceiling: { active: true }
    };
    Object.defineProperty(gearConfig, 'dumbbells', {
      enumerable: false,
      configurable: true,
      get() { return this.db; },
      set(v) { this.db = v; }
    });

    const presetProfiles = {
      gym: {
        badge: "TIER 1 • MAXIMAL COMPOUND STRENGTH",
        title: "Home Gym Barbell, Pull-Up & Landmine Strength",
        summary: "Tailored for your home gym (20kg barbell, squat rack, plates, pull-up bar, and bar landmine). Heavy compound mechanical tension to anchor lean muscle while holding 200g protein recomposition.",
        gear: { barbell: true, bench: true, pullupbar: true, landmine: true, dipbar: false, db: false, kb: false, slamball: false, sandbag: false, ropes: false, speedrope: true, lowceiling: true },
        weights: { db: "2×22.5kg", kb: "20kg", slamball: "10kg", sandbag: "15kg" }
      },
      kb_heavy: {
        badge: "⭐ TIER 1 • HEAVY KETTLEBELL STRENGTH",
        title: "Heavy Kettlebell Strength & Muscle Anchor",
        summary: `Autoregulated for heavy single kettlebell (20–32kg). Maximal mechanical tension and core anti-rotation to anchor ${(window.athleteProfile && Number.isFinite(Number(window.athleteProfile.leanMassKg)) && Number(window.athleteProfile.leanMassKg) > 0) ? (Number(window.athleteProfile.leanMassKg).toFixed(1) + ' kg ') : ''}lean muscle without barbell axial compression.`,
        gear: { barbell: false, bench: false, pullupbar: false, landmine: false, dipbar: false, db: false, kb: true, slamball: false, sandbag: false, ropes: false, speedrope: false, lowceiling: true },
        weights: { kb: "20kg" }
      },
      mobile: {
        badge: "TIER 1 • OUTDOOR POWER & UNCONVENTIONAL DENSITY",
        title: "Mobile Van Gym • High-Torque Power Circuit",
        summary: "Tailored for Readiness 80. Explosive battle rope waves, sandbag cleans, and kettlebell power tailored for outdoor park training with high anaerobic density.",
        gear: { barbell: false, bench: false, pullupbar: false, landmine: false, dipbar: false, db: true, kb: true, slamball: true, sandbag: true, ropes: true, speedrope: true, lowceiling: false },
        weights: { db: "2×16kg", kb: "24kg", slamball: "10kg", sandbag: "15kg" }
      },
      cardio: {
        badge: "TIER 1 • METABOLIC AGILITY & SPEED ENGINE",
        title: "Speed Rope Double-Under & Athletic Conditioning",
        summary: "Tailored for Readiness 80. High-frequency speed skipping intervals paired with rapid slam ball thrusters and tempo push-ups for maximal aerobic-anaerobic power.",
        gear: { barbell: false, bench: false, pullupbar: false, landmine: false, dipbar: false, db: true, kb: false, slamball: true, sandbag: false, ropes: false, speedrope: true, lowceiling: false },
        weights: { db: "2×5kg", kb: "8kg", slamball: "5kg", sandbag: "10kg" }
      },
      custom: {
        badge: "TIER 1 • CUSTOM HYBRID SETUP",
        title: "Custom Equipment & Weight Session",
        summary: "Tailored for Readiness 80 based on your stipulated equipment and active weight selections."
      }
    };

    // EGM 3-ARCHETYPE DAILY TRAINING MATRIX
    const dailyArchetypes = {
      option_a: {
        key: "option_a",
        title: "Option A: Heavy Barbell Strength & Hinge",
        badge: "⭐ RECOMMENDED • BARBELL HYPERTROPHY",
        summary: `Autoregulated for Readiness 88. Heavy compound mechanical tension on chest, back, and hamstrings to protect ${(window.athleteProfile && Number.isFinite(Number(window.athleteProfile.leanMassKg)) && Number(window.athleteProfile.leanMassKg) > 0) ? (Number(window.athleteProfile.leanMassKg).toFixed(1) + ' kg ') : ''}lean mass.`,
        exercises: [
          {
            id: "barbell_rdl",
            name: "Barbell Romanian Deadlift (RDL)",
            family: "hip_hinge",
            targetWeight: 70,
            targetReps: 8,
            setsCount: 4,
            rest: "90s",
            cue: "Hips back, neutral cervical spine, explosive glute lockout.",
            rationale: "Heavy posterior chain neural tension. Signals maximum myofibrillar retention in a deficit without knee shear."
          },
          {
            id: "barbell_floor_press",
            name: "Barbell Flat / Floor Press",
            family: "horizontal_push",
            targetWeight: 65,
            targetReps: 6,
            setsCount: 4,
            rest: "90s",
            cue: "Controlled eccentric, 45° elbow tuck, explosive concentric press.",
            rationale: "Dead-stop removes elastic stretch reflex to build raw concentric push power; transfers directly to push-up strength."
          },
          {
            id: "landmine_press",
            name: "Half-Kneeling Bar Landmine Press",
            family: "horizontal_push",
            targetWeight: 30,
            targetReps: 10,
            setsCount: 4,
            rest: "75s",
            cue: "Half-kneeling with rear glute squeezed, press bar end up along natural arc without lumbar arch.",
            rationale: "Joint-friendly angled upper-chest, deltoid, and tricep press using the 20kg bar landmine; spares shoulders, elbows, and low ceilings."
          },
          {
            id: "barbell_pendlay_row",
            name: "Barbell Bent-Over Pendlay Row",
            family: "pull",
            targetWeight: 85,
            targetReps: 8,
            setsCount: 4,
            rest: "90s",
            cue: "Dead-stop from floor each rep, strict horizontal torso.",
            rationale: "Develops lat density and posterior upper-back stability to balance heavy pressing volume and posture."
          },
          {
            id: "barbell_z_press",
            name: "Floor Seated Barbell Z-Press",
            family: "vertical_push",
            targetWeight: 45,
            targetReps: 10,
            setsCount: 3,
            rest: "60s",
            cue: "Seated with straight legs; strict overhead deltoid power.",
            rationale: "Eliminates leg drive, forcing pure deltoid and core anti-extension. Spares lower back."
          }
        ]
      },
      option_kb: {
        key: "option_kb",
        title: "Option KB: Heavy Kettlebell Strength & Tension",
        badge: "⭐ HEAVY KB STRENGTH • AUTOREGULATED",
        summary: `Autoregulated for heavy single kettlebell (24–32kg). Delivers peak mechanical tension to chest, lats, and posterior chain to preserve ${(window.athleteProfile && Number.isFinite(Number(window.athleteProfile.leanMassKg)) && Number(window.athleteProfile.leanMassKg) > 0) ? (Number(window.athleteProfile.leanMassKg).toFixed(1) + ' kg ') : ''}lean muscle without barbell spinal compression.`,
        exercises: [
          {
            id: "kb_clean_and_strict_press",
            name: "Heavy Kettlebell Single-Arm Clean & Strict Press",
            family: "vertical_push",
            targetWeight: "24-32kg",
            targetReps: 6,
            setsCount: 4,
            rest: "75s",
            cue: "Crush grip the bell, clean smoothly to rack, strict vertical drive without knee dip; brace abdominal wall.",
            rationale: "Unilateral overhead mechanical tension and core anti-lateral flexion. Replaces barbell overhead pressing while protecting ceiling clearance and sparing lower back."
          },
          {
            id: "kb_heavy_rdl",
            name: "Heavy Kettlebell Romanian Deadlift (RDL)",
            family: "hip_hinge",
            targetWeight: "24-32kg",
            targetReps: 10,
            setsCount: 4,
            rest: "75s",
            cue: "Hips push back, neutral spine, explode through glutes and hamstrings to lockout.",
            rationale: `Peak posterior chain tension without barbell axial spine loading. Direct transfer to hamstring remodeling and protecting ${(window.athleteProfile && Number.isFinite(Number(window.athleteProfile.leanMassKg)) && Number(window.athleteProfile.leanMassKg) > 0) ? (Number(window.athleteProfile.leanMassKg).toFixed(1) + ' kg ') : ''}lean mass.`
          },
          {
            id: "kb_goblet_floor_press",
            name: "Heavy Kettlebell Floor Press (Single-Arm / Goblet)",
            family: "horizontal_push",
            targetWeight: "24-32kg",
            targetReps: 10,
            setsCount: 4,
            rest: "75s",
            cue: "Elbow touches floor at 45°, deliberate pause to eliminate momentum, explosive chest and tricep drive.",
            rationale: "Concentric upper-body pushing power. Develops pectorals and triceps directly transferable to push-up unbroken capacity."
          },
          {
            id: "kb_gorilla_row",
            name: "Heavy Kettlebell Gorilla Row (Alternating Dead-Stop)",
            family: "pull",
            targetWeight: "24-32kg",
            targetReps: 8,
            setsCount: 4,
            rest: "75s",
            cue: "Hinged flat back, drive elbow to hip, squeeze lat at apex without torso rotation.",
            rationale: "Dead-stop row recruits lats, rhomboids, and rear delts to stabilize posture and balance pressing volume."
          },
          {
            id: "kb_suitcase_carry",
            name: "Heavy Kettlebell Suitcase Carry / March",
            family: "core_carry",
            targetWeight: "24-32kg",
            targetReps: "45s",
            setsCount: 3,
            rest: "60s",
            cue: "Stand tall, do not tilt shoulders, brace oblique core against asymmetric pull.",
            rationale: "High-torque anti-lateral flexion and grip strength. Transfers directly to hybrid functional resilience."
          }
        ]
      },
      option_b: {
        key: "option_b",
        title: "Option B: Hybrid Work Capacity Circuit",
        badge: "WORK CAPACITY • KB & DB DENSITY",
        summary: "Autoregulated for high metabolic work capacity and rotational core power without heavy spinal axial loading.",
        exercises: [
          {
            id: "kb_swings",
            name: "Kettlebell Two-Hand Swings",
            family: "hip_hinge",
            targetWeight: "24-32kg",
            targetReps: 15,
            setsCount: 4,
            rest: "60s",
            cue: "Violent hip snap, bell floats weightless, glutes contracted.",
            rationale: "Ballistic posterior chain power and explosive hip extension reinforcing athletic conditioning."
          },
          {
            id: "db_press",
            name: "Dumbbell Chest Floor Press",
            family: "horizontal_push",
            targetWeight: "2×22kg",
            targetReps: 10,
            setsCount: 4,
            rest: "75s",
            cue: "Pause on floor to eliminate momentum; explosive press to lockout.",
            rationale: "Independent unilateral stabilizer control. Adapts reps to your chosen dumbbell weight."
          },
          {
            id: "slam_ball_slams",
            name: "Rotational Slam Ball Slams",
            family: "hip_hinge",
            targetWeight: "10-15kg",
            targetReps: 12,
            setsCount: 4,
            rest: "45s",
            cue: "Full overhead extension, drive ball through floor with maximal core torque.",
            rationale: "Triple extension hip hinge into aggressive abdominal flexion without joint impact."
          },
          {
            id: "pushups_renegade",
            name: "Floor Push-ups (Tempo 3-0-1)",
            family: "horizontal_push",
            targetWeight: "Body",
            targetReps: 18,
            setsCount: 3,
            rest: "60s",
            cue: "3 second lowering tempo, screw hands into floor, hollow-body glute squeeze.",
            rationale: "Controlled eccentric tempo builds chest density, core tension, and muscular endurance toward the 30-rep unbroken goal."
          },
          {
            id: "speed_rope_intervals",
            name: "Speed Rope Double-Under Ladder",
            family: "cardio",
            targetWeight: "Rope",
            targetReps: "45s",
            setsCount: 6,
            rest: "15s",
            cue: "Wrists rotate tight near hips, light bounce on balls of feet.",
            rationale: "Calf stiffness, ankle reactivity, and fast-twitch cardiovascular conditioning matching athletic speed-skipping agility."
          }
        ]
      },
      option_c: {
        key: "option_c",
        title: "Option C: Aerobic Flush & Joint Restoration",
        badge: "ACTIVE RECOVERY • PREHAB & FLUSH",
        summary: "Autoregulated to clear metabolic waste from morning cardio, restore knee synovial fluid, and stimulate visceral fat oxidation with 0 CNS debt.",
        exercises: [
          {
            id: "zone2_flush",
            name: "Incline Cadence Walk / Ruck (Zone 2)",
            family: "cardio",
            targetWeight: "Body / Pack",
            targetReps: "20 min",
            setsCount: 1,
            rest: "60s",
            cue: "Nasal breathing only; gentle rhythmic hip and ankle propulsion (HR 105–120 bpm).",
            rationale: "Promotes venous return, clears blood lactate, and stimulates pure mitochondrial fat oxidation."
          },
          {
            id: "knee_tke",
            name: "Banded Terminal Knee Extensions (TKE)",
            family: "squat",
            targetWeight: "Band",
            targetReps: 20,
            setsCount: 3,
            rest: "45s",
            cue: "Loop band behind knee; drive heel down and lock vastus medialis hard.",
            rationale: "Increases knee joint synovial fluid circulation and restores patellar tracking after plyometric loading."
          },
          {
            id: "glute_bridge_hold",
            name: "Glute Bridge Isometric & Walkouts",
            family: "hip_hinge",
            targetWeight: "Body",
            targetReps: 15,
            setsCount: 3,
            rest: "45s",
            cue: "Squeeze glutes hard at top; decompress anterior hip flexors from running.",
            rationale: "Awakens dormant gluteal fibers, stabilizes pelvis, and decompresses lumbar spine."
          },
          {
            id: "deadbug_hold",
            name: "Deadbug Anti-Extension Core Brace",
            family: "pull",
            targetWeight: "Body",
            targetReps: "45s",
            setsCount: 3,
            rest: "45s",
            cue: "Press lumbar spine flat into floor; prevent any lower back arching.",
            rationale: "Deep transverse abdominis activation without spinal flexion or compressive shear."
          }
        ]
      }
    };

    // ==================== REST TIMER HELPER ====================
    function parseRestSeconds(restVal) {
      if (typeof restVal === 'number' && !isNaN(restVal) && restVal > 0) {
        return Math.round(restVal);
      }
      if (!restVal) return 60;
      const s = String(restVal).trim().toLowerCase();
      // Match minutes & seconds like 2 min, 1m 30s, 1m30s, 2m
      const minSecMatch = s.match(/(\d+)\s*(?:m|min)(?:\s*(\d+)\s*(?:s|sec)?)?/);
      if (minSecMatch) {
        const mins = parseInt(minSecMatch[1], 10) || 0;
        const secs = minSecMatch[2] ? (parseInt(minSecMatch[2], 10) || 0) : 0;
        return (mins * 60) + secs;
      }
      // Match seconds like 60s, 75s, 90s, 120s, 90 sec, or pure number string 90
      const secMatch = s.match(/(\d+)\s*(?:s|sec)?/);
      if (secMatch) {
        return parseInt(secMatch[1], 10) || 60;
      }
      return 60;
    }

    // ==================== TODAY EXERCISE SWAPS STORAGE ====================
    function getTodayExerciseSwaps() {
      if (typeof readTodayExerciseSwaps === 'function') {
        return readTodayExerciseSwaps();
      }
      try {
        const raw = localStorage.getItem('pulse_today_exercise_swaps');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            if (parsed.date && parsed.swaps && typeof parsed.swaps === 'object') {
              const todayStr = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : '';
              return (!todayStr || parsed.date === todayStr) ? parsed.swaps : {};
            }
            if (!parsed.date) return parsed;
          }
        }
      } catch(e) {}
      return {};
    }

    function setTodayExerciseSwap(optId, idx, exId) {
      const swaps = getTodayExerciseSwaps();
      swaps[`${optId}_${idx}`] = exId;
      if (typeof writeTodayExerciseSwaps === 'function') {
        writeTodayExerciseSwaps(swaps);
        return;
      }
      try {
        const todayStr = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : '';
        localStorage.setItem('pulse_today_exercise_swaps', JSON.stringify(
          todayStr ? { date: todayStr, swaps } : swaps
        ));
      } catch(e) {}
    }

    // ==================== PERSONAL CUSTOM EXERCISES & PREFERENCES ====================
    function _parseNumericWeightOrBody(rawWeight) {
      if (typeof rawWeight === 'number' && Number.isFinite(rawWeight)) {
        return rawWeight > 0 ? Math.round(rawWeight * 10) / 10 : 'Body';
      }
      const s = String(rawWeight ?? '').trim();
      if (!s || /^(body(?:weight)?|bw)$/i.test(s)) return 'Body';
      const stripped = s.replace(/\s*kg$/i, '').trim();
      if (/^\d+(?:\.\d+)?$/.test(stripped)) {
        const num = parseFloat(stripped);
        if (Number.isFinite(num)) return num > 0 ? Math.round(num * 10) / 10 : 'Body';
      }
      return s;
    }

    function repairCorruptedPrescription(rx) {
      if (!rx || typeof rx !== 'object') return { rx, repaired: false };
      const parsedW = _parseNumericWeightOrBody(rx.weight);
      const parsedLastW = _parseNumericWeightOrBody(rx.last_logged_weight);
      const isBadW = (parsedW === 'Body') || (typeof parsedW === 'number' && parsedW <= 0);
      if (isBadW && typeof parsedLastW === 'number' && parsedLastW > 0) {
        const rawLastR = parseInt(rx.last_logged_reps, 10);
        const lastR = (Number.isFinite(rawLastR) && rawLastR > 0) ? rawLastR : (parseInt(rx.reps, 10) || 8);
        const nextW = rx.status === 'progressed' ? Math.round((parsedLastW + 2.5) * 10) / 10 : parsedLastW;
        const calcE1 = Math.round(parsedLastW * (1 + lastR / 30) * 10) / 10;
        const prevE1 = (typeof rx.e1rm === 'number' && Number.isFinite(rx.e1rm)) ? rx.e1rm : 0;
        return {
          repaired: true,
          rx: {
            ...rx,
            weight: nextW,
            reps: lastR,
            last_logged_weight: parsedLastW,
            last_logged_reps: lastR,
            last_e1rm: calcE1,
            e1rm: Math.max(prevE1, calcE1),
            last_updated: new Date().toISOString()
          }
        };
      }
      return { rx, repaired: false };
    }

    function _getMergedRxMapForCatalog() {
      let localMap = {};
      try {
        const raw = localStorage.getItem('pulse_strength_prescriptions');
        if (raw) localMap = JSON.parse(raw) || {};
      } catch (e) {}
      const bakedMap = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.strength_prescriptions) || {};
      return { ...bakedMap, ...localMap };
    }

    function normalizeCustomExerciseObj(exObj, rxMap = null) {
      if (!exObj || typeof exObj !== 'object') return { ex: exObj, changed: false };
      const nm = String(exObj.name || '').trim();
      const isNonBarbell = /\b(dumbbell|db|kettlebell|kb|bodyweight|band)\b/i.test(nm);
      const isBarbell = /\b(barbell|bb)\b/i.test(nm) && !isNonBarbell;
      const isVerticalPush = /\b(overhead|ohp|military|shoulder\s*press|push\s*press|z-?press|arnold\s*press|strict\s*press)\b/i.test(nm);
      const isHeavyCompound = /\b(press|squat|row|rdl|deadlift)\b/i.test(nm);

      let changed = false;
      const origFamily = exObj.family || 'horizontal_push';
      let family = origFamily;
      let cue = exObj.cue;
      let rationale = exObj.rationale;

      if (isVerticalPush && (!origFamily || origFamily === 'horizontal_push' || origFamily === 'functional')) {
        family = 'vertical_push';
        changed = true;
        const oldDefaultCue = generateAutoCue(nm, origFamily);
        if (!cue || cue === oldDefaultCue || cue === 'Focus on strict form and controlled cadence.') {
          cue = generateAutoCue(nm, 'vertical_push');
        }
        const oldDefaultRat = generateAutoRationale(nm, origFamily);
        if (!rationale || rationale === oldDefaultRat || rationale === 'Custom athlete entry added mid-workout.') {
          rationale = generateAutoRationale(nm, 'vertical_push');
        }
      }

      const gear = Array.isArray(exObj.requiredGear) ? [...exObj.requiredGear] : [];
      if (isBarbell && !gear.includes('barbell')) {
        gear.push('barbell');
        changed = true;
      }

      let rest = exObj.rest || '60s';
      if (isBarbell && isHeavyCompound && rest === '60s') {
        rest = '90s';
        changed = true;
      }

      const rawTargetW = exObj.targetWeight !== undefined ? exObj.targetWeight : 'Body';
      let targetWeight = _parseNumericWeightOrBody(rawTargetW);
      if (isBarbell && (targetWeight === 'Body' || (typeof targetWeight === 'number' && targetWeight <= 0))) {
        const rx = rxMap && exObj.id ? rxMap[exObj.id] : null;
        const rxW = rx ? _parseNumericWeightOrBody(rx.weight) : 'Body';
        const rxLastW = rx ? _parseNumericWeightOrBody(rx.last_logged_weight) : 'Body';
        if (typeof rxW === 'number' && rxW > 0) targetWeight = rxW;
        else if (typeof rxLastW === 'number' && rxLastW > 0) targetWeight = rxLastW;
        else targetWeight = isVerticalPush ? 40 : 20;
      }
      if (targetWeight !== rawTargetW) {
        changed = true;
      }

      const rawTargetR = exObj.targetReps !== undefined ? exObj.targetReps : 10;
      const parsedR = parseInt(rawTargetR, 10);
      const targetReps = (Number.isFinite(parsedR) && parsedR > 0) ? parsedR : rawTargetR;

      const normalized = {
        ...exObj,
        name: nm || 'Custom Exercise',
        family,
        targetWeight,
        targetReps,
        rest,
        cue: cue || generateAutoCue(nm, family),
        rationale: rationale || generateAutoRationale(nm, family),
        requiredGear: gear,
        getBaseWeight: () => targetWeight,
        getBaseReps: () => targetReps
      };
      return { ex: normalized, changed };
    }

    function getCustomExercises() {
      let list = [];
      let fromLocal = false;
      try {
        const raw = localStorage.getItem('pulse_custom_exercises');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            list = parsed;
            fromLocal = true;
          }
        }
      } catch(e) {}
      if (!fromLocal && window.BAKED_LIVE_STATE?.exercise_preferences?.custom_exercises && Array.isArray(window.BAKED_LIVE_STATE.exercise_preferences.custom_exercises)) {
        list = window.BAKED_LIVE_STATE.exercise_preferences.custom_exercises;
      }
      if (!list.length) return [];

      const rxMap = _getMergedRxMapForCatalog();
      let anyChanged = false;
      const repaired = list.map((item) => {
        const res = normalizeCustomExerciseObj(item, rxMap);
        if (res.changed) anyChanged = true;
        return res.ex;
      });
      if (anyChanged) {
        const serializable = repaired.map(({ getBaseWeight, getBaseReps, ...rest }) => rest);
        try {
          localStorage.setItem('pulse_custom_exercises', JSON.stringify(serializable));
        } catch (e) {}
        if (typeof window !== 'undefined') {
          if (!window.BAKED_LIVE_STATE) window.BAKED_LIVE_STATE = {};
          if (!window.BAKED_LIVE_STATE.exercise_preferences) window.BAKED_LIVE_STATE.exercise_preferences = {};
          window.BAKED_LIVE_STATE.exercise_preferences.custom_exercises = serializable;
          if (!window._pulseCustomExRepairSynced) {
            window._pulseCustomExRepairSynced = true;
            syncExercisePreferencesToApi({ custom_exercises: serializable });
          }
        }
      }
      return repaired;
    }

    async function syncExercisePreferencesToApi(prefs) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite('/api/preferences/exercises', prefs, 'POST');
        return;
      }
      try {
        const res = await (typeof pulseApiFetch === 'function' ? pulseApiFetch : fetch)('/api/preferences/exercises', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(prefs),
          timeoutMs: 4000
        });
        if (!res || !res.ok) {
          if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite('/api/preferences/exercises', prefs, 'POST');
        }
      } catch(e) {
        if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite('/api/preferences/exercises', prefs, 'POST');
        console.warn('syncExercisePreferencesToApi queued offline:', e);
      }
    }

    function saveCustomExercise(exObj) {
      if (!exObj || !exObj.id) return;
      const rxMap = _getMergedRxMapForCatalog();
      const { ex: normalized } = normalizeCustomExerciseObj(exObj, rxMap);
      const { getBaseWeight, getBaseReps, ...serializable } = normalized;
      const list = getCustomExercises().map(({ getBaseWeight: _gw, getBaseReps: _gr, ...rest }) => rest);
      const existingIdx = list.findIndex(e => e.id === serializable.id);
      if (existingIdx >= 0) {
        list[existingIdx] = serializable;
      } else {
        list.push(serializable);
      }
      try {
        localStorage.setItem('pulse_custom_exercises', JSON.stringify(list));
      } catch(e) {}
      if (!window.BAKED_LIVE_STATE) window.BAKED_LIVE_STATE = {};
      if (!window.BAKED_LIVE_STATE.exercise_preferences) window.BAKED_LIVE_STATE.exercise_preferences = {};
      window.BAKED_LIVE_STATE.exercise_preferences.custom_exercises = list;
      syncExercisePreferencesToApi({ custom_exercises: list });
    }

    function createCustomExerciseObj(id, name, family, weight, reps, rest, cue, rationale) {
      const base = {
        id: id || ('custom_' + Date.now()),
        name: name || 'Custom Exercise',
        family: family || 'horizontal_push',
        targetWeight: weight !== undefined ? weight : 'Body',
        targetReps: reps !== undefined ? reps : 10,
        setsCount: 3,
        rest: rest || '60s',
        cue: cue || generateAutoCue(name, family),
        rationale: rationale || generateAutoRationale(name, family),
        goals: ["recomp", "work_capacity"],
        requiredGear: []
      };
      return normalizeCustomExerciseObj(base, _getMergedRxMapForCatalog()).ex;
    }

    if (typeof window !== 'undefined') {
      window._parseNumericWeightOrBody = _parseNumericWeightOrBody;
      window.normalizeCustomExerciseObj = normalizeCustomExerciseObj;
      window.repairCorruptedPrescription = repairCorruptedPrescription;
    }

    function getAllExercises() {
      const base = (typeof masterExercises !== 'undefined') ? masterExercises : [];
      const customs = getCustomExercises().map(e => ({
        ...e,
        getBaseWeight: typeof e.getBaseWeight === 'function' ? e.getBaseWeight : (() => (e.targetWeight !== undefined ? e.targetWeight : 'Body')),
        getBaseReps: typeof e.getBaseReps === 'function' ? e.getBaseReps : (() => (e.targetReps !== undefined ? e.targetReps : 10))
      }));
      return [...base, ...customs];
    }

    function generateAutoRationale(name, family) {
      const display = name || 'Exercise';
      switch (family) {
        case 'horizontal_push':
          return `Targeted anterior mechanical tension for ${display}, developing pectoral and tricep pressing power while protecting the shoulder capsule.`;
        case 'hip_hinge':
          return `Posterior chain recruitment with ${display}, reinforcing hamstring, gluteal, and lumbar motor control under controlled tension.`;
        case 'squat':
          return `Quad-dominant and glute extensor loading with ${display}, building unilateral and bilateral knee-dominant power without joint shear.`;
        case 'pull':
          return `Upper back, rhomboid, and lat hypertrophy with ${display}, maintaining structural shoulder balance against heavy pressing volume.`;
        case 'vertical_push':
          return `Deltoid and upper chest recruitment with strict abdominal anti-extension bracing during ${display}.`;
        case 'cardio':
          return `Mitochondrial biogenesis, work capacity expansion, and athletic conditioning through ${display}.`;
        case 'core_carry':
          return `Anti-lateral flexion, spinal erector endurance, and foundational bracing capacity via ${display}.`;
        case 'mobility':
          return `Active joint decompression and tissue restoration with ${display}, optimizing movement mechanics and relieving local tightness.`;
        case 'functional':
        default:
          return `Functional multi-planar movement development with ${display}, improving kinetic chain transfer and athletic durability.`;
      }
    }

    function generateAutoCue(name, family) {
      switch (family) {
        case 'horizontal_push':
          return "Brace core tightly, control the eccentric descent, drive aggressively through palms to full lockout.";
        case 'hip_hinge':
          return "Hips back like reaching for a wall, neutral spine, snap hips forward into hard glute squeeze.";
        case 'squat':
          return "Chest proud, descend between hips with knees tracking over toes, drive floor away.";
        case 'pull':
          return "Depress shoulders down and back, pull elbows into hips, pause and squeeze scapulae.";
        case 'vertical_push':
          return "Squeeze glutes and brace ribcage down, press vertically without overarching lumbar spine.";
        case 'cardio':
          return "Maintain steady cadence, rhythmic nasal breathing, smooth athletic foot strike.";
        case 'core_carry':
          return "Stand tall with shoulders squared, small controlled heel-to-toe strides, immovable core brace.";
        case 'mobility':
          return "Smooth continuous breathing, gentle movement through end range without sharp pinching.";
        case 'functional':
        default:
          return "Move with strict control, maintain rigid core tension, and prioritize pristine joint alignment.";
      }
    }

    function getPermanentSwaps() {
      try {
        const raw = localStorage.getItem('pulse_permanent_swaps');
        if (raw) return JSON.parse(raw) || {};
      } catch(e) {}
      if (window.BAKED_LIVE_STATE?.exercise_preferences?.permanent_swaps && typeof window.BAKED_LIVE_STATE.exercise_preferences.permanent_swaps === 'object') {
        return window.BAKED_LIVE_STATE.exercise_preferences.permanent_swaps;
      }
      return {};
    }

    function savePermanentSwap(origExId, newExId) {
      if (!origExId || !newExId) return;
      const swaps = getPermanentSwaps();
      swaps[origExId] = newExId;
      try {
        localStorage.setItem('pulse_permanent_swaps', JSON.stringify(swaps));
      } catch(e) {}
      if (!window.BAKED_LIVE_STATE) window.BAKED_LIVE_STATE = {};
      if (!window.BAKED_LIVE_STATE.exercise_preferences) window.BAKED_LIVE_STATE.exercise_preferences = {};
      window.BAKED_LIVE_STATE.exercise_preferences.permanent_swaps = swaps;
      syncExercisePreferencesToApi({ permanent_swaps: swaps });
    }

    function removePermanentSwap(origExId) {
      if (!origExId) return;
      const swaps = getPermanentSwaps();
      if (swaps[origExId]) {
        delete swaps[origExId];
        try {
          localStorage.setItem('pulse_permanent_swaps', JSON.stringify(swaps));
        } catch(e) {}
        if (!window.BAKED_LIVE_STATE) window.BAKED_LIVE_STATE = {};
        if (!window.BAKED_LIVE_STATE.exercise_preferences) window.BAKED_LIVE_STATE.exercise_preferences = {};
        window.BAKED_LIVE_STATE.exercise_preferences.permanent_swaps = swaps;
        syncExercisePreferencesToApi({ permanent_swaps: swaps });
      }
    }

    function getHiddenExercises() {
      try {
        const raw = localStorage.getItem('pulse_hidden_exercises');
        if (raw) {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) return list;
        }
      } catch(e) {}
      if (window.BAKED_LIVE_STATE?.exercise_preferences?.hidden_exercises && Array.isArray(window.BAKED_LIVE_STATE.exercise_preferences.hidden_exercises)) {
        return window.BAKED_LIVE_STATE.exercise_preferences.hidden_exercises;
      }
      return [];
    }

    function addHiddenExercise(exId) {
      if (!exId) return;
      const list = getHiddenExercises();
      if (!list.includes(exId)) {
        list.push(exId);
        try {
          localStorage.setItem('pulse_hidden_exercises', JSON.stringify(list));
        } catch(e) {}
        if (!window.BAKED_LIVE_STATE) window.BAKED_LIVE_STATE = {};
        if (!window.BAKED_LIVE_STATE.exercise_preferences) window.BAKED_LIVE_STATE.exercise_preferences = {};
        window.BAKED_LIVE_STATE.exercise_preferences.hidden_exercises = list;
        syncExercisePreferencesToApi({ hidden_exercises: list });
      }
    }

    function unhideAllExercises() {
      try {
        localStorage.removeItem('pulse_hidden_exercises');
      } catch(e) {}
      if (window.BAKED_LIVE_STATE?.exercise_preferences) {
        window.BAKED_LIVE_STATE.exercise_preferences.hidden_exercises = [];
      }
      syncExercisePreferencesToApi({ hidden_exercises: [] });
      showToast("Reset all hidden exercises.");
      if (typeof renderTodayTrainingRecommendations === 'function') {
        renderTodayTrainingRecommendations();
      }
      const hiddenBar = document.getElementById('hiddenExercisesBar');
      if (hiddenBar) hiddenBar.innerHTML = '';
      if (typeof renderSwapOptions === 'function') {
        renderSwapOptions();
      }
    }

    function resolvePreferredExerciseId(exId, family = null, todayKey = null) {
      // 1) Check todayKey in getTodayExerciseSwaps()
      if (todayKey) {
        const todaySwaps = getTodayExerciseSwaps();
        if (todaySwaps[todayKey]) {
          return todaySwaps[todayKey];
        }
      }

      // 2) Check getPermanentSwaps()[exId]
      const permSwaps = getPermanentSwaps();
      if (permSwaps[exId]) {
        return permSwaps[exId];
      }

      // 3) If exId is in getHiddenExercises()
      const hidden = getHiddenExercises();
      if (hidden.includes(exId)) {
        const all = getAllExercises();
        let targetFam = family;
        if (!targetFam) {
          const match = all.find(e => e.id === exId);
          if (match && match.family) targetFam = match.family;
        }
        if (targetFam) {
          const nonHidden = all.find(e => e.family === targetFam && !hidden.includes(e.id) && e.id !== exId);
          if (nonHidden) return nonHidden.id;
        }
        return exId;
      }

      // 4) Otherwise return exId
      return exId;
    }

    let currentArchetypeKey = 'option_a';
    window._userManualArchetype = false;
    let activeWorkoutPlan = [];
    let currentExIdx = 0;

    function getKbSubMode() {
      try {
        const saved = localStorage.getItem('pulse_kb_submode');
        if (saved === 'flow_2h' || saved === 'flow_1h' || saved === 'grinds') return saved;
      } catch(e) {}
      return 'grinds';
    }

    function setKbSubMode(mode) {
      if (typeof inlineTimerState !== 'undefined' && inlineTimerState && inlineTimerState.overtimeActive) {
        if (typeof showToast === 'function') showToast('⏱ Finish or discard overtime first');
        return;
      }
      const valid = (mode === 'flow_2h' || mode === 'flow_1h' || mode === 'grinds') ? mode : 'grinds';
      if (typeof window !== 'undefined') window._userManualKbSubMode = true;
      try { localStorage.setItem('pulse_kb_submode', valid); } catch(e) {}
      loadDailyArchetype('option_kb');
    }
    window.setKbSubMode = setKbSubMode;


    // STATE VARIABLES & FILTER CONTROLS
    let todayFilterLocation = 'all'; // 'all' | 'gym' | 'kb' | 'bodyweight'
    let todayFilterFocus = 'auto'; // 'auto' | 'strength' | 'upper' | 'hinge' | 'conditioning' | 'flush'
    let swapModalMode = 'swap'; // 'swap' | 'add'

    function setTodayWorkoutFilter(type, value) {
      if (type === 'location') todayFilterLocation = value;
      else if (type === 'focus') todayFilterFocus = value;
      renderTodayTrainingRecommendations();
    }

    const masterExercises = [
      {
        id: "barbell_rdl",
        name: "Barbell Romanian Deadlift (RDL)",
        family: "hip_hinge",
        requiredGear: ["barbell"],
        getBaseWeight: () => 70,
        getBaseReps: () => 8,
        rest: "90s",
        cue: "Hips back, neutral cervical spine, explosive glute lockout.",
        rationale: "Heavy posterior chain neural tension. Signals maximum myofibrillar retention in a deficit without overhead clearance issues.",
        setsCount: 4,
        goals: ["recomp", "rdl"]
      },
      {
        id: "barbell_floor_press",
        name: "Barbell Floor Press",
        family: "horizontal_push",
        requiredGear: ["barbell"],
        getBaseWeight: () => 95,
        getBaseReps: () => 6,
        rest: "90s",
        cue: "Elbows touch floor softly at 45°; saves shoulders & protects studio floor.",
        rationale: "Dead-stop removes elastic stretch reflex to build raw concentric push power; transfers directly to push-up strength.",
        setsCount: 4,
        goals: ["recomp", "pushups"]
      },
      {
        id: "barbell_bench_press",
        name: "Barbell Flat Bench Press",
        family: "horizontal_push",
        requiredGear: ["barbell", "bench"],
        getBaseWeight: () => 65,
        getBaseReps: () => 8,
        rest: "90s",
        cue: "Shoulder blades retracted, leg drive, touch lower sternum.",
        rationale: "Full-range chest and tricep recruitment. Highest motor-unit recruitment for upper body horizontal push capacity.",
        setsCount: 4,
        goals: ["recomp", "pushups"]
      },
      {
        id: "weighted_dips",
        name: "Dip Bar Chest & Tricep Dips",
        family: "horizontal_push",
        requiredGear: ["dipbar"],
        getBaseWeight: () => "Body",
        getBaseReps: () => 12,
        rest: "75s",
        cue: "Slight forward torso lean, full tricep lockout at top.",
        rationale: "High-threshold motor unit recruitment for triceps and pec minor; prime kinetic driver to reach 30 unbroken push-ups.",
        setsCount: 3,
        goals: ["pushups", "recomp"]
      },
      {
        id: "barbell_zercher_squat",
        name: "Barbell Zercher Squat",
        family: "squat",
        requiredGear: ["barbell"],
        getBaseWeight: () => 75,
        getBaseReps: () => 10,
        rest: "120s",
        cue: "Bar in crook of elbows, upright torso, deep core brace; zero ceiling clearance needed.",
        rationale: "Deep anterior core brace and knee-dominant loading. Eliminates ceiling collision risk while sparing lumbar spine.",
        setsCount: 3,
        goals: ["recomp", "rdl"]
      },
      {
        id: "barbell_pendlay_row",
        name: "Barbell Bent-Over Pendlay Row",
        family: "pull",
        requiredGear: ["barbell"],
        getBaseWeight: () => 85,
        getBaseReps: () => 8,
        rest: "90s",
        cue: "Torso strictly parallel to floor, explosive pull to upper abdomen.",
        rationale: "Dead-stop row develops lat density and posterior upper-back stability to balance heavy pressing volume and posture.",
        setsCount: 4,
        goals: ["recomp", "rdl"]
      },
      {
        id: "barbell_z_press",
        name: "Floor Seated Barbell Z-Press",
        family: "vertical_push",
        requiredGear: ["barbell", "lowceiling"],
        getBaseWeight: () => 45,
        getBaseReps: () => 10,
        rest: "60s",
        cue: "Seated on floor with legs straight; builds strict core & keeps bar safely below ceiling.",
        rationale: "Eliminates leg drive, forcing pure deltoid and core anti-extension. Perfectly stays below studio ceiling height.",
        setsCount: 3,
        goals: ["recomp", "pushups"]
      },
      {
        id: "db_press",
        name: "Dumbbell Chest Floor Press",
        family: "horizontal_push",
        requiredGear: ["db"],
        getBaseWeight: () => gearConfig.db.weight,
        getBaseReps: () => {
          const w = parseInt(String(gearConfig.db.weight || '').replace(/^2\s*[×x]\s*/i, '')) || 22;
          return w <= 10 ? 18 : w <= 16 ? 12 : 8;
        },
        rest: "75s",
        cue: "Palms at 45°, deliberate pause at floor, explosive press to lockout.",
        rationale: "Independent unilateral stabilizer control. Adapts reps to your chosen dumbbell weight.",
        setsCount: 4,
        goals: ["pushups", "recomp"]
      },
      {
        id: "kb_swings",
        name: "Kettlebell Two-Hand Swings",
        family: "hip_hinge",
        requiredGear: ["kb"],
        getBaseWeight: () => gearConfig.kb.weight,
        getBaseReps: () => {
          const w = parseInt(gearConfig.kb.weight) || 24;
          return w <= 12 ? 25 : w <= 20 ? 20 : 15;
        },
        rest: "60s",
        cue: "Violent hip hinge, glute contraction at top, bell floats weightless.",
        rationale: "Ballistic posterior chain power. Rapid hip extension reinforces RDL motor patterns.",
        setsCount: 4,
        goals: ["recomp", "rdl", "work_capacity"]
      },
      {
        id: "slam_ball_slams",
        name: "Rotational Slam Ball Slams",
        family: "hip_hinge",
        requiredGear: ["slamball"],
        getBaseWeight: () => gearConfig.slamball.weight,
        getBaseReps: () => {
          const w = parseInt(gearConfig.slamball.weight) || 10;
          return w <= 5 ? 20 : w <= 10 ? 15 : 12;
        },
        rest: "45s",
        cue: "Full overhead extension, throw through the floor with maximal core torque.",
        rationale: "Triple extension hip hinge into aggressive abdominal flexion. Explosive conditioning power without joint impact.",
        setsCount: 4,
        goals: ["work_capacity", "recomp"]
      },
      {
        id: "speed_rope_intervals",
        name: "Speed Rope Intervals",
        family: "cardio",
        format: "interval",
        workSec: 45,
        restSec: 15,
        rounds: 6,
        requiredGear: ["speedrope"],
        getBaseWeight: () => "Rope",
        getBaseReps: () => "45s",
        rest: "15s",
        cue: "Wrists rotate tight near hips, light bounce on balls of feet. Stay relaxed in shoulders.",
        rationale: "Calf stiffness, Achilles reactivity, and fast-twitch cardiovascular conditioning. Time-based intervals scale density cleanly.",
        setsCount: 6,
        goals: ["work_capacity", "recomp"]
      },
      {
        id: "emom_hybrid_10",
        name: "10-Min Hybrid EMOM (Swings + Rope)",
        family: "cardio",
        format: "emom",
        workSec: 60,
        restSec: 0,
        rounds: 10,
        requiredGear: [],
        getBaseWeight: () => "KB / Rope",
        getBaseReps: () => "10m EMOM",
        rest: "EMOM",
        flowSteps: [
          '12 KB Swings (Odd Min)',
          '10 Push-Ups or 8 Goblet Squats (Even Min)'
        ],
        cue: "Odd Mins: 15 KB Swings (or 15 Air Squats) • Even Mins: 45s Speed Rope (or High Knees). Rest remainder of each minute.",
        rationale: "Every-Minute-On-the-Minute pacing builds aerobic power and repeatable work capacity while capping systemic CNS fatigue.",
        setsCount: 10,
        goals: ["work_capacity", "recomp", "kb_strength"]
      },
      {
        id: "amrap_hybrid_10",
        name: "10-Min Engine AMRAP",
        family: "cardio",
        format: "amrap",
        durationSec: 600,
        rounds: 1,
        requiredGear: [],
        getBaseWeight: () => "Body / KB",
        getBaseReps: () => "10:00 AMRAP",
        rest: "Continuous",
        flowSteps: [
          '10 KB Swings',
          '8 Goblet Squats',
          '6 Push-Ups',
          '10m Bear Crawl / 20s Plank'
        ],
        cue: "Cycle cleanly: 10 KB Swings + 10 Push-Ups + 40 Speed Rope Skips. Log each completed round.",
        rationale: "Continuous density benchmark that tracks total rounds completed over time for measurable metabolic progression.",
        setsCount: 1,
        goals: ["work_capacity", "recomp"]
      },
      {
        id: "tabata_rope_core",
        name: "Tabata Conditioning (20s / 10s × 8)",
        family: "cardio",
        format: "interval",
        workSec: 20,
        restSec: 10,
        rounds: 8,
        requiredGear: [],
        getBaseWeight: () => "Rope / Body",
        getBaseReps: () => "20s/10s",
        rest: "10s",
        cue: "Max crisp effort for 20s (speed rope, mountain climbers, or shadow boxing), 10s nasal reset.",
        rationale: "4-minute VO2max & glycolytic spike with minimal joint wear and high EPOC afterburn.",
        setsCount: 8,
        goals: ["work_capacity", "recomp"]
      },
      {
        id: "for_time_kb_chipper",
        name: "For-Time Conditioning Chipper",
        family: "cardio",
        format: "for_time",
        durationSec: 720,
        rounds: 3,
        requiredGear: [],
        getBaseWeight: () => "KB / Body",
        getBaseReps: () => "3 RFT",
        rest: "For Time",
        flowSteps: [
          '30 KB Swings',
          '25 Goblet Squats',
          '20 Push-Ups',
          '15 1H KB Rows (Each Side)',
          '30 KB Swings'
        ],
        cue: "3 Rounds For Time (12m cap): 20 KB Swings + 15 Goblet Squats + 60s Speed Rope.",
        rationale: "High-output threshold test measuring total completion time as an objective conditioning benchmark.",
        setsCount: 1,
        goals: ["work_capacity", "recomp", "kb_strength"]
      },
      {
        id: "kb_flow_2h_out_about",
        name: "2H Out & About 9-Move Flow (30m AMRAP)",
        family: "cardio",
        format: "kb_flow",
        handMode: "2h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 55,
        kbRepsPerRound: 45,
        flowSteps: [
          "5 Bent-Over Rows",
          "5 Cleans",
          "5 Swings",
          "5 Goblet Squats",
          "5 Bicep Curls",
          "5 OH Tricep Ext",
          "5 Standing Pullovers",
          "10 Hip-to-Halos",
          "10 Push-Ups"
        ],
        cue: "Double-handed unbroken flow: 5 Rows → 5 Cleans → 5 Swings → 5 Goblet Squats → 5 Curls → 5 OH Tricep Ext → 5 Pullovers → 10 Hip-to-Halos → 10 Push-Ups. Then complete your repeating bodyweight intermission (or rest 60s).",
        rationale: "55-rep full-body continuous chain (900 kg KB tonnage/round at 20kg + 10 push-ups) maximizing caloric density, grip endurance, and lean mass retention anywhere.",
        setsCount: 1,
        goals: ["kb_strength", "work_capacity", "recomp", "pushups"]
      },
      {
        id: "kb_flow_2h_tactical_upper",
        name: "2H Tactical Upper & Push-Up Engine Flow",
        family: "cardio",
        format: "kb_flow",
        handMode: "2h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 38,
        kbRepsPerRound: 28,
        flowSteps: [
          "5 Bent-Over Rows",
          "5 Crush Floor Press",
          "5 OH Tricep Ext",
          "5 Crush Bicep Curls",
          "8 Alt Reverse Goblet Lunges",
          "10 Bell-Tap Push-Ups"
        ],
        cue: "Squeeze the bell horns hard on floor press and curls; finish each round with 10 crisp push-ups before your intermission.",
        rationale: "Targets chest, triceps, lats, and push-up endurance without needing a bench or high ceiling.",
        setsCount: 1,
        goals: ["pushups", "kb_strength", "recomp"]
      },
      {
        id: "kb_flow_2h_gladiator_post",
        name: "2H Gladiator Posterior & Trunk Flow",
        family: "cardio",
        format: "kb_flow",
        handMode: "2h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 38,
        kbRepsPerRound: 38,
        flowSteps: [
          "8 Two-Hand Swings",
          "6 Slow KB RDLs",
          "6 Goblet Kang Squats",
          "8 Hip-to-Halos",
          "10 Plank KB Pull-Throughs"
        ],
        cue: "Explosive swings into slow 3-second eccentric RDLs; lock ribs down during halos and pull-throughs.",
        rationale: "Posterior-chain and anti-rotation fat-loss flow sparing shoulders while reinforcing RDL hinge power.",
        setsCount: 1,
        goals: ["rdl", "work_capacity", "recomp"]
      },
      {
        id: "kb_flow_2h_pyramid_1_5",
        name: "2H 1-to-5 Pyramid Ladder Flow",
        family: "cardio",
        format: "kb_flow",
        handMode: "2h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 75,
        kbRepsPerRound: 60,
        flowSteps: [
          "1-2-3-4-5 Bent-Over Rows",
          "1-2-3-4-5 Dead Cleans",
          "1-2-3-4-5 Two-Hand Swings",
          "1-2-3-4-5 Goblet Squats",
          "1-2-3-4-5 Push-Ups"
        ],
        cue: "Do 1 rep of each move, then 2 of each, 3, 4, and 5 (= 1 macro-round of 75 reps) before your intermission.",
        rationale: "Ascending ladder pacing prevents early grip burnout during 30-minute AMRAPs while stacking 75 total reps per round.",
        setsCount: 1,
        goals: ["work_capacity", "recomp", "pushups"]
      },
      {
        id: "kb_flow_2h_overhead_atlas",
        name: "2H Atlas Overhead Press & Hold Flow (30m AMRAP)",
        family: "cardio",
        format: "kb_flow",
        handMode: "2h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 40,
        kbRepsPerRound: 40,
        flowSteps: [
          "5 Two-Hand Swings",
          "5 Goblet Cleans",
          "5 Crush-Grip Strict OH Press",
          "15s Overhead Lockout March",
          "5 Overhead Goblet Squats",
          "5 Two-Hand Pullovers / Halos",
          "10s Overhead Static Hold"
        ],
        cue: "Open-ceiling overhead chain: press straight overhead, stack biceps by ears on the 15s lockout march & OH squats, then lock ribs down on the final 10s hold.",
        rationale: "Double-handed vertical pressing + overhead isometric bracing builds deltoid stamina, thoracic extension, and deep core tension.",
        setsCount: 1,
        goals: ["kb_strength", "work_capacity", "recomp", "pushups"]
      },
      {
        id: "kb_flow_2h_thruster_engine",
        name: "2H Thruster & Overhead Carry Engine (30m AMRAP)",
        family: "cardio",
        format: "kb_flow",
        handMode: "2h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 36,
        kbRepsPerRound: 36,
        flowSteps: [
          "6 Two-Hand Swings",
          "6 Goblet Thrusters (Squat → OH Press)",
          "20s Overhead Lockout Walk / March",
          "6 Bent-Over Gorilla Rows",
          "6 Crush-Grip Push Press",
          "6 Overhead Reverse Lunges (3L / 3R)"
        ],
        cue: "Drive leg power straight through the bell on thrusters and push presses, then hold tall overhead on the 20s walk/march and reverse lunges.",
        rationale: "Combines triple-extension thrusters with overhead locomotion for high caloric output and upper-back/tricep strength.",
        setsCount: 1,
        goals: ["work_capacity", "kb_strength", "recomp"]
      },
      {
        id: "kb_flow_2h_skyline_ladder",
        name: "2H Skyline Overhead Press Ladder (2-4-6)",
        family: "cardio",
        format: "kb_flow",
        handMode: "2h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 48,
        kbRepsPerRound: 48,
        flowSteps: [
          "2-4-6 Two-Hand Swings",
          "2-4-6 Crush-Grip Overhead Press",
          "2-4-6 Goblet Squats",
          "2-4-6 Overhead Tricep Extensions",
          "15s Overhead Lockout Hold After Each Rung"
        ],
        cue: "Run 2 reps of each + 15s OH hold, then 4 reps + 15s OH hold, then 6 reps + 15s OH hold to complete 1 Skyline round.",
        rationale: "2-4-6 ladder keeps strict pressing quality sharp under fatigue while accumulating serious overhead time-under-tension.",
        setsCount: 1,
        goals: ["kb_strength", "pushups", "recomp"]
      },
      {
        id: "kb_flow_2h_swing_skip_gauntlet",
        name: "Swing, Rotational Press & Skip Gauntlet (30m)",
        family: "cardio",
        format: "kb_flow",
        handMode: "2h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m Gauntlet",
        rest: "60s",
        repsPerRound: 154,
        kbRepsPerRound: 100,
        flowSteps: [
          "3 × (10 Russian Swings + 10 American Swings) • ~1m rest",
          "2 min Skipping",
          "2 × (10 Rotational Clean & Press L + 10 R) • 1m rest between sides",
          "2 min Skipping",
          "3 × (6 Center + 6 Left + 6 Right Reachovers) • ~1m rest",
          "2 min Skipping (Finisher)"
        ],
        cue: "Hybrid interval gauntlet with ~1-minute rests: drive crisp hip-snap on swings, rotate smoothly through clean-and-press, control ribs/obliques on reachovers, and push pace on each 2-minute skip block.",
        rationale: "Tri-planar metabolic conditioning pairing hinge power (60 swings), rotational unilateral overhead strength (40 presses), oblique control (54 reachovers), and 6 minutes of plyometric skipping (~2,000 kg KB tonnage @ 20kg).",
        setsCount: 1,
        goals: ["work_capacity", "recomp", "kb_strength"]
      },
      {
        id: "kb_flow_1h_armor_chain",
        name: "1H Armor & Athletic Chain (5L → 5R)",
        family: "cardio",
        format: "kb_flow",
        handMode: "1h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 60,
        kbRepsPerRound: 60,
        flowSteps: [
          "5 1H Row (L)",
          "5 1H Clean (L)",
          "5 1H Swing (L)",
          "5 Racked Squat (L)",
          "5 Strict/Push Press (L)",
          "5 OH Reverse Lunge (L)",
          "Switch Hand → Repeat 5R"
        ],
        cue: "Complete all 30 reps on Left without setting the bell down, switch hands via a crisp swing, then complete all 30 reps on Right.",
        rationale: "Unilateral anti-rotation loading challenges obliques, grip, and shoulder stability while keeping heart rate in Zone 3.",
        setsCount: 1,
        goals: ["kb_strength", "work_capacity", "recomp"]
      },
      {
        id: "kb_flow_1h_viking_warrior",
        name: "1H Viking Warrior Conditioning (5L → 5R)",
        family: "cardio",
        format: "kb_flow",
        handMode: "1h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 50,
        kbRepsPerRound: 50,
        flowSteps: [
          "5 1H Swings (L)",
          "5 1H High Pulls (L)",
          "5 Tactical Cleans (L)",
          "5 Push Presses (L)",
          "5 Racked Reverse Lunges (L)",
          "Hand-to-Hand Switch → 5R"
        ],
        cue: "Ballistic hip snap from swings into high pulls and cleans; catch smoothly in the rack before pressing.",
        rationale: "High VO2-max ballistic unilateral chain built for maximum fat oxidation and forearm stamina.",
        setsCount: 1,
        goals: ["work_capacity", "recomp"]
      },
      {
        id: "kb_flow_1h_dan_john_grind",
        name: "1H Dan John Armor + Grind (L → R)",
        family: "cardio",
        format: "kb_flow",
        handMode: "1h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 32,
        kbRepsPerRound: 32,
        flowSteps: [
          "5 1H Gorilla Rows (L)",
          "4 1H Cleans (L)",
          "3 Strict Presses (L)",
          "4 Front Rack Squats (L)",
          "30s Suitcase March (L)",
          "Switch → Repeat Right"
        ],
        cue: "Heavy strict grind sequence; finish each side with a tall-posture 30s suitcase march before switching.",
        rationale: "Gold-standard single-bell hypertrophy and trunk bracing complex for retaining lean mass in a deficit.",
        setsCount: 1,
        goals: ["kb_strength", "recomp"]
      },
      {
        id: "kb_flow_1h_combat_core",
        name: "1H Rotational Combat & Core (5L → 5R)",
        family: "cardio",
        format: "kb_flow",
        handMode: "1h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 56,
        kbRepsPerRound: 48,
        flowSteps: [
          "5 Staggered 1H RDL (L)",
          "5 Clean-to-Thruster (L)",
          "5 Racked Side Bend / Windmill (L)",
          "5 Hand-to-Hand Swings",
          "Repeat L/R + 8 Renegade Row+Push-Ups"
        ],
        cue: "Control the hinge and rotational core tension; keep hips square during the finishing renegade row + push-up combo.",
        rationale: "Rotational athletic core stability paired with push-up density.",
        setsCount: 1,
        goals: ["work_capacity", "recomp", "pushups"]
      },
      {
        id: "kb_flow_1h_waiter_iron",
        name: "1H Iron Waiter Press & Overhead Carry (L → R)",
        family: "cardio",
        format: "kb_flow",
        handMode: "1h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 42,
        kbRepsPerRound: 42,
        flowSteps: [
          "5 1H Swings (L)",
          "5 1H Cleans (L)",
          "5 1H Strict Overhead Press (L)",
          "20s 1H Waiter Overhead Walk / March (L)",
          "4 1H Overhead Reverse Lunges (L)",
          "Switch Hand → Repeat Full Chain (R)"
        ],
        cue: "Press smoothly to full lockout with palm facing forward and bicep by ear, hold steady through the 20s Waiter walk and reverse lunges, then switch hands.",
        rationale: "Open-ceiling single-arm overhead endurance + Waiter carry packs cuff stability, oblique bracing, and shoulder strength into every round.",
        setsCount: 1,
        goals: ["kb_strength", "work_capacity", "recomp"]
      },
      {
        id: "kb_flow_1h_snatch_lockout",
        name: "1H Valkyrie Snatch & Overhead Hold Flow (L → R)",
        family: "cardio",
        format: "kb_flow",
        handMode: "1h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 44,
        kbRepsPerRound: 44,
        flowSteps: [
          "5 1H Swings (L)",
          "5 1H High Pulls (L)",
          "5 1H Snatches → 2s Pause Lockout (L)",
          "4 1H Overhead Press or Push Press (L)",
          "15s Overhead Static Hold + 3 Windmills (L)",
          "Switch Hand → Repeat Full Chain (R)"
        ],
        cue: "Punch through the bell handle at eye level so each snatch lands softly overhead with a crisp 2-second lockout before the windmill & static hold.",
        rationale: "High-power posterior chain drive into dynamic overhead deceleration and rotator-cuff/thoracic control.",
        setsCount: 1,
        goals: ["work_capacity", "recomp", "kb_strength"]
      },
      {
        id: "kb_flow_1h_turkish_titan",
        name: "1H Titan Press, Half-Get-Up & OH Squat Flow (L → R)",
        family: "cardio",
        format: "kb_flow",
        handMode: "1h",
        durationSec: 1800,
        defaultWeight: "20kg",
        requiredGear: ["kb"],
        getBaseWeight: () => "20kg",
        getBaseReps: () => "30m AMRAP",
        rest: "Intermission",
        repsPerRound: 34,
        kbRepsPerRound: 34,
        flowSteps: [
          "4 1H Cleans (L)",
          "4 1H Clean & Push Press (L)",
          "3 1H Overhead Squats (or Front Rack) (L)",
          "15s 1H Overhead Lockout Hold (L)",
          "2 Half Turkish Get-Ups (L) + 4 1H Rows (L)",
          "Switch Hand → Repeat Full Chain (R)"
        ],
        cue: "Keep vertical forearm alignment on clean-and-press, sink smoothly under the locked-out bell on OH squats, then finish with controlled half get-ups.",
        rationale: "Total-body strength-endurance complex blending overhead pressing, deep overhead stability, and unilateral hinge pulling.",
        setsCount: 1,
        goals: ["kb_strength", "recomp", "rdl"]
      },
      {
        id: "pushups_renegade",
        name: "Floor Push-ups (Tempo 3-0-1)",
        family: "horizontal_push",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => 18,
        rest: "60s",
        cue: "Hands under shoulders, screw palms into floor, hollow-body glute squeeze.",
        rationale: "Controlled eccentric tempo builds chest density, core tension, and muscular endurance toward the 30-rep unbroken goal.",
        setsCount: 3,
        goals: ["pushups", "recomp", "work_capacity"]
      },
      {
        id: "kb_clean_and_strict_press",
        name: "Heavy Kettlebell Single-Arm Clean & Strict Press",
        family: "vertical_push",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "24kg",
        getBaseReps: () => 6,
        rest: "75s",
        cue: "Crush grip the bell, clean smoothly to rack, strict vertical drive without knee dip; brace abdominal wall.",
        rationale: "Unilateral overhead mechanical tension and core anti-lateral flexion. Replaces barbell overhead pressing while protecting ceiling clearance and sparing lower back.",
        setsCount: 4,
        goals: ["recomp", "pushups", "work_capacity", "kb_strength"]
      },
      {
        id: "kb_heavy_rdl",
        name: "Heavy Kettlebell Romanian Deadlift (RDL)",
        family: "hip_hinge",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "32kg",
        getBaseReps: () => 10,
        rest: "75s",
        cue: "Hips push back, neutral spine, explode through glutes and hamstrings to lockout.",
        rationale: `Peak posterior chain tension without barbell axial spine loading. Direct transfer to hamstring remodeling and protecting ${(window.athleteProfile && Number.isFinite(Number(window.athleteProfile.leanMassKg)) && Number(window.athleteProfile.leanMassKg) > 0) ? (Number(window.athleteProfile.leanMassKg).toFixed(1) + ' kg ') : ''}lean mass.`,
        setsCount: 4,
        goals: ["recomp", "rdl", "kb_strength"]
      },
      {
        id: "kb_goblet_floor_press",
        name: "Heavy Kettlebell Floor Press (Single-Arm / Goblet)",
        family: "horizontal_push",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "24kg",
        getBaseReps: () => 10,
        rest: "75s",
        cue: "Elbow touches floor at 45°, deliberate pause to eliminate momentum, explosive chest and tricep drive.",
        rationale: "Concentric upper-body pushing power. Develops pectorals and triceps directly transferable to push-up unbroken capacity.",
        setsCount: 4,
        goals: ["pushups", "recomp", "kb_strength"]
      },
      {
        id: "kb_gorilla_row",
        name: "Heavy Kettlebell Gorilla Row (Alternating Dead-Stop)",
        family: "pull",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "24kg",
        getBaseReps: () => 8,
        rest: "75s",
        cue: "Hinged flat back, drive elbow to hip, squeeze lat at apex without torso rotation.",
        rationale: "Dead-stop row recruits lats, rhomboids, and rear delts to stabilize posture and balance pressing volume.",
        setsCount: 4,
        goals: ["recomp", "rdl", "kb_strength"]
      },
      {
        id: "kb_front_rack_squat",
        name: "Heavy Kettlebell Front Rack Squat",
        family: "squat",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "24kg",
        getBaseReps: () => 10,
        rest: "90s",
        cue: "Bell held tight in rack, vertical torso, drive knees outward, push floor away through midfoot.",
        rationale: "Anterior core brace and quadricep stimulus without knee shear or spinal compression.",
        setsCount: 3,
        goals: ["recomp", "kb_strength"]
      },
      {
        id: "kb_suitcase_carry",
        name: "Heavy Kettlebell Suitcase Carry / March",
        family: "core_carry",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "24kg",
        getBaseReps: () => "45s",
        rest: "60s",
        cue: "Stand tall, do not tilt shoulders, brace oblique wall against pull.",
        rationale: "High-torque anti-lateral flexion and grip strength. Transfers directly to hybrid functional resilience.",
        setsCount: 3,
        goals: ["work_capacity", "recomp", "kb_strength"]
      },
      {
        id: "barbell_squat",
        name: "Barbell Back Squat",
        family: "squat",
        requiredGear: ["barbell"],
        getBaseWeight: () => 100,
        getBaseReps: () => 8,
        rest: "120s",
        cue: "Chest up, knees track over toes, drive through midfoot.",
        rationale: "Maximal mechanical tension to quadriceps and adductors.",
        setsCount: 4,
        goals: ["recomp", "rdl"]
      },
      {
        id: "zone2_flush",
        name: "Incline Cadence Walk / Ruck (Zone 2)",
        family: "cardio",
        requiredGear: [],
        getBaseWeight: () => "Body / Pack",
        getBaseReps: () => "20 min",
        rest: "60s",
        cue: "Nasal breathing only; gentle rhythmic hip and ankle propulsion (HR 105–120 bpm).",
        rationale: "Promotes venous return, clears blood lactate, and stimulates pure mitochondrial fat oxidation.",
        setsCount: 1,
        goals: ["flush", "work_capacity"]
      },
      {
        id: "knee_tke",
        name: "Banded Terminal Knee Extensions (TKE)",
        family: "squat",
        requiredGear: [],
        getBaseWeight: () => "Band",
        getBaseReps: () => 20,
        rest: "45s",
        cue: "Loop band behind knee; drive heel down and lock vastus medialis hard.",
        rationale: "Increases knee joint synovial fluid circulation and restores patellar tracking after plyometric loading.",
        setsCount: 3,
        goals: ["recomp", "flush"]
      },
      {
        id: "glute_bridge_hold",
        name: "Glute Bridge Isometric & Walkouts",
        family: "hip_hinge",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => 15,
        rest: "45s",
        cue: "Squeeze glutes hard at top; decompress anterior hip flexors from running.",
        rationale: "Awakens dormant gluteal fibers, stabilizes pelvis, and decompresses lumbar spine.",
        setsCount: 3,
        goals: ["recomp", "flush"]
      },
      {
        id: "deadbug_hold",
        name: "Deadbug Anti-Extension Core Brace",
        family: "pull",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => "45s",
        rest: "45s",
        cue: "Press lumbar spine flat into floor; prevent any lower back arching.",
        rationale: "Deep transverse abdominis activation without spinal flexion or compressive shear.",
        setsCount: 3,
        goals: ["recomp", "flush"]
      },
      {
        id: "thoracic_openers",
        name: "Side-Lying Thoracic Open Book Rotations",
        family: "mobility",
        requiredGear: [],
        getBaseWeight: () => "Bodyweight",
        getBaseReps: () => "60s",
        rest: "30s",
        cue: "Pin knees together at 90°; rotate thoracic spine and follow top hand with eyes without hips shifting.",
        rationale: "Restores rotational mobility in the mid-spine, unlocks ribcage breathing, and relieves anterior shoulder tension.",
        setsCount: 2,
        goals: ["flush", "recomp"]
      },
      {
        id: "couch_stretch_flow",
        name: "Couch Stretch & Hip Flexor Decompression",
        family: "mobility",
        requiredGear: [],
        getBaseWeight: () => "Bodyweight",
        getBaseReps: () => "60s",
        rest: "30s",
        cue: "Squeeze glute on rear leg; stay tall through torso without hyperextending lumbar spine.",
        rationale: "Lengthens hypertonic psoas and rectus femoris from sitting and high step volume, protecting knees and low back.",
        setsCount: 2,
        goals: ["flush", "recomp"]
      },
      {
        id: "narrow_pushups",
        name: "Narrow / Close-Grip Push-Ups",
        family: "horizontal_push",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => 12,
        setsCount: 3,
        rest: "60s",
        cue: "Elbows tucked tight against ribs; drive through palms and lock triceps at peak.",
        rationale: "Tricep-biased horizontal press progression building lockout strength for higher unbroken push-up totals.",
        goals: ["recomp", "pushups"]
      },
      {
        id: "incline_pushups",
        name: "Incline Push-Ups (Hands Elevated)",
        family: "horizontal_push",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => 15,
        setsCount: 3,
        rest: "60s",
        cue: "Hands on elevated bench or box; maintain strict hollow plank, touch chest softly.",
        rationale: "Horizontal push regression reducing load percentage to accumulate high clean volume and groove movement mechanics.",
        goals: ["recomp", "pushups"]
      },
      {
        id: "bench_dips",
        name: "Bench / Box Tricep Dips",
        family: "horizontal_push",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => 12,
        setsCount: 3,
        rest: "60s",
        cue: "Torso upright, shoulders depressed away from ears, press through heels of hands to lockout.",
        rationale: "Triceps and anterior deltoid regression developing vertical-plane push resilience with scalable lever arm.",
        goals: ["recomp", "pushups"]
      },
      {
        id: "db_close_grip_press",
        name: "Dumbbell Close-Grip Floor Press",
        family: "horizontal_push",
        requiredGear: ["dumbbells"],
        getBaseWeight: () => (gearConfig.dumbbells && gearConfig.dumbbells.weight) || "2×20kg",
        getBaseReps: () => 10,
        setsCount: 3,
        rest: "75s",
        cue: "Keep bells touching and elbows brushing ribcage to floor; press straight up with chest tension.",
        rationale: "Neutral-grip tricep and inner-chest overload sparing shoulder capsule while transferring directly to pushing volume.",
        goals: ["recomp", "pushups"]
      },
      {
        id: "db_rdl",
        name: "Dumbbell Romanian Deadlift (RDL)",
        family: "hip_hinge",
        requiredGear: ["dumbbells"],
        getBaseWeight: () => (gearConfig.dumbbells && gearConfig.dumbbells.weight) || "2×22kg",
        getBaseReps: () => 10,
        setsCount: 4,
        rest: "75s",
        cue: "Hinge at hips, keep dumbbells grazing thighs, squeeze hamstrings and glutes to stand tall.",
        rationale: "Bilateral posterior chain hinge with dumbbells allowing personalized wrist rotation and low lumbar sheer.",
        goals: ["recomp", "rdl"]
      },
      {
        id: "single_leg_rdl",
        name: "Single-Leg KB / DB Romanian Deadlift",
        family: "hip_hinge",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "24kg",
        getBaseReps: () => 8,
        setsCount: 3,
        rest: "60s",
        cue: "Hinge on working hip, kick back leg straight like a pendulum, keep pelvis square to floor.",
        rationale: "Unilateral hip hinge addressing pelvic asymmetry, stabilizing foot arch, and loading hamstrings with zero spinal compression.",
        goals: ["recomp", "rdl"]
      },
      {
        id: "hip_thrust_weighted",
        name: "Barbell / KB Glute Bridge / Hip Thrust",
        family: "hip_hinge",
        requiredGear: ["barbell"],
        getBaseWeight: () => 60,
        getBaseReps: () => 10,
        setsCount: 4,
        rest: "75s",
        cue: "Upper back on bench or box, drive through mid-heels, lock hips at 180° with posterior pelvic tilt.",
        rationale: "Maximum gluteus maximus mechanical tension at shortened peak contraction with minimal knee shear.",
        goals: ["recomp", "rdl"]
      },
      {
        id: "goblet_squat",
        name: "Kettlebell / DB Goblet Squat",
        family: "squat",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "24kg",
        getBaseReps: () => 12,
        setsCount: 3,
        rest: "75s",
        cue: "Hold bell close to chest, vertical spine, spread floor with feet and descend between hips.",
        rationale: "Anterior loaded squat pattern grooving upright torso posture and quadricep hypertrophy without spinal loading.",
        goals: ["recomp", "work_capacity"]
      },
      {
        id: "split_squat",
        name: "Bodyweight / DB Bulgarian Split Squat",
        family: "squat",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => 10,
        setsCount: 3,
        rest: "75s",
        cue: "Rear foot on bench/box, descend straight down until front thigh is parallel, push through front heel.",
        rationale: "High unilateral quad and glute recruitment eliminating bilateral compensations while saving lower back.",
        goals: ["recomp", "work_capacity"]
      },
      {
        id: "box_step_ups",
        name: "Controlled Step-Ups",
        family: "squat",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => 12,
        setsCount: 3,
        rest: "60s",
        cue: "Drive purely through front foot on box; control 2-second eccentric descent without bouncing off floor.",
        rationale: "Knee-friendly concentric-dominant knee extension building single-leg power and glute medius stability.",
        goals: ["recomp", "flush"]
      },
      {
        id: "db_single_arm_row",
        name: "Single-Arm Dumbbell Row",
        family: "pull",
        requiredGear: ["dumbbells"],
        getBaseWeight: () => (gearConfig.dumbbells && gearConfig.dumbbells.weight) || "22kg",
        getBaseReps: () => 10,
        setsCount: 4,
        rest: "75s",
        cue: "Flat back braced on bench or knee, pull elbow towards hip pocket, pause and squeeze lat at peak.",
        rationale: "Unilateral horizontal pull eliminating lat asymmetry, protecting lumbar spine, and strengthening scapular retractors.",
        goals: ["recomp", "pullups"]
      },
      {
        id: "inverted_row",
        name: "Bodyweight / Bar Inverted Row",
        family: "pull",
        requiredGear: ["barbell"],
        getBaseWeight: () => "Body",
        getBaseReps: () => 10,
        setsCount: 3,
        rest: "60s",
        cue: "Straight rigid plank bodyline, pull sternum to bar, pinch shoulder blades together at top.",
        rationale: "Bodyweight horizontal pull building upper back thickness and rhomboid/rear delt endurance without lumbar loading.",
        goals: ["recomp", "pullups"]
      },
      {
        id: "band_pull_aparts",
        name: "Banded Face Pulls / Pull-Aparts",
        family: "pull",
        requiredGear: [],
        getBaseWeight: () => "Band",
        getBaseReps: () => 15,
        setsCount: 3,
        rest: "45s",
        cue: "Arms locked straight, pull band horizontally across chest until it touches sternum, control return.",
        rationale: "Postural scapular retraction and rotator cuff activation counteracting forward-shoulder posture and bench press volume.",
        goals: ["flush", "recomp"]
      },
      {
        id: "half_kneeling_kb_press",
        name: "Half-Kneeling Single-Arm KB/DB Press",
        family: "vertical_push",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "20kg",
        getBaseReps: () => 8,
        setsCount: 3,
        rest: "60s",
        cue: "Down knee glute squeezed tight, vertical torso, press bell overhead without rib flare or lumbar arch.",
        rationale: "Unilateral vertical pressing enforcing anti-extension core stability and pristine glenohumeral mechanics.",
        goals: ["recomp", "kb_strength"]
      },
      {
        id: "pike_pushups",
        name: "Pike Push-Ups (Shoulder Focus)",
        family: "vertical_push",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => 10,
        setsCount: 3,
        rest: "60s",
        cue: "Hips high in inverted V, head moves forward of hands in tripod pattern, press floor away to lockout.",
        rationale: "Bodyweight overhead pressing progression loading anterior deltoids and upper pecs with zero equipment.",
        goals: ["recomp", "pushups"]
      },
      {
        id: "plank_shoulder_taps",
        name: "Hollow Plank Shoulder Taps",
        family: "core_carry",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => 20,
        setsCount: 3,
        rest: "45s",
        cue: "Feet slightly wider than hips, tap opposite shoulder without hips rocking or rotating.",
        rationale: "High-level anti-rotational core stability and shoulder girdle endurance essential for athletic carryover.",
        goals: ["recomp", "work_capacity"]
      },
      {
        id: "farmers_walk",
        name: "Heavy Dual Farmer's Walk",
        family: "core_carry",
        requiredGear: ["dumbbells"],
        getBaseWeight: () => (gearConfig.dumbbells && gearConfig.dumbbells.weight) || "2×24kg",
        getBaseReps: () => "45s",
        setsCount: 3,
        rest: "60s",
        cue: "Stand tall, ribcage pinned down, take small brisk heel-to-toe strides with immovable core brace.",
        rationale: "Full-body structural integrity, trapezius overload, and crushing grip work capacity.",
        goals: ["work_capacity", "recomp"]
      },
      {
        id: "landmine_press",
        name: "Half-Kneeling Bar Landmine Press",
        family: "horizontal_push",
        requiredGear: ["barbell", "landmine"],
        getBaseWeight: () => 30,
        getBaseReps: () => 10,
        setsCount: 4,
        rest: "75s",
        cue: "Half-kneeling with rear glute squeezed, press bar end up along natural arc without lumbar arch.",
        rationale: "Joint-friendly angled upper-chest, deltoid, and tricep press using the 20kg bar landmine; spares shoulders, elbows, and low ceilings.",
        goals: ["recomp", "pushups"]
      },
      {
        id: "landmine_row",
        name: "Barbell Landmine Row (Meadows / T-Bar)",
        family: "pull",
        requiredGear: ["barbell", "landmine"],
        getBaseWeight: () => 40,
        getBaseReps: () => 10,
        setsCount: 4,
        rest: "75s",
        cue: "Staggered stance braced over loaded sleeve, drive elbow toward hip pocket with strict 1s lat squeeze.",
        rationale: "High-tension upper-back and lat builder using the bar landmine with lower lumbar shear and neutral wrist/elbow mechanics.",
        goals: ["recomp", "rdl"]
      },
      {
        id: "pull_ups",
        name: "Pull-Up Bar Pull-Ups / Chin-Ups",
        family: "pull",
        requiredGear: ["pullupbar"],
        getBaseWeight: () => "Body",
        getBaseReps: () => 8,
        setsCount: 4,
        rest: "90s",
        cue: "Full dead-hang stretch, depress scapulae, drive elbows down to ribs until chin clears bar.",
        rationale: "Gold-standard vertical pull for lat width, upper-back thickness, and relative bodyweight strength.",
        goals: ["recomp", "pullups"]
      },
      {
        id: "barbell_yates_row",
        name: "Barbell Reverse-Grip Row (Yates Row)",
        family: "pull",
        requiredGear: ["barbell"],
        getBaseWeight: () => 75,
        getBaseReps: () => 10,
        setsCount: 4,
        rest: "90s",
        cue: "Supinated (underhand) shoulder-width grip, 45° upright torso, pull bar to lower abs with a 1s squeeze.",
        rationale: "Upright reverse-grip barbell row emphasizes biceps and lower lats while significantly reducing lower-back shear vs horizontal Pendlay rows.",
        goals: ["recomp", "rdl"]
      },
      {
        id: "barbell_front_squat",
        name: "Barbell Front Squat (Front-Loaded)",
        family: "squat",
        requiredGear: ["barbell"],
        getBaseWeight: () => 75,
        getBaseReps: () => 8,
        setsCount: 4,
        rest: "120s",
        cue: "Bar racked across front delts (clean or cross-arm grip), elbows high, vertical torso, drive through midfoot.",
        rationale: "Front-loaded barbell squat shifts mechanical tension onto quads and thoracic core with a more upright torso and lower lumbar shear than back squats.",
        goals: ["recomp", "rdl"]
      },
      {
        id: "kb_american_swing",
        name: "American Kettlebell Swing",
        family: "hip_hinge",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "20kg",
        getBaseReps: () => 12,
        setsCount: 3,
        rest: "75s",
        cue: "Pull in and punch overhead into a stacked straight-line lockout. Brace the core hard at the top; avoid hyperextending the lower back.",
        rationale: "Full-range overhead kettlebell hinge extending conditioning demand and upper-back lockout stability.",
        goals: ["kb_strength", "work_capacity", "recomp"]
      },
      {
        id: "kb_spiral_clean_press",
        name: "Spiral Clean and Press",
        family: "vertical_push",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "20kg",
        getBaseReps: () => 8,
        setsCount: 3,
        rest: "90s",
        cue: "Start with the bell outside the foot; rotate across connecting pelvis and ribcage. Feel the lat and glute coil like a spring, then fire dynamically into an overhead press.",
        rationale: "Rotational unilateral clean-to-press builds integrated hip-to-shoulder power and anti-lateral trunk strength.",
        goals: ["kb_strength", "work_capacity", "recomp"]
      },
      {
        id: "kb_hang_power_snatch",
        name: "Hang Power Snatch",
        family: "vertical_push",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "20kg",
        getBaseReps: () => 8,
        setsCount: 3,
        rest: "90s",
        cue: "Drive power from the hips—pull and punch through into a clean overhead lockout. Resist lateral trunk shift under unilateral overhead load.",
        rationale: "Explosive triple-extension unilateral power drill pairing fast hip drive with overhead shoulder stability.",
        goals: ["kb_strength", "work_capacity", "recomp"]
      },
      {
        id: "kb_bulgarian_split_squat",
        name: "Bulgarian Split Squat (Kettlebell)",
        family: "squat",
        requiredGear: ["kb"],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.weight) || "20kg",
        getBaseReps: () => 8,
        setsCount: 3,
        rest: "90s",
        cue: "Rear foot elevated; hold bell in contralateral rack (for depth) or suitcase position. Control the eccentric and drive through the working glute; adjust stance depth as needed for knee comfort.",
        rationale: "Single-leg squat variation targeting glute and quad hypertrophy while eliminating left/right strength asymmetries.",
        goals: ["kb_strength", "recomp"]
      },
      {
        id: "kb_cossack_squat",
        name: "Cossack Squat (Kettlebell)",
        family: "squat",
        requiredGear: [],
        getBaseWeight: () => (gearConfig.kb && gearConfig.kb.active ? gearConfig.kb.weight : "Body"),
        getBaseReps: () => 6,
        setsCount: 3,
        rest: "60s",
        cue: "Take a wide stance and hold the bell tight to the chest (or use bodyweight on mobility days). Sink as low as possible to one side while keeping the opposite foot flat on the floor.",
        rationale: "Frontal-plane lateral squat opening adductors, hips, and ankles under controlled eccentric load.",
        goals: ["kb_strength", "work_capacity", "flush"]
      },
      {
        id: "bw_side_plank_rotation",
        name: "Side Plank with Thoracic Rotation",
        family: "core_carry",
        format: "strength",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => 8,
        setsCount: 3,
        rest: "45s",
        cue: "Maintain stacked hips and shoulders; thread the top arm underneath and open smoothly.",
        rationale: "Combines lateral oblique endurance with thoracic spine rotational control.",
        goals: ["flush", "recomp"]
      },
      {
        id: "mob_worlds_greatest_stretch",
        name: "World's Greatest Stretch",
        family: "mobility",
        format: "strength",
        requiredGear: [],
        getBaseWeight: () => "Body",
        getBaseReps: () => 6,
        setsCount: 2,
        rest: "30s",
        cue: "Deep lunge, drop inside elbow toward the instep, then rotate the chest open to the ceiling.",
        rationale: "Full-body dynamic mobility restoring hip flexor, hamstring, and thoracic extension range.",
        goals: ["flush", "recomp"]
      }
    ];

    const todayWorkoutOptions = [
      {
        id: "bb_upper_hinge",
        title: "Heavy Barbell Upper & Hinge",
        subtitle: "Upper Push Power & Posterior Chain Hinge (Spares Knees)",
        location: "gym",
        focus: "upper",
        durationMin: 45,
        calories: 320,
        gearLabel: "Barbell, Squat Rack & Bench",
        description: "Maximizes compound mechanical tension across squat, bench, hinge, and row to anchor lean mass.",
        exerciseIds: ["barbell_squat", "barbell_bench_press", "barbell_rdl", "barbell_pendlay_row", "barbell_z_press"]
      },
      {
        id: "bb_squat_press",
        title: "Heavy Barbell Squat & Press",
        subtitle: "Full Body Barbell Mechanical Tension & Anterior Chain",
        location: "gym",
        focus: "hinge",
        durationMin: 45,
        calories: 340,
        gearLabel: "Barbell, Squat Rack & Bench",
        description: "Comprehensive compound barbell loading targeting lower extensor drive and horizontal chest power.",
        exerciseIds: ["barbell_squat", "barbell_bench_press", "barbell_pendlay_row", "barbell_rdl"]
      },
      {
        id: "kb_complex",
        title: "Heavy Single-KB Complex",
        subtitle: "Heavy Kettlebell Upper Tension & Rotational Density",
        location: "kb",
        focus: "strength",
        durationMin: 35,
        calories: 310,
        gearLabel: "Single Heavy Kettlebell (24–32kg)",
        description: "Pure myofibrillar retention without spinal axial loading. Perfect for van/studio setting.",
        exerciseIds: ["kb_clean_and_strict_press", "kb_front_rack_squat", "kb_gorilla_row", "kb_swings"]
      },
      {
        id: "hybrid_work_capacity",
        title: "20-Min Hybrid Work Capacity",
        subtitle: "Metabolic Conditioning & Rotational Agility Ladder",
        location: "kb",
        focus: "conditioning",
        durationMin: 20,
        calories: 280,
        gearLabel: "KB, Slam Ball & Speed Rope",
        description: "High density conditioning maintaining athletic speed skipping and explosive triple extension.",
        exerciseIds: ["speed_rope_intervals", "slam_ball_slams", "kb_swings", "pushups_renegade"]
      },
      {
        id: "joint_friendly_hypertrophy",
        title: "Joint-Friendly Hypertrophy",
        subtitle: "Dumbbell & Kettlebell Upper Body High-Threshold Volume",
        location: "gym",
        focus: "upper",
        durationMin: 35,
        calories: 300,
        gearLabel: "Dumbbells, KB & Dip Bar",
        description: "Spares shoulders and spine with neutral grip and floor pressing while driving upper body hypertrophy.",
        exerciseIds: ["db_press", "weighted_dips", "barbell_pendlay_row", "kb_suitcase_carry"]
      },
      {
        id: "recovery_flush_walk",
        title: "20-Min Recovery Flush Walk",
        subtitle: "Zone 1/2 Walk & Knee Synovial Fluid Restoration",
        location: "bodyweight",
        focus: "flush",
        durationMin: 20,
        calories: 140,
        gearLabel: "Bands & Treadmill / Flat Ground",
        description: "Zero spinal compression. Stimulates lymphatic clearance, venous blood return, and joint prehab.",
        exerciseIds: ["zone2_flush", "knee_tke", "glute_bridge_hold", "deadbug_hold"]
      },
      {
        id: "mobility_stretch",
        title: "15-Min Mobility & Stretch Reset",
        subtitle: "Thoracic Rotation, Hip Flexor Decompression & Nervous System Reset",
        location: "bodyweight",
        focus: "flush",
        durationMin: 15,
        calories: 65,
        gearLabel: "Mat / Bodyweight Only",
        description: "Down-regulates sympathetic nervous system tone, restores hip/thoracic range, and accelerates recovery after consecutive training days.",
        exerciseIds: ["thoracic_openers", "couch_stretch_flow", "glute_bridge_hold", "deadbug_hold"]
      }
    ];

