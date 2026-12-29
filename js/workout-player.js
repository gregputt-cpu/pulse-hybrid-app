    // ==================== INLINE CONDITIONING & TIME-BASED ENGINE (INTERVAL / EMOM / AMRAP / STEADY / FOR TIME) ====================
    const PULSE_COND_PROG_KEY = 'pulse_conditioning_progression';
    const PULSE_COND_HIST_KEY = 'pulse_conditioning_history';

    const PULSE_INLINE_OVERTIME_CAP_SEC = 180;

    let inlineTimerState = {
      exId: null,
      format: 'interval',
      phase: 'work', // 'work' | 'rest' | 'amrap' | 'emom' | 'steady' | 'for_time'
      workSec: 45,
      restSec: 15,
      rounds: 6,
      currentRound: 1,
      durationSec: 600,
      secsLeft: 45,
      elapsedSec: 0,
      amrapRounds: 0,
      lastTickMs: 0,
      running: false,
      intervalId: null,
      overtimeActive: false,
      overtimeSec: 0,
      overtimeStartedAtMs: 0,
      checkpointedRounds: null,
      isFinalizingOvertime: false
    };

    function clearInlineOvertimeState() {
      if (!inlineTimerState) return;
      inlineTimerState.overtimeActive = false;
      inlineTimerState.overtimeSec = 0;
      inlineTimerState.overtimeStartedAtMs = 0;
      inlineTimerState.checkpointedRounds = null;
      inlineTimerState.isFinalizingOvertime = false;
    }
    if (typeof window !== 'undefined') window.clearInlineOvertimeState = clearInlineOvertimeState;

    function formatOvertimeMMSS(sec) {
      return `+${formatClockMMSS(Math.max(0, Number(sec || 0)))}`;
    }
    if (typeof window !== 'undefined') window.formatOvertimeMMSS = formatOvertimeMMSS;

    function formatInlineDisplayClock(st) {
      if (st && st.overtimeActive) return formatOvertimeMMSS(st.overtimeSec);
      return formatClockMMSS(st ? st.secsLeft : 0);
    }

    function _formatOvertimeBtnLabel(roundsCount, isPlusOne) {
      const n = Math.max(0, Math.round(Number(roundsCount) || 0));
      return `Finish with ${n} ${n === 1 ? 'Round' : 'Rounds'}${isPlusOne ? ' (+1)' : ''}`;
    }

    function _guardOvertimeLocked(actionLabel = '') {
      if (inlineTimerState && inlineTimerState.overtimeActive) {
        if (typeof showToast === 'function') showToast('⏱ Finish or discard overtime first');
        return true;
      }
      return false;
    }

    function finalizeInlineOvertime(exId, mode = 'manual_no_extra', opts = {}) {
      const st = inlineTimerState;
      if (!st || st.isFinalizingOvertime) return { finalized: false, locked: true };
      st.isFinalizingOvertime = true;
      try {
        const targetExId = exId || st.exId;
        const cp = Math.max(0, Number(st.checkpointedRounds !== null && st.checkpointedRounds !== undefined ? st.checkpointedRounds : (st.amrapRounds || 0)));
        const otSec = Math.max(0, Number(st.overtimeSec || 0));
        const otStartMs = Number(st.overtimeStartedAtMs || Date.now());
        const plannedDur = Math.max(60, Number(st.durationSec || 1200));

        // Clear overtime flags BEFORE stopInlineTimer() so releaseWakeLockIfIdle() releases Wake Lock cleanly
        clearInlineOvertimeState();
        stopInlineTimer();
        stopKbFlowRestCountdown(true);
        if (typeof skipRest === 'function') skipRest({ silent: true });

        const isAutoCap = (mode === 'auto_revert_3m' || mode === 'crash_recovery_revert');
        const isPlusOne = (mode === 'manual_plus_one');

        if (!isPlusOne && cp === 0) {
          st.amrapRounds = 0;
          st.elapsedSec = 0;
          st.secsLeft = plannedDur;
          st.inIntermission = false;
          if (st.kbStageOpen) closeKbFlowStage();
          const exAbort = activeWorkoutPlan[currentExIdx] || getAllExercises().find(e => e.id === targetExId);
          if (exAbort) renderInlineConditioningPlayer(exAbort, getExerciseFormatConfig(exAbort));
          const hasOtherWork = (typeof hasLoggedSessionWork === 'function')
            ? hasLoggedSessionWork(sessionLoggedSets, null)
            : (Object.keys(sessionLoggedSets || {}).length > 0);
          if (hasOtherWork) {
            if (typeof saveActiveSessionToLocalStorage === 'function') saveActiveSessionToLocalStorage();
          } else {
            try { localStorage.removeItem('pulse_active_session'); } catch (e) {}
          }
          console.info('[Overtime] zero_round_aborted', { exId: targetExId, mode, overtimeSec: otSec });
          if (!(opts && opts.silentToast) && typeof showToast === 'function') {
            showToast(isAutoCap ? '⏱ Timer expired with 0 rounds — not logged' : 'Discarded 0-round block.');
          }
          return { finalized: false, abortedZero: true, mode };
        }

        const finalRounds = isPlusOne ? (cp + 1) : cp;
        st.amrapRounds = finalRounds;
        const durationOverride = isPlusOne ? (plannedDur + otSec) : plannedDur;
        const completedIsoOverride = isPlusOne ? new Date().toISOString() : new Date(otStartMs).toISOString();
        const capToast = isAutoCap
          ? `⏱ Overtime cap (+03:00) reached — saved 00:00 checkpoint (${cp} ${cp === 1 ? 'round' : 'rounds'})`
          : undefined;
        console.info('[Overtime] finalized', { exId: targetExId, mode, finalRounds, overtimeSec: otSec, durationOverride });
        completeInlineConditioning(targetExId, {
          ...opts,
          durationSecOverride: durationOverride,
          completedAtIsoOverride: completedIsoOverride,
          overtimeSec: otSec,
          overtimeFinalizedBy: mode,
          checkpointedRounds: cp,
          silentModal: (mode === 'crash_recovery_revert') || Boolean(opts && opts.silentModal),
          toastMessage: (opts && opts.toastMessage) || capToast
        });
        return { finalized: true, abortedZero: false, finalRounds, mode };
      } finally {
        if (inlineTimerState) inlineTimerState.isFinalizingOvertime = false;
      }
    }
    if (typeof window !== 'undefined') window.finalizeInlineOvertime = finalizeInlineOvertime;

    function recoverPendingInlineOvertime() {
      const st = inlineTimerState;
      if (!st || !st.overtimeActive || !st.exId) return false;
      const otStartMs = Number(st.overtimeStartedAtMs || 0);
      const elapsedOt = otStartMs > 0
        ? Math.max(0, Math.floor((Date.now() - otStartMs) / 1000))
        : Math.max(0, Number(st.overtimeSec || 0));
      st.overtimeSec = elapsedOt;
      if (elapsedOt >= PULSE_INLINE_OVERTIME_CAP_SEC) {
        console.info('[Overtime] boot_crash_recovery_revert', { exId: st.exId, elapsedOt });
        finalizeInlineOvertime(st.exId, 'crash_recovery_revert', { silentModal: true });
        return true;
      }
      if (st.intervalId) {
        clearInterval(st.intervalId);
        st.intervalId = null;
      }
      st.running = true;
      st.lastTickMs = Date.now();
      st.intervalId = setInterval(_tickInlineTimerFromClock, 250);
      if (typeof requestWakeLock === 'function') requestWakeLock();
      console.info('[Overtime] checkpoint_recovered', { exId: st.exId, elapsedOt });
      return true;
    }
    if (typeof window !== 'undefined') window.recoverPendingInlineOvertime = recoverPendingInlineOvertime;

    function stopInlineTimer() {
      if (inlineTimerState.intervalId) {
        clearInterval(inlineTimerState.intervalId);
        inlineTimerState.intervalId = null;
      }
      inlineTimerState.running = false;
      inlineTimerState.lastTickMs = 0;
      if (typeof releaseWakeLockIfIdle === 'function') releaseWakeLockIfIdle();
    }

    function _readConditioningProgressionMap() {
      try {
        const rawProg = localStorage.getItem(PULSE_COND_PROG_KEY);
        if (rawProg) {
          const parsedProg = JSON.parse(rawProg);
          if (parsedProg && typeof parsedProg === 'object' && !Array.isArray(parsedProg)) {
            return parsedProg;
          }
        }
        // One-time migration if legacy plain Object was stored in pulse_conditioning_history
        const rawHist = localStorage.getItem(PULSE_COND_HIST_KEY);
        if (rawHist) {
          const parsedHist = JSON.parse(rawHist);
          if (parsedHist && typeof parsedHist === 'object' && !Array.isArray(parsedHist)) {
            localStorage.setItem(PULSE_COND_PROG_KEY, JSON.stringify(parsedHist));
            return parsedHist;
          }
        }
      } catch(e) {}
      return {};
    }

    function _readConditioningHistoryArray() {
      try {
        const raw = localStorage.getItem(PULSE_COND_HIST_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
        if (parsed && typeof parsed === 'object') {
          try {
            if (!localStorage.getItem(PULSE_COND_PROG_KEY)) {
              localStorage.setItem(PULSE_COND_PROG_KEY, JSON.stringify(parsed));
            }
          } catch(e) {}
          const converted = Object.entries(parsed)
            .filter(([, v]) => v && typeof v === 'object' && (v.date || v.lastDate))
            .map(([k, v]) => ({
              exId: k,
              name: v.name || k,
              date: v.date || v.lastDate,
              mode: v.format || v.mode || 'interval',
              format: v.format || v.mode || 'interval',
              rounds: v.roundsCompleted || v.amrapRounds || v.nextRounds || 1,
              amrapRounds: v.amrapRounds || v.roundsCompleted || 0,
              duration_min: v.totalSeconds ? Math.max(1, Math.round(v.totalSeconds / 60)) : Math.max(1, Math.round((v.durationSec || 600) / 60)),
              sub_title: v.name || 'Conditioning'
            }));
          localStorage.setItem(PULSE_COND_HIST_KEY, JSON.stringify(converted));
          return converted;
        }
      } catch(e) {}
      return [];
    }

    function _appendConditioningHistoryEntry(entry) {
      try {
        const arr = _readConditioningHistoryArray();
        arr.unshift(entry);
        localStorage.setItem(PULSE_COND_HIST_KEY, JSON.stringify(arr.slice(0, 50)));
      } catch(e) {}
    }

    function getConditioningProgression(exId) {
      try {
        const map = _readConditioningProgressionMap();
        return map[exId] || null;
      } catch(e) { return null; }
    }

    function saveConditioningProgression(exId, entry) {
      try {
        const map = _readConditioningProgressionMap();
        map[exId] = entry;
        localStorage.setItem(PULSE_COND_PROG_KEY, JSON.stringify(map));
        if (typeof syncClientPreferencesToCloud === 'function') {
          syncClientPreferencesToCloud('conditioning_progression');
        }
      } catch(e) {}
    }

    function getExerciseFormatConfig(ex) {
      if (!ex) return { isTimed: false, format: 'strength' };
      const id = String(ex.id || '');
      const repStr = String(ex.targetReps || '');
      const prog = getConditioningProgression(id);

      if (ex.format === 'strength') {
        return { isTimed: false, format: 'strength' };
      }
      if (ex.format === 'interval' || id.includes('rope') || id.includes('tabata')) {
        const wSec = (prog && prog.workSec) ? prog.workSec : (ex.workSec || 45);
        const rSec = (prog && prog.restSec !== undefined) ? prog.restSec : (ex.restSec !== undefined ? ex.restSec : 15);
        const rnds = (prog && prog.nextRounds) ? prog.nextRounds : (ex.rounds || ex.setsCount || 6);
        return { isTimed: true, format: 'interval', workSec: wSec, restSec: rSec, rounds: rnds, label: `${rnds} Rounds × ${wSec}s Work / ${rSec}s Rest` };
      }
      if (ex.format === 'emom' || id.includes('emom')) {
        const rnds = ex.fromProgram
          ? (Number(ex.rounds || ex.setsCount || 10))
          : ((prog && prog.nextRounds) ? prog.nextRounds : (ex.rounds || ex.setsCount || 10));
        const intervalSec = ex.fromProgram ? Number(ex.intervalSec || ex.workSec || 60) : 60;
        return { isTimed: true, format: 'emom', workSec: intervalSec, restSec: 0, rounds: rnds, label: `${rnds}-Min EMOM (${intervalSec}s Rounds)` };
      }
      if (ex.format === 'kb_flow' || id.startsWith('kb_flow_')) {
        const dur = (prog && prog.durationSec) ? prog.durationSec : (ex.durationSec || 1800);
        const mins = Math.round(dur / 60);
        return { isTimed: true, format: 'kb_flow', durationSec: dur, rounds: 1, prevRounds: prog ? prog.amrapRounds : null, label: `${mins}:00 KB Flow AMRAP (${ex.flowSteps ? ex.flowSteps.length : 9} Moves)` };
      }
      if (ex.format === 'amrap' || id.includes('amrap')) {
        const dur = (prog && prog.durationSec) ? prog.durationSec : (ex.durationSec || 600);
        const mins = Math.round(dur / 60);
        return { isTimed: true, format: 'amrap', durationSec: dur, rounds: 1, prevRounds: prog ? prog.amrapRounds : null, label: `${mins}:00 AMRAP (As Many Rounds As Possible)` };
      }
      if (ex.format === 'for_time' || id.includes('for_time')) {
        const dur = ex.durationSec || 720;
        const mins = Math.round(dur / 60);
        return { isTimed: true, format: 'for_time', durationSec: dur, rounds: ex.rounds || 3, prevSec: prog ? prog.elapsedSec : null, label: `For Time (${mins}m Cap • ${ex.rounds || 3} Rounds)` };
      }
      if (ex.format === 'steady' || id.includes('zone2') || id.includes('walk') || id.includes('hold') || id.includes('carry') || id.includes('stretch') || id.includes('openers') || /^\d+\s*(s|sec|m|min)$/i.test(repStr.trim())) {
        let sec = 45;
        const mMin = repStr.match(/(\d+)\s*(?:m|min)/i);
        const mSec = repStr.match(/(\d+)\s*(?:s|sec)/i);
        if (mMin) sec = parseInt(mMin[1], 10) * 60;
        else if (mSec) sec = parseInt(mSec[1], 10);
        else if (id.includes('zone2') || id.includes('walk')) sec = 1500;
        const rnds = ex.setsCount || 1;
        const restS = parseRestSeconds(ex.rest || '45s');
        const disp = sec >= 60 ? `${Math.round(sec / 60)} min` : `${sec}s`;
        return { isTimed: true, format: 'steady', workSec: sec, restSec: rnds > 1 ? restS : 0, rounds: rnds, label: rnds > 1 ? `${rnds} Sets × ${disp} Hold/Carry` : `${disp} Continuous Steady` };
      }
      return { isTimed: false, format: 'strength' };
    }

    function _readSavedKbRestSec() {
      let saved = 60;
      try {
        const raw = parseInt(localStorage.getItem('pulse_kb_rest_sec') || '60', 10);
        if (Number.isFinite(raw) && raw >= 15 && raw <= 180) saved = raw;
      } catch (e) {}
      return saved;
    }

    function stopKbFlowRestCountdown(clearIntermission = false) {
      if (inlineTimerState && inlineTimerState.kbRestIntervalId) {
        clearInterval(inlineTimerState.kbRestIntervalId);
        inlineTimerState.kbRestIntervalId = null;
      }
      if (inlineTimerState) {
        inlineTimerState.kbRestActive = false;
        inlineTimerState.kbRestEndMs = 0;
        inlineTimerState.kbRestRemainingSec = 0;
        inlineTimerState.kbRestLastBeepSec = null;
        if (clearIntermission) inlineTimerState.inIntermission = false;
      }
    }

    function initInlineTimerForExercise(ex, fmt) {
      if (inlineTimerState.exId === ex.id && inlineTimerState.format === fmt.format) return;
      stopInlineTimer();
      stopKbFlowRestCountdown(true);
      let savedIntermission = 'none_rest';
      try { savedIntermission = localStorage.getItem('pulse_kb_intermission') || 'none_rest'; } catch(e) {}
      const savedKbRestSec = _readSavedKbRestSec();
      inlineTimerState = {
        exId: ex.id,
        format: fmt.format,
        phase: (fmt.format === 'amrap' || fmt.format === 'kb_flow') ? fmt.format : (fmt.format === 'emom' ? 'emom' : (fmt.format === 'for_time' ? 'for_time' : 'work')),
        workSec: fmt.workSec || 45,
        restSec: fmt.restSec || 0,
        rounds: fmt.rounds || 1,
        currentRound: 1,
        durationSec: fmt.durationSec || (fmt.workSec || 60),
        secsLeft: (fmt.format === 'amrap' || fmt.format === 'kb_flow') ? (fmt.durationSec || (fmt.format === 'kb_flow' ? 1800 : 600)) : (fmt.format === 'for_time' ? 0 : (fmt.workSec || 45)),
        elapsedSec: 0,
        amrapRounds: 0,
        intermissionMode: savedIntermission,
        inIntermission: false,
        kbRestSec: savedKbRestSec,
        kbRestActive: false,
        kbRestRemainingSec: 0,
        kbRestEndMs: 0,
        kbRestIntervalId: null,
        kbRestLastBeepSec: null,
        kbStageOpen: false,
        kbStageView: 'all',
        kbSelectedScaleStepIdx: null,
        kbFlowScales: {},
        firstRoundStartedAtMs: 0,
        flowStepIdx: 0,
        activeFlowStepIdx: 0,
        running: false,
        intervalId: null,
        overtimeActive: false,
        overtimeSec: 0,
        overtimeStartedAtMs: 0,
        checkpointedRounds: null,
        isFinalizingOvertime: false
      };
    }

    function formatClockMMSS(sec) {
      const s = Math.max(0, Math.round(sec));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    }

    function parseFlowStepString(rawStep) {
      const str = String(rawStep || '').trim();
      const match = str.match(/^(\d+(?:-\d+)+|\d+s|\d+m|\d+)\s+(.+)$/i);
      if (match) {
        const rawQty = match[1];
        let restName = match[2].trim();
        let repsBadge = '';
        let numericReps = 0;

        if (rawQty.includes('-')) {
          const parts = rawQty.split('-').map(n => parseInt(n, 10)).filter(n => !isNaN(n));
          repsBadge = parts.length >= 2 ? `${parts[0]}→${parts[parts.length - 1]} LADDER` : `${rawQty} REPS`;
          numericReps = parts.reduce((acc, v) => acc + v, 0);
        } else if (/s$/i.test(rawQty)) {
          repsBadge = rawQty.toUpperCase();
        } else if (/m$/i.test(rawQty)) {
          repsBadge = rawQty;
        } else {
          repsBadge = `× ${rawQty}`;
          numericReps = parseInt(rawQty, 10) || 0;
        }

        let sideBadge = '';
        const sideMatch = restName.match(/\s*\((L|R|Left|Right|Each Side|Odd Min|Even Min)\)\s*$/i);
        if (sideMatch) {
          const token = sideMatch[1].toUpperCase();
          if (token === 'L' || token === 'LEFT') sideBadge = 'LEFT';
          else if (token === 'R' || token === 'RIGHT') sideBadge = 'RIGHT';
          else sideBadge = token;
          restName = restName.slice(0, sideMatch.index).trim();
        }

        return { repsBadge, moveName: restName, sideBadge, numericReps, rawStep: str };
      }

      return { repsBadge: 'FLOW', moveName: str, sideBadge: '', numericReps: 0, rawStep: str };
    }
    window.parseFlowStepString = parseFlowStepString;

    function setInlineCondFlowStep(exId, idx) {
      const ex = activeWorkoutPlan[currentExIdx] || getAllExercises().find(e => e.id === exId);
      const flowSteps = (ex && Array.isArray(ex.flowSteps)) ? ex.flowSteps : [];
      const totalSteps = flowSteps.length || 1;
      const nextIdx = ((idx % totalSteps) + totalSteps) % totalSteps;
      inlineTimerState.activeFlowStepIdx = nextIdx;
      inlineTimerState.flowStepIdx = nextIdx;
      if (ex) renderCurrentExercise();
      if (flowSteps[nextIdx]) {
        const parsed = parseFlowStepString(flowSteps[nextIdx]);
        speak(`Move ${nextIdx + 1}: ${flowSteps[nextIdx].replace(/\(L\)/gi, 'Left').replace(/\(R\)/gi, 'Right')}`);
      }
      beep(580, 0.04);
    }
    window.setInlineCondFlowStep = setInlineCondFlowStep;

    function advanceInlineCondFlowStep(exId, delta) {
      const ex = activeWorkoutPlan[currentExIdx] || getAllExercises().find(e => e.id === exId);
      const flowSteps = (ex && Array.isArray(ex.flowSteps)) ? ex.flowSteps : [];
      const totalSteps = flowSteps.length;
      if (!totalSteps) return;
      const cur = inlineTimerState.activeFlowStepIdx !== undefined
        ? inlineTimerState.activeFlowStepIdx
        : (inlineTimerState.flowStepIdx || 0);
      const nextIdx = ((cur + (delta || 1)) % totalSteps + totalSteps) % totalSteps;
      inlineTimerState.activeFlowStepIdx = nextIdx;
      inlineTimerState.flowStepIdx = nextIdx;
      renderCurrentExercise();
      const rawStep = flowSteps[nextIdx];
      if (rawStep) {
        speak(`Move ${nextIdx + 1}: ${rawStep.replace(/\(L\)/gi, 'Left').replace(/\(R\)/gi, 'Right')}`);
      }
      if (typeof pulseHaptic === 'function') pulseHaptic([15]);
      beep(660, 0.05);
    }
    window.advanceInlineCondFlowStep = advanceInlineCondFlowStep;

    function renderInlineConditioningPlayer(ex, fmt) {
      const container = document.getElementById('setRows');
      if (!container) return;
      const st = inlineTimerState;
      const isLogged = Boolean(sessionLoggedSets[`${ex.id}_1`]?.logged);

      let phaseLabel = '';
      let phaseColor = 'var(--primary)';
      if (st.format === 'kb_flow') {
        if (st.inIntermission) {
          phaseLabel = st.intermissionMode === 'none_rest'
            ? `🔵 INTERMISSION • PASSIVE REST (60s)`
            : `🔁 INTERMISSION • ${st.intermissionMode.toUpperCase()}`;
          phaseColor = '#38bdf8';
        } else {
          phaseLabel = `🌊 ${ex.handMode === '1h' ? '1H' : '2H'} KB FLOW AMRAP • ${st.amrapRounds} ROUNDS`;
          phaseColor = 'var(--primary)';
        }
      } else if (st.format === 'interval') {
        phaseLabel = st.phase === 'work'
          ? `🟢 WORK • ROUND ${st.currentRound} OF ${st.rounds}`
          : `🔵 REST • NEXT: ROUND ${Math.min(st.rounds, st.currentRound + 1)}`;
        phaseColor = st.phase === 'work' ? '#10b981' : '#38bdf8';
      } else if (st.format === 'emom') {
        phaseLabel = `⏱ EMOM • MINUTE ${st.currentRound} OF ${st.rounds}`;
        phaseColor = 'var(--primary)';
      } else if (st.format === 'amrap') {
        phaseLabel = `🔥 AMRAP • ${st.amrapRounds} ROUNDS COMPLETED`;
        phaseColor = '#f59e0b';
      } else if (st.format === 'for_time') {
        phaseLabel = `🏁 FOR TIME • ${st.amrapRounds}/${st.rounds} ROUNDS`;
        phaseColor = '#a78bfa';
      } else {
        phaseLabel = st.phase === 'rest'
          ? `🔵 REST • SET ${st.currentRound} DONE`
          : (st.rounds > 1 ? `🟢 HOLD / WORK • SET ${st.currentRound} OF ${st.rounds}` : `🟢 STEADY STATE • ${formatClockMMSS(st.workSec)}`);
        phaseColor = st.phase === 'rest' ? '#38bdf8' : '#10b981';
      }

      let presetsHtml = '';
      if (st.format === 'kb_flow') {
        const minsList = [15, 20, 30, 40];
        presetsHtml = minsList.map(m => {
          const active = Math.round(st.durationSec / 60) === m;
          return `<button type="button" onclick="setInlinePreset('kb_flow', ${m}, 0, ${m})" style="flex:1; padding:5px 4px; font-size:10.5px; font-weight:800; border-radius:6px; cursor:pointer; border:1px solid ${active ? 'var(--primary)' : 'rgba(255,255,255,0.12)'}; background:${active ? 'var(--primary)' : 'rgba(255,255,255,0.04)'}; color:${active ? '#000' : 'var(--text-secondary)'};">${m} min</button>`;
        }).join('');
      } else if (st.format === 'interval') {
        const opts = [
          { label: '30/15 × 6', w: 30, r: 15, n: 6 },
          { label: '45/15 × 6', w: 45, r: 15, n: 6 },
          { label: '90/30 × 4', w: 90, r: 30, n: 4 },
          { label: '20/10 Tabata', w: 20, r: 10, n: 8 }
        ];
        presetsHtml = opts.map(o => {
          const active = st.workSec === o.w && st.restSec === o.r && st.rounds === o.n;
          return `<button type="button" onclick="setInlinePreset('interval', ${o.w}, ${o.r}, ${o.n})" style="flex:1; min-width:72px; padding:5px 4px; font-size:10px; font-weight:800; border-radius:6px; cursor:pointer; border:1px solid ${active ? 'var(--primary)' : 'rgba(255,255,255,0.12)'}; background:${active ? 'var(--primary)' : 'rgba(255,255,255,0.04)'}; color:${active ? '#000' : 'var(--text-secondary)'};">${o.label}</button>`;
        }).join('');
      } else if (st.format === 'amrap' || st.format === 'emom' || st.format === 'for_time') {
        const minsList = [8, 10, 12, 15];
        presetsHtml = minsList.map(m => {
          const active = st.format === 'emom' ? (st.rounds === m) : (Math.round(st.durationSec / 60) === m);
          return `<button type="button" onclick="setInlinePreset('${st.format}', ${m}, 0, ${m})" style="flex:1; padding:5px 4px; font-size:10.5px; font-weight:800; border-radius:6px; cursor:pointer; border:1px solid ${active ? 'var(--primary)' : 'rgba(255,255,255,0.12)'}; background:${active ? 'var(--primary)' : 'rgba(255,255,255,0.04)'}; color:${active ? '#000' : 'var(--text-secondary)'};">${m} min</button>`;
        }).join('');
      } else {
        const durations = st.workSec >= 300 ? [
          { label: '15m', sec: 900 }, { label: '25m', sec: 1500 }, { label: '35m', sec: 2100 }, { label: '45m', sec: 2700 }
        ] : [
          { label: '30s', sec: 30 }, { label: '45s', sec: 45 }, { label: '60s', sec: 60 }, { label: '90s', sec: 90 }
        ];
        presetsHtml = durations.map(d => {
          const active = st.workSec === d.sec;
          return `<button type="button" onclick="setInlinePreset('steady', ${d.sec}, ${st.restSec}, ${st.rounds})" style="flex:1; padding:5px 4px; font-size:10.5px; font-weight:800; border-radius:6px; cursor:pointer; border:1px solid ${active ? 'var(--primary)' : 'rgba(255,255,255,0.12)'}; background:${active ? 'var(--primary)' : 'rgba(255,255,255,0.04)'}; color:${active ? '#000' : 'var(--text-secondary)'};">${d.label}</button>`;
        }).join('');
      }

      // Build Ultra-Compact Zero-Scroll Flow Movement Grid & Integrated Timer + Live Spotlight Dock
      const flowSteps = Array.isArray(ex.flowSteps) ? ex.flowSteps : [];
      const bellKg = parseInt(String(ex.targetWeight || '20kg'), 10) || 20;
      const kbRepsRd = ex.kbRepsPerRound || 45;

      const renderSidePill = (sideBadge) => {
        if (!sideBadge) return '';
        const isLeft = sideBadge === 'LEFT';
        const isRight = sideBadge === 'RIGHT';
        const shortLabel = isLeft ? '(L)' : (isRight ? '(R)' : sideBadge);
        const bg = isLeft ? 'rgba(245,158,11,0.18)' : (isRight ? 'rgba(0,229,255,0.18)' : 'rgba(168,85,247,0.18)');
        const col = isLeft ? '#fbbf24' : (isRight ? '#38bdf8' : '#c084fc');
        const bdr = isLeft ? 'rgba(245,158,11,0.45)' : (isRight ? 'rgba(0,229,255,0.45)' : 'rgba(168,85,247,0.45)');
        return `<span style="font-size:9.5px; font-weight:900; padding:1px 4px; border-radius:4px; background:${bg}; border:1px solid ${bdr}; color:${col}; flex-shrink:0;">${shortLabel}</span>`;
      };

      const hasRoundCounter = (st.format === 'kb_flow' || st.format === 'amrap' || st.format === 'for_time');
      const escExId = escapeHtml(ex.id);
      const roundBtnHtml = hasRoundCounter ? `
<button type="button" data-ex-id="${escExId}" onclick="logInlineCondRound(this.dataset.exId)" style="padding:5px 9px; font-size:11px; font-weight:900; background:var(--primary); color:#000; border:none; border-radius:7px; cursor:pointer; white-space:nowrap;">+1 Rd (${st.amrapRounds})</button>
        ${st.amrapRounds > 0 ? `<button type="button" onclick="stepInlineRound(-1)" title="Subtract round" style="padding:4px 6px; font-size:11px; font-weight:800; border-radius:6px; border:1px solid rgba(255,255,255,0.18); background:rgba(255,255,255,0.06); color:#fff; cursor:pointer;">−</button>` : ''}
      ` : '';

      let spotlightLineHtml = '';
      let flowGridHtml = '';
      let sumNumericReps = 0;

      if (flowSteps.length > 0) {
        const parsedSteps = flowSteps.map(step => parseFlowStepString(step));
        const rawActiveIdx = st.activeFlowStepIdx !== undefined ? st.activeFlowStepIdx : (st.flowStepIdx || 0);
        const currIdx = ((rawActiveIdx % flowSteps.length) + flowSteps.length) % flowSteps.length;
        const currParsed = parsedSteps[currIdx];
        const nextIdx = (currIdx + 1) % flowSteps.length;
        const nextParsed = parsedSteps[nextIdx];

        sumNumericReps = parsedSteps.reduce((acc, p) => acc + (p.numericReps || 0), 0);

        spotlightLineHtml = `
<div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; padding-top:5px; border-top:1px solid rgba(0,245,212,0.22);">
<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap; min-width:0; flex:1;">
<span style="font-size:10px; font-weight:900; color:var(--teal, #00f5d4); letter-spacing:0.04em;">NOW (${currIdx + 1}/${flowSteps.length}):</span>
<strong style="font-size:13.5px; color:#fff; font-weight:900;">${escapeHtml(currParsed.moveName)}</strong>
              ${renderSidePill(currParsed.sideBadge)}
<span style="font-size:12px; font-weight:900; font-family:'JetBrains Mono',monospace; padding:2px 7px; border-radius:5px; background:rgba(0,245,212,0.2); border:1.5px solid var(--teal, #00f5d4); color:var(--teal, #00f5d4);">${escapeHtml(currParsed.repsBadge)}</span>
<span style="font-size:10.5px; font-weight:700; color:#94a3b8; white-space:nowrap;">
<span style="color:#38bdf8; font-weight:800;">UP NEXT ➔</span> #${nextIdx + 1} ${escapeHtml(nextParsed.moveName)} (${escapeHtml(nextParsed.repsBadge)})
</span>
</div>
<button type="button" data-ex-id="${escExId}" onclick="advanceInlineCondFlowStep(this.dataset.exId, 1)" style="padding:4px 9px; font-size:11px; font-weight:800; border-radius:7px; background:rgba(0,245,212,0.18); border:1px solid var(--teal, #00f5d4); color:var(--teal, #00f5d4); cursor:pointer; white-space:nowrap; flex-shrink:0;">
              Next ➔
</button>
</div>
        `;

        const ladderRowsHtml = parsedSteps.map((p, idx) => {
          const isCurrent = idx === currIdx;
          const isDone = idx < currIdx;
          const stepNumBg = isCurrent
            ? 'background:var(--teal, #00f5d4); color:#041318; border:1px solid var(--teal, #00f5d4); box-shadow:0 0 8px rgba(0,245,212,0.45);'
            : (isDone
              ? 'background:rgba(16,185,129,0.22); color:#34d399; border:1px solid rgba(16,185,129,0.45);'
              : 'background:rgba(255,255,255,0.07); color:#94a3b8; border:1px solid rgba(255,255,255,0.14);');
          const rowBg = isCurrent
            ? 'background:linear-gradient(90deg, rgba(0,245,212,0.2) 0%, rgba(0,229,255,0.08) 100%); border:1.5px solid var(--teal, #00f5d4); box-shadow:0 0 10px rgba(0,245,212,0.15);'
            : (isDone
              ? 'background:rgba(16,185,129,0.07); border:1px solid rgba(16,185,129,0.24);'
              : 'background:rgba(255,255,255,0.035); border:1px solid rgba(255,255,255,0.1);');
          const repPillStyle = isCurrent
            ? 'background:rgba(0,245,212,0.22); border:1.5px solid var(--teal, #00f5d4); color:var(--teal, #00f5d4);'
            : (isDone
              ? 'background:rgba(16,185,129,0.15); border:1px solid rgba(16,185,129,0.35); color:#6ee7b7;'
              : 'background:rgba(0,229,255,0.1); border:1px solid rgba(0,229,255,0.28); color:#7dd3fc;');

          return `
<button type="button" data-ex-id="${escExId}" data-step-idx="${idx}" onclick="setInlineCondFlowStep(this.dataset.exId, Number(this.dataset.stepIdx))" style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:6px; padding:5px 9px; border-radius:7px; cursor:pointer; text-align:left; transition:all 0.12s ease; min-width:0; ${rowBg}">
<div style="display:flex; align-items:center; gap:6px; min-width:0; flex:1;">
<span style="width:18px; height:18px; border-radius:5px; display:inline-flex; align-items:center; justify-content:center; font-size:10.5px; font-weight:900; font-family:'JetBrains Mono',monospace; flex-shrink:0; ${stepNumBg}">${isDone ? '✓' : (idx + 1)}</span>
<span style="font-size:13px; font-weight:800; color:#f8fafc; line-height:1.2;">${escapeHtml(p.moveName)}</span>
                ${renderSidePill(p.sideBadge)}
</div>
<span style="font-size:12px; font-weight:900; font-family:'JetBrains Mono',monospace; padding:2px 7px; border-radius:5px; white-space:nowrap; flex-shrink:0; ${repPillStyle}">${escapeHtml(p.repsBadge)}</span>
</button>
          `;
        }).join('');

        flowGridHtml = `
<div style="display:grid; grid-template-columns:1fr; gap:4px;">
            ${ladderRowsHtml}
</div>
        `;
      }

      const totalRepsRd = ex.repsPerRound || sumNumericReps || kbRepsRd;
      const totalTonnage = (st.format === 'kb_flow') ? (st.amrapRounds * kbRepsRd * bellKg) : 0;
      const totalReps = st.amrapRounds * totalRepsRd;

      const kbRestSecVal = Number(st.kbRestSec || _readSavedKbRestSec() || 60);
      const intermissionBanner = (st.format === 'kb_flow' && st.inIntermission) ? `
<div style="background:rgba(56,189,248,0.14); border:1.5px solid rgba(56,189,248,0.5); border-radius:8px; padding:6px 9px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
<div style="font-size:11px; font-weight:800; color:#7dd3fc;">
            ${st.intermissionMode === 'none_rest' ? `🧘 Rest Window (${st.kbRestActive ? formatClockMMSS(st.kbRestRemainingSec) : `${kbRestSecVal}s`}) — Shake Out Grip` : `🔁 Intermission: Complete ${st.intermissionMode}`}
</div>
<div style="display:flex; gap:4px; align-items:center;">
<button type="button" onclick="adjustKbFlowRestSeconds(-15)" style="padding:4px 7px; font-size:10px; font-weight:800; border-radius:5px; border:1px solid rgba(255,255,255,0.2); background:rgba(255,255,255,0.08); color:#fff; cursor:pointer;">−15s</button>
<button type="button" onclick="adjustKbFlowRestSeconds(15)" style="padding:4px 7px; font-size:10px; font-weight:800; border-radius:5px; border:1px solid rgba(255,255,255,0.2); background:rgba(255,255,255,0.08); color:#fff; cursor:pointer;">+15s</button>
<button type="button" onclick="finishKbFlowIntermission()" style="padding:4px 9px; font-size:10.5px; font-weight:900; border-radius:6px; border:none; background:#38bdf8; color:#000; cursor:pointer;">✓ Start Next Round</button>
</div>
</div>
      ` : '';

      let drawerExtraControlsHtml = '';
      if (st.format === 'kb_flow') {
        const weightPills = [16, 20, 24, 32].map(w => {
          const active = bellKg === w;
          return `<button type="button" onclick="setKbFlowWeight('${w}kg')" style="padding:3px 8px; font-size:10px; font-weight:800; border-radius:5px; cursor:pointer; border:1px solid ${active ? 'var(--primary)' : 'rgba(255,255,255,0.14)'}; background:${active ? 'var(--primary)' : 'rgba(255,255,255,0.04)'}; color:${active ? '#000' : 'var(--text-secondary)'};">${w}kg</button>`;
        }).join('');

        const restPills = [45, 60, 90].map(sec => {
          const active = kbRestSecVal === sec;
          return `<button type="button" onclick="setKbFlowRestSeconds(${sec})" style="padding:3px 8px; font-size:10px; font-weight:800; border-radius:5px; cursor:pointer; border:1px solid ${active ? 'var(--primary)' : 'rgba(255,255,255,0.14)'}; background:${active ? 'var(--primary)' : 'rgba(255,255,255,0.04)'}; color:${active ? '#000' : 'var(--text-secondary)'};">${sec}s</button>`;
        }).join('');

        const intermissionOpts = [
          { id: 'none_rest', label: `🧘 Rest Only (${kbRestSecVal}s)` },
          { id: '20 Mountain Climbers', label: '🧗 20 Mountain Climbers' },
          { id: '15 Air Squats', label: '🦵 15 Air Squats' },
          { id: '10 Burpees', label: '🔥 10 Burpees' },
          { id: '30s Hollow / Plank', label: '🧱 30s Hollow / Plank' },
          { id: '45s Boxer Bounce', label: '⚡ 45s Boxer Bounce' },
          { id: '10 Push-Ups', label: '💪 10 Push-Ups' }
        ];
        const intermissionPills = intermissionOpts.map(opt => {
          const active = st.intermissionMode === opt.id;
          return `<button type="button" onclick="setKbFlowIntermission('${opt.id}')" style="padding:3px 6px; font-size:10px; font-weight:700; border-radius:5px; cursor:pointer; border:1px solid ${active ? '#38bdf8' : 'rgba(255,255,255,0.12)'}; background:${active ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.03)'}; color:${active ? '#fff' : 'var(--text-muted)'};">${opt.label}</button>`;
        }).join('');

        drawerExtraControlsHtml = `
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
<span style="font-size:10.5px; font-weight:800; color:var(--text-secondary);">🔔 Bell Weight:</span>
<div style="display:flex; gap:4px;">${weightPills}</div>
</div>
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
<span style="font-size:10.5px; font-weight:800; color:var(--text-secondary);">⏱ Rest Timer (${kbRestSecVal}s):</span>
<div style="display:flex; gap:4px; align-items:center;">
<button type="button" onclick="adjustKbFlowRestSeconds(-15)" style="padding:3px 7px; font-size:10px; font-weight:800; border-radius:5px; cursor:pointer; border:1px solid rgba(255,255,255,0.16); background:rgba(255,255,255,0.06); color:#fff;">−15s</button>
${restPills}
<button type="button" onclick="adjustKbFlowRestSeconds(15)" style="padding:3px 7px; font-size:10px; font-weight:800; border-radius:5px; cursor:pointer; border:1px solid rgba(255,255,255,0.16); background:rgba(255,255,255,0.06); color:#fff;">+15s</button>
</div>
</div>
<div>
<div style="font-size:10px; font-weight:800; color:var(--text-muted); text-transform:uppercase; margin-bottom:4px;">Between-Round Intermission:</div>
<div style="display:flex; flex-wrap:wrap; gap:4px;">${intermissionPills}</div>
</div>
        `;
      }

      const whyText = ex.rationale || ex.why || 'Selected for target metabolic & biomechanical conditioning.';
      const drawerSummaryText = st.format === 'kb_flow'
        ? `⚙️ Flow Setup (Bell: ${bellKg}kg • ${Math.round(st.durationSec / 60)}m • Rest: ${kbRestSecVal}s) & Coaching Cues`
        : `⚙️ Timer Presets (${st.format.toUpperCase()}) & Coaching Cues`;

      const kbStageLaunchBar = (st.format === 'kb_flow') ? `
<button type="button" id="btnOpenKbFlowStage" onclick="openKbFlowStage()" style="width:100%; padding:9px 12px; border-radius:9px; border:1.5px solid var(--primary); background:linear-gradient(135deg, rgba(0,229,255,0.22), rgba(16,185,129,0.16)); color:#fff; font-size:12.5px; font-weight:900; letter-spacing:0.03em; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:7px;">
<span>⛶ FULL-SCREEN FLOW STAGE (ZERO-SCROLL 2M VIEW)</span>
</button>
      ` : '';

      const bottomStatusText = st.format === 'kb_flow'
        ? `${st.amrapRounds} Rds • ${totalReps.toLocaleString()} reps • ${totalTonnage.toLocaleString()}kg tonnage`
        : ((st.format === 'amrap' || st.format === 'for_time')
          ? `${st.amrapRounds} Rds completed • ${totalReps > 0 ? totalReps + ' reps' : 'Auto-logs stimulus'}`
          : ((fmt.prevRounds !== null && fmt.prevRounds !== undefined)
            ? `Prev benchmark: ${fmt.prevRounds} rds`
            : `Goldfish Timer • Auto-logs session`));

      const isOt = Boolean(st.overtimeActive);
      const otCp = Math.max(0, Number(st.checkpointedRounds !== null && st.checkpointedRounds !== undefined ? st.checkpointedRounds : (st.amrapRounds || 0)));
      const effectivePhaseLabel = isOt ? 'OVERTIME • FINISH ROUND' : phaseLabel;
      const effectivePhaseColor = isOt ? 'var(--crimson-text)' : phaseColor;
      const otInlineActionsHtml = isOt ? `
<div style="display:flex; flex-direction:column; gap:7px; margin-top:4px;">
<button type="button" id="btnInlineOvertimePlusOne" class="overtime-btn-primary" onclick="finalizeInlineOvertime('${escExId}', 'manual_plus_one')">${_formatOvertimeBtnLabel(otCp + 1, true)}</button>
<button type="button" id="btnInlineOvertimeExact" class="overtime-btn-secondary" onclick="finalizeInlineOvertime('${escExId}', 'manual_no_extra')">${otCp > 0 ? _formatOvertimeBtnLabel(otCp, false) : 'Discard (0 Rounds)'}</button>
</div>
      ` : '';

      const playerHtml = `
<div style="background:rgba(3,12,20,0.78); border:1.5px solid ${isOt ? 'var(--crimson)' : 'rgba(0,245,212,0.35)'}; border-radius:10px; padding:7px 8px; display:flex; flex-direction:column; gap:6px;">
          ${kbStageLaunchBar}
<div style="background:${isOt ? 'var(--crimson-glow)' : 'linear-gradient(135deg, rgba(0,245,212,0.14) 0%, rgba(16,185,129,0.09) 100%)'}; border:1px solid ${isOt ? 'var(--crimson)' : 'rgba(0,245,212,0.42)'}; border-radius:8px; padding:7px 9px; display:flex; flex-direction:column; gap:5px;">
<div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
<div id="inlineTimerDigits" class="inline-timer-digits${isOt ? ' is-overtime' : ''}">${formatInlineDisplayClock(st)}</div>
                ${isOt ? '<span class="overtime-badge">OVERTIME</span>' : `<button type="button" onclick="toggleInlineTimer()" style="padding:5px 10px; border-radius:7px; border:none; background:${st.running ? '#f59e0b' : 'var(--primary)'}; color:#000; font-size:11px; font-weight:900; cursor:pointer;">${st.running ? '⏸' : '▶ Start'}</button>`}
                ${isOt ? '' : `<button type="button" onclick="resetInlineTimer()" title="Reset timer" style="padding:5px 7px; border-radius:7px; border:1px solid rgba(255,255,255,0.16); background:rgba(255,255,255,0.06); color:#fff; font-size:11px; font-weight:800; cursor:pointer;">↺</button>`}
                ${(!isOt && (st.format === 'interval' || st.format === 'emom' || st.rounds > 1)) ? `<button type="button" onclick="skipInlinePhase()" title="Next phase" style="padding:5px 7px; border-radius:7px; border:1px solid rgba(255,255,255,0.16); background:rgba(255,255,255,0.06); color:#fff; font-size:11px; font-weight:800; cursor:pointer;">⏭</button>` : ''}
                ${isOt ? '' : roundBtnHtml}
</div>
<span id="inlineTimerPhaseBadge" style="font-size:10px; font-weight:800; color:${effectivePhaseColor}; letter-spacing:0.03em; text-transform:uppercase;">${effectivePhaseLabel}</span>
</div>
            ${otInlineActionsHtml}
            ${spotlightLineHtml}
</div>
          ${flowGridHtml}
          ${isOt ? '' : intermissionBanner}
          ${isOt ? '' : `
<details data-details-key="inline_conditioning_drill" style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.09); border-radius:7px; padding:5px 8px;">
<summary style="font-size:10.5px; font-weight:800; color:#cbd5e1; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center; gap:6px;">
<span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${drawerSummaryText}</span>
<span style="font-size:10px; color:var(--primary); flex-shrink:0;">▼</span>
</summary>
<div style="margin-top:7px; padding-top:7px; border-top:1px solid rgba(255,255,255,0.08); display:flex; flex-direction:column; gap:7px; font-size:11px;">
<div>
<div style="font-size:10px; font-weight:800; color:var(--text-muted); text-transform:uppercase; margin-bottom:4px;">Duration / Interval Presets:</div>
<div style="display:flex; gap:4px; flex-wrap:wrap;">${presetsHtml}</div>
</div>
              ${drawerExtraControlsHtml}
<div style="color:#e2e8f0; line-height:1.35;"><strong style="color:var(--primary);">Coaching Cue:</strong> ${escapeHtml(ex.cue || '')}</div>
<div style="color:var(--text-secondary); line-height:1.35;"><strong>Why Selected:</strong> ${escapeHtml(whyText)}</div>
<div style="display:flex; gap:6px;">
<button type="button" onclick="openSwapModal('swap')" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.16); color:#fff; border-radius:6px; padding:4px 8px; font-size:10.5px; font-weight:700; cursor:pointer; flex:1;">⇄ Swap Session</button>
<button type="button" onclick="openEditLoadModalForActive()" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.16); color:#fff; border-radius:6px; padding:4px 8px; font-size:10.5px; font-weight:700; cursor:pointer; flex:1;">✎ Edit Bell / Target</button>
</div>
</div>
</details>
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; padding:2px 2px 0;">
<span style="font-size:10.5px; font-weight:800; color:#94a3b8;">${bottomStatusText}</span>
<button type="button" data-ex-id="${escExId}" onclick="completeInlineConditioning(this.dataset.exId)" style="padding:5px 11px; border-radius:7px; background:${isLogged ? '#10b981' : 'rgba(16,185,129,0.22)'}; border:1px solid rgba(16,185,129,0.55); color:${isLogged ? '#000' : '#34d399'}; font-size:11px; font-weight:900; cursor:pointer; white-space:nowrap;">
              ${isLogged ? '✓ Session Logged' : '✓ Complete & Log Session'}
