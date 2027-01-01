    let garminMfaState = null;

    const PULSE_GARMIN_MATCH_OVERRIDES_KEY = 'pulse_garmin_pulse_match_overrides';

    function _readGarminPulseMatchOverrides() {
      try {
        const raw = localStorage.getItem(PULSE_GARMIN_MATCH_OVERRIDES_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
      } catch (e) {
        return {};
      }
    }

    function _writeGarminPulseMatchOverrides(map) {
      try {
        localStorage.setItem(PULSE_GARMIN_MATCH_OVERRIDES_KEY, JSON.stringify(map || {}));
      } catch (e) {}
    }

    function unlinkGarminPulseMatch(actId) {
      if (actId === undefined || actId === null || String(actId).trim() === '') return;
      const overrides = _readGarminPulseMatchOverrides();
      overrides[String(actId)] = { action: 'unlink', updatedAt: Date.now() };
      _writeGarminPulseMatchOverrides(overrides);
      if (typeof renderHistoryList === 'function') renderHistoryList();
      if (typeof beep === 'function') beep(450, 0.05);
      if (typeof showToast === 'function') showToast('Unlinked Pulse workout from this Garmin recording');
    }

    function linkGarminPulseMatch(actId, sessionKey) {
      if (actId === undefined || actId === null || String(actId).trim() === '' || !sessionKey) return;
      const keyStr = String(sessionKey);
      const actKey = String(actId);
      const overrides = _readGarminPulseMatchOverrides();
      Object.keys(overrides).forEach((k) => {
        const ov = overrides[k];
        if (ov && ov.action === 'link' && String(ov.sessionKey) === keyStr && k !== actKey) {
          delete overrides[k];
        }
      });
      overrides[actKey] = { action: 'link', sessionKey: keyStr, updatedAt: Date.now() };
      _writeGarminPulseMatchOverrides(overrides);
      if (typeof renderHistoryList === 'function') renderHistoryList();
      if (typeof beep === 'function') beep(700, 0.05);
      if (typeof showToast === 'function') showToast('Linked Pulse workout to this Garmin recording');
    }

    function _hasClockComponent(raw) {
      if (!raw || typeof raw !== 'string') return false;
      return /(?:T|\s)\d{1,2}:\d{2}/.test(raw);
    }

    function _toLocalIsoDate(d) {
      if (!(d instanceof Date) || isNaN(d.getTime())) return '';
      if (typeof getLocalDateStr === 'function') return getLocalDateStr(d);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function _extractMatchDateStr(raw, isTodayFlag) {
      if (typeof raw === 'string' && raw.trim()) {
        const trimmed = raw.trim();
        if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
          const parsed = new Date(trimmed);
          if (!isNaN(parsed.getTime())) {
            const localStr = _toLocalIsoDate(parsed);
            if (localStr) return localStr;
          }
        }
        const m = trimmed.match(/\d{4}-\d{2}-\d{2}/);
        if (m) return m[0];
        if (trimmed.toLowerCase().includes('today')) {
          return _toLocalIsoDate(new Date());
        }
      }
      if (isTodayFlag) {
        return _toLocalIsoDate(new Date());
      }
      return '';
    }

    function _extractClockMs(raw) {
      if (!_hasClockComponent(raw)) return 0;
      const s = String(raw).trim();
      const norm = (s.includes(' ') && !s.includes('T')) ? s.replace(' ', 'T') : s;
      const t = new Date(norm).getTime();
      return isNaN(t) ? 0 : t;
    }

    function _extractMatchTokens(str) {
      const stopWords = new Set(['workout', 'session', 'cardio', 'training', 'today', 'rounds', 'option', 'garmin', 'pulse', 'minutes', 'block', 'interval']);
      return String(str || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter((tok) => tok.length >= 4 && !stopWords.has(tok));
    }

    function _collectPulseMatchCandidates() {
      const candidates = [];
      try {
        const condRaw = localStorage.getItem('pulse_conditioning_history');
        if (condRaw) {
          const condHist = JSON.parse(condRaw);
          const condArr = Array.isArray(condHist)
            ? condHist
            : (condHist && typeof condHist === 'object' ? Object.values(condHist) : []);
          condArr.forEach((c) => {
            if (!c || !c.date) return;
            const dateStr = _extractMatchDateStr(c.date, false);
            if (!dateStr) return;
            const endTimeMs = _extractClockMs(c.date);
            const rawDur = c.duration_min ?? c.durationMin ?? (c.totalSeconds ? (c.totalSeconds / 60) : (c.durationSec ? (c.durationSec / 60) : 0));
            const durationMin = Number(rawDur) || 0;
            const startTimeMs = (endTimeMs > 0 && durationMin > 0) ? (endTimeMs - durationMin * 60000) : endTimeMs;
            const fmt = String(c.format || c.mode || 'interval').toLowerCase();
            const exId = String(c.exId || '');
            const labelText = `${exId} ${c.name || ''} ${c.sub_title || ''}`;
            const isKbFlow = fmt === 'kb_flow' || exId.startsWith('kb_flow_') || /kettlebell|\bkb\b|kb_flow|rotational\s*combat/i.test(labelText);
            const isSkipOrJump = fmt === 'skip' || /skip|jump\s*rope|speed\s*rope/i.test(labelText);
            const roundsVal = c.roundsCompleted || c.amrapRounds || c.rounds || 1;
            const isDuplicateCond = candidates.some((prev) =>
              prev._kind === 'conditioning' &&
              prev.dateStr === dateStr &&
              (prev.exId || prev.format) === (exId || fmt) &&
              prev.endTimeMs > 0 && endTimeMs > 0 &&
              Math.abs(prev.endTimeMs - endTimeMs) <= 2 * 60 * 1000
            );
            if (isDuplicateCond) return;
            const title = c.name
              ? `${c.name} (${String(c.format || c.mode || 'interval').toUpperCase()} • ${roundsVal} rds)`
              : (c.sub_title || `Conditioning (${String(c.format || c.mode || 'interval').toUpperCase()} • ${roundsVal} rds)`);
            candidates.push({
              date: c.date,
              dateStr,
              endTimeMs,
              startTimeMs,
              durationMin,
              calories: Number(c.calories || c.estBurn || 0) || 0,
              title,
              preset: 'combat',
              setsLogged: roundsVal,
              conditioningDrill: c,
              _kind: 'conditioning',
              _matchKey: `cond:${exId || fmt}:${String(c.date)}`,
              exId,
              exIds: exId ? [exId] : [],
              format: fmt,
              isKbFlow,
              isSkipOrJump,
              isStrength: false,
              isConditioningOnly: true
            });
          });
        }

        const rawSessions = [];
        const seenSessionKeys = new Set();
        const pushRawSession = (s) => {
          if (!s || !s.date) return;
          const k = String(s.id || s.client_event_id || s.date);
          if (seenSessionKeys.has(k)) return;
          seenSessionKeys.add(k);
          rawSessions.push(s);
        };
        const bakedState = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : null;
        if (bakedState && Array.isArray(bakedState.session_history)) {
          bakedState.session_history.forEach(pushRawSession);
        }
        if (bakedState && bakedState.last_workout_session) {
          pushRawSession(bakedState.last_workout_session);
        }
        const histRaw = localStorage.getItem('pulse_session_history');
        if (histRaw) {
          const history = JSON.parse(histRaw);
          if (Array.isArray(history)) history.forEach(pushRawSession);
        }

        if (rawSessions.length > 0) {
          rawSessions.forEach((s) => {
            if (!s || !s.date) return;
            const dateStr = _extractMatchDateStr(s.date, false);
            if (!dateStr) return;
            const endTimeMs = _extractClockMs(s.date);
            const detailEntries = (s.details && typeof s.details === 'object') ? Object.entries(s.details) : [];
            const exIds = detailEntries
              .filter(([, v]) => v && (v.logged === undefined || v.logged !== false))
              .map(([k, v]) => String((v && v.exercise_id) || String(k || '').replace(/_\d+$/, '') || ''))
              .filter(Boolean);
            const hasCondDrill = Boolean(s.conditioningDrill && typeof s.conditioningDrill === 'object');
            if (exIds.length === 0 && !hasCondDrill && !(Number(s.setsLogged || 0) > 0)) {
              return;
            }
            const hasKbFlowDetail = exIds.some((id) => id.startsWith('kb_flow_')) ||
              detailEntries.some(([, d]) => d && d.format === 'kb_flow') ||
              /kb\s*flow|rotational\s*combat|kettlebell\s*flow/i.test(String(s.title || ''));
            const hasNonCondStrength = exIds.some((id) => id && !id.startsWith('kb_flow_') && !/^(zone2_flush|speed_rope|emom_|amrap_|for_time_)/.test(id));
            const isConditioningOnly = s.preset === 'combat' || String(s.preset || '').startsWith('timer_') || (hasKbFlowDetail && !hasNonCondStrength);

            const collapsesIntoCond = candidates.some((c) => {
              if (c._kind !== 'conditioning' || c.dateStr !== dateStr) return false;
              if (c.endTimeMs > 0 && endTimeMs > 0 && Math.abs(c.endTimeMs - endTimeMs) > 20 * 60 * 1000) return false;
              if (hasNonCondStrength) return false;
              return isConditioningOnly || (c.exId && exIds.includes(c.exId)) || (hasKbFlowDetail && c.isKbFlow);
            });
            if (collapsesIntoCond) return;

            const detailDurSec = detailEntries.reduce((acc, [, d]) => acc + Number((d && d.durationSec) || 0), 0);
            const durationMin = Number(s.durationMin || s.duration_min || 0) || (detailDurSec > 0 ? (detailDurSec / 60) : 0);
            const startTimeMs = (endTimeMs > 0 && durationMin > 0) ? (endTimeMs - durationMin * 60000) : endTimeMs;
            const matchKeyId = String(s.id || s.client_event_id || s.date);
            candidates.push({
              ...s,
              dateStr,
              endTimeMs,
              startTimeMs,
              durationMin,
              calories: Number(s.calories || 0) || 0,
              _kind: 'session',
              _matchKey: `sess:${matchKeyId}`,
              exId: exIds[0] || '',
              exIds,
              isKbFlow: hasKbFlowDetail,
              isSkipOrJump: !hasKbFlowDetail && exIds.some((id) => id.includes('rope') || id.includes('skip')),
              isConditioningOnly,
              isStrength: !isConditioningOnly && !hasKbFlowDetail
            });
          });
        }
      } catch (e) {}
      return candidates;
    }

    function _classifyGarminActivityForPulse(act) {
      if (!act || act.id === undefined || act.id === null) return null;
      const actIdStr = String(act.id);
      if (act.source === 'manual_app_entry' || act.source === 'garmin_via_mnd_bridge' || /^99(0|20)/.test(actIdStr)) {
        return null;
      }
      const actName = String(act.name || '').toLowerCase();
      const actKey = String(act.activity_type_key || '').toLowerCase();
      const actSub = String(act.subTitle || act.sub_title || '').toLowerCase();
      const actNotes = String(act.user_notes || '').toLowerCase();
      if (/\b(walk|walking|run|running|hike|hiking|ruck|rucking)\b/.test(`${actName} ${actKey}`) || actName.includes('daily steps')) {
        return null;
      }

      const actDateStr = _extractMatchDateStr(act.rawDate || act.date, act.isToday);
      const actStartMs = _extractClockMs(act.rawDate || act.date);
      const actDurMin = Number(act.durationMin ?? act.duration_min ?? 0) || 0;
      const actEndMs = (actStartMs > 0 && actDurMin > 0) ? (actStartMs + actDurMin * 60000) : actStartMs;

      const isHiit = actKey.includes('hiit') || /\bhiit\b/.test(actName) || /\bhiit\b/.test(actSub);
      const isNativeStrength = actKey.includes('strength') || actName.includes('strength') || (Array.isArray(act.exercise_sets) && act.exercise_sets.length > 0);
      const isStrength = isNativeStrength || /\bstrength\b/.test(actSub);
      const isJumpRope = actKey === 'jump_rope' || actName.includes('jump_rope') || /jump\s*rope|skipping|\bskip\b/i.test(`${actName} ${actSub} ${actNotes}`);
      const isCardio = actKey.includes('cardio') || actName.includes('cardio') || actSub.includes('cardio') || isHiit || actKey === 'fitness_equipment';

      const subTrim = actSub.trim();
      const nameTrim = actName.trim();
      const isGenericSub = !subTrim ||
        /^(cardio|indoor_cardio|cardio_training|hiit|hiit_training|strength|strength_training|jump_rope|jump rope|fitness_equipment|workout|other)$/i.test(subTrim) ||
        subTrim === nameTrim;
      const hasCustomAnnotation = Boolean(actNotes.trim()) || !isGenericSub;
      const noteText = `${actSub} ${actNotes}`;
      const isWarmupAnnotated = /warm[\s-]*up|mobility|stretch|cool[\s-]*down/i.test(noteText);
      const isBodyCombatAnnotated = /body\s*combat|les\s*mills|warm[\s-]*up\s*tracks?|tracks?\s*[12]\b/i.test(noteText);
      const isKbAnnotated = /kettlebell|\bkb\b|rotational\s*combat|armor\s*chain|viking\s*warrior|dan\s*john|out\s*&?\s*about|tactical\s*upper|gladiator|pyramid/i.test(noteText);

      if (!(isStrength || isCardio || isHiit || isJumpRope || isKbAnnotated || isBodyCombatAnnotated)) {
        return null;
      }

      return {
        act,
        actId: actIdStr,
        actName,
        actKey,
        actSub,
        actNotes,
        actDateStr,
        actStartMs,
        actDurMin,
        actEndMs,
        calories: Number(act.calories || act.workout_calories || 0) || 0,
        isHiit,
        isNativeStrength,
        isStrength,
        isJumpRope,
        isCardio,
        hasCustomAnnotation,
        isWarmupAnnotated,
        isBodyCombatAnnotated,
        isKbAnnotated
      };
    }

    function _scoreGarminPulsePair(info, cand) {
      if (!info || !cand) return { score: -Infinity, endDiffMs: Infinity };
      if (!info.actDateStr || !cand.dateStr || info.actDateStr !== cand.dateStr) {
        return { score: -Infinity, endDiffMs: Infinity };
      }

      if (cand.isKbFlow) {
        if ((info.isWarmupAnnotated || info.isBodyCombatAnnotated || info.isJumpRope) && !info.isKbAnnotated) {
          return { score: -Infinity, endDiffMs: Infinity };
        }
        if (!(info.isHiit || info.isCardio || info.isStrength || info.isKbAnnotated)) {
          return { score: -Infinity, endDiffMs: Infinity };
        }
      } else if (cand.isSkipOrJump) {
        if (info.isStrength && !info.isJumpRope) {
          return { score: -Infinity, endDiffMs: Infinity };
        }
      } else if (cand.isStrength) {
        if (!(info.isStrength || info.isKbAnnotated)) {
          return { score: -Infinity, endDiffMs: Infinity };
        }
        if (!info.isNativeStrength && (info.isWarmupAnnotated || info.isBodyCombatAnnotated || (info.isJumpRope && !info.isStrength && !info.isKbAnnotated))) {
          return { score: -Infinity, endDiffMs: Infinity };
        }
      } else {
        if (info.isStrength && !info.isCardio && !info.isHiit && !info.isBodyCombatAnnotated) {
          return { score: -Infinity, endDiffMs: Infinity };
        }
      }

      if (!info.isNativeStrength && info.hasCustomAnnotation && info.isWarmupAnnotated && !/warm[\s-]*up|mobility|stretch/i.test(String(cand.title || ''))) {
        return { score: -Infinity, endDiffMs: Infinity };
      }

      let endDiffMs = Infinity;
      if (info.actStartMs > 0 && cand.endTimeMs > 0) {
        const intervalGapMs = Math.max(0, Math.max(info.actStartMs, cand.startTimeMs) - Math.min(info.actEndMs, cand.endTimeMs));
        if (intervalGapMs > 2 * 3600 * 1000) {
          return { score: -Infinity, endDiffMs: Infinity };
        }
        endDiffMs = Math.abs(info.actEndMs - cand.endTimeMs);
      }

      if (cand.durationMin >= 15 && info.actDurMin > 0 && (info.actDurMin / cand.durationMin) < 0.5 && (cand.durationMin - info.actDurMin) >= 12 && !info.isKbAnnotated) {
        return { score: -Infinity, endDiffMs: Infinity };
      }

      let score = 0;
      if (cand.isKbFlow) {
        score += info.isKbAnnotated ? 60 : (info.isHiit ? 35 : (info.isStrength ? 20 : 10));
      } else if (cand.isSkipOrJump) {
        score += info.isJumpRope ? 50 : 15;
      } else if (cand.isStrength) {
        score += info.isStrength ? 40 : 25;
      } else {
        score += info.isHiit ? 25 : ((info.isCardio || info.isBodyCombatAnnotated) ? 20 : 10);
      }

      const actTokens = _extractMatchTokens(`${info.actName} ${info.actSub} ${info.actNotes}`);
      const candTokenSet = new Set(_extractMatchTokens(`${cand.title || ''} ${cand.exId || ''}`));
      let overlapScore = 0;
      actTokens.forEach((tok) => {
        if (tok === 'combat' && info.isBodyCombatAnnotated && cand.isKbFlow) return;
        if (candTokenSet.has(tok)) overlapScore += 10;
      });
      score += Math.min(30, overlapScore);

      if (info.actStartMs > 0 && cand.endTimeMs > 0) {
        const endDiffMin = endDiffMs / 60000;
        if (endDiffMin <= 5) score += 50;
        else if (endDiffMin <= 15) score += 35;
        else if (endDiffMin <= 30) score += 20;
        else if (endDiffMin <= 60) score += 8;
        else score -= Math.min(20, (endDiffMin - 60) / 3);

        if (info.actDurMin > 0 && cand.durationMin > 0) {
          const overlapMs = Math.max(0, Math.min(info.actEndMs, cand.endTimeMs) - Math.max(info.actStartMs, cand.startTimeMs));
          const unionMs = Math.max(info.actEndMs, cand.endTimeMs) - Math.min(info.actStartMs, cand.startTimeMs);
          if (unionMs > 0) {
            score += Math.round((overlapMs / unionMs) * 30);
          }
        }
      }

      if (info.actDurMin > 0 && cand.durationMin > 0) {
        const durRatio = Math.min(info.actDurMin, cand.durationMin) / Math.max(info.actDurMin, cand.durationMin);
        const durDiff = Math.abs(info.actDurMin - cand.durationMin);
        score += Math.round(durRatio * 25) - Math.min(20, Math.max(0, durDiff - 5) * 0.8);
      }

      if (info.calories > 0 && cand.calories > 0) {
        const maxCal = Math.max(info.calories, cand.calories);
        if (maxCal > 0 && (Math.abs(info.calories - cand.calories) / maxCal) <= 0.35) {
          score += 10;
        }
      }

      return { score, endDiffMs };
    }

    function buildGarminPulseMatchMap(activities) {
      const result = new Map();
      const actList = Array.isArray(activities) ? activities.filter(Boolean) : [];
      if (actList.length === 0) return result;

      const candidates = _collectPulseMatchCandidates();
      if (candidates.length === 0) return result;

      const overrides = _readGarminPulseMatchOverrides();
      const claimedActIds = new Set();
      const claimedCandKeys = new Set();

      const eligibleInfos = [];
      actList.forEach((act) => {
        const info = _classifyGarminActivityForPulse(act);
        if (!info) return;
        const ov = overrides[info.actId];
        if (ov && ov.action === 'unlink') {
          claimedActIds.add(info.actId);
          return;
        }
        eligibleInfos.push(info);
      });

      eligibleInfos.forEach((info) => {
        if (claimedActIds.has(info.actId)) return;
        const ov = overrides[info.actId];
        if (ov && ov.action === 'link' && ov.sessionKey) {
          const targetCand = candidates.find((c) => c._matchKey === String(ov.sessionKey) && !claimedCandKeys.has(c._matchKey));
          if (targetCand) {
            result.set(info.actId, targetCand);
            claimedActIds.add(info.actId);
            claimedCandKeys.add(targetCand._matchKey);
          }
        }
      });

      const edges = [];
      eligibleInfos.forEach((info) => {
        if (claimedActIds.has(info.actId)) return;
        candidates.forEach((cand) => {
          if (claimedCandKeys.has(cand._matchKey)) return;
          const res = _scoreGarminPulsePair(info, cand);
          if (res.score > 0) {
            edges.push({ actId: info.actId, cand, score: res.score, endDiffMs: res.endDiffMs });
          }
        });
      });

      edges.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.endDiffMs - b.endDiffMs;
      });

      edges.forEach((edge) => {
        if (claimedActIds.has(edge.actId) || claimedCandKeys.has(edge.cand._matchKey)) return;
        result.set(edge.actId, edge.cand);
        claimedActIds.add(edge.actId);
        claimedCandKeys.add(edge.cand._matchKey);
      });

      return result;
    }

    function getUnclaimedPulseSessionsForActivity(act, activities, matchMap) {
      const info = _classifyGarminActivityForPulse(act);
      if (!info || !info.actDateStr) return [];
      const candidates = _collectPulseMatchCandidates();
      if (candidates.length === 0) return [];
      const resolvedMap = matchMap || buildGarminPulseMatchMap(Array.isArray(activities) ? activities : [act]);
      const claimedCandKeys = new Set();
      if (resolvedMap && typeof resolvedMap.forEach === 'function') {
        resolvedMap.forEach((cand) => {
          if (cand && cand._matchKey) claimedCandKeys.add(cand._matchKey);
        });
      }
      return candidates.filter((c) => c.dateStr === info.actDateStr && !claimedCandKeys.has(c._matchKey));
    }

    function getMatchedPulseSessionForGarmin(act, activitiesOpt) {
      if (!act || act.id === undefined || act.id === null) return null;
      let pool = null;
      if (Array.isArray(activitiesOpt)) {
        pool = activitiesOpt;
      } else if (typeof recentActivitiesData !== 'undefined' && Array.isArray(recentActivitiesData) && recentActivitiesData.some((a) => a && String(a.id) === String(act.id))) {
        pool = recentActivitiesData;
      } else {
        pool = [act];
      }
      return buildGarminPulseMatchMap(pool).get(String(act.id)) || null;
    }

    if (typeof window !== 'undefined') {
      window.buildGarminPulseMatchMap = buildGarminPulseMatchMap;
      window.getMatchedPulseSessionForGarmin = getMatchedPulseSessionForGarmin;
      window.getUnclaimedPulseSessionsForActivity = getUnclaimedPulseSessionsForActivity;
      window.unlinkGarminPulseMatch = unlinkGarminPulseMatch;
      window.linkGarminPulseMatch = linkGarminPulseMatch;
    }

    function renderCompletedWorkouts(activities) {
      if (typeof renderHistoryList === 'function') {
        return renderHistoryList();
      }
    }
    window.renderCompletedWorkouts = renderCompletedWorkouts;

    async function triggerSilentGarminSync() {
      if (window._silentGarminSyncInFlight) return;
      window._silentGarminSyncInFlight = true;
      window._lastDirectGarminSyncMs = Date.now();
      try {
        const headerBtn = document.getElementById('btnHeaderSync');
        const headerSpan = headerBtn ? headerBtn.querySelector('span:last-child') : null;
        if (headerSpan) headerSpan.innerText = 'Syncing...';
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        const res = await fetcher('/api/garmin/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
          promptAuthOn401: false
        });
        if (res && res.ok) {
          const data = await res.json();
          if (data && data.state) {
            window.BAKED_LIVE_STATE = data.state;
            applyLiveStateToDom(data.state);
            renderGarminSyncNotice(data.state);
          }
        }
        if (headerSpan) headerSpan.innerText = 'Synced';
      } catch (e) {
        const headerBtn = document.getElementById('btnHeaderSync');
        const headerSpan = headerBtn ? headerBtn.querySelector('span:last-child') : null;
        if (headerSpan) headerSpan.innerText = 'Synced';
      } finally {
        window._silentGarminSyncInFlight = false;
      }
    }
    window.triggerSilentGarminSync = triggerSilentGarminSync;

    function openSyncModal(tab = 'garmin') {
      const modal = document.getElementById('syncModal');
      if (modal) modal.classList.add('open');
      switchSyncTab(tab);
      renderGarminSyncNotice(window.BAKED_LIVE_STATE);
      loadLiveState();
      if ((Date.now() - (window._lastDirectGarminSyncMs || 0)) > 60 * 1000) {
        triggerSilentGarminSync();
      }
      beep(600, 0.05);
    }

    function closeSyncModal() {
      const modal = document.getElementById('syncModal');
      if (modal) modal.classList.remove('open');
      beep(450, 0.05);
    }

    function switchSyncTab(tab) {
      const btnGarmin = document.getElementById('btnTabGarminCloud');
      const btnMnd = document.getElementById('btnTabMndCloud');
      const btnManual = document.getElementById('btnTabManualSync');
      const panelGarmin = document.getElementById('panelSyncGarmin');
      const panelMnd = document.getElementById('panelSyncMnd');
      const panelManual = document.getElementById('panelSyncManual');

      [btnGarmin, btnMnd, btnManual].forEach(b => { if (b) b.classList.remove('active'); });
      [panelGarmin, panelMnd, panelManual].forEach(p => { if (p) p.style.display = 'none'; });

      if (tab === 'garmin') {
        if (btnGarmin) btnGarmin.classList.add('active');
        if (panelGarmin) panelGarmin.style.display = 'flex';
      } else if (tab === 'mnd') {
        if (btnMnd) btnMnd.classList.add('active');
        if (panelMnd) panelMnd.style.display = 'flex';
        checkMndStatus();
      } else {
        if (btnManual) btnManual.classList.add('active');
        if (panelManual) panelManual.style.display = 'flex';
      }
      beep(550, 0.04);
    }

    // WORKOUT ANNOTATION INTELLIGENCE PARSER (Extracts sets, reps, load, tonnage & movement patterns)
    function parseWorkoutNoteDetails(text, act) {
      const t = String(text || '').toLowerCase();
      const lower = t;
      const srMatch = t.match(/(\d+)\s*(?:sets?\s*(?:of|x|×)\s*|x|×)\s*(\d+)/i);
      const sets = srMatch ? parseInt(srMatch[1], 10) : 0;
      const reps = srMatch ? parseInt(srMatch[2], 10) : 0;
      const totalReps = (sets && reps) ? sets * reps : 0;

      const wtMatch = t.match(/(\d+(?:\.\d+)?)\s*kg/i);
      const weightKg = wtMatch ? parseFloat(wtMatch[1]) : 0;
      const tonnageKg = (totalReps && weightKg) ? Math.round(totalReps * weightKg) : 0;

      const hasKbSwing = /swing|snatch|clean/.test(t);
      const hasHinge = /swing|rdl|deadlift|hinge|snatch|clean|good morning/.test(t);
      const hasSquat = /squat|lunge|split squat|thruster|goblet/.test(t);
      const hasPush = /bench|press|pushup|push-up|dip/.test(t);
      const hasPull = /row|pullup|pull-up|chin|lat|curl/.test(t);
      const hasJumpRope = /jump\s*rope|skip|double\s*under/.test(t) || Boolean(act && act.activity_type_key === 'jump_rope');

      const hasBodyCombat = /body\s*combat|les\s*mills|muay\s*thai|kickbox|shadow\s*box|combat\s*track|karate|taekwondo|boxing/i.test(lower);
      const isCombatWarmup = hasBodyCombat && /warm-?up|track\s*1\b|track\s*2\b/i.test(lower);
      const isCombatLower = hasBodyCombat && /lower\s*body|kick|muay\s*thai|track\s*4|track\s*6|track\s*7/i.test(lower);
      const isCombatUpper = hasBodyCombat && /upper\s*body|punch|jab|cross|hook|track\s*3|track\s*5|track\s*8/i.test(lower);

      return {
        sets,
        reps,
        totalReps,
        weightKg,
        tonnageKg,
        hasKbSwing,
        hasHinge,
        hasSquat,
        hasPush,
        hasPull,
        hasJumpRope,
        hasBodyCombat,
        isCombatWarmup,
        isCombatLower,
        isCombatUpper
      };
    }
    window.parseWorkoutNoteDetails = parseWorkoutNoteDetails;

    // CLIENT-SIDE PHYSIOLOGICAL BENEFITS ENGINE (Local-First, runs offline on any phone/browser)
    function clientAnalyzeWorkoutBenefits(text, telemetry, athlete) {
      if (!telemetry) telemetry = {};
      if (!athlete || typeof athlete !== 'object') {
        const profW = (typeof window !== 'undefined' && window.athleteProfile && Number.isFinite(Number(window.athleteProfile.weightKg)) && Number(window.athleteProfile.weightKg) > 0)
          ? Number(window.athleteProfile.weightKg)
          : null;
        athlete = { weight_kg: profW };
      }

      const rawWt = (athlete.weight_kg !== undefined && athlete.weight_kg !== null) ? Number(athlete.weight_kg) : NaN;
      const weight = (Number.isFinite(rawWt) && rawWt > 0) ? rawWt : null;
      const dur = parseFloat(telemetry.duration_min) || 30;
      const cals = parseInt(telemetry.calories) || 250;
      const avgHr = parseInt(telemetry.avg_hr) || 125;
      const maxHr = (telemetry.max_hr !== undefined && telemetry.max_hr !== null) ? parseInt(telemetry.max_hr) : 0;
      const aeroTe = parseFloat(telemetry.aerobic_te) || 2.5;
      const anaeroTe = parseFloat(telemetry.anaerobic_te) || 1.5;

      const expandedFlow = (typeof _findCatalogWorkoutFromText === 'function')
        ? _findCatalogWorkoutFromText(text)
        : null;
      const expandedStepsStr = (expandedFlow && Array.isArray(expandedFlow.flowSteps))
        ? ' ' + expandedFlow.flowSteps.join(' ')
        : '';
      const tLower = `${text || ''}${expandedStepsStr}`.toLowerCase();

      const isPlyo = /\b(jump|jumps|plyo|hop|hops|skip|skipping|speed\s*rope|jump\s*rope|burpee|burpees|tuck)\b/.test(tLower);
      const isRuck = /\b(ruck|rucking|weighted\s*pack|weighted\s*walk)\b/.test(tLower);
      const isWalk = !isRuck && !expandedFlow && /\b(walk|walking|stroll|hiking|hike)\b/.test(tLower);
      const isRun = !expandedFlow && /\b(run|running|jog|jogging|sprint|sprints|tempo\s*run)\b/.test(tLower);
      const isCombat = !expandedFlow && /\b(body\s*combat|combat|kickbox|boxing|strike|martial|shadow\s*box)\b/.test(tLower);
      const isSquat = /\b(squat|squats|goblet|lunge|lunges|leg\s*press|thruster|thrusters|quad|quads)\b/.test(tLower);
      const isPosterior = /\b(rdl|rdls|deadlift|deadlifts|hinge|hamstring|hamstrings|swing|swings|snatch|snatches|clean|cleans|good\s*morning|hip\s*thrust|kang)\b/.test(tLower);
      const isVPush = /\b(overhead|oh\s*press|oh\s*hold|strict\s*press|push\s*press|z-?press|shoulder\s*press|landmine\s*press|thruster|thrusters|waiter|lockout\s*hold|get-?up|get-?ups)\b/.test(tLower);
      const isHPush = /\b(bench|floor\s*press|pushup|pushups|push-up|push-ups|dip|dips|chest\s*press)\b/.test(tLower);
      const isTriceps = /\b(tricep|triceps|skullcrusher|pushdown)\b/.test(tLower);
      const isBiceps = /\b(bicep|biceps|curl|curls)\b/.test(tLower);
      const isPush = isHPush || isVPush || isTriceps;
      const isPull = /\b(row|rows|pendlay|yates|pullup|pullups|pull-up|pull-ups|chin|chins|lat|lats|high\s*pull|pullover|pullovers|face\s*pull|halo|halos|clean|cleans|snatch|snatches)\b/.test(tLower);
      const isCore = /\b(plank|deadbug|pallof|windmill|windmills|side\s*bend|suitcase|march|carry|carries|lockout\s*hold|pull-?through|bear\s*crawl|core|ab\s*circuit|crunch)\b/.test(tLower);
      const isKb = /\b(kb|kettlebell|kettlebells)\b/.test(tLower);

      // 1. Muscles Worked (strictly derived from actual movements detected)
      const muscles = [];
      if (isVPush) {
        muscles.push("Anterior & Lateral Deltoids", "Triceps Brachii", "Serratus Anterior & Rotator Cuff");
      }
      if (isHPush) {
        muscles.push("Pectoralis Major/Minor", "Anterior Deltoids", "Triceps Brachii");
      }
      if (isTriceps && !(isVPush || isHPush)) {
        muscles.push("Triceps Brachii");
      }
      if (isPull) {
        muscles.push("Latissimus Dorsi", "Rhomboids & Mid/Lower Trapezius", "Posterior Deltoids", "Forearm & Grip Flexors");
      }
      if (isBiceps) {
        muscles.push("Biceps Brachii");
      }
      if (isPosterior) {
        muscles.push("Gluteus Maximus", "Hamstrings (Biceps Femoris/Semitendinosus)", "Erector Spinae");
      }
      if (isSquat) {
        muscles.push("Quadriceps (Vastus Medialis/Lateralis)", "Gluteus Maximus", "Adductors");
      }
      if (isPlyo) {
        muscles.push("Calves & Achilles Tendon Complex (Gastrocnemius/Soleus)", "Quadriceps (Vastus Medialis/Lateralis)", "Hip Flexors (Iliopsoas)");
      }
      if (isCombat) {
        muscles.push("Rotator Cuff & Deltoids", "Obliques & Transverse Abdominis", "Serratus Anterior", "Calf Spring Complex");
      }
      if (isRuck) {
        muscles.push("Upper Back & Trapezius", "Erector Spinae", "Gluteus Medius/Maximus", "Soleus & Foot Arch Intrinsics");
      }
      if (isWalk && !(isPlyo || isSquat || isPosterior)) {
        muscles.push("Soleus & Gastrocnemius", "Gluteus Medius", "Postural Core Stabilizers", "Tibialis Anterior");
      }
      if (isRun && !isPlyo) {
        muscles.push("Gastrocnemius & Soleus", "Quadriceps & Hamstrings", "Hip Extensors", "Cardiorespiratory System");
      }
      if (isCore) {
        muscles.push("Core Stabilizers & Obliques");
      }
      if (isKb && muscles.length === 0) {
        muscles.push("Posterior Chain (Hamstrings/Glutes)", "Core Stabilizers", "Forearm & Grip Flexors");
      }
      if (muscles.length === 0) {
        muscles.push("Cardiovascular System", "Core Stabilizers", "Lower Extremity Kinetic Chain", "Postural Musculature");
      }

      const musclesStr = Array.from(new Set(muscles)).join(", ");

      // 2. Biomechanics
      let biomechStr = "";
      if (isPlyo) {
        const match = tLower.match(/(\d+)\s*(tuck\s*jumps?|jumps?|reps?)/);
        const jumpCount = match ? match[1] : "300";
        const grfSuffix = weight !== null
          ? ` (~${Math.round(weight * 3.5)}–${Math.round(weight * 4.5)}kg peak eccentric ground reaction force per jump at ${weight.toFixed(1)}kg bodyweight)`
          : '';
        biomechStr = `${jumpCount} plyometric landings absorbing 3.5–4.5× bodyweight${grfSuffix}. Significantly enhances Achilles tendon stiffness, elastic energy storage, and stretch-shortening cycle (SSC) reactive strength.`;
      } else if (isRuck) {
        biomechStr = `Loaded rhythmic ambulation imposing continuous axial stability demand. Absorbs ~1.5–1.8× total loaded weight per step, reinforcing scapular retraction, thoracic posture, and bone mineral density.`;
      } else if (isWalk) {
        const walkSuffix = weight !== null ? ` (~${Math.round(weight * 1.2)}kg)` : '';
        biomechStr = `Low-impact cyclical steady cadence absorbing ~1.2× bodyweight${walkSuffix} per stride. Promotes joint synovial fluid circulation, venous blood return, and lumbar decompression without CNS or axial strain.`;
      } else if (isRun) {
        const runSuffix = weight !== null ? ` (~${Math.round(weight * 2.5)}kg)` : '';
        biomechStr = `Running ground impact absorbing ~2.5× bodyweight${runSuffix} per footstrike. High tendon energy return and aerobic capacity development.`;
      } else if (isSquat || isPosterior || isPush || isPull) {
        biomechStr = `High mechanical tension and muscle fiber recruitment across full active range of motion. Loads kinetic chain without excessive shear forces, promoting myofibrillar hypertrophy and neural drive.`;
      } else {
        biomechStr = `Dynamic multi-planar conditioning expanding functional movement work capacity and capillary network density.`;
      }

      // 3. Cardio & Energy Systems
      const peakStr = maxHr > 0
        ? ` with peak anaerobic spike at ${maxHr} bpm (${Math.min(100, Math.round((maxHr / 190.0) * 100))}% HRmax)`
        : '';
      const cardioStr = `Average HR ${avgHr} bpm${peakStr}. Aerobic TE ${aeroTe.toFixed(1)} + Anaerobic TE ${anaeroTe.toFixed(1)} drives rapid lactate shuttling, mitochondrial oxygen utilization, and anaerobic glycolytic buffering capacity.`;

      // 4. Metabolic
      const metabolicStr = `${cals} kcal active burn natively expands today's caloric runway while maintaining your 350 kcal fat-loss deficit. Elevates post-exercise oxygen consumption (EPOC) for 4–6 hours post-session.`;

      // 5. Autoregulation
      let autoregStr = "";
      if (isPlyo) {
        autoregStr = `High eccentric tension on patellar tendons and gastrocnemius. Recommendation: Pair upcoming training with horizontal push (bench/dips/push-ups) and give knee extensors 24–48 hours recovery before heavy axial squats.`;
      } else if (isSquat || isPosterior) {
        autoregStr = `Substantial axial and local muscular fatigue. Ensure 48 hours recovery before repeating heavy axial loading on the same kinetic chain.`;
      } else if (isWalk) {
        autoregStr = `Zero recovery debt; high parasympathetic tone stimulus that accelerates metabolic waste clearance and promotes recovery for subsequent lifting.`;
      } else {
        autoregStr = `Cardiovascular and neuromuscular stimulus sustained. Systemic fatigue is well-managed; proceed with scheduled strength autoregulation.`;
      }

      return {
        muscles: musclesStr,
        biomechanics: biomechStr,
        cardio: cardioStr,
        metabolic: metabolicStr,
        autoreg: autoregStr
      };
    }

    function renderGarminSyncNotice(state) {
      const notice = document.getElementById('garminStatusNotice');
      if (!notice) return;
      const g = (state && state.garmin) || (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin) || {};
      const acts = Array.isArray(g.today_activities) ? g.today_activities : [];
      const totalBurn = acts.reduce((s, a) => s + Number(a.calories || 0), 0) || Number(g.active_calories || 0);
      const steps = Number(g.steps || 0);
      if (acts.length === 0) {
        notice.innerHTML = `
<div style="font-size:12.5px; font-weight:800; color:var(--primary);">✓ Cloud Sync Active (${steps.toLocaleString()} steps • ${totalBurn} kcal)</div>
<div style="font-size:11.5px; color:var(--text-muted); line-height:1.35;">No dedicated workouts logged on Garmin today yet.</div>
        `;
        return;
      }
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const rowsHtml = acts.map((a, idx) => {
        const title = a.sub_title || a.subTitle || a.name || 'Workout';
        const dur = Number(a.duration_min || a.durationMin || 0).toFixed(1);
        const cals = Number(a.calories || 0);
        const hrVal = a.avg_hr || a.avgHr;
        const hr = hrVal ? ` • Avg HR ${esc(hrVal)} bpm` : '';
        const color = idx === 0 ? 'var(--primary)' : 'var(--cyan)';
        return `<div style="font-size:11.5px; font-weight:700; color:${color}; background:rgba(0,0,0,0.3); padding:5px 7px; border-radius:4px;">⚡ ${esc(title)} (${esc(dur)} min) • ${esc(cals)} kcal${hr}</div>`;
      }).join('');
      notice.innerHTML = `
<div style="font-size:12.5px; font-weight:800; color:var(--primary);">✓ Cloud Sync Active (${esc(totalBurn)} kcal • ${esc(steps.toLocaleString())} steps)</div>
<div style="font-size:11.5px; color:#fff; line-height:1.35;">${acts.length} workout${acts.length > 1 ? 's' : ''} recorded today on your Garmin watch:</div>
<div style="display:flex; flex-direction:column; gap:4px;">${rowsHtml}</div>
<button class="btn-action-primary" style="height:32px; font-size:12px; background:var(--primary); color:#000; font-weight:800; margin-top:3px;" data-acts-count="${acts.length}" data-total-burn="${esc(totalBurn)}" onclick="acknowledgeGarminSyncNotice(this)">
          ✓ View Ingested Workouts (${esc(totalBurn)} kcal)
</button>
      `;
    }

    function acknowledgeGarminSyncNotice(btnEl) {
      const cnt = btnEl ? Number(btnEl.getAttribute('data-acts-count') || 0) : 0;
      const burn = btnEl ? Number(btnEl.getAttribute('data-total-burn') || 0) : 0;
      loadLiveState();
      closeSyncModal();
      if (cnt > 0) {
        showToast(`✓ ${cnt} Garmin Workout${cnt > 1 ? 's' : ''} Loaded (${burn} kcal)!`);
      }
    }
    window.acknowledgeGarminSyncNotice = acknowledgeGarminSyncNotice;

    async function triggerGarminCloudSync() {
      const btn = document.getElementById('btnTriggerGarminSync');
      const email = document.getElementById('garminEmailInput')?.value.trim() || '';
      const pass = document.getElementById('garminPassInput')?.value.trim() || '';
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '↻ CONNECTING TO GARMIN CLOUD...';
      }

      const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
      // Best-effort Renpho cloud sync so clicking Sync always pulls latest weigh-in & refreshes state if it finishes after Garmin
      fetcher('/api/renpho/sync', { method: 'POST', timeoutMs: 18000, promptAuthOn401: false })
        .then((r) => { if (r && r.ok) loadLiveState({ silent: true }); })
        .catch(() => {});

      try {
        const res = await fetcher('/api/garmin/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email, password: pass }),
          timeoutMs: 25000,
          promptAuthOn401: false
        });

        let data = {};
        if (res) {
          try { data = await res.json(); } catch (je) {}
        }

        if (!res || !res.ok || res.status === 404) {
          await loadLiveState();
          if (typeof fetchAnalyticsSummary === 'function') fetchAnalyticsSummary(true);
          renderGarminSyncNotice(window.BAKED_LIVE_STATE);
          const errMsg = (data && (data.error || data.message)) || `HTTP ${res ? res.status : 'offline'}`;
          showToast(`⚠️ Garmin cloud sync failed (${errMsg}) — showing cached telemetry`);
          beep(400, 0.14);
          return {
            ok: false,
            upstreamAuthRequired: Boolean(data && (data.upstream_auth_required || data.status === 'auth_needed')),
            error: errMsg
          };
        }

        if (data.status === 'mfa_required' || data.needs_mfa) {
          garminMfaState = data.client_state;
          document.getElementById('garminMfaBox').style.display = 'flex';
          document.getElementById('garminMfaInput')?.focus();
          showToast('📧 6-Digit MFA code emailed by Garmin. Enter code below.');
          beep(650, 0.1);
          return { ok: false, upstreamAuthRequired: true, error: 'MFA required' };
        } else if (data.status === 'auth_needed') {
          document.getElementById('garminAuthBox').style.display = 'flex';
          showToast('⚠️ Please enter your Garmin password to authenticate.');
          beep(400, 0.15);
          return { ok: false, upstreamAuthRequired: true, error: data.error || 'Garmin password required' };
        } else if (data.success || data.status === 'success') {
          if (data.state) {
            window.BAKED_LIVE_STATE = data.state;
            applyLiveStateToDom(data.state);
          }
          await loadLiveState();
          if (typeof fetchAnalyticsSummary === 'function') fetchAnalyticsSummary(true);
          renderGarminSyncNotice(window.BAKED_LIVE_STATE);
          const notice = document.getElementById('garminStatusNotice');
          if (notice) notice.style.display = 'flex';
          updateEquipmentTriggerSummary();

          if (data.garmin_error) {
            const authBox = document.getElementById('garminAuthBox');
            if (authBox) authBox.style.display = 'flex';
            const passInput = document.getElementById('garminPassInput');
            if (passInput) passInput.focus();
            beep(420, 0.15);
            showToast('⚠️ Garmin session expired — MND synced, but enter Garmin password to pull live Body Battery.');
            return {
              ok: true,
              upstreamAuthRequired: Boolean(data.upstream_auth_required),
              error: data.garmin_error
            };
          } else {
            const passEl = document.getElementById('garminPassInput');
            if (passEl) passEl.value = '';
            const mfaEl = document.getElementById('garminMfaInput');
            if (mfaEl) mfaEl.value = '';
            closeSyncModal();
            beep(880, 0.15);
            showToast('✓ Garmin, Renpho & MyNetDiary Synced Live!');
            return { ok: true, upstreamAuthRequired: false, error: null };
          }
        } else if (data.message === 'Application not found' || data.status === 'error') {
          await loadLiveState();
          if (typeof fetchAnalyticsSummary === 'function') fetchAnalyticsSummary(true);
          renderGarminSyncNotice(window.BAKED_LIVE_STATE);
          const notice = document.getElementById('garminStatusNotice');
          if (notice) notice.style.display = 'flex';
          const errMsg = data.message || data.error || 'offline';
          showToast(`⚠️ Cloud backend error (${errMsg}) — showing cached telemetry`);
          beep(420, 0.14);
          return { ok: false, upstreamAuthRequired: Boolean(data.upstream_auth_required), error: errMsg };
        } else {
          const errMsg = data.error || data.message || 'Unable to connect';
          showToast(`⚠️ Sync notice: ${errMsg}`);
          return { ok: false, upstreamAuthRequired: Boolean(data.upstream_auth_required), error: errMsg };
        }
      } catch(e) {
        await loadLiveState();
        renderGarminSyncNotice(window.BAKED_LIVE_STATE);
        const notice = document.getElementById('garminStatusNotice');
        if (notice) notice.style.display = 'flex';
        const reason = e && e.name === 'AbortError' ? 'timed out' : 'offline';
        showToast(`⚠️ Garmin sync ${reason} — showing cached telemetry`);
        beep(400, 0.14);
        return { ok: false, upstreamAuthRequired: false, error: reason };
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '⚡ PULL ALL TODAY\'S WORKOUTS FROM GARMIN';
        }
      }
    }

    async function submitGarminMfaCode() {
      const code = document.getElementById('garminMfaInput').value.trim();
      if (!code) {
        showToast('Please enter the 6-digit code');
        return;
      }
      showToast('Validating MFA code with Garmin...');

      try {
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        const res = await fetcher('/api/garmin/submit_mfa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mfa_code: code, client_state: garminMfaState }),
          promptAuthOn401: true
        });
        if (!res || !res.ok) {
          showToast(`MFA Error (HTTP ${res ? res.status : 'offline'})`);
          return;
        }
        const data = await res.json();
        if (data.success || data.status === 'success') {
          if (data.state) {
            window.BAKED_LIVE_STATE = data.state;
            applyLiveStateToDom(data.state);
          }
          const passEl = document.getElementById('garminPassInput');
          if (passEl) passEl.value = '';
          const mfaEl = document.getElementById('garminMfaInput');
          if (mfaEl) mfaEl.value = '';
          const mfaBox = document.getElementById('garminMfaBox');
          if (mfaBox) mfaBox.style.display = 'none';
          await loadLiveState();
          if (typeof fetchAnalyticsSummary === 'function') fetchAnalyticsSummary(true);
          renderGarminSyncNotice(window.BAKED_LIVE_STATE);
          closeSyncModal();
          beep(880, 0.2);
          showToast('✓ Garmin Authenticated & Synced Permanently!');
        } else {
          showToast(`MFA Error: ${data.error || data.message || 'Invalid code'}`);
        }
      } catch(e) {
        showToast('Network error verifying MFA.');
      }
    }
    window.submitGarminMfaCode = submitGarminMfaCode;
    window.submitGarminMfa = submitGarminMfaCode;

    async function submitManualActivityModal() {
      const type = document.getElementById('actTypeInput').value || 'Walking';
      const dur = parseFloat(document.getElementById('actDurationInput').value) || 30;
      const cal = parseInt(document.getElementById('actCaloriesInput').value) || 150;
      const steps = parseInt(document.getElementById('actStepsInput').value) || 3000;
      const avgHr = parseInt(document.getElementById('actAvgHrInput').value) || 105;
      const maxHr = parseInt(document.getElementById('actMaxHrInput').value) || 125;
      const notes = (document.getElementById('actNotesInput').value || '').trim();
      const subTitle = notes ? `${notes} (${dur.toFixed(1)} min)` : `${type} (${dur.toFixed(1)} min)`;

      const telemetry = {
        duration_min: dur,
        calories: cal,
        avg_hr: avgHr,
        max_hr: maxHr,
        aerobic_te: 2.0,
        anaerobic_te: 0.0
      };

      const eventId = (typeof _makeQueueItemId === 'function')
        ? _makeQueueItemId()
        : `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : undefined;
      const benefits = clientAnalyzeWorkoutBenefits(notes || type, telemetry, null);

      const newActivity = {
        id: eventId,
        client_event_id: eventId,
        name: type,
        subTitle: subTitle,
        date: "Today • Just Now",
        durationMin: dur,
        calories: cal,
        avgHr: avgHr,
        maxHr: maxHr,
        aerobicTe: 2.0,
        anaerobicTe: 0.0,
        isToday: true,
        source: 'manual_app_entry',
        benefits: benefits
      };

      recentActivitiesData.unshift(newActivity);

      // Persist locally so it survives refreshes on mobile
      try {
        localStorage.setItem('pulse_recent_activities', JSON.stringify(recentActivitiesData.slice(0, 60)));
      } catch(err) {}

      if (typeof _appendInAppBurnEntry === 'function') {
        _appendInAppBurnEntry(eventId, cal, 'manual', todayIso);
      }

      renderHistoryList();
      if (typeof renderMyNetDiaryEngine === 'function') renderMyNetDiaryEngine();

      const newBurn = (typeof getTodayActiveBurn === 'function') ? getTodayActiveBurn() : cal;
      const fuelBurn = document.getElementById('fuelBurnNum') || document.getElementById('fuelGarminBurn');
      if (fuelBurn) fuelBurn.innerHTML = `${newBurn} <small style="font-size:13px;">kcal</small>`;

      const curTarget = (typeof getCanonicalDailyCalorieTarget === 'function') ? getCanonicalDailyCalorieTarget() : (2092 + newBurn);
      const ftEl = document.getElementById('fuelTargetNum');
      if (ftEl) ftEl.innerHTML = `${curTarget.toLocaleString()} <small style="font-size:13.5px; color:var(--lime);">+${newBurn} kcal</small>`;
      const fbEl = document.getElementById('fuelBudgetNum');
      if (fbEl) fbEl.innerText = curTarget;

      closeSyncModal();
      beep(880, 0.15);
      showToast(`✓ Synced ${subTitle}! (+${cal} kcal)`);

      // Background sync with offline replay queue fallback
      const actPayload = {
        name: type,
        sub_title: subTitle,
        duration_min: dur,
        calories: cal,
        avg_hr: avgHr,
        max_hr: maxHr,
        aerobic_te: 2.0,
        anaerobic_te: 0.0,
        steps: steps,
        benefits: benefits,
        client_event_id: eventId,
        client_date: todayIso
      };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite('/api/sync_activity', actPayload, 'POST');
        return;
      }
      try {
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        const res = await fetcher('/api/sync_activity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(actPayload),
          timeoutMs: 4000
        });
        if (res && res.ok) {
          try {
            const resData = await res.json();
            if (resData && resData.state) {
              window.BAKED_LIVE_STATE = resData.state;
              applyLiveStateToDom(resData.state);
            }
          } catch (je) {}
        } else {
          const shouldQueue = (typeof _shouldQueueOfflineResponse === 'function')
            ? _shouldQueueOfflineResponse(res)
            : (!res || res.status >= 500 || res.status === 0);
          if (shouldQueue && typeof enqueueOfflineWrite === 'function') {
            enqueueOfflineWrite('/api/sync_activity', actPayload, 'POST');
          }
        }
      } catch(e) {
        if (typeof enqueueOfflineWrite === 'function') {
          enqueueOfflineWrite('/api/sync_activity', actPayload, 'POST');
        }
        console.log("Local-first: saved activity to browser storage.");
      }
    }

    // ANNOTATE MODAL HANDLERS
    function openAnnotateModal(actId) {
      const act = recentActivitiesData.find(a => String(a.id) === String(actId));
      if (!act) return;

      document.getElementById('annotateActId').value = actId;
      document.getElementById('annotateSessionSummary').innerText = `${act.name} • ${act.durationMin} min • ${act.calories} kcal • Avg HR ${act.avgHr} bpm`;
      document.getElementById('annotateTextInput').value = act.subTitle;

      const modal = document.getElementById('annotateModal');
      if (modal) modal.classList.add('open');
      beep(600, 0.05);
    }

    function closeAnnotateModal() {
      const modal = document.getElementById('annotateModal');
      if (modal) modal.classList.remove('open');
      beep(450, 0.05);
    }

    function setAnnotateQuick(txt) {
      document.getElementById('annotateTextInput').value = txt;
      beep(700, 0.05);
    }

    async function submitWorkoutAnnotation() {
      const actId = document.getElementById('annotateActId').value;
      const text = document.getElementById('annotateTextInput').value.trim();
      if (!text) {
        showToast('Please enter what you performed in this session.');
        return;
      }

      showToast('🧠 Analyzing biomechanics & energy systems...');

        const act = recentActivitiesData.find(a => String(a.id) === String(actId));
      if (act) {
        act.subTitle = text;
        act.sub_title = text;
        act.user_notes = text;
        const telemetry = {
          duration_min: act.durationMin || 30,
          calories: act.calories || 250,
          avg_hr: act.avgHr || 125,
          max_hr: act.maxHr || 160,
          aerobic_te: act.aerobicTe || 2.5,
          anaerobic_te: act.anaerobicTe || 1.5
        };
        act.benefits = clientAnalyzeWorkoutBenefits(text, telemetry, null);

        if (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin) {
          ['today_activities', 'recent_activities'].forEach(lstKey => {
            const arr = window.BAKED_LIVE_STATE.garmin[lstKey];
            if (Array.isArray(arr)) {
              arr.forEach(a => {
                if (String(a.id) === String(actId)) {
                  a.sub_title = text;
                  a.subTitle = text;
                  a.user_notes = text;
                  a.benefits = act.benefits;
                }
              });
            }
          });
        }

        // Save immediately to localStorage
        try {
          localStorage.setItem('pulse_recent_activities', JSON.stringify(recentActivitiesData.slice(0, 60)));
        } catch(err) {}

        try { renderHistoryList(); } catch (err) { console.warn('[Annotate] renderHistoryList error:', err); }
        try { if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations(); } catch (err) { console.warn('[Annotate] renderTodayTrainingRecommendations error:', err); }
        try { if (typeof renderWeeklyPatternBalance === 'function') renderWeeklyPatternBalance(); } catch (err) { console.warn('[Annotate] renderWeeklyPatternBalance error:', err); }
        closeAnnotateModal();
        beep(880, 0.2);
        showToast('✓ Workout details & physiological benefits analyzed!');
      }

      // Background sync with offline replay queue fallback
      const annPayload = { activity_id: actId, user_text: text };
      try {
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        const res = await fetcher('/api/annotate_activity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(annPayload),
          timeoutMs: 4000
        });
        if (res && res.ok) {
          try {
            const resData = await res.json();
            if (resData && resData.activity && resData.activity.benefits && act) {
              act.benefits = resData.activity.benefits;
              localStorage.setItem('pulse_recent_activities', JSON.stringify(recentActivitiesData.slice(0, 60)));
              try { renderHistoryList(); } catch (re) {}
            }
          } catch (je) {}
        } else {
          if (typeof enqueueOfflineWrite === 'function' && (!res || res.status >= 500 || res.status === 0)) {
            enqueueOfflineWrite('/api/annotate_activity', annPayload, 'POST');
          }
        }
      } catch(e) {
        if (typeof enqueueOfflineWrite === 'function') {
          enqueueOfflineWrite('/api/annotate_activity', annPayload, 'POST');
        }
        console.log("Local-first: saved annotation to browser storage.");
      }
    }

    function formatActivityDisplay(act) {
      let isToday = false;
      let displayDate = act.date || '';

      const raw = act.rawDate || (act.date && /^\d{4}-\d{2}-\d{2}/.test(String(act.date)) ? act.date : null);
      if (raw) {
        const actD = new Date(raw.replace(' ', 'T'));
        if (!isNaN(actD.getTime())) {
          const now = new Date();
          const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
          const actStart = new Date(actD.getFullYear(), actD.getMonth(), actD.getDate()).getTime();
          const dayDiff = Math.round((todayStart - actStart) / (1000 * 60 * 60 * 24));
          const timeStr = actD.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

          if (dayDiff === 0) {
            isToday = true;
            displayDate = `Today • ${timeStr}`;
          } else if (dayDiff === 1) {
            isToday = false;
            displayDate = `Yesterday • ${timeStr}`;
          } else {
            isToday = false;
            displayDate = actD.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) + ` • ${timeStr}`;
          }
        }
      } else if (typeof displayDate === 'string' && displayDate.toLowerCase().includes('today')) {
        // If it was stored in localStorage as "Today", check if it was actually yesterday's walk/session
        if (String(act.id) === '25007961560' || String(act.id) === '25006317774') {
          isToday = false;
          displayDate = displayDate.replace(/today/i, 'Yesterday');
        } else {
          isToday = Boolean(act.isToday);
        }
      } else {
        isToday = Boolean(act.isToday);
      }

      return { isToday, displayDate };
    }

    function getLiveProteinTelemetry() {
      const target = (typeof athleteProteinAnchor !== 'undefined' && athleteProteinAnchor) ? athleteProteinAnchor : 200;
      let logged = 0;
      if (typeof myNetDiaryData !== 'undefined' && myNetDiaryData && myNetDiaryData.totals && typeof myNetDiaryData.totals.protein === 'number') {
        logged = myNetDiaryData.totals.protein;
      }
      const achieved = logged >= target;
      const remaining = Math.max(0, target - logged);
      return { target, logged, achieved, remaining };
    }

    const _CATALOG_WORKOUT_ALIASES = [
      { id: 'kb_flow_2h_out_about', rx: /out\s*(?:&|and)\s*about|9-?move\s*flow|kb_flow_2h_out_about/i },
      { id: 'kb_flow_2h_tactical_upper', rx: /tactical\s*upper|kb_flow_2h_tactical_upper/i },
      { id: 'kb_flow_2h_gladiator_post', rx: /gladiator|kb_flow_2h_gladiator_post/i },
      { id: 'kb_flow_2h_pyramid_1_5', rx: /pyramid|1-?to-?5|kb_flow_2h_pyramid_1_5/i },
      { id: 'kb_flow_2h_overhead_atlas', rx: /\batlas\b|kb_flow_2h_overhead_atlas/i },
      { id: 'kb_flow_2h_thruster_engine', rx: /thruster.*(?:carry|engine|flow)|kb_flow_2h_thruster_engine/i },
      { id: 'kb_flow_2h_skyline_ladder', rx: /\bskyline\b|kb_flow_2h_skyline_ladder/i },
      { id: 'kb_flow_2h_swing_skip_gauntlet', rx: /swing.*skip\s*gauntlet|rotational\s*press.*skip|kb_flow_2h_swing_skip_gauntlet/i },
      { id: 'kb_flow_1h_armor_chain', rx: /armor\s*(?:&|and)\s*athletic|armor\s*chain|kb_flow_1h_armor_chain/i },
      { id: 'kb_flow_1h_viking_warrior', rx: /viking|kb_flow_1h_viking_warrior/i },
      { id: 'kb_flow_1h_dan_john_grind', rx: /dan\s*john|kb_flow_1h_dan_john_grind/i },
      { id: 'kb_flow_1h_combat_core', rx: /rotational\s*combat|combat\s*(?:&|and)\s*core|kb_flow_1h_combat_core/i },
      { id: 'kb_flow_1h_waiter_iron', rx: /iron\s*waiter|waiter\s*press|kb_flow_1h_waiter_iron/i },
      { id: 'kb_flow_1h_snatch_lockout', rx: /valkyrie|snatch\s*(?:&|and)\s*overhead|kb_flow_1h_snatch_lockout/i },
      { id: 'kb_flow_1h_turkish_titan', rx: /turkish\s*titan|titan\s*press|kb_flow_1h_turkish_titan/i },
      { id: 'emom_hybrid_10', rx: /10-?min\s*hybrid\s*emom|emom_hybrid/i },
      { id: 'amrap_hybrid_10', rx: /10-?min\s*engine\s*amrap|amrap_hybrid/i },
      { id: 'for_time_kb_chipper', rx: /conditioning\s*chipper|for_time_kb_chipper/i },
      { id: 'speed_rope_intervals', rx: /speed\s*rope\s*intervals|speed_rope_intervals/i },
      { id: 'tabata_rope_core', rx: /tabata\s*conditioning|tabata_rope_core/i }
    ];

    function _findCatalogWorkoutFromText(rawText) {
      const allEx = (typeof getAllExercises === 'function') ? getAllExercises() : [];
      if (!allEx.length || !rawText) return null;
      const src = String(rawText);
      for (const alias of _CATALOG_WORKOUT_ALIASES) {
        if (alias.rx.test(src)) {
          const found = allEx.find((e) => e && e.id === alias.id);
          if (found) return found;
        }
      }
      return null;
    }

    function _cleanFlowStepName(step) {
      const raw = String(step || '').trim();
      if (!raw || /^(?:switch\s*hand|hand-to-hand\s*switch|repeat\s*full)/i.test(raw)) return '';
      return raw
        .replace(/^(?:\d+(?:-\d+)*|\d+s|\d+m)\s+/i, '')
        .replace(/\s*\((?:L|R|3L\s*\/\s*3R|Odd Min|Even Min|Each Side)\)\s*/gi, '')
        .replace(/\s+After\s+Each\s+Rung$/i, '')
        .replace(/\s*→\s*2s\s+Pause\s+Lockout/i, '')
        .trim();
    }

    function _resolveWorkoutExerciseProfile(act, matchedPulse, pulsePatterns, rawText) {
      const allEx = (typeof getAllExercises === 'function') ? getAllExercises() : [];
      const performedMoves = [];
      const addMove = (m) => {
        const clean = String(m || '').trim();
        if (!clean) return;
        if (!performedMoves.some((x) => x.toLowerCase() === clean.toLowerCase())) {
          performedMoves.push(clean);
        }
      };

      let matchedCatalogFlow = null;
      const seenExObjs = [];
      const addExById = (exId) => {
        const cleanId = String(exId || '').trim().replace(/_\d+$/, '').replace(/_wu\d+$/, '');
        if (!cleanId) return;
        const found = allEx.find((e) => e && e.id === cleanId);
        if (!found) return;
        if (!seenExObjs.includes(found)) seenExObjs.push(found);
        if (Array.isArray(found.flowSteps) && found.flowSteps.length > 0) {
          if (!matchedCatalogFlow) matchedCatalogFlow = found;
          found.flowSteps.forEach((st) => {
            const cleaned = _cleanFlowStepName(st);
            if (cleaned) addMove(cleaned);
          });
        } else if (found.name) {
          addMove(found.name);
        }
      };

      // 1. Authoritative logged exercises from matched PULSE session
      if (matchedPulse && typeof matchedPulse === 'object') {
        const details = matchedPulse.details;
        if (details && typeof details === 'object' && !Array.isArray(details)) {
          Object.entries(details).forEach(([k, v]) => {
            if (!v || typeof v !== 'object') return;
            if (v.logged === false || v.is_warmup === true) return;
            const eid = v.exercise_id || k;
            addExById(eid);
            if (!allEx.some((e) => e && e.id === String(eid).replace(/_\d+$/, '')) && v.name) {
              addMove(v.name);
            }
          });
        }
        if (performedMoves.length === 0 && pulsePatterns && Array.isArray(pulsePatterns.exerciseNames)) {
          pulsePatterns.exerciseNames.forEach((nm) => {
            const cat = _findCatalogWorkoutFromText(nm);
            if (cat) {
              addExById(cat.id);
            } else {
              addMove(nm);
            }
          });
        }
      }

      // 2. Garmin watch matched exercises / exercise_sets
      if (act && Array.isArray(act.matched_exercise_ids) && act.matched_exercise_ids.length > 0) {
        act.matched_exercise_ids.forEach((eid) => addExById(eid));
      }
      if (performedMoves.length === 0 && act && Array.isArray(act.exercise_sets) && act.exercise_sets.length > 0) {
        act.exercise_sets.forEach((s) => {
          if (!s || typeof s !== 'object') return;
          if (String(s.setType || s.type || '').toUpperCase() === 'REST') return;
          if (s.matched_exercise_id) {
            addExById(s.matched_exercise_id);
          } else {
            const nm = String(s.matched_exercise_name || s.exerciseName || s.category || '').replace(/_/g, ' ').trim();
            if (nm && !/^(unknown|rest|other)$/i.test(nm)) {
              const titleCase = nm.replace(/\b\w/g, (c) => c.toUpperCase());
              addMove(titleCase);
            }
          }
        });
      }
      if (performedMoves.length === 0 && act && act.matched_exercises_summary) {
        String(act.matched_exercises_summary).split(/[•,|]+/).forEach((part) => {
          const clean = part.replace(/\(\d+[^)]*\)/g, '').trim();
          if (clean && clean.length >= 3) addMove(clean);
        });
      }

      // 3. Catalog flow/circuit lookup from title or user annotation (e.g., "2H KB Flow Skyline")
      if (!matchedCatalogFlow) {
        const catHit = _findCatalogWorkoutFromText(rawText);
        if (catHit) {
          matchedCatalogFlow = catHit;
          if (Array.isArray(catHit.flowSteps) && catHit.flowSteps.length > 0) {
            catHit.flowSteps.forEach((st) => {
              const cleaned = _cleanFlowStepName(st);
              if (cleaned) addMove(cleaned);
            });
          } else if (performedMoves.length === 0 && catHit.name) {
            addMove(catHit.name);
          }
        }
      }

      // Build analysis text strictly from actual resolved moves + user title/notes (never generic defaults)
      const analysisSrc = `${performedMoves.join(' ')} ${rawText || ''}`.toLowerCase();
      const hasFlowOrMoves = performedMoves.length > 0 || Boolean(matchedCatalogFlow);

      const patterns = {
        h_push: Boolean(seenExObjs.some((e) => e.family === 'horizontal_push') || /\b(bench|floor\s*press|pushup|pushups|push-up|push-ups|dip|dips|chest\s*press|chest\s*fly)\b/.test(analysisSrc)),
        v_push: Boolean(seenExObjs.some((e) => e.family === 'vertical_push') || /\b(overhead|oh\s*press|oh\s*hold|strict\s*press|push\s*press|z-?press|shoulder\s*press|landmine\s*press|thruster|thrusters|waiter|lockout\s*hold|get-?up|get-?ups)\b/.test(analysisSrc)),
        triceps_iso: Boolean(/\b(tricep|triceps|skullcrusher|pushdown)\b/.test(analysisSrc)),
        biceps_iso: Boolean(/\b(bicep|biceps|curl|curls)\b/.test(analysisSrc)),
        h_pull: Boolean(seenExObjs.some((e) => e.family === 'pull') || /\b(row|rows|pendlay|yates|pullup|pullups|pull-up|pull-ups|chin|chins|lat\s*pulldown|high\s*pull|high\s*pulls|pullover|pullovers|face\s*pull|halo|halos|clean|cleans|snatch|snatches)\b/.test(analysisSrc)),
        hinge: Boolean(seenExObjs.some((e) => e.family === 'hip_hinge') || /\b(rdl|rdls|deadlift|deadlifts|hinge|hamstring|hamstrings|swing|swings|clean|cleans|snatch|snatches|good\s*morning|hip\s*thrust|kang\s*squat)\b/.test(analysisSrc)),
        knee_dom: Boolean(seenExObjs.some((e) => e.family === 'squat') || /\b(squat|squats|goblet|lunge|lunges|split\s*squat|leg\s*press|thruster|thrusters|step-?up)\b/.test(analysisSrc)),
        plyo: Boolean(/\b(jump|jumps|plyo|hop|hops|skip|skipping|speed\s*rope|jump\s*rope|tuck\s*jump|box\s*jump|burpee|burpees)\b/.test(analysisSrc)),
        core_carry: Boolean(seenExObjs.some((e) => e.family === 'core') || /\b(plank|deadbug|pallof|windmill|windmills|side\s*bend|suitcase|march|carry|carries|lockout\s*hold|pull-?through|bear\s*crawl|ab\s*circuit|crunch)\b/.test(analysisSrc)),
        combat: Boolean(!hasFlowOrMoves && /\b(body\s*combat|bodycombat|kickbox|boxing|shadow\s*box|martial|muay\s*thai)\b/.test(analysisSrc)),
        ruck: Boolean(/\b(ruck|rucking|weighted\s*pack)\b/.test(analysisSrc)),
        run: Boolean(!hasFlowOrMoves && /\b(run|running|sprint|sprints|jog|jogging|treadmill)\b/.test(analysisSrc)),
        walk: Boolean(!hasFlowOrMoves && !/\b(ruck|rucking|weighted\s*pack)\b/.test(analysisSrc) && /\b(walk|walking|stroll|hike|hiking)\b/.test(analysisSrc))
      };

      const chainsLoaded = [];
      if (patterns.h_push && patterns.v_push) {
        chainsLoaded.push('Upper Push (Chest, Shoulders & Triceps)');
      } else if (patterns.h_push) {
        chainsLoaded.push('Upper Push (Chest & Triceps)');
      } else if (patterns.v_push) {
        chainsLoaded.push('Overhead Shoulders & Triceps');
      } else if (patterns.triceps_iso) {
        chainsLoaded.push('Triceps');
      }
      if (patterns.h_pull) chainsLoaded.push('Upper Pull (Lats, Back & Grip)');
      if (patterns.biceps_iso && !patterns.h_pull) chainsLoaded.push('Biceps & Forearms');
      if (patterns.hinge) chainsLoaded.push('Posterior Chain Hinge');
      if (patterns.knee_dom) chainsLoaded.push('Quads & Glutes');
      if (patterns.plyo) chainsLoaded.push('Calves & Elastic Plyometrics');
      if (patterns.core_carry) chainsLoaded.push('Core & Trunk Bracing');

      const upperPushHit = Boolean(patterns.h_push || patterns.v_push || patterns.triceps_iso);
      const upperPullHit = Boolean(patterns.h_pull || patterns.biceps_iso);
      const lowerHit = Boolean(patterns.hinge || patterns.knee_dom || patterns.plyo);

      const chainsFresh = [];
      if (!upperPushHit) chainsFresh.push('Upper Push (Bench / Overhead)');
      if (!upperPullHit) chainsFresh.push('Upper Pull (Rows / Pull-Ups)');
      if (!lowerHit) chainsFresh.push('Lower Body (Squats / RDLs / Walks)');

      const muscles = [];
      const addMuscle = (m) => { if (m && !muscles.includes(m)) muscles.push(m); };
      if (patterns.v_push) {
        addMuscle('Anterior & Lateral Deltoids');
        addMuscle('Triceps Brachii');
        addMuscle('Serratus Anterior & Rotator Cuff');
      }
      if (patterns.h_push) {
        addMuscle('Pectoralis Major/Minor');
        addMuscle('Anterior Deltoids');
        addMuscle('Triceps Brachii');
      }
      if (patterns.triceps_iso) addMuscle('Triceps Brachii');
      if (patterns.h_pull) {
        addMuscle('Latissimus Dorsi');
        addMuscle('Rhomboids & Mid/Lower Trapezius');
        addMuscle('Posterior Deltoids');
        addMuscle('Forearm & Grip Flexors');
      }
      if (patterns.biceps_iso) addMuscle('Biceps Brachii');
      if (patterns.hinge) {
        addMuscle('Gluteus Maximus');
        addMuscle('Hamstrings (Biceps Femoris/Semitendinosus)');
        addMuscle('Erector Spinae');
      }
      if (patterns.knee_dom) {
        addMuscle('Quadriceps (Vastus Medialis/Lateralis)');
        addMuscle('Gluteus Maximus');
        addMuscle('Adductors');
      }
      if (patterns.plyo) {
        addMuscle('Calves & Achilles Tendon Complex');
        addMuscle('Quadriceps (Vastus Medialis/Lateralis)');
        addMuscle('Hip Flexors (Iliopsoas)');
      }
      if (patterns.combat) {
        addMuscle('Anterior Deltoids & Serratus Anterior');
        addMuscle('Internal/External Obliques');
        addMuscle('Hip Flexors & Calves');
      }
      if (patterns.ruck) {
        addMuscle('Upper Trapezius & Scapular Stabilizers');
        addMuscle('Erector Spinae');
        addMuscle('Glutes & Calves');
      }
      if (patterns.run) {
        addMuscle('Gastrocnemius & Soleus (Calves)');
        addMuscle('Quadriceps & Hamstrings');
        addMuscle('Gluteus Medius');
      }
      if (patterns.walk) {
        addMuscle('Soleus & Gastrocnemius');
        addMuscle('Gluteus Medius');
        addMuscle('Postural Core Stabilizers');
      }
      if (patterns.core_carry) addMuscle('Core Stabilizers & Obliques');

      return {
        matchedCatalogFlow,
        performedMoves,
        patterns,
        chainsLoaded,
        chainsFresh,
        muscles,
        upperPushHit,
        upperPullHit,
        upperHit: upperPushHit || upperPullHit,
        lowerHit
      };
    }

    function getEgmWorkoutBreakdown(act, isToday, matchedPulse = null) {
      const pulsePatterns = (matchedPulse && typeof classifyPulseSessionPatterns === 'function')
        ? classifyPulseSessionPatterns(matchedPulse)
        : null;
      const pulseExtraText = matchedPulse
        ? ` ${matchedPulse.title || ''} ${(pulsePatterns && pulsePatterns.exerciseNames) ? pulsePatterns.exerciseNames.join(' ') : ''}`
        : '';
      const rawText = `${act.name || ''} ${act.subTitle || act.sub_title || ''} ${act.matched_exercises_summary || ''}${pulseExtraText}`;
      const text = rawText.toLowerCase();
      const parsed = parseWorkoutNoteDetails(rawText, act);
      const profile = _resolveWorkoutExerciseProfile(act, matchedPulse, pulsePatterns, rawText);
      const isKbFlowSession = Boolean(
        (pulsePatterns && pulsePatterns.isKbFlow)
        || (profile.matchedCatalogFlow && profile.matchedCatalogFlow.format === 'kb_flow')
        || /kb_flow_|kettlebell\s+flow|\bkb\s+flow\b/i.test(rawText)
      );
      const isHybridPlyoStrength = !isKbFlowSession && (
        (parsed.hasJumpRope && (parsed.hasKbSwing || parsed.hasHinge || parsed.hasSquat || parsed.hasPush || parsed.hasPull || profile.patterns.hinge || profile.patterns.knee_dom || profile.patterns.h_push))
        || Boolean(profile.matchedCatalogFlow && ['emom', 'amrap', 'for_time'].includes(profile.matchedCatalogFlow.format))
      );
      const isNativeStrengthAct = /strength/i.test(`${act.activity_type_key || ''} ${act.name || ''}`) || (Array.isArray(act.exercise_sets) && act.exercise_sets.length > 0);
      const isBodyCombat = parsed.hasBodyCombat && !isNativeStrengthAct && !isKbFlowSession && !profile.matchedCatalogFlow;
      const isStrength = isKbFlowSession
        || Boolean(pulsePatterns && pulsePatterns.isStrength)
        || text.includes('strength') || text.includes('barbell') || text.includes('lift') || text.includes('weight') || text.includes('gym') || text.includes('option_a') || text.includes('option a') || text.includes('hypertrophy') || text.includes('rdl') || text.includes('press') || parsed.hasHinge || parsed.hasSquat || parsed.hasPush || parsed.hasPull || profile.patterns.h_push || profile.patterns.v_push || profile.patterns.h_pull || profile.patterns.hinge || profile.patterns.knee_dom;
      const isJump = !isKbFlowSession && !isHybridPlyoStrength && (text.includes('jump') || text.includes('plyo') || text.includes('tuck') || text.includes('hop') || parsed.hasJumpRope);
      const isWalk = !isKbFlowSession && !isHybridPlyoStrength && !profile.matchedCatalogFlow && (text.includes('walk') || text.includes('stroll'));
      const isRuck = text.includes('ruck') || text.includes('pack');
      const isRun = !isKbFlowSession && !isHybridPlyoStrength && !isStrength && !isBodyCombat && /\b(run|running|sprint|jog|jogging|treadmill)\b/i.test(text);
      const isCardio = text.includes('cardio') || isRun;

      const flowChainsLoaded = profile.chainsLoaded.length > 0
        ? profile.chainsLoaded.slice()
        : (isKbFlowSession ? ['Kettlebell Full-Body Conditioning', 'Core & Trunk Bracing'] : []);
      const flowUpperHit = isKbFlowSession
        ? (profile.chainsLoaded.length > 0 ? profile.upperHit : true)
        : profile.upperHit;
      const movesDisplayStr = profile.performedMoves.length > 0
        ? profile.performedMoves.slice(0, 7).join(', ')
        : '';

      const skipCountStr = act.total_reps ? `${Number(act.total_reps).toLocaleString()} skips` : (text.includes('300') ? '300 jumps' : 'high-cadence plyo');
      const customNoteSummary = (parsed.sets && parsed.reps)
        ? `${parsed.sets}×${parsed.reps}${parsed.weightKg ? ` @ ${parsed.weightKg}kg` : ''} (${parsed.totalReps} total reps${parsed.tonnageKg ? ` • ${parsed.tonnageKg.toLocaleString()} kg volume` : ''})`
        : '';

      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const rawSubTitle = act.subTitle || act.sub_title || act.name || '';
      const safeSubTitle = esc(rawSubTitle);
      let recoveryPill = '';
      let primaryTakeaway = '';

      if (isToday) {
        if (isBodyCombat) {
          recoveryPill = '<span style="background:rgba(0,229,255,0.14); border:1px solid rgba(245,158,11,0.45); color:#38bdf8; font-size:10px; font-weight:800; padding:2px 7px; border-radius:5px;">🥊 Body Combat Conditioning • 12–18h Rotational &amp; Guard Recovery</span>';
          primaryTakeaway = `${act.calories} kcal active burn • High-velocity martial arts striking, rotational core torque &amp; dynamic guard/footwork conditioning (${esc(act.subTitle || act.sub_title || '')}).`;
        } else if (isKbFlowSession) {
          recoveryPill = '<span style="background:rgba(245,158,11,0.15); border:1px solid rgba(245,158,11,0.35); color:#f59e0b; font-size:10px; font-weight:800; padding:2px 7px; border-radius:5px;">⏳ 24–48h Full-Body KB Flow Recovery • In Progress</span>';
          const flowLabelToday = (pulsePatterns && pulsePatterns.flowName) || (profile.matchedCatalogFlow && profile.matchedCatalogFlow.name) || rawSubTitle || 'Kettlebell Flow';
          const loadedChainTxt = flowChainsLoaded.join(', ');
          primaryTakeaway = `${act.calories || 300} kcal active burn • ${esc(flowLabelToday)} loaded ${esc(loadedChainTxt)}${movesDisplayStr ? ` (${esc(movesDisplayStr)})` : ''}. Allow 24–48h before repeating heavy ${profile.upperPushHit && profile.upperPullHit ? 'upper push/pull or overhead work' : (profile.upperPushHit ? 'overhead pressing or upper push work' : (profile.upperPullHit ? 'heavy pulling or rows' : 'lower-body hinge or squat loading'))}.`;
        } else if (isHybridPlyoStrength) {
          const upperFreshHybrid = !profile.upperHit;
          recoveryPill = upperFreshHybrid
            ? '<span style="background:rgba(245,158,11,0.15); border:1px solid rgba(245,158,11,0.35); color:#f59e0b; font-size:10px; font-weight:800; padding:2px 7px; border-radius:5px;">⏳ 24–48h Posterior & Calf Recovery • Upper Body Fresh</span>'
            : '<span style="background:rgba(245,158,11,0.15); border:1px solid rgba(245,158,11,0.35); color:#f59e0b; font-size:10px; font-weight:800; padding:2px 7px; border-radius:5px;">⏳ 24–48h Hybrid Conditioning Recovery • In Progress</span>';
          if (movesDisplayStr) {
            primaryTakeaway = `${act.calories} kcal active burn • Hybrid conditioning across ${esc(movesDisplayStr)} (${esc(profile.chainsLoaded.join(', ') || 'full-body conditioning')}).`;
          } else {
            primaryTakeaway = `${act.calories} kcal active burn • ${act.total_reps ? Number(act.total_reps).toLocaleString() + ' Jump Rope skips + ' : ''}${parsed.sets && parsed.reps ? `${parsed.sets}×${parsed.reps}` : 'Ballistic'} ${parsed.weightKg ? `@ ${parsed.weightKg}kg ` : ''}KB Swings${parsed.totalReps ? ` (${parsed.totalReps} ballistic hinges${parsed.tonnageKg ? ` • ${parsed.tonnageKg.toLocaleString()} kg volume` : ''})` : ''}. Combines elastic Achilles/calf plyometrics with explosive posterior-chain hip power.`;
          }
        } else if (isStrength) {
          const strScopeSuffix = (profile.upperHit && !profile.lowerHit)
            ? ' (Upper Body)'
            : (profile.lowerHit && !profile.upperHit)
              ? ' (Lower Body)'
              : '';
          recoveryPill = `<span style="background:rgba(245,158,11,0.15); border:1px solid rgba(245,158,11,0.35); color:#f59e0b; font-size:10px; font-weight:800; padding:2px 7px; border-radius:5px;">⏳ 24–48h Recovery Window${strScopeSuffix} • In Progress</span>`;
          const strMovesTxt = movesDisplayStr ? `Logged ${esc(movesDisplayStr)} • ` : (customNoteSummary ? `Logged ${esc(customNoteSummary)} • ` : '');
          primaryTakeaway = `${act.calories || 320} kcal active burn • ${strMovesTxt}High mechanical tension across ${esc(profile.chainsLoaded.join(', ') || 'loaded resistance patterns')}. 24–48h required for myofibrillar protein synthesis and local recovery.`;
        } else if (isJump) {
          recoveryPill = '<span style="background:rgba(245,158,11,0.15); border:1px solid rgba(245,158,11,0.35); color:#f59e0b; font-size:10px; font-weight:800; padding:2px 7px; border-radius:5px;">⏳ 24–48h Recovery Window • In Progress</span>';
          primaryTakeaway = `${act.calories} kcal active burn • High eccentric tendon loading (${skipCountStr}) requiring 24–48h calf/Achilles & knee extensor recovery.`;
        } else if (isWalk) {
          recoveryPill = '<span style="background:rgba(0,229,255,0.12); border:1px solid rgba(0,229,255,0.35); color:var(--primary); font-size:10px; font-weight:800; padding:2px 7px; border-radius:5px;">✓ 0h Recovery Debt • Active Flush</span>';
          primaryTakeaway = `${act.calories} kcal active burn • Accelerated metabolic waste clearance with zero central nervous system fatigue.`;
        } else {
          recoveryPill = '<span style="background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.35); color:#38bdf8; font-size:10px; font-weight:800; padding:2px 7px; border-radius:5px;">⏳ 12–18h Recovery Window • In Progress</span>';
          primaryTakeaway = `${act.calories} kcal active burn • ${customNoteSummary ? `${customNoteSummary} • ` : ''}Stimulated myocardial stroke volume and expanded today's calorie runway.`;
        }
      } else {
        recoveryPill = isBodyCombat
          ? '<span style="background:rgba(0,229,255,0.10); border:1px solid rgba(245,158,11,0.35); color:#38bdf8; font-size:10px; font-weight:700; padding:2px 7px; border-radius:5px;">🥊 Body Combat Conditioning • ✓ Recovered</span>'
          : '<span style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.1); color:#a1a1aa; font-size:10px; font-weight:700; padding:2px 7px; border-radius:5px;">✓ Fully Recovered</span>';
        primaryTakeaway = isBodyCombat
          ? `${act.calories} kcal active burn • High-velocity martial arts striking, rotational core torque &amp; dynamic guard/footwork conditioning (${esc(act.subTitle || act.sub_title || '')}).`
          : isKbFlowSession
          ? `${act.calories || 300} kcal active burn • ${esc((pulsePatterns && pulsePatterns.flowName) || 'Kettlebell Flow')} (${esc(flowChainsLoaded.join(', '))}) recovery complete.`
          : isHybridPlyoStrength
          ? `${act.calories} kcal active burn • ${act.total_reps ? Number(act.total_reps).toLocaleString() + ' skips + ' : ''}${customNoteSummary || 'KB Swings'} fully remodeled; primed for high force output.`
          : isStrength
          ? `${act.calories || 320} kcal active burn • ${customNoteSummary ? `${customNoteSummary} • ` : ''}Myofibrillar protein synthesis and neuromuscular recovery complete; primed for high force output.`
          : isJump 
          ? `${act.calories} kcal burned (${skipCountStr}) • Tendons and calves fully remodeled; primed for high force output.`
          : `${act.calories} kcal active burn • Full physiological adaptation realized; zero residual fatigue debt.`;
      }

      let achievements = [];
      const prof = (typeof window !== 'undefined' && window.athleteProfile) ? window.athleteProfile : {};
      const liveState = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const safeCustomNote = esc(customNoteSummary);
      const lbmNum = (Number.isFinite(Number(prof.leanMassKg)) && Number(prof.leanMassKg) > 0) ? Number(prof.leanMassKg) : null;
      const lbmLabel = lbmNum !== null ? `${lbmNum.toFixed(2)} kg lean mass` : 'lean muscle mass';
      const protAnchor = (liveState.nutrition && Number(liveState.nutrition.protein_target_g) > 0) ? Number(liveState.nutrition.protein_target_g) : 200;

      if (isBodyCombat) {
        achievements.push(`<strong>High-Velocity Striking &amp; Rotational Core Power:</strong> Rapid kinetic-chain force transfer from rear-foot pivot through pelvic rotation to anterior deltoid/serratus punch extension and hip-flexor kick chambers.`);
        achievements.push(`<strong>Cardiovascular &amp; Glycolytic Conditioning:</strong> Avg HR ${esc(act.avgHr || '--')} bpm (Peak ${esc(act.maxHr || '--')} bpm). Repeated striking combinations drive VO2 stroke volume and lactate clearance without axial spinal compression.`);
        achievements.push(`<strong>Target Muscular Activation:</strong> Anterior/Lateral Deltoids (Boxer Guard), Serratus Anterior, External/Internal Obliques, Iliopsoas (Hip Flexors), Gastrocnemius/Soleus (Dynamic Footwork).`);
      } else if (isKbFlowSession) {
        const flowTitleDisp = (pulsePatterns && pulsePatterns.flowName) || (profile.matchedCatalogFlow && profile.matchedCatalogFlow.name) || rawSubTitle || 'Kettlebell Flow';
        const maxHrVal = Number(act.maxHr || 0);
        const hrMaxStr = maxHrVal > 0 ? ` (${Math.round((maxHrVal / 190) * 100)}% HRmax)` : '';
        achievements.push(`<strong>Continuous Kettlebell Density (${esc(flowTitleDisp)}):</strong> Loaded ${esc(flowChainsLoaded.join(', '))} through continuous weighted complexes rather than isolated steady-state cardio.`);
        if (movesDisplayStr) {
          const targetShort = profile.muscles.slice(0, 6).join(', ') || flowChainsLoaded.join(', ');
          achievements.push(`<strong>Executed Movements &amp; Muscular Work:</strong> ${esc(movesDisplayStr)} placed sustained time-under-tension on ${esc(targetShort)}.`);
        } else {
          achievements.push(`<strong>Kettlebell Work Capacity:</strong> Continuous kettlebell complexes built muscular endurance across ${esc(flowChainsLoaded.join(', '))} with forearm and trunk bracing.`);
        }
        achievements.push(`<strong>Cardiovascular &amp; Metabolic Expansion:</strong> Avg HR ${esc(act.avgHr || '--')} bpm (Peak ${esc(act.maxHr || '--')} bpm${hrMaxStr}) with ${esc(act.calories || 0)} kcal active burn driven by muscular work.`);
      } else if (isHybridPlyoStrength) {
        const setsN = Number(parsed.sets || 5);
        const repsN = Number(parsed.reps || 12);
        const totalRepsN = Number(parsed.totalReps || (setsN * repsN));
        const maxHrVal = Number(act.maxHr || 0);
        const hrMaxStr = maxHrVal > 0 ? ` (${Math.round((maxHrVal / 190) * 100)}% HRmax)` : '';
        if (movesDisplayStr) {
          achievements.push(`<strong>Hybrid Conditioning Movements Executed:</strong> Completed ${esc(movesDisplayStr)} across ${esc(profile.chainsLoaded.join(', ') || 'mixed conditioning patterns')}.`);
        } else {
          achievements.push(`<strong>Ballistic Posterior-Chain &amp; Hip Hinge Output:</strong> Completed ${setsN} sets × ${repsN} reps (${totalRepsN} total reps${parsed.weightKg ? ` @ ${parsed.weightKg}kg = ${(parsed.tonnageKg || 0).toLocaleString()} kg ballistic load` : ''}), recruiting ${esc(profile.muscles.slice(0, 5).join(', ') || 'gluteus maximus, hamstrings, calves, and core')} alongside ${act.total_reps ? Number(act.total_reps).toLocaleString() + ' jump rope skips' : 'cardio intervals'}.`);
        }
        achievements.push(`<strong>Cardiovascular &amp; Autonomic Priming:</strong> Avg HR ${esc(act.avgHr || '--')} bpm with interval peaks to ${esc(act.maxHr || '--')} bpm${hrMaxStr}. Aerobic TE ${Number(act.aerobicTe || 0).toFixed(1)} + Anaerobic TE ${Number(act.anaerobicTe || 0).toFixed(1)} drove both mitochondrial density and fast-twitch glycolytic power.`);
        achievements.push(`<strong>Metabolic &amp; Lean Mass Preservation:</strong> ${esc(act.calories || 0)} kcal active expenditure expanded today's calorie runway while loaded resistance signaled retention of your ${lbmLabel}.`);
      } else if (isStrength) {
        if (movesDisplayStr) {
          achievements.push(`<strong>Exercises Performed:</strong> Logged ${esc(movesDisplayStr)} — targeting ${esc(profile.chainsLoaded.join(', ') || 'strength patterns')}${customNoteSummary ? ` (${safeCustomNote})` : ''}.`);
        } else if (customNoteSummary) {
          achievements.push(`<strong>Annotated Volume &amp; Tonnage:</strong> Logged ${safeCustomNote} (${safeSubTitle}), delivering targeted mechanical tension.`);
        }
        achievements.push(`<strong>Mechanical Tension &amp; Lean Mass Preservation:</strong> Recruited high-threshold motor units across ${esc(profile.chainsLoaded.join(', ') || 'loaded resistance patterns')}. High mechanical load signals your endocrine system to preserve ${lbmLabel} while oxidizing fat in your deficit.`);
        achievements.push(`<strong>Metabolic &amp; EPOC Expansion:</strong> ${esc(act.calories || 0)} kcal active expenditure elevated excess post-exercise oxygen consumption (EPOC) for 12–24 hours, stimulating elevated mitochondrial respiration.`);
        const maxHrVal = Number(act.maxHr || 0);
        const hrMaxStr = maxHrVal > 0 ? ` (${Math.round((maxHrVal / 190) * 100)}% HRmax)` : '';
        achievements.push(`<strong>Cardiovascular &amp; Autonomic Priming:</strong> Avg HR ${esc(act.avgHr || '--')} bpm with interval peaks to ${esc(act.maxHr || '--')} bpm${hrMaxStr}. Aerobic TE ${Number(act.aerobicTe || 0).toFixed(1)} + Anaerobic TE ${Number(act.anaerobicTe || 0).toFixed(1)}.`);
      } else {
        if (customNoteSummary) {
          achievements.push(`<strong>Session Breakdown:</strong> Completed ${safeCustomNote} (${safeSubTitle}).`);
        }
        const maxHrVal = Number(act.maxHr || 0);
        const hrPctStr = maxHrVal > 0 ? `, ${Math.round((maxHrVal / 190) * 100)}% HRmax` : '';
        achievements.push(`<strong>Cardiovascular &amp; Aerobic Capacity:</strong> Avg HR ${esc(act.avgHr || '--')} bpm (Peak ${esc(act.maxHr || '--')} bpm${hrPctStr}). Aerobic TE ${Number(act.aerobicTe || 0).toFixed(1)} expanded myocardial stroke volume and mitochondrial capillary density in slow/fast oxidative fibers.`);
        achievements.push(`<strong>Metabolic Fat Loss Runway:</strong> ${esc(act.calories || 0)} kcal active expenditure dynamically expanded your daily calorie runway while protecting your ${(liveState.nutrition && Number(liveState.nutrition.deficit)) || 350} kcal deficit towards 15.0% body fat. Stimulates excess post-exercise oxygen consumption (EPOC) for 4–8 hours.`);
      }
      if (!isBodyCombat) {
        const benefitMusclesRaw = (act.benefits && (act.benefits.muscles || act.benefits.muscles_worked)) || '';
        const isGenericCardioBenefit = /slow-twitch oxidative fibers|cardiovascular myocardium/i.test(String(benefitMusclesRaw));
        let musclesRaw = '';
        if (profile.muscles.length > 0) {
          musclesRaw = profile.muscles.join(', ');
        } else if (benefitMusclesRaw && !(isGenericCardioBenefit && (isKbFlowSession || isStrength || isHybridPlyoStrength))) {
          musclesRaw = benefitMusclesRaw;
        } else if (isStrength) {
          musclesRaw = 'Unlinked Strength Session (link PULSE workout or annotate lifts for exercise-specific muscles)';
        } else {
          musclesRaw = 'Cardiovascular Myocardium, Core Stabilizers, Working Slow/Fast Oxidative Fibers';
        }
        achievements.push(`<strong>Target Muscular Activation:</strong> Recruited ${esc(musclesRaw)}.`);
      }

      let stressors = [];
      const athleteWt = (Number.isFinite(Number(prof.weightKg)) && Number(prof.weightKg) > 0) ? Number(prof.weightKg) : null;
      if (isBodyCombat) {
        stressors.push(`<strong>Shoulder Guard &amp; Rotational Oblique Endurance:</strong> Sustained isometric guard elevation and high-speed punch retraction create localized anterior deltoid and scapular stabilizer fatigue.`);
        stressors.push(`<strong>Dynamic Footwork &amp; Hip-Flexor Load:</strong> High-cadence directional agility and kick deceleration load the calves and iliopsoas with low-to-moderate joint shear.`);
      } else if (isKbFlowSession) {
        const stressTissues = [];
        if (profile.patterns.v_push || profile.patterns.triceps_iso) stressTissues.push('overhead shoulder & tricep stabilization');
        else if (profile.patterns.h_push) stressTissues.push('chest & tricep pressing fatigue');
        if (profile.patterns.h_pull) stressTissues.push('upper-back & forearm/grip endurance');
        if (profile.patterns.hinge) stressTissues.push('hip-hinge & posterior chain deceleration');
        if (profile.patterns.knee_dom) stressTissues.push('quad & knee-extensor tension');
        if (profile.patterns.core_carry) stressTissues.push('trunk & anti-rotation bracing');
        const tissueSummary = stressTissues.length > 0 ? stressTissues.join(', ') : 'multi-pattern kettlebell stabilization';
        stressors.push(`<strong>Targeted Kettlebell Fatigue:</strong> Loaded ${esc(flowChainsLoaded.join(', '))}${profile.chainsFresh.length > 0 && profile.chainsLoaded.length > 0 ? ` while sparing ${esc(profile.chainsFresh.join(' & '))}` : ''}.`);
        stressors.push(`<strong>Connective Tissue &amp; Metabolic Load:</strong> Primary local demand on ${esc(tissueSummary)}, alongside glycogen depletion &amp; electrolyte sweat loss (~500–800mg sodium).`);
      } else if (isHybridPlyoStrength) {
        const grfLabel = athleteWt ? ` (~${Math.round(athleteWt * 3.5)}–${Math.round(athleteWt * 4.5)} kg peak ground force)` : '';
        const repsLabel = parsed.totalReps || (parsed.sets && parsed.reps ? parsed.sets * parsed.reps : 'ballistic');
        if (movesDisplayStr) {
          stressors.push(`<strong>Hybrid Conditioning Load:</strong> ${esc(movesDisplayStr)} combined cardiovascular output with localized fatigue across ${esc(profile.chainsLoaded.join(', ') || 'loaded chains')}.`);
        } else {
          stressors.push(`<strong>Dual Plyometric + Ballistic Hinge Load:</strong> ${act.total_reps ? Number(act.total_reps).toLocaleString() + ' elastic skips' : 'Jump rope intervals'}${grfLabel} taxed the Achilles/patellar tendons, while ${repsLabel} ${parsed.weightKg ? parsed.weightKg + 'kg ' : ''}KB swings loaded eccentric hamstring deceleration and lumbar erectors.`);
        }
        if (!profile.upperHit) {
          stressors.push(`<strong>Targeted Local Fatigue (Upper Body Spared):</strong> Calves, ankles, and posterior hip hinge absorbed high mechanical work, whereas horizontal push (chest/shoulders/triceps) and upper-back pulling remain un-fatigued.`);
        } else if (profile.chainsFresh.length > 0) {
          stressors.push(`<strong>Pattern Fatigue Split:</strong> Direct work hit ${esc(profile.chainsLoaded.join(', '))}; ${esc(profile.chainsFresh.join(' & '))} remained largely unloaded.`);
        } else {
          stressors.push(`<strong>Full-Body Metabolic &amp; Joint Load:</strong> Both upper and lower patterns absorbed conditioning volume — replenish glycogen &amp; electrolytes (~500–800mg sodium).`);
        }
      } else if (isStrength) {
        const loadedScope = profile.chainsLoaded.length > 0 ? profile.chainsLoaded.join(', ') : 'the trained muscle groups';
        stressors.push(`<strong>Myofibrillar Microtrauma:</strong> Eccentric loading across ${esc(loadedScope)} caused localized muscle remodeling demand; hit ${protAnchor}g protein target for repair.`);
        if (profile.chainsFresh.length > 0 && profile.chainsLoaded.length > 0) {
          stressors.push(`<strong>Regional Fatigue Split:</strong> Primary mechanical stress stayed on ${esc(loadedScope)}, leaving ${esc(profile.chainsFresh.join(' & '))} fresh.`);
        } else {
          stressors.push(`<strong>Central Nervous System (CNS) Fatigue:</strong> Heavy mechanical loading taxes sympathetic pathways and neuromuscular junctions; parasympathetic tone dips temporarily.`);
        }
        const axialLoad = profile.patterns.knee_dom || profile.patterns.hinge || profile.patterns.v_push;
        stressors.push(`<strong>Connective Tissue Strain:</strong> ${axialLoad ? 'Spinal stabilizers, tendinous junctions, and joint capsules absorbed loaded force' : 'Upper-body tendinous junctions and joint capsules absorbed high tensile force'}; allow 24–48h before repeating heavy loading on ${esc(loadedScope)}.`);
      } else if (isJump) {
        const grfLabel = athleteWt ? ` (~${Math.round(athleteWt * 3.5)}–${Math.round(athleteWt * 4.5)} kg per landing at ${athleteWt.toFixed(1)} kg)` : '';
        stressors.push(`<strong>Joint & Tendon Impact:</strong> Peak eccentric ground reaction forces reached 3.5–4.5× bodyweight${grfLabel} across ${esc(skipCountStr)}. Created significant tensile strain on the patellar tendons and Achilles spring complex.`);
        stressors.push(`<strong>Neuromuscular Debt:</strong> High fast-twitch motor unit fatigue; temporary depletion of intramuscular phosphocreatine and localized calf stiffness.`);
      } else if (isWalk) {
        const walkForce = athleteWt ? ` (~1.2× bodyweight, ~${Math.round(athleteWt * 1.2)} kg per stride)` : ' (~1.2× bodyweight)';
        stressors.push(`<strong>Joint & Spinal Stress:</strong> Negligible ground reaction forces${walkForce}. Promoted knee/hip synovial fluid circulation and axial lumbar decompression with zero joint trauma.`);
        stressors.push(`<strong>Systemic Stress:</strong> Zero CNS or metabolic debt; promotes parasympathetic relaxation.`);
      } else if (isRun) {
        const modForce = athleteWt ? ` (~2.0–2.5× bodyweight, ~${Math.round(athleteWt * 2.0)}–${Math.round(athleteWt * 2.5)} kg per stride)` : ' (~2.0–2.5× bodyweight)';
        stressors.push(`<strong>Biomechanical Load:</strong> Rhythmic ground impacts${modForce} created moderate lower extremity fatigue and temporary synovial friction.`);
        stressors.push(`<strong>Metabolic & Electrolyte Loss:</strong> Moderate glycogen depletion in working muscles and perspiration sodium loss (~600–800mg). Temporary sympathetic nervous system elevation.`);
      } else {
        stressors.push(`<strong>Cardiovascular &amp; Metabolic Conditioning Load:</strong> Sustained elevated heart rate drove aerobic/glycolytic turnover and glycogen/electrolyte use without heavy axial joint impact.`);
        stressors.push(`<strong>Note on Unlinked Garmin HR Sessions:</strong> Garmin logged generic "${esc(act.name || 'Cardio')}" without movement breakdown — link or tag this session to track exact upper/lower muscle fatigue.`);
      }

      let recoveryProtocol = [];
      const protStatus = getLiveProteinTelemetry();
      const protStr = protStatus.achieved
        ? `${protStatus.logged}g already logged ✓ (Target surpassed)`
        : `${protStatus.logged}g logged / ${protStatus.target}g target • ${protStatus.remaining}g remaining`;
      const allExList = (typeof getAllExercises === 'function') ? getAllExercises() : [];
      const benchEx = allExList.find(e => e && e.id === 'barbell_bench_press') || null;
      const rowEx = allExList.find(e => e && e.id === 'barbell_pendlay_row') || null;
      const benchRx = (typeof getPrescribedLoad === 'function' && benchEx) ? getPrescribedLoad('barbell_bench_press', benchEx) : null;
      const rowRx = (typeof getPrescribedLoad === 'function' && rowEx) ? getPrescribedLoad('barbell_pendlay_row', rowEx) : null;
      const benchPrescribed = (benchRx && benchRx.weight !== undefined && benchRx.weight !== null)
        ? (typeof benchRx.weight === 'number' ? `${benchRx.weight}kg` : String(benchRx.weight))
        : 'prescribed';
      const rowPrescribed = (rowRx && rowRx.weight !== undefined && rowRx.weight !== null)
        ? (typeof rowRx.weight === 'number' ? `${rowRx.weight}kg` : String(rowRx.weight))
        : 'prescribed';
      const kbSwingsDone = (parsed.sets && parsed.reps) ? (parsed.sets * parsed.reps) : (parsed.totalReps || 'your');

      if (isBodyCombat) {
        recoveryProtocol.push(`<strong>Optimal Strength Pairing:</strong> Because Body Combat uses high-velocity unloaded striking, it pairs ideally as a warm-up or metabolic bookend around heavy low-rep Barbell Strength (` + (isToday ? `like your ${esc(benchPrescribed)} Bench &amp; ${esc(rowPrescribed)} Row block today` : `Bench/Squat/Row`) + `).`);
        recoveryProtocol.push(`<strong>Nutritional &amp; Guard Recovery:</strong> Hit your ${protStatus.target}g daily protein target (${protStr}) and replenish electrolytes to restore deltoid/oblique endurance.`);
      } else if (isKbFlowSession) {
        let upperMsg = '';
        if (profile.upperPushHit && profile.upperPullHit) {
          upperMsg = 'Upper body push/pull, shoulders, and grip were directly loaded in this flow — allow 24–48 hours before heavy barbell bench press, overhead pressing, or heavy rows.';
        } else if (profile.upperPushHit && !profile.upperPullHit) {
          upperMsg = 'Overhead shoulders, triceps, and lower-body patterns were directly loaded in this flow — allow 24–48 hours before heavy overhead pressing, bench press, or heavy squats; upper pulling (rows/pull-ups) remained largely unloaded.';
        } else if (profile.upperPullHit && !profile.upperPushHit) {
          upperMsg = 'Upper pulling (lats/back/grip) and hinge patterns were directly loaded — allow 24–48 hours before heavy rows or pull-ups; horizontal pressing remained unloaded.';
        } else {
          upperMsg = 'Posterior hinge and legs absorbed primary flow volume — allow 24–48 hours before heavy RDLs or squats while upper push/pull remain fresh.';
        }
        recoveryProtocol.push(`<strong>Recommended Recovery Window:</strong> ${upperMsg}`);
        recoveryProtocol.push(`<strong>Nutritional Action:</strong> Rehydrate with 500–750ml electrolytes and hit your ${protStatus.target}g daily protein target (${protStr}) to support connective tissue and muscle recovery.`);
        recoveryProtocol.push(`<strong>Optimal Next Session Pairing:</strong> Tomorrow: Easy Zone 1 / Zone 2 Recovery Walk or Mobility Flush${profile.chainsFresh.length > 0 && !(profile.upperHit && profile.lowerHit) ? ` (or light ${esc(profile.chainsFresh[0])} if readiness rebounds)` : ' — save heavy Barbell Strength for after a full 24–48h recovery window'}.`);
      } else if (isHybridPlyoStrength) {
        if (!profile.upperHit) {
          recoveryProtocol.push(`<strong>Kinetic Chain Recovery Status:</strong> Calves/Achilles and posterior hip hinge (hamstrings/glutes) were loaded today (allow 24–36h before high-volume ballistic hinging), while <strong>Upper Push (Bench/Overhead)</strong> and <strong>Upper Pull (Rows)</strong> remain <strong>100% fresh for tomorrow</strong>.`);
          recoveryProtocol.push(`<strong>Nutritional Action:</strong> Hit your ${protStatus.target}g daily protein target (${protStr}) and replenish electrolytes to support tendon collagen synthesis and hamstring remodeling.`);
          recoveryProtocol.push(`<strong>Optimal Tomorrow Pairing (Assuming Good Sleep):</strong> Heavy Upper Push/Pull Priority (Barbell Bench Press ${esc(benchPrescribed)} × 8, Pendlay Rows ${esc(rowPrescribed)} × 8, Z-Press) + Back Squats if calves feel fresh (keep RDL volume light since ${esc(kbSwingsDone)} ballistic KB swings already hit the hinge pattern).`);
        } else {
          recoveryProtocol.push(`<strong>Kinetic Chain Recovery Status:</strong> Direct conditioning volume hit ${esc(profile.chainsLoaded.join(', '))} (allow 24–48h before heavy reloading)${profile.chainsFresh.length > 0 ? `; ${esc(profile.chainsFresh.join(' & '))} remain fresh` : ''}.`);
          recoveryProtocol.push(`<strong>Nutritional Action:</strong> Hit your ${protStatus.target}g daily protein target (${protStr}) and replenish electrolytes.`);
          recoveryProtocol.push(`<strong>Optimal Tomorrow Pairing:</strong> ${profile.chainsFresh.length > 0 ? `Prioritize ${esc(profile.chainsFresh[0])} or an easy Zone 2 Recovery Walk.` : 'Easy Zone 2 Recovery Walk & mobility flush.'}`);
        }
      } else if (isStrength) {
        const loadedScope = profile.chainsLoaded.length > 0 ? profile.chainsLoaded.join(', ') : 'the same muscle groups';
        recoveryProtocol.push(`<strong>Recommended Recovery Window:</strong> 24–48 hours before another heavy resistance session on ${esc(loadedScope)}.`);
        recoveryProtocol.push(`<strong>Nutritional Action:</strong> Hit your ${protStatus.target}g daily protein target (${protStr}) and consume 3–4g sodium/electrolytes with 2.5L+ hydration.`);
        if (profile.upperHit && !profile.lowerHit) {
          recoveryProtocol.push(`<strong>Optimal Next Session Pairing:</strong> Lower-body hinge/squat work or Zone 2 walking is fresh tomorrow while upper body recovers.`);
        } else if (profile.lowerHit && !profile.upperHit) {
          recoveryProtocol.push(`<strong>Optimal Next Session Pairing:</strong> Upper-body push/pull (Bench Press ${esc(benchPrescribed)}, Rows ${esc(rowPrescribed)}) is fresh tomorrow while lower body recovers.`);
        } else {
          recoveryProtocol.push(`<strong>Optimal Next Session Pairing:</strong> Tomorrow: Easy Zone 1 / Zone 2 Recovery Walk (0h CNS Debt) or light active mobility.`);
        }
      } else if (isJump) {
        recoveryProtocol.push(`<strong>Recommended Recovery Window:</strong> 24–48 hours before heavy axial barbell squats or high-impact jumping to allow collagen remodeling in patellar tendons.`);
        recoveryProtocol.push(`<strong>Nutritional Action:</strong> Replenish with 500–750ml electrolyte fluid (sodium/potassium) and hit your ${protStatus.target}g protein anchor (${protStr}).`);
        recoveryProtocol.push(`<strong>Optimal Next Session Pairing:</strong> Upper body push/pull (bench press, dips, rows) or posterior chain hinges (RDLs) where knees remain completely offloaded.`);
      } else if (isWalk) {
        recoveryProtocol.push(`<strong>Recommended Recovery Window:</strong> 0 hours — walking actively flushes cellular waste and accelerates recovery for subsequent lifting.`);
        recoveryProtocol.push(`<strong>Nutritional Action:</strong> Maintain normal hydration.`);
        recoveryProtocol.push(`<strong>Optimal Next Session Pairing:</strong> Full clearance for heavy barbell strength or high-intensity conditioning.`);
      } else if (isRun) {
        recoveryProtocol.push(`<strong>Recommended Recovery Window:</strong> 12–18 hours before another hard cardiovascular running session. Upper body push and posterior chain hinges are clear if your upper body wasn't loaded.`);
        const _lbmVal = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.leanMassKg)) && Number(window.athleteProfile.leanMassKg) > 0)
          ? `${Number(window.athleteProfile.leanMassKg).toFixed(2)} kg `
          : '';
        recoveryProtocol.push(`<strong>Nutritional Action:</strong> Hydrate with 500ml water and ensure 30–40g post-workout protein to preserve that ${_lbmVal}lean muscle anchor (${protStr}).`);
        recoveryProtocol.push(`<strong>Optimal Next Session Pairing:</strong> Heavy Barbell Strength (Option A) once lower-leg fatigue settles.`);
      } else {
        recoveryProtocol.push(`<strong>Recommended Recovery Window:</strong> 12–24 hours based on exertion — use 🔗 Link Pulse or 🏷️ Tag Activity above if this watch HR recording accompanied resistance/kettlebell work so upper-body recovery updates accurately.`);
        const _lbmVal = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.leanMassKg)) && Number(window.athleteProfile.leanMassKg) > 0)
          ? `${Number(window.athleteProfile.leanMassKg).toFixed(2)} kg `
          : '';
        recoveryProtocol.push(`<strong>Nutritional Action:</strong> Hydrate with 500ml water and hit your ${protStatus.target}g daily protein target to preserve your ${_lbmVal}lean muscle anchor (${protStr}).`);
        recoveryProtocol.push(`<strong>Optimal Next Session Pairing:</strong> Judge morning HRV/readiness and local soreness before scheduling heavy Barbell Strength.`);
      }

      return {
        recoveryPill,
        primaryTakeaway,
        achievements,
        stressors,
        recoveryProtocol
      };
    }


    // ==================== PWA MOBILE INSTALLATION CONTROLLER ====================
    let deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      const banner = document.getElementById('pwaInstallBanner');
      if (banner) banner.style.display = 'flex';
      console.log('✓ PWA install prompt ready on mobile');
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      const banner = document.getElementById('pwaInstallBanner');
      if (banner) banner.style.display = 'none';
      showToast('🎉 PULSE installed to your home screen!');
    });

    function promptInstallApp() {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then((choiceResult) => {
          if (choiceResult.outcome === 'accepted') {
            showToast('✓ Installing PULSE to your phone...');
            const banner = document.getElementById('pwaInstallBanner');
            if (banner) banner.style.display = 'none';
          }
          deferredPrompt = null;
        });
      } else {
        if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) {
          showToast('✓ PULSE is already running in standalone app mode!');
        } else {
          showToast('Tap Chrome\'s 3 dots (⋮) at top right and choose "Install app"');
        }
      }
    }

    // BIOMECHANICAL INJURY PROTECTION & EXERCISE SWAP DATABASE
    const injuryRules = {
      lumbar: {
        icon: '🦴',
        title: 'Lower Back / Lumbar Spine Guardrail',
        joint: 'lumbar',
        swap: 'Compressive axial loading banned (no back squats, standing overhead barbell presses, or deficit deadlifts). Substituted with Chest-Supported Rows, Romanian Deadlifts with strict neutral spine, and Floor Press.',
        banned: ['Barbell Back Squats', 'Standing Overhead Barbell Press', 'Deficit Deadlifts', 'Tuck Jumps'],
        safe: ['Chest-Supported DB Rows', 'Barbell / DB Floor Press', 'Romanian Deadlifts (Tempo 3-1-1)', 'Glute Bridges'],
        decompression: 'McKenzie prone press-ups (10 reps), 90/90 diaphragmatic breathing with posterior pelvic tilt (2 mins), bird-dogs (3×8/side).'
      },
      shoulders: {
        icon: '💪',
        title: 'Shoulder / Rotator Cuff Guardrail',
        joint: 'shoulders',
        swap: 'Extreme end-range internal rotation & deep overhead clearance deloaded. Substituted with Floor Press (dead-stop at 45° elbow angle saves anterior capsule) and Chest-Supported Neutral Rows.',
        banned: ['Deep Dip Bar Dips (>90° elbow flexion)', 'Behind-the-Neck Press', 'Barbell Upright Rows', 'Kipping / Jerks'],
        safe: ['Barbell Floor Press', 'Neutral-Grip Dumbbell Press', 'Incline Chest-Supported Rows', 'Face Pulls'],
        decompression: 'Band pull-aparts (2×20), dead hangs from bar with passive scapular depression (3×30s), sleeper stretch (45s/side).'
      },
      knees: {
        icon: '🦵',
        title: 'Knee / Patellofemoral Guardrail',
        joint: 'knees',
        swap: 'High-impact ballistic ground reaction forces and deep quad-dominant forward knee shear eliminated. Shifted to pure Posterior Chain (Romanian Deadlifts, Hamstring Curls) and upper-body compound volume.',
        banned: ['Plyometric Tuck Jumps', 'Heavy Barbell Back Squats (>90° flexion)', 'Walking Lunges with forward knee excursion', 'Jump Rope Double-Unders'],
        safe: ['Barbell Romanian Deadlifts (Hips-back hinge)', 'Hip Thrusts / Glute Bridges', 'Barbell Floor Press', 'Incline Walking / Sled Drags'],
        decompression: 'Spanish Squat isometric hold (45s × 3 reps — reduces patellar tendon pain immediately via cortical inhibition), Couch stretch for rectus femoris (60s/side), soft tissue calf rolling.'
      },
      elbows: {
        icon: '🦾',
        title: 'Elbow / Epicondyle Tendon Guardrail',
        joint: 'elbows',
        swap: 'Terminal lockout under heavy shear and deep tricep flaring deloaded. Substituted with neutral-grip pressing, floor presses, and controlled eccentric dumbbell movements.',
        banned: ['Heavy Skull Crushers / French Press', 'Aggressive Tricep Dips with flaring elbows', 'Heavy Straight-Bar Curls'],
        safe: ['Neutral-Grip DB Floor Press', 'Hammer Curls with controlled tempo', 'Chest-Supported Row', 'Band Pushdowns'],
        decompression: 'Forearm flexor/extensor myofascial flossing, light high-rep band tricep extensions (2×30), eccentric wrist curls.'
      },
      wrists: {
        icon: '✋',
        title: 'Wrist / Carpal Joint Guardrail',
        joint: 'wrists',
        swap: 'Hyperextension wrist torque eliminated. Substituted with neutral-grip dumbbell floor presses, push-up handles, and strap-assisted rows.',
        banned: ['Heavy Straight-Bar Cleans / Front Squat Rack', 'Flat Palm Floor Push-ups if aggravated', 'Heavy Barbell Curls'],
        safe: ['Neutral-Grip DB Floor Press', 'Handle / Knuckle Push-ups', 'Trap Bar / Neutral Grip Pulls', 'Cable Presses'],
        decompression: 'Prayer stretch to reverse prayer (45s), wrist rolls, gentle forearm extensor massage.'
      },
      ankles: {
        icon: '🦶',
        title: 'Ankle / Achilles & Plantar Guardrail',
        joint: 'ankles',
        swap: 'Ballistic plyometrics and high-frequency calf impacts removed. Substituted with low-impact steady state cardio (Zone 2 incline treadmill / spin bike) and seated strength.',
        banned: ['Speed Rope Double-Unders', 'Tuck Jumps & Box Jumps', 'High-Speed Sprinting', 'Calf Jump Bounces'],
        safe: ['Incline Treadmill Walking (slow tempo)', 'Barbell Floor Press', 'Chest-Supported Rows', 'Seated Hamstring Work'],
        decompression: 'Soleus / gastrocnemius wall stretch (45s/side), plantar fascia tennis ball roll (2 mins), active ankle alphabet rotations.'
      }
    };

    // GOAL CONFIGURATOR & CUSTOM ARCHITECT CONTROLLER
    let currentGoalTab = 'presets';
    let currentCustomDeficit = 350;

    function openGoalModal() {
      const modal = document.getElementById('goalModal');
      if (modal) {
        modal.classList.add('open');
        document.querySelectorAll('.goal-option-card').forEach(c => c.classList.remove('selected'));
        const activeCard = document.getElementById(`opt_${currentGoalKey}`);
        if (activeCard) activeCard.classList.add('selected');
        updateCustomGoalArchitect();
        beep(600, 0.05);
      }
    }

    function closeGoalModal() {
      const modal = document.getElementById('goalModal');
      if (modal) {
        modal.classList.remove('open');
        beep(450, 0.05);
      }
    }

    function switchGoalTab(tabKey) {
      currentGoalTab = tabKey;
      const btnPresets = document.getElementById('btnGoalTabPresets');
      const btnCustom = document.getElementById('btnGoalTabCustom');
      const panelPresets = document.getElementById('panelGoalPresets');
      const panelCustom = document.getElementById('panelGoalCustom');

      if (tabKey === 'presets') {
        if (btnPresets) btnPresets.classList.add('active');
        if (btnCustom) btnCustom.classList.remove('active');
        if (panelPresets) panelPresets.classList.add('active');
        if (panelCustom) panelCustom.classList.remove('active');
      } else {
        if (btnCustom) btnCustom.classList.add('active');
        if (btnPresets) btnPresets.classList.remove('active');
        if (panelCustom) panelCustom.classList.add('active');
        if (panelPresets) panelPresets.classList.remove('active');
        updateCustomGoalArchitect();
      }
      beep(550, 0.04);
    }

    function setCustomDeficit(deficit) {
      currentCustomDeficit = deficit;
      [200, 350, 500].forEach(d => {
        const btn = document.getElementById('btnDeficit' + d);
        if (btn) {
          if (d === deficit) btn.classList.add('active');
          else btn.classList.remove('active');
        }
      });
      updateCustomGoalArchitect();
      beep(700, 0.04);
    }

    function updateCustomGoalArchitect() {
      const sliderBf = document.getElementById('sliderCustomBf');
      const sliderProtein = document.getElementById('sliderCustomProtein');
      if (!sliderBf || !sliderProtein) return;

      const targetBf = parseFloat(sliderBf.value) || 15.0;
      const targetProtein = parseInt(sliderProtein.value) || 200;

      const rawProfWt = window.athleteProfile ? Number(window.athleteProfile.weightKg) : NaN;
      let currentWeight = (Number.isFinite(rawProfWt) && rawProfWt > 0) ? rawProfWt : null;
      const bsw = document.getElementById('bodyScaleWeight');
      if (bsw) {
        const parsed = parseFloat(bsw.innerText);
        if (!isNaN(parsed) && parsed > 40) currentWeight = parsed;
      }
      const rawLbm = window.athleteProfile ? Number(window.athleteProfile.leanMassKg) : NaN;
      const leanMass = (Number.isFinite(rawLbm) && rawLbm > 0) ? rawLbm : null;

      const targetWeight = leanMass !== null ? (leanMass / (1 - (targetBf / 100))) : null;
      const fatToBurn = (currentWeight !== null && targetWeight !== null) ? Math.max(0, currentWeight - targetWeight) : null;
      const lbsToBurn = fatToBurn !== null ? fatToBurn * 2.20462 : null;
      const proteinPerKg = leanMass !== null ? (targetProtein / leanMass).toFixed(2) : null;
      const weeklyLoss = (currentCustomDeficit * 7) / 7700;
      const runwayWeeks = (weeklyLoss > 0 && fatToBurn !== null && fatToBurn > 0)
        ? (fatToBurn / weeklyLoss).toFixed(1)
        : (fatToBurn === 0 ? '0.0' : '--');

      const dispBf = document.getElementById('dispCustomBf');
      if (dispBf) dispBf.innerText = `${targetBf.toFixed(1)}%`;

      const dispProt = document.getElementById('dispCustomProtein');
      if (dispProt) dispProt.innerText = `${targetProtein}g`;

      const dispPpk = document.getElementById('dispProteinPerKg');
      if (dispPpk) dispPpk.innerText = proteinPerKg !== null ? `${proteinPerKg}g/kg Lean Mass` : '-- g/kg Lean Mass';

      const elTargetWt = document.getElementById('calcTargetWeight');
      if (elTargetWt) elTargetWt.innerText = targetWeight !== null ? `${targetWeight.toFixed(2)} kg` : '--';

      const elLbm = document.getElementById('calcLbmPreserved');
      if (elLbm) elLbm.innerText = leanMass !== null ? `${leanMass.toFixed(2)} kg Lean Mass` : 'Pending Renpho scan';

      const elFatBurn = document.getElementById('calcFatToBurn');
      if (elFatBurn) elFatBurn.innerText = fatToBurn !== null ? `${fatToBurn.toFixed(2)} kg` : '--';

      const elLbsBurn = document.getElementById('calcLbsToBurn');
      if (elLbsBurn) elLbsBurn.innerText = lbsToBurn !== null ? `${lbsToBurn.toFixed(1)} lbs pure fat` : '--';

      const elRunway = document.getElementById('calcRunwayWeeks');
      if (elRunway) elRunway.innerText = runwayWeeks === '--' ? '--' : `${runwayWeeks} Weeks`;

      const elLossRate = document.getElementById('calcDailyLossRate');
      if (elLossRate) elLossRate.innerText = `${weeklyLoss.toFixed(2)} kg/week`;
    }

    function setCustomGoalMacros(macros, opts = {}) {
      if (!macros || typeof macros !== 'object') return;
      if (typeof athleteGoals === 'undefined') return;
      const calories = Number(macros.calories) || 2092;
      const protein = Number(macros.protein) || 200;
      const carbs = Number(macros.carbs) || 251;
      const fat = Number(macros.fat) || 75;
      const deficit = Number(macros.deficit ?? -350);
      athleteGoals.custom = {
        id: 'custom',
        title: macros.title || `Custom Recomposition (${protein}g P)`,
        badge: macros.badge || 'CUSTOM',
        sub: macros.sub || `${calories} kcal • ${protein}g Protein Anchor`,
        calories,
        deficit,
        protein,
        carbs,
        fat,
        strategyTitle: macros.strategyTitle || 'Strategy: Custom Athlete Target',
        strategyDesc: macros.strategyDesc || `Target ${calories} kcal baseline with ${protein}g protein.`
      };
      try {
        localStorage.setItem('pulse_custom_goal_macros', JSON.stringify(athleteGoals.custom));
      } catch (e) {}
      if (!(opts && opts.fromBoot) && typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud({ custom_goal_macros: athleteGoals.custom });
      }
    }
    if (typeof window !== 'undefined') {
      window.setCustomGoalMacros = setCustomGoalMacros;
    }

    function applyCustomGoalArchitect() {
      const sliderBf = document.getElementById('sliderCustomBf');
      const sliderProtein = document.getElementById('sliderCustomProtein');
      const targetBf = parseFloat(sliderBf?.value) || 15.0;
      const targetProtein = parseInt(sliderProtein?.value) || 200;
      const rawLbm = window.athleteProfile ? Number(window.athleteProfile.leanMassKg) : NaN;
      const leanMass = (Number.isFinite(rawLbm) && rawLbm > 0) ? rawLbm : null;
      const rawProfWt = window.athleteProfile ? Number(window.athleteProfile.weightKg) : NaN;
      let currentWeight = (Number.isFinite(rawProfWt) && rawProfWt > 0) ? rawProfWt : null;
      const bsw = document.getElementById('bodyScaleWeight');
      if (bsw) {
        const parsed = parseFloat(bsw.innerText);
        if (!isNaN(parsed) && parsed > 40) currentWeight = parsed;
      }
      const targetWeight = leanMass !== null ? (leanMass / (1 - (targetBf / 100))) : null;
      const fatToBurn = (currentWeight !== null && targetWeight !== null) ? Math.max(0, currentWeight - targetWeight) : null;
      const baseCaloriesVal = Math.max(1200, Math.round(2442 - currentCustomDeficit));
      const macroTargets = (typeof computeMacroTargets === 'function')
        ? computeMacroTargets({
            baseCalories: baseCaloriesVal,
            activeCalories: 0,
            baseProtein: targetProtein,
            dietStrategy: (typeof activeDietStrategy !== 'undefined' ? activeDietStrategy : 'balanced'),
            carbCycleLevel: (typeof currentCarbCycleLevel !== 'undefined' ? currentCarbCycleLevel : 'mod'),
            customGoalMacros: { protein: targetProtein },
            goalKey: 'custom'
          })
        : null;
      const carbsVal = macroTargets ? macroTargets.carbs_target_g : Math.max(150, Math.round((baseCaloriesVal - (targetProtein * 4) - (75 * 9)) / 4));
      const fatVal = macroTargets ? macroTargets.fat_target_g : 75;
      const subText = (targetWeight !== null && fatToBurn !== null)
        ? `Target: ${targetWeight.toFixed(2)} kg • Fat to lose: ${fatToBurn.toFixed(2)} kg • ${targetProtein}g Protein Anchor`
        : (targetWeight !== null
          ? `Target: ${targetWeight.toFixed(2)} kg • ${targetProtein}g Protein Anchor`
          : `Target: ${targetBf.toFixed(1)}% BF • ${targetProtein}g Protein Anchor`);
      const lbmClause = leanMass !== null ? `${leanMass.toFixed(2)} kg Lean Mass` : 'your lean muscle mass';

      const customGoalObj = {
        id: "custom",
        title: `Custom ${targetBf.toFixed(1)}% Body Fat Architect`,
        badge: `${targetBf.toFixed(1)}% BF`,
        sub: subText,
        calories: baseCaloriesVal,
        deficit: -currentCustomDeficit,
        protein: targetProtein,
        carbs: carbsVal,
        fat: fatVal,
        strategyTitle: `Strategy: Custom ${targetBf.toFixed(1)}% Recomposition`,
        strategyDesc: `Preserving ${lbmClause} with a calibrated ${currentCustomDeficit} kcal deficit. Dynamic Garmin active burn expands your daily runway.`
      };
      setCustomGoalMacros(customGoalObj, { fromBoot: true });
      selectGoal('custom');
      const toastSuffix = targetWeight !== null ? ` (${targetWeight.toFixed(2)} kg)` : '';
      showToast(`🎯 Custom Goal Applied: Target ${targetBf.toFixed(1)}% Body Fat${toastSuffix}`);
    }

    // INJURY MANAGEMENT & AI BIOMECHANICAL ASSESSMENT ENGINE
    const _INJURY_JOINT_KEYS = ['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles'];
    let _injuriesSyncInFlight = 0;

    function normalizeAthleteInjuries(raw) {
      const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
      const cpIn = (src.chronic_profile && typeof src.chronic_profile === 'object' && !Array.isArray(src.chronic_profile)) ? src.chronic_profile : {};
      const cpOut = {};
      _INJURY_JOINT_KEYS.forEach((k) => {
        const entry = cpIn[k];
        if (entry && typeof entry === 'object' && entry.permanent) {
          cpOut[k] = {
            permanent: true,
            label: String(entry.label || k.charAt(0).toUpperCase() + k.slice(1)).slice(0, 120),
            laterality: String(entry.laterality || 'unspecified').slice(0, 20),
            notes: String(entry.notes || '').slice(0, 300)
          };
        }
      });
      const out = {
        lumbar: Boolean(src.lumbar || cpOut.lumbar),
        shoulders: Boolean(src.shoulders || cpOut.shoulders),
        knees: Boolean(src.knees || cpOut.knees),
        elbows: Boolean(src.elbows || cpOut.elbows),
        wrists: Boolean(src.wrists || cpOut.wrists),
        ankles: Boolean(src.ankles || cpOut.ankles),
        notes: typeof src.notes === 'string' ? src.notes.slice(0, 2000) : '',
        assessment: (src.assessment && typeof src.assessment === 'object') ? src.assessment : null,
        chronic_profile: cpOut,
        active_constraints: {},
        last_diagnostic_summary: (src.last_diagnostic_summary && typeof src.last_diagnostic_summary === 'object') ? src.last_diagnostic_summary : null,
        updated_at_ms: (typeof src.updated_at_ms === 'number' && Number.isFinite(src.updated_at_ms) && src.updated_at_ms >= 0) ? Math.round(src.updated_at_ms) : 0
      };
      const acIn = (src.active_constraints && typeof src.active_constraints === 'object' && !Array.isArray(src.active_constraints)) ? src.active_constraints : {};
      _INJURY_JOINT_KEYS.forEach((k) => {
        if (out[k] && acIn[k] && typeof acIn[k] === 'object') {
          out.active_constraints[k] = { ...acIn[k] };
        }
      });
      const jmIn = (src.joint_meta && typeof src.joint_meta === 'object' && !Array.isArray(src.joint_meta)) ? src.joint_meta : {};
      const jmOut = {};
      _INJURY_JOINT_KEYS.forEach((k) => {
        if (!out[k]) return;
        const entry = (jmIn[k] && typeof jmIn[k] === 'object') ? jmIn[k] : null;
        const fallbackSince = out.updated_at_ms > 0 ? out.updated_at_ms : 0;
        const sinceMs = (entry && typeof entry.since_ms === 'number' && Number.isFinite(entry.since_ms) && entry.since_ms >= 0)
          ? Math.round(entry.since_ms)
          : fallbackSince;
        const stage = (entry && entry.stage === 'light_retest') ? 'light_retest' : 'restricted';
        const jmItem = { since_ms: sinceMs, stage };
        if (entry && typeof entry.snoozed_until_ms === 'number' && Number.isFinite(entry.snoozed_until_ms) && entry.snoozed_until_ms > 0) {
          jmItem.snoozed_until_ms = Math.round(entry.snoozed_until_ms);
        }
        jmOut[k] = jmItem;
      });
      out.joint_meta = jmOut;
      return out;
    }
    if (typeof window !== 'undefined') {
      window.normalizeAthleteInjuries = normalizeAthleteInjuries;
      window._incrementInjuriesSync = () => { _injuriesSyncInFlight++; };
      window._decrementInjuriesSync = () => { _injuriesSyncInFlight = Math.max(0, _injuriesSyncInFlight - 1); };
    }

    function populateSymptomChip(chipText, jointKey) {
      const input = document.getElementById('injuryNotesInput');
      if (input) {
        input.value = chipText;
        input.focus();
      }
      if (typeof window !== 'undefined' && typeof window._setDiagInputMode === 'function') {
        window._setDiagInputMode('chip', false);
      }
      if (jointKey && !athleteInjuries[jointKey]) {
        toggleInjury(jointKey);
      }
      beep(720, 0.05);
    }

    function openInjuryModal() {
      athleteInjuries = normalizeAthleteInjuries(athleteInjuries);
      _INJURY_JOINT_KEYS.forEach(k => {
        const btn = document.getElementById('inj_btn_' + k);
        if (btn) {
          btn.classList.toggle('active', Boolean(athleteInjuries && athleteInjuries[k]));
          btn.classList.toggle('chronic-active', Boolean(athleteInjuries.chronic_profile && athleteInjuries.chronic_profile[k] && athleteInjuries.chronic_profile[k].permanent));
        }
      });
      const notesEl = document.getElementById('injuryNotesInput');
      if (notesEl) notesEl.value = (athleteInjuries && athleteInjuries.notes) || '';
      renderInjuryRules();
      if (typeof window.renderChronicProfileControls === 'function') window.renderChronicProfileControls();
      renderExistingInjuryAssessment();
      if (typeof window.initDiagnosticsUi === 'function') window.initDiagnosticsUi();
      const modal = document.getElementById('injuryModal');
      if (modal) modal.classList.add('open');
      beep(600, 0.05);
    }

    function closeInjuryModal() {
      if (typeof window.stopVoiceDictation === 'function') window.stopVoiceDictation(true);
      if (typeof window.cancelPendingDiagnostics === 'function') window.cancelPendingDiagnostics();
      const modal = document.getElementById('injuryModal');
      if (modal) modal.classList.remove('open');
      beep(450, 0.05);
    }

    function clearAllInjuries() {
      const nextInj = normalizeAthleteInjuries(athleteInjuries);
      const preserved = [];
      _INJURY_JOINT_KEYS.forEach(k => {
        const isPerm = Boolean(nextInj.chronic_profile && nextInj.chronic_profile[k] && nextInj.chronic_profile[k].permanent);
        nextInj[k] = isPerm;
        if (isPerm) {
          preserved.push(k);
        } else {
          if (nextInj.active_constraints) delete nextInj.active_constraints[k];
          if (nextInj.joint_meta) delete nextInj.joint_meta[k];
        }
        const btn = document.getElementById('inj_btn_' + k);
        if (btn) {
          btn.classList.toggle('active', isPerm);
          btn.classList.toggle('chronic-active', isPerm);
        }
      });
      nextInj.notes = '';
      nextInj.assessment = null;
      nextInj.last_diagnostic_summary = null;
      nextInj.updated_at_ms = Date.now();
      athleteInjuries = normalizeAthleteInjuries(nextInj);
      if (typeof window !== 'undefined') window._currentDiagnosticReport = null;

      const notesEl = document.getElementById('injuryNotesInput');
      if (notesEl) notesEl.value = '';
      const resultEl = document.getElementById('injuryAssessmentResult');
      if (resultEl) {
        resultEl.style.display = 'none';
        resultEl.innerHTML = '';
      }
      renderInjuryRules();
      if (typeof window.renderChronicProfileControls === 'function') window.renderChronicProfileControls();
      updateInjuryBadge();
      if (typeof renderTodayWorkoutVerdict === 'function') {
        try { renderTodayWorkoutVerdict(); } catch (e) {}
      }
      loadDailyArchetype(currentArchetypeKey || 'option_a');
      try {
        localStorage.setItem('pulse_athlete_injuries', JSON.stringify(athleteInjuries));
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        if (typeof window._incrementInjuriesSync === 'function') window._incrementInjuriesSync();
        Promise.resolve(fetcher('/api/athlete/injuries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(athleteInjuries)
        })).then(res => {
          if ((!res || !res.ok) && typeof enqueueOfflineWrite === 'function' && (!res || res.status >= 500 || res.status === 0)) {
            enqueueOfflineWrite('/api/athlete/injuries', athleteInjuries, 'POST');
          }
        }).catch(() => {
          if (typeof enqueueOfflineWrite === 'function') {
            enqueueOfflineWrite('/api/athlete/injuries', athleteInjuries, 'POST');
          }
        }).finally(() => {
          if (typeof window._decrementInjuriesSync === 'function') window._decrementInjuriesSync();
        });
      } catch (e) {
        if (typeof window._decrementInjuriesSync === 'function') window._decrementInjuriesSync();
      }
      beep(880, 0.1);
      showToast(
        preserved.length > 0
          ? '✓ Acute restrictions cleared (permanent chronic sensitivities kept)'
          : '✓ All restrictions removed. Full compound strength clearance active!'
      );
    }

    function toggleInjury(key) {
      athleteInjuries = normalizeAthleteInjuries(athleteInjuries);
      if (athleteInjuries.chronic_profile && athleteInjuries.chronic_profile[key] && athleteInjuries.chronic_profile[key].permanent && athleteInjuries[key]) {
        showToast('ℹ️ Permanent chronic sensitivity active — toggle off under Chronic Sensitivities below to remove');
        beep(380, 0.05);
        return;
      }
      athleteInjuries[key] = !athleteInjuries[key];
      athleteInjuries.joint_meta = athleteInjuries.joint_meta || {};
      if (!athleteInjuries[key]) {
        if (athleteInjuries.active_constraints) delete athleteInjuries.active_constraints[key];
        delete athleteInjuries.joint_meta[key];
      } else {
        athleteInjuries.joint_meta[key] = {
          since_ms: Date.now(),
          stage: 'restricted'
        };
      }
      athleteInjuries.updated_at_ms = Date.now();
      const btn = document.getElementById('inj_btn_' + key);
      if (btn) {
        btn.classList.toggle('active', Boolean(athleteInjuries[key]));
      }
      renderInjuryRules();
      updateInjuryBadge();
      beep(athleteInjuries[key] ? 440 : 660, 0.04);
    }

    function renderInjuryRules() {
      const list = document.getElementById('injuryRulesList');
      if (!list) return;
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const activeKeys = Object.keys(injuryRules).filter(k => athleteInjuries && athleteInjuries[k]);
      const constraintsMap = (athleteInjuries && athleteInjuries.active_constraints) || {};
      const chronicMap = (athleteInjuries && athleteInjuries.chronic_profile) || {};
      if (activeKeys.length === 0) {
        list.innerHTML = `
<div class="injury-clear-card">
            🛡️ All joints healthy. Full compound clearance active (Zero Restrictions).
</div>
        `;
      } else {
        const jm = (athleteInjuries && athleteInjuries.joint_meta) || {};
        list.innerHTML = activeKeys.map(k => {
          const isPerm = Boolean(chronicMap[k] && chronicMap[k].permanent);
          const ac = constraintsMap[k] || null;
          const jMeta = jm[k] || { stage: 'restricted', since_ms: 0 };
          const isRetest = jMeta.stage === 'light_retest';
          const daysActive = jMeta.since_ms > 0 ? Math.max(0, Math.floor((Date.now() - jMeta.since_ms) / 86400000)) : 0;
          const tags = [];
          if (isPerm) tags.push('<span class="injury-source-tag chronic">CHRONIC</span>');
          if (ac && ac.source === 'diagnostic') {
            tags.push('<span class="injury-source-tag triage">AI TRIAGE · ' + esc(String(ac.severity || 'moderate').toUpperCase()) + '</span>');
          }
          if (isRetest) {
            tags.push('<span class="injury-source-tag" style="background:rgba(56,189,248,0.16); color:#7dd3fc; border:1px solid rgba(56,189,248,0.4);">🧪 70% RE-TEST</span>');
          } else if (daysActive >= 1) {
            tags.push('<span class="injury-source-tag" style="background:rgba(255,255,255,0.06); color:var(--text-secondary);">Day ' + daysActive + '</span>');
          }
          const restrHtml = (ac && Array.isArray(ac.movement_restrictions) && ac.movement_restrictions.length > 0)
            ? '<div class="injury-rule-meta">Filtered patterns: ' + ac.movement_restrictions.map(r => esc(String(r).replace(/_/g, ' '))).join(', ') + '</div>'
            : '';
          const stageCtrlHtml = `
<div style="margin-top:6px; display:flex; gap:6px; flex-wrap:wrap;">
<button type="button" onclick="toggleJointRetestStage('${esc(k)}')" style="padding:3px 8px; font-size:10.5px; font-weight:700; border-radius:6px; cursor:pointer; border:1px solid ${isRetest ? 'rgba(245,158,11,0.45)' : 'rgba(56,189,248,0.45)'}; background:${isRetest ? 'rgba(245,158,11,0.14)' : 'rgba(56,189,248,0.12)'}; color:${isRetest ? '#fcd34d' : '#7dd3fc'};">
              ${isRetest ? '🛡️ Restore Full Guardrail' : '🧪 Test 70% Light Load'}
</button>
            ${!isPerm ? `<button type="button" onclick="handleInjuryCheckIn('${esc(k)}', 'clear')" style="padding:3px 8px; font-size:10.5px; font-weight:700; border-radius:6px; cursor:pointer; border:1px solid rgba(16,185,129,0.45); background:rgba(16,185,129,0.12); color:#34d399;">Cleared ✓</button>` : ''}
</div>
          `;
          return `
<div class="injury-rule-card">
<div class="injury-rule-title">
<span>` + injuryRules[k].icon + `</span> <span>` + esc(injuryRules[k].title) + `</span> ` + tags.join(' ') + `
</div>
<div class="injury-rule-body">
              ` + (isRetest ? 'Graded Return-to-Load active: restricted movements unlocked at ~70% load. Keep discomfort <= 2/10.' : esc(injuryRules[k].swap)) + `
</div>` + restrHtml + stageCtrlHtml + `
</div>
          `;
        }).join('');
      }
    }

    function analyzeAthleteInjury() {
      if (typeof window.runInjuryDiagnostics === 'function') {
        return window.runInjuryDiagnostics();
      }
      if (typeof showToast === 'function') showToast('⚠️ Diagnostics module initializing — please try again');
    }

    function renderAssessmentResultCard(data) {
      if (data && (Array.isArray(data.probable_causes) || data.needs_clarification !== undefined || data.adaptor_handoff !== undefined)) {
        if (typeof window.renderDiagnosticReportCard === 'function') {
          return window.renderDiagnosticReportCard(data);
        }
      }
      const container = document.getElementById('injuryAssessmentResult');
      if (!container || !data) return;

      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const liveState = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const g = liveState.garmin || {};
      const r = liveState.renpho || {};
      const liveSleep = data.sleepScore != null ? data.sleepScore : (g.sleep_score != null ? Number(g.sleep_score) : null);
      const liveSleepDur = data.sleepDurStr || g.sleep_duration || null;
      const liveRhr = data.rhr != null ? data.rhr : (g.resting_hr != null ? Number(g.resting_hr) : null);
      const liveProt = data.protTarget || (liveState.nutrition && Number(liveState.nutrition.protein_target_g)) || 200;
      const liveWater = data.waterPct != null ? data.waterPct : (r.water_pct != null ? Number(r.water_pct) : null);

      const sleepSummary = liveSleep !== null
        ? `Garmin Sleep Score of <strong>${esc(liveSleep)}</strong>${liveSleepDur ? ' (' + esc(liveSleepDur) + ')' : ''}`
        : `Latest Garmin sleep telemetry`;
      const rhrSummary = liveRhr !== null
        ? `and Resting HR of <strong>${esc(liveRhr)} bpm</strong>`
        : `and cardiac readiness trends`;
      const waterSummary = liveWater !== null
        ? `and <strong>${esc(liveWater.toFixed(1))}% body water</strong>`
        : `and daily hydration targets`;

      container.style.display = 'block';
      container.innerHTML = `
<div class="card diag-legacy-card">
<div class="diag-report-top">
<span class="diag-badge diag-badge-green">🟢 SYSTEMIC CNS CLEAR • 🛡️ LOCAL TISSUE DELOAD</span>
<span class="diag-meta-ts">${esc(data.timestamp || 'Live Ingested')}</span>
</div>
<div class="diag-legacy-title">${esc(data.statusTitle)}</div>
<div class="diag-legacy-copy">
<strong>Systemic Recovery:</strong> ${sleepSummary} ${rhrSummary} guide today's local mechanical load limits. Your systemic conditioning stays active; you do <em>not</em> need total rest, only targeted mechanical deloading of the affected tissue.
</div>
<div class="diag-legacy-swap">${esc(data.swapPrescription || '')}</div>
<div class="diag-io-grid">
<div class="diag-io-col diag-io-banned">
<div class="diag-io-label">🚫 ELIMINATED TODAY:</div>
<div class="diag-io-list">${(data.banned || []).slice(0, 3).map(b => '• ' + esc(b)).join('<br>')}</div>
</div>
<div class="diag-io-col diag-io-safe">
<div class="diag-io-label">✅ PRESCRIBED SWAPS:</div>
<div class="diag-io-list">${(data.safe || []).slice(0, 3).map(s => '• ' + esc(s)).join('<br>')}</div>
</div>
</div>
<details data-details-key="injury_biomech_breakdown" class="diag-details">
<summary class="diag-details-summary">
<span>📐 Full Biomechanical Breakdown &amp; Tissue Flossing Protocol</span>
<span>▾</span>
</summary>
<div class="diag-details-body">
<div>
<strong class="diag-sub-heading">1. Biomechanical Kinetic Chain Root Cause:</strong><br>
${esc(data.rootCauseText || '')}
</div>
<div>
<strong class="diag-sub-heading diag-sub-ok">2. Immediate 3-Minute Tissue Flossing Protocol:</strong><br>
${esc(data.decompression)}
</div>
<div>
<strong class="diag-sub-heading diag-sub-info">3. Tissue Remodeling &amp; Recovery Horizon:</strong><br>
Expected recovery to full compound tolerance: <strong>24–48 hours</strong> with impact deload. Your <strong>${esc(liveProt)}g daily protein anchor</strong> ${waterSummary} supply amino acids and synovial support for collagen remodeling.
</div>
</div>
</details>
</div>
      `;
    }

    function renderExistingInjuryAssessment() {
      if (typeof window !== 'undefined' && window._currentDiagnosticReport) {
        if (typeof window.renderDiagnosticReportCard === 'function') {
          window.renderDiagnosticReportCard(window._currentDiagnosticReport);
          return;
        }
      }
      if (athleteInjuries && athleteInjuries.assessment) {
        renderAssessmentResultCard(athleteInjuries.assessment);
      } else if (athleteInjuries && athleteInjuries.last_diagnostic_summary && typeof window.renderDiagnosticSummaryBanner === 'function') {
        window.renderDiagnosticSummaryBanner(athleteInjuries.last_diagnostic_summary);
      }
    }

    async function _persistAthleteInjuries(opts = {}) {
      athleteInjuries = normalizeAthleteInjuries(athleteInjuries);
      updateInjuryBadge();
      renderInjuryRules();

      try {
        localStorage.setItem('pulse_athlete_injuries', JSON.stringify(athleteInjuries));
      } catch(e) {}

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (typeof enqueueOfflineWrite === 'function') {
          enqueueOfflineWrite('/api/athlete/injuries', athleteInjuries, 'POST');
        }
      } else {
        _injuriesSyncInFlight++;
        try {
          const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
          const res = await fetcher('/api/athlete/injuries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(athleteInjuries)
          });
          const shouldQueue = (typeof _shouldQueueOfflineResponse === 'function')
            ? _shouldQueueOfflineResponse(res)
            : (!res || res.status >= 500 || res.status === 0);
          if ((!res || !res.ok) && shouldQueue && typeof enqueueOfflineWrite === 'function') {
            enqueueOfflineWrite('/api/athlete/injuries', athleteInjuries, 'POST');
          }
        } catch(e) {
          if (typeof enqueueOfflineWrite === 'function') {
            enqueueOfflineWrite('/api/athlete/injuries', athleteInjuries, 'POST');
          }
          console.warn('Could not persist injuries to backend:', e);
        } finally {
          _injuriesSyncInFlight = Math.max(0, _injuriesSyncInFlight - 1);
        }
      }

      if (!opts.silentClose && typeof closeInjuryModal === 'function') {
        closeInjuryModal();
      }
      if (typeof loadDailyArchetype === 'function') loadDailyArchetype(currentArchetypeKey || 'option_a');
      if (typeof renderTodayTrainingRecommendations === 'function') {
        try { renderTodayTrainingRecommendations(); } catch(e) {}
      }
      if (typeof renderCurrentExercise === 'function') renderCurrentExercise();
    }

    async function saveInjuries(opts = {}) {
      const notesEl = document.getElementById('injuryNotesInput');
      athleteInjuries = normalizeAthleteInjuries(athleteInjuries);
      if (notesEl) athleteInjuries.notes = notesEl.value;
      athleteInjuries.updated_at_ms = Date.now();
      await _persistAthleteInjuries(opts);
      beep(880, 0.15);
      showToast('🛡️ Injury profile updated & workouts autoregulated');
    }

    async function handleInjuryCheckIn(jointKey, action) {
      if (!_INJURY_JOINT_KEYS.includes(jointKey)) return;
      athleteInjuries = normalizeAthleteInjuries(athleteInjuries);
      if (!athleteInjuries[jointKey]) return;
      athleteInjuries.joint_meta = athleteInjuries.joint_meta || {};
      const nowMs = Date.now();

      if (action === 'clear') {
        if (athleteInjuries.chronic_profile && athleteInjuries.chronic_profile[jointKey] && athleteInjuries.chronic_profile[jointKey].permanent) {
          if (typeof showToast === 'function') showToast('ℹ️ Chronic restriction active — clear under Chronic Sensitivities in Joint Modal');
          return;
        }
        athleteInjuries[jointKey] = false;
        if (athleteInjuries.active_constraints) delete athleteInjuries.active_constraints[jointKey];
        delete athleteInjuries.joint_meta[jointKey];
        const btn = typeof document !== 'undefined' ? document.getElementById('inj_btn_' + jointKey) : null;
        if (btn) btn.classList.remove('active');
        athleteInjuries.updated_at_ms = nowMs;
        await _persistAthleteInjuries({ silentClose: true });
        if (typeof showToast === 'function') showToast(`✅ ${jointKey.charAt(0).toUpperCase() + jointKey.slice(1)} restriction cleared — full load restored`);
      } else if (action === 'retest') {
        const prev = athleteInjuries.joint_meta[jointKey] || { since_ms: nowMs };
        athleteInjuries.joint_meta[jointKey] = {
          since_ms: prev.since_ms || nowMs,
          stage: 'light_retest',
          snoozed_until_ms: nowMs + 3 * 86400000
        };
        athleteInjuries.updated_at_ms = nowMs;
        await _persistAthleteInjuries({ silentClose: true });
        if (typeof showToast === 'function') showToast(`🧪 Light Re-Test enabled (70% load) for ${jointKey}`);
      } else {
        const prev = athleteInjuries.joint_meta[jointKey] || { since_ms: nowMs };
        athleteInjuries.joint_meta[jointKey] = {
          since_ms: prev.since_ms || nowMs,
          stage: 'restricted',
          snoozed_until_ms: nowMs + 3 * 86400000
        };
        athleteInjuries.updated_at_ms = nowMs;
        await _persistAthleteInjuries({ silentClose: true });
        if (typeof showToast === 'function') showToast(`🛡️ Guardrail kept for ${jointKey} — will check in again in 3 days`);
      }
      beep(action === 'clear' ? 880 : 660, 0.08);
    }

    async function toggleJointRetestStage(jointKey) {
      if (!_INJURY_JOINT_KEYS.includes(jointKey)) return;
      athleteInjuries = normalizeAthleteInjuries(athleteInjuries);
      if (!athleteInjuries[jointKey]) return;
      athleteInjuries.joint_meta = athleteInjuries.joint_meta || {};
      const nowMs = Date.now();
      const prev = athleteInjuries.joint_meta[jointKey] || { since_ms: nowMs, stage: 'restricted' };
      const nextStage = prev.stage === 'light_retest' ? 'restricted' : 'light_retest';
      athleteInjuries.joint_meta[jointKey] = {
        since_ms: prev.since_ms || nowMs,
        stage: nextStage,
        ...(prev.snoozed_until_ms ? { snoozed_until_ms: prev.snoozed_until_ms } : {})
      };
      athleteInjuries.updated_at_ms = nowMs;
      await _persistAthleteInjuries({ silentClose: true });
      if (typeof showToast === 'function') {
        showToast(nextStage === 'light_retest'
          ? `🧪 Switched ${jointKey} to 70% Light Re-Test`
          : `🛡️ Restored full ${jointKey} guardrail`);
      }
      beep(700, 0.06);
    }
    if (typeof window !== 'undefined') {
      window.handleInjuryCheckIn = handleInjuryCheckIn;
      window.toggleJointRetestStage = toggleJointRetestStage;
    }

    function updateInjuryBadge() {
      const badge = document.getElementById('injuryStatusBadge');
      const bannerToday = document.getElementById('activeInjuryBannerToday');
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const activeCount = _INJURY_JOINT_KEYS.filter(k => athleteInjuries && athleteInjuries[k]).length;

      if (badge) {
        if (typeof badge.removeAttribute === 'function') {
          badge.removeAttribute('style');
        } else if (badge.style) {
          badge.style.background = '';
          badge.style.borderColor = '';
          badge.style.color = '';
        }
        if (activeCount === 0) {
          badge.innerHTML = '<span class="pill-dot green"></span> <span>Joints Clear</span>';
          badge.className = 'header-pill-btn';
        } else {
          badge.innerHTML = '<span class="pill-dot red"></span> <span>' + activeCount + ' Restriction' + (activeCount > 1 ? 's' : '') + '</span>';
          badge.className = 'header-pill-btn restriction-active';
        }
      }

      if (bannerToday) {
        if (activeCount === 0) {
          bannerToday.style.display = 'none';
          bannerToday.innerHTML = '';
        } else {
          const names = _INJURY_JOINT_KEYS
            .filter(k => athleteInjuries[k])
            .map(k => k.charAt(0).toUpperCase() + k.slice(1))
            .join(', ');
          const lds = athleteInjuries && athleteInjuries.last_diagnostic_summary;
          const isRed = Boolean(lds && lds.triage_level === 'red_seek_care');
          const jm = (athleteInjuries && athleteInjuries.joint_meta) || {};
          const cm = (athleteInjuries && athleteInjuries.chronic_profile) || {};
          const nowMs = Date.now();
          let checkInHtml = '';
          if (!isRed) {
            const retestJoints = _INJURY_JOINT_KEYS.filter(k => athleteInjuries[k] && jm[k] && jm[k].stage === 'light_retest');
            if (retestJoints.length > 0) {
              checkInHtml += retestJoints.map(k => {
                const jTitle = k.charAt(0).toUpperCase() + k.slice(1);
                return `
<div onclick="event.stopPropagation()" style="margin-top:8px; padding:7px 9px; border-radius:8px; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.35); display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; font-size:11px;">
<span style="color:#7dd3fc; font-weight:700;">🧪 ${esc(jTitle)} Light Re-Test (70% load)</span>
<span style="display:inline-flex; gap:5px;">
<button type="button" onclick="event.stopPropagation(); toggleJointRetestStage('${esc(k)}')" style="padding:3px 7px; font-size:10px; font-weight:700; border-radius:5px; border:1px solid rgba(245,158,11,0.45); background:rgba(245,158,11,0.14); color:#fcd34d; cursor:pointer;">Restore Guardrail</button>
<button type="button" onclick="event.stopPropagation(); handleInjuryCheckIn('${esc(k)}', 'clear')" style="padding:3px 7px; font-size:10px; font-weight:700; border-radius:5px; border:1px solid rgba(16,185,129,0.45); background:rgba(16,185,129,0.14); color:#34d399; cursor:pointer;">Cleared ✓</button>
</span>
</div>
                `;
              }).join('');
            }
            const dueCheckIns = _INJURY_JOINT_KEYS.filter(k => {
              if (!athleteInjuries[k]) return false;
              if (cm[k] && cm[k].permanent) return false;
              const meta = jm[k] || {};
              if (meta.stage === 'light_retest') return false;
              if (meta.snoozed_until_ms && nowMs < meta.snoozed_until_ms) return false;
              const sinceMs = meta.since_ms > 0 ? meta.since_ms : (athleteInjuries.updated_at_ms || 0);
              const daysActive = sinceMs > 0 ? Math.floor((nowMs - sinceMs) / 86400000) : 0;
              return daysActive >= 7;
            });
            if (dueCheckIns.length > 0) {
              checkInHtml += dueCheckIns.map(k => {
                const jTitle = k.charAt(0).toUpperCase() + k.slice(1);
                const meta = jm[k] || {};
                const sinceMs = meta.since_ms > 0 ? meta.since_ms : (athleteInjuries.updated_at_ms || 0);
                const daysActive = Math.max(7, Math.floor((nowMs - sinceMs) / 86400000));
                return `
<div onclick="event.stopPropagation()" style="margin-top:8px; padding:8px 9px; border-radius:8px; background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.38); display:flex; flex-direction:column; gap:6px; font-size:11px;">
<div style="color:#fde68a; font-weight:700;">⏱ ${esc(jTitle)} guardrail active ${daysActive} days — still sore, ready to test 70% load, or cleared?</div>
<div style="display:flex; gap:5px; flex-wrap:wrap;">
<button type="button" onclick="event.stopPropagation(); handleInjuryCheckIn('${esc(k)}', 'keep')" style="padding:3px 8px; font-size:10px; font-weight:700; border-radius:5px; border:1px solid rgba(255,255,255,0.2); background:rgba(255,255,255,0.06); color:#fff; cursor:pointer;">Still Sore</button>
<button type="button" onclick="event.stopPropagation(); handleInjuryCheckIn('${esc(k)}', 'retest')" style="padding:3px 8px; font-size:10px; font-weight:700; border-radius:5px; border:1px solid rgba(56,189,248,0.45); background:rgba(56,189,248,0.16); color:#7dd3fc; cursor:pointer;">Test 70% Load</button>
<button type="button" onclick="event.stopPropagation(); handleInjuryCheckIn('${esc(k)}', 'clear')" style="padding:3px 8px; font-size:10px; font-weight:700; border-radius:5px; border:1px solid rgba(16,185,129,0.45); background:rgba(16,185,129,0.16); color:#34d399; cursor:pointer;">Cleared ✓</button>
</div>
</div>
                `;
              }).join('');
            }
          }
          bannerToday.style.display = 'block';
          bannerToday.innerHTML = `
<div class="card injury-banner-card${isRed ? ' is-red-flag' : ''}" onclick="openInjuryModal()">
<div class="injury-banner-header">
<div class="injury-banner-title-wrap">
<span class="injury-banner-icon">🛡️</span>
<strong class="injury-banner-title">${isRed ? 'CLINICAL REST TRIAGE ACTIVE' : 'BIOMECHANICAL GUARDRAILS ACTIVE'}: ${esc(names.toUpperCase())}</strong>
</div>
<span class="injury-banner-cta">Triage &amp; Guardrails ❯</span>
</div>
<div class="injury-banner-body">
${isRed && lds && lds.summary_headline ? esc(lds.summary_headline) : 'Workouts automatically autoregulated to protect vulnerable joints. High-impact ballistic forces and contraindicated angles swapped for joint-safe volume.'}
</div>
${checkInHtml}
</div>
          `;
        }
      }
    }


    function selectGoal(goalKey, opts = {}) {
      const resolvedKey = (typeof athleteGoals !== 'undefined' && athleteGoals[goalKey]) ? goalKey : 'recomp';
      currentGoalKey = resolvedKey;
      const goal = (typeof athleteGoals !== 'undefined') ? athleteGoals[resolvedKey] : null;
      if (!goal) return;

      const hdrGoalEl = document.getElementById('hdrGoal');
      if (hdrGoalEl) hdrGoalEl.innerText = goal.badge;
      const todayGoalTitleEl = document.getElementById('todayGoalTitle');
      if (todayGoalTitleEl) todayGoalTitleEl.innerText = goal.title;
      const todayGoalSubEl = document.getElementById('todayGoalSub');
      if (todayGoalSubEl) todayGoalSubEl.innerText = goal.sub;

      if (typeof BAKED_LIVE_STATE !== 'undefined' && BAKED_LIVE_STATE) {
        if (!BAKED_LIVE_STATE.nutrition) BAKED_LIVE_STATE.nutrition = {};
        BAKED_LIVE_STATE.nutrition.base_calorie_target = goal.calories;
        BAKED_LIVE_STATE.nutrition.base_protein_target_g = goal.protein;
        BAKED_LIVE_STATE.nutrition.deficit = Math.round(-Number(goal.deficit ?? -350));
      }

      const activeBurn = (typeof getTodayActiveBurn === 'function') ? getTodayActiveBurn() : 0;
      const computedTargets = (typeof _resolveComputedFuelTargets === 'function')
        ? _resolveComputedFuelTargets({
            goalKey: resolvedKey,
            baseCalories: goal.calories,
            baseProtein: goal.protein,
            customGoalMacros: resolvedKey === 'custom' ? athleteGoals.custom : null
          })
        : ((typeof computeMacroTargets === 'function')
          ? computeMacroTargets({
              baseCalories: goal.calories,
              activeCalories: activeBurn,
              baseProtein: goal.protein,
              goalKey: resolvedKey,
              customGoalMacros: resolvedKey === 'custom' ? athleteGoals.custom : null
            })
          : null);
      const dynamicTarget = computedTargets
        ? computedTargets.calorie_target
        : ((typeof getCanonicalDailyCalorieTarget === 'function') ? getCanonicalDailyCalorieTarget() : (goal.calories + activeBurn));
      const macroProtein = computedTargets ? computedTargets.protein_target_g : goal.protein;
      const macroCarbs = computedTargets ? computedTargets.carbs_target_g : goal.carbs;
      const macroFat = computedTargets ? computedTargets.fat_target_g : goal.fat;
      const ftEl = document.getElementById('fuelTargetNum');
      if (ftEl) ftEl.innerHTML = `${dynamicTarget.toLocaleString()} <small style="font-size:13.5px; color:var(--lime);">+${activeBurn} kcal</small>`;
      const mpEl = document.getElementById('macroProtein');
      if (mpEl) mpEl.innerText = `${macroProtein}g`;
      const mcEl = document.getElementById('macroCarbs');
      if (mcEl) mcEl.innerText = `${macroCarbs}g`;
      const mfEl = document.getElementById('macroFat');
      if (mfEl) mfEl.innerText = `${macroFat}g`;
      const fst = document.getElementById('fuelStrategyTitle');
      if (fst) fst.innerText = goal.strategyTitle;
      const fsd = document.getElementById('fuelStrategyDesc');
      if (fsd) fsd.innerText = goal.strategyDesc;

      document.querySelectorAll('.goal-option-card').forEach(c => c.classList.remove('selected'));
      const optEl = document.getElementById(`opt_${resolvedKey}`);
      if (optEl) optEl.classList.add('selected');

      try {
        localStorage.setItem('pulse_current_goal', resolvedKey);
      } catch(e) {}

      if (typeof renderMyNetDiaryEngine === 'function') renderMyNetDiaryEngine();
      if (!(opts && opts.fromBoot)) {
        if (typeof syncClientPreferencesToCloud === 'function') {
          if (resolvedKey === 'custom' && athleteGoals.custom) {
            syncClientPreferencesToCloud({ goal_key: 'custom', custom_goal_macros: athleteGoals.custom });
          } else {
            syncClientPreferencesToCloud('goal_key');
          }
        }
        if (typeof closeGoalModal === 'function') closeGoalModal();
        if (typeof generateWorkoutFromGearAndGoal === 'function') generateWorkoutFromGearAndGoal();
        if (typeof showToast === 'function') showToast(`🎯 Active Target switched to ${goal.title}`);
      }
    }

    // RATIONALE MODAL
    function openRationaleModal() {
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const profile = presetProfiles[currentPreset] || presetProfiles.custom;
      const subEl = document.getElementById('modalRationaleSub');
      if (subEl) subEl.innerText = `Why this ${currentPreset.toUpperCase()} session was chosen for you`;
      const tagEl = document.getElementById('modalModalityTag');
      if (tagEl) tagEl.innerText = profile.badge.split('•')[1]?.trim() || "Dynamic Modality";
      const descEl = document.getElementById('modalModalityDesc');
      if (descEl) descEl.innerText = profile.summary;

      const listEl = document.getElementById('modalRationaleList');
      if (listEl) {
        listEl.innerHTML = '';
        activeWorkoutPlan.forEach((ex, idx) => {
          const item = document.createElement('div');
          item.style.cssText = 'background:var(--surface); border:1px solid var(--border); border-radius:6px; padding:4px 6px;';
          const wLabel = typeof ex.targetWeight === 'number' ? `${ex.targetWeight}kg` : ex.targetWeight;
          item.innerHTML = `
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1px;">
<strong style="font-size:13px; color:#fff;">${idx + 1}. ${esc(ex.name)}</strong>
<span style="font-size:11.5px; color:var(--lime); font-weight:800;">${esc(ex.setsCount)} × ${esc(ex.targetReps)} @ ${esc(wLabel)}</span>
</div>
<div style="font-size:12px; color:var(--cyan); line-height:1.25;">
              ${esc(ex.rationale || 'Selected for target biomechanical recruitment.')}
</div>
          `;
          listEl.appendChild(item);
        });
      }
      const modalEl = document.getElementById('rationaleModal');
      if (modalEl) modalEl.classList.add('open');
      beep(600, 0.05);
    }

    function closeRationaleModal() {
      document.getElementById('rationaleModal').classList.remove('open');
      beep(450, 0.05);
    }

    // DYNAMIC SYNC DATE FORMATTER
    function formatSyncDate(dateStr, lastSyncedStr) {
      try {
        let d = null;
        if (dateStr && typeof dateStr === 'string' && dateStr.includes('-')) {
          const p = dateStr.split('-');
          if (p.length === 3) {
            d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
          }
        }
        if (!d && lastSyncedStr) {
          d = new Date(lastSyncedStr);
        }
        if (!d || isNaN(d.getTime())) {
          d = new Date();
        }
        const today = new Date();
        const isToday = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
        const yesterday = new Date(today);
        yesterday.setDate(today.getDate() - 1);
        const isYesterday = d.getFullYear() === yesterday.getFullYear() && d.getMonth() === yesterday.getMonth() && d.getDate() === yesterday.getDate();

        const weekday = d.toLocaleDateString('en-GB', { weekday: 'short' });
        const day = d.getDate();
        const month = d.toLocaleDateString('en-GB', { month: 'short' });

        if (isToday) return `Today • ${weekday} ${day} ${month}`;
        if (isYesterday) return `Yesterday • ${weekday} ${day} ${month}`;
        return `${weekday} ${day} ${month}`;
      } catch(e) {
        return 'Live Synced';
      }
    }

    function updateAthleteProfileFromState(state) {
      if (!state) return;
      if (!window.athleteProfile) {
        window.athleteProfile = {
          weightKg: null,
          bodyFatPct: null,
          leanMassKg: null,
          targetBfPct: 15.0,
          targetWeightKg: null,
          fatToLoseKg: null,
          restingHr: null,
          sleepScore: null,
          readiness: null
        };
      }
      if (state.athlete) {
        const a = state.athlete;
        if (a.weight_kg != null) window.athleteProfile.weightKg = Number(a.weight_kg);
        if (a.body_fat_pct != null) window.athleteProfile.bodyFatPct = Number(a.body_fat_pct);
        if (a.lean_mass_kg != null) window.athleteProfile.leanMassKg = Number(a.lean_mass_kg);
        if (a.target_weight_kg != null) window.athleteProfile.targetWeightKg = Number(a.target_weight_kg);
        if (a.fat_to_lose_kg != null) window.athleteProfile.fatToLoseKg = Number(a.fat_to_lose_kg);
        if (a.target_body_fat_pct != null) window.athleteProfile.targetBfPct = Number(a.target_body_fat_pct);
      }
      if (state.renpho) {
        const r = state.renpho;
        if (r.weight_kg !== undefined && r.weight_kg !== null) window.athleteProfile.weightKg = Number(r.weight_kg);
        if (r.body_fat_pct !== undefined && r.body_fat_pct !== null) window.athleteProfile.bodyFatPct = Number(r.body_fat_pct);
        if (r.lean_mass_kg !== undefined && r.lean_mass_kg !== null) window.athleteProfile.leanMassKg = Number(r.lean_mass_kg);
        if (r.target_weight_at_15pct !== undefined && r.target_weight_at_15pct !== null) {
          window.athleteProfile.targetWeightKg = Number(r.target_weight_at_15pct);
        } else if (r.target_weight_kg !== undefined && r.target_weight_kg !== null) {
          window.athleteProfile.targetWeightKg = Number(r.target_weight_kg);
        }
        if (r.fat_to_lose_kg !== undefined && r.fat_to_lose_kg !== null) window.athleteProfile.fatToLoseKg = Number(r.fat_to_lose_kg);
      }
      if (state.garmin) {
        const g = state.garmin;
        if (g.resting_hr !== undefined && g.resting_hr !== null) window.athleteProfile.restingHr = Number(g.resting_hr);
        if (g.sleep_score !== undefined && g.sleep_score !== null) window.athleteProfile.sleepScore = Number(g.sleep_score);
        if (g.training_readiness !== undefined && g.training_readiness !== null) window.athleteProfile.readiness = Number(g.training_readiness);
      }

      // Check if manual weigh-in was saved today and renpho data is older
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
      const manualScaleDate = localStorage.getItem('pulse_manual_scale_date');
      const savedWt = localStorage.getItem('pulse_athlete_weight');
      const savedBf = localStorage.getItem('pulse_athlete_bf');
      const isManualToday = manualScaleDate === todayIso;
      const renphoLastSynced = (state && state.renpho && state.renpho.last_synced) ? String(state.renpho.last_synced).slice(0, 10) : '';
      const renphoIsOlder = !renphoLastSynced || renphoLastSynced < todayIso;

      if (isManualToday && renphoIsOlder && savedWt) {
        const pWt = parseFloat(savedWt);
        const pBf = parseFloat(savedBf) || window.athleteProfile.bodyFatPct;
        const lbm = Number.isFinite(Number(window.athleteProfile.leanMassKg)) ? Number(window.athleteProfile.leanMassKg) : (Number.isFinite(pWt) && Number.isFinite(pBf) ? parseFloat((pWt * (1 - pBf / 100)).toFixed(2)) : null);
        const targetWt = Number.isFinite(Number(window.athleteProfile.targetWeightKg))
          ? Number(window.athleteProfile.targetWeightKg)
          : (lbm !== null ? parseFloat((lbm / 0.85).toFixed(2)) : null);
        const fatToBurn = (targetWt !== null && Number.isFinite(pWt)) ? parseFloat(Math.max(0, pWt - targetWt).toFixed(2)) : null;
        if (Number.isFinite(pWt)) window.athleteProfile.weightKg = pWt;
        if (Number.isFinite(pBf)) window.athleteProfile.bodyFatPct = pBf;
        if (lbm !== null) window.athleteProfile.leanMassKg = lbm;
        if (targetWt !== null) window.athleteProfile.targetWeightKg = targetWt;
        if (fatToBurn !== null) window.athleteProfile.fatToLoseKg = fatToBurn;
      }

      const prof = window.athleteProfile;
      const hasWt = Number.isFinite(Number(prof.weightKg)) && Number(prof.weightKg) > 0;
      const hasBf = Number.isFinite(Number(prof.bodyFatPct)) && Number(prof.bodyFatPct) > 0;
      const hasLbm = Number.isFinite(Number(prof.leanMassKg)) && Number(prof.leanMassKg) > 0;
      const hasTargetWt = Number.isFinite(Number(prof.targetWeightKg)) && Number(prof.targetWeightKg) > 0;
      const hasFatLoss = Number.isFinite(Number(prof.fatToLoseKg)) && Number(prof.fatToLoseKg) >= 0;
      const hasRhr = Number.isFinite(Number(prof.restingHr)) && Number(prof.restingHr) > 0;

      // Dynamically update Body-tab / Today-tab elements
      const elTargetWt = document.getElementById('bodyTargetWeightNum');
      if (elTargetWt) elTargetWt.innerHTML = hasTargetWt ? `${Number(prof.targetWeightKg).toFixed(2)} <small style="font-size:13px; font-weight:500; color:var(--primary);">kg</small>` : `-- <small style="font-size:13px; font-weight:500; color:var(--primary);">kg</small>`;

      const elLbmProtected = document.getElementById('bodyLeanMassProtected');
      if (elLbmProtected) elLbmProtected.innerText = hasLbm ? `Lean Mass: ${Number(prof.leanMassKg).toFixed(2)} kg Protected` : 'Lean Mass: Pending Sync';

      const elCoachLbm = document.getElementById('coachBriefingLbm');
      if (elCoachLbm) elCoachLbm.innerText = hasLbm ? `${Number(prof.leanMassKg).toFixed(1)}kg Pure Lean Muscle` : 'Lean Muscle Mass';

      const elNormLbm = document.getElementById('normLbmVal');
      if (elNormLbm) {
        if (hasLbm) {
          const lbmN = Number(prof.leanMassKg);
          const lbs = (lbmN * 2.20462).toFixed(1);
          elNormLbm.innerText = `${lbmN.toFixed(2)} kg (${lbs} lbs)`;
        } else {
          elNormLbm.innerText = '--';
        }
      }

      const elCoachBody = document.getElementById('coachBriefingBody');
      if (elCoachBody) {
        if (hasWt && hasLbm) {
          const wt = Number(prof.weightKg).toFixed(1);
          const lbm = Number(prof.leanMassKg).toFixed(2);
          const fatLoss = hasFatLoss ? Number(prof.fatToLoseKg).toFixed(2) : '--';
          const rhr = hasRhr ? Math.round(Number(prof.restingHr)) : '--';
          elCoachBody.innerHTML = `At <strong>${wt} kg</strong>, standard medical BMI tables lazily categorize you as "overweight," completely failing to recognize that <strong>${lbm} kg is pure fat-free lean muscle mass</strong>. You have the athletic frame of a high-level decathlete or rugby back. You are already in the top 15% for body composition and top 1% for cardiovascular stroke volume (${rhr} bpm RHR). Your target of shedding <strong>${fatLoss} kg fat</strong> is not a drastic cut — it is precision tuning to reveal your muscular definition while protecting your joints.`;
        } else {
          elCoachBody.innerText = 'Sync Renpho scale and Garmin telemetry to unlock personalized lean-mass & cardiovascular composition analysis.';
        }
      }

      const elNormBfNote = document.getElementById('normBfNote');
      if (elNormBfNote) {
        const targetBf = (Number.isFinite(Number(prof.targetBfPct)) ? Number(prof.targetBfPct) : 15.0).toFixed(1);
        if (hasBf && hasFatLoss) {
          const bf = Number(prof.bodyFatPct).toFixed(1);
          const fatLoss = Number(prof.fatToLoseKg).toFixed(2);
          elNormBfNote.innerHTML = `Average adult range is <strong>24%-28% body fat</strong>. Your ${bf}% places you firmly in the fit/athletic tier. You are only <strong>${fatLoss} kg</strong> away from your ${targetBf}% milestone!`;
        } else {
          elNormBfNote.innerHTML = 'Average adult range is 24%-28% body fat; sync Renpho scale telemetry to track progress toward your target milestone.';
        }
      }
    }

    function recordDailyBiometricSnapshot(state) {
      if (!state) return;
      try {
        const g = state.garmin || {};
        const r = state.renpho || {};
        const dateStr = state.date || (typeof getLocalDateStr === 'function' ? getLocalDateStr() : new Date().toISOString().split('T')[0]);
        const raw = localStorage.getItem('pulse_daily_biometrics_history');
        const list = raw ? JSON.parse(raw) : [];
        const entry = {
          date: dateStr,
          body_battery: g.body_battery !== undefined ? Number(g.body_battery) : null,
          resting_hr: g.resting_hr !== undefined ? Number(g.resting_hr) : null,
          sleep_score: g.sleep_score !== undefined ? Number(g.sleep_score) : null,
          readiness: g.training_readiness !== undefined ? Number(g.training_readiness) : null,
          weight_kg: r.weight_kg !== undefined ? Number(r.weight_kg) : null
        };
        const idx = list.findIndex(item => item.date === dateStr);
        if (idx >= 0) list[idx] = { ...list[idx], ...Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== null)) };
        else list.push(entry);
        list.sort((a, b) => String(a.date).localeCompare(String(b.date)));
        localStorage.setItem('pulse_daily_biometrics_history', JSON.stringify(list.slice(-14)));
      } catch(e) {}
    }

    function buildSparklineSvg(values, color) {
      const clean = values.filter(v => typeof v === 'number' && !isNaN(v));
      if (clean.length < 2) {
        return `<svg viewBox="0 0 100 28" style="width:100%; height:28px; overflow:visible;"><line x1="2" y1="14" x2="98" y2="14" stroke="${color}" stroke-width="1.8" stroke-dasharray="3 3" opacity="0.5"/></svg>`;
      }
      const min = Math.min(...clean);
      const max = Math.max(...clean);
      const span = (max - min) || 1;
      const pts = clean.map((v, i) => {
        const x = 4 + (i / (clean.length - 1)) * 92;
        const y = 24 - ((v - min) / span) * 18;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      });
      const lastPt = pts[pts.length - 1].split(',');
      const areaPts = `4,26 ${pts.join(' ')} 96,26`;
      return `<svg viewBox="0 0 100 28" style="width:100%; height:28px; overflow:visible;">
<polygon points="${areaPts}" fill="${color}" opacity="0.12" />
<polyline fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${pts.join(' ')}" />
<circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="3.2" fill="${color}" />
</svg>`;
    }

    function renderBiometricSparklines() {
      const cards = [
        document.getElementById('todayBiometricSparklinesCard'),
        document.getElementById('biometricSparklinesCard')
      ].filter(Boolean);
      if (cards.length === 0) return;

      let hist = [];
      try {
        const raw = localStorage.getItem('pulse_daily_biometrics_history');
        if (raw) hist = JSON.parse(raw);
      } catch(e) {}
      if (!Array.isArray(hist)) hist = [];

      const g = (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin) || {};
      const r = (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.renpho) || {};
      const curBb = (g.body_battery != null && Number.isFinite(Number(g.body_battery))) ? Number(g.body_battery) : null;
      const curRhr = (g.resting_hr != null && Number.isFinite(Number(g.resting_hr))) ? Number(g.resting_hr) : null;
      const curSleep = (g.sleep_score != null && Number.isFinite(Number(g.sleep_score))) ? Number(g.sleep_score) : null;
      const curWt = (r.weight_kg != null && Number.isFinite(Number(r.weight_kg))) ? Number(r.weight_kg) : null;

      const todayKey = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      const liveEntry = {
        date: todayKey,
        body_battery: curBb,
        resting_hr: curRhr,
        sleep_score: curSleep,
        weight_kg: curWt
      };
      if (hist.length === 0) {
        hist = [liveEntry];
      } else if (hist[hist.length - 1].date === todayKey) {
        hist[hist.length - 1] = { ...hist[hist.length - 1], ...liveEntry };
      } else {
        hist.push(liveEntry);
      }

      const recent7 = hist.slice(-7);

      const metrics = [
        { key: 'body_battery', label: 'Body Battery', unit: '%', color: 'var(--violet-text)' },
        { key: 'resting_hr', label: 'Resting HR', unit: ' bpm', color: '#f97316' },
        { key: 'sleep_score', label: 'Sleep Score', unit: '', color: '#00e5ff' },
        { key: 'weight_kg', label: 'Scale Weight', unit: ' kg', color: '#10b981' }
      ];

      const tilesHtml = metrics.map(m => {
        const vals = recent7.map(d => d[m.key]).filter(v => typeof v === 'number' && !isNaN(v));
        const latest = vals.length ? vals[vals.length - 1] : '--';
        const first = vals.length >= 2 ? vals[0] : null;
        const delta = (typeof latest === 'number' && typeof first === 'number') ? +(latest - first).toFixed(1) : null;
        const deltaStr = delta === null ? '7d' : (delta > 0 ? `+${delta}${m.unit}` : `${delta}${m.unit}`);
        return `
<div style="background:var(--surface-elevated); border:1px solid var(--border); border-radius:10px; padding:8px 10px;">
<div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:4px;">
<span style="font-size:10.5px; font-weight:700; color:var(--text-muted);">${m.label}</span>
<span style="font-size:11.5px; font-weight:800; color:#fff;">${latest}${latest !== '--' ? m.unit : ''}</span>
</div>
            ${buildSparklineSvg(vals, m.color)}
<div style="font-size:9.5px; color:var(--text-secondary); margin-top:2px; display:flex; justify-content:space-between;">
<span>7-day trend</span>
<span style="color:${m.color}; font-weight:700;">${deltaStr}</span>
</div>
</div>
        `;
      }).join('');

      const html = `
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
<strong style="font-size:11.5px; color:#fff; letter-spacing:0.02em;">📈 7-DAY BIOMETRIC SPARKLINES</strong>
<span style="font-size:10px; color:var(--cyan); font-weight:700;">Live 7d Curve</span>
</div>
<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">${tilesHtml}</div>
      `;
      cards.forEach(c => { c.innerHTML = html; });
    }
    window.renderBiometricSparklines = renderBiometricSparklines;

    let _lastAnalyticsFetchMs = 0;

    function formatRelativeMinutes(ageMin) {
      if (ageMin === null || ageMin === undefined || !Number.isFinite(Number(ageMin))) return 'Pending';
      const m = Math.max(0, Math.round(Number(ageMin)));
      if (m < 1) return 'Just now';
      if (m < 60) return `${m}m ago`;
      const h = Math.floor(m / 60);
      if (h < 24) return `${h}h ago`;
      return `${Math.floor(h / 24)}d ago`;
    }

    function formatHoursAge(hours) {
      if (hours === null || hours === undefined || !Number.isFinite(Number(hours))) return 'Pending';
      const h = Math.max(0, Number(hours));
      if (h < 1) return 'Just now';
      if (h < 24) return `${Math.round(h)}h ago`;
      return `${Math.round(h / 24)}d ago`;
    }

    function _calcAgeMinutesClient(tsStr) {
      if (!tsStr) return null;
      const raw = String(tsStr).trim();
      if (!raw) return null;
      let dt = new Date(raw.includes(' ') && !raw.includes('T') ? raw.replace(' ', 'T') : raw);
      if (isNaN(dt.getTime())) return null;
      return Math.max(0, Math.floor((Date.now() - dt.getTime()) / 60000));
    }

    function _deriveFallbackFreshness(state) {
      const st = state || {};
      const g = st.garmin || {};
      const r = st.renpho || {};
      const gTs = g.oauth_last_synced || g.last_synced || null;
      const gAge = _calcAgeMinutesClient(gTs);
      const gWatchTs = g.watch_last_synced || (g.body_battery_debug && g.body_battery_debug.summary_last_sync_gmt) || null;
      const gWatchAge = gWatchTs
        ? _calcAgeMinutesClient(
            String(gWatchTs).includes('T') && !/[Z+-]\d{0,2}:?\d{0,2}$/.test(String(gWatchTs).trim())
              ? `${String(gWatchTs).trim()}Z`
              : String(gWatchTs)
          )
        : null;
      const gWatchLag = (gWatchAge !== null && gAge !== null) ? (gWatchAge - gAge) : gWatchAge;
      const gWatchStale = Boolean(gWatchAge !== null && gWatchAge > 45 && gWatchLag !== null && gWatchLag > 30);
      const rPollAge = _calcAgeMinutesClient(r.last_checked);
      const rWeighTs = r.weight_synced_at || r.last_synced || null;
      const rWeighAge = _calcAgeMinutesClient(rWeighTs);
      const mndTs = st.mnd_last_synced || (st.mnd_logged && st.mnd_logged.last_pulled) || null;
      const mAge = _calcAgeMinutesClient(mndTs);
      return {
        garmin: {
          last_synced: gTs,
          age_minutes: gAge,
          stale: gAge === null || gAge > 180,
          watch_last_synced: gWatchTs,
          watch_age_minutes: gWatchAge,
          watch_stale: gWatchStale
        },
        renpho: {
          last_checked: r.last_checked || null,
          age_minutes: rPollAge,
          stale: rPollAge === null || rPollAge > 720,
          weigh_in_at: rWeighTs,
          weigh_in_age_hours: rWeighAge !== null ? Math.round((rWeighAge / 60) * 10) / 10 : null
        },
        mnd: { last_synced: mndTs, age_minutes: mAge, stale: mAge === null || mAge > 360 }
      };
    }

    function renderSyncFreshnessStrip(summary, state) {
      const strip = document.getElementById('syncFreshnessStrip');
      if (!strip) return;
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const sf = (summary && summary.sync_freshness) ? summary.sync_freshness : _deriveFallbackFreshness(state);

      const g = sf.garmin || { age_minutes: null, stale: true };
      const r = sf.renpho || { age_minutes: null, stale: true, weigh_in_age_hours: null };
      const m = sf.mnd || { age_minutes: null, stale: true };

      const gSub = formatRelativeMinutes(g.age_minutes);
      const hasWatchAge = g.watch_age_minutes !== null && g.watch_age_minutes !== undefined;
      const gWatchSub = hasWatchAge ? formatRelativeMinutes(g.watch_age_minutes) : '';
      const gWatchPart = hasWatchAge ? ` (Watch ${esc(gWatchSub)})` : '';
      const gChipStale = Boolean(g.stale || g.watch_stale);
      const gTitle = g.watch_stale
        ? `Watch last uploaded to Garmin Connect ${gWatchSub} — open Garmin Connect & tap sync if steps/HR are behind`
        : (hasWatchAge ? `Garmin Cloud polled ${gSub} • Watch uploaded ${gWatchSub}` : 'Garmin Connect Sync');
      const rPollSub = r.last_checked || r.last_synced ? formatRelativeMinutes(r.age_minutes) : 'Unpolled';
      const rWeighSub = r.weigh_in_age_hours !== null && r.weigh_in_age_hours !== undefined ? formatHoursAge(r.weigh_in_age_hours) : 'No weigh-in';
      const mSub = formatRelativeMinutes(m.age_minutes);

      strip.innerHTML = `
<button type="button" class="sync-chip ${gChipStale ? 'stale' : 'fresh'}" onclick="openSyncModal('garmin')" title="${esc(gTitle)}">
<span class="sync-dot"></span>
<span>Garmin • ${esc(gSub)}${gWatchPart}</span>
</button>
<button type="button" class="sync-chip ${r.stale ? 'stale' : 'fresh'}" onclick="openWeightModal()" title="Log Scale Weigh-In (Poll vs Last Weigh-In)">
<span class="sync-dot"></span>
<span>Renpho • ${esc(rPollSub)} (Wt ${esc(rWeighSub)})</span>
</button>
<button type="button" class="sync-chip ${m.stale ? 'stale' : 'fresh'}" onclick="openSyncModal('mnd')" title="MyNetDiary Sync">
<span class="sync-dot"></span>
<span>MND • ${esc(mSub)}</span>
</button>
      `;
    }

    function renderRecompSprintCard(summary) {
      const card = document.getElementById('recompSprintCard');
      if (!card) return;
      const live = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const r = live.renpho || {};
      const a = live.athlete || {};
      const ap = (typeof window !== 'undefined' && window.athleteProfile) ? window.athleteProfile : {};
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));

      const weightKg = Number(r.weight_kg ?? a.weight_kg ?? ap.weightKg ?? 0) || 0;
      const bfPct = Number(r.body_fat_pct ?? a.body_fat_pct ?? ap.bodyFatPct ?? 0) || 0;
      const targetBf = Number(a.target_body_fat_pct ?? ap.targetBfPct ?? 15.0) || 15.0;
      const leanKg = Number(r.lean_mass_kg ?? a.lean_mass_kg ?? ap.leanMassKg ?? 0) || 0;
      let fatToLose = (r.fat_to_lose_kg != null && Number.isFinite(Number(r.fat_to_lose_kg)))
        ? Number(r.fat_to_lose_kg)
        : ((a.fat_to_lose_kg != null && Number.isFinite(Number(a.fat_to_lose_kg))) ? Number(a.fat_to_lose_kg) : null);
      if (fatToLose === null && weightKg > 0 && leanKg > 0) {
        const targetW = leanKg / (1 - targetBf / 100);
        fatToLose = Number(Math.max(0, weightKg - targetW).toFixed(2));
      }

      if (fatToLose === null && !weightKg) {
        card.style.display = 'none';
        card.innerHTML = '';
        return;
      }

      const mndDays = (live.mnd_history && Array.isArray(live.mnd_history.days))
        ? live.mnd_history.days.filter(d => d && Number(d.calories || 0) > 0).slice(0, 7)
        : [];
      const dayCount = mndDays.length;
      const avgIntake = dayCount > 0 ? Math.round(mndDays.reduce((s, d) => s + Number(d.calories || 0), 0) / dayCount) : null;
      const avgProt = dayCount > 0 ? Math.round(mndDays.reduce((s, d) => s + Number(d.protein_g ?? d.protein ?? 0), 0) / dayCount) : null;
      const avgFiber = dayCount > 0 ? Math.round(mndDays.reduce((s, d) => s + Number(d.fiber_g ?? d.fiber ?? 0), 0) / dayCount) : null;
      const avgSugar = dayCount > 0 ? Math.round(mndDays.reduce((s, d) => s + Number(d.sugar_g ?? d.sugar ?? 0), 0) / dayCount) : null;

      const tdeeObj = summary && summary.adaptive_tdee ? summary.adaptive_tdee : null;
      const estTdee = (tdeeObj && Number(tdeeObj.estimated_tdee) > 0)
        ? Math.round(Number(tdeeObj.estimated_tdee))
        : null;
      const dailyDeficit = (estTdee && avgIntake) ? (estTdee - avgIntake) : null;
      const trendRateLoss = (tdeeObj && tdeeObj.weight_trend_kg_per_week != null && Number(tdeeObj.weight_trend_kg_per_week) < 0)
        ? Math.abs(Number(tdeeObj.weight_trend_kg_per_week))
        : (dailyDeficit != null && dailyDeficit > 0 ? Number(((dailyDeficit * 7) / 7700).toFixed(2)) : null);
      const etaWeeks = (fatToLose != null && fatToLose > 0 && trendRateLoss != null && trendRateLoss > 0.05)
        ? Number((fatToLose / trendRateLoss).toFixed(1))
        : null;

      const headlineBadge = (fatToLose != null && fatToLose <= 0.1)
        ? 'Goal Reached!'
        : (fatToLose != null ? `${fatToLose.toFixed(2)} kg to ${targetBf.toFixed(1)}%` : `${bfPct.toFixed(1)}% BF`);

      const pills = [];
      if (leanKg > 0) pills.push(`<span style="background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.3); color:#34d399; padding:2px 7px; border-radius:5px; font-size:10.5px; font-weight:700;">💪 ${leanKg.toFixed(1)}kg Lean</span>`);
      if (avgProt != null) pills.push(`<span style="background:rgba(0,229,255,0.12); border:1px solid rgba(0,229,255,0.3); color:var(--cyan); padding:2px 7px; border-radius:5px; font-size:10.5px; font-weight:700;">🥩 ${avgProt}g/d Protein</span>`);
      if (avgFiber != null) pills.push(`<span style="background:rgba(167,139,250,0.12); border:1px solid rgba(167,139,250,0.3); color:#c4b5fd; padding:2px 7px; border-radius:5px; font-size:10.5px; font-weight:700;">🌾 ${avgFiber}g/d Fiber</span>`);

      let sugarNudgeHtml = '';
      if (avgSugar != null && avgSugar > 65) {
        sugarNudgeHtml = `<div style="margin-top:6px; padding:6px 8px; border-radius:7px; background:rgba(245,158,11,0.1); border:1px solid rgba(245,158,11,0.3); font-size:11px; color:#fde68a;">🍬 7d sugar avg is ${avgSugar}g/d — swapping ~25g evening sugar frees ~100 kcal/d toward your final ${fatToLose != null ? `${fatToLose.toFixed(1)}kg` : 'cut'} sprint.</div>`;
      }

      card.style.display = 'block';
      card.innerHTML = `
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
<strong style="font-size:12.5px; color:#fff;">🏁 Final Sprint to ${esc(targetBf.toFixed(1))}% Body Fat</strong>
<span style="font-size:10.5px; font-weight:800; color:var(--primary); background:rgba(0,229,255,0.14); border:1px solid rgba(0,229,255,0.35); padding:2px 8px; border-radius:5px;">${esc(headlineBadge)}</span>
</div>
<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-top:8px; text-align:center;">
<div style="background:var(--surface-elevated); padding:7px 4px; border-radius:8px; border:1px solid var(--border);">
<div style="font-size:9.5px; color:var(--text-muted); font-weight:700;">7D INTAKE / TDEE</div>
<div style="font-size:12.5px; font-weight:800; color:#fff; font-family:var(--font-mono); margin-top:2px;">${avgIntake != null ? avgIntake.toLocaleString() : '--'} / ${estTdee != null ? estTdee.toLocaleString() : '--'}</div>
</div>
<div style="background:var(--surface-elevated); padding:7px 4px; border-radius:8px; border:1px solid var(--border);">
<div style="font-size:9.5px; color:var(--text-muted); font-weight:700;">DAILY BALANCE</div>
<div style="font-size:13px; font-weight:800; color:${dailyDeficit != null && dailyDeficit > 0 ? 'var(--lime)' : '#fbbf24'}; font-family:var(--font-mono); margin-top:2px;">${dailyDeficit != null ? (dailyDeficit > 0 ? `-${dailyDeficit} kcal` : `+${Math.abs(dailyDeficit)} kcal`) : (trendRateLoss != null ? `-${trendRateLoss.toFixed(2)}kg/wk` : '--')}</div>
</div>
<div style="background:var(--surface-elevated); padding:7px 4px; border-radius:8px; border:1px solid var(--border);">
<div style="font-size:9.5px; color:var(--text-muted); font-weight:700;">PROJECTED ETA</div>
<div style="font-size:13px; font-weight:800; color:var(--primary); font-family:var(--font-mono); margin-top:2px;">${etaWeeks != null ? `~${etaWeeks} wks` : (fatToLose != null ? `${fatToLose.toFixed(2)} kg left` : '--')}</div>
</div>
</div>
${pills.length ? `<div style="display:flex; flex-wrap:wrap; gap:5px; margin-top:7px;">${pills.join('')}</div>` : ''}
${sugarNudgeHtml}
      `;
    }

    const WEEKLY_COACH_LS_KEY = 'pulse_weekly_coach_review';
    const WEEKLY_COACH_14D_LS_KEY = 'pulse_weekly_coach_review_14d';
    const COACH_WINDOW_LS_KEY = 'pulse_coach_review_window';
    let _coachReviewInFlight = false;
    let _coachReviewHydrated = false;
    const _coachAutoGenAttempted = { 7: false, 14: false };
    const _coachAutoRefreshSig = { 7: '', 14: '' };
    const _coachAutoPostSig = { 7: '', 14: '' };

    function _getLiveCoachBiometricsSig(stateOpt = null) {
      const st = stateOpt || (typeof window !== 'undefined' ? window.BAKED_LIVE_STATE : null) || {};
      const r = (st && typeof st.renpho === 'object' && st.renpho) ? st.renpho : {};
      const a = (st && typeof st.athlete === 'object' && st.athlete) ? st.athlete : {};
      const rawW = (r.weight_kg !== undefined && r.weight_kg !== null) ? r.weight_kg : (a.weight_kg ?? null);
      const rawBf = (r.body_fat_pct !== undefined && r.body_fat_pct !== null) ? r.body_fat_pct : (a.body_fat_pct ?? null);
      const liveW = (rawW !== null && rawW !== undefined && Number.isFinite(Number(rawW)) && Number(rawW) > 0)
        ? Number(Number(rawW).toFixed(2))
        : null;
      const liveBf = (rawBf !== null && rawBf !== undefined && Number.isFinite(Number(rawBf)) && Number(rawBf) > 0)
        ? Number(Number(rawBf).toFixed(1))
        : null;
      const liveEst = Boolean(r.bf_estimated || String(r.weight_source || r.source || '') === 'live_mynetdiary_weight');
      return { liveW, liveBf, liveEst, sig: `${liveW ?? ''}|${liveBf ?? ''}|${liveEst ? 1 : 0}` };
    }

    function _isCoachReviewStaleForLiveState(review, stateOpt = null) {
      if (!review || typeof review !== 'object') return true;
      if (!review.actions || !review.pillars || !review.scale_context) return true;
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : '';
      const genDate = review.metrics_snapshot ? String(review.metrics_snapshot.generated_date || '').slice(0, 10) : '';
      if (todayIso && genDate && genDate !== todayIso) return true;

      const snapBody = (review.metrics_snapshot && typeof review.metrics_snapshot.body === 'object' && review.metrics_snapshot.body)
        ? review.metrics_snapshot.body
        : null;
      if (!snapBody) return false;

      const { liveW, liveBf, liveEst } = _getLiveCoachBiometricsSig(stateOpt);
      const snapW = (snapBody.weight_kg !== null && snapBody.weight_kg !== undefined && Number.isFinite(Number(snapBody.weight_kg)))
        ? Number(Number(snapBody.weight_kg).toFixed(2))
        : null;
      const snapBf = (snapBody.body_fat_pct !== null && snapBody.body_fat_pct !== undefined && Number.isFinite(Number(snapBody.body_fat_pct)))
        ? Number(Number(snapBody.body_fat_pct).toFixed(1))
        : null;
      const snapEst = snapBody.bf_estimated;

      if (liveW !== null && (snapW === null || Math.abs(liveW - snapW) >= 0.01)) return true;
      if (liveBf !== null && (snapBf === null || Math.abs(liveBf - snapBf) >= 0.05)) return true;
      if (snapEst !== undefined && snapEst !== null && Boolean(snapEst) !== liveEst) return true;
      return false;
    }

    function getCoachReviewWindow() {
      if (typeof window !== 'undefined' && (window._coachReviewWindow === 7 || window._coachReviewWindow === 14)) {
        return window._coachReviewWindow;
      }
      try {
        const raw = Number(localStorage.getItem(COACH_WINDOW_LS_KEY));
        if (raw === 14) return 14;
      } catch (e) {}
      return 7;
    }

    function _coachLsKey(winDays) {
      return Number(winDays) === 14 ? WEEKLY_COACH_14D_LS_KEY : WEEKLY_COACH_LS_KEY;
    }

    function _saveCachedCoachReview(rev, winOpt = null) {
      if (!rev || typeof rev !== 'object' || !rev.headline) return;
      const win = (winOpt === 14 || Number(rev.window_days) === 14) ? 14 : 7;
      rev.window_days = win;
      if (typeof window !== 'undefined') {
        if (!window._cachedCoachReviews || typeof window._cachedCoachReviews !== 'object') {
          window._cachedCoachReviews = {};
        }
        window._cachedCoachReviews[win] = rev;
        if (win === 7) window._cachedWeeklyCoachReview = rev;
      }
      try {
        localStorage.setItem(_coachLsKey(win), JSON.stringify(rev));
      } catch (e) {}
    }

    function _readCachedWeeklyCoachReview(winOpt = null) {
      const win = (winOpt === 7 || winOpt === 14) ? winOpt : getCoachReviewWindow();
      if (typeof window !== 'undefined') {
        if (window._cachedCoachReviews && window._cachedCoachReviews[win]) {
          return window._cachedCoachReviews[win];
        }
        if (win === 7 && window._cachedWeeklyCoachReview) {
          return window._cachedWeeklyCoachReview;
        }
      }
      try {
        const raw = localStorage.getItem(_coachLsKey(win));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && parsed.headline) {
            if (typeof window !== 'undefined') {
              if (!window._cachedCoachReviews || typeof window._cachedCoachReviews !== 'object') {
                window._cachedCoachReviews = {};
              }
              window._cachedCoachReviews[win] = parsed;
              if (win === 7) window._cachedWeeklyCoachReview = parsed;
            }
            return parsed;
          }
        }
      } catch (e) {}
      return null;
    }

    function _buildOverallCoachAssessmentHtml(review, opts = {}) {
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const win = Number(opts.windowDays) === 14 ? 14 : 7;
      const isTodaySlot = Boolean(opts.isTodaySlot);
      const refreshBtnId = isTodaySlot ? 'btnGenTodayCoachReview' : 'btnGenCoachReview';
      const titleText = isTodaySlot ? 'Overall Coach Assessment' : 'Weekly Coach Review';

      const pillBase = 'padding:3px 8px; font-size:10px; font-weight:800; border-radius:6px; border:1px solid rgba(255,255,255,0.14); cursor:pointer; line-height:1.2;';
      const pillActive7 = win === 7 ? 'background:var(--primary); color:#000; border-color:var(--primary);' : 'background:rgba(255,255,255,0.05); color:var(--text-secondary);';
      const pillActive14 = win === 14 ? 'background:var(--primary); color:#000; border-color:var(--primary);' : 'background:rgba(255,255,255,0.05); color:var(--text-secondary);';
      const windowToggleHtml = `
<div style="display:inline-flex; gap:4px; align-items:center;" role="group" aria-label="Coach assessment window">
<button type="button" id="${isTodaySlot ? 'btnTodayCoach7d' : 'btnBodyCoach7d'}" onclick="setCoachReviewWindow(7)" style="${pillBase} ${pillActive7}">7D</button>
<button type="button" id="${isTodaySlot ? 'btnTodayCoach14d' : 'btnBodyCoach14d'}" onclick="setCoachReviewWindow(14)" style="${pillBase} ${pillActive14}">14D</button>
</div>`;

      if (!review || !Array.isArray(review.highlights)) {
        return `
<div class="card" style="padding:14px; background:var(--surface-card, #14161e); border:1px solid rgba(0,229,255,0.24); border-radius:12px;">
<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
<div>
<strong style="font-size:12.5px; color:#fff;">🧠 ${titleText} (${win}D)</strong>
<div style="font-size:11px; color:var(--text-muted); margin-top:2px;">Synthesizes ${win}d food quality &amp; staples, HR intensity, sleep, Body Battery &amp; goal pace</div>
</div>
<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            ${windowToggleHtml}
<button type="button" id="${refreshBtnId}" onclick="generateWeeklyCoachReview(true, ${win})" class="header-pill-btn" style="font-size:11px; padding:5px 10px; background:rgba(0,229,255,0.14); border:1px solid rgba(0,229,255,0.4); color:var(--primary); font-weight:800; cursor:pointer; white-space:nowrap;">⚡ Assess ${win}D</button>
</div>
</div>
</div>`;
      }

      let dateNote = '';
      if (review.generated_at) {
        try {
          const d = new Date(review.generated_at);
          if (!isNaN(d.getTime())) dateNote = d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
        } catch (e) {}
      }
      const engineBadge = review.engine === 'gemini' ? 'AI COACH' : 'DATA BRIEF';
      const statusObj = (review.status && typeof review.status === 'object') ? review.status : {};
      const statusLvl = String(statusObj.level || 'green').toLowerCase();
      const statusPalette = statusLvl === 'red'
        ? { dot: '🔴', color: '#f87171', bg: 'rgba(239,68,68,0.14)', border: 'rgba(239,68,68,0.38)' }
        : (statusLvl === 'amber'
            ? { dot: '🟡', color: '#fbbf24', bg: 'rgba(245,158,11,0.14)', border: 'rgba(245,158,11,0.38)' }
            : { dot: '🟢', color: '#34d399', bg: 'rgba(16,185,129,0.14)', border: 'rgba(16,185,129,0.38)' });
      const statusLabel = statusObj.label || (statusLvl === 'red' ? 'Back Off 48h' : (statusLvl === 'amber' ? 'Watch Load' : 'On Track'));
      const statusSummary = statusObj.summary || '';

      const actionsObj = (review.actions && typeof review.actions === 'object') ? review.actions : {};
      const legacyFocus = Array.isArray(review.next_week_focus) ? review.next_week_focus : [];
      const keepTxt = actionsObj.keep || (review.highlights && review.highlights[0]) || '';
      const addTxt = actionsObj.add || legacyFocus[0] || '';
      const dialBackTxt = actionsObj.dial_back || legacyFocus[1] || '';

      const pillarsObj = (review.pillars && typeof review.pillars === 'object') ? review.pillars : {};
      const pillarFood = pillarsObj.food || '';
      const pillarTraining = pillarsObj.training || '';
      const pillarRecovery = pillarsObj.recovery || '';
      const pillarTrajectory = pillarsObj.trajectory || '';
      const hasFourPillars = Boolean(pillarFood || pillarTraining || pillarRecovery || pillarTrajectory);

      const actionRowsHtml = `
<div style="margin-top:9px; display:flex; flex-direction:column; gap:5px;">
          ${keepTxt ? `<div style="font-size:11.5px; color:#d1fae5; background:rgba(16,185,129,0.09); border:1px solid rgba(16,185,129,0.24); border-radius:7px; padding:6px 9px; line-height:1.4;"><strong style="color:#34d399;">✅ Keep:</strong> ${esc(keepTxt)}</div>` : ''}
          ${addTxt ? `<div style="font-size:11.5px; color:#e0f2fe; background:rgba(0,229,255,0.08); border:1px solid rgba(0,229,255,0.24); border-radius:7px; padding:6px 9px; line-height:1.4;"><strong style="color:var(--cyan);">➕ Add / Tweak:</strong> ${esc(addTxt)}</div>` : ''}
          ${dialBackTxt ? `<div style="font-size:11.5px; color:#fef3c7; background:rgba(245,158,11,0.09); border:1px solid rgba(245,158,11,0.25); border-radius:7px; padding:6px 9px; line-height:1.4;"><strong style="color:#fbbf24;">➖ Dial Back:</strong> ${esc(dialBackTxt)}</div>` : ''}
</div>`;

      const evidenceHtml = hasFourPillars
        ? `
<div style="padding:9px 11px; border-top:1px solid rgba(255,255,255,0.06); display:flex; flex-direction:column; gap:6px; font-size:11px; color:#cbd5e1; line-height:1.45;">
            ${pillarFood ? `<div><strong style="color:#fff;">🥗 Food &amp; Macros:</strong> ${esc(pillarFood)}</div>` : ''}
            ${pillarTraining ? `<div><strong style="color:#fff;">🏋️ Training &amp; HR:</strong> ${esc(pillarTraining)}</div>` : ''}
            ${pillarRecovery ? `<div><strong style="color:#fff;">😴 Sleep &amp; Recovery:</strong> ${esc(pillarRecovery)}</div>` : ''}
            ${pillarTrajectory ? `<div><strong style="color:#fff;">🎯 Goal Trajectory:</strong> ${esc(pillarTrajectory)}</div>` : ''}
</div>`
        : `
<ul style="margin:0; padding:9px 12px 9px 26px; border-top:1px solid rgba(255,255,255,0.06); display:flex; flex-direction:column; gap:4px; font-size:11px; color:#e2e8f0; line-height:1.4;">
            ${review.highlights.map(h => `<li>${esc(h)}</li>`).join('')}
</ul>`;

      const nextWeekSection = (!isTodaySlot && legacyFocus.length)
        ? `
<div style="margin-top:8px; padding:7px 9px; border-radius:8px; background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.3);">
<div style="font-size:10px; font-weight:800; color:#34d399; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:3px;">Next Week Focus</div>
            ${legacyFocus.map(f => `<div style="font-size:11px; color:#d1fae5; line-height:1.35;">➔ ${esc(f)}</div>`).join('')}
</div>`
        : '';

      const scaleCtx = (review.scale_context && typeof review.scale_context === 'object') ? review.scale_context : null;
      const scaleContextHtml = (scaleCtx && scaleCtx.is_spike && scaleCtx.explanation)
        ? `
<div id="${isTodaySlot ? 'todayCoachScaleNote' : 'bodyCoachScaleNote'}" style="margin-top:8px; padding:7px 9px; border-radius:8px; background:rgba(56,189,248,0.10); border:1px solid rgba(56,189,248,0.34); font-size:11.5px; color:#e0f2fe; line-height:1.4;">
<strong style="color:#38bdf8;">💧 Scale Context:</strong> ${esc(scaleCtx.explanation)}
</div>`
        : '';

      const wowObj = (review.week_over_week && typeof review.week_over_week === 'object')
        ? review.week_over_week
        : ((review.metrics_snapshot && typeof review.metrics_snapshot.week_over_week === 'object') ? review.metrics_snapshot.week_over_week : null);
      let wowHtml = '';
      if (wowObj) {
        const wowTiles = [];
        const addWowTile = (label, curVal, unit, deltaVal, lowerIsBetter = false, decimals = 0) => {
          if (curVal === null || curVal === undefined || !Number.isFinite(Number(curVal))) return;
          const cNum = Number(curVal);
          const curStr = decimals > 0 ? `${cNum.toFixed(decimals)}${unit}` : `${Math.round(cNum)}${unit}`;
          let dStr = 'vs prev --';
          let dColor = 'var(--text-muted)';
          if (deltaVal !== null && deltaVal !== undefined && Number.isFinite(Number(deltaVal))) {
            const dNum = Number(deltaVal);
            const sign = dNum > 0 ? '+' : '';
            const fmtD = decimals > 0 ? dNum.toFixed(decimals) : String(Math.round(dNum));
            dStr = `${sign}${fmtD}${unit}`;
            const improved = lowerIsBetter ? (dNum < -0.001) : (dNum > 0.001);
            const worsened = lowerIsBetter ? (dNum > 0.001) : (dNum < -0.001);
            dColor = improved ? '#34d399' : (worsened ? '#fbbf24' : 'var(--text-muted)');
          }
          wowTiles.push(`
<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.07); border-radius:7px; padding:5px 6px; text-align:center;">
<div style="font-size:9px; font-weight:700; color:var(--text-muted); text-transform:uppercase;">${esc(label)}</div>
<div style="font-size:12px; font-weight:800; color:#fff; font-family:var(--font-mono); margin-top:1px;">${esc(curStr)}</div>
<div style="font-size:9.5px; font-weight:800; color:${dColor}; font-family:var(--font-mono);">${esc(dStr)}</div>
</div>`);
        };
        if (wowObj.weight_kg) addWowTile('7D Weight', wowObj.weight_kg.current, 'kg', wowObj.weight_kg.delta, true, 2);
        if (wowObj.protein_g) addWowTile('Protein', wowObj.protein_g.current, 'g', wowObj.protein_g.delta, false, 0);
        if (wowObj.sugar_g) addWowTile('Sugar', wowObj.sugar_g.current, 'g', wowObj.sugar_g.delta, true, 0);
        if (wowObj.strength_days) addWowTile('Strength', wowObj.strength_days.current, 'd', wowObj.strength_days.delta, false, 0);
        if (wowObj.sleep_score) addWowTile('Sleep', wowObj.sleep_score.current, '', wowObj.sleep_score.delta, false, 0);
        if (wowObj.morning_bb) addWowTile('AM Battery', wowObj.morning_bb.current, '%', wowObj.morning_bb.delta, false, 0);
        if (wowTiles.length >= 2) {
          wowHtml = `
<div id="${isTodaySlot ? 'todayCoachWowStrip' : 'bodyCoachWowStrip'}" style="margin-top:9px; padding:8px; border-radius:8px; background:rgba(0,0,0,0.24); border:1px solid rgba(255,255,255,0.07);">
<div style="font-size:9.5px; font-weight:800; color:var(--text-secondary); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:5px;">📈 This Week vs Last Week (7D Avg)</div>
<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:5px;">${wowTiles.join('')}</div>
</div>`;
        }
      }

      const outerWrapOpen = isTodaySlot
        ? `<div class="card" style="padding:14px; background:linear-gradient(180deg, rgba(20,24,36,0.96), rgba(14,17,26,0.98)); border:1px solid ${statusPalette.border}; border-radius:12px; box-shadow:0 4px 18px rgba(0,0,0,0.32);">`
        : '';
      const outerWrapClose = isTodaySlot ? '</div>' : '';

      return `
        ${outerWrapOpen}
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
<strong style="font-size:12.5px; color:#fff;">🧠 ${titleText}</strong>
<span style="font-size:9.5px; font-weight:800; color:${statusPalette.color}; background:${statusPalette.bg}; border:1px solid ${statusPalette.border}; padding:2px 7px; border-radius:5px;">${statusPalette.dot} ${esc(statusLabel)}</span>
<span style="font-size:9.5px; font-weight:800; color:var(--primary); background:rgba(0,229,255,0.12); border:1px solid rgba(0,229,255,0.3); padding:2px 6px; border-radius:4px;">${engineBadge}${dateNote ? ` • ${esc(dateNote)}` : ''}</span>
</div>
<div style="display:flex; align-items:center; gap:5px;">
            ${windowToggleHtml}
<button type="button" id="${refreshBtnId}" onclick="generateWeeklyCoachReview(true, ${win})" class="header-pill-btn" style="font-size:10.5px; padding:3px 8px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:var(--text-secondary); cursor:pointer;" title="Refresh assessment">↻</button>
</div>
</div>
<div style="font-size:13px; font-weight:800; color:#fff; margin-top:8px;">${esc(review.headline)}</div>
        ${statusSummary ? `<div style="font-size:11.5px; color:#cbd5e1; line-height:1.4; margin-top:3px;">${esc(statusSummary)}</div>` : ''}
        ${scaleContextHtml}
        ${actionRowsHtml}
        ${wowHtml}
        ${nextWeekSection}
<details data-details-key="${isTodaySlot ? 'today_coach_pillars' : 'body_coach_pillars'}" style="margin-top:9px; background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.07); border-radius:8px; overflow:hidden;">
<summary style="font-size:10.5px; font-weight:800; color:var(--cyan); padding:7px 10px; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;">
<span>📊 4-Pillar Evidence (${win}D): Food, Training/HR, Sleep &amp; Goal</span>
<span style="color:var(--text-muted);">▾</span>
</summary>
          ${evidenceHtml}
</details>
        ${outerWrapClose}
      `;
    }

    function setCoachReviewWindow(days) {
      const win = Number(days) === 14 ? 14 : 7;
      if (typeof window !== 'undefined') window._coachReviewWindow = win;
      try { localStorage.setItem(COACH_WINDOW_LS_KEY, String(win)); } catch (e) {}
      const cached = _readCachedWeeklyCoachReview(win);
      renderWeeklyCoachReviewCard(cached);
      if (_isCoachReviewStaleForLiveState(cached, typeof window !== 'undefined' ? window.BAKED_LIVE_STATE : null)) {
        if (typeof generateWeeklyCoachReview === 'function') {
          try { generateWeeklyCoachReview(false, win); } catch (e) {}
        }
      }
      return win;
    }

    let activeTodayView = 'action';
    if (typeof window !== 'undefined') window.activeTodayView = activeTodayView;

    function switchTodayView(viewKey, scrollTargetId = null) {
      const resolved = (viewKey === 'coach' || viewKey === 'vitals') ? viewKey : 'action';
      activeTodayView = resolved;
      if (typeof window !== 'undefined') window.activeTodayView = resolved;
      const viewMap = {
        action: ['btnTodayAction', 'todayViewAction'],
        coach: ['btnTodayCoach', 'todayViewCoach'],
        vitals: ['btnTodayVitals', 'todayViewVitals']
      };
      Object.entries(viewMap).forEach(([k, [btnId, panelId]]) => {
        const isActive = k === resolved;
        const btn = document.getElementById(btnId);
        const panel = document.getElementById(panelId);
        if (btn) {
          btn.classList.toggle('active', isActive);
          if (typeof btn.setAttribute === 'function') btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        }
        if (panel) panel.classList.toggle('active', isActive);
      });
      if (resolved === 'coach' && typeof initCoachChatUi === 'function') {
        try { initCoachChatUi(); } catch (e) {}
      }
      if (scrollTargetId) {
        const doScroll = () => {
          const targetEl = document.getElementById(scrollTargetId);
          if (targetEl && typeof targetEl.scrollIntoView === 'function') {
            try { targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
          }
        };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(doScroll);
        else doScroll();
      } else {
        const tabToday = document.getElementById('tab-today');
        if (tabToday) tabToday.scrollTop = 0;
      }
      if (typeof beep === 'function') beep(520, 0.03);
      return resolved;
    }

    function syncTodayActionGlanceStrip() {
      const state = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const g = (state && state.garmin) ? state.garmin : {};
      const r = (state && state.renpho) ? state.renpho : {};
      const ap = (typeof window !== 'undefined' && window.athleteProfile) ? window.athleteProfile : {};

      const rdyRaw = g.training_readiness ?? ap.readiness;
      const slpRaw = g.sleep_score ?? ap.sleepScore;
      const bbRaw = g.body_battery;
      const rhrRaw = g.resting_hr ?? ap.restingHr;

      const elRdy = document.getElementById('glanceReadinessVal');
      if (elRdy) elRdy.innerText = (rdyRaw !== undefined && rdyRaw !== null && Number.isFinite(Number(rdyRaw))) ? String(Math.round(Number(rdyRaw))) : '--';
      const elSlp = document.getElementById('glanceSleepVal');
      if (elSlp) elSlp.innerText = (slpRaw !== undefined && slpRaw !== null && Number.isFinite(Number(slpRaw))) ? String(Math.round(Number(slpRaw))) : '--';
      const elBb = document.getElementById('glanceBatteryVal');
      if (elBb) elBb.innerText = (bbRaw !== undefined && bbRaw !== null && Number.isFinite(Number(bbRaw))) ? `${Math.round(Number(bbRaw))}%` : '--';
      const elRhr = document.getElementById('glanceRhrVal');
      if (elRhr) elRhr.innerText = (rhrRaw !== undefined && rhrRaw !== null && Number.isFinite(Number(rhrRaw))) ? String(Math.round(Number(rhrRaw))) : '--';

      // Per-field weight/BF precedence: honor today's manual scale override when newer than synced Renpho
      let wt = null;
      let bf = null;
      try {
        const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
        const manualScaleDate = localStorage.getItem('pulse_manual_scale_date');
        const savedWt = localStorage.getItem('pulse_athlete_weight');
        const savedBf = localStorage.getItem('pulse_athlete_bf');
        const renphoLastSynced = (r && (r.weight_synced_at || r.last_synced)) ? String(r.weight_synced_at || r.last_synced).slice(0, 10) : '';
        const manualActive = manualScaleDate === todayIso && !!savedWt && (!renphoLastSynced || renphoLastSynced < todayIso || r.weight_source === 'manual_scale_entry');
        if (manualActive) {
          const pWt = parseFloat(savedWt);
          if (Number.isFinite(pWt) && pWt > 0) wt = pWt;
          const pBf = parseFloat(savedBf);
          if (Number.isFinite(pBf) && pBf > 0) bf = pBf;
        }
      } catch (e) {}
      if (wt === null) {
        if (r && r.weight_kg != null && Number.isFinite(Number(r.weight_kg)) && Number(r.weight_kg) > 0) wt = Number(r.weight_kg);
        else if (ap && ap.weightKg != null && Number.isFinite(Number(ap.weightKg)) && Number(ap.weightKg) > 0) wt = Number(ap.weightKg);
      }
      if (bf === null) {
        if (r && r.body_fat_pct != null && Number.isFinite(Number(r.body_fat_pct)) && Number(r.body_fat_pct) > 0) bf = Number(r.body_fat_pct);
        else if (ap && ap.bodyFatPct != null && Number.isFinite(Number(ap.bodyFatPct)) && Number(ap.bodyFatPct) > 0) bf = Number(ap.bodyFatPct);
      }

      const elWt = document.getElementById('glanceWeightVal');
      if (elWt) {
        if (wt !== null) {
          const wtStr = Number(wt.toFixed(2)).toString().includes('.') ? Number(wt.toFixed(2)).toString() : wt.toFixed(1);
          elWt.innerText = `${wtStr} kg`;
        } else {
          elWt.innerText = '-- kg';
        }
      }
      const elBf = document.getElementById('glanceBfVal');
      if (elBf) elBf.innerText = bf !== null ? `${bf.toFixed(1)}%` : '--%';
    }

    if (typeof window !== 'undefined') {
      window.switchTodayView = switchTodayView;
      window.syncTodayActionGlanceStrip = syncTodayActionGlanceStrip;
    }

    function renderWeeklyCoachReviewCard(reviewOpt = null) {
      const win = (reviewOpt && (Number(reviewOpt.window_days) === 7 || Number(reviewOpt.window_days) === 14))
        ? Number(reviewOpt.window_days)
        : getCoachReviewWindow();
      const review = reviewOpt || _readCachedWeeklyCoachReview(win);

      const renderCards = () => {
        const todaySlot = document.getElementById('todayCoachAssessmentSlot');
        if (todaySlot) {
          todaySlot.innerHTML = _buildOverallCoachAssessmentHtml(review, { windowDays: win, isTodaySlot: true });
        }
        const bodyCard = document.getElementById('weeklyCoachReviewCard');
        if (bodyCard) {
          bodyCard.innerHTML = _buildOverallCoachAssessmentHtml(review, { windowDays: win, isTodaySlot: false });
        }
        const alertPill = document.getElementById('todayActionCoachAlertPill');
        if (alertPill) {
          const st = (review && review.status && typeof review.status === 'object') ? review.status : null;
          const lvl = String((st && st.level) || '').toLowerCase();
          const sc = (review && review.scale_context && typeof review.scale_context === 'object') ? review.scale_context : null;
          const hasSpike = Boolean(sc && sc.is_spike && sc.explanation);
          const showAlert = Boolean(review && (lvl === 'amber' || lvl === 'red' || hasSpike));
          if (showAlert) {
            const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
            alertPill.classList.toggle('is-red', lvl === 'red');
            alertPill.classList.toggle('is-amber', lvl !== 'red');
            let pillText = '';
            if (lvl === 'red' || lvl === 'amber') {
              const dot = lvl === 'red' ? '🔴' : '🟡';
              const label = (st && st.label) ? st.label : (lvl === 'red' ? 'Coach Alert' : 'Trim Load');
              const extra = hasSpike ? ' • Scale Spike Context' : '';
              pillText = `${dot} Coach: ${esc(label)}${extra}`;
            } else {
              const delta = Number(sc.overnight_delta_kg || 0);
              pillText = `💧 Coach: Overnight Scale Context (${delta >= 0 ? '+' : ''}${delta.toFixed(1)}kg — View Reason)`;
            }
            alertPill.innerHTML = `<span>${pillText}</span><span aria-hidden="true" style="flex-shrink:0;">➔</span>`;
            alertPill.style.display = 'flex';
          } else {
            alertPill.classList.remove('is-red', 'is-amber');
            alertPill.innerHTML = '';
            alertPill.style.display = 'none';
          }
        }
      };

      if (typeof _withPreservedDetails === 'function') {
        _withPreservedDetails(renderCards);
      } else {
        renderCards();
      }
    }

    async function generateWeeklyCoachReview(force = false, windowDaysOpt = null) {
      const win = (Number(windowDaysOpt) === 14 || (!windowDaysOpt && getCoachReviewWindow() === 14)) ? 14 : 7;
      if (_coachReviewInFlight) return null;
      _coachReviewInFlight = true;
      for (const btnId of ['btnGenTodayCoachReview', 'btnGenCoachReview']) {
        const b = typeof document !== 'undefined' ? document.getElementById(btnId) : null;
        if (b) {
          b.disabled = true;
          b.innerText = force ? '⏳ Assessing...' : '⏳...';
        }
      }
      try {
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        const url = force ? '/api/coach/weekly-review' : `/api/coach/weekly-review?window_days=${win}`;
        const res = await fetcher(url, {
          method: force ? 'POST' : 'GET',
          headers: force ? { 'Content-Type': 'application/json' } : undefined,
          body: force ? JSON.stringify({ window_days: win }) : undefined,
          timeoutMs: 18000,
          promptAuthOn401: Boolean(force)
        });
        if (!res || !res.ok) {
          if (force && typeof showToast === 'function') showToast('⚠️ Could not generate coach assessment');
          return null;
        }
        const data = await res.json();
        let rev = data && data.review ? data.review : null;

        // If GET returned empty/stale/legacy review or live weight/BF drifted, POST silently once per biometric signature
        const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : '';
        const liveStateCur = (typeof window !== 'undefined' ? window.BAKED_LIVE_STATE : null);
        const curBioSig = `${todayIso}|${_getLiveCoachBiometricsSig(liveStateCur).sig}`;
        const needsFreshPost = !force && _coachAutoPostSig[win] !== curBioSig && _isCoachReviewStaleForLiveState(rev, liveStateCur);
        if (needsFreshPost) {
          _coachAutoGenAttempted[win] = true;
          _coachAutoPostSig[win] = curBioSig;
          try {
            const postRes = await fetcher('/api/coach/weekly-review', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ window_days: win }),
              timeoutMs: 18000,
              promptAuthOn401: false
            });
            if (postRes && postRes.ok) {
              const postData = await postRes.json();
              if (postData && postData.review && postData.review.headline) {
                rev = postData.review;
              }
            }
          } catch (e) {}
        }

        if (rev && rev.headline) {
          _saveCachedCoachReview(rev, win);
          renderWeeklyCoachReviewCard(rev);
          if (force && typeof showToast === 'function') showToast(`🧠 ${win}D Coach Assessment updated`);
        }
        return rev;
      } catch (e) {
        if (force && typeof showToast === 'function') showToast('⚠️ Offline — cached assessment preserved');
        return null;
      } finally {
        _coachReviewInFlight = false;
        for (const btnId of ['btnGenTodayCoachReview', 'btnGenCoachReview']) {
          const b2 = typeof document !== 'undefined' ? document.getElementById(btnId) : null;
          if (b2) b2.disabled = false;
        }
      }
    }

    function renderAdaptiveTdeeCard(summary) {
      renderRecompSprintCard(summary);
      renderWeeklyCoachReviewCard();
      if (typeof renderRecompAdherenceStrip === 'function') renderRecompAdherenceStrip(summary);
      const card = document.getElementById('adaptiveTdeeCard');
      if (!card) return;
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const tdee = summary && summary.adaptive_tdee ? summary.adaptive_tdee : null;

      if (!tdee) {
        card.innerHTML = `
<div style="display:flex; justify-content:space-between; align-items:center;">
<strong style="font-size:12.5px; color:#fff;">Adaptive TDEE</strong>
<span style="font-size:11px; color:var(--text-muted);">Pending sync</span>
</div>
<div style="font-size:11.5px; color:var(--text-muted); margin-top:4px;">Connect to backend to estimate maintenance expenditure from 14-day scale trend and intake logs.</div>
        `;
        return;
      }

      if (tdee.status !== 'ready') {
        const wCnt = Number(tdee.weigh_ins_count || 0);
        const wReq = Number(tdee.weigh_ins_required || 4);
        const fCnt = Number(tdee.fuel_days_count || 0);
        const fReq = Number(tdee.fuel_days_required || 5);
        const sDays = Number(tdee.span_days || 0);
        const sReq = Number(tdee.span_days_required || 6);
        card.innerHTML = `
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
<strong style="font-size:12.5px; color:#fff;">Adaptive TDEE</strong>
<span style="font-size:10.5px; font-weight:700; color:var(--amber); background:var(--amber-glow); padding:2px 7px; border-radius:4px;">Calibrating</span>
</div>
<div style="font-size:12px; color:var(--text-secondary); margin-top:6px;">
            Calibrating (${wCnt}/${wReq} weigh-ins, ${fCnt}/${fReq} fuel days, ${sDays}/${sReq}d span)
</div>
<div style="font-size:11px; color:var(--text-muted); margin-top:3px;">
            Requires at least ${wReq} scale weigh-ins spanning ${sReq}+ days and ${fReq} completed nutrition days.
</div>
        `;
        return;
      }

      const trendSign = Number(tdee.weight_trend_kg_per_week) > 0 ? '+' : '';
      card.innerHTML = `
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
<strong style="font-size:12.5px; color:#fff;">Weekly Adaptive TDEE</strong>
<span style="font-size:10.5px; font-weight:800; color:var(--success); background:var(--success-glow); padding:2px 7px; border-radius:4px;">Ready (${esc(tdee.span_days)}d OLS)</span>
</div>
<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-top:8px; text-align:center;">
<div style="background:var(--surface-elevated); padding:7px 4px; border-radius:8px; border:1px solid var(--border);">
<div style="font-size:9.5px; color:var(--text-muted); font-weight:700;">EST. TDEE</div>
<div style="font-size:15px; font-weight:800; color:var(--primary); font-family:var(--font-mono); margin-top:2px;">${Number(tdee.estimated_tdee).toLocaleString()}</div>
</div>
<div style="background:var(--surface-elevated); padding:7px 4px; border-radius:8px; border:1px solid var(--border);">
<div style="font-size:9.5px; color:var(--text-muted); font-weight:700;">AVG INTAKE</div>
<div style="font-size:15px; font-weight:800; color:#fff; font-family:var(--font-mono); margin-top:2px;">${Number(tdee.avg_intake_kcal).toLocaleString()}</div>
</div>
<div style="background:var(--surface-elevated); padding:7px 4px; border-radius:8px; border:1px solid var(--border);">
<div style="font-size:9.5px; color:var(--text-muted); font-weight:700;">TREND / WK</div>
<div style="font-size:14px; font-weight:800; color:var(--success); font-family:var(--font-mono); margin-top:2px;">${trendSign}${Number(tdee.weight_trend_kg_per_week).toFixed(2)} kg</div>
</div>
</div>
<div style="font-size:11px; color:var(--text-muted); margin-top:6px;">
          Suggested Recomp Base: <strong style="color:#fff;">${Number(tdee.recommended_recomp_target).toLocaleString()} kcal</strong> (-350 kcal deficit)
</div>
      `;
    }

    function renderAcwrDeloadCard(summary) {
      const card = document.getElementById('acwrDeloadCard');
      const banner = document.getElementById('todayOverreachBanner');
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      const ov = summary && summary.overreaching ? summary.overreaching : null;

      if (!ov) {
        if (banner) {
          banner.style.display = 'none';
          banner.innerHTML = '';
        }
        if (card) {
          card.innerHTML = `
<div style="display:flex; justify-content:space-between; align-items:center;">
<strong style="font-size:12.5px; color:#fff;">7d / 28d Workload Ratio (ACWR)</strong>
<span style="font-size:11px; color:var(--text-muted);">Pending sync</span>
</div>
<div style="font-size:11.5px; color:var(--text-muted); margin-top:4px;">Sync workout history to compute acute-to-chronic fatigue ratio.</div>
          `;
        }
        return;
      }

      if (ov.status === 'calibrating') {
        if (banner) {
          banner.style.display = 'none';
          banner.innerHTML = '';
        }
        if (card) {
          card.innerHTML = `
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
<strong style="font-size:12.5px; color:#fff;">7d / 28d Workload Ratio (ACWR)</strong>
<span style="font-size:10.5px; font-weight:700; color:var(--amber); background:var(--amber-glow); padding:2px 7px; border-radius:4px;">Calibrating (${Number(ov.span_days || 0)}/14d)</span>
</div>
<div style="font-size:11.5px; color:var(--text-secondary); margin-top:6px;">${esc(ov.reason || '')}</div>
          `;
        }
        return;
      }

      const isDeload = ov.status === 'deload_recommended';
      const isCaution = ov.status === 'caution';
      const badgeColor = isDeload ? 'var(--crimson-text)' : (isCaution ? 'var(--amber)' : 'var(--success)');
      const badgeBorder = isDeload ? 'var(--crimson)' : (isCaution ? 'var(--amber)' : 'var(--success)');
      const badgeBg = isDeload ? 'var(--crimson-glow)' : (isCaution ? 'var(--amber-glow)' : 'var(--success-glow)');
      const badgeLabel = isDeload ? 'Deload Recommended' : (isCaution ? 'Caution' : 'Optimal');

      if (card) {
        card.innerHTML = `
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
<strong style="font-size:12.5px; color:#fff;">7d / 28d Workload Ratio (ACWR)</strong>
<span style="font-size:10.5px; font-weight:800; color:${badgeColor}; background:${badgeBg}; padding:2px 7px; border-radius:4px;">${esc(badgeLabel)}</span>
</div>
<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-top:8px; text-align:center;">
<div style="background:var(--surface-elevated); padding:7px 4px; border-radius:8px; border:1px solid var(--border);">
<div style="font-size:9.5px; color:var(--text-muted); font-weight:700;">ACWR</div>
<div style="font-size:15px; font-weight:800; color:${badgeColor}; font-family:var(--font-mono); margin-top:2px;">${Number(ov.acwr).toFixed(2)}</div>
</div>
<div style="background:var(--surface-elevated); padding:7px 4px; border-radius:8px; border:1px solid var(--border);">
<div style="font-size:9.5px; color:var(--text-muted); font-weight:700;">7D LOAD</div>
<div style="font-size:14px; font-weight:800; color:#fff; font-family:var(--font-mono); margin-top:2px;">${Math.round(Number(ov.acute_7d_load || 0)).toLocaleString()}</div>
</div>
<div style="background:var(--surface-elevated); padding:7px 4px; border-radius:8px; border:1px solid var(--border);">
<div style="font-size:9.5px; color:var(--text-muted); font-weight:700;">28D AVG</div>
<div style="font-size:14px; font-weight:800; color:#fff; font-family:var(--font-mono); margin-top:2px;">${Math.round(Number(ov.chronic_weekly_avg || 0)).toLocaleString()}</div>
</div>
</div>
<div style="font-size:11.5px; color:var(--text-secondary); margin-top:6px;">${esc(ov.reason || '')}</div>
        `;
      }

      if (banner) {
        if (isDeload || isCaution) {
          banner.style.display = 'block';
          banner.innerHTML = `
<div class="card" style="padding:10px 12px; border:1px solid ${badgeBorder}; background:${badgeBg};">
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
<strong style="font-size:11.5px; color:${badgeColor}; text-transform:uppercase;">${esc(badgeLabel)} • ACWR ${Number(ov.acwr).toFixed(2)}</strong>
</div>
<div style="font-size:11.5px; color:#fff; margin-top:4px;">${esc(ov.reason || '')}</div>
</div>
          `;
        } else {
          banner.style.display = 'none';
          banner.innerHTML = '';
        }
      }
    }

    async function fetchAnalyticsSummary(force = false) {
      if (window.PULSE_ANALYTICS_SUMMARY === null) {
        try {
          const cached = localStorage.getItem('pulse_analytics_summary_cache');
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed && typeof parsed === 'object') {
              window.PULSE_ANALYTICS_SUMMARY = parsed;
              renderSyncFreshnessStrip(parsed, window.BAKED_LIVE_STATE);
              renderAdaptiveTdeeCard(parsed);
              renderAcwrDeloadCard(parsed);
              if (typeof renderFlexRefeedCard === 'function') renderFlexRefeedCard(parsed);
              if (typeof renderPostRefeedScaleShield === 'function') renderPostRefeedScaleShield(parsed);
              if (typeof renderAutonomicUi === 'function') renderAutonomicUi(parsed);
              if (typeof renderRecompAdherenceStrip === 'function') renderRecompAdherenceStrip(parsed);
              if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
            }
          }
        } catch (e) {}
      }

      if (!force && (Date.now() - _lastAnalyticsFetchMs) < 60000) {
        return window.PULSE_ANALYTICS_SUMMARY;
      }

      try {
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        const res = await fetcher('/api/analytics/summary', {
          cache: 'no-store',
          timeoutMs: 15000,
          promptAuthOn401: false
        });
        if (!res || !res.ok) return window.PULSE_ANALYTICS_SUMMARY;
        const data = await res.json();
        if (data && typeof data === 'object') {
          window.PULSE_ANALYTICS_SUMMARY = data;
          _lastAnalyticsFetchMs = Date.now();
          try {
            localStorage.setItem('pulse_analytics_summary_cache', JSON.stringify(data));
          } catch (e) {}
          renderSyncFreshnessStrip(data, window.BAKED_LIVE_STATE);
          renderAdaptiveTdeeCard(data);
          renderAcwrDeloadCard(data);
          if (typeof renderFlexRefeedCard === 'function') renderFlexRefeedCard(data);
          if (typeof renderPostRefeedScaleShield === 'function') renderPostRefeedScaleShield(data);
          if (typeof renderAutonomicUi === 'function') renderAutonomicUi(data);
          if (typeof renderRecompAdherenceStrip === 'function') renderRecompAdherenceStrip(data);
          if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
        }
        return data;
      } catch (e) {
        renderSyncFreshnessStrip(window.PULSE_ANALYTICS_SUMMARY, window.BAKED_LIVE_STATE);
        renderAdaptiveTdeeCard(window.PULSE_ANALYTICS_SUMMARY);
        renderAcwrDeloadCard(window.PULSE_ANALYTICS_SUMMARY);
        if (typeof renderFlexRefeedCard === 'function') renderFlexRefeedCard(window.PULSE_ANALYTICS_SUMMARY);
        if (typeof renderPostRefeedScaleShield === 'function') renderPostRefeedScaleShield(window.PULSE_ANALYTICS_SUMMARY);
        if (typeof renderAutonomicUi === 'function') renderAutonomicUi(window.PULSE_ANALYTICS_SUMMARY);
        if (typeof renderRecompAdherenceStrip === 'function') renderRecompAdherenceStrip(window.PULSE_ANALYTICS_SUMMARY);
        if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
        return window.PULSE_ANALYTICS_SUMMARY;
      }
    }

    async function downloadPulseBackup(format = 'json') {
      const fmt = String(format || 'json').toLowerCase() === 'csv' ? 'csv' : 'json';
      const filename = fmt === 'csv' ? 'pulse-full-backup.csv' : 'pulse-full-backup.json';
      try {
        const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
        const res = await fetcher(`/api/backup/export?format=${fmt}`, {
          method: 'GET',
          timeoutMs: 15000,
          promptAuthOn401: true
        });
        if (!res || !res.ok) {
          if (typeof showToast === 'function') showToast('⚠️ Backup export failed');
          return false;
        }
        const text = await res.text();
        if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof document !== 'undefined') {
          const blob = new Blob([text], { type: fmt === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          if (document.body) document.body.appendChild(a);
          a.click();
          if (a.remove) a.remove();
          setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 1000);
        }
        try {
          localStorage.setItem('pulse_last_backup_at', new Date().toISOString());
        } catch (e) {}
        renderBackupReminderUi();
        if (typeof showToast === 'function') showToast(`⬇ Downloaded ${filename}`);
        return true;
      } catch (e) {
        if (typeof showToast === 'function') showToast('⚠️ Could not download backup');
        return false;
      }
    }

    function getBackupReminderStatus(nowMsOpt = null) {
      const nowMs = Number(nowMsOpt || Date.now());
      let lastIso = '';
      try { lastIso = localStorage.getItem('pulse_last_backup_at') || ''; } catch (e) {}
      if (!lastIso) {
        return { overdue: true, daysSince: null, lastBackupAt: null };
      }
      const parsedMs = Date.parse(lastIso);
      if (!Number.isFinite(parsedMs)) {
        return { overdue: true, daysSince: null, lastBackupAt: null };
      }
      const daysSince = Math.max(0, Math.floor((nowMs - parsedMs) / 86400000));
      return { overdue: daysSince >= 14, daysSince, lastBackupAt: lastIso };
    }

    function renderBackupReminderUi(nowMsOpt = null) {
      const st = getBackupReminderStatus(nowMsOpt);
      const dot = typeof document !== 'undefined' ? document.getElementById('settingsBackupDot') : null;
      const sub = typeof document !== 'undefined' ? document.getElementById('settingsBackupStatusSub') : null;
      const liveSt = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : {};
      const hasAnyData = Boolean(
        (Array.isArray(liveSt.session_history) && liveSt.session_history.length > 0) ||
        (liveSt.renpho && Number(liveSt.renpho.weight_kg) > 0) ||
        (liveSt.garmin && (liveSt.garmin.last_synced || liveSt.garmin.oauth_last_synced))
      );
      if (dot) {
        dot.style.display = (st.overdue && hasAnyData) ? 'inline-block' : 'none';
      }
      if (sub) {
        if (st.daysSince === null) {
          sub.innerText = '⚠️ No local backup yet — tap JSON to save a copy';
          sub.style.color = 'var(--amber)';
        } else if (st.overdue) {
          sub.innerText = `⚠️ Last backup ${st.daysSince}d ago — tap JSON to save a fresh copy`;
          sub.style.color = 'var(--amber)';
        } else {
          sub.innerText = st.daysSince === 0 ? '✓ Backed up today' : `✓ Backed up ${st.daysSince}d ago`;
          sub.style.color = 'var(--success)';
        }
      }
      return st;
    }

    if (typeof window !== 'undefined') {
      window.fetchAnalyticsSummary = fetchAnalyticsSummary;
      window.renderSyncFreshnessStrip = renderSyncFreshnessStrip;
      window.renderRecompSprintCard = renderRecompSprintCard;
      window.renderWeeklyCoachReviewCard = renderWeeklyCoachReviewCard;
      window.generateWeeklyCoachReview = generateWeeklyCoachReview;
      window._isCoachReviewStaleForLiveState = _isCoachReviewStaleForLiveState;
      window.getCoachReviewWindow = getCoachReviewWindow;
      window.setCoachReviewWindow = setCoachReviewWindow;
      window.renderAdaptiveTdeeCard = renderAdaptiveTdeeCard;
      window.renderAcwrDeloadCard = renderAcwrDeloadCard;
      window.downloadPulseBackup = downloadPulseBackup;
      window.getBackupReminderStatus = getBackupReminderStatus;
      window.renderBackupReminderUi = renderBackupReminderUi;
    }

    function _isBridgeActivity(a) {
      return Boolean(a && (
        a.source === 'garmin_via_mnd_bridge' ||
        String(a.id || '').startsWith('990') ||
        String(a.id || '').startsWith('9920') ||
        a.name === 'Active Conditioning' ||
        a.name === 'Daily Steps & Movement' ||
        a.name === 'Hybrid Conditioning & Steps'
      ));
    }

    function applyLiveStateToDom(state) {
      if (!state) return;
      const _run = () => {
        const todayIso = (typeof getLocalDateStr === 'function')
          ? getLocalDateStr()
          : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
        if (state.garmin) {
          try {
            const oauthMs = Date.parse(state.garmin.oauth_last_synced || '') || 0;
            const applyMetricOverride = (storageKey, metricField, manualDateField, extraFn) => {
              const raw = localStorage.getItem(storageKey);
              if (!raw) return;
              const obj = JSON.parse(raw);
              const objTs = Number(obj && obj.updated_at_ms) || 0;
              if (!obj || obj.date !== todayIso || (oauthMs > 0 && objTs <= oauthMs)) {
                localStorage.removeItem(storageKey);
                return;
              }
              if (obj.value !== undefined) {
                state.garmin[metricField] = Number(obj.value);
                state.garmin[manualDateField] = todayIso;
                if (extraFn) extraFn();
              }
            };
            applyMetricOverride('pulse_body_battery_override_obj', 'body_battery', 'body_battery_manual_date');
            applyMetricOverride('pulse_readiness_override_obj', 'training_readiness', 'readiness_manual_date');
            applyMetricOverride('pulse_sleep_score_override_obj', 'sleep_score', 'sleep_score_manual_date', () => {
              state.garmin.sleep_score_source = 'manual_override';
            });
            if (state.garmin.sleep_score_source === 'garmin_oauth' && state.date === todayIso) {
              localStorage.setItem('pulse_garmin_today_backup', JSON.stringify({ date: todayIso, garmin: state.garmin }));
            }
          } catch(e) {}
        }
        window.BAKED_LIVE_STATE = state;
        try {
          if (state && state.last_synced) {
            localStorage.setItem('pulse_cached_live_state', JSON.stringify(state));
          }
        } catch(e) {}
        recordDailyBiometricSnapshot(state);
        renderBiometricSparklines();
        updateAthleteProfileFromState(state);

        let queuedItems = [];
        try {
          const qRaw = localStorage.getItem('pulse_offline_write_queue');
          if (qRaw) {
            const parsedQ = JSON.parse(qRaw);
            if (Array.isArray(parsedQ)) queuedItems = parsedQ.filter(Boolean);
          }
        } catch(e) {}
        const _itemEndpoint = (q) => String((q && (q.endpoint || q.url)) || '');
        const hasPendingMnd = queuedItems.some(q => _itemEndpoint(q).includes('/api/mnd/manual'));
        const hasPendingInjuries = queuedItems.some(q => _itemEndpoint(q).includes('/api/athlete/injuries'));
        const pendingHydrationL = queuedItems.reduce((sum, q) => {
          if (!_itemEndpoint(q).includes('/api/hydration/add')) return sum;
          const b = (q && q.body && typeof q.body === 'object') ? q.body : {};
          const bDate = String(b.client_date || b.date || '').slice(0, 10);
          if (bDate !== todayIso) return sum;
          const mlDelta = Number(b.amount_ml || 0) / 1000;
          const lDelta = Number(b.amount_l || b.liters || 0);
          return sum + (Number.isFinite(mlDelta) ? mlDelta : 0) + (Number.isFinite(lDelta) ? lDelta : 0);
        }, 0);

        // 1. Garmin Telemetry Binding
        if (state.garmin) {
          const g = state.garmin;
          const _isLowStepSyntheticBridge = (a) => {
            if (!a) return false;
            const isBridge = a.source === 'garmin_via_mnd_bridge' || String(a.id || '').startsWith('9920');
            return isBridge && Number(a.steps || 0) < 500 && a.name === 'Active Conditioning';
          };
          if (Array.isArray(g.today_activities)) {
            g.today_activities = g.today_activities.filter(a => !_isLowStepSyntheticBridge(a));
          }
          if (Array.isArray(g.recent_activities)) {
            g.recent_activities = g.recent_activities.filter(a => !_isLowStepSyntheticBridge(a));
          }
          const _todayActsNow = Array.isArray(g.today_activities) ? g.today_activities : [];
          if (_todayActsNow.length === 0 && Number(g.steps || 0) < 500 && g.source !== 'garmin_oauth') {
            g.active_calories = 0;
          }
        if (g.training_readiness !== undefined && g.training_readiness !== null) {
          const numEl = document.getElementById('todayDialNum');
          if (numEl && String(numEl.innerText).trim() !== String(g.training_readiness)) {
            numEl.innerText = g.training_readiness;
          }
          const ringEl = document.getElementById('todayDialRing');
          if (ringEl) {
            const circ = 427.26;
            const offset = (circ * (1 - (g.training_readiness / 100))).toFixed(1);
            if (ringEl.style.strokeDashoffset !== offset) {
              ringEl.style.strokeDashoffset = offset;
            }
          }
          const subEl = document.getElementById('todayDialSub');
          if (subEl) {
            const subText = g.training_readiness >= 85 ? 'Optimal Readiness' : (g.training_readiness >= 75 ? 'High Readiness' : (g.training_readiness >= 60 ? 'Moderate Readiness' : 'Recovery Focus'));
            if (subEl.innerText !== subText) subEl.innerText = subText;
          }
          const hdrEl = document.getElementById('hdrReadiness');
          if (hdrEl) {
            const hdrText = `${g.training_readiness} READY`;
            if (hdrEl.innerText !== hdrText) hdrEl.innerText = hdrText;
          }
        } else if (g.source === 'garmin_oauth') {
          const numEl = document.getElementById('todayDialNum');
          if (numEl && numEl.innerText !== '—') numEl.innerText = '—';
          const ringEl = document.getElementById('todayDialRing');
          if (ringEl && ringEl.style.strokeDashoffset !== '427.26') {
            ringEl.style.strokeDashoffset = '427.26';
          }
          const subEl = document.getElementById('todayDialSub');
          if (subEl && subEl.innerText !== 'Awaiting Sync') subEl.innerText = 'Awaiting Sync';
          const hdrEl = document.getElementById('hdrReadiness');
          if (hdrEl && hdrEl.innerText !== 'SYNCING') hdrEl.innerText = 'SYNCING';
        }
        if (g.sleep_score !== undefined && g.sleep_score !== null) {
          const el = document.getElementById('vSleep');
          if (el && String(el.innerText).trim() !== String(g.sleep_score)) {
            el.innerText = g.sleep_score;
          }
          const elSub = document.getElementById('vSleepSub');
          if (elSub && g.sleep_duration && elSub.innerText !== g.sleep_duration) {
            elSub.innerText = g.sleep_duration;
          }
          const sleepRing = document.getElementById('vSleepRing');
          if (sleepRing) {
            const circ = 157;
            const offset = (circ * (1 - (g.sleep_score / 100))).toFixed(1);
            if (sleepRing.style.strokeDashoffset !== offset) {
              sleepRing.style.strokeDashoffset = offset;
            }
          }
        } else if (g.source === 'garmin_oauth') {
          const el = document.getElementById('vSleep');
          if (el && el.innerText !== '—') el.innerText = '—';
          const elSub = document.getElementById('vSleepSub');
          if (elSub && elSub.innerText !== 'Awaiting Sync') elSub.innerText = 'Awaiting Sync';
          const sleepRing = document.getElementById('vSleepRing');
          if (sleepRing && sleepRing.style.strokeDashoffset !== '157') {
            sleepRing.style.strokeDashoffset = '157';
          }
        }
        if (g.resting_hr !== undefined && g.resting_hr !== null) {
          const el = document.getElementById('vitalRhrVal') || document.getElementById('vitalRhr') || document.getElementById('vRhr');
          if (el && String(el.innerText).trim() !== String(g.resting_hr)) {
            el.innerText = g.resting_hr;
          }
        }
        if (g.body_battery !== undefined && g.body_battery !== null) {
          const el = document.getElementById('vitalBattery');
          const bbText = `${g.body_battery}%`;
          if (el && el.innerText !== bbText) {
            el.innerText = bbText;
          }
          const bbRing = document.getElementById('vitalBatteryRing');
          if (bbRing) {
            const circ = 157;
            const offset = (circ * (1 - (g.body_battery / 100))).toFixed(1);
            if (bbRing.style.strokeDashoffset !== offset) {
              bbRing.style.strokeDashoffset = offset;
            }
          }
          const elSub = document.getElementById('vitalBbSub');
          if (elSub) {
            const bbSubText = g.body_battery >= 85 ? 'Fully Charged' : (g.body_battery >= 65 ? 'Charged' : (g.body_battery >= 35 ? 'Moderate' : 'Low / Drained'));
            if (elSub.innerText !== bbSubText) elSub.innerText = bbSubText;
          }
        }
        if ((g.active_calories !== undefined && g.active_calories !== null) || (g.steps !== undefined && g.steps !== null)) {
          const el2 = document.getElementById('vitalBurnSub');
          if (el2) {
            const desiredText = `fēnix 8 • ${g.steps ?? 0} Steps`;
            if (el2.innerText !== desiredText) el2.innerText = desiredText;
          }
          if (g.active_calories !== undefined && g.active_calories !== null) {
            const totalActiveBurn = (typeof getTodayActiveBurn === 'function')
              ? getTodayActiveBurn({ garmin: g })
              : (Number(g.active_calories) || 0);
            const el3 = document.getElementById('fuelBurnNum') || document.getElementById('fuelGarminBurn');
            if (el3) {
              const desiredHtml = `${totalActiveBurn} <small style="font-size:13px;">kcal</small>`;
              if (el3.innerHTML !== desiredHtml) el3.innerHTML = desiredHtml;
            }
          }
        }
        const rawGarminActs = (Array.isArray(g.recent_activities) && g.recent_activities.length > 0)
          ? g.recent_activities
          : (Array.isArray(g.today_activities) ? g.today_activities : []);
        if (rawGarminActs.length > 0) {
          const hasRealOAuthActs = g.source === 'garmin_oauth' || rawGarminActs.some(a => !_isBridgeActivity(a));
          const garminActs = rawGarminActs
            .filter(a => a && !_isLowStepSyntheticBridge(a) && (!hasRealOAuthActs || !_isBridgeActivity(a)))
            .map((a) => {
              const actDate = a.date;
              const formatted = formatActivityDisplay({ rawDate: actDate, date: actDate, id: a.id });
              return {
                id: String(a.id),
                name: a.name,
                subTitle: a.sub_title || a.subTitle,
                rawDate: actDate,
                date: formatted.displayDate,
                isToday: formatted.isToday,
                durationMin: a.duration_min || a.durationMin,
                calories: a.calories,
                avgHr: a.avg_hr || a.avgHr,
                maxHr: a.max_hr || a.maxHr,
                aerobicTe: a.aerobic_te ?? a.aerobicTe,
                anaerobicTe: a.anaerobic_te ?? a.anaerobicTe,
                benefits: a.benefits,
                activity_type_key: a.activity_type_key,
                total_sets: a.total_sets,
                total_reps: a.total_reps,
                exercise_sets: a.exercise_sets,
                matched_exercises_summary: a.matched_exercises_summary,
                matched_exercise_ids: a.matched_exercise_ids,
                matched_pulse_title: a.matched_pulse_title,
                hr_samples: a.hr_samples,
                hr_zones: a.hr_zones,
                steps: a.steps,
                distance_miles: a.distance_miles,
                source: a.source
              };
            });

          const localSaved = localStorage.getItem('pulse_recent_activities');
          let localActs = [];
          if (localSaved) {
            try { localActs = JSON.parse(localSaved); } catch(e) {}
          }
          if (Array.isArray(localActs)) {
            localActs = localActs.filter(a => {
              if (!a || typeof a !== 'object') return false;
              const sid = String(a && a.id);
              if (sid === '99202611170' || sid === '992026111701' || sid === '992026111702' || sid === '25109482110' || sid === '9920261118') return false;
              if (_isLowStepSyntheticBridge(a)) return false;
              if (hasRealOAuthActs && _isBridgeActivity(a)) return false;
              const isExistingRealGarmin = garminActs.some(ga => String(ga.id) === sid);
              if (isExistingRealGarmin) return true;
              const aDatePrefix = String(a.rawDate || a.date || '').slice(0, 10);
              const aCals = Number(a.calories || a.workout_calories || 0);
              const isDupOfGarmin = garminActs.some(ga => {
                if (String(ga.id) === sid) return false;
                const gaDatePrefix = String(ga.rawDate || ga.date || '').slice(0, 10);
                const sameDay = (aDatePrefix && gaDatePrefix && aDatePrefix === gaDatePrefix) || (a.isToday && ga.isToday);
                if (!sameDay) return false;
                const gaCals = Number(ga.calories || 0);
                const calsClose = aCals > 0 && gaCals > 0 && Math.abs(aCals - gaCals) <= 15;
                if (!calsClose) return false;
                const aName = String(a.name || a.activity_type_key || '').toLowerCase();
                const gaName = String(ga.name || ga.activity_type_key || '').toLowerCase();
                return !aName || !gaName || aName.includes(gaName) || gaName.includes(aName) || Math.abs(aCals - gaCals) <= 5;
              });
              if (isDupOfGarmin) return false;
              return true;
            });
          }

          const merged = [...localActs];
          garminActs.forEach(ga => {
            const existingIdx = merged.findIndex(m => String(m.id) === String(ga.id));
            if (existingIdx >= 0) {
              const localEntry = merged[existingIdx];
              const userSub = localEntry.subTitle;
              const keepLocalNote = Boolean(userSub && userSub !== ga.name && (!ga.subTitle || ga.subTitle === ga.name));
              merged[existingIdx] = {
                ...ga,
                subTitle: keepLocalNote ? userSub : (ga.subTitle || userSub),
                user_notes: keepLocalNote ? (localEntry.user_notes || userSub) : (ga.user_notes || localEntry.user_notes),
                benefits: keepLocalNote && localEntry.benefits ? localEntry.benefits : (ga.benefits || localEntry.benefits)
              };
            } else {
              merged.push(ga);
            }
          });

          merged.sort((a, b) => {
            const da = new Date(String((a && (a.rawDate || a.date)) || '').replace(' ', 'T')).getTime() || 0;
            const db = new Date(String((b && (b.rawDate || b.date)) || '').replace(' ', 'T')).getTime() || 0;
            return db - da;
          });

          recentActivitiesData = merged.length > 0 ? merged : garminActs;
          try {
            localStorage.setItem('pulse_recent_activities', JSON.stringify(recentActivitiesData.slice(0, 60)));
          } catch(e) {}
        }
      }

      // 1.1 MyNetDiary Food Ingestion from Live State (independent of state.garmin)
      {
        const gMnd = state.garmin && state.garmin.mnd_logged ? state.garmin.mnd_logged : null;
        let ml = state.mnd_logged;
        if (gMnd) {
          if (!ml || (gMnd.last_pulled && (!ml.last_pulled || new Date(gMnd.last_pulled) >= new Date(ml.last_pulled)))) {
            ml = gMnd;
          }
        }
        const mndHist = state.mnd_history || (state.garmin && state.garmin.mnd_history) || null;
        const mndMeals = state.mnd_meals || (state.garmin && state.garmin.mnd_meals) || null;
        const mlIsToday = Boolean(ml && (ml.date ? String(ml.date).slice(0, 10) === todayIso : state.date === todayIso));
        if (mlIsToday && !hasPendingMnd) {
          const totalWaterL = Number((Number(ml.water_l || 0) + pendingHydrationL).toFixed(2));
          myNetDiaryData.totals.calories = ml.calories || 0;
          myNetDiaryData.totals.protein = ml.protein_g || 0;
          myNetDiaryData.totals.carbs = ml.carbs_g || 0;
          myNetDiaryData.totals.fat = ml.fat_g || 0;
          myNetDiaryData.totals.fiber = ml.fiber_g || 0;
          myNetDiaryData.totals.sodium = ml.sodium_mg || 0;
          myNetDiaryData.totals.water = totalWaterL;
          const hydVal = totalWaterL.toFixed(1);
          const fibVal = Math.round(Number(ml.fiber_g || 0));
          const sodVal = Math.round(Number(ml.sodium_mg || 0));
          const mndWaterEl = document.getElementById('mndWaterVal');
          if (mndWaterEl) mndWaterEl.innerText = `${hydVal}L`;
          const mndFiberEl = document.getElementById('mndFiberVal');
          if (mndFiberEl) mndFiberEl.innerText = `${fibVal}g`;
          const fuelMicroWaterEl = document.getElementById('fuelMicroWaterVal');
          if (fuelMicroWaterEl) fuelMicroWaterEl.innerText = `${hydVal}L`;
          const fuelMicroFiberEl = document.getElementById('fuelMicroFiberVal');
          if (fuelMicroFiberEl) fuelMicroFiberEl.innerText = `${fibVal}g`;
          const fuelMicroSodiumEl = document.getElementById('fuelMicroSodiumVal');
          if (fuelMicroSodiumEl) fuelMicroSodiumEl.innerText = `${sodVal.toLocaleString()}mg`;
          const fuelHydSum = document.getElementById('fuelHydrationSummary');
          if (fuelHydSum) fuelHydSum.innerText = `${hydVal}L Water • ${fibVal}g Fiber`;
          if (ml.sugar_g !== undefined) myNetDiaryData.totals.sugar_g = ml.sugar_g;
          if (ml.sat_fat_g !== undefined) myNetDiaryData.totals.sat_fat_g = ml.sat_fat_g;
          if (mndMeals) {
            myNetDiaryData.meals = mndMeals;
          }
          if (mndHist && Array.isArray(mndHist.days) && mndHist.days.length > 0) {
            myNetDiaryData.history = mndHist;
          }
          saveMndToLocalStorage();
        } else if (!hasPendingMnd && mndHist && Array.isArray(mndHist.days) && mndHist.days.length > 0) {
          myNetDiaryData.history = mndHist;
          saveMndToLocalStorage();
        }
      }

      // 2. Injury Profile Sync & Renpho Scale Binding
      if (state.injuries && !hasPendingInjuries && _injuriesSyncInFlight === 0) {
        const srvInj = normalizeAthleteInjuries(state.injuries);
        const locTs = Number(athleteInjuries && athleteInjuries.updated_at_ms) || 0;
        const srvTs = Number(srvInj.updated_at_ms) || 0;
        if (srvTs >= locTs || locTs === 0) {
          athleteInjuries = srvInj;
          updateInjuryBadge();
        }
      }

      const todayIsoScale = todayIso;
      const manualScaleDate = localStorage.getItem('pulse_manual_scale_date');
      const savedWt = localStorage.getItem('pulse_athlete_weight');
      const savedBf = localStorage.getItem('pulse_athlete_bf');
      const isManualToday = manualScaleDate === todayIsoScale;
      const renphoLastSynced = (state && state.renpho && (state.renpho.weight_synced_at || state.renpho.last_synced))
        ? String(state.renpho.weight_synced_at || state.renpho.last_synced).slice(0, 10)
        : '';
      const renphoIsOlder = !renphoLastSynced || renphoLastSynced < todayIsoScale;
      const manualOverrideActive = isManualToday && renphoIsOlder && !!savedWt;

      if (state.renpho) {
        const r = state.renpho;
        const rWeight = r.weight_kg != null ? Number(r.weight_kg) : NaN;
        const rBf = r.body_fat_pct != null ? Number(r.body_fat_pct) : NaN;
        const rFatLose = r.fat_to_lose_kg != null ? Number(r.fat_to_lose_kg) : NaN;
        const rMuscle = r.muscle_mass_kg != null ? Number(r.muscle_mass_kg) : NaN;
        const rLbm = r.lean_mass_kg != null ? Number(r.lean_mass_kg) : NaN;
        const rWater = r.water_pct != null ? Number(r.water_pct) : NaN;
        const rVisceral = r.visceral_fat != null ? Number(r.visceral_fat) : NaN;

        let renphoSyncAgeLabel = 'Synced';
        const rSyncTs = r.weight_synced_at || r.last_synced;
        if (rSyncTs) {
          try {
            const dPart = String(rSyncTs).replace('T', ' ').split(' ')[0];
            if (dPart === todayIsoScale) {
              renphoSyncAgeLabel = 'Synced Today';
            } else {
              const formatted = (typeof formatSyncDate === 'function') ? formatSyncDate(dPart, rSyncTs) : dPart;
              renphoSyncAgeLabel = `Synced ${formatted}`;
            }
          } catch (e) {}
        }

        const rWeightSrc = String(r.weight_source || r.source || '');
        const rWeightDate = rSyncTs ? String(rSyncTs).replace('T', ' ').slice(0, 10) : '';
        const rBioDate = r.bio_synced_at ? String(r.bio_synced_at).replace('T', ' ').slice(0, 10) : '';
        const isMndBfEst = rWeightSrc === 'live_mynetdiary_weight';
        const isBfEstimated = Boolean(
          isMndBfEst ||
          r.bf_estimated === true ||
          (rWeightSrc === 'renpho_direct_cloud' && rBioDate && rWeightDate && rBioDate < rWeightDate)
        );

        if (Number.isFinite(rWeight) && rWeight > 0 && !manualOverrideActive) {
          const el1 = document.getElementById('vitalScale');
          if (el1) el1.innerText = Number(rWeight.toFixed(2)).toString().includes('.') ? Number(rWeight.toFixed(2)).toString() : rWeight.toFixed(1);
          const el2 = document.getElementById('bodyScaleWeight');
          if (el2) el2.innerHTML = `${rWeight.toFixed(2)} <small style="font-size:13px;font-weight:400;">kg</small>`;
        }
        if (!manualOverrideActive) {
          const elBfCap = document.getElementById('vitalScaleBfCaption');
          if (Number.isFinite(rBf) && rBf > 0) {
            const el1 = document.getElementById('vitalScaleSub');
            if (el1) el1.innerText = `${rBf.toFixed(1)}`;
            if (elBfCap) {
              elBfCap.innerText = isMndBfEst
                ? 'EST. BF (AWAITING RENPHO)'
                : (isBfEstimated ? 'EST. BF (NO BIA SCAN)' : 'SCALE BODY FAT');
              elBfCap.style.color = isBfEstimated ? '#fbbf24' : 'var(--text-muted)';
            }
            const el2 = document.getElementById('bodyScaleBf');
            if (el2) {
              el2.innerText = isMndBfEst
                ? `${rBf.toFixed(1)}% Est. Body Fat (MND Wt • awaiting Renpho)`
                : (isBfEstimated
                    ? `${rBf.toFixed(1)}% Est. Body Fat (Weight-only scan)`
                    : `${rBf.toFixed(1)}% Body Fat (${renphoSyncAgeLabel})`);
            }
            const el3 = document.getElementById('normBfVal');
            if (el3) el3.innerText = `${rBf.toFixed(1)}%`;
            const el4 = document.getElementById('normBfBadge');
            if (el4) el4.innerText = `TOP ${rBf <= 16.7 ? '12%' : '15%'} LEAN TIER`;
            const elMeasuredLabel = document.getElementById('renphoMeasuredBfLabel');
            if (elMeasuredLabel) {
              elMeasuredLabel.innerText = isMndBfEst
                ? `${rBf.toFixed(1)}% Est. (Awaiting Renpho BIA)`
                : (isBfEstimated ? `${rBf.toFixed(1)}% Est. (No BIA Scan)` : `${rBf.toFixed(1)}% Scale Measured`);
            }
          } else {
            const el1 = document.getElementById('vitalScaleSub');
            if (el1) el1.innerText = '--';
            if (elBfCap) {
              elBfCap.innerText = 'SCALE BODY FAT';
              elBfCap.style.color = 'var(--text-muted)';
            }
            const el2 = document.getElementById('bodyScaleBf');
            if (el2) el2.innerText = 'Pending scan';
            const el3 = document.getElementById('normBfVal');
            if (el3) el3.innerText = '--';
            const el4 = document.getElementById('normBfBadge');
            if (el4) el4.innerText = 'Pending scan';
            const elMeasuredLabel = document.getElementById('renphoMeasuredBfLabel');
            if (elMeasuredLabel) elMeasuredLabel.innerText = 'Pending scan';
          }
          if (Number.isFinite(rFatLose) && rFatLose >= 0) {
            const el1 = document.getElementById('bodyFatToBurnNum');
            if (el1) el1.innerText = `${rFatLose.toFixed(2)} kg (${(rFatLose * 2.20462).toFixed(1)} lbs)`;
            const elGoalLabel = document.getElementById('renphoGoalRunwayLabel');
            const targetWtNum = Number(r.target_weight_at_15pct);
            const goalWtSuffix = (Number.isFinite(targetWtNum) && targetWtNum > 0) ? ` (${targetWtNum.toFixed(2)}kg)` : '';
            if (elGoalLabel) elGoalLabel.innerText = `${rFatLose.toFixed(2)} kg to 15.0% Goal${goalWtSuffix}`;
          } else {
            const el1 = document.getElementById('bodyFatToBurnNum');
            if (el1) el1.innerText = '--';
            const elGoalLabel = document.getElementById('renphoGoalRunwayLabel');
            if (elGoalLabel) elGoalLabel.innerText = 'Pending scan';
          }
        }
        if (Number.isFinite(rMuscle) && rMuscle > 0) {
          const elMuscle = document.getElementById('renphoMuscleVal');
          if (elMuscle) elMuscle.innerText = `${rMuscle.toFixed(1)}kg`;
          const elBodyMuscle = document.getElementById('bodySkeletalMuscleVal');
          if (elBodyMuscle) elBodyMuscle.innerText = `${rMuscle.toFixed(1)} kg`;
        }
        if (Number.isFinite(rLbm) && rLbm > 0) {
          const elLbm = document.getElementById('renphoLbmVal');
          if (elLbm) elLbm.innerText = `${rLbm.toFixed(1)}kg`;
        }
        if (Number.isFinite(rWater) && rWater > 0) {
          const elWater = document.getElementById('renphoWaterVal');
          if (elWater) elWater.innerText = `${rWater.toFixed(1)}%`;
          const elBodyWater = document.getElementById('bodyWaterPctVal');
          if (elBodyWater) elBodyWater.innerText = `${rWater.toFixed(1)}%`;
        }
        if (Number.isFinite(rVisceral)) {
          const elVisceral = document.getElementById('renphoVisceralVal');
          if (elVisceral) elVisceral.innerText = `${rVisceral.toFixed(1)}`;
          const elBodyVisceral = document.getElementById('bodyVisceralVal');
          if (elBodyVisceral) elBodyVisceral.innerText = `Rating ${Math.round(rVisceral)}`;
        }
        if (r.last_synced) {
          const syncEl = document.getElementById('renphoSyncTime');
          try {
            const parts = String(r.last_synced).replace('T', ' ').split(' ');
            const datePart = parts[0];
            const timePart = (parts[1] || '').slice(0, 5);
            const dateLabel = formatSyncDate(datePart, r.last_synced);
            if (syncEl) syncEl.innerText = isMndBfEst ? `${dateLabel} • ${timePart} • MND Wt (Syncing Scale)` : `${dateLabel} • ${timePart}`;
          } catch(e) {}
        }
      }

      // Load manual local storage weight override if no renpho sync exists OR if manual weigh-in today is newer than renpho sync
      if (savedWt && (!state.renpho || (isManualToday && renphoIsOlder))) {
        const pWt = parseFloat(savedWt);
        const pBfRaw = parseFloat(savedBf);
        const pBf = Number.isFinite(pBfRaw) ? pBfRaw : ((window.athleteProfile && Number.isFinite(Number(window.athleteProfile.bodyFatPct))) ? Number(window.athleteProfile.bodyFatPct) : null);
        const lbm = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.leanMassKg)))
          ? Number(window.athleteProfile.leanMassKg)
          : (Number.isFinite(pWt) && pBf !== null ? parseFloat((pWt * (1 - pBf / 100)).toFixed(2)) : null);
        const targetWt = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.targetWeightKg)))
          ? Number(window.athleteProfile.targetWeightKg)
          : (lbm !== null ? parseFloat((lbm / 0.85).toFixed(2)) : null);
        const fatToBurn = (targetWt !== null && Number.isFinite(pWt)) ? parseFloat(Math.max(0, pWt - targetWt).toFixed(2)) : null;
        const vs = document.getElementById('vitalScale');
        if (vs && Number.isFinite(pWt)) vs.innerHTML = `${pWt.toFixed(1)}`;
        const vss = document.getElementById('vitalScaleSub');
        if (vss) vss.innerText = pBf !== null ? `${pBf.toFixed(1)}` : '--';
        const bsw = document.getElementById('bodyScaleWeight');
        if (bsw && Number.isFinite(pWt)) bsw.innerHTML = `${pWt.toFixed(2)} <small style="font-size:13px;font-weight:400;">kg</small>`;
        const bsbf = document.getElementById('bodyScaleBf');
        if (bsbf) bsbf.innerText = pBf !== null ? `${pBf}% Body Fat (Logged Today)` : 'Pending scan';
        const bfb = document.getElementById('bodyFatToBurnNum');
        if (bfb) bfb.innerText = fatToBurn !== null ? `${fatToBurn} kg (${(fatToBurn * 2.20462).toFixed(1)} lbs)` : '--';
        const elGoalLabel = document.getElementById('renphoGoalRunwayLabel');
        if (elGoalLabel) elGoalLabel.innerText = (fatToBurn !== null && targetWt !== null) ? `${fatToBurn} kg to 15.0% Goal (${targetWt.toFixed(2)}kg)` : 'Pending scan';
        const elMeasuredLabel = document.getElementById('renphoMeasuredBfLabel');
        if (elMeasuredLabel) elMeasuredLabel.innerText = pBf !== null ? `${pBf.toFixed(1)}% Scale Measured` : 'Pending scan';
        const nbVal = document.getElementById('normBfVal');
        if (nbVal) nbVal.innerText = pBf !== null ? `${pBf.toFixed(1)}%` : '--';
        const nbBadge = document.getElementById('normBfBadge');
        if (nbBadge) nbBadge.innerText = pBf !== null ? `TOP ${pBf <= 16.7 ? '12%' : '15%'} LEAN TIER` : 'Pending scan';
      }

      // 3. Nutrition Targets
      if (state.nutrition) {
        const n = state.nutrition;
        const inAppBurn = (typeof getTodayInAppBurn === 'function') ? getTodayInAppBurn(state.garmin) : 0;
        const activeBurn = (typeof getTodayActiveBurn === 'function') ? getTodayActiveBurn(state) : inAppBurn;

        const calorieTarget = (n.calorie_target || 2092) + inAppBurn;
        if (n.calorie_target) {
          const el1 = document.getElementById('fuelTargetNum') || document.getElementById('fuelCalTarget');
          if (el1) el1.innerHTML = `${calorieTarget.toLocaleString()} <small style="font-size:13.5px; color:var(--lime);">+${activeBurn} kcal</small>`;
          const el2 = document.getElementById('fuelBudgetNum');
          if (el2) el2.innerText = calorieTarget;
          athleteDailyBudget = calorieTarget;
        }
        if (n.protein_target_g) {
          const el = document.getElementById('macroProtein');
          if (el) el.innerText = `${n.protein_target_g}g`;
          athleteProteinAnchor = n.protein_target_g;
        }
        if (n.carbs_target_g) {
          const el = document.getElementById('macroCarbs');
          if (el) el.innerText = `${n.carbs_target_g}g`;
        }
        if (n.fat_target_g) {
          const el = document.getElementById('macroFat');
          if (el) el.innerText = `${n.fat_target_g}g`;
        }
      }

      try { syncTodayActionGlanceStrip(); } catch (e) { console.warn('[Telemetry] syncTodayActionGlanceStrip notice:', e); }
      if (typeof renderMyNetDiaryEngine === 'function') {
        try { renderMyNetDiaryEngine(); } catch (e) { console.warn('[Telemetry] renderMyNetDiaryEngine notice:', e); }
      }
      if (typeof renderHistoryList === 'function') {
        try { renderHistoryList(); } catch (e) { console.warn('[Telemetry] renderHistoryList notice:', e); }
      }
      if (typeof renderTodayTrainingRecommendations === 'function') {
        try { renderTodayTrainingRecommendations(); } catch (e) { console.warn('[Telemetry] renderTodayTrainingRecommendations notice:', e); }
      }
      try { renderSyncFreshnessStrip(window.PULSE_ANALYTICS_SUMMARY, state); } catch (e) { console.warn('[Telemetry] renderSyncFreshnessStrip notice:', e); }
      try { renderBackupReminderUi(); } catch (e) {}
      if (typeof renderFlexRefeedCard === 'function') {
        try { renderFlexRefeedCard(window.PULSE_ANALYTICS_SUMMARY); } catch (e) { console.warn('[Telemetry] renderFlexRefeedCard notice:', e); }
      }
      if (typeof renderPostRefeedScaleShield === 'function') {
        try { renderPostRefeedScaleShield(window.PULSE_ANALYTICS_SUMMARY); } catch (e) { console.warn('[Telemetry] renderPostRefeedScaleShield notice:', e); }
      }
      if (typeof renderRecompSprintCard === 'function') {
        try { renderRecompSprintCard(window.PULSE_ANALYTICS_SUMMARY); } catch (e) {}
      }
      if (typeof renderWeeklyCoachReviewCard === 'function') {
        try { renderWeeklyCoachReviewCard(); } catch (e) {}
      }
      const _curWinCoach = (typeof getCoachReviewWindow === 'function') ? getCoachReviewWindow() : 7;
      const _cachedCoach = _readCachedWeeklyCoachReview(_curWinCoach);
      const _todayCoachIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : '';
      const _coachBioSig = `${_todayCoachIso}|${_getLiveCoachBiometricsSig(state).sig}`;
      const _coachNeedsRefresh = _isCoachReviewStaleForLiveState(_cachedCoach, state);
      if (!_coachReviewInFlight && _coachNeedsRefresh && _coachAutoRefreshSig[_curWinCoach] !== _coachBioSig && typeof generateWeeklyCoachReview === 'function') {
        _coachReviewHydrated = true;
        _coachAutoRefreshSig[_curWinCoach] = _coachBioSig;
        try { generateWeeklyCoachReview(false, _curWinCoach); } catch (e) {}
      }
      try { fetchAnalyticsSummary(false); } catch (e) { console.warn('[Telemetry] fetchAnalyticsSummary notice:', e); }
      if (typeof renderRenphoTrendChart === 'function') {
        try { renderRenphoTrendChart({ force: false }); } catch (e) { console.warn('[Telemetry] renderRenphoTrendChart notice:', e); }
      }
      if (typeof renderStrengthProgressionChart === 'function') {
        try { renderStrengthProgressionChart({ force: false }); } catch (e) { console.warn('[Telemetry] renderStrengthProgressionChart notice:', e); }
      }
      };
      if (typeof _withPreservedDetails === 'function') {
        _withPreservedDetails(_run);
      } else {
        _run();
      }
    }

    // DYNAMIC TELEMETRY SYNC PIPELINE (Reads Railway /api/live_state)
    async function loadLiveState(options = {}) {
      const silent = Boolean(options && options.silent);
      // Synchronously apply local/baked state on explicit/boot calls (skip duplicate pre-fetch DOM rebuild on silent polls)
      if (!silent && typeof window.BAKED_LIVE_STATE !== 'undefined' && window.BAKED_LIVE_STATE) {
        try {
          applyLiveStateToDom(window.BAKED_LIVE_STATE);
        } catch (preRenderErr) {
          console.warn('[Boot] Pre-fetch cached render notice:', preRenderErr);
        }
      }

      try {
        let state = null;
        let wakeSyncHdr = '';
        try {
          const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
          const res = await fetcher('/api/live_state', {
            timeoutMs: 18000,
            cache: 'no-store',
            promptAuthOn401: !silent
          });
          if (res && res.ok) {
            if (res.headers && typeof res.headers.get === 'function') {
              wakeSyncHdr = String(res.headers.get('X-Pulse-Wake-Sync') || '').trim().toLowerCase();
            }
            state = await res.json();
          }
        } catch(apiErr) {}

        const wakeAttempt = Number((options && options._wakeFollowupAttempt) || 0);
        if (
          (wakeSyncHdr === '1' || wakeSyncHdr === 'running') &&
          !(options && options.skipWakeFollowup) &&
          wakeAttempt < 2
        ) {
          if (window._pulseWakeFollowupTimer) {
            clearTimeout(window._pulseWakeFollowupTimer);
            window._pulseWakeFollowupTimer = null;
          }
          const delayMs = Number(window._pulseWakeFollowupDelayMs || 7500);
          window._pulseWakeFollowupTimer = setTimeout(async () => {
            window._pulseWakeFollowupTimer = null;
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            await loadLiveState({ silent: true, _wakeFollowupAttempt: wakeAttempt + 1 });
            if (typeof fetchAnalyticsSummary === 'function') {
              await fetchAnalyticsSummary(true);
            }
          }, delayMs);
        }

        if (!state && typeof window.BAKED_LIVE_STATE !== 'undefined' && window.BAKED_LIVE_STATE) {
          state = window.BAKED_LIVE_STATE;
        }
        if (!state) return;

        try {
          const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
          if (!window._garminSessionRestored) {
            window._garminSessionRestored = true;
            const todayBackupRaw = localStorage.getItem('pulse_garmin_today_backup');
            let todayGarminBackup = null;
            if (todayBackupRaw) {
              try {
                const parsed = JSON.parse(todayBackupRaw);
                if (parsed && parsed.date === todayIso && parsed.garmin) {
                  todayGarminBackup = parsed.garmin;
                }
              } catch(e) {}
            }
            if (todayGarminBackup) {
              const fetcher = (typeof pulseApiFetch === 'function') ? pulseApiFetch : fetch;
              fetcher('/api/garmin/restore_session', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  garmin_state: todayGarminBackup,
                  date: todayIso
                }),
                promptAuthOn401: false
              })
                .then(r => (r && r.ok) ? r.json() : null)
                .then(resData => {
                  if (resData && resData.state) {
                    applyLiveStateToDom(resData.state);
                  }
                })
                .catch(() => {});
            }
          }
        } catch(e) {}
        
        applyLiveStateToDom(state);
        console.log("✓ Dynamic telemetry successfully synced from /api/live_state");

      } catch(e) {
        console.log("Local cache fallback active:", e.message);
      }
    }

    function setFastingProtocol(key, opts = {}) {
      const protocols = {
        '16_8': { label: '16:8 Protocol', hours: 16 },
        '18_6': { label: '18:6 Protocol', hours: 18 },
        '20_4': { label: '20:4 Protocol', hours: 20 },
        'omad': { label: 'OMAD Protocol', hours: 23 }
      };
      const resolvedKey = protocols[key] ? key : '16_8';
      const p = protocols[resolvedKey];
      window.activeFastingProtocolHours = p.hours;
      const tag = document.getElementById('fastingProtocolTag');
      if (tag) tag.innerText = p.label;

      ['16_8', '18_6', '20_4', 'omad'].forEach(k => {
        const btnId = k === 'omad' ? 'btnFastOMAD' : 'btnFast' + k;
        const btn = document.getElementById(btnId);
        if (btn) {
          if (k === resolvedKey) btn.classList.add('active');
          else btn.classList.remove('active');
        }
      });
      try {
        localStorage.setItem('pulse_fasting_protocol', resolvedKey);
      } catch(e) {}
      if (!(opts && opts.fromBoot) && typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud('fasting_protocol');
      }
    }

    window.dismissBootSplash = function() {
      const el = document.getElementById('pulseBootSplash');
      if (el) el.classList.add('boot-splash-hidden');
    };

    window.forcePulseAppReload = async function() {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (typeof showToast === 'function') {
          showToast('Offline — reconnect before reloading app cache');
        }
        return;
      }
      if (typeof showToast === 'function') {
        showToast('Checking for latest PULSE update...');
      }
      try {
        if (window._pulseSwReg) {
          await window._pulseSwReg.update();
        }
      } catch (e) {}
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch (e) {}
      window.location.reload();
    };

    // INITIALIZATION
    window.addEventListener('load', () => {
      setTimeout(window.dismissBootSplash, 1650);
      let initialArchKey = 'option_a';
      try {
        const savedProfRaw = localStorage.getItem('pulse_equipment_profile');
        const savedProf = savedProfRaw ? JSON.parse(savedProfRaw) : null;
        if (savedProf && typeof savedProf === 'object' && typeof applyEquipmentProfile === 'function') {
          applyEquipmentProfile(savedProf, { fromBoot: true });
          if (savedProf.preset === 'kb_heavy') initialArchKey = 'option_kb';
        } else {
          applyPreset('gym', { fromBoot: true });
        }
      } catch (e) {
        applyPreset('gym', { fromBoot: true });
      }
      loadDailyArchetype(initialArchKey);
      let restored = false;
      try {
        restored = restoreActiveSessionFromLocalStorage();
        if (restored && typeof recoverPendingInlineOvertime === 'function') {
          recoverPendingInlineOvertime();
        }
        restoreActivitiesFromLocalStorage();
        renderCurrentExercise();
      } catch (bootExErr) {
        console.warn('[Boot] Active session recovery error, resetting to daily archetype:', bootExErr);
        try { localStorage.removeItem('pulse_active_session'); } catch (e) {}
        currentExIdx = 0;
        try {
          loadDailyArchetype(initialArchKey);
          renderCurrentExercise();
        } catch (retryErr) {
          console.warn('[Boot] Retry renderCurrentExercise error:', retryErr);
        }
      }
      try { renderHistoryList(); } catch (e) { console.warn('[Boot] renderHistoryList notice:', e); }
      try { renderTodayTrainingRecommendations(); } catch (e) { console.warn('[Boot] renderTodayTrainingRecommendations notice:', e); }
      const bootSync = Promise.resolve(loadLiveState());
      bootSync.then(async () => {
        if (typeof hydrateClientPreferencesFromCloud === 'function') {
          await hydrateClientPreferencesFromCloud();
        }
        if (typeof fetchAnalyticsSummary === 'function') {
          await fetchAnalyticsSummary(true);
        }
      }).catch(() => {});
      checkMndStatus();

      // Sleep-friendly idle-aware polling: keep data fresh while actively interacting,
      // then stop all background HTTP requests after 5m idle / hidden so Railway App Sleeping can sleep cleanly.
      const _IDLE_POLL_CUTOFF_MS = 5 * 60 * 1000;
      window._pulseLastUserActivityMs = Date.now();
      window._isPulseUserActiveForPolling = () => {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return false;
        const lastAct = Number(window._pulseLastUserActivityMs || 0);
        return (Date.now() - lastAct) < _IDLE_POLL_CUTOFF_MS;
      };

      const _pollLiveStateThrottled = () => {
        const nowMs = Date.now();
        if (nowMs - (window._lastLiveStatePollMs || 0) <= 60 * 1000) return;
        window._lastLiveStatePollMs = nowMs;
        loadLiveState({ silent: true });
      };

      const _markPulseUserActivity = () => {
        const nowMs = Date.now();
        const wasIdle = (nowMs - (window._pulseLastUserActivityMs || 0)) >= _IDLE_POLL_CUTOFF_MS;
        window._pulseLastUserActivityMs = nowMs;
        if (wasIdle && (typeof document === 'undefined' || document.visibilityState === 'visible')) {
          _pollLiveStateThrottled();
        }
      };

      ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach((evName) => {
        window.addEventListener(evName, _markPulseUserActivity, { passive: true });
      });

      window._pulseRunIdleAwarePollTick = () => {
        if (window._isPulseUserActiveForPolling()) {
          window._lastLiveStatePollMs = Date.now();
          loadLiveState({ silent: true });
          return true;
        }
        return false;
      };

      setInterval(() => {
        window._pulseRunIdleAwarePollTick();
      }, 5 * 60 * 1000);

      setInterval(() => {
        if (document.visibilityState === 'visible' && typeof renderSyncFreshnessStrip === 'function') {
          renderSyncFreshnessStrip(null, window.BAKED_LIVE_STATE);
        }
      }, 60 * 1000);

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          window._pulseLastUserActivityMs = Date.now();
          _pollLiveStateThrottled();
        }
      });

      window.addEventListener('focus', () => {
        window._pulseLastUserActivityMs = Date.now();
        _pollLiveStateThrottled();
      });

      // Initialize Expanded Fuel & MyNetDiary Macro Engine
      try {
        initMyNetDiaryEngine();
      } catch (mndInitErr) {
        console.warn('[Boot] initMyNetDiaryEngine notice:', mndInitErr);
      }
      try {
        const savedCustomRaw = localStorage.getItem('pulse_custom_goal_macros');
        if (savedCustomRaw && typeof setCustomGoalMacros === 'function') {
          setCustomGoalMacros(JSON.parse(savedCustomRaw), { fromBoot: true });
        }
        const savedGoal = localStorage.getItem('pulse_current_goal');
        if (savedGoal && typeof selectGoal === 'function') {
          selectGoal(savedGoal, { fromBoot: true });
        }
        const savedProDialRaw = localStorage.getItem('pulse_pro_dial_macros');
        if (savedProDialRaw) {
          const pd = JSON.parse(savedProDialRaw);
          if (pd && typeof pd === 'object') {
            window.pulseProDialMacros = pd;
            const spEl = document.getElementById('sliderProtein');
            const sfEl = document.getElementById('sliderFat');
            if (spEl && pd.protein !== undefined && pd.protein !== null) spEl.value = String(pd.protein);
            if (sfEl && pd.fat_pct !== undefined && pd.fat_pct !== null) sfEl.value = String(pd.fat_pct);
            if (typeof updateProDial === 'function') updateProDial();
          }
        }
        const savedFast = localStorage.getItem('pulse_fasting_protocol') || '16_8';
        setFastingProtocol(savedFast, { fromBoot: true });
        const savedDiet = localStorage.getItem('pulse_diet_strategy');
        if (savedDiet && typeof selectDietStrategy === 'function') {
          selectDietStrategy(savedDiet, { fromBoot: true });
        }
        const savedCarbLevel = localStorage.getItem('pulse_carb_cycle_level');
        if (savedCarbLevel && typeof setCarbCycleLevel === 'function') {
          setCarbCycleLevel(savedCarbLevel, { fromBoot: true });
        }
      } catch (e) {
        setFastingProtocol('16_8', { fromBoot: true });
      }

      // Initialize Injuries from localStorage if available
      try {
        const savedInj = localStorage.getItem('pulse_athlete_injuries');
        if (savedInj) {
          athleteInjuries = normalizeAthleteInjuries({ ...athleteInjuries, ...JSON.parse(savedInj) });
        } else {
          athleteInjuries = normalizeAthleteInjuries(athleteInjuries);
        }
      } catch(e) {
        athleteInjuries = normalizeAthleteInjuries(athleteInjuries);
      }
      updateInjuryBadge();

      try { renderBiometricSparklines(); } catch (e) { console.warn('[Boot] renderBiometricSparklines notice:', e); }

      try {
        const urlParams = new URLSearchParams(window.location.search);
        const tabParam = urlParams.get('tab');
        const kbParam = urlParams.get('kb');
        const viewParam = urlParams.get('view');
        const openParam = urlParams.get('open');
        if (tabParam && ['today', 'train', 'timer', 'health', 'fuel', 'body'].includes(tabParam)) {
          switchTab(tabParam);
          if (tabParam === 'train' && kbParam && ['flow_2h', 'flow_1h', 'grinds'].includes(kbParam) && typeof setKbSubMode === 'function') {
            setKbSubMode(kbParam);
          }
          if (tabParam === 'today' && viewParam && ['action', 'coach', 'vitals'].includes(viewParam)) {
            switchTodayView(viewParam);
          }
        } else if (window.location.hash) {
          const tabKey = window.location.hash.replace('#', '');
          if (['today', 'train', 'timer', 'health', 'fuel', 'body'].includes(tabKey)) {
            switchTab(tabKey);
          }
          if ((!tabKey || tabKey === 'today') && viewParam && ['action', 'coach', 'vitals'].includes(viewParam)) {
            switchTodayView(viewParam);
          }
        } else if (viewParam && ['action', 'coach', 'vitals'].includes(viewParam)) {
          switchTodayView(viewParam);
        }
        if (openParam === 'resilience') {
          switchTab('today');
          switchTodayView('action');
          setTimeout(() => {
            if (typeof focusResilienceCheckinCard === 'function') focusResilienceCheckinCard();
          }, 180);
        }
      } catch(e) {}

      if (restored && window._lastRestoredHadWork) {
        const badge = document.getElementById('saveStatusIndicator');
        if (badge) badge.innerText = '🔄 Restored';
      }

      if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
        navigator.serviceWorker.register('/sw.js').then((reg) => {
          console.log('✓ PULSE PWA Service Worker active');
          if (reg) {
            window._pulseSwReg = reg;
            reg.update();
            reg.onupdatefound = () => {
              const installing = reg.installing;
              if (installing) {
                installing.onstatechange = () => {
                  if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                    console.log('New update available in background.');
                  }
                };
              }
            };
          }
        }).catch(e => {
          console.log('PWA Service Worker notice:', e.message);
        });

        let lastSwCheckTs = 0;
        const checkSwUpdate = () => {
          const nowTs = Date.now();
          if (nowTs - lastSwCheckTs < 30000) return;
          lastSwCheckTs = nowTs;
          if (window._pulseSwReg) {
            window._pulseSwReg.update().catch(() => {});
          }
        };
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkSwUpdate();
        });
        window.addEventListener('pageshow', (ev) => {
          if (ev.persisted) checkSwUpdate();
        });

        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (refreshing) return;
          const timerActive = typeof hasActivePulseTimer === 'function' && hasActivePulseTimer();
          const setsActive = typeof sessionLoggedSets !== 'undefined' && sessionLoggedSets && Object.keys(sessionLoggedSets).length > 0;
          if (timerActive || setsActive) {
            refreshing = true;
            if (typeof showToast === 'function') {
              showToast('App update ready', {
                actionLabel: 'Reload now',
                durationMs: 0,
                onAction: () => window.location.reload()
              });
            }
            return;
          }
          refreshing = true;
          window.location.reload();
        });
      }

      console.log("PULSE Hybrid Athlete OS loaded with MyNetDiary daily macro breakdown, voice coaching, and localStorage persistence.");
    });

    // RE-HOMED SHELL MODALS & TELEMETRY OVERRIDES (from workout-engine.js)
    
    function openWeightModal() {
      const cur = document.getElementById('vitalScale')?.innerText || '';
      const parsed = parseFloat(cur);
      const inp = document.getElementById('inputManualWeight');
      if (inp) inp.value = Number.isFinite(parsed) && parsed > 0 ? parsed.toFixed(2) : '';
      const modal = document.getElementById('weightModal');
      if (modal) modal.classList.add('open');
      beep(600, 0.05);
    }
    function closeWeightModal() {
      const modal = document.getElementById('weightModal');
      if (modal) modal.classList.remove('open');
      beep(450, 0.05);
    }
    function saveManualWeight() {
      const inp = document.getElementById('inputManualWeight');
      const val = parseFloat(inp?.value);
      if (!val || isNaN(val) || val < 40 || val > 200) {
        showToast('Please enter a valid weight in kg');
        return;
      }
      const rawExistingLbm = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.leanMassKg)) && Number(window.athleteProfile.leanMassKg) > 0)
        ? Number(window.athleteProfile.leanMassKg)
        : NaN;
      const existingLbm = (Number.isFinite(rawExistingLbm) && rawExistingLbm < val) ? rawExistingLbm : null;
      const inpBfRaw = document.getElementById('inputManualBf')?.value?.trim();
      const inpBf = inpBfRaw ? parseFloat(inpBfRaw) : NaN;
      const hasValidBf = !isNaN(inpBf) && inpBf >= 3 && inpBf <= 60;

      let bfPct = null;
      let newLbm = null;
      let targetWt = null;
      let fatToBurn = null;
      if (hasValidBf) {
        bfPct = parseFloat(inpBf.toFixed(1));
        newLbm = parseFloat((val * (1 - bfPct / 100)).toFixed(2));
      } else if (existingLbm !== null) {
        newLbm = existingLbm;
        const fatKg = Math.max(0, val - newLbm);
        bfPct = parseFloat(((fatKg / val) * 100).toFixed(1));
      }
      if (newLbm !== null) {
        targetWt = parseFloat((newLbm / 0.85).toFixed(2));
        fatToBurn = parseFloat(Math.max(0, val - targetWt).toFixed(2));
      }

      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;

      if (window.athleteProfile) {
        window.athleteProfile.weightKg = val;
        window.athleteProfile.bodyFatPct = bfPct;
        window.athleteProfile.leanMassKg = newLbm;
        window.athleteProfile.targetWeightKg = targetWt;
        window.athleteProfile.fatToLoseKg = fatToBurn;
      }

      window.BAKED_LIVE_STATE = window.BAKED_LIVE_STATE || {};
      window.BAKED_LIVE_STATE.renpho = {
        ...(window.BAKED_LIVE_STATE.renpho || {}),
        weight_kg: val,
        body_fat_pct: bfPct,
        lean_mass_kg: newLbm,
        target_weight_at_15pct: targetWt,
        fat_to_lose_kg: fatToBurn,
        bf_estimated: false,
        weight_source: 'manual_scale_entry',
        weight_synced_at: todayIso
      };

      // Update DOM (plain numeric strings inside #vitalScale and #vitalScaleSub to avoid duplicating static kg/% units)
      const vs = document.getElementById('vitalScale');
      if (vs) vs.innerText = Number(val.toFixed(2)).toString().includes('.') ? Number(val.toFixed(2)).toString() : val.toFixed(1);
      const vss = document.getElementById('vitalScaleSub');
      if (vss) vss.innerText = bfPct !== null ? bfPct.toFixed(1) : '--';
      const bsw = document.getElementById('bodyScaleWeight');
      if (bsw) bsw.innerText = val.toFixed(2);
      const bsbf = document.getElementById('bodyScaleBf');
      if (bsbf) bsbf.innerText = bfPct !== null ? `${bfPct}%` : 'Pending scan';
      const bfb = document.getElementById('bodyFatToBurnNum');
      if (bfb) bfb.innerText = fatToBurn !== null ? `${fatToBurn} kg (${(fatToBurn * 2.20462).toFixed(1)} lbs)` : '--';
      const elGoalLabel = document.getElementById('renphoGoalRunwayLabel');
      if (elGoalLabel) elGoalLabel.innerText = (fatToBurn !== null && targetWt !== null) ? `${fatToBurn} kg to 15.0% Goal (${targetWt.toFixed(2)}kg)` : 'Pending scan';
      const elMeasuredLabel = document.getElementById('renphoMeasuredBfLabel');
      if (elMeasuredLabel) elMeasuredLabel.innerText = bfPct !== null ? `${bfPct.toFixed(1)}% Scale Measured` : 'Pending scan';
      const elNbVal = document.getElementById('normBfVal');
      if (elNbVal) elNbVal.innerText = bfPct !== null ? `${bfPct.toFixed(1)}%` : '--';
      const elNbBadge = document.getElementById('normBfBadge');
      if (elNbBadge) elNbBadge.innerText = bfPct !== null ? `TOP ${bfPct <= 16.7 ? '12%' : '15%'} LEAN TIER` : 'Pending scan';

      localStorage.setItem('pulse_athlete_weight', val.toFixed(2));
      if (bfPct !== null) {
        localStorage.setItem('pulse_athlete_bf', bfPct.toFixed(1));
      } else {
        localStorage.removeItem('pulse_athlete_bf');
      }
      localStorage.setItem('pulse_manual_scale_date', todayIso);
      try { syncTodayActionGlanceStrip(); } catch (e) {}

      const scalePayload = { weight_kg: val, body_fat_pct: hasValidBf ? inpBf : null };
      const _doScaleSync = async () => {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite('/api/renpho/manual', scalePayload, 'POST');
          return;
        }
        try {
          const res = await (typeof pulseApiFetch === 'function' ? pulseApiFetch : fetch)('/api/renpho/manual', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(scalePayload),
            timeoutMs: 12000
          });
          if (!res || !res.ok) {
            const shouldQueue = (typeof _shouldQueueOfflineResponse === 'function')
              ? _shouldQueueOfflineResponse(res)
              : (!res || res.status >= 500 || res.status === 0);
            if (shouldQueue && typeof enqueueOfflineWrite === 'function') {
              enqueueOfflineWrite('/api/renpho/manual', scalePayload, 'POST');
              if (typeof showToast === 'function') showToast('Saved weigh-in locally — queued for cloud sync');
            }
            return;
          }
          const data = await res.json();
          if (data && data.success && data.renpho) {
            if (!window.BAKED_LIVE_STATE) window.BAKED_LIVE_STATE = {};
            window.BAKED_LIVE_STATE.renpho = data.renpho;
            if (data.state && data.state.athlete) {
              window.BAKED_LIVE_STATE.athlete = data.state.athlete;
            }
            if (typeof applyLiveStateToDom === 'function') {
              applyLiveStateToDom(window.BAKED_LIVE_STATE);
            }
            if (typeof renderRenphoTrendChart === 'function') {
              renderRenphoTrendChart({ force: true });
            }
            if (typeof fetchAnalyticsSummary === 'function') {
              fetchAnalyticsSummary(true);
            }
          }
        } catch (err) {
          if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite('/api/renpho/manual', scalePayload, 'POST');
          console.warn('Could not post manual weight:', err);
        }
      };
      _doScaleSync();

      closeWeightModal();
      showToast(bfPct !== null ? `✓ Weigh-in saved: ${val.toFixed(2)} kg (${bfPct}% BF)` : `✓ Weigh-in saved: ${val.toFixed(2)} kg`);
      beep(880, 0.15);
    }



    function isGarminBarbellPlateOnlyEnabled() {
      try {
        const raw = localStorage.getItem('pulse_garmin_barbell_plate_only');
        if (raw === null || raw === undefined) return false;
        return raw === 'true' || JSON.parse(raw) === true;
      } catch (e) {
        return false;
      }
    }

    function updateGarminPlateOnlyToggleUi() {
      const enabled = isGarminBarbellPlateOnlyEnabled();
      const btn = typeof document !== 'undefined' ? document.getElementById('btnGarminPlateOnlyToggle') : null;
      const txt = typeof document !== 'undefined' ? document.getElementById('hdrGarminPlateOnlyTxt') : null;
      if (txt) txt.innerText = enabled ? 'ON (+20kg)' : 'OFF';
      if (btn) {
        btn.style.borderColor = enabled ? 'var(--primary)' : '';
        btn.style.color = enabled ? 'var(--primary)' : '';
      }
    }

    function toggleGarminBarbellPlateOnly() {
      const next = !isGarminBarbellPlateOnlyEnabled();
      try {
        localStorage.setItem('pulse_garmin_barbell_plate_only', JSON.stringify(next));
      } catch (e) {}
      updateGarminPlateOnlyToggleUi();
      if (typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud({ garmin_barbell_plate_only: next }, true);
      }
      if (typeof renderHistoryList === 'function') renderHistoryList();
      if (typeof showToast === 'function') {
        showToast(next
          ? '🏋️ Garmin +20kg barbell bar offset enabled'
          : '⌚ Garmin barbell offset disabled (using watch weight directly)');
      }
      if (typeof beep === 'function') beep(next ? 780 : 540, 0.06);
    }

    function openQuickSettingsModal() {
      updateGarminPlateOnlyToggleUi();
      if (typeof renderBackupReminderUi === 'function') renderBackupReminderUi();
      if (typeof renderSettingsReminderCard === 'function') renderSettingsReminderCard();
      if (typeof refreshPushReminderState === 'function') refreshPushReminderState();
      const modal = document.getElementById('quickSettingsModal');
      if (modal) modal.classList.add('open');
      beep(720, 0.05);
    }

    function closeQuickSettingsModal() {
      const modal = document.getElementById('quickSettingsModal');
      if (modal) modal.classList.remove('open');
      beep(620, 0.04);
    }


    let _activeTelemetryOverrideMetric = null;

    function _postTelemetryOverride(ovBody) {
      const apiBase = (typeof API_BASE !== 'undefined' ? API_BASE : '');
      const url = `${apiBase}/api/telemetry/override`;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite(url, ovBody, 'POST');
        return;
      }
      (typeof pulseApiFetch === 'function' ? pulseApiFetch : fetch)(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ovBody),
        timeoutMs: 4000
      }).then(res => {
        const shouldQueue = (typeof _shouldQueueOfflineResponse === 'function')
          ? _shouldQueueOfflineResponse(res)
          : (!res || res.status >= 500 || res.status === 0);
        if ((!res || !res.ok) && shouldQueue && typeof enqueueOfflineWrite === 'function') {
          enqueueOfflineWrite(url, ovBody, 'POST');
        }
      }).catch(() => {
        if (typeof enqueueOfflineWrite === 'function') enqueueOfflineWrite(url, ovBody, 'POST');
      });
    }

    const TELEMETRY_OVERRIDE_CONFIGS = {
      sleep: {
        title: '✎ Override Sleep Score',
        subtitle: 'Enter Sleep Score (0–100) to override Garmin:',
        invalidMsg: 'Invalid Sleep Score. Enter a number 0–100.',
        apply: (score, todayIso) => {
          window.BAKED_LIVE_STATE = window.BAKED_LIVE_STATE || {};
          window.BAKED_LIVE_STATE.garmin = window.BAKED_LIVE_STATE.garmin || {};
          window.BAKED_LIVE_STATE.garmin.sleep_score = score;
          window.BAKED_LIVE_STATE.garmin.sleep_score_manual_date = todayIso;
          if (window.athleteProfile) {
            window.athleteProfile.sleepScore = score;
          }

          try {
            localStorage.setItem('pulse_sleep_score_override_obj', JSON.stringify({ value: score, date: todayIso, updated_at_ms: Date.now() }));
          } catch(e) {}

          const elSleep = document.getElementById('vSleep');
          if (elSleep) elSleep.innerText = score;
          const sleepRing = document.getElementById('vSleepRing');
          if (sleepRing) {
            const circ = 157;
            const offset = (circ * (1 - (score / 100))).toFixed(1);
            sleepRing.style.strokeDashoffset = offset;
          }

          _postTelemetryOverride({ sleep_score: score, key: 'sleep_score', value: score, date: todayIso, client_date: todayIso, category: 'garmin' });

          syncTodayActionGlanceStrip();
          renderTodayTrainingRecommendations();
          if (typeof renderBiometricSparklines === 'function') renderBiometricSparklines();
          showToast(`✓ Sleep Score updated to ${score}`);
          beep(880, 0.08);
        }
      },
      body_battery: {
        title: '✎ Override Body Battery',
        subtitle: 'Enter Garmin Body Battery % (0–100):',
        invalidMsg: 'Invalid Body Battery. Enter a number 0–100.',
        apply: (bb, todayIso) => {
          window.BAKED_LIVE_STATE = window.BAKED_LIVE_STATE || {};
          window.BAKED_LIVE_STATE.garmin = window.BAKED_LIVE_STATE.garmin || {};
          window.BAKED_LIVE_STATE.garmin.body_battery = bb;
          window.BAKED_LIVE_STATE.garmin.body_battery_manual_date = todayIso;

          try {
            localStorage.setItem('pulse_body_battery_override_obj', JSON.stringify({ value: bb, date: todayIso, updated_at_ms: Date.now() }));
          } catch(e) {}

          const elBb = document.getElementById('vitalBattery');
          if (elBb) elBb.innerText = `${bb}%`;
          const bbRing = document.getElementById('vitalBatteryRing');
          if (bbRing) {
            const circ = 157;
            const offset = (circ * (1 - (bb / 100))).toFixed(1);
            bbRing.style.strokeDashoffset = offset;
          }
          const elBbSub = document.getElementById('vitalBbSub');
          if (elBbSub) {
            elBbSub.innerText = bb >= 85 ? 'Fully Charged' : (bb >= 65 ? 'Charged' : (bb >= 35 ? 'Moderate' : 'Low / Drained'));
          }

          _postTelemetryOverride({ body_battery: bb, key: 'body_battery', value: bb, date: todayIso, client_date: todayIso });

          syncTodayActionGlanceStrip();
          renderTodayTrainingRecommendations();
          if (typeof renderBiometricSparklines === 'function') renderBiometricSparklines();
          showToast(`✓ Body Battery updated to ${bb}%`);
          beep(880, 0.08);
        }
      },
      training_readiness: {
        title: '✎ Override Training Readiness',
        subtitle: 'Enter Garmin Training Readiness (0–100):',
        invalidMsg: 'Invalid Training Readiness. Enter a number 0–100.',
        apply: (tr, todayIso) => {
          window.BAKED_LIVE_STATE = window.BAKED_LIVE_STATE || {};
          window.BAKED_LIVE_STATE.garmin = window.BAKED_LIVE_STATE.garmin || {};
          window.BAKED_LIVE_STATE.garmin.training_readiness = tr;
          window.BAKED_LIVE_STATE.garmin.readiness_manual_date = todayIso;
          if (window.athleteProfile) {
            window.athleteProfile.readiness = tr;
          }

          try {
            localStorage.setItem('pulse_readiness_override_obj', JSON.stringify({ value: tr, date: todayIso, updated_at_ms: Date.now() }));
          } catch(e) {}

          const numEl = document.getElementById('todayDialNum');
          if (numEl) numEl.innerText = tr;
          const ringEl = document.getElementById('todayDialRing');
          if (ringEl) {
            const circ = 427.26;
            const offset = (circ * (1 - (tr / 100))).toFixed(1);
            ringEl.style.strokeDashoffset = offset;
          }
          const subEl = document.getElementById('todayDialSub');
          if (subEl) {
            subEl.innerText = tr >= 85 ? 'Optimal Readiness' : (tr >= 75 ? 'High Readiness' : (tr >= 60 ? 'Moderate Readiness' : 'Recovery Focus'));
          }
          const hdrEl = document.getElementById('hdrReadiness');
          if (hdrEl) {
            hdrEl.innerText = `${tr} READY`;
          }

          _postTelemetryOverride({ training_readiness: tr, key: 'training_readiness', value: tr, date: todayIso, client_date: todayIso });

          syncTodayActionGlanceStrip();
          renderTodayTrainingRecommendations();
          if (typeof renderBiometricSparklines === 'function') renderBiometricSparklines();
          showToast(`✓ Training Readiness updated to ${tr}`);
          beep(880, 0.08);
        }
      }
    };

    function openTelemetryOverrideModal(metricKey, initialValue) {
      const cfg = TELEMETRY_OVERRIDE_CONFIGS[metricKey];
      const modal = document.getElementById('telemetryOverrideModal');
      const titleEl = document.getElementById('telemetryOverrideTitle');
      const subEl = document.getElementById('telemetryOverrideSub');
      const inputEl = document.getElementById('telemetryOverrideInput');
      const errEl = document.getElementById('telemetryOverrideErr');
      if (!cfg || !modal || !inputEl) return;

      _activeTelemetryOverrideMetric = metricKey;
      if (titleEl) titleEl.textContent = cfg.title;
      if (subEl) subEl.textContent = cfg.subtitle;
      if (errEl) {
        errEl.style.display = 'none';
        errEl.textContent = '';
      }
      inputEl.value = initialValue !== undefined && initialValue !== null ? String(initialValue) : '';
      inputEl.onkeydown = (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          submitTelemetryOverrideModal();
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          closeTelemetryOverrideModal();
        }
      };

      modal.classList.add('open');
      setTimeout(() => {
        inputEl.focus();
        inputEl.select();
      }, 30);
    }

    function closeTelemetryOverrideModal() {
      const modal = document.getElementById('telemetryOverrideModal');
      const errEl = document.getElementById('telemetryOverrideErr');
      if (modal) modal.classList.remove('open');
      if (errEl) {
        errEl.style.display = 'none';
        errEl.textContent = '';
      }
      _activeTelemetryOverrideMetric = null;
    }

    function submitTelemetryOverrideModal() {
      const cfg = TELEMETRY_OVERRIDE_CONFIGS[_activeTelemetryOverrideMetric];
      const inputEl = document.getElementById('telemetryOverrideInput');
      const errEl = document.getElementById('telemetryOverrideErr');
      if (!cfg || !inputEl) return;

      const raw = inputEl.value.trim();
      const val = Number(raw);
      if (raw === '' || !/^\d+$/.test(raw) || !Number.isInteger(val) || val < 0 || val > 100) {
        if (errEl) {
          errEl.textContent = cfg.invalidMsg;
          errEl.style.display = 'block';
        }
        if (typeof showToast === 'function') showToast(cfg.invalidMsg);
        inputEl.focus();
        return;
      }

      const todayIso = (typeof getLocalDateStr === 'function')
        ? getLocalDateStr()
        : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
      closeTelemetryOverrideModal();
      cfg.apply(val, todayIso);
    }

    function openSleepOverridePrompt() {
      let currentScore = 76;
      if (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin && window.BAKED_LIVE_STATE.garmin.sleep_score != null) {
        currentScore = window.BAKED_LIVE_STATE.garmin.sleep_score;
      } else if (window.athleteProfile && window.athleteProfile.sleepScore != null) {
        currentScore = window.athleteProfile.sleepScore;
      }
      openTelemetryOverrideModal('sleep', currentScore);
    }

    function openBodyBatteryOverridePrompt() {
      let currentBb = 43;
      if (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin && window.BAKED_LIVE_STATE.garmin.body_battery != null) {
        currentBb = window.BAKED_LIVE_STATE.garmin.body_battery;
      }
      openTelemetryOverrideModal('body_battery', currentBb);
    }

    function openReadinessOverridePrompt() {
      let currentTr = 68;
      if (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin && window.BAKED_LIVE_STATE.garmin.training_readiness != null) {
        currentTr = window.BAKED_LIVE_STATE.garmin.training_readiness;
      } else if (window.athleteProfile && window.athleteProfile.readiness != null) {
        currentTr = window.athleteProfile.readiness;
      }
      openTelemetryOverrideModal('training_readiness', currentTr);
    }

    window.openSleepOverridePrompt = openSleepOverridePrompt;
    window.openBodyBatteryOverridePrompt = openBodyBatteryOverridePrompt;
    window.openReadinessOverridePrompt = openReadinessOverridePrompt;
    window.closeTelemetryOverrideModal = closeTelemetryOverrideModal;
    window.submitTelemetryOverrideModal = submitTelemetryOverrideModal;


    if (typeof window !== 'undefined') {
      window.openWeightModal = openWeightModal;
      window.closeWeightModal = closeWeightModal;
      window.saveManualWeight = saveManualWeight;
      window.isGarminBarbellPlateOnlyEnabled = isGarminBarbellPlateOnlyEnabled;
      window.updateGarminPlateOnlyToggleUi = updateGarminPlateOnlyToggleUi;
      window.toggleGarminBarbellPlateOnly = toggleGarminBarbellPlateOnly;
      window.openQuickSettingsModal = openQuickSettingsModal;
      window.closeQuickSettingsModal = closeQuickSettingsModal;
    }
