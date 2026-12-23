// ==================== STRUCTURED WORKOUT PROGRAMS (ZERO HARDCODED HEX) ====================
(function () {
  'use strict';

  const PROGRAMS_LS_KEY = 'pulse_workout_programs_v1';
  const COMMANDO_PROGRAM_ID = 'commando-4-move-kb-protocol';

  const COMMANDO_4_MOVE_KB_PROGRAM = {
    id: COMMANDO_PROGRAM_ID,
    name: 'Commando 4-Move Kettlebell Protocol',
    source_url: 'https://www.youtube.com/watch?v=eCpN3cgwDMg',
    equipment: ['single_kettlebell'],
    default_weight_kg: 20,
    recommended_weight_range_kg: [16, 24],
    duration_weeks: 8,
    sessions_per_week: 4,
    rest_days_per_week: 3,
    overuse_warning:
      'Spread the 4 sessions across the week with 3 rest days. Avoid stacking unscheduled kettlebell swing sets or running all 4 days back-to-back to prevent upper-trap tension headaches and load spikes.',
    progression_plan: [
      {
        weeks: [1, 2],
        phase: 'Baseline',
        rule: 'Own the movement patterns at target RPE. Keep 1–2 reps in reserve on Strength A.'
      },
      {
        weeks: [3, 4],
        phase: 'Rep Progression',
        rule: 'Add +1 rep per set on Strength A and Strength B; add +2 rounds to Conditioning EMOM.'
      },
      {
        weeks: [5, 6],
        phase: 'Density / Load',
        rule: 'Either step up kettlebell weight and reset to Week 1 reps, or add +1 set to Strength A & B.'
      },
      {
        weeks: [7],
        phase: 'Peak',
        rule: 'Hit highest volume/intensity of the block while maintaining crisp hinge and lockout mechanics.'
      },
      {
        weeks: [8],
        phase: 'Deload',
        rule: 'Drop 1 set from every exercise across all sessions; prioritize speed, control, and mobility.'
      }
    ],
    exercises: [
      {
        id: 'kb_swings',
        program_exercise_id: 'kb_russian_swing',
        name: 'Russian Kettlebell Swing',
        pattern: 'hinge_swing',
        unilateral: false,
        cues: [
          'Hip hinge, not a squat—load the hamstrings on the backswing.',
          'Snap the hips explosively to drive the bell to chest height.'
        ]
      },
      {
        id: 'kb_american_swing',
        program_exercise_id: 'kb_american_swing',
        name: 'American Kettlebell Swing',
        pattern: 'hinge_swing',
        unilateral: false,
        cues: [
          'Pull in and punch overhead into a stacked straight-line lockout.',
          'Brace the core hard at the top; avoid hyperextending the lower back.'
        ]
      },
      {
        id: 'kb_spiral_clean_press',
        program_exercise_id: 'kb_spiral_clean_press',
        name: 'Spiral Clean and Press',
        pattern: 'rotational_clean_press',
        unilateral: true,
        cues: [
          'Start with the bell outside the foot; rotate across connecting pelvis and ribcage.',
          'Feel the lat and glute coil like a spring, then fire dynamically into an overhead press.'
        ]
      },
      {
        id: 'kb_hang_power_snatch',
        program_exercise_id: 'kb_hang_power_snatch',
        name: 'Hang Power Snatch',
        pattern: 'explosive_power',
        unilateral: true,
        cues: [
          'Drive power from the hips—pull and punch through into a clean overhead lockout.',
          'Resist lateral trunk shift under unilateral overhead load.'
        ]
      },
      {
        id: 'kb_bulgarian_split_squat',
        program_exercise_id: 'kb_bulgarian_split_squat',
        name: 'Bulgarian Split Squat (Kettlebell)',
        pattern: 'unilateral_squat',
        unilateral: true,
        cues: [
          'Rear foot elevated; hold bell in contralateral rack (for depth) or suitcase position.',
          'Control the eccentric and drive through the working glute; adjust stance depth as needed for knee comfort.'
        ]
      },
      {
        id: 'kb_cossack_squat',
        program_exercise_id: 'kb_cossack_squat',
        name: 'Cossack Squat (Kettlebell)',
        pattern: 'lateral_squat_mobility',
        unilateral: true,
        cues: [
          'Take a wide stance and hold the bell tight to the chest (or use bodyweight on mobility days).',
          'Sink as low as possible to one side while keeping the opposite foot flat on the floor.'
        ]
      },
      {
        id: 'deadbug_hold',
        program_exercise_id: 'bw_dead_bug',
        name: 'Dead Bug',
        pattern: 'core_stability',
        unilateral: true,
        cues: [
          'Press lower back firmly into the floor throughout.',
          'Extend opposite arm and leg slowly while exhaling.'
        ]
      },
      {
        id: 'bw_side_plank_rotation',
        program_exercise_id: 'bw_side_plank_rotation',
        name: 'Side Plank with Thoracic Rotation',
        pattern: 'core_rotation',
        unilateral: true,
        cues: [
          'Maintain stacked hips and shoulders; thread the top arm underneath and open smoothly.'
        ]
      },
      {
        id: 'mob_worlds_greatest_stretch',
        program_exercise_id: 'mob_worlds_greatest_stretch',
        name: "World's Greatest Stretch",
        pattern: 'mobility',
        unilateral: true,
        cues: [
          'Deep lunge, drop inside elbow toward the instep, then rotate the chest open to the ceiling.'
        ]
      }
    ],
    weekly_schedule: [
      {
        day: 'Monday',
        session_id: 'strength_a',
        title: 'Strength A (High Intensity)',
        type: 'strength',
        target_rpe: 8.5,
        notes: 'Hardest session of the week. Work close to failure (1–2 RIR), never to form breakdown.',
        blocks: [
          { exercise_id: 'kb_spiral_clean_press', sets: 3, reps: 8, per_side: true, rest_sec: 90, tempo: 'X-0-1-0' },
          { exercise_id: 'kb_bulgarian_split_squat', sets: 3, reps: 8, per_side: true, rest_sec: 90, tempo: '3-1-1-0' },
          { exercise_id: 'kb_hang_power_snatch', sets: 3, reps: 8, per_side: true, rest_sec: 90, tempo: 'X-0-1-0' },
          { exercise_id: 'kb_american_swing', sets: 3, reps: 12, per_side: false, rest_sec: 75, tempo: 'X-0-1-0' }
        ]
      },
      {
        day: 'Tuesday',
        session_id: 'conditioning',
        title: 'Conditioning',
        type: 'conditioning',
        target_rpe: 8.0,
        notes: 'Focused ballistic work and lateral movement. Keep reps crisp; stop a round if hinge mechanics degrade.',
        blocks: [
          { exercise_id: 'kb_swings', program_exercise_id: 'kb_russian_swing', format: 'EMOM', sets: 10, reps: 15, per_side: false, interval_sec: 60, notes: '150 total swings in 10 minutes' },
          { exercise_id: 'kb_hang_power_snatch', sets: 4, reps: 6, per_side: true, rest_sec: 60, tempo: 'X-0-1-0' },
          { exercise_id: 'kb_cossack_squat', sets: 3, reps: 6, per_side: true, rest_sec: 60, tempo: '3-1-1-0' }
        ]
      },
      { day: 'Wednesday', session_id: 'rest_1', title: 'Rest Day', type: 'rest' },
      {
        day: 'Thursday',
        session_id: 'strength_b',
        title: 'Strength B (Volume-Matched, Lower Intensity)',
        type: 'strength',
        target_rpe: 7.0,
        notes: 'Same bell weight and exact total volume as Strength A, achieved via fewer reps per set and +1 extra set.',
        blocks: [
          { exercise_id: 'kb_spiral_clean_press', sets: 4, reps: 6, per_side: true, rest_sec: 75, tempo: 'X-0-1-0' },
          { exercise_id: 'kb_bulgarian_split_squat', sets: 4, reps: 6, per_side: true, rest_sec: 75, tempo: '3-1-1-0' },
          { exercise_id: 'kb_hang_power_snatch', sets: 4, reps: 6, per_side: true, rest_sec: 75, tempo: 'X-0-1-0' },
          { exercise_id: 'kb_american_swing', sets: 4, reps: 9, per_side: false, rest_sec: 60, tempo: 'X-0-1-0' }
        ]
      },
      { day: 'Friday', session_id: 'rest_2', title: 'Rest Day', type: 'rest' },
      {
        day: 'Saturday',
        session_id: 'core_mobility',
        title: 'Core, Bodyweight & Mobility',
        type: 'mobility_core',
        target_rpe: 6.5,
        notes: 'Durability and active recovery session. Use light load or bodyweight on Cossack squats.',
        blocks: [
          { exercise_id: 'kb_cossack_squat', sets: 3, reps: 8, per_side: true, rest_sec: 60, tempo: '3-2-1-0', load_override: 'bodyweight_or_light' },
          { exercise_id: 'deadbug_hold', program_exercise_id: 'bw_dead_bug', format: 'strength', sets: 3, reps: 10, per_side: true, rest_sec: 45, tempo: '3-1-3-0' },
          { exercise_id: 'bw_side_plank_rotation', format: 'strength', sets: 3, reps: 8, per_side: true, rest_sec: 45, tempo: '2-1-2-0' },
          { exercise_id: 'mob_worlds_greatest_stretch', format: 'strength', sets: 2, reps: 6, per_side: true, rest_sec: 30, tempo: 'slow_controlled' }
        ]
      },
      { day: 'Sunday', session_id: 'rest_3', title: 'Rest Day', type: 'rest' }
    ]
  };

  function _wpEsc(val) {
    if (typeof escapeHtml === 'function') return escapeHtml(val);
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _wpExerciseMeta(exerciseId) {
    return (
      COMMANDO_4_MOVE_KB_PROGRAM.exercises.find((e) => e.id === exerciseId) || {
        id: exerciseId,
        name: String(exerciseId || '').replace(/_/g, ' '),
        pattern: 'functional',
        unilateral: false,
        cues: []
      }
    );
  }

  function _defaultCommandoState() {
    return {
      active_week: 1,
      user_weight_kg: COMMANDO_4_MOVE_KB_PROGRAM.default_weight_kg,
      w56_mode: 'add_set',
      block_overrides: {},
      completed_sessions: {},
      updated_at_ms: 0
    };
  }

  function _readAllProgramsState() {
    try {
      const raw = localStorage.getItem(PROGRAMS_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    return {};
  }

  function getCommandoProgramState() {
    const all = _readAllProgramsState();
    const cur = all[COMMANDO_PROGRAM_ID];
    const base = _defaultCommandoState();
    if (!cur || typeof cur !== 'object') return base;
    const wk = Number(cur.active_week);
    const wt = Number(cur.user_weight_kg);
    return {
      active_week: Number.isFinite(wk) && wk >= 1 && wk <= 8 ? Math.round(wk) : 1,
      user_weight_kg: Number.isFinite(wt) && wt >= 4 && wt <= 60 ? Math.round(wt * 100) / 100 : 20,
      w56_mode: cur.w56_mode === 'step_weight' ? 'step_weight' : 'add_set',
      block_overrides: cur.block_overrides && typeof cur.block_overrides === 'object' ? { ...cur.block_overrides } : {},
      completed_sessions: cur.completed_sessions && typeof cur.completed_sessions === 'object' ? { ...cur.completed_sessions } : {},
      updated_at_ms: Number(cur.updated_at_ms || 0) || 0
    };
  }

  function _saveCommandoProgramState(nextState, syncCloud = true) {
    const clean = {
      active_week: Math.max(1, Math.min(8, Math.round(Number(nextState.active_week || 1)))),
      user_weight_kg: Math.max(4, Math.min(60, Math.round(Number(nextState.user_weight_kg || 20) * 100) / 100)),
      w56_mode: nextState.w56_mode === 'step_weight' ? 'step_weight' : 'add_set',
      block_overrides: nextState.block_overrides && typeof nextState.block_overrides === 'object' ? nextState.block_overrides : {},
      completed_sessions: nextState.completed_sessions && typeof nextState.completed_sessions === 'object' ? nextState.completed_sessions : {},
      updated_at_ms: Date.now()
    };
    const all = _readAllProgramsState();
    all[COMMANDO_PROGRAM_ID] = clean;
    try {
      localStorage.setItem(PROGRAMS_LS_KEY, JSON.stringify(all));
    } catch (e) {}

    if (syncCloud) {
      _syncCommandoConfigToCloud(clean);
    }
    return clean;
  }

  function _syncCommandoConfigToCloud(state) {
    const endpoint = `/api/programs/${COMMANDO_PROGRAM_ID}/config`;
    const body = {
      active_week: state.active_week,
      user_weight_kg: state.user_weight_kg,
      block_overrides: state.block_overrides,
      completed_sessions: state.completed_sessions
    };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite(endpoint, body, 'PUT');
      return Promise.resolve(null);
    }
    if (typeof fetch !== 'function') return Promise.resolve(null);
    const fetcher = typeof pulseApiFetch === 'function' ? pulseApiFetch : fetch;
    return fetcher(endpoint, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
      .then((res) => (res && res.ok ? res.json() : null))
      .catch(() => {
        if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite(endpoint, body, 'PUT');
        return null;
      });
  }

  async function hydrateWorkoutProgramsFromCloud() {
    if (typeof fetch !== 'function') return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    const localState = getCommandoProgramState();
    try {
      const fetcher = typeof pulseApiFetch === 'function' ? pulseApiFetch : fetch;
      const res = await fetcher(`/api/programs/${COMMANDO_PROGRAM_ID}`, { method: 'GET' });
      if (!res || !res.ok) return null;
      const remote = await res.json();
      if (!remote || typeof remote !== 'object') return null;
      const remoteMs = remote.updated_at ? Date.parse(remote.updated_at) : 0;
      if (localState.updated_at_ms > 0 && Number.isFinite(remoteMs) && localState.updated_at_ms > remoteMs) {
        return localState;
      }
      const hydrated = {
        active_week: Number(remote.active_week || 1),
        user_weight_kg: Number(remote.user_weight_kg || COMMANDO_4_MOVE_KB_PROGRAM.default_weight_kg),
        w56_mode: localState.w56_mode || 'add_set',
        block_overrides: remote.block_overrides && typeof remote.block_overrides === 'object' ? remote.block_overrides : {},
        completed_sessions: remote.completed_sessions && typeof remote.completed_sessions === 'object' ? remote.completed_sessions : {},
        updated_at_ms: Number.isFinite(remoteMs) && remoteMs > 0 ? remoteMs : Date.now()
      };
      const all = _readAllProgramsState();
      all[COMMANDO_PROGRAM_ID] = hydrated;
      try {
        localStorage.setItem(PROGRAMS_LS_KEY, JSON.stringify(all));
      } catch (e) {}
      if (typeof currentTrainView !== 'undefined' && currentTrainView === 'programs') {
        renderWorkoutProgramsView();
      }
      return hydrated;
    } catch (e) {
      return null;
    }
  }

  function resolveCommandoWeekPhase(weekNum) {
    const wk = Math.max(1, Math.min(8, Math.round(Number(weekNum || 1))));
    const plan = COMMANDO_4_MOVE_KB_PROGRAM.progression_plan;
    for (let i = 0; i < plan.length; i++) {
      if (plan[i].weeks.includes(wk)) {
        return { week: wk, phase: plan[i].phase, rule: plan[i].rule, weeks: plan[i].weeks.slice() };
      }
    }
    return { week: wk, phase: plan[0].phase, rule: plan[0].rule, weeks: plan[0].weeks.slice() };
  }

  function resolveCommandoWeekBlock(program, session, block, blockIdx, stateOpt) {
    const prog = program || COMMANDO_4_MOVE_KB_PROGRAM;
    const st = stateOpt || getCommandoProgramState();
    const week = Math.max(1, Math.min(8, Math.round(Number(st.active_week || 1))));
    const sessionId = String((session && session.session_id) || '');
    const isStrengthAB = sessionId === 'strength_a' || sessionId === 'strength_b';
    const isEmom = String(block.format || '').toUpperCase() === 'EMOM';
    const isBodyweightOnly = String(block.exercise_id || '').startsWith('bw_') || String(block.exercise_id || '').startsWith('mob_') || block.exercise_id === 'deadbug_hold';

    let sets = Number(block.sets || 1);
    let reps = Number(block.reps || 1);
    let restSec = Number(isEmom ? (block.interval_sec || 60) : (block.rest_sec || 60));

    // Apply 8-week block progression rules before user per-block overrides
    if (week >= 3 && week <= 4) {
      if (isStrengthAB) reps += 1;
      if (isEmom) sets += 2;
    } else if (week >= 5 && week <= 6) {
      if (isStrengthAB && st.w56_mode !== 'step_weight') sets += 1;
    } else if (week === 7) {
      if (isStrengthAB) {
        sets += 1;
        reps += 1;
      }
      if (isEmom) sets += 2;
    } else if (week === 8) {
      if (isEmom) {
        sets = Math.max(4, sets - 2);
      } else {
        sets = Math.max(1, sets - 1);
      }
    }

    const baseWeightKg = isBodyweightOnly
      ? 0
      : block.load_override === 'bodyweight_or_light'
        ? 0
        : Number(st.user_weight_kg || prog.default_weight_kg || 20);

    const ovKey = `${sessionId}:${blockIdx}`;
    const ov = st.block_overrides && st.block_overrides[ovKey] && typeof st.block_overrides[ovKey] === 'object'
      ? st.block_overrides[ovKey]
      : {};

    if (ov.sets !== undefined && Number.isFinite(Number(ov.sets))) sets = Math.max(1, Math.min(30, Math.round(Number(ov.sets))));
    if (ov.reps !== undefined && Number.isFinite(Number(ov.reps))) reps = Math.max(1, Math.min(100, Math.round(Number(ov.reps))));
    if (ov.rest_sec !== undefined && Number.isFinite(Number(ov.rest_sec))) restSec = Math.max(0, Math.min(600, Math.round(Number(ov.rest_sec))));
    if (isEmom && ov.interval_sec !== undefined && Number.isFinite(Number(ov.interval_sec))) restSec = Math.max(10, Math.min(600, Math.round(Number(ov.interval_sec))));
    const weightKg = ov.weight_kg !== undefined && Number.isFinite(Number(ov.weight_kg))
      ? Math.max(0, Math.min(60, Math.round(Number(ov.weight_kg) * 100) / 100))
      : baseWeightKg;

    const totalReps = sets * reps;
    return {
      key: ovKey,
      exercise_id: block.exercise_id,
      program_exercise_id: block.program_exercise_id || block.exercise_id,
      format: block.format || null,
      sets,
      reps,
      per_side: Boolean(block.per_side),
      rest_sec: restSec,
      interval_sec: isEmom ? restSec : null,
      tempo: block.tempo || '',
      notes: isEmom ? `${totalReps} total swings in ${Math.round((sets * restSec) / 60)} minutes` : (block.notes || ''),
      load_override: block.load_override || null,
      weight_kg: weightKg,
      is_bodyweight: isBodyweightOnly || weightKg <= 0,
      total_reps: totalReps
    };
  }

  function computeCommandoVolumeMatch(stateOpt) {
    const st = stateOpt || getCommandoProgramState();
    const sched = COMMANDO_4_MOVE_KB_PROGRAM.weekly_schedule;
    const sA = sched.find((s) => s.session_id === 'strength_a');
    const sB = sched.find((s) => s.session_id === 'strength_b');
    const rows = [];
    let allMatched = true;
    let sameWeight = true;
    let totalA = 0;
    let totalB = 0;

    if (!sA || !sB) {
      return { volumeMatched: false, sameWeight: false, strengthATotal: 0, strengthBTotal: 0, rows: [] };
    }

    sA.blocks.forEach((blkA, idxA) => {
      const idxB = sB.blocks.findIndex((b) => b.exercise_id === blkA.exercise_id);
      if (idxB < 0) {
        allMatched = false;
        return;
      }
      const effA = resolveCommandoWeekBlock(COMMANDO_4_MOVE_KB_PROGRAM, sA, blkA, idxA, st);
      const effB = resolveCommandoWeekBlock(COMMANDO_4_MOVE_KB_PROGRAM, sB, sB.blocks[idxB], idxB, st);
      totalA += effA.total_reps;
      totalB += effB.total_reps;
      const weightMatch = Math.abs(effA.weight_kg - effB.weight_kg) < 1e-6;
      const volMatch = effA.total_reps === effB.total_reps;
      const extraSetOk = effB.sets === effA.sets + 1;
      const lowerRepsOk = effB.reps < effA.reps;
      if (!weightMatch) sameWeight = false;
      if (!volMatch || !extraSetOk || !lowerRepsOk || !weightMatch) allMatched = false;
      rows.push({
        exercise_id: effA.exercise_id,
        name: _wpExerciseMeta(effA.exercise_id).name,
        aSets: effA.sets,
        aReps: effA.reps,
        aTotal: effA.total_reps,
        aWeightKg: effA.weight_kg,
        bSets: effB.sets,
        bReps: effB.reps,
        bTotal: effB.total_reps,
        bWeightKg: effB.weight_kg,
        matched: volMatch && extraSetOk && lowerRepsOk && weightMatch
      });
    });

    return {
      volumeMatched: allMatched && rows.length > 0,
      sameWeight,
      strengthATotal: totalA,
      strengthBTotal: totalB,
      rows
    };
  }

  function syncStrengthBVolumeFromA() {
    const st = getCommandoProgramState();
    const sched = COMMANDO_4_MOVE_KB_PROGRAM.weekly_schedule;
    const sA = sched.find((s) => s.session_id === 'strength_a');
    const sB = sched.find((s) => s.session_id === 'strength_b');
    if (!sA || !sB) return st;

    const nextOverrides = { ...(st.block_overrides || {}) };
    sA.blocks.forEach((blkA, idxA) => {
      const idxB = sB.blocks.findIndex((b) => b.exercise_id === blkA.exercise_id);
      if (idxB < 0) return;
      const effA = resolveCommandoWeekBlock(COMMANDO_4_MOVE_KB_PROGRAM, sA, blkA, idxA, st);
      const targetSetsB = effA.sets + 1;
      const targetRepsB = Math.max(1, Math.round(effA.total_reps / targetSetsB));
      const keyB = `strength_b:${idxB}`;
      nextOverrides[keyB] = {
        ...(nextOverrides[keyB] || {}),
        sets: targetSetsB,
        reps: targetRepsB,
        weight_kg: effA.weight_kg
      };
    });

    const saved = _saveCommandoProgramState({ ...st, block_overrides: nextOverrides }, true);
    renderWorkoutProgramsView();
    if (typeof showToast === 'function') showToast('Synced Strength B volume & bell weight from Strength A');
    return saved;
  }

  function setCommandoProgramWeek(weekNum) {
    const st = getCommandoProgramState();
    const wk = Math.max(1, Math.min(8, Math.round(Number(weekNum || 1))));
    const saved = _saveCommandoProgramState({ ...st, active_week: wk }, true);
    renderWorkoutProgramsView();
    if (typeof beep === 'function') beep(700, 0.04);
    return saved;
  }

  function setCommandoW56Mode(mode) {
    const st = getCommandoProgramState();
    const nextMode = mode === 'step_weight' ? 'step_weight' : 'add_set';
    const saved = _saveCommandoProgramState({ ...st, w56_mode: nextMode }, false);
    renderWorkoutProgramsView();
    return saved;
  }

  function setCommandoProgramWeight(weightKg) {
    const w = Number(weightKg);
    if (!Number.isFinite(w) || w < 4 || w > 60) {
      if (typeof showToast === 'function') showToast('Enter a kettlebell weight between 4 and 60 kg');
      return null;
    }
    const st = getCommandoProgramState();
    const rounded = Math.round(w * 100) / 100;
    const saved = _saveCommandoProgramState({ ...st, user_weight_kg: rounded }, true);
    renderWorkoutProgramsView();
    if (typeof showToast === 'function') showToast(`Commando bell weight set to ${rounded} kg`);
    return saved;
  }

  function updateCommandoBlockField(sessionId, blockIdx, field, rawValue) {
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return null;
    const allowed = {
      sets: [1, 30, true],
      reps: [1, 100, true],
      rest_sec: [0, 600, true],
      interval_sec: [10, 600, true],
      weight_kg: [0, 60, false]
    };
    const spec = allowed[field];
    if (!spec) return null;
    const clamped = Math.max(spec[0], Math.min(spec[1], spec[2] ? Math.round(num) : Math.round(num * 100) / 100));
    const st = getCommandoProgramState();
    const key = `${sessionId}:${blockIdx}`;
    const nextOverrides = { ...(st.block_overrides || {}) };
    nextOverrides[key] = { ...(nextOverrides[key] || {}), [field]: clamped };
    const saved = _saveCommandoProgramState({ ...st, block_overrides: nextOverrides }, true);
    renderWorkoutProgramsView();
    return saved;
  }

  function toggleCommandoSessionComplete(sessionId) {
    const st = getCommandoProgramState();
    const key = `w${st.active_week}:${sessionId}`;
    const nextCompleted = { ...(st.completed_sessions || {}) };
    nextCompleted[key] = !Boolean(nextCompleted[key]);
    const saved = _saveCommandoProgramState({ ...st, completed_sessions: nextCompleted }, true);
    renderWorkoutProgramsView();
    if (typeof beep === 'function') beep(nextCompleted[key] ? 780 : 520, 0.05);
    return saved;
  }

  function resetCommandoProgramDefaults() {
    const saved = _saveCommandoProgramState(_defaultCommandoState(), true);
    renderWorkoutProgramsView();
    if (typeof showToast === 'function') showToast('Reset Commando 4-Move KB Protocol to defaults (Week 1, 20 kg)');
    return saved;
  }

  function _hasConsecutiveDoneThisWeek(state) {
    const wk = state.active_week;
    const trainingOrder = ['strength_a', 'conditioning', 'strength_b', 'core_mobility'];
    let consecutive = 0;
    const days = COMMANDO_4_MOVE_KB_PROGRAM.weekly_schedule;
    for (let i = 0; i < days.length; i++) {
      const d = days[i];
      if (d.type === 'rest' || !trainingOrder.includes(d.session_id)) {
        consecutive = 0;
        continue;
      }
      if (state.completed_sessions[`w${wk}:${d.session_id}`]) {
        consecutive += 1;
        if (consecutive >= 3) return true;
      } else {
        consecutive = 0;
      }
    }
    return false;
  }

  function resolveCommandoSessionPlan(sessionId, stateOpt) {
    const st = stateOpt || getCommandoProgramState();
    const session = COMMANDO_4_MOVE_KB_PROGRAM.weekly_schedule.find((s) => s.session_id === sessionId);
    if (!session || session.type === 'rest' || !Array.isArray(session.blocks)) return [];
    const allEx = typeof getAllExercises === 'function' ? getAllExercises() : (typeof masterExercises !== 'undefined' ? masterExercises : []);

    return session.blocks.map((blk, idx) => {
      const eff = resolveCommandoWeekBlock(COMMANDO_4_MOVE_KB_PROGRAM, session, blk, idx, st);
      const baseEx = allEx.find((e) => e && e.id === eff.exercise_id) || {};
      const meta = _wpExerciseMeta(eff.exercise_id);
      const isEmom = String(eff.format || '').toUpperCase() === 'EMOM';
      const weightLabel = eff.is_bodyweight ? 'Body' : `${eff.weight_kg}kg`;
      const cueParts = [];
      if (meta.cues && meta.cues.length) cueParts.push(meta.cues.join(' '));
      if (eff.tempo) cueParts.push(`Tempo: ${eff.tempo}.`);
      if (eff.per_side) cueParts.push('Per side.');
      const targetRepsVal = isEmom ? `${eff.sets}m EMOM (${eff.reps}/min)` : eff.reps;

      return {
        ...baseEx,
        id: eff.exercise_id,
        name: baseEx.name || meta.name,
        family: baseEx.family || 'functional',
        fromProgram: true,
        programId: COMMANDO_PROGRAM_ID,
        programSessionId: sessionId,
        programWeek: st.active_week,
        format: isEmom ? 'emom' : 'strength',
        rounds: isEmom ? eff.sets : undefined,
        intervalSec: isEmom ? eff.interval_sec : undefined,
        workSec: isEmom ? eff.interval_sec : undefined,
        restSec: isEmom ? 0 : undefined,
        flowSteps: isEmom ? [`${eff.reps} Russian KB Swings every minute on the minute (${weightLabel})`] : baseEx.flowSteps,
        setsCount: eff.sets,
        targetReps: targetRepsVal,
        targetWeight: weightLabel,
        rest: isEmom ? 'EMOM' : `${eff.rest_sec}s`,
        perSide: eff.per_side,
        tempo: eff.tempo,
        cue: cueParts.join(' ') || baseEx.cue || '',
        rationale: `Commando 4-Move KB Protocol • Week ${st.active_week} (${resolveCommandoWeekPhase(st.active_week).phase}) • ${session.title}${eff.notes ? ` — ${eff.notes}` : ''}`
      };
    });
  }

  function launchCommandoSession(sessionId) {
    if (typeof inlineTimerState !== 'undefined' && inlineTimerState && inlineTimerState.overtimeActive) {
      if (typeof showToast === 'function') showToast('Finish or discard overtime first');
      return false;
    }
    const st = getCommandoProgramState();
    const session = COMMANDO_4_MOVE_KB_PROGRAM.weekly_schedule.find((s) => s.session_id === sessionId);
    if (!session || session.type === 'rest') return false;
    const plan = resolveCommandoSessionPlan(sessionId, st);
    if (!plan.length) return false;

    if (typeof clearInlineOvertimeState === 'function') clearInlineOvertimeState();
    if (typeof stopInlineTimer === 'function') stopInlineTimer();

    // Update KB weight display without overwriting barbell equipment selection
    if (typeof gearConfig !== 'undefined' && gearConfig && gearConfig.kb) {
      gearConfig.kb.weight = `${st.user_weight_kg}kg`;
    }

    activeWorkoutPlan = plan;
    currentExIdx = 0;
    if (typeof window !== 'undefined') window._userManualArchetype = true;

    const badgeEl = typeof document !== 'undefined' ? document.getElementById('wPlanBadge') : null;
    if (badgeEl) {
      badgeEl.innerText = `COMMANDO W${st.active_week} • ${String(session.title).toUpperCase()}`;
    }

    if (typeof switchTrainView === 'function') switchTrainView('prescribed');
    else if (typeof renderCurrentExercise === 'function') renderCurrentExercise();

    if (typeof showToast === 'function') {
      showToast(`Launched Week ${st.active_week}: ${session.title} (${st.user_weight_kg} kg)`);
    }
    return true;
  }

  function _isResilienceDeloadActive() {
    try {
      const btn = typeof document !== 'undefined' ? document.getElementById('resilienceDeloadBannerSlot') : null;
      return Boolean(btn && btn.style && btn.style.display !== 'none' && String(btn.innerHTML || '').trim().length > 0);
    } catch (e) {
      return false;
    }
  }

  function renderWorkoutProgramsView() {
    const root = typeof document !== 'undefined' ? document.getElementById('trainViewPrograms') : null;
    if (!root) return;

    const st = getCommandoProgramState();
    const phase = resolveCommandoWeekPhase(st.active_week);
    const parity = computeCommandoVolumeMatch(st);
    const consecutiveWarn = _hasConsecutiveDoneThisWeek(st);
    const deloadHint = _isResilienceDeloadActive();

    const weekBtnsHtml = [1, 2, 3, 4, 5, 6, 7, 8]
      .map((w) => {
        const active = w === st.active_week;
        return `<button type="button" class="wp-week-pill${active ? ' active' : ''}" data-week="${w}" onclick="setCommandoProgramWeek(${w})">W${w}</button>`;
      })
      .join('');

    const weightPillsHtml = [16, 20, 24]
      .map((kg) => {
        const active = Math.abs(st.user_weight_kg - kg) < 0.01;
        return `<button type="button" class="wp-weight-pill${active ? ' active' : ''}" onclick="setCommandoProgramWeight(${kg})">${kg} kg</button>`;
      })
      .join('');

    const w56ToggleHtml =
      st.active_week === 5 || st.active_week === 6
        ? `
<div class="wp-w56-row">
  <span class="wp-muted-label">Weeks 5–6 Option:</span>
  <button type="button" class="wp-mini-pill${st.w56_mode === 'add_set' ? ' active' : ''}" onclick="setCommandoW56Mode('add_set')">+1 Set (A &amp; B)</button>
  <button type="button" class="wp-mini-pill${st.w56_mode === 'step_weight' ? ' active' : ''}" onclick="setCommandoW56Mode('step_weight')">Step Up Weight</button>
</div>`
        : '';

    const phaseLegendHtml = COMMANDO_4_MOVE_KB_PROGRAM.progression_plan
      .map((p) => {
        const isCurrent = p.weeks.includes(st.active_week);
        const wRange = p.weeks.length > 1 ? `W${p.weeks[0]}–W${p.weeks[p.weeks.length - 1]}` : `W${p.weeks[0]}`;
        return `<div class="wp-phase-row${isCurrent ? ' active' : ''}"><span class="wp-phase-tag">${_wpEsc(wRange)}</span><strong>${_wpEsc(p.phase)}</strong><span class="wp-phase-rule">${_wpEsc(p.rule)}</span></div>`;
      })
      .join('');

    const scheduleHtml = COMMANDO_4_MOVE_KB_PROGRAM.weekly_schedule
      .map((session) => {
        if (session.type === 'rest') {
          return `
<div class="wp-day-card wp-rest-card">
  <div class="wp-day-header">
    <div>
      <span class="wp-day-label">${_wpEsc(session.day)}</span>
      <strong class="wp-day-title">${_wpEsc(session.title)}</strong>
    </div>
    <span class="wp-badge wp-badge-rest">Rest &amp; Recovery</span>
  </div>
  <div class="wp-rest-note">Keep this space clear between kettlebell sessions to protect upper traps, shoulders, and HRV.</div>
</div>`;
        }

        const isDone = Boolean(st.completed_sessions[`w${st.active_week}:${session.session_id}`]);
        const isStrengthB = session.session_id === 'strength_b';
        const parityBannerHtml = isStrengthB
          ? `
<div class="wp-parity-bar ${parity.volumeMatched ? 'wp-parity-ok' : 'wp-parity-warn'}">
  <div>
    <strong>${parity.volumeMatched ? 'Volume-Matched with Strength A' : 'Volume Differs from Strength A'}</strong>
    <div class="wp-parity-sub">A: ${parity.strengthATotal} total reps • B: ${parity.strengthBTotal} total reps${parity.sameWeight ? ' • Same bell weight' : ' • Weight mismatch'}</div>
  </div>
  <button type="button" class="wp-mini-btn" onclick="syncStrengthBVolumeFromA()">Sync Volume from A</button>
</div>`
          : '';

        const blocksHtml = (session.blocks || [])
          .map((blk, idx) => {
            const eff = resolveCommandoWeekBlock(COMMANDO_4_MOVE_KB_PROGRAM, session, blk, idx, st);
            const meta = _wpExerciseMeta(eff.exercise_id);
            const isEmom = String(eff.format || '').toUpperCase() === 'EMOM';
            const restField = isEmom ? 'interval_sec' : 'rest_sec';
            const restLabel = isEmom ? 'Interval (s)' : 'Rest (s)';
            const setsLabel = isEmom ? 'Rounds' : 'Sets';
            const cueText = meta.cues && meta.cues.length ? meta.cues.join(' ') : '';
            const patternText = String(meta.pattern || '').replace(/_/g, ' ');
            const totalText = isEmom ? `${eff.total_reps} swings` : `${eff.total_reps} reps${eff.per_side ? '/side' : ''}`;

            return `
<div class="wp-block-row">
  <div class="wp-block-head">
    <div>
      <div class="wp-block-name">${_wpEsc(meta.name)}</div>
      <div class="wp-block-meta">
        <span>${_wpEsc(patternText)}</span>
        ${eff.per_side ? '<span>• Per side</span>' : ''}
        ${isEmom ? '<span>• EMOM</span>' : ''}
        ${eff.tempo ? `<span>• Tempo ${_wpEsc(eff.tempo)}</span>` : ''}
        <span>• ${_wpEsc(totalText)}</span>
      </div>
    </div>
    ${eff.load_override === 'bodyweight_or_light' ? '<span class="wp-badge wp-badge-subtle">BW / Light</span>' : ''}
  </div>
  ${cueText ? `<div class="wp-block-cue">${_wpEsc(cueText)}</div>` : ''}
  ${eff.notes ? `<div class="wp-block-note">${_wpEsc(eff.notes)}</div>` : ''}
  <div class="wp-block-inputs">
    <label class="wp-input-group"><span>${setsLabel}</span><input type="number" min="1" max="30" step="1" value="${eff.sets}" onchange="updateCommandoBlockField('${_wpEsc(session.session_id)}', ${idx}, 'sets', this.value)"></label>
    <label class="wp-input-group"><span>Reps</span><input type="number" min="1" max="100" step="1" value="${eff.reps}" onchange="updateCommandoBlockField('${_wpEsc(session.session_id)}', ${idx}, 'reps', this.value)"></label>
    <label class="wp-input-group"><span>${restLabel}</span><input type="number" min="${isEmom ? 10 : 0}" max="600" step="5" value="${eff.rest_sec}" onchange="updateCommandoBlockField('${_wpEsc(session.session_id)}', ${idx}, '${restField}', this.value)"></label>
    <label class="wp-input-group"><span>Weight (kg)</span><input type="number" min="0" max="60" step="1" value="${eff.weight_kg}" onchange="updateCommandoBlockField('${_wpEsc(session.session_id)}', ${idx}, 'weight_kg', this.value)"></label>
  </div>
</div>`;
          })
          .join('');

        return `
<div class="wp-day-card${isDone ? ' wp-day-done' : ''}">
  <div class="wp-day-header">
    <div>
      <span class="wp-day-label">${_wpEsc(session.day)}</span>
      <strong class="wp-day-title">${_wpEsc(session.title)}</strong>
    </div>
    <div class="wp-header-badges">
      <span class="wp-badge wp-badge-rpe">RPE ${_wpEsc(session.target_rpe)}</span>
      <button type="button" class="wp-done-btn${isDone ? ' active' : ''}" onclick="toggleCommandoSessionComplete('${_wpEsc(session.session_id)}')">${isDone ? `Done (W${st.active_week})` : `Mark Done (W${st.active_week})`}</button>
    </div>
  </div>
  ${session.notes ? `<div class="wp-session-notes">${_wpEsc(session.notes)}</div>` : ''}
  ${parityBannerHtml}
  <div class="wp-blocks-list">${blocksHtml}</div>
  <button type="button" class="wp-launch-btn" onclick="launchCommandoSession('${_wpEsc(session.session_id)}')">Launch Session in Player</button>
</div>`;
      })
      .join('');

    root.innerHTML = `
<div class="wp-container">
  <div class="wp-hero-card">
    <div class="wp-hero-top">
      <div>
        <div class="wp-eyebrow">Structured 8-Week Program</div>
        <h3 class="wp-title">${_wpEsc(COMMANDO_4_MOVE_KB_PROGRAM.name)}</h3>
      </div>
      <a class="wp-source-link" href="${_wpEsc(COMMANDO_4_MOVE_KB_PROGRAM.source_url)}" target="_blank" rel="noopener noreferrer">Source Video</a>
    </div>
    <div class="wp-chip-row">
      <span class="wp-badge">Single KB</span>
      <span class="wp-badge">${COMMANDO_4_MOVE_KB_PROGRAM.duration_weeks} Weeks</span>
      <span class="wp-badge">${COMMANDO_4_MOVE_KB_PROGRAM.sessions_per_week} Training / ${COMMANDO_4_MOVE_KB_PROGRAM.rest_days_per_week} Rest Days</span>
      <span class="wp-badge">Range ${COMMANDO_4_MOVE_KB_PROGRAM.recommended_weight_range_kg[0]}–${COMMANDO_4_MOVE_KB_PROGRAM.recommended_weight_range_kg[1]} kg</span>
    </div>
  </div>

  <div class="wp-guardrail-banner" role="note" id="commandoGuardrailBanner">
    <strong>Load &amp; Spacing Guardrail</strong>
    <p>${_wpEsc(COMMANDO_4_MOVE_KB_PROGRAM.overuse_warning)}</p>
    ${consecutiveWarn ? '<div class="wp-guardrail-sub">Multiple training sessions logged back-to-back this week — consider taking one of your 3 rest days before the next ballistic session.</div>' : ''}
    ${deloadHint ? '<div class="wp-guardrail-sub">Your Resilience Deload banner is active today — consider using Week 8 Deload volume or swapping to Saturday mobility.</div>' : ''}
  </div>

  <div class="wp-panel">
    <div class="wp-panel-head">
      <span class="wp-panel-title">8-Week Progression Block</span>
      <span class="wp-badge wp-badge-phase" id="commandoActivePhaseBadge">Week ${phase.week} • ${_wpEsc(phase.phase)}</span>
    </div>
    <div class="wp-week-grid">${weekBtnsHtml}</div>
    <div class="wp-active-rule" id="commandoActiveRule">${_wpEsc(phase.rule)}</div>
    ${w56ToggleHtml}
    <details class="wp-phase-details">
      <summary>View Full 8-Week Progression Plan</summary>
      <div class="wp-phase-list">${phaseLegendHtml}</div>
    </details>
  </div>

  <div class="wp-panel">
    <div class="wp-panel-head">
      <span class="wp-panel-title">Default Kettlebell Weight</span>
      <button type="button" class="wp-reset-btn" onclick="resetCommandoProgramDefaults()">Reset Defaults</button>
    </div>
    <div class="wp-weight-row">
      ${weightPillsHtml}
      <label class="wp-custom-weight">
        <span>Custom (kg)</span>
        <input type="number" id="commandoWeightInput" min="4" max="60" step="0.5" value="${st.user_weight_kg}" onchange="setCommandoProgramWeight(this.value)">
      </label>
    </div>
  </div>

  <div class="wp-schedule-list">${scheduleHtml}</div>
</div>`;
  }

  if (typeof window !== 'undefined') {
    window.COMMANDO_4_MOVE_KB_PROGRAM = COMMANDO_4_MOVE_KB_PROGRAM;
    window.getCommandoProgramState = getCommandoProgramState;
    window.resolveCommandoWeekPhase = resolveCommandoWeekPhase;
    window.resolveCommandoWeekBlock = resolveCommandoWeekBlock;
    window.computeCommandoVolumeMatch = computeCommandoVolumeMatch;
    window.syncStrengthBVolumeFromA = syncStrengthBVolumeFromA;
    window.setCommandoProgramWeek = setCommandoProgramWeek;
    window.setCommandoW56Mode = setCommandoW56Mode;
    window.setCommandoProgramWeight = setCommandoProgramWeight;
    window.updateCommandoBlockField = updateCommandoBlockField;
    window.toggleCommandoSessionComplete = toggleCommandoSessionComplete;
    window.resetCommandoProgramDefaults = resetCommandoProgramDefaults;
    window.resolveCommandoSessionPlan = resolveCommandoSessionPlan;
    window.launchCommandoSession = launchCommandoSession;
    window.renderWorkoutProgramsView = renderWorkoutProgramsView;
    window.hydrateWorkoutProgramsFromCloud = hydrateWorkoutProgramsFromCloud;
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', () => {
      hydrateWorkoutProgramsFromCloud();
    });
  }
})();