</button>
</div>
          `}
</div>
      `;
      const applyHtml = () => { container.innerHTML = playerHtml; };
      if (typeof _withPreservedDetails === 'function') {
        _withPreservedDetails(applyHtml);
      } else {
        applyHtml();
      }
      if (inlineTimerState && inlineTimerState.kbStageOpen) {
        renderKbFlowStageHud();
      }
    }

    function setKbFlowRestSeconds(sec) {
      if (_guardOvertimeLocked('rest')) return inlineTimerState.kbRestSec;
      const clamped = Math.max(15, Math.min(180, Math.round(Number(sec) || 60)));
      inlineTimerState.kbRestSec = clamped;
      try { localStorage.setItem('pulse_kb_rest_sec', String(clamped)); } catch (e) {}
      if (inlineTimerState.kbRestActive) {
        inlineTimerState.kbRestEndMs = Date.now() + clamped * 1000;
        inlineTimerState.kbRestRemainingSec = clamped;
        inlineTimerState.kbRestLastBeepSec = null;
      }
      const ex = activeWorkoutPlan[currentExIdx];
      if (ex) renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      if (inlineTimerState.kbStageOpen) renderKbFlowStageHud();
      if (typeof beep === 'function') beep(640, 0.05);
      return clamped;
    }
    window.setKbFlowRestSeconds = setKbFlowRestSeconds;

    function adjustKbFlowRestSeconds(deltaSec) {
      if (_guardOvertimeLocked('rest')) return inlineTimerState.kbRestSec;
      const delta = Math.round(Number(deltaSec) || 0);
      const curTarget = Number(inlineTimerState.kbRestSec || _readSavedKbRestSec() || 60);
      const nextTarget = Math.max(15, Math.min(180, curTarget + delta));
      inlineTimerState.kbRestSec = nextTarget;
      try { localStorage.setItem('pulse_kb_rest_sec', String(nextTarget)); } catch (e) {}
      if (inlineTimerState.kbRestActive && inlineTimerState.kbRestEndMs) {
        inlineTimerState.kbRestEndMs += delta * 1000;
        const rem = Math.max(0, Math.ceil((inlineTimerState.kbRestEndMs - Date.now()) / 1000));
        inlineTimerState.kbRestRemainingSec = rem;
        inlineTimerState.kbRestLastBeepSec = null;
        if (rem <= 0) {
          finishKbFlowIntermission();
          return nextTarget;
        }
      }
      const ex = activeWorkoutPlan[currentExIdx];
      if (ex) renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      if (inlineTimerState.kbStageOpen) renderKbFlowStageHud();
      if (typeof beep === 'function') beep(delta > 0 ? 720 : 540, 0.05);
      return nextTarget;
    }
    window.adjustKbFlowRestSeconds = adjustKbFlowRestSeconds;

    function _tickKbFlowRest() {
      const st = inlineTimerState;
      if (!st || !st.kbRestActive || !st.kbRestEndMs) return;
      const rem = Math.max(0, Math.ceil((st.kbRestEndMs - Date.now()) / 1000));
      if (rem !== st.kbRestRemainingSec) {
        st.kbRestRemainingSec = rem;
        const hudDigits = typeof document !== 'undefined' ? document.getElementById('kbStageRestDigits') : null;
        if (hudDigits) hudDigits.innerText = formatClockMMSS(rem);
        if (rem >= 1 && rem <= 3 && st.kbRestLastBeepSec !== rem) {
          st.kbRestLastBeepSec = rem;
          if (typeof beep === 'function') beep(660, 0.08);
        }
        if (rem <= 0) {
          stopKbFlowRestCountdown(true);
          if (typeof beep === 'function') beep(980, 0.22);
          if (typeof pulseHaptic === 'function') pulseHaptic([30, 40, 30]);
          if (typeof speak === 'function') speak(`Round ${(st.amrapRounds || 0) + 1}, Go!`);
          const ex = activeWorkoutPlan[currentExIdx];
          if (ex) renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
          if (st.kbStageOpen) renderKbFlowStageHud();
        }
      }
    }

    function startKbFlowRestCountdown(secOpt = null) {
      if (inlineTimerState && inlineTimerState.overtimeActive) return 0;
      stopKbFlowRestCountdown(false);
      const sec = Math.max(15, Math.min(180, Math.round(Number(secOpt || inlineTimerState.kbRestSec || _readSavedKbRestSec() || 60))));
      inlineTimerState.kbRestSec = sec;
      inlineTimerState.kbRestActive = true;
      inlineTimerState.inIntermission = true;
      inlineTimerState.kbRestRemainingSec = sec;
      inlineTimerState.kbRestEndMs = Date.now() + sec * 1000;
      inlineTimerState.kbRestLastBeepSec = null;
      inlineTimerState.kbRestIntervalId = setInterval(_tickKbFlowRest, 250);
      if (typeof requestWakeLock === 'function') requestWakeLock();
      return sec;
    }

    function formatKbFlowScaleSummary(exOpt = null) {
      const scales = (inlineTimerState && inlineTimerState.kbFlowScales && typeof inlineTimerState.kbFlowScales === 'object')
        ? inlineTimerState.kbFlowScales
        : {};
      const entries = Object.values(scales).filter((s) => s && (s.skipped || (s.repsOverride !== null && s.repsOverride !== undefined)));
      if (!entries.length) return '';
      const byRound = {};
      entries.forEach((s) => {
        const rk = `R${Math.max(1, Number(s.fromRound || 1))}+`;
        if (!byRound[rk]) byRound[rk] = [];
        if (s.skipped) {
          byRound[rk].push(`no ${s.moveName}`);
        } else {
          byRound[rk].push(`${s.repsOverride}x ${s.moveName}`);
        }
      });
      return Object.entries(byRound)
        .map(([rk, parts]) => `${rk}: ${parts.join(', ')}`)
        .join('; ');
    }
    window.formatKbFlowScaleSummary = formatKbFlowScaleSummary;

    function selectKbFlowScaleStep(stepIdx) {
      const idx = Number(stepIdx);
      inlineTimerState.kbSelectedScaleStepIdx = (inlineTimerState.kbSelectedScaleStepIdx === idx) ? null : idx;
      renderKbFlowStageHud();
    }
    window.selectKbFlowScaleStep = selectKbFlowScaleStep;

    function scaleKbFlowStepReps(stepIdx, delta) {
      const ex = activeWorkoutPlan[currentExIdx];
      const flowSteps = (ex && Array.isArray(ex.flowSteps)) ? ex.flowSteps : [];
      const rawStep = flowSteps[Number(stepIdx)];
      if (!rawStep) return null;
      const parsed = parseFlowStepString(rawStep);
      if (!inlineTimerState.kbFlowScales) inlineTimerState.kbFlowScales = {};
      const existing = inlineTimerState.kbFlowScales[stepIdx] || null;
      const baseReps = existing && existing.repsOverride != null
        ? Number(existing.repsOverride)
        : (parsed.numericReps > 0 ? parsed.numericReps : 6);
      const nextReps = Math.max(1, Math.min(30, baseReps + Number(delta || 0)));
      const fromRound = Math.max(1, Number(inlineTimerState.amrapRounds || 0) + 1);
      inlineTimerState.kbFlowScales[stepIdx] = {
        fromRound: existing ? existing.fromRound : fromRound,
        repsOverride: nextReps,
        skipped: false,
        moveName: parsed.moveName,
        origReps: parsed.repsBadge
      };
      if (typeof beep === 'function') beep(620, 0.05);
      renderKbFlowStageHud();
      return inlineTimerState.kbFlowScales[stepIdx];
    }
    window.scaleKbFlowStepReps = scaleKbFlowStepReps;

    function toggleKbFlowStepSkip(stepIdx) {
      const ex = activeWorkoutPlan[currentExIdx];
      const flowSteps = (ex && Array.isArray(ex.flowSteps)) ? ex.flowSteps : [];
      const rawStep = flowSteps[Number(stepIdx)];
      if (!rawStep) return null;
      const parsed = parseFlowStepString(rawStep);
      if (!inlineTimerState.kbFlowScales) inlineTimerState.kbFlowScales = {};
      const existing = inlineTimerState.kbFlowScales[stepIdx] || null;
      const nextSkipped = !(existing && existing.skipped);
      const fromRound = Math.max(1, Number(inlineTimerState.amrapRounds || 0) + 1);
      if (!nextSkipped && (!existing || existing.repsOverride == null)) {
        delete inlineTimerState.kbFlowScales[stepIdx];
      } else {
        inlineTimerState.kbFlowScales[stepIdx] = {
          fromRound: existing ? existing.fromRound : fromRound,
          repsOverride: existing ? existing.repsOverride : null,
          skipped: nextSkipped,
          moveName: parsed.moveName,
          origReps: parsed.repsBadge
        };
      }
      if (typeof beep === 'function') beep(nextSkipped ? 460 : 720, 0.06);
      renderKbFlowStageHud();
      return inlineTimerState.kbFlowScales[stepIdx] || null;
    }
    window.toggleKbFlowStepSkip = toggleKbFlowStepSkip;

    function resetKbFlowStepScale(stepIdx) {
      if (inlineTimerState && inlineTimerState.kbFlowScales) {
        delete inlineTimerState.kbFlowScales[stepIdx];
      }
      inlineTimerState.kbSelectedScaleStepIdx = null;
      renderKbFlowStageHud();
    }
    window.resetKbFlowStepScale = resetKbFlowStepScale;

    function cycleKbFlowWeight() {
      const weights = [16, 20, 24, 32];
      const ex = activeWorkoutPlan[currentExIdx];
      const cur = parseInt(String((ex && ex.targetWeight) || '20kg'), 10) || 20;
      const next = weights[(weights.indexOf(cur) + 1) % weights.length];
      setKbFlowWeight(`${next}kg`);
      if (inlineTimerState.kbStageOpen) renderKbFlowStageHud();
      return `${next}kg`;
    }
    window.cycleKbFlowWeight = cycleKbFlowWeight;

    function setKbFlowStageView(mode) {
      inlineTimerState.kbStageView = (mode === 'spotlight') ? 'spotlight' : 'all';
      renderKbFlowStageHud();
    }
    window.setKbFlowStageView = setKbFlowStageView;

    function openKbFlowStage() {
      const ex = activeWorkoutPlan[currentExIdx];
      if (!ex) return false;
      const fmt = getExerciseFormatConfig(ex);
      initInlineTimerForExercise(ex, fmt);
      inlineTimerState.kbStageOpen = true;
      if (!inlineTimerState.kbStageView) inlineTimerState.kbStageView = 'all';
      if (typeof requestWakeLock === 'function') requestWakeLock();
      const overlay = typeof document !== 'undefined' ? document.getElementById('kbFlowStageOverlay') : null;
      if (overlay) {
        overlay.classList.add('active');
        overlay.setAttribute('aria-hidden', 'false');
      }
      renderKbFlowStageHud();
      if (typeof beep === 'function') beep(780, 0.07);
      return true;
    }
    window.openKbFlowStage = openKbFlowStage;

    function closeKbFlowStage() {
      inlineTimerState.kbStageOpen = false;
      inlineTimerState.kbSelectedScaleStepIdx = null;
      const overlay = typeof document !== 'undefined' ? document.getElementById('kbFlowStageOverlay') : null;
      if (overlay) {
        overlay.classList.remove('active');
        overlay.setAttribute('aria-hidden', 'true');
        overlay.innerHTML = '';
      }
      const ex = activeWorkoutPlan[currentExIdx];
      if (ex) renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      return true;
    }
    window.closeKbFlowStage = closeKbFlowStage;

    function renderKbFlowStageHud() {
      const overlay = typeof document !== 'undefined' ? document.getElementById('kbFlowStageOverlay') : null;
      if (!overlay || !inlineTimerState || !inlineTimerState.kbStageOpen) return;
      const ex = activeWorkoutPlan[currentExIdx];
      if (!ex) return;
      const st = inlineTimerState;
      const flowSteps = Array.isArray(ex.flowSteps) ? ex.flowSteps : [];
      const bellKg = parseInt(String(ex.targetWeight || '20kg'), 10) || 20;
      const kbRestSecVal = Number(st.kbRestSec || _readSavedKbRestSec() || 60);
      const viewMode = st.kbStageView === 'spotlight' ? 'spotlight' : 'all';
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const scales = st.kbFlowScales || {};
      const selIdx = st.kbSelectedScaleStepIdx;

      const isOt = Boolean(st.overtimeActive);
      const otCp = Math.max(0, Number(st.checkpointedRounds !== null && st.checkpointedRounds !== undefined ? st.checkpointedRounds : (st.amrapRounds || 0)));
      const restBannerHtml = (!isOt && st.kbRestActive) ? `
<div class="kb-stage-rest-banner">
<div>
<div style="font-size:11px; font-weight:900; color:var(--primary); text-transform:uppercase; letter-spacing:0.06em;">🧘 REST BEFORE ROUND ${(st.amrapRounds || 0) + 1}</div>
<div id="kbStageRestDigits" class="kb-stage-rest-digits">${formatClockMMSS(st.kbRestRemainingSec)}</div>
</div>
<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
<button type="button" onclick="adjustKbFlowRestSeconds(-15)" style="padding:10px 12px; border-radius:9px; border:1px solid rgba(255,255,255,0.22); background:rgba(255,255,255,0.08); color:#fff; font-size:14px; font-weight:900; cursor:pointer;">−15s</button>
<button type="button" onclick="adjustKbFlowRestSeconds(15)" style="padding:10px 12px; border-radius:9px; border:1px solid rgba(255,255,255,0.22); background:rgba(255,255,255,0.08); color:#fff; font-size:14px; font-weight:900; cursor:pointer;">+15s</button>
<button type="button" onclick="finishKbFlowIntermission()" style="padding:10px 14px; border-radius:9px; border:none; background:var(--success); color:var(--bg); font-size:14px; font-weight:900; cursor:pointer;">GO NOW ➔</button>
</div>
</div>
      ` : '';

      let mainStageHtml = '';
      if (viewMode === 'spotlight' && flowSteps.length > 0) {
        const curIdx = Math.max(0, Math.min(flowSteps.length - 1, Number(st.activeFlowStepIdx || 0)));
        const nextIdx = (curIdx + 1) % flowSteps.length;
        const curP = parseFlowStepString(flowSteps[curIdx]);
        const nextP = parseFlowStepString(flowSteps[nextIdx]);
        const curScale = scales[curIdx];
        const curRepDisp = curScale && curScale.skipped
          ? `SKIPPED (R${curScale.fromRound}+)`
          : (curScale && curScale.repsOverride != null ? `× ${curScale.repsOverride} (R${curScale.fromRound}+)` : curP.repsBadge);
        mainStageHtml = `
<div class="kb-stage-board" style="justify-content:center; gap:14px; padding:6px 4px;">
<div style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:16px; border-radius:14px; background:var(--surface-elevated); border:2px solid var(--primary);">
<div style="font-size:13px; font-weight:900; color:var(--primary); letter-spacing:0.08em; text-transform:uppercase;">MOVE ${curIdx + 1} OF ${flowSteps.length}</div>
<div style="font-size:clamp(28px, 8vw, 44px); font-weight:900; color:#fff; line-height:1.12; margin-top:8px;">${esc(curP.moveName)} ${curP.sideBadge ? `(${esc(curP.sideBadge)})` : ''}</div>
<div style="font-family:var(--font-mono); font-size:clamp(26px, 7vw, 40px); font-weight:900; color:var(--primary); margin-top:10px;">${esc(curRepDisp)}</div>
</div>
<div style="padding:10px 14px; border-radius:10px; background:var(--surface); border:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
<span style="font-size:13px; font-weight:800; color:var(--text-muted); text-transform:uppercase;">UP NEXT:</span>
<span style="font-size:16px; font-weight:900; color:#fff;">${esc(nextP.moveName)} • ${esc(nextP.repsBadge)}</span>
</div>
<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
<button type="button" onclick="stepInlineCondFlow('${esc(ex.id)}', -1); renderKbFlowStageHud();" style="min-height:52px; border-radius:10px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:16px; font-weight:900; cursor:pointer;">◀ PREV MOVE</button>
<button type="button" onclick="stepInlineCondFlow('${esc(ex.id)}', 1); renderKbFlowStageHud();" style="min-height:52px; border-radius:10px; border:none; background:rgba(0,229,255,0.22); color:var(--primary); font-size:16px; font-weight:900; cursor:pointer;">NEXT MOVE ▶</button>
</div>
</div>
        `;
      } else {
        const dense = flowSteps.length >= 7;
        const nameSize = dense ? 'clamp(15px, 4.1vw, 21px)' : 'clamp(18px, 5vw, 26px)';
        const repSize = dense ? 'clamp(15px, 4vw, 20px)' : 'clamp(18px, 4.8vw, 24px)';
        const numSize = dense ? '24px' : '28px';
        const rowsHtml = flowSteps.map((rawStep, idx) => {
          const p = parseFlowStepString(rawStep);
          const sc = scales[idx] || null;
          const isSel = selIdx === idx;
          const isSkip = Boolean(sc && sc.skipped);
          const isScaled = Boolean(sc && !isSkip && sc.repsOverride != null);
          const rowCls = `kb-stage-move-row${isSel ? ' is-selected' : ''}${isScaled ? ' is-scaled' : ''}${isSkip ? ' is-skipped' : ''}`;
          const repText = isSkip
            ? `SKIP R${sc.fromRound}+`
            : (isScaled ? `× ${sc.repsOverride} (R${sc.fromRound}+)` : p.repsBadge);
          const sideHtml = p.sideBadge ? `<span style="font-size:12px; font-weight:900; color:var(--amber); margin-left:6px;">${esc(p.sideBadge)}</span>` : '';
          return `
<button type="button" class="${rowCls}" onclick="selectKbFlowScaleStep(${idx})">
<div style="display:flex; align-items:center; gap:10px; min-width:0; flex:1;">
<span style="width:${numSize}; height:${numSize}; border-radius:7px; display:inline-flex; align-items:center; justify-content:center; font-family:var(--font-mono); font-size:14px; font-weight:900; background:rgba(255,255,255,0.1); color:var(--primary); flex-shrink:0;">${idx + 1}</span>
<span class="kb-stage-move-name" style="font-size:${nameSize}; ${isSkip ? 'text-decoration:line-through;' : ''}">${esc(p.moveName)}${sideHtml}</span>
</div>
<span class="kb-stage-move-reps" style="font-size:${repSize}; ${isScaled ? 'color:var(--amber); border-color:var(--amber); background:rgba(245,158,11,0.14);' : (isSkip ? 'color:var(--crimson-text); border-color:var(--crimson); background:rgba(239,68,68,0.14);' : '')}">${esc(repText)}</span>
</button>
          `;
        }).join('');
        mainStageHtml = `<div class="kb-stage-board">${rowsHtml}</div>`;
      }

      let scaleBarHtml = '';
      if (viewMode === 'all' && selIdx !== null && selIdx !== undefined && flowSteps[selIdx]) {
        const selP = parseFlowStepString(flowSteps[selIdx]);
        const selSc = scales[selIdx];
        scaleBarHtml = `
<div class="kb-stage-scale-bar">
<span style="font-size:11.5px; font-weight:800; color:var(--amber);">✎ Scale: ${esc(selP.moveName)}</span>
<div style="display:flex; gap:5px; flex-wrap:wrap;">
<button type="button" onclick="scaleKbFlowStepReps(${selIdx}, -2)" style="padding:5px 8px; border-radius:6px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:11.5px; font-weight:800; cursor:pointer;">−2</button>
<button type="button" onclick="scaleKbFlowStepReps(${selIdx}, -1)" style="padding:5px 8px; border-radius:6px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:11.5px; font-weight:800; cursor:pointer;">−1</button>
<button type="button" onclick="scaleKbFlowStepReps(${selIdx}, 1)" style="padding:5px 8px; border-radius:6px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:11.5px; font-weight:800; cursor:pointer;">+1</button>
<button type="button" onclick="toggleKbFlowStepSkip(${selIdx})" style="padding:5px 8px; border-radius:6px; border:1px solid var(--crimson); background:rgba(239,68,68,0.16); color:#fff; font-size:11.5px; font-weight:800; cursor:pointer;">${selSc && selSc.skipped ? 'Restore' : 'Skip'}</button>
${selSc ? `<button type="button" onclick="resetKbFlowStepScale(${selIdx})" style="padding:5px 8px; border-radius:6px; border:1px solid var(--border); background:transparent; color:var(--text-muted); font-size:11.5px; font-weight:700; cursor:pointer;">Reset</button>` : ''}
<button type="button" onclick="selectKbFlowScaleStep(${selIdx})" style="padding:5px 9px; border-radius:6px; border:1px solid var(--primary); background:rgba(0,229,255,0.14); color:var(--primary); font-size:11.5px; font-weight:800; cursor:pointer;">Done</button>
</div>
</div>
        `;
      }

      const restPresetsHtml = [45, 60, 90].map((sec) => {
        const active = kbRestSecVal === sec;
        return `<button type="button" onclick="setKbFlowRestSeconds(${sec})" style="padding:5px 9px; border-radius:6px; border:1px solid ${active ? 'var(--primary)' : 'var(--border)'}; background:${active ? 'var(--primary)' : 'var(--surface-elevated)'}; color:${active ? 'var(--bg)' : 'var(--text-secondary)'}; font-size:11.5px; font-weight:900; cursor:pointer;">${sec}s</button>`;
      }).join('');

      const primaryBtnText = st.kbRestActive
        ? `✓ START ROUND ${(st.amrapRounds || 0) + 1} NOW`
        : `+1 ROUND (RD ${(st.amrapRounds || 0) + 1}) • START ${kbRestSecVal}s REST`;
      const primaryBtnAction = st.kbRestActive
        ? 'finishKbFlowIntermission()'
        : `logInlineCondRound('${esc(ex.id)}')`;

      const stageBottomHtml = isOt ? `
<div class="kb-stage-bottom">
<button type="button" id="btnKbStageOvertimePlusOne" class="overtime-btn-primary" onclick="finalizeInlineOvertime('${esc(ex.id)}', 'manual_plus_one')">${_formatOvertimeBtnLabel(otCp + 1, true)}</button>
<button type="button" id="btnKbStageOvertimeExact" class="overtime-btn-secondary" onclick="finalizeInlineOvertime('${esc(ex.id)}', 'manual_no_extra')">${otCp > 0 ? _formatOvertimeBtnLabel(otCp, false) : 'Discard (0 Rounds)'}</button>
</div>
      ` : `
<div class="kb-stage-bottom">
<div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
<div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
<span style="font-size:11px; font-weight:800; color:var(--text-muted);">Rest:</span>
<button type="button" onclick="adjustKbFlowRestSeconds(-15)" style="padding:5px 8px; border-radius:6px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:11.5px; font-weight:900; cursor:pointer;">−15s</button>
${restPresetsHtml}
<button type="button" onclick="adjustKbFlowRestSeconds(15)" style="padding:5px 8px; border-radius:6px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:11.5px; font-weight:900; cursor:pointer;">+15s</button>
</div>
<button type="button" onclick="completeInlineConditioning('${esc(ex.id)}'); closeKbFlowStage();" style="padding:6px 11px; border-radius:7px; border:1px solid var(--success); background:rgba(16,185,129,0.18); color:var(--success); font-size:11.5px; font-weight:900; cursor:pointer;">✓ Finish &amp; Save</button>
</div>
<button type="button" id="btnKbStagePrimaryRound" class="kb-stage-primary-btn${st.kbRestActive ? ' is-resting' : ''}" onclick="${primaryBtnAction}">${primaryBtnText}</button>
</div>
      `;

      overlay.innerHTML = `
<div class="kb-stage-top${isOt ? ' is-overtime' : ''}">
<div style="display:flex; align-items:center; gap:6px; min-width:0; flex-wrap:nowrap; overflow:hidden;">
<strong style="font-size:14px; font-weight:900; color:${isOt ? 'var(--crimson-text)' : 'var(--primary)'}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:${isOt ? '130px' : '170px'};">${esc(ex.name)}</strong>
${isOt ? '<span class="overtime-badge">OVERTIME</span>' : `<button type="button" onclick="cycleKbFlowWeight()" style="padding:4px 8px; border-radius:6px; border:1px solid var(--primary); background:rgba(0,229,255,0.14); color:#fff; font-size:12px; font-weight:900; cursor:pointer;">🔔 ${bellKg}kg</button>`}
${isOt ? '' : `<button type="button" onclick="setKbFlowStageView('${viewMode === 'all' ? 'spotlight' : 'all'}')" style="padding:4px 8px; border-radius:6px; border:1px solid var(--border); background:var(--surface-elevated); color:var(--text-secondary); font-size:11px; font-weight:800; cursor:pointer;">${viewMode === 'all' ? 'Spotlight' : 'All Moves'}</button>`}
</div>
<div style="display:flex; align-items:center; gap:7px; flex-shrink:0;">
${isOt
  ? `<span id="kbStageClockDigits" class="kb-stage-clock is-overtime">${formatInlineDisplayClock(st)}</span>`
  : `<button type="button" onclick="toggleInlineTimer()" style="display:inline-flex; align-items:center; gap:5px; padding:4px 8px; border-radius:7px; border:1px solid var(--border); background:var(--surface-elevated); cursor:pointer;">
<span id="kbStageClockDigits" class="kb-stage-clock">${formatClockMMSS(st.secsLeft)}</span>
<span style="font-size:12px; color:var(--primary); font-weight:900;">${st.running ? '⏸' : '▶'}</span>
</button>`}
<span style="font-family:var(--font-mono); font-size:15px; font-weight:900; color:var(--success); background:rgba(16,185,129,0.14); border:1px solid rgba(16,185,129,0.4); padding:4px 8px; border-radius:7px;">RD ${st.amrapRounds || 0}</span>
<button type="button" onclick="closeKbFlowStage()" style="padding:5px 9px; border-radius:7px; border:1px solid var(--border); background:var(--surface-elevated); color:#fff; font-size:13px; font-weight:900; cursor:pointer;">✕</button>
</div>
</div>
${restBannerHtml}
${mainStageHtml}
${scaleBarHtml}
${stageBottomHtml}
      `;
    }
    window.renderKbFlowStageHud = renderKbFlowStageHud;

    function setKbFlowWeight(weightStr) {
      const ex = activeWorkoutPlan[currentExIdx];
      if (!ex) return;
      ex.targetWeight = weightStr;
      renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      const tEl = document.getElementById('exTarget');
      if (tEl) tEl.innerText = `Prescribed: ${ex.targetReps || '30m AMRAP'} @ ${weightStr}`;
      beep(680, 0.05);
    }
    window.setKbFlowWeight = setKbFlowWeight;

    function setKbFlowIntermission(mode) {
      if (_guardOvertimeLocked('intermission')) return;
      inlineTimerState.intermissionMode = mode;
      try { localStorage.setItem('pulse_kb_intermission', mode); } catch(e) {}
      const ex = activeWorkoutPlan[currentExIdx];
      if (ex) renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      beep(620, 0.05);
    }
    window.setKbFlowIntermission = setKbFlowIntermission;

    function toggleKbFlowStep(idx) {
      setInlineCondFlowStep(inlineTimerState.exId, idx);
    }
    window.toggleKbFlowStep = toggleKbFlowStep;

    function logInlineCondRound(exId) {
      if (_guardOvertimeLocked('round')) return;
      if (!inlineTimerState.firstRoundStartedAtMs) {
        inlineTimerState.firstRoundStartedAtMs = Date.now();
      }
      inlineTimerState.amrapRounds = (inlineTimerState.amrapRounds || 0) + 1;
      inlineTimerState.activeFlowStepIdx = 0;
      inlineTimerState.flowStepIdx = 0;
      if (inlineTimerState.format === 'kb_flow') {
        inlineTimerState.inIntermission = true;
        const restSecs = Number(inlineTimerState.kbRestSec || _readSavedKbRestSec() || 60);
        if (inlineTimerState.intermissionMode === 'none_rest') {
          startKbFlowRestCountdown(restSecs);
          if (!inlineTimerState.kbStageOpen && typeof startRestCountdown === 'function') {
            startRestCountdown(restSecs, 'Next KB Flow Round');
          }
        }
      }
      const ex = activeWorkoutPlan[currentExIdx] || getAllExercises().find(e => e.id === exId);
      if (ex) renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      if (inlineTimerState.kbStageOpen) renderKbFlowStageHud();
      if (typeof saveActiveSessionToLocalStorage === 'function') saveActiveSessionToLocalStorage();
      if (typeof pulseHaptic === 'function') pulseHaptic([20, 35, 20]);
      beep(880, 0.12);
    }
    window.logInlineCondRound = logInlineCondRound;

    function completeKbFlowRound() {
      logInlineCondRound(inlineTimerState.exId);
    }
    window.completeKbFlowRound = completeKbFlowRound;

    function finishKbFlowIntermission() {
      if (_guardOvertimeLocked('intermission')) return;
      stopKbFlowRestCountdown(true);
      inlineTimerState.inIntermission = false;
      inlineTimerState.activeFlowStepIdx = 0;
      inlineTimerState.flowStepIdx = 0;
      const ex = activeWorkoutPlan[currentExIdx];
      if (ex) renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      if (inlineTimerState.kbStageOpen) renderKbFlowStageHud();
      beep(780, 0.08);
    }
    window.finishKbFlowIntermission = finishKbFlowIntermission;

    function setInlinePreset(format, val1, val2, val3) {
      if (_guardOvertimeLocked('preset')) return;
      clearInlineOvertimeState();
      stopInlineTimer();
      const ex = activeWorkoutPlan[currentExIdx];
      if (!ex) return;
      if (format === 'interval') {
        inlineTimerState.workSec = val1;
        inlineTimerState.restSec = val2;
        inlineTimerState.rounds = val3;
        inlineTimerState.phase = 'work';
        inlineTimerState.currentRound = 1;
        inlineTimerState.secsLeft = val1;
      } else if (format === 'emom') {
        inlineTimerState.workSec = 60;
        inlineTimerState.rounds = val1;
        inlineTimerState.currentRound = 1;
        inlineTimerState.phase = 'emom';
        inlineTimerState.secsLeft = 60;
      } else if (format === 'amrap' || format === 'kb_flow') {
        inlineTimerState.durationSec = val1 * 60;
        inlineTimerState.secsLeft = val1 * 60;
        inlineTimerState.amrapRounds = 0;
        inlineTimerState.inIntermission = false;
      } else if (format === 'for_time') {
        inlineTimerState.durationSec = val1 * 60;
        inlineTimerState.secsLeft = 0;
        inlineTimerState.amrapRounds = 0;
      } else {
        inlineTimerState.workSec = val1;
        inlineTimerState.restSec = val2;
        inlineTimerState.rounds = val3;
        inlineTimerState.currentRound = 1;
        inlineTimerState.phase = 'work';
        inlineTimerState.secsLeft = val1;
      }
      inlineTimerState.elapsedSec = 0;
      renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      beep(650, 0.05);
    }

    function stepInlineRound(delta) {
      if (_guardOvertimeLocked('round')) return;
      inlineTimerState.amrapRounds = Math.max(0, inlineTimerState.amrapRounds + delta);
      if (delta > 0) {
        inlineTimerState.activeFlowStepIdx = 0;
        inlineTimerState.flowStepIdx = 0;
      }
      const ex = activeWorkoutPlan[currentExIdx];
      if (ex) renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      if (typeof saveActiveSessionToLocalStorage === 'function') saveActiveSessionToLocalStorage();
      beep(780, 0.05);
    }

    function resetInlineTimer() {
      if (_guardOvertimeLocked('reset')) return;
      clearInlineOvertimeState();
      stopInlineTimer();
      stopKbFlowRestCountdown(true);
      const ex = activeWorkoutPlan[currentExIdx];
      if (!ex) return;
      inlineTimerState.currentRound = 1;
      inlineTimerState.elapsedSec = 0;
      inlineTimerState.amrapRounds = 0;
      inlineTimerState.firstRoundStartedAtMs = 0;
      inlineTimerState.kbFlowScales = {};
      inlineTimerState.kbSelectedScaleStepIdx = null;
      inlineTimerState.activeFlowStepIdx = 0;
      inlineTimerState.flowStepIdx = 0;
      if (inlineTimerState.format === 'amrap' || inlineTimerState.format === 'kb_flow') {
        inlineTimerState.secsLeft = inlineTimerState.durationSec;
        inlineTimerState.inIntermission = false;
      } else if (inlineTimerState.format === 'for_time') {
        inlineTimerState.secsLeft = 0;
      } else {
        inlineTimerState.phase = inlineTimerState.format === 'emom' ? 'emom' : 'work';
        inlineTimerState.secsLeft = inlineTimerState.workSec;
      }
      renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      if (inlineTimerState.kbStageOpen) renderKbFlowStageHud();
      beep(450, 0.06);
    }

    function skipInlinePhase() {
      const ex = activeWorkoutPlan[currentExIdx];
      if (!ex) return;
      if (inlineTimerState.format === 'interval' || inlineTimerState.format === 'steady') {
        if (inlineTimerState.phase === 'work' && inlineTimerState.restSec > 0 && inlineTimerState.currentRound < inlineTimerState.rounds) {
          inlineTimerState.phase = 'rest';
          inlineTimerState.secsLeft = inlineTimerState.restSec;
        } else if (inlineTimerState.currentRound < inlineTimerState.rounds) {
          inlineTimerState.currentRound++;
          inlineTimerState.phase = 'work';
          inlineTimerState.secsLeft = inlineTimerState.workSec;
        } else {
          stopInlineTimer();
          completeInlineConditioning(ex.id);
          return;
        }
      } else if (inlineTimerState.format === 'emom') {
        if (inlineTimerState.currentRound < inlineTimerState.rounds) {
          inlineTimerState.currentRound++;
          inlineTimerState.secsLeft = 60;
        } else {
          stopInlineTimer();
          completeInlineConditioning(ex.id);
          return;
        }
      }
      renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      beep(700, 0.08);
    }

    function _stepInlineTimerSeconds(deltaSec, isCatchUp) {
      const ex = activeWorkoutPlan[currentExIdx];
      const st = inlineTimerState;
      const steps = Math.max(0, Math.floor(deltaSec));
      if (st.format === 'for_time' && steps > 0 && st.running) {
        st.elapsedSec += steps;
        if (st.elapsedSec >= st.durationSec) {
          st.secsLeft = st.durationSec;
          stopInlineTimer();
          beep(900, 0.25);
          speak("Time cap reached.");
          completeInlineConditioning(ex ? ex.id : st.exId);
          return;
        }
        st.secsLeft = st.elapsedSec;
      } else {
        if ((st.format === 'amrap' || st.format === 'kb_flow') && steps > 0 && st.running) {
          const nowMs = Date.now();
          if (!st.overtimeActive) {
            const applied = Math.min(steps, st.secsLeft);
            const overflow = Math.max(0, steps - applied);
            st.elapsedSec += applied;
            st.secsLeft -= applied;
            if (st.secsLeft <= 0) {
              st.secsLeft = 0;
              st.inIntermission = false;
              stopKbFlowRestCountdown(true);
              if (typeof skipRest === 'function') skipRest({ silent: true });
              st.overtimeActive = true;
              st.checkpointedRounds = Math.max(0, Number(st.amrapRounds || 0));
              st.overtimeSec = overflow;
              st.overtimeStartedAtMs = nowMs - (overflow * 1000);
              st.lastTickMs = nowMs;
              if (typeof saveActiveSessionToLocalStorage === 'function') saveActiveSessionToLocalStorage();
              console.info('[Overtime] entered_overtime', { exId: ex ? ex.id : st.exId, checkpointedRounds: st.checkpointedRounds, overflow });
              if (st.overtimeSec >= PULSE_INLINE_OVERTIME_CAP_SEC) {
                finalizeInlineOvertime(ex ? ex.id : st.exId, 'auto_revert_3m');
                return;
              }
              beep(880, 0.35);
              if (typeof pulseHaptic === 'function') pulseHaptic([120, 60, 120]);
              speak("Time's up — overtime active. Finish your round or tap finish.");
              if (ex) renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
              if (st.kbStageOpen) renderKbFlowStageHud();
              return;
            }
          } else {
            const wallOt = st.overtimeStartedAtMs > 0
              ? Math.max(0, Math.floor((nowMs - st.overtimeStartedAtMs) / 1000))
              : (st.overtimeSec + steps);
            st.overtimeSec = Math.max(st.overtimeSec + steps, wallOt);
            if (st.overtimeSec >= PULSE_INLINE_OVERTIME_CAP_SEC) {
              finalizeInlineOvertime(ex ? ex.id : st.exId, 'auto_revert_3m');
              return;
            }
          }
        } else {
          for (let i = 0; i < steps; i++) {
            if (!st.running) return;
            st.elapsedSec++;
            st.secsLeft--;
            if (st.secsLeft <= 0) {
              const isFinalStep = (i === steps - 1);
              if (st.format === 'interval' || (st.format === 'steady' && st.rounds > 1)) {
                if (st.phase === 'work' && st.restSec > 0 && st.currentRound < st.rounds) {
                  st.phase = 'rest';
                  st.secsLeft = st.restSec;
                  if (isFinalStep || !isCatchUp) { beep(520, 0.18); speak("Rest."); }
                } else if (st.currentRound < st.rounds) {
                  st.currentRound++;
                  st.phase = 'work';
                  st.secsLeft = st.workSec;
                  if (isFinalStep || !isCatchUp) { beep(880, 0.18); speak(`Round ${st.currentRound}. Work!`); }
                } else {
                  stopInlineTimer();
                  beep(950, 0.3);
                  speak("Conditioning block complete!");
                  completeInlineConditioning(ex ? ex.id : st.exId);
                  return;
                }
              } else if (st.format === 'emom') {
                if (st.currentRound < st.rounds) {
                  st.currentRound++;
                  st.secsLeft = 60;
                  if (isFinalStep || !isCatchUp) { beep(880, 0.18); speak(`Minute ${st.currentRound}.`); }
                } else {
                  stopInlineTimer();
                  beep(950, 0.3);
                  speak("EMOM complete!");
                  completeInlineConditioning(ex ? ex.id : st.exId);
                  return;
                }
              } else {
                stopInlineTimer();
                beep(950, 0.3);
                speak("Time complete!");
                completeInlineConditioning(ex ? ex.id : st.exId);
                return;
              }
            }
          }
        }
      }
      const badgeEl = document.getElementById('inlineTimerPhaseBadge');
      if (badgeEl) {
        if (st.format === 'interval' || (st.format === 'steady' && st.rounds > 1)) {
          badgeEl.innerText = st.phase === 'rest'
            ? `REST • R${st.currentRound}/${st.rounds}`
            : `WORK • R${st.currentRound}/${st.rounds}`;
          badgeEl.style.color = st.phase === 'rest' ? '#f59e0b' : '#22c55e';
        } else if (st.format === 'emom') {
          badgeEl.innerText = `MIN ${st.currentRound}/${st.rounds}`;
          badgeEl.style.color = '#00e5ff';
        }
      }
      const digitsEl = document.getElementById('inlineTimerDigits');
      if (digitsEl) digitsEl.innerText = formatInlineDisplayClock(st);
      const stageDigitsEl = document.getElementById('kbStageClockDigits');
      if (stageDigitsEl) stageDigitsEl.innerText = formatInlineDisplayClock(st);
    }

    function _tickInlineTimerFromClock() {
      const st = inlineTimerState;
      if (!st.running) return;
      const nowMs = Date.now();
      if (!st.lastTickMs) st.lastTickMs = nowMs;
      const deltaSec = Math.floor((nowMs - st.lastTickMs) / 1000);
      if (deltaSec > 0) {
        st.lastTickMs += deltaSec * 1000;
        _stepInlineTimerSeconds(deltaSec, deltaSec > 3);
      }
    }

    function toggleInlineTimer() {
      if (_guardOvertimeLocked('pause')) return;
      const ex = activeWorkoutPlan[currentExIdx];
      if (!ex) return;
      if (inlineTimerState.running) {
        _tickInlineTimerFromClock();
        stopInlineTimer();
        renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
        if (inlineTimerState.kbStageOpen) renderKbFlowStageHud();
        return;
      }
      const isResume = inlineTimerState.elapsedSec > 0 || inlineTimerState.currentRound > 1 || inlineTimerState.phase === 'rest';
      inlineTimerState.running = true;
      inlineTimerState.lastTickMs = Date.now();
      requestWakeLock();
      beep(880, 0.1);
      if (isResume) {
        if (inlineTimerState.format === 'interval' || (inlineTimerState.format === 'steady' && inlineTimerState.rounds > 1)) {
          speak(inlineTimerState.phase === 'rest'
            ? `Resuming rest, round ${inlineTimerState.currentRound}.`
            : `Resuming round ${inlineTimerState.currentRound}. Work!`);
        } else if (inlineTimerState.format === 'emom') {
          speak(`Resuming minute ${inlineTimerState.currentRound}.`);
        } else {
          speak("Resuming timer.");
        }
      } else {
        if (inlineTimerState.format === 'interval') speak("Work! Let's go!");
        else if (inlineTimerState.format === 'emom') speak("Minute 1. Go!");
        else if (inlineTimerState.format === 'amrap') speak("AMRAP started.");
        else if (inlineTimerState.format === 'kb_flow') speak("Kettlebell flow AMRAP started.");
      }

      inlineTimerState.intervalId = setInterval(_tickInlineTimerFromClock, 250);
      renderInlineConditioningPlayer(ex, getExerciseFormatConfig(ex));
      if (inlineTimerState.kbStageOpen) renderKbFlowStageHud();
      const badgeEl = document.getElementById('inlineTimerPhaseBadge');
      if (badgeEl && (inlineTimerState.format === 'interval' || inlineTimerState.format === 'emom')) {
        if (inlineTimerState.format === 'emom') {
          badgeEl.innerText = `⏱ EMOM • MINUTE ${inlineTimerState.currentRound} OF ${inlineTimerState.rounds}`;
        } else if (inlineTimerState.phase === 'rest') {
          badgeEl.innerText = `🔵 REST • ROUND ${inlineTimerState.currentRound} OF ${inlineTimerState.rounds}`;
        } else {
          badgeEl.innerText = `🟢 WORK • ROUND ${inlineTimerState.currentRound} OF ${inlineTimerState.rounds}`;
        }
      }
    }

    function completeInlineConditioning(exId, opts = {}) {
      const st = inlineTimerState;
      const snapOtSec = opts && opts.overtimeSec !== undefined ? Number(opts.overtimeSec || 0) : Number(st.overtimeSec || 0);
      const snapOtBy = (opts && opts.overtimeFinalizedBy) || null;
      const snapCpRounds = (opts && opts.checkpointedRounds !== undefined && opts.checkpointedRounds !== null)
        ? Number(opts.checkpointedRounds)
        : (st.checkpointedRounds !== null && st.checkpointedRounds !== undefined ? Number(st.checkpointedRounds) : null);

      // Clear overtime state BEFORE stopInlineTimer() / closeKbFlowStage() so Wake Lock releases cleanly
      clearInlineOvertimeState();
      stopInlineTimer();
      stopKbFlowRestCountdown(true);
      if (st && st.kbStageOpen) closeKbFlowStage();
      const ex = activeWorkoutPlan[currentExIdx] || getAllExercises().find(e => e.id === exId);
      const wallElapsed = (st.elapsedSec <= 10 && st.firstRoundStartedAtMs)
        ? Math.max(60, Math.round((Date.now() - st.firstRoundStartedAtMs) / 1000))
        : 0;
      const fallbackDurationSec = st.elapsedSec > 10 ? st.elapsedSec : (wallElapsed > 0 ? wallElapsed : ((st.format === 'amrap' || st.format === 'kb_flow') ? st.durationSec : (st.workSec + st.restSec) * st.rounds));
      const totalDurationSec = (opts && Number.isFinite(Number(opts.durationSecOverride)) && Number(opts.durationSecOverride) > 0)
        ? Math.round(Number(opts.durationSecOverride))
        : fallbackDurationSec;
      const estBurn = Math.max(25, Math.round((totalDurationSec / 60) * 10.5));
      const bellKg = parseInt(String((ex && ex.targetWeight) || '20kg'), 10) || 20;
      const kbRepsRd = (ex && ex.kbRepsPerRound) ? ex.kbRepsPerRound : 45;
      const totalTonnageKg = st.format === 'kb_flow' ? (st.amrapRounds * kbRepsRd * bellKg) : 0;
      const kbRestUsed = Number(st.kbRestSec || _readSavedKbRestSec() || 60);
      const scaleSummary = st.format === 'kb_flow' ? formatKbFlowScaleSummary(ex) : '';

      sessionLoggedSets[`${exId}_1`] = {
        exercise_id: exId,
        weight: ex ? (ex.targetWeight || 'Body') : 'Body',
        reps: st.format === 'kb_flow' ? `${st.amrapRounds} rds (${totalTonnageKg}kg)` : (st.format === 'amrap' ? `${st.amrapRounds} rds` : formatClockMMSS(totalDurationSec)),
        rounds: (st.format === 'kb_flow' || st.format === 'amrap') ? st.amrapRounds : undefined,
        logged: true,
        status: 'hit',
        format: st.format,
        durationSec: totalDurationSec,
        totalSeconds: totalDurationSec,
        estBurn,
        restSec: st.format === 'kb_flow' ? kbRestUsed : undefined,
        notes: scaleSummary || undefined,
        overtimeSec: snapOtSec > 0 || snapOtBy ? snapOtSec : undefined,
        overtimeFinalizedBy: snapOtBy || undefined,
        checkpointedRounds: snapCpRounds !== null ? snapCpRounds : undefined
      };

      // Elephant Progression: advance rounds or record AMRAP/For-Time benchmark (always keep nominal st.durationSec preset!)
      let nextMsg = '';
      const nowIso = (opts && opts.completedAtIsoOverride) ? opts.completedAtIsoOverride : new Date().toISOString();
      if (st.format === 'interval' || st.format === 'emom') {
        const nextRounds = Math.min(16, st.rounds + 1);
        saveConditioningProgression(exId, { workSec: st.workSec, restSec: st.restSec, nextRounds, lastDate: nowIso });
        nextMsg = `Conditioning density hit (${st.rounds} rounds, ~${estBurn} kcal). Next session progresses to ${nextRounds} rounds.`;
      } else if (st.format === 'amrap') {
        saveConditioningProgression(exId, { durationSec: st.durationSec, amrapRounds: st.amrapRounds, lastDate: nowIso });
        nextMsg = `AMRAP logged: ${st.amrapRounds} rounds in ${Math.round(st.durationSec / 60)}m (~${estBurn} kcal). Beat ${st.amrapRounds} next time.`;
      } else if (st.format === 'kb_flow') {
        const intermissionLabel = st.intermissionMode === 'none_rest' ? `Rest Only (${kbRestUsed}s)` : (st.intermissionMode || 'Rest Only');
        saveConditioningProgression(exId, {
          durationSec: st.durationSec,
          amrapRounds: st.amrapRounds,
          intermissionMode: st.intermissionMode,
          kbRestSec: kbRestUsed,
          scalingNote: scaleSummary,
          bellWeight: ex ? ex.targetWeight : '20kg',
          totalTonnageKg,
          name: ex ? ex.name : 'KB Flow AMRAP',
          format: 'kb_flow',
          roundsCompleted: st.amrapRounds,
          totalSeconds: totalDurationSec,
          date: nowIso,
          lastDate: nowIso
        });
        const scaleSuffix = scaleSummary ? ` • Scaled: ${scaleSummary}` : '';
        nextMsg = `KB Flow logged: ${st.amrapRounds} rounds (${totalTonnageKg.toLocaleString()} kg tonnage) in ${Math.round(st.durationSec / 60)}m • ${intermissionLabel}${scaleSuffix} (~${estBurn} kcal). Beat ${st.amrapRounds} next time.`;
      } else if (st.format === 'for_time') {
        saveConditioningProgression(exId, { elapsedSec: totalDurationSec, lastDate: nowIso });
        nextMsg = `For-Time benchmark logged: ${formatClockMMSS(totalDurationSec)} (~${estBurn} kcal).`;
      } else {
        nextMsg = `Timed block logged (${formatClockMMSS(totalDurationSec)}, ~${estBurn} kcal).`;
      }

      const histSubTitle = ex
        ? `${ex.name}${st.format === 'kb_flow' ? ` (${bellKg}kg, ${kbRestUsed}s rest${scaleSummary ? ` — ${scaleSummary}` : ''})` : ''}`
        : 'Conditioning';
      _appendConditioningHistoryEntry({
        exId: exId,
        name: ex ? ex.name : (st.format || 'Conditioning'),
        date: nowIso,
        mode: st.format,
        format: st.format,
        rounds: (st.format === 'kb_flow' || st.format === 'amrap') ? st.amrapRounds : st.rounds,
        amrapRounds: st.amrapRounds,
        duration_min: Math.max(1, Math.round(totalDurationSec / 60)),
        totalSeconds: totalDurationSec,
        overtimeSec: snapOtSec > 0 || snapOtBy ? snapOtSec : undefined,
        overtimeFinalizedBy: snapOtBy || undefined,
        checkpointedRounds: snapCpRounds !== null ? snapCpRounds : undefined,
        calories: estBurn,
        sub_title: histSubTitle,
        notes: scaleSummary || undefined
      });

      saveActiveSessionToLocalStorage();
      if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
      const banner = document.getElementById('autoregBanner');
      const tag = document.getElementById('autoregTag');
      const msg = document.getElementById('autoregMessage');
      const e1rmEl = document.getElementById('e1rmMetric');
      if (banner && tag && msg) {
        banner.classList.add('active');
        tag.innerText = '✓ CONDITIONING PROGRESS LOGGED';
        msg.innerText = nextMsg;
        if (e1rmEl) e1rmEl.innerText = `~${estBurn} kcal`;
      }
      if (ex) renderCurrentExercise();
      if (typeof pulseHaptic === 'function') pulseHaptic([35, 50, 35, 50, 60]);
      if (!(opts && opts.silentToast)) {
        showToast((opts && opts.toastMessage) ? opts.toastMessage : `✓ Logged ${ex ? ex.name : 'Conditioning'}`);
      }
      if (!(opts && opts.silentModal)) {
        openSessionSummaryModal({
          title: ex ? ex.name : 'Conditioning Block',
          format: st.format,
          durationSec: totalDurationSec,
          overtimeSec: snapOtSec,
          overtimeFinalizedBy: snapOtBy,
          rounds: st.format === 'kb_flow' || st.format === 'amrap' ? st.amrapRounds : st.rounds,
          tonnageKg: totalTonnageKg,
          estBurn,
          note: nextMsg
        });
      }
    }

    function openSessionSummaryModal(opts = {}) {
      const modal = document.getElementById('sessionSummaryModal');
      const card = document.getElementById('sessionSummaryCard');
      if (!modal || !card) return;
      const mins = Math.max(1, Math.round((opts.durationSec || 0) / 60));
      const otSec = Number(opts.overtimeSec || 0);
      const durLabel = (otSec > 0 && opts.overtimeFinalizedBy === 'manual_plus_one')
        ? `${formatClockMMSS(opts.durationSec || 0)} (+${formatClockMMSS(otSec)} OT)`
        : `${mins}m`;
      const tonnage = Number(opts.tonnageKg || 0);
      const rounds = opts.rounds !== undefined ? opts.rounds : '--';
      const estBurn = opts.estBurn || 0;
      card.innerHTML = `
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
<span style="font-size:10.5px; font-weight:800; letter-spacing:0.08em; color:#00e5ff; text-transform:uppercase;">🏆 Session Complete</span>
<span onclick="closeSessionSummaryModal()" style="cursor:pointer; color:var(--text-muted); font-size:16px; padding:2px 6px;">✕</span>
</div>
<div style="font-size:16px; font-weight:800; color:#fff; line-height:1.25; margin-bottom:12px;">${escapeHtml(opts.title || 'Workout Logged')}</div>
<div style="display:grid; grid-template-columns:repeat(2, 1fr); gap:8px; margin-bottom:12px;">
<div style="background:var(--surface-elevated); border:1px solid var(--border); border-radius:10px; padding:9px 10px;">
<div style="font-size:10px; color:var(--text-muted); font-weight:700;">DURATION</div>
<div style="font-size:20px; font-weight:800; color:#fff; font-family:var(--font-mono);">${durLabel}</div>
</div>
<div style="background:var(--surface-elevated); border:1px solid var(--border); border-radius:10px; padding:9px 10px;">
<div style="font-size:10px; color:var(--text-muted); font-weight:700;">ROUNDS</div>
<div style="font-size:20px; font-weight:800; color:#00e5ff; font-family:var(--font-mono);">${escapeHtml(rounds)}</div>
</div>
<div style="background:var(--surface-elevated); border:1px solid var(--border); border-radius:10px; padding:9px 10px;">
<div style="font-size:10px; color:var(--text-muted); font-weight:700;">TONNAGE</div>
<div style="font-size:20px; font-weight:800; color:#a855f7; font-family:var(--font-mono);">${tonnage > 0 ? tonnage.toLocaleString() + 'kg' : 'Body'}</div>
</div>
<div style="background:var(--surface-elevated); border:1px solid var(--border); border-radius:10px; padding:9px 10px;">
<div style="font-size:10px; color:var(--text-muted); font-weight:700;">EST. BURN</div>
<div style="font-size:20px; font-weight:800; color:#10b981; font-family:var(--font-mono);">~${estBurn} kcal</div>
</div>
</div>
<div style="font-size:11.5px; color:#cbd5e1; background:rgba(0,229,255,0.06); border:1px solid rgba(0,229,255,0.2); border-radius:8px; padding:8px 10px; line-height:1.4; margin-bottom:12px;">
          ${escapeHtml(opts.note || 'Saved to PULSE conditioning history & ready for Garmin activity auto-pairing.')}
</div>
<button type="button" onclick="closeSessionSummaryModal()" class="btn-action-primary" style="width:100%; margin:0;">✓ Done</button>
      `;
      modal.classList.add('open');
    }
    window.openSessionSummaryModal = openSessionSummaryModal;

    function closeSessionSummaryModal() {
      const modal = document.getElementById('sessionSummaryModal');
      if (modal) modal.classList.remove('open');
    }
    window.closeSessionSummaryModal = closeSessionSummaryModal;

    let sessionExerciseEfforts = {};

    function computeBarbellPlatesPerSide(totalKg, barKg = 20, inventoryOpt = undefined) {
      const total = typeof totalKg === 'number'
        ? totalKg
        : parseFloat(String(totalKg || '').toLowerCase().replace(/kg/g, '').trim());
      if (!Number.isFinite(total) || total <= 0) {
        return { valid: false, belowBar: false, barKg, plates: [], remainder: 0, label: '' };
      }
      if (total < barKg) {
        return { valid: false, belowBar: true, barKg, plates: [], remainder: 0, label: `Below ${barKg}kg bar` };
      }
      if (Math.abs(total - barKg) < 0.01) {
        return { valid: true, belowBar: false, barOnly: true, barKg, plates: [], remainder: 0, label: `Bar only (${barKg}kg)` };
      }
      let perSide = (total - barKg) / 2.0;
      const plates = [];
      const inv = (inventoryOpt !== undefined)
        ? inventoryOpt
        : (typeof getPlateInventoryConfig === 'function' ? getPlateInventoryConfig() : null);

      if (inv && inv.enabled && inv.pairs && typeof inv.pairs === 'object') {
        const availableInv = [25, 20, 15, 10, 5, 2.5, 1.25];
        for (const p of availableInv) {
          let maxCount = Math.max(0, Math.round(Number(inv.pairs[String(p)] || 0)));
          while (maxCount > 0 && perSide + 1e-6 >= p) {
            plates.push(p);
            perSide -= p;
            maxCount -= 1;
          }
        }
      } else {
        const available = [20, 15, 10, 5, 2.5, 1.25];
        for (const p of available) {
          while (perSide + 1e-6 >= p) {
            plates.push(p);
            perSide -= p;
          }
        }
      }
      const rem = Math.round(perSide * 100) / 100;
      const plateText = plates.join(' + ');
      const remSuffix = rem > 0.05 ? ` (+${rem}kg/side rem)` : '';
      return {
        valid: true,
        belowBar: false,
        barOnly: false,
        barKg,
        plates,
        remainder: rem,
        label: `[${plateText}] kg/side on ${barKg}kg bar${remSuffix}`
      };
    }

    function computeLandminePlates(sleeveKg, inventoryOpt = undefined) {
      const load = typeof sleeveKg === 'number'
        ? sleeveKg
        : parseFloat(String(sleeveKg || '').toLowerCase().replace(/kg/g, '').trim());
      if (!Number.isFinite(load) || load <= 0) {
        return { valid: false, plates: [], remainder: 0, label: '' };
      }
      let remLoad = load;
      const plates = [];
      const inv = (inventoryOpt !== undefined)
        ? inventoryOpt
        : (typeof getPlateInventoryConfig === 'function' ? getPlateInventoryConfig() : null);
      const useInv = Boolean(inv && inv.enabled && inv.pairs && typeof inv.pairs === 'object');
      const denoms = useInv ? [25, 20, 15, 10, 5, 2.5, 1.25] : [20, 15, 10, 5, 2.5, 1.25];
      for (const p of denoms) {
        let cap = useInv ? Math.max(0, Math.round(Number(inv.pairs[String(p)] || 0)) * 2) : 99;
        while (cap > 0 && remLoad + 1e-6 >= p) {
          plates.push(p);
          remLoad -= p;
          cap -= 1;
        }
      }
      const rem = Math.round(remLoad * 100) / 100;
      const plateText = plates.join(' + ');
      const remSuffix = rem > 0.05 ? ` (+${rem}kg rem)` : '';
      return {
        valid: plates.length > 0 || rem > 0,
        plates,
        remainder: rem,
        label: plates.length > 0 ? `[${plateText}] kg on landmine sleeve${remSuffix}` : `${load}kg on sleeve`
      };
    }
    if (typeof window !== 'undefined') window.computeLandminePlates = computeLandminePlates;

    function computePlateTransitionDiff(prevPlates, nextPlates) {
      const pArr = Array.isArray(prevPlates) ? prevPlates : [];
      const nArr = Array.isArray(nextPlates) ? nextPlates : [];
      const pCounts = {};
      const nCounts = {};
      pArr.forEach(x => { pCounts[String(x)] = (pCounts[String(x)] || 0) + 1; });
      nArr.forEach(x => { nCounts[String(x)] = (nCounts[String(x)] || 0) + 1; });
      const remove = [];
      const add = [];
      [25, 20, 15, 10, 5, 2.5, 1.25].forEach(d => {
        const pc = pCounts[String(d)] || 0;
        const nc = nCounts[String(d)] || 0;
        for (let i = 0; i < pc - nc; i++) remove.push(d);
        for (let i = 0; i < nc - pc; i++) add.push(d);
      });
      if (remove.length === 0 && add.length === 0) {
        return { remove, add, same: true, label: 'Same plates' };
      }
      const parts = [];
      if (remove.length > 0) parts.push(`−[${remove.join('+')}]`);
      if (add.length > 0) parts.push(`+[${add.join('+')}]`);
      return { remove, add, same: false, label: `${parts.join(' / ')} kg/side` };
    }
    if (typeof window !== 'undefined') window.computePlateTransitionDiff = computePlateTransitionDiff;

    function _isLandminePlateEligible(ex) {
      if (!ex) return false;
      const id = String(ex.id || '').toLowerCase();
      return id.startsWith('landmine_') || (Array.isArray(ex.requiredGear) && ex.requiredGear.includes('landmine'));
    }

    function _isBarbellPlateEligible(ex) {
      if (!ex || !Array.isArray(ex.requiredGear) || !ex.requiredGear.includes('barbell')) return false;
      if (_isLandminePlateEligible(ex)) return false;
      const nm = String(ex.name || '');
      if (/\b(dumbbell|db|kettlebell|kb|bodyweight|band)\b/i.test(nm)) return false;
      return true;
    }

    function _updatePlateCalcForExercise(ex, weightOverride = null) {
      const el = document.getElementById('exPlateCalcRow');
      if (!el) return;
      const rawW = weightOverride !== null ? weightOverride : (ex ? ex.targetWeight : '');
      const strW = String(rawW ?? '').trim();

      if (_isLandminePlateEligible(ex)) {
        if (/^(body|bw|bodyweight)/i.test(strW) || !strW) {
          el.style.display = 'none';
          el.innerText = '';
          return;
        }
        const lCalc = computeLandminePlates(rawW);
        if (!lCalc.valid) {
          el.style.display = 'none';
          el.innerText = '';
          return;
        }
        el.innerText = `Landmine Sleeve: ${lCalc.label}`;
        el.style.display = 'block';
        return;
      }

      if (!_isBarbellPlateEligible(ex)) {
        el.style.display = 'none';
        el.innerText = '';
        return;
      }
      if (/^(body|bw|bodyweight)/i.test(strW) || /2\s*[×x]/i.test(strW)) {
        el.style.display = 'none';
        el.innerText = '';
        return;
      }
      const calc = computeBarbellPlatesPerSide(rawW, 20);
      if (calc.belowBar) {
        el.innerText = `Plates: Below ${calc.barKg}kg bar`;
        el.style.display = 'block';
        return;
      }
      if (!calc.valid) {
        el.style.display = 'none';
        el.innerText = '';
        return;
      }

      let swapSuffix = '';
      if (weightOverride === null && typeof activeWorkoutPlan !== 'undefined' && Array.isArray(activeWorkoutPlan) && typeof currentExIdx === 'number' && currentExIdx > 0) {
        const prevEx = activeWorkoutPlan[currentExIdx - 1];
        if (prevEx && _isBarbellPlateEligible(prevEx)) {
          const prevCalc = computeBarbellPlatesPerSide(prevEx.targetWeight, 20);
          if (prevCalc.valid) {
            const diff = computePlateTransitionDiff(prevCalc.plates, calc.plates);
            const prevShort = String(prevEx.name || '').split('(')[0].replace(/^Barbell\s+/i, '').trim().slice(0, 14);
            swapSuffix = ` • From ${prevShort}: ${diff.label}`;
          }
        }
      }

      el.innerText = `Plates: ${calc.label}${swapSuffix}`;
      el.style.display = 'block';
    }

    function computeWorkoutStagingBrief(planOpt = null) {
      const plan = Array.isArray(planOpt) ? planOpt : (typeof activeWorkoutPlan !== 'undefined' && Array.isArray(activeWorkoutPlan) ? activeWorkoutPlan : []);
      if (plan.length === 0) return { stages: [], summaryText: '', peakBarbellKg: 0, peakLandmineKg: 0 };
      const stageOrder = [];
      const byKey = new Map();
      let peakBarbellKg = 0;
      let peakLandmineKg = 0;

      plan.forEach((ex) => {
        if (!ex || typeof ex !== 'object') return;
        const st = (typeof getHomeGymStation === 'function')
          ? getHomeGymStation(ex)
          : { key: 'general', label: '🏋️ Workout' };
        if (!byKey.has(st.key)) {
          const entry = { key: st.key, label: st.label, exNames: [], maxKg: 0, plateHint: '' };
          byKey.set(st.key, entry);
          stageOrder.push(entry);
        }
        const entry = byKey.get(st.key);
        entry.exNames.push(String(ex.name || ex.id || 'Exercise').split('(')[0].trim());
        const numW = _coerceSetWeightNumber(ex.targetWeight);
        if (!isNaN(numW) && numW > entry.maxKg && !/2\s*[×x]/i.test(String(ex.targetWeight ?? ''))) {
          entry.maxKg = numW;
        }
        if (_isLandminePlateEligible(ex) && !isNaN(numW) && numW > peakLandmineKg) {
          peakLandmineKg = numW;
        } else if (_isBarbellPlateEligible(ex) && !isNaN(numW) && numW > peakBarbellKg) {
          peakBarbellKg = numW;
        }
      });

      stageOrder.forEach((st) => {
        if ((st.key === 'rack_bench' || st.key === 'floor_bar') && st.maxKg >= 20) {
          const calc = computeBarbellPlatesPerSide(st.maxKg, 20);
          if (calc.valid && Array.isArray(calc.plates) && calc.plates.length > 0) {
            st.plateHint = `(${calc.plates.join('+')}/side)`;
          } else if (calc.barOnly) {
            st.plateHint = '(20kg bar)';
          }
        } else if (st.key === 'landmine' && st.maxKg > 0) {
          const lm = computeLandminePlates(st.maxKg);
          if (lm.valid && Array.isArray(lm.plates) && lm.plates.length > 0) {
            st.plateHint = `(${lm.plates.join('+')} sleeve)`;
          }
        }
      });

      const summaryParts = stageOrder.map((s) => `${s.label}${s.plateHint ? ` ${s.plateHint}` : ''}`);
      return {
        stages: stageOrder,
        summaryText: summaryParts.join(' → '),
        peakBarbellKg,
        peakLandmineKg
      };
    }

    let _supersetModeEnabled = false;

    function isSupersetModeEnabled() {
      return Boolean(_supersetModeEnabled);
    }

    function getSupersetPartnerIndex(exIdx, planOpt = null) {
      const plan = Array.isArray(planOpt) ? planOpt : (typeof activeWorkoutPlan !== 'undefined' && Array.isArray(activeWorkoutPlan) ? activeWorkoutPlan : []);
      if (!Array.isArray(plan) || exIdx < 0 || exIdx >= plan.length) return -1;
      const curEx = plan[exIdx];
      if (!curEx || typeof getHomeGymStation !== 'function') return -1;
      const curStation = getHomeGymStation(curEx).key;
      const HEAVY_BAR = new Set(['rack_bench', 'floor_bar', 'landmine']);

      // Search adjacent first, then nearby (<= 2 steps away)
      const candidateOffsets = [1, -1, 2, -2];
      for (const off of candidateOffsets) {
        const j = exIdx + off;
        if (j < 0 || j >= plan.length || j === exIdx) continue;
        const cand = plan[j];
        if (!cand || cand.skipped) continue;
        const fmt = (typeof getExerciseFormatConfig === 'function') ? getExerciseFormatConfig(cand) : { isTimed: false };
        if (fmt.isTimed) continue;
        const candStation = getHomeGymStation(cand).key;
        if (candStation === curStation) continue;
        // Zero-conflict space rule: at least one must be zero_setup (never pair two bar/landmine setups)
        if (HEAVY_BAR.has(curStation) && HEAVY_BAR.has(candStation)) continue;
        if (curStation === 'zero_setup' || candStation === 'zero_setup') {
          return j;
        }
      }
      return -1;
    }

    function toggleSupersetMode(forceVal = null) {
      _supersetModeEnabled = (forceVal === null || forceVal === undefined) ? !_supersetModeEnabled : Boolean(forceVal);
      renderWorkoutStagingBrief();
      if (typeof showToast === 'function') {
        showToast(_supersetModeEnabled ? '🔗 Station-Smart Supersets ON (bar + zero-setup pairs)' : 'Supersets OFF');
      }
      if (typeof beep === 'function') beep(_supersetModeEnabled ? 720 : 520, 0.04);
      return _supersetModeEnabled;
    }

    function renderWorkoutStagingBrief() {
      const el = typeof document !== 'undefined' ? document.getElementById('workoutStagingBrief') : null;
      if (!el) return;
      const plan = (typeof activeWorkoutPlan !== 'undefined' && Array.isArray(activeWorkoutPlan)) ? activeWorkoutPlan : [];
      const isPickOne = (typeof currentArchetypeKey !== 'undefined' && currentArchetypeKey === 'option_b');
      if (plan.length === 0 || isPickOne) {
        el.style.display = 'none';
        el.innerHTML = '';
        return;
      }
      const brief = computeWorkoutStagingBrief(plan);
      if (!brief.summaryText) {
        el.style.display = 'none';
        el.innerHTML = '';
        return;
      }
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const partnerIdx = getSupersetPartnerIndex(typeof currentExIdx === 'number' ? currentExIdx : 0, plan);
      const ssActive = isSupersetModeEnabled();
      const ssHint = (ssActive && partnerIdx >= 0 && plan[partnerIdx])
        ? ` • Paired w/ ${String(plan[partnerIdx].name || '').split('(')[0].trim().slice(0, 18)}`
        : '';

      el.style.display = 'flex';
      el.style.justifyContent = 'space-between';
      el.style.alignItems = 'center';
      el.style.gap = '6px';
      el.style.flexWrap = 'wrap';
      el.innerHTML = `
<div style="flex:1; min-width:190px; line-height:1.35;">
<strong style="color:var(--primary); font-size:10px; text-transform:uppercase; letter-spacing:0.04em;">📋 Staging Order:</strong>
<span style="color:#e2e8f0; font-size:10.5px;">${esc(brief.summaryText)}${esc(ssHint)}</span>
</div>
<button type="button" id="btnSupersetToggle" onclick="toggleSupersetMode()" style="padding:3px 7px; font-size:10px; font-weight:800; border-radius:6px; cursor:pointer; border:1px solid ${ssActive ? 'var(--primary)' : 'rgba(255,255,255,0.18)'}; background:${ssActive ? 'var(--primary)' : 'rgba(255,255,255,0.05)'}; color:${ssActive ? '#000' : 'var(--text-secondary)'}; white-space:nowrap;">${ssActive ? '🔗 Superset ON' : '🔗 Superset'}</button>
      `;
    }

    if (typeof window !== 'undefined') {
      window.computeWorkoutStagingBrief = computeWorkoutStagingBrief;
      window.renderWorkoutStagingBrief = renderWorkoutStagingBrief;
      window.isSupersetModeEnabled = isSupersetModeEnabled;
      window.toggleSupersetMode = toggleSupersetMode;
      window.getSupersetPartnerIndex = getSupersetPartnerIndex;
    }

    function stepSetInput(exIdx, setNum, field, delta) {
      if (field === 'weight') {
        const wEl = document.getElementById(`wIn_${exIdx}_${setNum}`);
        if (!wEl) return;
        const raw = String(wEl.value || '').trim();
        const hasPrefix2x = /^2\s*[×x]\s*/i.test(raw);
        const hasKg = /kg$/i.test(raw);
        const stripped = raw.replace(/^2\s*[×x]\s*/i, '').replace(/kg$/i, '').trim();
        if (!/^\d+(?:\.\d+)?$/.test(stripped)) return;
        const nextVal = Math.max(0, Math.round((parseFloat(stripped) + Number(delta || 0)) * 10) / 10);
        wEl.value = hasPrefix2x ? `2×${nextVal}${hasKg ? 'kg' : ''}` : `${nextVal}${hasKg ? 'kg' : ''}`;
        if (typeof beep === 'function') beep(520, 0.04);
        if (typeof pulseHaptic === 'function') pulseHaptic(10);
        if (typeof activeWorkoutPlan !== 'undefined' && activeWorkoutPlan[exIdx]) {
          _updatePlateCalcForExercise(activeWorkoutPlan[exIdx], nextVal);
        }
      } else if (field === 'reps') {
        const rEl = document.getElementById(`rIn_${exIdx}_${setNum}`);
        if (!rEl) return;
        const cur = parseInt(String(rEl.value || '').trim(), 10);
        if (isNaN(cur)) return;
        rEl.value = Math.max(0, cur + Number(delta || 0));
        if (typeof beep === 'function') beep(520, 0.04);
        if (typeof pulseHaptic === 'function') pulseHaptic(10);
      }
    }

    function toggleWorkoutFocusMode() {
      if (typeof document === 'undefined' || !document.body) return;
      const active = document.body.classList.toggle('workout-focus-mode');
      const btn = document.getElementById('btnWorkoutFocusMode');
      if (btn) btn.innerText = active ? 'Focus On' : 'Focus Mode';
      if (typeof beep === 'function') beep(650, 0.04);
    }

    function _renderPrBadgeSlot(isPr, e1rmVal = null) {
      const slot = document.getElementById('prBadgeSlot');
      if (!slot) return;
      if (!isPr) {
        slot.innerHTML = '';
        return;
      }
      const label = e1rmVal ? `NEW e1RM PR (${e1rmVal}kg)` : 'NEW e1RM PR';
      slot.innerHTML = `<span class="pr-badge">${escapeHtml(label)}</span>`;
    }

    function _getWarmupCountForExercise(ex) {
      if (!ex) return 0;
      let maxLoggedWu = 0;
      if (typeof sessionLoggedSets === 'object' && sessionLoggedSets) {
        const prefix = `${ex.id}_wu`;
        Object.keys(sessionLoggedSets).forEach((k) => {
          if (!k.startsWith(prefix)) return;
          const idx = parseInt(k.slice(prefix.length), 10);
          if (!isNaN(idx) && idx > maxLoggedWu) maxLoggedWu = idx;
        });
      }
      return Math.min(3, Math.max(Number(ex.warmupSetsCount || 0), maxLoggedWu));
    }

    function _defaultWarmupWeightForExercise(ex, wuIdx) {
      if (ex && Array.isArray(ex.warmupRampPlan) && ex.warmupRampPlan[wuIdx - 1]) {
        return ex.warmupRampPlan[wuIdx - 1].weight;
      }
      const cleanW = _coerceSetWeightNumber(ex ? ex.targetWeight : 0);
      if (isNaN(cleanW) || cleanW <= 0 || /^(body|bw)/i.test(String(ex?.targetWeight || ''))) {
        return 'Body';
      }
      if (wuIdx <= 1) {
        if (cleanW >= 40) return 20;
        return Math.max(2.5, Math.round((cleanW * 0.5) / 2.5) * 2.5);
      }
      return Math.max(2.5, Math.round((cleanW * 0.65) / 2.5) * 2.5);
    }

    function _defaultWarmupRepsForExercise(ex, wuIdx) {
      if (ex && Array.isArray(ex.warmupRampPlan) && ex.warmupRampPlan[wuIdx - 1]) {
        return ex.warmupRampPlan[wuIdx - 1].reps;
      }
      return 8;
    }

    function computeWarmupRamp(ex) {
      if (!ex || typeof ex !== 'object') return [];
      const cleanW = _coerceSetWeightNumber(ex.targetWeight);
      if (isNaN(cleanW) || cleanW <= 0 || /^(body|bw)/i.test(String(ex.targetWeight || ''))) {
        return [{ weight: 'Body', reps: 8, pct: 0, plateNote: 'Movement prep' }];
      }
      const isBar = _isBarbellPlateEligible(ex);
      const isLm = _isLandminePlateEligible(ex);
      const roundLoad = (rawKg) => {
        const minW = isBar ? 20 : 2.5;
        return Math.max(minW, Math.round(rawKg / 2.5) * 2.5);
      };
      const annotate = (w, reps, pct) => {
        let plateNote = '';
        if (isLm) {
          const lm = computeLandminePlates(w);
          plateNote = lm.valid && lm.plates.length ? `[${lm.plates.join('+')}] sleeve` : '';
        } else if (isBar) {
          const calc = computeBarbellPlatesPerSide(w, 20);
          plateNote = calc.barOnly ? '20kg bar' : (calc.valid && calc.plates.length ? `[${calc.plates.join('+')}]/side` : '');
        }
        return { weight: w, reps, pct, plateNote };
      };

      if (cleanW >= 40) {
        const w1 = isBar ? 20 : roundLoad(cleanW * 0.45);
        const w2 = roundLoad(cleanW * 0.6);
        const w3 = roundLoad(cleanW * 0.8);
        const steps = [annotate(w1, 8, Math.round((w1 / cleanW) * 100))];
        if (w2 > w1) steps.push(annotate(w2, 5, 60));
        if (w3 > w2 && w3 < cleanW) steps.push(annotate(w3, 3, 80));
        return steps.slice(0, 3);
      }
      const w1 = roundLoad(cleanW * 0.55);
      const w2 = roundLoad(cleanW * 0.78);
      const steps = [annotate(w1, 8, 55)];
      if (w2 > w1 && w2 < cleanW) steps.push(annotate(w2, 5, 78));
      return steps;
    }

    function applyAutoWarmupRampForCurrentExercise() {
      if (!Array.isArray(activeWorkoutPlan) || !activeWorkoutPlan[currentExIdx]) return [];
      const ex = activeWorkoutPlan[currentExIdx];
      const ramp = computeWarmupRamp(ex);
      ex.warmupRampPlan = ramp;
      ex.warmupSetsCount = Math.min(3, Math.max(1, ramp.length));
      renderCurrentExercise();
      saveActiveSessionToLocalStorage();
      if (typeof showToast === 'function') {
        showToast(`⚡ Auto Ramp applied (${ex.warmupSetsCount} warm-up ${ex.warmupSetsCount === 1 ? 'set' : 'sets'})`);
      }
      if (typeof beep === 'function') beep(680, 0.05);
      return ramp;
    }

    function addWarmupSetForCurrentExercise() {
      if (!Array.isArray(activeWorkoutPlan) || !activeWorkoutPlan[currentExIdx]) return;
      const ex = activeWorkoutPlan[currentExIdx];
      const cur = _getWarmupCountForExercise(ex);
      if (cur >= 3) {
        if (typeof showToast === 'function') showToast('Max 3 warm-up sets per exercise');
        return;
      }
      ex.warmupSetsCount = cur + 1;
      renderCurrentExercise();
      saveActiveSessionToLocalStorage();
      if (typeof beep === 'function') beep(620, 0.05);
    }

    function logWarmupSet(btn, wuIdx, exId, targetW, targetR) {
      const row = btn.closest('.set-log-row');
      const parsedTargetW = _coerceSetWeightNumber(targetW);
      const numTargetW = (!isNaN(parsedTargetW) && parsedTargetW >= 0) ? parsedTargetW : 0;

      const wEl = document.getElementById(`wIn_${currentExIdx}_wu${wuIdx}`);
      const rEl = document.getElementById(`rIn_${currentExIdx}_wu${wuIdx}`);
      const parsedW = _coerceSetWeightNumber(wEl ? wEl.value : 0);
      const loggedW = (!isNaN(parsedW) && parsedW >= 0) ? parsedW : 0;
      const parsedR = parseInt(rEl ? rEl.value : '8', 10);
      const loggedR = (!isNaN(parsedR) && parsedR >= 0) ? parsedR : 8;

      btn.classList.add('done');
      btn.innerText = '✓ Logged';
      if (row) {
        row.classList.remove('missed');
        row.classList.add('logged');
      }

      const warmupE1RM = calcE1RM(loggedW, loggedR);
      const banner = document.getElementById('autoregBanner');
      const tag = document.getElementById('autoregTag');
      const msg = document.getElementById('autoregMessage');
      const metric = document.getElementById('e1rmMetric');
      const transfer = document.getElementById('transferMessage');
      if (banner) banner.classList.add('active');
      if (metric) metric.innerText = loggedW > 0 ? `Warmup: ${loggedW}kg × ${loggedR} (e1RM ${warmupE1RM}kg)` : `Warmup: BW × ${loggedR}`;
      if (tag) {
        tag.innerText = '🔥 WARMUP SET RECORDED';
        tag.style.color = 'var(--amber)';
      }
      if (msg) msg.innerText = `Warmup ${wuIdx} logged (${loggedW > 0 ? `${loggedW}kg` : 'BW'} × ${loggedR}). Excluded from PR ceilings and double-progression.`;
      if (transfer) transfer.innerText = `➔ Tissue Readiness: Progressive ramp prepares joints and CNS for working sets.`;
      _renderPrBadgeSlot(false);

      sessionLoggedSets[`${exId}_wu${wuIdx}`] = {
        exercise_id: exId,
        set_num: 0,
        warmup_num: wuIdx,
        weight: loggedW,
        reps: loggedR,
        target_w: numTargetW,
        target_r: targetR,
        logged: true,
        is_warmup: true,
        explicit_warmup: true,
        status: 'warmup',
        e1rm: warmupE1RM,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      saveActiveSessionToLocalStorage();
      Promise.resolve(syncSetToBackend(exId, numTargetW, targetR, loggedW, loggedR, { isWarmup: true })).catch(() => {});
      if (typeof beep === 'function') beep(640, 0.08);
      const activeExObj = activeWorkoutPlan[currentExIdx];
      startRestCountdown(Math.min(60, parseRestSeconds(activeExObj && activeExObj.rest)), 'Set 1');
    }

    if (typeof window !== 'undefined') {
      window.addWarmupSetForCurrentExercise = addWarmupSetForCurrentExercise;
      window.logWarmupSet = logWarmupSet;
      window.computeWarmupRamp = computeWarmupRamp;
      window.applyAutoWarmupRampForCurrentExercise = applyAutoWarmupRampForCurrentExercise;
    }

    function getLastPerformanceForExercise(exId) {
      if (!exId) return null;
      const targetId = String(exId);
      const candidates = [];
      const seen = new Set();
      const pushSess = (s) => {
        if (!s || !s.date || !s.details || typeof s.details !== 'object') return;
        const k = String(s.id || s.client_event_id || s.date);
        if (seen.has(k)) return;
        seen.add(k);
        candidates.push(s);
      };
      if (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && Array.isArray(window.BAKED_LIVE_STATE.session_history)) {
        window.BAKED_LIVE_STATE.session_history.forEach(pushSess);
      }
      try {
        const raw = localStorage.getItem('pulse_session_history');
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) arr.forEach(pushSess);
        }
      } catch (e) {}

      candidates.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      let rx = null;
      try {
        const rawRx = localStorage.getItem('pulse_strength_prescriptions');
        if (rawRx) rx = (JSON.parse(rawRx) || {})[targetId] || null;
      } catch (e) {}
      if (!rx && typeof window !== 'undefined' && window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.strength_prescriptions) {
        rx = window.BAKED_LIVE_STATE.strength_prescriptions[targetId] || null;
      }

      for (const s of candidates) {
        const matchedSets = [];
        Object.entries(s.details).forEach(([k, v]) => {
          if (!v || typeof v !== 'object' || v.logged === false) return;
          const sid = String(v.exercise_id || k.replace(/_(?:wu)?\d+$/, ''));
          if (sid !== targetId) return;
          if (v.explicit_warmup || v.is_warmup || /_wu\d+$/.test(k)) return;
          const setNum = Number(v.set_num || (k.match(/_(\d+)$/) || [])[1] || matchedSets.length + 1);
          matchedSets.push({ setNum, w: v.weight, r: Number(v.reps || 0), e1rm: Number(v.e1rm || 0) });
        });
        if (matchedSets.length > 0) {
          matchedSets.sort((a, b) => a.setNum - b.setNum);
          let dateLabel = String(s.date).slice(0, 10);
          try {
            const dObj = new Date(s.date);
            if (!isNaN(dObj.getTime())) {
              dateLabel = dObj.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
            }
          } catch (e) {}
          const topW = matchedSets.reduce((mx, it) => {
            const nw = _coerceSetWeightNumber(it.w);
            return (!isNaN(nw) && nw > mx) ? nw : mx;
          }, 0);
          const repsList = matchedSets.map(it => it.r).filter(r => Number.isFinite(r) && r > 0);
          const bestE1rm = matchedSets.reduce((mx, it) => Math.max(mx, it.e1rm || 0), 0);
          const wtLabel = topW > 0 ? `${topW}kg` : String(matchedSets[0].w || 'BW');
          const setsText = repsList.length ? `${wtLabel} × ${repsList.join(', ')}` : `${matchedSets.length} sets @ ${wtLabel}`;
          return {
            dateLabel,
            setsText,
            topWeight: topW,
            bestE1rm: bestE1rm > 0 ? bestE1rm : null,
            effort: rx && rx.last_effort ? rx.last_effort : null
          };
        }
      }

      if (rx && typeof rx === 'object' && rx.last_logged_weight !== undefined && rx.last_logged_reps !== undefined) {
        const wtStr = (typeof rx.last_logged_weight === 'number' && rx.last_logged_weight > 0) ? `${rx.last_logged_weight}kg` : String(rx.last_logged_weight || 'BW');
        return {
          dateLabel: 'Last',
          setsText: `${wtStr} × ${rx.last_logged_reps}`,
          topWeight: _coerceSetWeightNumber(rx.last_logged_weight) || 0,
          bestE1rm: Number(rx.last_e1rm || rx.e1rm || 0) || null,
          effort: rx.last_effort || null
        };
      }
      return null;
    }
    if (typeof window !== 'undefined') window.getLastPerformanceForExercise = getLastPerformanceForExercise;

    function _renderLastPerformanceRow(ex) {
      const el = typeof document !== 'undefined' ? document.getElementById('exLastPerfRow') : null;
      if (!el) return;
      if (!ex || !ex.id) {
        el.style.display = 'none';
        el.innerText = '';
        return;
      }
      const lp = getLastPerformanceForExercise(ex.id);
      if (!lp) {
        el.style.display = 'none';
        el.innerText = '';
        return;
      }
      const e1rmStr = lp.bestE1rm ? ` • e1RM ${lp.bestE1rm}kg` : '';
      const effStr = lp.effort ? ` • Effort: ${lp.effort.toUpperCase()}` : '';
      el.innerText = `🕒 Last (${lp.dateLabel}): ${lp.setsText}${e1rmStr}${effStr}`;
      el.style.display = 'block';
    }

    function setExerciseEffort(exId, level) {
      if (!exId) return;
      const lvl = (level === 'smooth' || level === 'solid' || level === 'grinder') ? level : 'solid';
      sessionExerciseEfforts[exId] = lvl;

      const activeEx = (typeof activeWorkoutPlan !== 'undefined' && Array.isArray(activeWorkoutPlan))
        ? (activeWorkoutPlan.find(e => e && e.id === exId) || activeWorkoutPlan[currentExIdx])
        : null;
      const setsCount = Number((activeEx && activeEx.setsCount) || 4);
      const targetR = (activeEx && typeof activeEx.targetReps === 'number') ? activeEx.targetReps : 8;

      let loggedWorkingW = null;
      let allClean = true;
      let anyLogged = false;
      for (let s = 1; s <= setsCount; s++) {
        const entry = sessionLoggedSets[`${exId}_${s}`];
        if (entry && entry.logged && !entry.is_warmup) {
          anyLogged = true;
          const ew = _coerceSetWeightNumber(entry.weight);
          if (!isNaN(ew) && ew > 0) loggedWorkingW = ew;
          if (entry.status === 'missed' || Number(entry.reps || 0) < targetR) allClean = false;
        } else {
          allClean = false;
        }
      }

      try {
        const raw = localStorage.getItem('pulse_strength_prescriptions');
        const map = raw ? (JSON.parse(raw) || {}) : {};
        const cur = map[exId] || (window.BAKED_LIVE_STATE?.strength_prescriptions?.[exId]) || {};
        const updated = { ...cur, last_effort: lvl, last_updated: new Date().toISOString() };
        const refW = loggedWorkingW || _coerceSetWeightNumber(cur.last_logged_weight) || _coerceSetWeightNumber(activeEx && activeEx.targetWeight);

        if (lvl === 'grinder' && refW > 0) {
          updated.weight = refW;
          updated.status = 'holding';
        } else if ((lvl === 'smooth' || lvl === 'solid') && allClean && anyLogged && refW > 0) {
          updated.weight = Math.round((refW + 2.5) * 10) / 10;
          updated.status = 'progressed';
        }
        map[exId] = updated;
        localStorage.setItem('pulse_strength_prescriptions', JSON.stringify(map));
        if (window.BAKED_LIVE_STATE) {
          window.BAKED_LIVE_STATE.strength_prescriptions = window.BAKED_LIVE_STATE.strength_prescriptions || {};
          window.BAKED_LIVE_STATE.strength_prescriptions[exId] = updated;
        }
      } catch (e) {}

      _renderEffortSelectorRow(activeEx || { id: exId, setsCount });
      _renderExerciseProgressionBadge(activeEx || { id: exId, setsCount, targetReps: targetR });
      if (typeof showToast === 'function') {
        showToast(lvl === 'grinder'
          ? '😤 Grinder tagged — holding weight next session to own the load'
          : (lvl === 'smooth' ? '💨 Smooth sets tagged — primed for progression' : '💪 Solid sets tagged'));
      }
      if (typeof beep === 'function') beep(lvl === 'grinder' ? 500 : 720, 0.05);
    }
    if (typeof window !== 'undefined') window.setExerciseEffort = setExerciseEffort;

    function _renderEffortSelectorRow(ex) {
      const el = typeof document !== 'undefined' ? document.getElementById('exEffortRow') : null;
      if (!el) return;
      if (!ex || !ex.id) {
        el.style.display = 'none';
        el.innerHTML = '';
        return;
      }
      const exId = String(ex.id);
      const setsCount = Number(ex.setsCount || 4);
      let anyWorking = false;
      for (let s = 1; s <= setsCount; s++) {
        const entry = sessionLoggedSets[`${exId}_${s}`];
        if (entry && entry.logged && !entry.is_warmup) {
          anyWorking = true;
          break;
        }
      }
      if (!anyWorking) {
        el.style.display = 'none';
        el.innerHTML = '';
        return;
      }
      const activeEff = sessionExerciseEfforts[exId] || '';
      const escId = escapeHtml(exId);
      const opts = [
        { k: 'smooth', label: '💨 Smooth' },
        { k: 'solid', label: '💪 Solid' },
        { k: 'grinder', label: '😤 Grinder' }
      ];
      el.style.display = 'flex';
      el.innerHTML = `
<span style="font-size:10.5px; font-weight:700; color:var(--text-muted);">Set Effort (RPE):</span>
<span style="display:inline-flex; gap:5px;">
${opts.map(o => {
  const isAct = activeEff === o.k;
  const st = isAct
    ? (o.k === 'grinder' ? 'background:rgba(245,158,11,0.22); border:1px solid rgba(245,158,11,0.6); color:#fde68a;' : 'background:var(--primary); border:1px solid var(--primary); color:#000;')
    : 'background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.14); color:var(--text-secondary);';
  return `<button type="button" data-ex-id="${escId}" data-effort="${o.k}" onclick="setExerciseEffort(this.dataset.exId, this.dataset.effort)" style="padding:3px 8px; font-size:10.5px; font-weight:800; border-radius:6px; cursor:pointer; ${st}">${o.label}</button>`;
}).join('')}
</span>`;
    }

    function getExerciseProgressionCue(ex) {
      if (!ex || !ex.id) return null;
      const exId = String(ex.id);
      const setsCount = Number(ex.setsCount || 4);
      const targetR = typeof ex.targetReps === 'number' ? ex.targetReps : (parseInt(String(ex.targetReps || ''), 10) || 8);
      const rawTW = ex.targetWeight;
      const isBw = (typeof rawTW === 'string' && /^(body|bw)/i.test(rawTW.trim())) || rawTW === 0 || rawTW === '0';
      const targetW = typeof rawTW === 'number' ? rawTW : (_coerceSetWeightNumber(rawTW) || 0);
      const eff = sessionExerciseEfforts[exId] || null;

      // 1. Check live current session completion across all 1..setsCount working sets
      if (typeof sessionLoggedSets === 'object' && sessionLoggedSets && setsCount > 0) {
        let allLogged = true;
        let allClean = true;
        let maxW = 0;
        for (let s = 1; s <= setsCount; s++) {
          const entry = sessionLoggedSets[`${exId}_${s}`];
          if (!entry || !entry.logged) {
            allLogged = false;
            break;
          }
          if (entry.status === 'missed' || entry.is_warmup || Number(entry.reps || 0) < targetR) {
            allClean = false;
          }
          const ew = _coerceSetWeightNumber(entry.weight);
          if (!isNaN(ew) && ew > maxW) maxW = ew;
        }
        if (allLogged && eff === 'grinder') {
          const holdW = maxW > 0 ? maxW : targetW;
          return {
            tone: 'deload',
            text: isBw || holdW <= 0
              ? `😤 Grinder Logged — Hold ${targetR} reps next session to own it`
              : `😤 Grinder Logged — Hold ${holdW}kg next session before bumping +2.5kg`
          };
        }
        if (allLogged && allClean) {
          if (isBw || maxW <= 0) {
            return { tone: 'ready', text: `🏆 All ${setsCount} Sets Clean — Ready for +1 Rep (${targetR + 1} reps) Next Session!` };
          }
          const nextW = Math.round((maxW + 2.5) * 10) / 10;
          return { tone: 'ready', text: `🏆 All ${setsCount} Sets Clean — Ready for +2.5kg (${nextW}kg) Next Session!` };
        }
      }

      // 2. Check persisted strength_prescriptions
      let rx = null;
      try {
        const raw = localStorage.getItem('pulse_strength_prescriptions');
        if (raw) rx = (JSON.parse(raw) || {})[exId] || null;
      } catch (e) {}
      if (!rx && typeof window !== 'undefined' && window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.strength_prescriptions) {
        rx = window.BAKED_LIVE_STATE.strength_prescriptions[exId] || null;
      }
      if (rx && typeof rx === 'object') {
        const curW = _coerceSetWeightNumber(rx.weight);
        const prevW = _coerceSetWeightNumber(rx.last_logged_weight);
        if (rx.status === 'progressed' && !isBw && !isNaN(curW) && !isNaN(prevW) && curW > prevW) {
          return { tone: 'progressed', text: `⬆ Progressed +${Math.round((curW - prevW) * 10) / 10}kg (${prevW}kg → ${curW}kg)` };
        }
        if (rx.status === 'deloaded' && !isBw && !isNaN(curW) && curW > 0) {
          return { tone: 'deload', text: `🛡️ Deload Reset (${curW}kg) — Focus on crisp bar speed` };
        }
      }
      return null;
    }
    if (typeof window !== 'undefined') window.getExerciseProgressionCue = getExerciseProgressionCue;

    function _renderExerciseProgressionBadge(ex) {
      const el = typeof document !== 'undefined' ? document.getElementById('exProgressionBadge') : null;
      if (!el) return;
      const cue = getExerciseProgressionCue(ex);
      if (!cue) {
        el.style.display = 'none';
        el.innerText = '';
        return;
      }
      const styles = {
        ready: 'background:rgba(16,185,129,0.14); border:1px solid rgba(16,185,129,0.45); color:#34d399;',
        progressed: 'background:rgba(0,229,255,0.12); border:1px solid rgba(0,229,255,0.38); color:var(--cyan);',
        deload: 'background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.38); color:#fcd34d;'
      };
      el.style.cssText = `display:block; margin:5px 0; padding:6px 10px; border-radius:8px; font-size:11px; font-weight:800; line-height:1.35; ${styles[cue.tone] || styles.progressed}`;
      el.innerText = cue.text;
    }

    // EXERCISE STEPPER & AUTOREGULATION LOGGING
    function renderCurrentExercise() {
      if (!Array.isArray(activeWorkoutPlan) || activeWorkoutPlan.length === 0) return;

      const rawIdx = Number(currentExIdx);
      if (!Number.isInteger(rawIdx) || rawIdx < 0 || rawIdx >= activeWorkoutPlan.length || !activeWorkoutPlan[rawIdx] || typeof activeWorkoutPlan[rawIdx] !== 'object') {
        const firstValidIdx = activeWorkoutPlan.findIndex((item) => item && typeof item === 'object');
        if (firstValidIdx < 0) return;
        currentExIdx = firstValidIdx;
      }

      _renderPrBadgeSlot(false);
      renderWorkoutStagingBrief();
      const isPickOneMenu = (currentArchetypeKey === 'option_b') || (
        currentArchetypeKey === 'option_kb' &&
        getKbSubMode() !== 'grinds' &&
        !(typeof window !== 'undefined' && window._activePlanIsFallbackSequence) &&
        activeWorkoutPlan.some(item => item && (item.format === 'kb_flow' || String(item.id || '').startsWith('kb_flow_')))
      );
      const ex = activeWorkoutPlan[currentExIdx];
      const fmt = getExerciseFormatConfig(ex);
      if (inlineTimerState && inlineTimerState.exId && inlineTimerState.exId !== ex.id) {
        clearInlineOvertimeState();
        stopInlineTimer();
        stopKbFlowRestCountdown(true);
      }
      const isFlowOrCond = Boolean(fmt && (fmt.isTimed || (fmt.format && fmt.format !== 'strength' && fmt.format !== 'standard_sets')));

      const stepperHdr = document.getElementById('exerciseStepperHeader');
      if (stepperHdr) {
        if (isPickOneMenu) {
          stepperHdr.style.display = 'flex';
          stepperHdr.style.alignItems = 'center';
          stepperHdr.style.justifyContent = 'space-between';
          stepperHdr.style.gap = '6px';
          const flowHandLabel = (currentArchetypeKey === 'option_kb' && typeof getKbSubMode === 'function' && getKbSubMode() === 'flow_1h')
            ? '1H KB Flow'
            : '2H KB Flow';
          const hdrTxt = currentArchetypeKey === 'option_b'
            ? `🎯 Tap Conditioning Session (${activeWorkoutPlan.length} Options):`
            : `🎯 Tap Any ${flowHandLabel} (${activeWorkoutPlan.length} Options) — or Swipe Card:`;
          const navBtnsHtml = activeWorkoutPlan.length > 1
            ? `<span style="display:inline-flex; gap:4px; flex-shrink:0;"><button type="button" onclick="prevExercise()" style="padding:2px 8px; font-size:11px; font-weight:800; border-radius:6px; border:1px solid rgba(0,229,255,0.35); background:rgba(0,229,255,0.1); color:var(--primary); cursor:pointer;">←</button><button type="button" onclick="nextExercise()" style="padding:2px 8px; font-size:11px; font-weight:800; border-radius:6px; border:1px solid rgba(0,229,255,0.35); background:rgba(0,229,255,0.1); color:var(--primary); cursor:pointer;">→</button></span>`
            : '';
          stepperHdr.innerHTML = `<span>${escapeHtml(hdrTxt)}</span>${navBtnsHtml}`;
        } else {
          stepperHdr.style.display = 'none';
          stepperHdr.innerHTML = '';
        }
      }

      const shortPillLabels = {
        zone2_flush: '🚶 20m Zone 2',
        speed_rope_intervals: '🪢 6m Speed Rope',
        emom_hybrid_10: '⚡ 10m EMOM',
        amrap_hybrid_10: '🔥 10m AMRAP',
        for_time_kb_chipper: '🏁 12m Chipper',
        kb_flow_2h_out_about: '🌊 Out & About (9)',
        kb_flow_2h_tactical_upper: '💪 Tactical Upper',
        kb_flow_2h_gladiator_post: '🛡️ Gladiator Hinge',
        kb_flow_2h_pyramid_1_5: '📐 1-to-5 Pyramid',
        kb_flow_2h_overhead_atlas: '🏛️ Atlas OH Hold',
        kb_flow_2h_thruster_engine: '🚀 OH Thruster',
        kb_flow_2h_skyline_ladder: '⛰️ Skyline OH 2-4-6',
        kb_flow_2h_swing_skip_gauntlet: '🪢 Swing & Skip Gauntlet',
        kb_flow_1h_armor_chain: '⚡ Armor Chain',
        kb_flow_1h_viking_warrior: '⚔️ Viking Warrior',
        kb_flow_1h_dan_john_grind: '🏋️ Dan John Grind',
        kb_flow_1h_combat_core: '🥊 Combat Core',
        kb_flow_1h_waiter_iron: '🗽 Iron Waiter OH',
        kb_flow_1h_snatch_lockout: '⚡ Snatch & OH Hold',
        kb_flow_1h_turkish_titan: '👑 Titan OH Complex'
      };

      const stepperEl = document.getElementById('exerciseStepperPills');
      if (stepperEl) {
        stepperEl.style.padding = isFlowOrCond ? '2px 0 6px' : '2px 0 6px';
        stepperEl.style.flexWrap = isPickOneMenu ? 'wrap' : 'nowrap';
        stepperEl.style.overflowX = isPickOneMenu ? 'visible' : 'auto';
        stepperEl.innerHTML = activeWorkoutPlan.map((exItem, idx) => {
          if (!exItem || typeof exItem !== 'object') return '';
          const isActive = idx === currentExIdx;
          const isSkipped = !!exItem.skipped;
          let isDone = false;
          if (!isSkipped) {
            let loggedCount = 0;
            for (let s = 1; s <= (exItem.setsCount || 1); s++) {
              if (sessionLoggedSets[`${exItem.id}_${s}`]?.logged) loggedCount++;
            }
            if (loggedCount > 0) isDone = true;
          }
          let icon = '';
          if (isSkipped) icon = ' ⏭';
          else if (isDone) icon = ' ✓';

          const shortName = shortPillLabels[exItem.id] || (`${idx + 1}. ` + String(exItem.name || '').split('(')[0].replace(/^Barbell\s+|^Heavy\s+Kettlebell\s+|^Kettlebell\s+/i, '').trim().slice(0, 14));
          const bg = isActive ? 'var(--primary)' : (isDone ? 'rgba(16,185,129,0.18)' : 'rgba(255,255,255,0.05)');
          const col = isActive ? '#000' : (isDone ? '#10b981' : 'var(--text-secondary)');
          const bdr = isActive ? 'var(--primary)' : (isDone ? 'rgba(16,185,129,0.4)' : 'rgba(255,255,255,0.12)');
          return `<button type="button" onclick="jumpToExercise(${idx})" title="${escapeHtml(exItem.name)}" style="flex-shrink:0; padding:4px 8px; font-size:10.5px; font-weight:800; border-radius:7px; border:1px solid ${bdr}; background:${bg}; color:${col}; cursor:pointer; white-space:nowrap;">${escapeHtml(shortName)}${icon}</button>`;
        }).join('');
      }

      if (!restTimerInterval) {
        restSecs = parseRestSeconds(ex.rest || '60s');
        updateRestDisplay();
      }

      document.getElementById('stepCounter').innerText = isPickOneMenu
        ? `Pick 1 • Option ${currentExIdx + 1}/${activeWorkoutPlan.length}`
        : `Exercise ${currentExIdx + 1} of ${activeWorkoutPlan.length}`;
      const exNameEl = document.getElementById('exName');
      if (exNameEl) {
        exNameEl.innerText = ex.name || 'Exercise';
        exNameEl.style.fontSize = isFlowOrCond ? '15px' : '';
      }
      const targetPillEl = document.querySelector('#trainViewPrescribed .ex-target-pill');
      if (targetPillEl) {
        targetPillEl.style.marginBottom = isFlowOrCond ? '4px' : '';
        targetPillEl.style.padding = isFlowOrCond ? '3px 8px' : '';
      }
      
      const familyNames = {
        hip_hinge: "Hip Hinge (Posterior)",
        horizontal_push: "Horizontal Push (Chest/Triceps)",
        squat: "Knee Dominant / Quad",
        pull: "Horizontal Pull (Back/Lats)",
        vertical_push: "Vertical Push (Delts/Core)",
        cardio: "Metabolic / Agility",
        core_carry: "Loaded Carry (Anti-Lateral Core)"
      };
      document.getElementById('movementFamilyTag').innerText = familyNames[ex.family] || "Functional";
      const stationEl = document.getElementById('exStationTag');
      if (stationEl) {
        if (!isFlowOrCond && currentArchetypeKey === 'option_a' && typeof getHomeGymStation === 'function') {
          stationEl.innerText = getHomeGymStation(ex).label;
          stationEl.style.display = 'inline-block';
        } else {
          stationEl.style.display = 'none';
          stationEl.innerText = '';
        }
      }

      const wLabel = typeof ex.targetWeight === 'number' ? `${ex.targetWeight}kg` : ex.targetWeight;
      document.getElementById('exTarget').innerText = fmt.isTimed
        ? `Prescribed: ${fmt.label}`
        : `Prescribed: ${ex.setsCount} Sets × ${ex.targetReps} Reps @ ${wLabel}`;
      document.getElementById('exRestTarget').innerText = fmt.isTimed ? `Format: ${fmt.format.toUpperCase()}` : `Rest: ${ex.rest || '60s'}`;

      const cueEl = document.getElementById('exCue') || document.getElementById('exerciseCue');
      const whyEl = document.getElementById('exRationale') || document.getElementById('exerciseWhy');
      const actionRowEl = document.getElementById('exActionBtnsRow');
      const restBarEl = document.querySelector('#trainViewPrescribed .rest-bar-box');
      const whyText = ex.rationale || ex.why || 'Selected for target biomechanical recruitment.';
      const isKbGrindsMode = (currentArchetypeKey === 'option_kb' && typeof getKbSubMode === 'function' && getKbSubMode() === 'grinds');
      const kbQuickSwitchBanner = isKbGrindsMode ? `
<div style="margin-bottom:6px; padding:6px 9px; border-radius:8px; background:rgba(0,245,212,0.08); border:1px solid rgba(0,245,212,0.3); display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; font-size:11px; color:#cbd5e1;">
<span>Looking for a continuous KB Flow chain?</span>
<span style="display:inline-flex; gap:5px;">
<button type="button" onclick="setKbSubMode('flow_2h')" style="padding:3px 8px; font-size:10.5px; font-weight:800; border-radius:6px; border:1px solid var(--teal, #00f5d4); background:rgba(0,245,212,0.16); color:var(--teal, #00f5d4); cursor:pointer;">🌊 Switch to 2H Flow</button>
<button type="button" onclick="setKbSubMode('flow_1h')" style="padding:3px 8px; font-size:10.5px; font-weight:800; border-radius:6px; border:1px solid #38bdf8; background:rgba(56,189,248,0.16); color:#7dd3fc; cursor:pointer;">🔥 Switch to 1H Flow</button>
</span>
</div>
      ` : '';

      const swapBannerEl = document.getElementById('exJointSwapBanner');
      if (swapBannerEl) {
        const planBanner = (typeof window !== 'undefined') ? window._activePlanRestrictionBanner : null;
        const perExSwap = ex && ex.jointSwapInfo ? ex.jointSwapInfo : null;
        const retestInfo = ex && ex.lightRetestInfo ? ex.lightRetestInfo : null;
        if ((planBanner && planBanner.message) || perExSwap || retestInfo) {
          const parts = [];
          if (planBanner && planBanner.message) {
            const actionBtns = [];
            if (planBanner.type === 'flow_filtered' || planBanner.type === 'flow_fallback') {
              actionBtns.push(`<button type="button" id="btnShowAllKbFlows" onclick="toggleAllowAllKbFlows(true)" style="padding:3px 8px; font-size:10.5px; font-weight:800; border-radius:6px; border:1px solid rgba(0,229,255,0.5); background:rgba(0,229,255,0.18); color:#00e5ff; cursor:pointer; white-space:nowrap;">🔓 Show All 7 Flows</button>`);
            } else if (planBanner.type === 'flow_override') {
              actionBtns.push(`<button type="button" id="btnReenableKbFilter" onclick="toggleAllowAllKbFlows(false)" style="padding:3px 8px; font-size:10.5px; font-weight:800; border-radius:6px; border:1px solid rgba(16,185,129,0.45); background:rgba(16,185,129,0.14); color:#34d399; cursor:pointer; white-space:nowrap;">🛡️ Re-Enable Filter</button>`);
            }
            if (planBanner.type === 'flow_filtered') {
              actionBtns.push(`<button type="button" onclick="setKbSubMode('grinds')" style="padding:3px 8px; font-size:10.5px; font-weight:800; border-radius:6px; border:1px solid rgba(0,229,255,0.4); background:rgba(0,229,255,0.14); color:#00e5ff; cursor:pointer; white-space:nowrap;">🏋️ Switch to Heavy Grinds</button>`);
            }
            if (planBanner.type === 'flow_filtered' || planBanner.type === 'flow_fallback') {
              actionBtns.push(`<button type="button" onclick="openInjuryModal()" style="padding:3px 8px; font-size:10.5px; font-weight:800; border-radius:6px; border:1px solid rgba(245,158,11,0.45); background:rgba(245,158,11,0.14); color:#fcd34d; cursor:pointer; white-space:nowrap;">⚙ Manage Joints</button>`);
            }
            const switchBtn = actionBtns.length ? `<span style="display:inline-flex; gap:5px; flex-wrap:wrap;">${actionBtns.join('')}</span>` : '';
            parts.push(`<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;"><span>${escapeHtml(planBanner.message)}</span>${switchBtn}</div>`);
          }
          if (perExSwap) {
            const domainText = (typeof _formatJointDomainList === 'function')
              ? _formatJointDomainList(perExSwap.domains)
              : (Array.isArray(perExSwap.domains) ? perExSwap.domains.join(' / ') : 'Joint');
            parts.push(`<div>🛡️ Adapted for ${escapeHtml(domainText)} restriction • Replaced ${escapeHtml(perExSwap.replacedName || perExSwap.replacedId)}</div>`);
          }
          if (retestInfo) {
            const domainText = (typeof _formatJointDomainList === 'function')
              ? _formatJointDomainList(retestInfo.domains)
              : (Array.isArray(retestInfo.domains) ? retestInfo.domains.join(' / ') : 'Joint');
            parts.push(`<div style="color:#7dd3fc;">🧪 Graded Return-to-Load (70%): Testing ${escapeHtml(domainText)} tolerance — keep discomfort <= 2/10</div>`);
          }
          swapBannerEl.innerHTML = parts.join('');
          swapBannerEl.style.display = 'block';
        } else {
          swapBannerEl.innerHTML = '';
          swapBannerEl.style.display = 'none';
        }
      }

      const skipReasonBarEl = document.getElementById('exSkipReasonBar');
      const skipBtnEl = document.getElementById('btnSkipExercise');
      const setRowsContainer = document.getElementById('setRows');

      if (isFlowOrCond) {
        if (cueEl) cueEl.style.display = 'none';
        if (actionRowEl) actionRowEl.style.display = 'none';
        if (skipReasonBarEl) {
          skipReasonBarEl.style.display = 'none';
          skipReasonBarEl.innerHTML = '';
        }
        if (whyEl) whyEl.style.display = 'none';
        if (restBarEl) restBarEl.style.display = 'none';
        if (setRowsContainer) setRowsContainer.style.opacity = '1';
      } else {
        if (cueEl) {
          cueEl.style.display = '';
          cueEl.innerText = `Cue: ${ex.cue}`;
        }
        if (actionRowEl) actionRowEl.style.display = 'flex';
        if (skipBtnEl) {
          if (ex.skipped) {
            skipBtnEl.innerText = '↩ Restore';
            skipBtnEl.style.borderColor = 'rgba(0,229,255,0.45)';
            skipBtnEl.style.color = '#00e5ff';
          } else {
            skipBtnEl.innerText = '⏭ Skip';
            skipBtnEl.style.borderColor = 'rgba(255,255,255,0.14)';
            skipBtnEl.style.color = '#fff';
          }
        }
        if (skipReasonBarEl) {
          if (ex.skipped) {
            const isSoreSkip = ex.skipReason === 'sore_tight';
            const skipLabel = isSoreSkip
              ? "Skipped (Sore / Tight — Tomorrow's recovery updated)"
              : 'Skipped for today';
            skipReasonBarEl.style.display = 'flex';
            skipReasonBarEl.innerHTML = `<div style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:7px 10px; border-radius:8px; background:${isSoreSkip ? 'rgba(245,158,11,0.14)' : 'rgba(0,229,255,0.1)'}; border:1px solid ${isSoreSkip ? 'rgba(245,158,11,0.4)' : 'rgba(0,229,255,0.3)'}; font-size:11px; color:#fff;"><span>⏭ ${escapeHtml(skipLabel)}</span><button type="button" onclick="restoreCurrentExercise()" style="padding:3px 9px; border-radius:6px; border:1px solid rgba(0,229,255,0.45); background:rgba(0,229,255,0.15); color:#00e5ff; font-size:10.5px; font-weight:800; cursor:pointer; white-space:nowrap;">↩ Restore</button></div>`;
          } else {
            skipReasonBarEl.style.display = 'none';
            skipReasonBarEl.innerHTML = '';
          }
        }
        if (setRowsContainer) setRowsContainer.style.opacity = ex.skipped ? '0.45' : '1';
        if (whyEl) {
          whyEl.style.display = '';
          whyEl.innerHTML = `${kbQuickSwitchBanner}<strong>Why Selected:</strong> ${escapeHtml(whyText)}`;
        }
        if (restBarEl) restBarEl.style.display = '';
      }
      document.getElementById('autoregBanner').classList.remove('active');

      const plateEl = document.getElementById('exPlateCalcRow');
      if (fmt.isTimed) {
        if (plateEl) {
          plateEl.style.display = 'none';
          plateEl.innerText = '';
        }
        _renderLastPerformanceRow(null);
        _renderEffortSelectorRow(null);
        _renderExerciseProgressionBadge(null);
      } else {
        _updatePlateCalcForExercise(ex);
        _renderLastPerformanceRow(ex);
        _renderEffortSelectorRow(ex);
        _renderExerciseProgressionBadge(ex);
      }

      setRowsContainer.style.maxHeight = 'none';
      setRowsContainer.style.overflowY = 'visible';
      setRowsContainer.innerHTML = '';

      const wuToolbarEl = document.getElementById('setWarmupToolbar');
      if (fmt.isTimed) {
        if (wuToolbarEl) {
          wuToolbarEl.style.display = 'none';
          wuToolbarEl.innerHTML = '';
        }
        initInlineTimerForExercise(ex, fmt);
        renderInlineConditioningPlayer(ex, fmt);
        return;
      }

      const cleanWeightNumBase = typeof ex.targetWeight === 'number'
        ? ex.targetWeight
        : parseFloat(String(ex.targetWeight).replace(/^2\s*[×x]\s*/i, '').replace(/kg$/i, '')) || 0;
      const targetRepsNum = typeof ex.targetReps === 'number' ? ex.targetReps : 8;
      const escAttrFnTop = (typeof escapeAttr === 'function') ? escapeAttr : escapeHtml;

      const wuCount = _getWarmupCountForExercise(ex);
      if (wuToolbarEl) {
        wuToolbarEl.style.display = 'flex';
        wuToolbarEl.innerHTML = `
<span style="font-size:10.5px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.04em;">${wuCount > 0 ? `${wuCount} Warm-up + ${ex.setsCount} Working` : `${ex.setsCount} Working Sets`}</span>
<div style="display:flex; gap:5px; align-items:center;">
<button type="button" id="btnAutoWarmupRamp" onclick="applyAutoWarmupRampForCurrentExercise()" style="padding:4px 8px; border-radius:6px; border:1px solid rgba(0,229,255,0.4); background:rgba(0,229,255,0.1); color:var(--primary); font-size:10.5px; font-weight:800; cursor:pointer;">⚡ Auto Ramp</button>
<button type="button" id="btnAddWarmupSet" onclick="addWarmupSetForCurrentExercise()" style="padding:4px 9px; border-radius:6px; border:1px solid rgba(245,158,11,0.45); background:rgba(245,158,11,0.12); color:#fbbf24; font-size:11px; font-weight:800; cursor:pointer;">+ Warm-up Set</button>
</div>
        `;
      }

      for (let wu = 1; wu <= wuCount; wu++) {
        const wuKey = `${ex.id}_wu${wu}`;
        const savedWu = sessionLoggedSets[wuKey];
        const isWuLogged = Boolean(savedWu && savedWu.logged);
        const wuDefaultW = _defaultWarmupWeightForExercise(ex, wu);
        const wuDefaultR = _defaultWarmupRepsForExercise(ex, wu);
        const wuRampItem = (ex.warmupRampPlan && ex.warmupRampPlan[wu - 1]) ? ex.warmupRampPlan[wu - 1] : null;
        const displayWuW = savedWu ? savedWu.weight : wuDefaultW;
        const displayWuR = savedWu ? savedWu.reps : wuDefaultR;
        const wuWIsNum = (typeof displayWuW === 'number' && Number.isFinite(displayWuW)) || /^(\s*2\s*[×x]\s*)?\d+(?:\.\d+)?(\s*kg)?$/i.test(String(displayWuW ?? '').trim());
        const wuRow = document.createElement('div');
        wuRow.className = `set-log-row ${isWuLogged ? 'logged' : ''}`;
        wuRow.id = `setRow_${currentExIdx}_wu${wu}`;
        wuRow.style.borderColor = 'rgba(245,158,11,0.38)';
        wuRow.innerHTML = `
<span class="set-idx" style="color:#fbbf24;">🔥 WU ${wu}${wuRampItem && wuRampItem.plateNote ? `<span style="display:block; font-size:9px; color:var(--text-muted); font-weight:600;">${escapeHtml(wuRampItem.plateNote)}</span>` : ''}</span>
<div class="set-inputs">
<div class="set-input-group">
              ${wuWIsNum ? `<button type="button" class="set-stepper-btn" onclick="stepSetInput(${currentExIdx}, 'wu${wu}', 'weight', -2.5)" title="-2.5 kg">−</button>` : ''}
<input type="text" inputmode="decimal" class="set-input-box" value="${escapeHtml(displayWuW)}" id="wIn_${currentExIdx}_wu${wu}" oninput="_updatePlateCalcForExercise(activeWorkoutPlan[${currentExIdx}], this.value)">
              ${wuWIsNum ? `<button type="button" class="set-stepper-btn" onclick="stepSetInput(${currentExIdx}, 'wu${wu}', 'weight', 2.5)" title="+2.5 kg">+</button>` : ''}
<span style="font-size:12px;color:var(--text-muted);">${typeof wuDefaultW === 'number' ? 'kg' : ''} ×</span>
</div>
<div class="set-input-group">
<button type="button" class="set-stepper-btn" onclick="stepSetInput(${currentExIdx}, 'wu${wu}', 'reps', -1)" title="-1 rep">−</button>
<input type="number" inputmode="numeric" class="set-input-box" value="${escapeHtml(displayWuR)}" id="rIn_${currentExIdx}_wu${wu}">
<button type="button" class="set-stepper-btn" onclick="stepSetInput(${currentExIdx}, 'wu${wu}', 'reps', 1)" title="+1 rep">+</button>
<span style="font-size:12px;color:var(--text-muted);">reps</span>
</div>
</div>
<button type="button" class="btn-log-set ${isWuLogged ? 'done' : ''}" data-wu-num="${wu}" data-ex-id="${escAttrFnTop(ex.id)}" data-target-w="${cleanWeightNumBase}" data-target-r="${targetRepsNum}" onclick="logWarmupSet(this, Number(this.dataset.wuNum), this.dataset.exId, Number(this.dataset.targetW), Number(this.dataset.targetR))">${isWuLogged ? '✓ Logged' : '✓ Log WU'}</button>
        `;
        setRowsContainer.appendChild(wuRow);
      }

      for (let s = 1; s <= ex.setsCount; s++) {
        const row = document.createElement('div');
        const setKey = `${ex.id}_${s}`;
        const saved = sessionLoggedSets[setKey];
        const isLogged = saved && saved.logged;
        const isMissed = saved && saved.status === 'missed';
        
        row.className = `set-log-row ${isLogged ? (isMissed ? 'missed' : 'logged') : ''}`;
        row.id = `setRow_${currentExIdx}_${s}`;
        
        const cleanWeightNum = typeof ex.targetWeight === 'number'
          ? ex.targetWeight
          : parseFloat(String(ex.targetWeight).replace(/^2\s*[×x]\s*/i, '').replace(/kg$/i, '')) || 0;
        const displayW = saved ? saved.weight : ex.targetWeight;
        const displayR = saved ? saved.reps : (typeof ex.targetReps === 'number' ? ex.targetReps : 10);
        const weightIsNumeric = (typeof displayW === 'number' && Number.isFinite(displayW)) || /^(\s*2\s*[×x]\s*)?\d+(?:\.\d+)?(\s*kg)?$/i.test(String(displayW ?? '').trim());
        const repsIsNumeric = !isNaN(parseInt(String(displayR ?? ''), 10));
        const escAttrFn = (typeof escapeAttr === 'function') ? escapeAttr : escapeHtml;

        row.innerHTML = `
<span class="set-idx">Set ${s}</span>
<div class="set-inputs">
<div class="set-input-group">
              ${weightIsNumeric ? `<button type="button" class="set-stepper-btn" onclick="stepSetInput(${currentExIdx}, ${s}, 'weight', -2.5)" title="-2.5 kg">−</button>` : ''}
<input type="text" inputmode="decimal" class="set-input-box" value="${escapeHtml(displayW)}" id="wIn_${currentExIdx}_${s}" oninput="_updatePlateCalcForExercise(activeWorkoutPlan[${currentExIdx}], this.value)">
              ${weightIsNumeric ? `<button type="button" class="set-stepper-btn" onclick="stepSetInput(${currentExIdx}, ${s}, 'weight', 2.5)" title="+2.5 kg">+</button>` : ''}
<span style="font-size:12px;color:var(--text-muted);">${typeof ex.targetWeight === 'number' ? 'kg' : ''} ×</span>
</div>
<div class="set-input-group">
              ${repsIsNumeric ? `<button type="button" class="set-stepper-btn" onclick="stepSetInput(${currentExIdx}, ${s}, 'reps', -1)" title="-1 rep">−</button>` : ''}
<input type="number" inputmode="numeric" class="set-input-box" value="${escapeHtml(displayR)}" id="rIn_${currentExIdx}_${s}">
              ${repsIsNumeric ? `<button type="button" class="set-stepper-btn" onclick="stepSetInput(${currentExIdx}, ${s}, 'reps', 1)" title="+1 rep">+</button>` : ''}
<span style="font-size:12px;color:var(--text-muted);">reps</span>
</div>
</div>
<button type="button" class="btn-log-set ${isLogged ? 'done' : ''}" data-set-num="${s}" data-ex-id="${escAttrFn(ex.id)}" data-target-w="${cleanWeightNum}" data-target-r="${typeof ex.targetReps === 'number' ? ex.targetReps : 8}" onclick="logSet(this, Number(this.dataset.setNum), this.dataset.exId, Number(this.dataset.targetW), Number(this.dataset.targetR))">${isLogged ? '✓ Logged' : '✓ Log'}</button>
        `;
        setRowsContainer.appendChild(row);
      }
    }

    function jumpToExercise(idx) {
      if (_guardOvertimeLocked('jump')) return;
      if (idx >= 0 && idx < activeWorkoutPlan.length) {
        currentExIdx = idx;
        renderCurrentExercise();
        saveActiveSessionToLocalStorage();
        beep(500, 0.05);
      }
    }

    function _recordSkippedSorePattern(ex, isAdd = true) {
      if (!ex || !ex.id) return;
      const nowMs = Date.now();
      const cutoff48h = nowMs - (48 * 60 * 60 * 1000);
      const todayIso = (typeof getLocalDateStr === 'function')
        ? getLocalDateStr()
        : new Date().toISOString().slice(0, 10);
      try {
        const raw = localStorage.getItem('pulse_skipped_sore_patterns');
        let list = [];
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            list = parsed.filter(item => {
              if (!item || typeof item !== 'object') return false;
              const ts = new Date(String(item.timestamp || item.date || '').replace(' ', 'T')).getTime();
              return Number.isFinite(ts) && ts >= cutoff48h;
            });
          }
        }
        list = list.filter(item => !(item.date === todayIso && item.exId === ex.id));
        if (isAdd) {
          list.unshift({
            date: todayIso,
            timestamp: new Date().toISOString(),
            exId: ex.id,
            name: ex.name || ex.id,
            family: ex.family || ''
          });
        }
        localStorage.setItem('pulse_skipped_sore_patterns', JSON.stringify(list.slice(0, 20)));
      } catch(e) {}
    }

    function toggleSkipCurrentExercise() {
      if (!Array.isArray(activeWorkoutPlan) || activeWorkoutPlan.length === 0 || !activeWorkoutPlan[currentExIdx]) return;
      const ex = activeWorkoutPlan[currentExIdx];
      if (ex.skipped) {
        restoreCurrentExercise();
        return;
      }
      const bar = document.getElementById('exSkipReasonBar');
      if (!bar) {
        confirmSkipCurrentExercise('no_time');
        return;
      }
      bar.style.display = 'flex';
      bar.innerHTML = `
<div style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; padding:7px 10px; border-radius:8px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.14);">
  <span style="font-size:11px; font-weight:700; color:var(--text-secondary);">Skip this lift?</span>
  <div style="display:flex; gap:6px; align-items:center;">
    <button type="button" onclick="confirmSkipCurrentExercise('sore_tight')" style="padding:4px 9px; border-radius:6px; border:1px solid rgba(245,158,11,0.45); background:rgba(245,158,11,0.16); color:#fcd34d; font-size:11px; font-weight:800; cursor:pointer; white-space:nowrap;">🔥 Sore / Tight</button>
    <button type="button" onclick="confirmSkipCurrentExercise('no_time')" style="padding:4px 9px; border-radius:6px; border:1px solid rgba(255,255,255,0.2); background:rgba(255,255,255,0.08); color:#fff; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap;">⏱ No Time</button>
    <button type="button" onclick="var b=document.getElementById('exSkipReasonBar'); if(b){b.style.display='none'; b.innerHTML='';}" style="padding:4px 7px; border-radius:6px; border:none; background:transparent; color:var(--text-muted); font-size:12px; cursor:pointer;">✕</button>
  </div>
</div>
      `;
    }

    function confirmSkipCurrentExercise(reason = 'no_time') {
      if (!Array.isArray(activeWorkoutPlan) || activeWorkoutPlan.length === 0 || !activeWorkoutPlan[currentExIdx]) return;
      const ex = activeWorkoutPlan[currentExIdx];
      const normReason = reason === 'sore_tight' ? 'sore_tight' : 'no_time';
      ex.skipped = true;
      ex.skipReason = normReason;
      if (normReason === 'sore_tight') {
        _recordSkippedSorePattern(ex, true);
        if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
      } else {
        _recordSkippedSorePattern(ex, false);
      }

      const bar = document.getElementById('exSkipReasonBar');
      if (bar) {
        bar.style.display = 'none';
        bar.innerHTML = '';
      }

      showToast(normReason === 'sore_tight'
        ? `Skipped ${ex.name || 'Exercise'} (Sore / Tight — recovery updated)`
        : `Skipped ${ex.name || 'Exercise'}`);

      let nextIdx = -1;
      for (let i = currentExIdx + 1; i < activeWorkoutPlan.length; i++) {
        if (activeWorkoutPlan[i] && !activeWorkoutPlan[i].skipped) {
          nextIdx = i;
          break;
        }
      }
      if (nextIdx >= 0) {
        currentExIdx = nextIdx;
      } else if (currentExIdx < activeWorkoutPlan.length - 1) {
        currentExIdx++;
      }

      renderCurrentExercise();
      saveActiveSessionToLocalStorage();
      beep(450, 0.06);
    }

    function restoreCurrentExercise() {
      if (!Array.isArray(activeWorkoutPlan) || activeWorkoutPlan.length === 0 || !activeWorkoutPlan[currentExIdx]) return;
      const ex = activeWorkoutPlan[currentExIdx];
      ex.skipped = false;
      delete ex.skipReason;
      _recordSkippedSorePattern(ex, false);
      if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
      renderCurrentExercise();
      saveActiveSessionToLocalStorage();
      showToast(`Restored ${ex.name || 'Exercise'}`);
      beep(620, 0.06);
    }

    function skipCurrentExercise(reason = 'no_time') {
      confirmSkipCurrentExercise(reason);
    }

    if (typeof window !== 'undefined') {
      window.toggleSkipCurrentExercise = toggleSkipCurrentExercise;
      window.confirmSkipCurrentExercise = confirmSkipCurrentExercise;
      window.restoreCurrentExercise = restoreCurrentExercise;
      window._recordSkippedSorePattern = _recordSkippedSorePattern;
    }

    let swapContext = { mode: 'swap', optId: null, exIdx: null };
    let editLoadContext = { exId: null, optId: null, exIdx: null };

    function ensureWorkoutModalsInDom() {
      if (!document.getElementById('swapExerciseModal')) {
        const swapDiv = document.createElement('div');
        swapDiv.className = 'modal-overlay';
        swapDiv.id = 'swapExerciseModal';
        swapDiv.setAttribute('onclick', 'if(event.target === this) closeSwapModal()');
        swapDiv.innerHTML = `
<div class="modal-card" style="max-width:380px; max-height:85vh; display:flex; flex-direction:column;">
<div style="display:flex; justify-content:space-between; align-items:center;">
<div>
<strong style="font-size:13px; color:#fff;" id="swapModalTitle">⇄ Swap Exercise</strong>
<div style="font-size:11px; color:var(--text-muted);">Choose a replacement or add mid-workout</div>
</div>
<span style="cursor:pointer; color:var(--text-muted); font-size:16px; padding:2px 6px;" onclick="closeSwapModal()">✕</span>
</div>
<div style="margin-top:8px;">
<input id="swapSearchInput" type="text" placeholder="Search exercises (e.g. bench, press, row, rdl)..." oninput="renderSwapOptions()" style="width:100%; background:var(--surface-elevated); border:1px solid var(--border); color:#fff; font-size:12.5px; padding:6px 10px; border-radius:8px; outline:none; box-sizing:border-box;">
</div>
<div style="margin-top:8px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
<label style="display:flex; align-items:center; gap:5px; font-size:11px; color:var(--text-secondary); cursor:pointer;">
<input type="checkbox" id="rememberSwapCheckbox" style="accent-color:var(--primary); cursor:pointer;">
<span>Remember swap for future workouts</span>
</label>
<button type="button" id="hideExerciseBtn" onclick="hideCurrentExerciseFromModal()" style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.3); color:#fca5a5; font-size:10.5px; font-weight:700; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap;">🚫 Don't recommend current</button>
</div>
<div id="hiddenExercisesBar" style="font-size:10.5px; color:var(--text-muted); margin-top:6px;"></div>
<div id="swapOptionsList" style="display:flex; flex-direction:column; gap:8px; max-height:55vh; overflow-y:auto; margin-top:10px;"></div>
</div>
        `;
        document.body.appendChild(swapDiv);
      }

      if (!document.getElementById('editLoadModal')) {
        const editDiv = document.createElement('div');
        editDiv.className = 'modal-overlay';
        editDiv.id = 'editLoadModal';
        editDiv.setAttribute('onclick', 'if(event.target === this) closeEditLoadModal()');
        editDiv.innerHTML = `
<div class="modal-card" style="max-width:340px;">
<div style="display:flex; justify-content:space-between; align-items:center;">
<div>
<strong style="font-size:13px; color:#fff;" id="editLoadModalTitle">✎ Edit Target Weight & Reps</strong>
<div style="font-size:11px; color:var(--text-muted);" id="editLoadModalSub">Update prescribed load</div>
</div>
<span style="cursor:pointer; color:var(--text-muted); font-size:16px; padding:2px 6px;" onclick="closeEditLoadModal()">✕</span>
</div>
<div id="editLoadExName" style="font-size:13px; font-weight:700; color:#fff; margin-top:8px; margin-bottom:10px; padding:6px 8px; background:rgba(255,255,255,0.04); border-radius:6px; border-left:3px solid var(--primary);"></div>
<div style="display:flex; flex-direction:column; gap:8px;">
<div>
<label style="font-size:11px; color:var(--cyan); display:block; margin-bottom:2px; font-weight:700;">Target Weight (kg or text, e.g. 70, Body, 24kg):</label>
<input type="text" id="editLoadWeight" placeholder="70" style="width:100%; background:var(--surface-elevated); border:1px solid var(--border); color:#fff; font-size:14px; font-weight:700; padding:6px 8px; border-radius:6px; outline:none; box-sizing:border-box;">
</div>
<div>
<label style="font-size:11px; color:var(--lime); display:block; margin-bottom:2px; font-weight:700;">Target Reps per Set:</label>
<input type="text" id="editLoadReps" placeholder="8" style="width:100%; background:var(--surface-elevated); border:1px solid var(--border); color:#fff; font-size:14px; font-weight:700; padding:6px 8px; border-radius:6px; outline:none; box-sizing:border-box;">
</div>
<div style="display:flex; gap:6px; margin-top:4px;">
<button type="button" class="btn-action-ghost" style="flex:1; margin:0;" onclick="closeEditLoadModal()">Cancel</button>
<button type="button" class="btn-action-primary" style="flex:2; margin:0;" onclick="saveEditLoadModal()">✓ Save Prescribed Load</button>
</div>
</div>
</div>
        `;
        document.body.appendChild(editDiv);
      }
    }

    function openSwapModal(mode, optId, exIdx) {
      ensureWorkoutModalsInDom();
      swapModalMode = mode || 'swap';
      
      let origExId = null;
      let origExName = '';
      if (swapModalMode === 'today' && optId !== undefined && optId !== null && exIdx !== undefined && exIdx !== null) {
        const swaps = getTodayExerciseSwaps();
        const opt = todayWorkoutOptions.find(o => o.id === optId);
        const arch = dailyArchetypes[optId];
        if (opt) {
          const rotatedInfo = (typeof getRotatedExercisesForOption === 'function') ? getRotatedExercisesForOption(opt) : { exerciseIds: opt.exerciseIds };
          const activeIds = rotatedInfo.exerciseIds || opt.exerciseIds;
          origExId = swaps[`${optId}_${exIdx}`] || activeIds[exIdx];
        } else if (arch && arch.exercises) {
          origExId = swaps[`${optId}_${exIdx}`] || arch.exercises[exIdx]?.id;
        }
      } else {
        const cur = activeWorkoutPlan[exIdx !== undefined ? exIdx : currentExIdx];
        if (cur) origExId = cur.id;
      }

      if (origExId) {
        const found = getAllExercises().find(e => e.id === origExId);
        origExName = found ? found.name : origExId;
      }

      swapContext = {
        mode: swapModalMode,
        optId: optId !== undefined ? optId : null,
        exIdx: exIdx !== undefined ? exIdx : currentExIdx,
        origExId: origExId
      };

      const modal = document.getElementById('swapExerciseModal');
      if (modal) {
        modal.classList.add('open');
        const titleEl = document.getElementById('swapModalTitle');
        if (titleEl) {
          if (swapContext.mode === 'today') titleEl.innerText = '⇄ Swap Exercise for Today';
          else if (swapContext.mode === 'swap') titleEl.innerText = '⇄ Swap Exercise';
          else titleEl.innerText = '+ Add Exercise';
        }

        const rememberCb = document.getElementById('rememberSwapCheckbox');
        if (rememberCb) {
          const permSwaps = getPermanentSwaps();
          rememberCb.checked = !!(origExId && permSwaps[origExId]);
        }

        const hideBtn = document.getElementById('hideExerciseBtn');
        if (hideBtn) {
          if (origExName) {
            hideBtn.innerText = `🚫 Don't recommend ${origExName}`;
            hideBtn.style.display = 'inline-block';
          } else {
            hideBtn.innerText = `🚫 Don't recommend current`;
          }
        }

        const hiddenBar = document.getElementById('hiddenExercisesBar');
        if (hiddenBar) {
          const hidden = getHiddenExercises();
          if (hidden.length > 0) {
            const hiddenNames = hidden.map(hId => {
              const ex = getAllExercises().find(e => e.id === hId);
              return escapeHtml(ex ? ex.name : hId);
            }).join(', ');
            hiddenBar.innerHTML = `Hidden (${hidden.length}): ${hiddenNames} • <a href="javascript:void(0)" onclick="unhideAllExercises()" style="color:var(--primary); text-decoration:underline;">Reset hidden</a>`;
          } else {
            hiddenBar.innerHTML = '';
          }
        }

        const search = document.getElementById('swapSearchInput');
        if (search) { search.value = ''; setTimeout(() => search.focus(), 50); }
        renderSwapOptions();
      }
      beep(700, 0.05);
    }

    function closeSwapModal() {
      const modal = document.getElementById('swapExerciseModal');
      if (modal) modal.classList.remove('open');
      beep(600, 0.04);
    }

    function updateCustomSwapRationalePreview() {
      const searchEl = document.getElementById('swapSearchInput');
      const query = (searchEl ? searchEl.value : '').trim();
      const familyEl = document.getElementById('customSwapFamily');
      const family = familyEl ? familyEl.value : 'horizontal_push';
      const previewEl = document.getElementById('customSwapRationalePreview');
      if (previewEl) {
        previewEl.innerText = generateAutoRationale(query || 'Custom Exercise', family);
      }
    }

    function createAndSwapCustomExercise() {
      const searchEl = document.getElementById('swapSearchInput');
      const query = (searchEl ? searchEl.value : '').trim();
      if (!query) {
        showToast('Please type an exercise name');
        return;
      }
      const familyEl = document.getElementById('customSwapFamily');
      const family = familyEl ? familyEl.value : 'horizontal_push';

      const weightEl = document.getElementById('customSwapWeight');
      const rawWeight = weightEl ? weightEl.value.trim() : 'Body';
      const weight = (typeof _parseNumericWeightOrBody === 'function')
        ? _parseNumericWeightOrBody(rawWeight)
        : ((!isNaN(parseFloat(rawWeight)) && isFinite(rawWeight)) ? parseFloat(rawWeight) : (rawWeight || 'Body'));

      const repsEl = document.getElementById('customSwapReps');
      const rawReps = repsEl ? repsEl.value.trim() : '12';
      const parsedNumReps = parseInt(rawReps, 10);
      const reps = (!isNaN(parsedNumReps) && String(parsedNumReps) === rawReps) ? parsedNumReps : rawReps;

      const restEl = document.getElementById('customSwapRest');
      const rest = restEl ? restEl.value : '60s';

      const customId = `custom_${Date.now()}`;
      const cue = generateAutoCue(query, family);
      const rationale = generateAutoRationale(query, family);

      const customEx = createCustomExerciseObj(customId, query, family, weight, reps, rest, cue, rationale);
      saveCustomExercise(customEx);
      selectSwapExercise(customId);
    }

    function hideCurrentExerciseFromModal() {
      const origExId = swapContext.origExId;
      if (!origExId) {
        showToast('No exercise selected to hide');
        return;
      }
      addHiddenExercise(origExId);
      const found = getAllExercises().find(e => e.id === origExId);
      const exName = found ? found.name : origExId;
      showToast(`Hidden "${exName}" from recommendations`);

      const hiddenBar = document.getElementById('hiddenExercisesBar');
      if (hiddenBar) {
        const hidden = getHiddenExercises();
        const hiddenNames = hidden.map(hId => {
          const ex = getAllExercises().find(e => e.id === hId);
          return escapeHtml(ex ? ex.name : hId);
        }).join(', ');
        hiddenBar.innerHTML = `Hidden (${hidden.length}): ${hiddenNames} • <a href="javascript:void(0)" onclick="unhideAllExercises()" style="color:var(--primary); text-decoration:underline;">Reset hidden</a>`;
      }

      // Try auto-swapping to a non-hidden exercise of same family if in swap/today mode
      const all = getAllExercises();
      const currentFam = found ? found.family : null;
      const hidden = getHiddenExercises();
      const replacement = all.find(e => e.family === currentFam && !hidden.includes(e.id) && e.id !== origExId);

      if (replacement) {
        selectSwapExercise(replacement.id);
      } else {
        renderSwapOptions();
      }
    }

    function renderSwapOptions() {
      ensureWorkoutModalsInDom();
      const container = document.getElementById('swapOptionsList');
      if (!container) return;
      const searchEl = document.getElementById('swapSearchInput');
      const query = (searchEl ? searchEl.value : '').toLowerCase().trim();

      let currentFamily = '';
      if (swapContext.mode === 'today' && swapContext.optId !== null && swapContext.exIdx !== null) {
        const swaps = getTodayExerciseSwaps();
        const opt = todayWorkoutOptions.find(o => o.id === swapContext.optId);
        const arch = dailyArchetypes[swapContext.optId];
        let exId = null;
        if (opt) {
          const rotatedInfo = (typeof getRotatedExercisesForOption === 'function') ? getRotatedExercisesForOption(opt) : { exerciseIds: opt.exerciseIds };
          const activeIds = rotatedInfo.exerciseIds || opt.exerciseIds;
          exId = swaps[`${swapContext.optId}_${swapContext.exIdx}`] || activeIds[swapContext.exIdx];
        } else if (arch && arch.exercises) {
          exId = swaps[`${swapContext.optId}_${swapContext.exIdx}`] || arch.exercises[swapContext.exIdx]?.id;
        }
        if (exId) {
          const matchEx = getAllExercises().find(e => e.id === exId);
          if (matchEx) currentFamily = matchEx.family || '';
        }
      } else {
        const currentEx = activeWorkoutPlan[swapContext.exIdx !== undefined ? swapContext.exIdx : currentExIdx] || {};
        currentFamily = currentEx.family || '';
      }

      const all = getAllExercises();
      let matches = all.filter(e => {
        if (!query) return true;
        return (e.name && e.name.toLowerCase().includes(query)) ||
               (e.family && e.family.toLowerCase().includes(query)) ||
               (e.id && e.id.toLowerCase().includes(query));
      });

      // Same pattern first
      matches.sort((a, b) => {
        const aSame = (currentFamily && a.family === currentFamily) ? 1 : 0;
        const bSame = (currentFamily && b.family === currentFamily) ? 1 : 0;
        return bSame - aSame;
      });

      let itemsHtml = '';
      if (matches.length === 0) {
        itemsHtml = '<div style="padding:15px; text-align:center; color:var(--text-muted); font-size:12px;">No matching exercises found.</div>';
      } else {
        itemsHtml = matches.map(ex => {
          const isSamePattern = currentFamily && ex.family === currentFamily;
          const rx = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad(ex.id, ex) : { weight: (typeof ex.getBaseWeight === 'function' ? ex.getBaseWeight() : 'Body'), reps: (typeof ex.getBaseReps === 'function' ? ex.getBaseReps() : 8) };
          const targetW = rx.weight;
          const targetR = rx.reps;
          const wStr = typeof targetW === 'number' ? `${targetW}kg` : targetW;

          return `
<div style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; background:var(--surface-card, #14161e); border:1px solid rgba(255,255,255,0.06); border-radius:8px; gap:8px;">
<div style="flex:1; min-width:0;">
<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
<span style="font-size:12.5px; font-weight:700; color:#fff;">${escapeHtml(ex.name)}</span>
                  ${isSamePattern ? '<span style="background:rgba(0,240,255,0.14); border:1px solid rgba(0,240,255,0.3); color:var(--primary); font-size:9.5px; font-weight:800; padding:1px 5px; border-radius:4px; letter-spacing:0.04em;">SAME PATTERN</span>' : ''}
</div>
<div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
                  ${Number(ex.setsCount) || 3} sets × ${escapeHtml(targetR)} reps @ ${escapeHtml(wStr)} • Rest: ${escapeHtml(ex.rest || '60s')}
</div>
</div>
<button type="button" class="btn-action-primary" style="height:32px; font-size:11px; font-weight:700; padding:0 12px; white-space:nowrap;" data-ex-id="${escapeHtml(ex.id)}" onclick="selectSwapExercise(this.dataset.exId)">
                ${swapContext.mode === 'add' ? 'Add +' : 'Swap ⇄'}
</button>
</div>
          `;
        }).join('');
      }

      // Check if query is non-empty and does not match any existing exercise name
      const hasExactMatch = all.some(e => e.name && e.name.toLowerCase() === query);
      let createCardHtml = '';
      if (query && !hasExactMatch) {
        const rawSearchInput = document.getElementById('swapSearchInput');
        const rawQueryText = rawSearchInput ? rawSearchInput.value.trim() : query;
        const isQueryNonBarbell = /\b(dumbbell|db|kettlebell|kb|bodyweight|band)\b/i.test(rawQueryText);
        const isQueryBarbell = /\b(barbell|bb)\b/i.test(rawQueryText) && !isQueryNonBarbell;
        const isQueryVerticalPush = /\b(overhead|ohp|military|shoulder\s*press|push\s*press|z-?press|arnold\s*press|strict\s*press)\b/i.test(rawQueryText);
        const defaultFam = isQueryVerticalPush ? 'vertical_push' : (currentFamily || 'horizontal_push');
        const defaultWeight = isQueryBarbell ? (isQueryVerticalPush ? '40' : '20') : 'Body';
        const defaultRest = isQueryBarbell ? '90s' : '60s';
        const initialRationale = generateAutoRationale(rawQueryText, defaultFam);

        createCardHtml = `
<div style="margin-top:10px; padding:12px; background:rgba(0,240,255,0.04); border:1px dashed rgba(0,240,255,0.35); border-radius:8px;">
<div style="font-size:12px; font-weight:800; color:var(--primary); margin-bottom:8px;">
              + Create & Swap "${escapeHtml(rawQueryText)}"
</div>
<div style="display:flex; flex-direction:column; gap:8px;">
<div>
<label style="font-size:10.5px; color:var(--text-muted); display:block; margin-bottom:2px;">Movement Family:</label>
<select id="customSwapFamily" onchange="updateCustomSwapRationalePreview()" style="width:100%; background:var(--surface-elevated); border:1px solid var(--border); color:#fff; font-size:11.5px; padding:5px 8px; border-radius:6px; outline:none; box-sizing:border-box;">
<option value="horizontal_push" ${defaultFam === 'horizontal_push' ? 'selected' : ''}>Horizontal Push (Chest/Triceps)</option>
<option value="hip_hinge" ${defaultFam === 'hip_hinge' ? 'selected' : ''}>Hip Hinge (Posterior Chain)</option>
<option value="squat" ${defaultFam === 'squat' ? 'selected' : ''}>Knee Dominant / Squat</option>
<option value="pull" ${defaultFam === 'pull' ? 'selected' : ''}>Horizontal Pull (Back/Lats)</option>
<option value="vertical_push" ${defaultFam === 'vertical_push' ? 'selected' : ''}>Vertical Push (Delts/Core)</option>
<option value="cardio" ${defaultFam === 'cardio' ? 'selected' : ''}>Cardio / Conditioning</option>
<option value="core_carry" ${defaultFam === 'core_carry' ? 'selected' : ''}>Core / Loaded Carry</option>
<option value="functional" ${defaultFam === 'functional' ? 'selected' : ''}>Functional / Multi-Planar</option>
</select>
</div>
<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px;">
<div>
<label style="font-size:10px; color:var(--text-muted); display:block; margin-bottom:2px;">Weight:</label>
<input id="customSwapWeight" type="text" value="${escapeHtml(defaultWeight)}" style="width:100%; background:var(--surface-elevated); border:1px solid var(--border); color:#fff; font-size:11.5px; padding:4px 6px; border-radius:6px; outline:none; box-sizing:border-box;">
</div>
<div>
<label style="font-size:10px; color:var(--text-muted); display:block; margin-bottom:2px;">Reps:</label>
<input id="customSwapReps" type="number" value="12" style="width:100%; background:var(--surface-elevated); border:1px solid var(--border); color:#fff; font-size:11.5px; padding:4px 6px; border-radius:6px; outline:none; box-sizing:border-box;">
</div>
<div>
<label style="font-size:10px; color:var(--text-muted); display:block; margin-bottom:2px;">Rest:</label>
<select id="customSwapRest" style="width:100%; background:var(--surface-elevated); border:1px solid var(--border); color:#fff; font-size:11.5px; padding:4px 4px; border-radius:6px; outline:none; box-sizing:border-box;">
<option value="45s" ${defaultRest === '45s' ? 'selected' : ''}>45s</option>
<option value="60s" ${defaultRest === '60s' ? 'selected' : ''}>60s</option>
<option value="75s" ${defaultRest === '75s' ? 'selected' : ''}>75s</option>
<option value="90s" ${defaultRest === '90s' ? 'selected' : ''}>90s</option>
</select>
</div>
</div>
<div id="customSwapRationalePreview" style="font-size:10.5px; color:#cbd5e1; font-style:italic; padding:6px; background:rgba(255,255,255,0.03); border-radius:6px; line-height:1.35;">
                ${escapeHtml(initialRationale)}
</div>
<button type="button" class="btn-action-primary" style="height:32px; font-size:11.5px; font-weight:800; margin-top:2px;" onclick="createAndSwapCustomExercise()">
                ${swapContext.mode === 'add' ? 'Create & Add +' : 'Create & Swap ⇄'}
</button>
</div>
</div>
        `;
      }

      container.innerHTML = itemsHtml + createCardHtml;
    }

    function selectSwapExercise(exId) {
      const ex = getAllExercises().find(e => e.id === exId) || { id: exId, name: exId, family: "functional", setsCount: 3, rest: "60s" };
      const rx = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad(exId, ex) : { weight: (typeof ex.getBaseWeight === 'function' ? ex.getBaseWeight() : 'Body'), reps: (typeof ex.getBaseReps === 'function' ? ex.getBaseReps() : 8) };
      const targetW = rx.weight;
      const targetR = rx.reps;

      // Handle rememberSwapCheckbox permanent swap preference
      const rememberCb = document.getElementById('rememberSwapCheckbox');
      const origExId = swapContext.origExId;
      if (origExId) {
        if (rememberCb && rememberCb.checked) {
          savePermanentSwap(origExId, exId);
        } else {
          const permSwaps = getPermanentSwaps();
          if (permSwaps[origExId]) {
            removePermanentSwap(origExId);
          }
        }
      }

      const newExItem = {
        ...ex,
        id: ex.id,
        name: ex.name,
        family: ex.family,
        targetWeight: targetW,
        targetReps: targetR,
        setsCount: ex.setsCount || 3,
        rest: ex.rest || "75s",
        cue: ex.cue || "",
        rationale: ex.rationale || ""
      };

      if (swapContext.mode === 'today') {
        if (swapContext.optId !== null && swapContext.exIdx !== null) {
          setTodayExerciseSwap(swapContext.optId, swapContext.exIdx, exId);
        }
        closeSwapModal();
        showToast(`Swapped to ${ex.name} for Today!`);
        renderTodayTrainingRecommendations();
        beep(750, 0.08);
      } else if (swapContext.mode === 'swap') {
        activeWorkoutPlan[swapContext.exIdx !== undefined ? swapContext.exIdx : currentExIdx] = newExItem;
        closeSwapModal();
        showToast(`Swapped to ${ex.name}`);
        renderCurrentExercise();
        saveActiveSessionToLocalStorage();
        beep(750, 0.08);
      } else {
        activeWorkoutPlan.push(newExItem);
        closeSwapModal();
        showToast(`Added ${ex.name} to routine`);
        renderCurrentExercise();
        saveActiveSessionToLocalStorage();
        beep(750, 0.08);
      }
    }

    function addCustomExerciseMidWorkout() {
      const nameInput = document.getElementById('customExName');
      const setsInput = document.getElementById('customExSets');
      const repsInput = document.getElementById('customExReps');
      const weightInput = document.getElementById('customExWeight');

      const name = nameInput ? nameInput.value.trim() : '';
      if (!name) {
        showToast('Please enter an exercise name');
        return;
      }
      const sets = setsInput ? parseInt(setsInput.value, 10) || 3 : 3;
      const reps = repsInput ? (parseInt(repsInput.value, 10) || repsInput.value || 8) : 8;
      const weightRaw = weightInput ? weightInput.value.trim() : 'Body';
      const weight = (typeof _parseNumericWeightOrBody === 'function')
        ? _parseNumericWeightOrBody(weightRaw)
        : ((!isNaN(parseFloat(weightRaw)) && isFinite(weightRaw)) ? parseFloat(weightRaw) : (weightRaw || 'Body'));

      const customId = `custom_${Date.now()}`;
      const newExItem = (typeof createCustomExerciseObj === 'function')
        ? { ...createCustomExerciseObj(customId, name, 'functional', weight, reps, '60s', '', ''), setsCount: sets }
        : {
            id: customId,
            name: name,
            family: "functional",
            targetWeight: weight,
            targetReps: reps,
            setsCount: sets,
            rest: "60s",
            cue: "Focus on strict form and controlled cadence.",
            rationale: "Custom athlete entry added mid-workout."
          };
      if (typeof saveCustomExercise === 'function') {
        saveCustomExercise(newExItem);
      }

      if (typeof swapModalMode !== 'undefined' && swapModalMode === 'swap' && activeWorkoutPlan[currentExIdx]) {
        activeWorkoutPlan[currentExIdx] = newExItem;
        showToast(`Swapped to ${name}`);
      } else {
        activeWorkoutPlan.push(newExItem);
        showToast(`Added ${name} to session`);
      }

      if (nameInput) nameInput.value = '';
      closeSwapModal();
      renderCurrentExercise();
      saveActiveSessionToLocalStorage();
      beep(750, 0.08);
    }

    function openEditLoadModal(exId, optId, exIdx) {
      ensureWorkoutModalsInDom();
      editLoadContext = {
        exId: exId,
        optId: optId || null,
        exIdx: exIdx !== undefined ? exIdx : currentExIdx
      };

      const modal = document.getElementById('editLoadModal');
      if (!modal) return;

      const ex = getAllExercises().find(e => e.id === exId) || { id: exId, name: exId };
      const rx = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad(exId, ex) : { weight: 70, reps: 8 };

      const nameEl = document.getElementById('editLoadExName');
      if (nameEl) nameEl.innerText = `${ex.name}`;

      const titleEl = document.getElementById('editLoadModalTitle');
      if (titleEl) titleEl.innerText = `Edit Prescribed Load: ${ex.name}`;

      const subEl = document.getElementById('editLoadModalSub');
      if (subEl) subEl.innerText = `Update load for ${ex.name}`;

      const weightIn = document.getElementById('editLoadWeight') || document.getElementById('editLoadWeightInput');
      const repsIn = document.getElementById('editLoadReps') || document.getElementById('editLoadRepsInput');

      if (weightIn) weightIn.value = (rx.weight !== undefined && rx.weight !== null) ? rx.weight : 70;
      if (repsIn) repsIn.value = rx.reps || 8;

      modal.classList.add('open');
      if (weightIn) setTimeout(() => weightIn.focus(), 50);
      beep(700, 0.05);
    }

    function openEditLoadModalForActive() {
      if (activeWorkoutPlan.length === 0 || !activeWorkoutPlan[currentExIdx]) return;
      const ex = activeWorkoutPlan[currentExIdx];
      openEditLoadModal(ex.id, null, currentExIdx);
    }

    function closeEditLoadModal() {
      const modal = document.getElementById('editLoadModal');
      if (modal) modal.classList.remove('open');
      beep(600, 0.04);
    }

    function saveEditLoadModal() {
      const exId = editLoadContext.exId || (activeWorkoutPlan[currentExIdx] ? activeWorkoutPlan[currentExIdx].id : null);
      if (!exId) {
        closeEditLoadModal();
        return;
      }
      const ex = getAllExercises().find(e => e.id === exId) || { id: exId, name: exId };

      const weightIn = document.getElementById('editLoadWeight') || document.getElementById('editLoadWeightInput');
      const repsIn = document.getElementById('editLoadReps') || document.getElementById('editLoadRepsInput');

      const rawWeight = weightIn ? weightIn.value.trim() : '';
      const targetWeight = (typeof _parseNumericWeightOrBody === 'function')
        ? _parseNumericWeightOrBody(rawWeight)
        : ((!isNaN(parseFloat(rawWeight)) && isFinite(rawWeight)) ? parseFloat(rawWeight) : (rawWeight || 'Body'));

      const rawReps = repsIn ? repsIn.value.trim() : '8';
      const parsedNumReps = parseInt(rawReps, 10);
      const targetReps = (!isNaN(parsedNumReps) && String(parsedNumReps) === rawReps) ? parsedNumReps : rawReps;

      // 1. Persist to localStorage 'pulse_strength_prescriptions'
      const nowIso = new Date().toISOString();
      try {
        let rxMap = {};
        const raw = localStorage.getItem('pulse_strength_prescriptions');
        if (raw) rxMap = JSON.parse(raw) || {};
        if (!rxMap[exId]) rxMap[exId] = {};
        rxMap[exId].weight = targetWeight;
        rxMap[exId].reps = targetReps;
        rxMap[exId].updated_at = nowIso;
        rxMap[exId].last_updated = nowIso;
        localStorage.setItem('pulse_strength_prescriptions', JSON.stringify(rxMap));
      } catch(e) {
        console.warn('Could not persist prescription override:', e);
      }

      // 2. Persist to window.BAKED_LIVE_STATE.strength_prescriptions
      window.BAKED_LIVE_STATE = window.BAKED_LIVE_STATE || {};
      window.BAKED_LIVE_STATE.strength_prescriptions = window.BAKED_LIVE_STATE.strength_prescriptions || {};
      window.BAKED_LIVE_STATE.strength_prescriptions[exId] = window.BAKED_LIVE_STATE.strength_prescriptions[exId] || {};
      window.BAKED_LIVE_STATE.strength_prescriptions[exId].weight = targetWeight;
      window.BAKED_LIVE_STATE.strength_prescriptions[exId].reps = targetReps;
      window.BAKED_LIVE_STATE.strength_prescriptions[exId].updated_at = nowIso;
      window.BAKED_LIVE_STATE.strength_prescriptions[exId].last_updated = nowIso;

      // 3. Update active workout plan if editing active exercise
      if (activeWorkoutPlan && activeWorkoutPlan[currentExIdx] && activeWorkoutPlan[currentExIdx].id === exId) {
        activeWorkoutPlan[currentExIdx].targetWeight = targetWeight;
        activeWorkoutPlan[currentExIdx].targetReps = targetReps;
        saveActiveSessionToLocalStorage();
        renderCurrentExercise();
      }

      // 3b. Persist updated weight/reps on saved custom exercise if applicable
      if (typeof getCustomExercises === 'function' && typeof saveCustomExercise === 'function') {
        const customMatch = getCustomExercises().find(e => e.id === exId);
        if (customMatch) {
          saveCustomExercise({ ...customMatch, targetWeight, targetReps });
        }
      }

      // 4. Fire POST to /api/prescription/override via pulseApiFetch + offline queue
      const apiBase = (typeof API_BASE !== 'undefined' ? API_BASE : '');
      const rxPayload = { exercise_id: exId, weight: targetWeight, reps: targetReps };
      (async () => {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite(`${apiBase}/api/prescription/override`, rxPayload, 'POST');
          return;
        }
        try {
          const res = await (typeof pulseApiFetch === 'function' ? pulseApiFetch : fetch)(`${apiBase}/api/prescription/override`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(rxPayload),
            timeoutMs: 4000
          });
          if (!res || !res.ok) {
            const shouldQueue = (typeof _shouldQueueOfflineResponse === 'function')
              ? _shouldQueueOfflineResponse(res)
              : (!res || res.status >= 500 || res.status === 0);
            if (shouldQueue && typeof enqueueOfflineWrite === 'function') {
              enqueueOfflineWrite(`${apiBase}/api/prescription/override`, rxPayload, 'POST');
            }
          }
        } catch(e) {
          if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite(`${apiBase}/api/prescription/override`, rxPayload, 'POST');
        }
      })();

      closeEditLoadModal();
      renderTodayTrainingRecommendations();
      renderCurrentExercise();
      const wDisplay = typeof targetWeight === 'number' ? `${targetWeight}kg` : targetWeight;
      showToast(`✓ Updated ${ex.name}: ${wDisplay} × ${targetReps}`);
      beep(880, 0.1);
    }


    function prevExercise() {
      if (_guardOvertimeLocked('prev')) return;
      if (currentExIdx > 0) {
        currentExIdx--;
        renderCurrentExercise();
        saveActiveSessionToLocalStorage();
        beep(500, 0.05);
      }
    }

    function nextExercise() {
      if (_guardOvertimeLocked('next')) return;
      if (currentExIdx < activeWorkoutPlan.length - 1) {
        currentExIdx++;
        renderCurrentExercise();
        saveActiveSessionToLocalStorage();
        beep(500, 0.05);
      }
    }

    function handleExerciseBoxSwipeDelta(dx, dy) {
      if (_guardOvertimeLocked('swipe')) return false;
      if (Math.abs(dx) < 55 || Math.abs(dx) <= Math.abs(dy) * 1.4) return false;
      if (dx < 0) {
        nextExercise();
        return true;
      }
      prevExercise();
      return true;
    }
    if (typeof window !== 'undefined') window.handleExerciseBoxSwipeDelta = handleExerciseBoxSwipeDelta;

    (function _bindExerciseBoxSwipe() {
      if (typeof document === 'undefined' || typeof window === 'undefined' || window._pulseSwipeBound) return;
      window._pulseSwipeBound = true;
      let startX = null;
      let startY = null;
      let ignoreTouch = false;
      document.addEventListener('touchstart', (ev) => {
        try {
          const t = ev.touches && ev.touches[0];
          const box = ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('.exercise-box') : null;
          if (!t || !box) { startX = null; return; }
          const tag = ev.target && ev.target.tagName ? String(ev.target.tagName).toUpperCase() : '';
          ignoreTouch = (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT');
          startX = t.clientX;
          startY = t.clientY;
        } catch (e) { startX = null; }
      }, { passive: true });
      document.addEventListener('touchend', (ev) => {
        try {
          if (startX === null || ignoreTouch) { startX = null; return; }
          const t = ev.changedTouches && ev.changedTouches[0];
          if (!t) { startX = null; return; }
          const dx = t.clientX - startX;
          const dy = t.clientY - startY;
          startX = null;
          startY = null;
          handleExerciseBoxSwipeDelta(dx, dy);
        } catch (e) { startX = null; }
      }, { passive: true });
    })();

    function calcE1RM(w, r) {
      if (isNaN(w) || isNaN(r) || r <= 0) return 0;
      return Math.round(w * (1 + (r / 30)) * 10) / 10;
    }


    function _coerceSetWeightNumber(rawVal) {
      if (typeof rawVal === 'number' && Number.isFinite(rawVal)) return rawVal;
      const cleaned = String(rawVal ?? '')
        .toLowerCase()
        .replace(/^2\s*[×x]\s*/i, '')
        .replace(/body(?:weight)?|bw/g, '0')
        .replace(/kg/g, '')
        .trim();
      const num = parseFloat(cleaned);
      return Number.isFinite(num) ? num : NaN;
    }

    function logSet(btn, setNum, exId, targetW, targetR) {
      const row = btn.closest('.set-log-row');
      const activeExObj = (typeof activeWorkoutPlan !== 'undefined' && Array.isArray(activeWorkoutPlan) && activeWorkoutPlan[currentExIdx])
        || (typeof getAllExercises === 'function' ? getAllExercises().find(e => e.id === exId) : null);

      const parsedTargetW = _coerceSetWeightNumber(targetW);
      const numTargetW = (!isNaN(parsedTargetW) && parsedTargetW >= 0) ? parsedTargetW : 0;

      const rawW = document.getElementById(`wIn_${currentExIdx}_${setNum}`).value;
      const parsedW = _coerceSetWeightNumber(rawW);
      const loggedW = (!isNaN(parsedW) && parsedW >= 0) ? parsedW : numTargetW;

      const rawR = document.getElementById(`rIn_${currentExIdx}_${setNum}`).value;
      const parsedR = parseInt(rawR, 10);
      const loggedR = (!isNaN(parsedR) && parsedR >= 0) ? parsedR : (typeof targetR === 'number' ? targetR : 10);

      btn.classList.add('done');
      btn.innerText = 'Logged';

      const isBodyweight = (loggedW <= 0);
      if (!isBodyweight && loggedW > 0 && activeExObj && (!numTargetW || numTargetW <= 0 || /^(body|bw)/i.test(String(activeExObj.targetWeight || '')))) {
        activeExObj.targetWeight = loggedW;
        if (typeof getCustomExercises === 'function' && typeof saveCustomExercise === 'function') {
          const customMatch = getCustomExercises().find(e => e.id === exId);
          if (customMatch) {
            saveCustomExercise({ ...customMatch, targetWeight: loggedW });
          }
        }
      }
      const belowWarmupThreshold = (numTargetW > 0) && !isBodyweight && (loggedW > 0) && (loggedW < 0.75 * numTargetW);
      const priorSameWeightKeys = [];
      if (belowWarmupThreshold && typeof sessionLoggedSets === 'object' && sessionLoggedSets) {
        Object.keys(sessionLoggedSets).forEach((k) => {
          const prev = sessionLoggedSets[k];
          if (!prev || !prev.logged || prev.explicit_warmup || prev.exercise_id !== exId || Number(prev.set_num) === Number(setNum)) return;
          const prevW = _coerceSetWeightNumber(prev.weight);
          if (!isNaN(prevW) && Math.abs(prevW - loggedW) <= 0.5) {
            priorSameWeightKeys.push(k);
          }
        });
      }
      const isWarmup = belowWarmupThreshold && priorSameWeightKeys.length === 0;

      const banner = document.getElementById('autoregBanner');
      const tag = document.getElementById('autoregTag');
      const msg = document.getElementById('autoregMessage');
      const metric = document.getElementById('e1rmMetric');
      const transfer = document.getElementById('transferMessage');

      if (isWarmup) {
        const warmupE1RM = calcE1RM(loggedW, loggedR);
        row.classList.remove('missed');
        row.classList.add('logged');
        banner.classList.add('active');
        metric.innerText = `Warmup: ${loggedW}kg × ${loggedR} (e1RM ${warmupE1RM}kg)`;
        tag.innerText = '🔥 WARMUP SET RECORDED';
        tag.style.color = 'var(--amber)';
        msg.innerText = `Warmup logged (${loggedW}kg vs ${numTargetW}kg working target). Excluded from PR ceilings and double-progression.`;
        transfer.innerText = `➔ Tissue Readiness: Progressive ramp prepares joints and CNS for working sets.`;

        sessionLoggedSets[`${exId}_${setNum}`] = {
          exercise_id: exId,
          set_num: setNum,
          weight: loggedW,
          reps: loggedR,
          target_w: numTargetW,
          target_r: targetR,
          logged: true,
          is_warmup: true,
          status: 'warmup',
          e1rm: warmupE1RM,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        saveActiveSessionToLocalStorage();
        Promise.resolve(syncSetToBackend(exId, numTargetW, targetR, loggedW, loggedR)).catch(() => {});
        beep(640, 0.08);
        const totalSetsCount = (activeExObj && activeExObj.setsCount) || 3;
        const nextEx = (typeof activeWorkoutPlan !== 'undefined' && Array.isArray(activeWorkoutPlan)) ? activeWorkoutPlan[currentExIdx + 1] : null;
        const nextCue = setNum >= totalSetsCount ? (nextEx ? `Next: ${nextEx.name}` : 'Finish Session') : `Set ${setNum + 1}`;
        startRestCountdown(Math.min(60, parseRestSeconds(activeExObj && activeExObj.rest)), nextCue);
        return;
      }

      const targetE1RM = isBodyweight ? targetR : calcE1RM(numTargetW, targetR);
      const achievedE1RM = isBodyweight ? loggedR : calcE1RM(loggedW, loggedR);
      const diffR = loggedR - targetR;
      const pctDiff = targetE1RM > 0 ? Math.round(((achievedE1RM - targetE1RM) / targetE1RM) * 100) : 0;

      banner.classList.add('active');
      metric.innerText = isBodyweight
        ? `Output: ${loggedR} reps (${diffR >= 0 ? '+' : ''}${diffR})`
        : `e1RM: ${achievedE1RM}kg (${pctDiff >= 0 ? '+' : ''}${pctDiff}%)`;

      _renderPrBadgeSlot(false);
      let existingRxForPr = {};
      try {
        const rawRxPr = localStorage.getItem('pulse_strength_prescriptions');
        if (rawRxPr) existingRxForPr = (JSON.parse(rawRxPr) || {})[exId] || {};
      } catch (e) {}
      if (!isBodyweight && loggedW > 0 && loggedR > 0 && loggedW <= 500) {
        const sumPr = Number(window.PULSE_ANALYTICS_SUMMARY?.strength_prs?.[exId]?.e1rm) || 0;
        const bakedPr = Number(window.BAKED_LIVE_STATE?.strength_prescriptions?.[exId]?.e1rm) || 0;
        const lastE1rm = Number(existingRxForPr.e1rm || existingRxForPr.last_e1rm || 0) || 0;
        const priorBest = Math.max(sumPr, bakedPr, lastE1rm);
        if (priorBest > 0 && achievedE1RM > priorBest) {
          if (window.PULSE_ANALYTICS_SUMMARY && window.PULSE_ANALYTICS_SUMMARY.strength_prs) {
            window.PULSE_ANALYTICS_SUMMARY.strength_prs[exId] = {
              e1rm: achievedE1RM,
              weight: loggedW,
              reps: loggedR
            };
          }
          _renderPrBadgeSlot(true, achievedE1RM);
        }
      }

      if (belowWarmupThreshold && priorSameWeightKeys.length > 0) {
        priorSameWeightKeys.forEach((k) => {
          const prev = sessionLoggedSets[k];
          if (prev && prev.is_warmup) {
            prev.is_warmup = false;
            const prevR = Number(prev.reps || 0);
            prev.status = (prevR < targetR || prevR === 0) ? 'missed' : 'logged';
          }
        });
      }

      sessionLoggedSets[`${exId}_${setNum}`] = {
        exercise_id: exId,
        set_num: setNum,
        weight: loggedW,
        reps: loggedR,
        target_w: numTargetW,
        target_r: targetR,
        logged: true,
        status: (diffR < 0 || loggedR === 0 ? 'missed' : 'logged'),
        e1rm: achievedE1RM,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      saveActiveSessionToLocalStorage();
      window._pulsePrReqSeq = (window._pulsePrReqSeq || 0) + 1;
      const myReqSeq = window._pulsePrReqSeq;
      const syncOpts = belowWarmupThreshold ? { isWarmup: false } : undefined;
      Promise.resolve(syncSetToBackend(exId, numTargetW, targetR, loggedW, loggedR, syncOpts)).then((res) => {
        if (myReqSeq !== window._pulsePrReqSeq) return;
        if (!res || !res.ok || !res.result) return;
        if (res.result.status === 'warmup') return;
        const activeEx = (typeof activeWorkoutPlan !== 'undefined' && Array.isArray(activeWorkoutPlan))
          ? activeWorkoutPlan[currentExIdx]
          : null;
        if (!activeEx || activeEx.id !== exId) return;
        _renderPrBadgeSlot(Boolean(res.result.is_pr), res.result.e1rm || achievedE1RM);
        try {
          const rawRx = localStorage.getItem('pulse_strength_prescriptions');
          const rxMap = rawRx ? (JSON.parse(rawRx) || {}) : {};
          const mergedRx = {
            ...(rxMap[exId] || {}),
            ...(res.result.prescription || {}),
            e1rm: res.result.e1rm || achievedE1RM,
            last_updated: new Date().toISOString()
          };
          rxMap[exId] = mergedRx;
          localStorage.setItem('pulse_strength_prescriptions', JSON.stringify(rxMap));
          if (!window.BAKED_LIVE_STATE) window.BAKED_LIVE_STATE = {};
          if (!window.BAKED_LIVE_STATE.strength_prescriptions) window.BAKED_LIVE_STATE.strength_prescriptions = {};
          window.BAKED_LIVE_STATE.strength_prescriptions[exId] = mergedRx;
        } catch (e) {}
        if (typeof fetchAnalyticsSummary === 'function') fetchAnalyticsSummary(true);
        if (typeof renderStrengthProgressionChart === 'function') renderStrengthProgressionChart({ force: true });
      }).catch(() => {});

      const isSevereUnderperf = (loggedR === 0) || (diffR <= -3) || (targetR > 0 && loggedR <= Math.floor(targetR * 0.65)) || (pctDiff <= -20);
      const deloadW = (!isBodyweight && isSevereUnderperf)
        ? Math.min(loggedW, Math.max(2.5, Math.round((loggedW * 0.85) / 2.5) * 2.5))
        : loggedW;

      if (diffR < 0 || loggedR === 0) {
        row.classList.remove('logged');
        row.classList.add('missed');
        if (isSevereUnderperf && !isBodyweight) {
          tag.innerText = `📉 AUTOREGULATION: DELOAD TRIGGERED (-15% → ${deloadW}kg)`;
          tag.style.color = 'var(--amber)';
          msg.innerText = `Prescribed ${targetR} reps, managed ${loggedR} (${pctDiff}% e1RM). Deloading -15% to ${deloadW}kg × ${targetR} next session to restore bar speed & clean reps.`;
          transfer.innerText = `➔ Strength Transfer: Submaximal reset restores bar speed and joint stability.`;
          beep(440, 0.2);
          speak(`Set recorded. Severe under-performance detected. Deloading next session to ${deloadW} kilograms.`);
        } else {
          tag.innerText = '📉 AUTOREGULATION: UNDER-PERFORMANCE DETECTED';
          tag.style.color = 'var(--amber)';
          const nextRepTarget = Math.max(1, loggedR + 1);
          msg.innerText = loggedR === 0
            ? `Set failed (0 reps recorded). Autoregulating: Reducing target intensity for subsequent sets.`
            : `Prescribed ${targetR} reps, managed ${loggedR}. Autoregulating: Next session holds weight, bridging to ${nextRepTarget} reps before progression.`;
          transfer.innerText = `➔ Strength Transfer: Correlated assistance volume adjusted down.`;
          beep(440, 0.2);
          speak("Set recorded. Autoregulating volume.");
        }
      } else if (diffR === 0) {
        row.classList.remove('missed');
        row.classList.add('logged');
        tag.innerText = '✓ TARGET HIT CLEANLY';
        tag.style.color = 'var(--lime)';
        if (isBodyweight) {
          msg.innerText = `Target hit cleanly (${loggedR}/${targetR} reps). Double progression advances to +1 rep (${loggedR + 1} reps) next session!`;
        } else {
          const nextW = loggedW + 2.5;
          msg.innerText = `Target hit cleanly (${loggedR}/${targetR} reps). Double progression triggers microload +2.5kg ➔ ${nextW}kg next session!`;
        }
        transfer.innerText = `➔ Strength Transfer: Correlated movement strength sustained and primed.`;
        beep(750, 0.1);
        speak(isBodyweight ? "Target hit cleanly! Advancing to plus one rep." : "Target hit cleanly! Double progression microloaded.");
      } else {
        row.classList.remove('missed');
        row.classList.add('logged');
        tag.innerText = '🔥 TARGET EXCEEDED: OVER-PERFORMANCE';
        tag.style.color = 'var(--cyan)';
        if (isBodyweight) {
          msg.innerText = `Crushed target by +${diffR} reps (${loggedR}/${targetR})! Advancing to +1 rep (${loggedR + 1} reps) next session!`;
        } else {
          const nextW = loggedW + 2.5;
          msg.innerText = `Crushed target by +${diffR} reps (${loggedR}/${targetR})! e1RM jumped to ${achievedE1RM}kg. Next session load microloaded +2.5kg ➔ ${nextW}kg!`;
        }
        if (exId.includes('press') || exId.includes('floor')) {
          transfer.innerText = `➔ Strength Transfer: Floor press power scales your unbroken push-up capacity!`;
        } else if (exId.includes('rdl')) {
          transfer.innerText = `➔ Strength Transfer: RDL strength scales your kettlebell swings power output!`;
        } else {
          transfer.innerText = `➔ Strength Transfer: Correlated movement patterns scaled up (+${pctDiff}%).`;
        }
        beep(920, 0.15);
        speak("Target crushed! Extra reps recorded.");
      }

      const restSecsTarget = parseRestSeconds(activeExObj && activeExObj.rest);
      const totalSetsCount = (activeExObj && activeExObj.setsCount) || 3;
      const nextEx = (typeof activeWorkoutPlan !== 'undefined' && Array.isArray(activeWorkoutPlan)) ? activeWorkoutPlan[currentExIdx + 1] : null;
      let nextCue = setNum >= totalSetsCount ? (nextEx ? `Next: ${nextEx.name}` : 'Finish Session') : `Set ${setNum + 1}`;
      let effectiveRestSecs = restSecsTarget;

      // Station-Smart Superset auto-alternate (if enabled and zero-conflict partner still has sets)
      if (isSupersetModeEnabled() && typeof activeWorkoutPlan !== 'undefined' && Array.isArray(activeWorkoutPlan)) {
        const pIdx = getSupersetPartnerIndex(currentExIdx, activeWorkoutPlan);
        const pEx = pIdx >= 0 ? activeWorkoutPlan[pIdx] : null;
        if (pEx) {
          let pNextSet = 0;
          const pTotal = Number(pEx.setsCount || 3);
          for (let ps = 1; ps <= pTotal; ps++) {
            if (!sessionLoggedSets[`${pEx.id}_${ps}`]?.logged) {
              pNextSet = ps;
              break;
            }
          }
          if (pNextSet > 0) {
            nextCue = `Superset → ${String(pEx.name || '').split('(')[0].trim()} Set ${pNextSet}`;
            effectiveRestSecs = Math.min(restSecsTarget, 45);
            currentExIdx = pIdx;
            renderCurrentExercise();
          }
        }
      }

      startRestCountdown(effectiveRestSecs, nextCue);

      // Persist logged set AND compute next-session prescription
      try {
        let currentRxMap = {};
        try {
          const raw = localStorage.getItem('pulse_strength_prescriptions');
          if (raw) currentRxMap = JSON.parse(raw) || {};
        } catch(e) {}

        if (!window.BAKED_LIVE_STATE) window.BAKED_LIVE_STATE = {};
        if (!window.BAKED_LIVE_STATE.strength_prescriptions) window.BAKED_LIVE_STATE.strength_prescriptions = {};

        const existing = currentRxMap[exId] || window.BAKED_LIVE_STATE.strength_prescriptions[exId] || {};

        let nextW;
        let nextR;
        let nextStatus = existing.status;

        if (isBodyweight) {
          nextW = 'Body';
          const baseR = typeof targetR === 'number' ? targetR : (typeof existing.reps === 'number' ? existing.reps : 10);
          nextR = loggedR + (diffR >= 0 ? 1 : 0);
          if (nextR < baseR && diffR >= 0) nextR = baseR + 1;
          nextStatus = (diffR >= 0) ? 'progressed' : 'holding';
        } else if (isSevereUnderperf) {
          nextW = deloadW;
          nextR = targetR;
          nextStatus = 'deloaded';
        } else if (diffR < 0) {
          nextW = loggedW;
          nextR = targetR;
          nextStatus = 'holding';
        } else {
          const loadInc = (diffR === 0 ? 2.5 : (diffR > 0 ? 2.5 : 0));
          nextW = Math.round((loggedW + loadInc) * 10) / 10;
          nextR = targetR;
          nextStatus = 'progressed';
        }

        const updatedRx = {
          ...existing,
          weight: nextW,
          reps: nextR,
          status: nextStatus,
          last_logged_weight: loggedW,
          last_logged_reps: loggedR,
          last_e1rm: achievedE1RM,
          last_updated: new Date().toISOString()
        };

        currentRxMap[exId] = updatedRx;
        window.BAKED_LIVE_STATE.strength_prescriptions[exId] = updatedRx;
        localStorage.setItem('pulse_strength_prescriptions', JSON.stringify(currentRxMap));
        _renderEffortSelectorRow(activeExObj || { id: exId, setsCount: totalSetsCount });
        _renderExerciseProgressionBadge(activeExObj || { id: exId, targetWeight: numTargetW, targetReps: targetR, setsCount: totalSetsCount });
        if (typeof renderStrengthProgressionChart === 'function') {
          renderStrengthProgressionChart({ force: true });
        }
      } catch(e) {
        console.warn('Could not persist prescription progression:', e);
      }
    }

