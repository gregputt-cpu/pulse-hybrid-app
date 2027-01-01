    const JOINT_CONTRAINDICATIONS = {
      lumbar: new Set([
        'barbell_squat', 'barbell_front_squat', 'barbell_rdl', 'barbell_zercher_squat', 'barbell_z_press', 'barbell_pendlay_row',
        'kb_heavy_rdl', 'kb_swings', 'kb_american_swing', 'kb_spiral_clean_press', 'kb_hang_power_snatch', 'kb_front_rack_squat', 'slam_ball_slams',
        'for_time_kb_chipper', 'emom_hybrid_10', 'amrap_hybrid_10'
      ]),
      shoulders: new Set([
        'weighted_dips', 'bench_dips', 'barbell_z_press', 'barbell_bench_press',
        'kb_clean_and_strict_press', 'half_kneeling_kb_press', 'pike_pushups',
        'kb_american_swing', 'kb_spiral_clean_press', 'kb_hang_power_snatch', 'bw_side_plank_rotation'
      ]),
      knees: new Set([
        'barbell_squat', 'barbell_front_squat', 'barbell_zercher_squat', 'kb_front_rack_squat', 'goblet_squat', 'split_squat',
        'kb_bulgarian_split_squat', 'kb_cossack_squat',
        'box_step_ups', 'speed_rope_intervals', 'emom_hybrid_10', 'amrap_hybrid_10', 'for_time_kb_chipper',
        'kb_goblet_lunge'
      ]),
      elbows: new Set([
        'weighted_dips', 'bench_dips', 'kb_clean_and_strict_press', 'kb_hang_power_snatch', 'barbell_floor_press',
        'narrow_pushups', 'pushups_renegade', 'slam_ball_slams', 'pull_ups'
      ]),
      wrists: new Set([
        'pushups_renegade', 'narrow_pushups', 'incline_pushups', 'pike_pushups', 'plank_shoulder_taps',
        'weighted_dips', 'bench_dips', 'kb_clean_and_strict_press', 'kb_spiral_clean_press', 'kb_hang_power_snatch',
        'bw_side_plank_rotation', 'kb_front_rack_squat',
        'barbell_zercher_squat', 'barbell_front_squat', 'emom_hybrid_10', 'amrap_hybrid_10', 'for_time_kb_chipper'
      ]),
      ankles: new Set([
        'speed_rope_intervals', 'box_step_ups', 'farmers_walk', 'kb_suitcase_carry', 'split_squat',
        'kb_bulgarian_split_squat', 'kb_cossack_squat',
        'barbell_squat', 'barbell_front_squat', 'single_leg_rdl', 'emom_hybrid_10', 'amrap_hybrid_10', 'for_time_kb_chipper'
      ])
    };

    const KB_FLOW_CONTRAINDICATIONS = {
      kb_flow_2h_out_about: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_2h_tactical_upper: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_2h_gladiator_post: new Set(['lumbar', 'shoulders', 'knees', 'wrists', 'ankles']),
      kb_flow_2h_pyramid_1_5: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_2h_overhead_atlas: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_2h_thruster_engine: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_2h_skyline_ladder: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_2h_swing_skip_gauntlet: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_1h_armor_chain: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_1h_viking_warrior: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_1h_dan_john_grind: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_1h_combat_core: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_1h_waiter_iron: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_1h_snatch_lockout: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles']),
      kb_flow_1h_turkish_titan: new Set(['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles'])
    };

    const _JOINT_DOMAIN_LABELS = {
      lumbar: 'Lower Back',
      shoulders: 'Shoulder',
      knees: 'Knee',
      elbows: 'Elbow',
      wrists: 'Wrist',
      ankles: 'Ankle'
    };

    function _formatJointDomainList(domains) {
      const arr = Array.isArray(domains) ? domains.filter(Boolean) : [];
      if (!arr.length) return 'Joint';
      return arr.map(d => _JOINT_DOMAIN_LABELS[d] || (d.charAt(0).toUpperCase() + d.slice(1))).join(' / ');
    }

    const JOINT_SAFE_SWAPS = {
      lumbar: ['glute_bridge_hold', 'hip_thrust_weighted', 'landmine_press', 'pull_ups', 'inverted_row', 'db_press', 'half_kneeling_kb_press', 'band_pull_aparts', 'zone2_flush', 'deadbug_hold', 'thoracic_openers'],
      shoulders: ['landmine_press', 'landmine_row', 'db_close_grip_press', 'kb_heavy_rdl', 'goblet_squat', 'kb_swings', 'kb_gorilla_row', 'kb_suitcase_carry', 'band_pull_aparts', 'glute_bridge_hold', 'deadbug_hold', 'zone2_flush'],
      knees: ['landmine_press', 'landmine_row', 'pull_ups', 'kb_heavy_rdl', 'kb_swings', 'half_kneeling_kb_press', 'kb_gorilla_row', 'kb_suitcase_carry', 'knee_tke', 'glute_bridge_hold', 'hip_thrust_weighted', 'zone2_flush', 'deadbug_hold'],
      elbows: ['landmine_press', 'landmine_row', 'hip_thrust_weighted', 'barbell_pendlay_row', 'db_close_grip_press', 'band_pull_aparts', 'kb_swings', 'goblet_squat', 'kb_heavy_rdl', 'kb_front_rack_squat', 'kb_gorilla_row', 'kb_suitcase_carry', 'single_leg_rdl', 'glute_bridge_hold', 'zone2_flush', 'deadbug_hold', 'thoracic_openers'],
      wrists: ['landmine_row', 'kb_heavy_rdl', 'kb_swings', 'kb_gorilla_row', 'kb_suitcase_carry', 'glute_bridge_hold', 'hip_thrust_weighted', 'deadbug_hold', 'zone2_flush'],
      ankles: ['landmine_press', 'landmine_row', 'pull_ups', 'half_kneeling_kb_press', 'kb_gorilla_row', 'kb_heavy_rdl', 'db_press', 'zone2_flush', 'glute_bridge_hold', 'hip_thrust_weighted', 'deadbug_hold', 'thoracic_openers']
    };

    const JOINT_MOBILITY_FALLBACKS = ['deadbug_hold', 'glute_bridge_hold', 'zone2_flush', 'thoracic_openers'];

    const MOVEMENT_RESTRICTION_EXERCISES = {
      axial_spinal_loading: new Set(['barbell_squat', 'barbell_front_squat', 'barbell_zercher_squat', 'barbell_z_press', 'barbell_pendlay_row', 'kb_front_rack_squat', 'kb_spiral_clean_press', 'farmers_walk', 'kb_suitcase_carry']),
      deep_hip_hinge: new Set(['barbell_rdl', 'kb_heavy_rdl', 'db_rdl', 'single_leg_rdl', 'kb_swings', 'kb_american_swing', 'kb_hang_power_snatch', 'slam_ball_slams', 'barbell_pendlay_row', 'kb_gorilla_row', 'for_time_kb_chipper', 'emom_hybrid_10', 'amrap_hybrid_10']),
      overhead_pressing: new Set(['barbell_z_press', 'kb_clean_and_strict_press', 'kb_spiral_clean_press', 'kb_hang_power_snatch', 'kb_american_swing', 'half_kneeling_kb_press', 'pike_pushups']),
      deep_horizontal_push: new Set(['weighted_dips', 'bench_dips', 'barbell_bench_press', 'pushups_renegade', 'narrow_pushups', 'incline_pushups']),
      deep_knee_flexion: new Set(['barbell_squat', 'barbell_front_squat', 'barbell_zercher_squat', 'kb_front_rack_squat', 'goblet_squat', 'split_squat', 'kb_bulgarian_split_squat', 'kb_cossack_squat', 'box_step_ups', 'kb_goblet_lunge']),
      ballistic_impact: new Set(['speed_rope_intervals', 'tabata_rope_core', 'kb_swings', 'kb_american_swing', 'kb_hang_power_snatch', 'slam_ball_slams', 'emom_hybrid_10', 'amrap_hybrid_10', 'for_time_kb_chipper']),
      terminal_elbow_lockout: new Set(['weighted_dips', 'bench_dips', 'barbell_bench_press', 'barbell_floor_press', 'kb_clean_and_strict_press', 'half_kneeling_kb_press', 'narrow_pushups', 'pushups_renegade', 'pike_pushups']),
      wrist_extension_load: new Set(['pushups_renegade', 'narrow_pushups', 'incline_pushups', 'pike_pushups', 'plank_shoulder_taps', 'weighted_dips', 'bench_dips', 'kb_clean_and_strict_press', 'kb_spiral_clean_press', 'kb_hang_power_snatch', 'kb_front_rack_squat', 'barbell_zercher_squat', 'barbell_front_squat']),
      heavy_grip_pull: new Set(['barbell_rdl', 'kb_heavy_rdl', 'db_rdl', 'barbell_pendlay_row', 'barbell_yates_row', 'kb_gorilla_row', 'kb_bulgarian_split_squat', 'db_single_arm_row', 'inverted_row', 'farmers_walk', 'kb_suitcase_carry', 'landmine_row', 'pull_ups']),
      explosive_calf_achilles: new Set(['speed_rope_intervals', 'tabata_rope_core', 'box_step_ups', 'split_squat', 'emom_hybrid_10', 'amrap_hybrid_10', 'for_time_kb_chipper'])
    };

    function _hasRequiredGearForExercise(ex, gear) {
      if (!ex || !Array.isArray(ex.requiredGear) || ex.requiredGear.length === 0) return true;
      if (!gear || typeof gear !== 'object') return true;
      for (const rawKey of ex.requiredGear) {
        const gKey = rawKey === 'dumbbells' ? 'db' : rawKey;
        const entry = gear[gKey];
        if (!entry || (!entry.active && !entry.has)) return false;
      }
      return true;
    }

    const _KB_CENTRIC_HYBRID_IDS = new Set([
      'for_time_kb_chipper',
      'emom_hybrid_10',
      'amrap_hybrid_10'
    ]);

    function _isExerciseGearCompatible(ex, gCfg, archetypeKey = '') {
      if (!ex) return false;
      if (!_hasRequiredGearForExercise(ex, gCfg)) return false;
      if (gCfg && typeof gCfg === 'object' && archetypeKey !== 'option_kb' && gCfg.kb && !gCfg.kb.active) {
        if (_KB_CENTRIC_HYBRID_IDS.has(ex.id)) return false;
      }
      return true;
    }

    const EXCLUDED_WORKOUT_FLOOR_PRESS_IDS = new Set(['barbell_floor_press', 'kb_goblet_floor_press']);

    function _filterAndSwapForEquipment(candidateObjs, gCfg, allExercises, injuries, swapOpts, archetypeKey = '') {
      if (!Array.isArray(candidateObjs) || !gCfg || typeof gCfg !== 'object') {
        return Array.isArray(candidateObjs) ? candidateObjs : [];
      }
      const catalog = Array.isArray(allExercises) ? allExercises : [];
      const inj = injuries || (typeof athleteInjuries !== 'undefined' ? athleteInjuries : {});
      const prefGear = (swapOpts && swapOpts.preferredGear) ? String(swapOpts.preferredGear) : null;
      const usedIds = new Set();
      candidateObjs.forEach((ex) => {
        if (ex && ex.id && _isExerciseGearCompatible(ex, gCfg, archetypeKey)) {
          usedIds.add(ex.id);
        }
      });

      const pickGearReplacement = (origEx) => {
        const origFam = origEx && origEx.family ? origEx.family : '';
        const isEligible = (cand) => {
          if (!cand || !cand.id || usedIds.has(cand.id)) return false;
          if (EXCLUDED_WORKOUT_FLOOR_PRESS_IDS.has(cand.id)) return false;
          if (cand.format === 'kb_flow') return false;
          if (!_isExerciseGearCompatible(cand, gCfg, archetypeKey)) return false;
          if (isExerciseContraindicated(cand, inj)) return false;
          return true;
        };
        const hasPref = (cand) => Boolean(prefGear && Array.isArray(cand.requiredGear) && cand.requiredGear.includes(prefGear));
        const isBwOrMob = (cand) => (
          cand.family === 'core' ||
          cand.family === 'cardio' ||
          cand.family === 'mobility' ||
          !Array.isArray(cand.requiredGear) ||
          cand.requiredGear.length === 0
        );
        return catalog.find(c => isEligible(c) && hasPref(c) && origFam && c.family === origFam)
          || catalog.find(c => isEligible(c) && origFam && c.family === origFam)
          || catalog.find(c => isEligible(c) && hasPref(c))
          || catalog.find(c => isEligible(c) && isBwOrMob(c))
          || catalog.find(c => isEligible(c))
          || null;
      };

      const out = [];
      for (const ex of candidateObjs) {
        if (!ex || !ex.id) continue;
        if (_isExerciseGearCompatible(ex, gCfg, archetypeKey)) {
          out.push(ex);
          continue;
        }
        const replacement = pickGearReplacement(ex);
        if (replacement) {
          usedIds.add(replacement.id);
          out.push({ ...replacement });
        }
      }
      return out;
    }

    function _doesDomainRestrictExercise(exId, domain, inj, isKbFlow) {
      const kbFlowJoints = isKbFlow ? KB_FLOW_CONTRAINDICATIONS[exId] : null;
      if (isKbFlow) {
        return kbFlowJoints ? kbFlowJoints.has(domain) : true;
      }
      if (JOINT_CONTRAINDICATIONS[domain] && JOINT_CONTRAINDICATIONS[domain].has(exId)) {
        return true;
      }
      const constraintsMap = (inj.active_constraints && typeof inj.active_constraints === 'object') ? inj.active_constraints : null;
      if (constraintsMap && constraintsMap[domain] && typeof constraintsMap[domain] === 'object') {
        const c = constraintsMap[domain];
        if (Array.isArray(c.restricted_exercise_ids) && c.restricted_exercise_ids.includes(exId)) {
          return true;
        }
        if (Array.isArray(c.movement_restrictions)) {
          for (const restr of c.movement_restrictions) {
            const rSet = MOVEMENT_RESTRICTION_EXERCISES[restr];
            if (rSet && rSet.has(exId)) return true;
          }
        }
      }
      return false;
    }

    function getContraindicatingDomains(exOrId, injuries) {
      const inj = injuries || (typeof athleteInjuries !== 'undefined' ? athleteInjuries : null);
      if (!inj || typeof inj !== 'object') return [];
      const exId = typeof exOrId === 'string' ? exOrId : (exOrId && exOrId.id ? exOrId.id : '');
      if (!exId) return [];
      const isKbFlow = exId.startsWith('kb_flow_2h_') || exId.startsWith('kb_flow_1h_');
      const isRed = Boolean(inj.last_diagnostic_summary && inj.last_diagnostic_summary.triage_level === 'red_seek_care');
      const jointMeta = (inj.joint_meta && typeof inj.joint_meta === 'object') ? inj.joint_meta : null;
      const domains = [];
      for (const domain of Object.keys(JOINT_CONTRAINDICATIONS)) {
        if (!inj[domain]) continue;
        const stage = (jointMeta && jointMeta[domain] && jointMeta[domain].stage) ? String(jointMeta[domain].stage) : 'restricted';
        if (stage === 'light_retest' && !isRed) continue;
        if (_doesDomainRestrictExercise(exId, domain, inj, isKbFlow)) {
          domains.push(domain);
        }
      }
      return domains;
    }

    function getLightRetestDomains(exOrId, injuries) {
      const inj = injuries || (typeof athleteInjuries !== 'undefined' ? athleteInjuries : null);
      if (!inj || typeof inj !== 'object') return [];
      const isRed = Boolean(inj.last_diagnostic_summary && inj.last_diagnostic_summary.triage_level === 'red_seek_care');
      if (isRed) return [];
      const exId = typeof exOrId === 'string' ? exOrId : (exOrId && exOrId.id ? exOrId.id : '');
      if (!exId) return [];
      const isKbFlow = exId.startsWith('kb_flow_2h_') || exId.startsWith('kb_flow_1h_');
      const jointMeta = (inj.joint_meta && typeof inj.joint_meta === 'object') ? inj.joint_meta : null;
      if (!jointMeta) return [];
      const domains = [];
      for (const domain of Object.keys(JOINT_CONTRAINDICATIONS)) {
        if (!inj[domain]) continue;
        const stage = (jointMeta[domain] && jointMeta[domain].stage) ? String(jointMeta[domain].stage) : 'restricted';
        if (stage !== 'light_retest') continue;
        if (_doesDomainRestrictExercise(exId, domain, inj, isKbFlow)) {
          domains.push(domain);
        }
      }
      return domains;
    }

    const _RACK_BENCH_STATION_IDS = new Set([
      'barbell_squat',
      'barbell_front_squat',
      'barbell_bench_press',
      'barbell_zercher_squat',
      'barbell_z_press'
    ]);
    const _FLOOR_BAR_STATION_IDS = new Set([
      'barbell_rdl',
      'barbell_pendlay_row',
      'barbell_yates_row',
      'barbell_floor_press',
      'hip_thrust_weighted'
    ]);
    const _LANDMINE_STATION_IDS = new Set([
      'landmine_press',
      'landmine_row'
    ]);

    function getHomeGymStation(exOrId) {
      const exObj = (exOrId && typeof exOrId === 'object') ? exOrId : null;
      const exId = typeof exOrId === 'string' ? exOrId : (exObj && exObj.id ? String(exObj.id) : '');
      if (_RACK_BENCH_STATION_IDS.has(exId)) {
        return { order: 1, key: 'rack_bench', label: '🏋️ Rack / Bench' };
      }
      if (_FLOOR_BAR_STATION_IDS.has(exId)) {
        return { order: 2, key: 'floor_bar', label: '🧱 Floor Bar' };
      }
      if (_LANDMINE_STATION_IDS.has(exId) || (exObj && Array.isArray(exObj.requiredGear) && exObj.requiredGear.includes('landmine'))) {
        return { order: 3, key: 'landmine', label: '📐 Landmine' };
      }
      return { order: 4, key: 'zero_setup', label: '⚡ Zero Setup' };
    }

    function orderExercisesByStation(exercises) {
      if (!Array.isArray(exercises) || exercises.length <= 1) return Array.isArray(exercises) ? exercises : [];
      return exercises
        .map((item, idx) => ({ item, idx, order: getHomeGymStation(item).order }))
        .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.idx - b.idx))
        .map((entry) => entry.item);
    }

    function isExerciseContraindicated(exOrId, injuries) {
      return getContraindicatingDomains(exOrId, injuries).length > 0;
    }

    function applyJointSafeSwaps(candidateList, targetCount = 5, injuries = null, gear = null, opts = null) {
      if (!Array.isArray(candidateList)) return [];
      const inj = injuries || (typeof athleteInjuries !== 'undefined' ? athleteInjuries : {});
      const gCfg = gear || (typeof gearConfig !== 'undefined' ? gearConfig : null);
      const prefGear = (opts && opts.preferredGear) ? String(opts.preferredGear) : null;
      const allEx = (typeof getAllExercises === 'function')
        ? getAllExercises()
        : (typeof masterExercises !== 'undefined' ? masterExercises : []);
      const isIdMode = candidateList.length > 0 && typeof candidateList[0] === 'string';
      const usedIds = new Set();
      const reservedSafeIds = new Set();
      const result = [];

      const findExObj = (item) => {
        if (!item) return null;
        if (typeof item === 'string') return allEx.find(e => e.id === item) || { id: item, requiredGear: [] };
        return item;
      };

      for (const item of candidateList) {
        const ex = findExObj(item);
        if (ex && ex.id && !isExerciseContraindicated(ex, inj)) {
          reservedSafeIds.add(ex.id);
        }
      }

      const _getFamilyRegion = (fam) => {
        if (fam === 'horizontal_push' || fam === 'vertical_push' || fam === 'pull') return 'upper';
        if (fam === 'squat' || fam === 'hip_hinge') return 'lower';
        return fam || '';
      };

      const pickSafeReplacement = (triggeringDomains, origEx = null) => {
        const preferredOrder = [];
        triggeringDomains.forEach((d) => {
          (JOINT_SAFE_SWAPS[d] || []).forEach((sid) => {
            if (!preferredOrder.includes(sid)) preferredOrder.push(sid);
          });
        });
        const origFam = origEx && origEx.family ? origEx.family : '';
        const origReg = _getFamilyRegion(origFam);
        const tryPool = (requireGear, preferMatchGear, matchFamily) => {
          for (const sid of preferredOrder) {
            if (usedIds.has(sid) || reservedSafeIds.has(sid)) continue;
            const cand = allEx.find(e => e.id === sid);
            if (!cand) continue;
            if (preferMatchGear && (!Array.isArray(cand.requiredGear) || !cand.requiredGear.includes(prefGear))) continue;
            if (matchFamily && origFam) {
              const candReg = _getFamilyRegion(cand.family);
              if (cand.family !== origFam && (!origReg || candReg !== origReg)) continue;
            }
            if (isExerciseContraindicated(cand, inj)) continue;
            if (requireGear && !_hasRequiredGearForExercise(cand, gCfg)) continue;
            return cand;
          }
          if (preferMatchGear || matchFamily) return null;
          for (const fid of JOINT_MOBILITY_FALLBACKS) {
            if (usedIds.has(fid) || reservedSafeIds.has(fid)) continue;
            const cand = allEx.find(e => e.id === fid) || { id: fid, name: fid, family: 'mobility', setsCount: 3, rest: '60s', requiredGear: [] };
            if (isExerciseContraindicated(cand, inj)) continue;
            if (requireGear && !_hasRequiredGearForExercise(cand, gCfg)) continue;
            return cand;
          }
          return null;
        };
        if (prefGear) {
          return tryPool(true, true, true)
            || tryPool(true, true, false)
            || tryPool(true, false, true)
            || tryPool(true, false, false)
            || tryPool(false, true, true)
            || tryPool(false, true, false)
            || tryPool(false, false, true)
            || tryPool(false, false, false);
        }
        return tryPool(true, false, true)
          || tryPool(true, false, false)
          || tryPool(false, false, true)
          || tryPool(false, false, false);
      };

      const formatItem = (exObj, originalItem, swapReason, jointSwapMeta) => {
        if (isIdMode) return exObj.id;
        if (originalItem && typeof originalItem === 'object' && originalItem.id === exObj.id && !swapReason) {
          return originalItem;
        }
        const rx = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad(exObj.id, exObj) : null;
        return {
          ...exObj,
          targetWeight: rx ? rx.weight : (typeof exObj.getBaseWeight === 'function' ? exObj.getBaseWeight() : (exObj.targetWeight ?? 'Body')),
          targetReps: rx ? rx.reps : (typeof exObj.getBaseReps === 'function' ? exObj.getBaseReps() : (exObj.targetReps ?? 8)),
          rationale: swapReason ? `${swapReason} ${exObj.rationale || ''}`.trim() : (exObj.rationale || ''),
          ...(jointSwapMeta ? { jointSwapInfo: jointSwapMeta } : {})
        };
      };

      for (const item of candidateList) {
        const ex = findExObj(item);
        if (!ex || !ex.id) continue;
        const bad = isExerciseContraindicated(ex, inj);
        if (!bad && !usedIds.has(ex.id)) {
          usedIds.add(ex.id);
          result.push(formatItem(ex, item, null, null));
          continue;
        }
        if (bad) {
          const domains = getContraindicatingDomains(ex, inj);
          const replacement = pickSafeReplacement(domains, ex);
          if (replacement && !usedIds.has(replacement.id)) {
            usedIds.add(replacement.id);
            const tag = `[🛡️ ${domains.map(d => d.charAt(0).toUpperCase() + d.slice(1)).join('/')}-Safe Swap]`;
            const swapMeta = {
              domains,
              replacedId: ex.id,
              replacedName: ex.name || ex.id
            };
            result.push(formatItem(replacement, item, tag, swapMeta));
          }
        }
      }

      if (result.length === 0) {
        for (const fid of JOINT_MOBILITY_FALLBACKS) {
          if (usedIds.has(fid)) continue;
          const cand = allEx.find(e => e.id === fid) || { id: fid, name: fid, family: 'mobility', setsCount: 3, rest: '60s', requiredGear: [] };
          if (!isExerciseContraindicated(cand, inj)) {
            usedIds.add(cand.id);
            result.push(isIdMode ? cand.id : formatItem(cand, null, '[🛡️ Joint-Safe Mobility]', null));
          }
        }
      }

      return (typeof targetCount === 'number' && targetCount > 0) ? result.slice(0, targetCount) : result;
    }

    if (typeof window !== 'undefined') {
      window.KB_FLOW_CONTRAINDICATIONS = KB_FLOW_CONTRAINDICATIONS;
      window._formatJointDomainList = _formatJointDomainList;
      window.getContraindicatingDomains = getContraindicatingDomains;
      window.getLightRetestDomains = getLightRetestDomains;
      window.getHomeGymStation = getHomeGymStation;
      window.orderExercisesByStation = orderExercisesByStation;
      window.MOVEMENT_RESTRICTION_EXERCISES = MOVEMENT_RESTRICTION_EXERCISES;
      window.isExerciseContraindicated = isExerciseContraindicated;
      window.applyJointSafeSwaps = applyJointSafeSwaps;
    }

    function _syncGearConfigToMode(gearMode, opts = {}) {
      if (typeof gearConfig === 'undefined' || !gearConfig) return;
      const mode = String(gearMode || 'gym').toLowerCase();
      const gymDefaults = (typeof presetProfiles !== 'undefined' && presetProfiles.gym && presetProfiles.gym.gear)
        ? presetProfiles.gym.gear
        : { barbell: true, bench: true, pullupbar: true, landmine: true, dipbar: false, db: false, kb: false, slamball: false, sandbag: false, ropes: false, speedrope: true, lowceiling: true };
      const kbDefaults = (typeof presetProfiles !== 'undefined' && presetProfiles.kb_heavy && presetProfiles.kb_heavy.gear)
        ? presetProfiles.kb_heavy.gear
        : { barbell: false, bench: false, pullupbar: false, landmine: false, dipbar: false, db: false, kb: true, slamball: false, sandbag: false, ropes: false, speedrope: false, lowceiling: true };
      const bwDefaults = { barbell: false, bench: false, pullupbar: false, landmine: false, dipbar: false, db: false, kb: false, slamball: false, sandbag: false, ropes: false, speedrope: true, lowceiling: true };

      const targetMap = mode === 'kb' ? kbDefaults : (mode === 'bodyweight' ? bwDefaults : gymDefaults);
      Object.keys(targetMap).forEach((k) => {
        if (!gearConfig[k]) gearConfig[k] = { active: Boolean(targetMap[k]) };
        else gearConfig[k].active = Boolean(targetMap[k]);
        const el = document.getElementById(`gear_${k}`);
        if (el) el.classList.toggle('checked', gearConfig[k].active);
      });
      Object.keys(gearConfig).forEach((k) => {
        if (gearConfig[k] && gearConfig[k].weight !== undefined) {
          const sel = document.getElementById(`select_${k}`);
          if (sel) sel.value = gearConfig[k].weight;
        }
      });

      const nextPreset = mode === 'kb' ? 'kb_heavy' : (mode === 'bodyweight' ? 'cardio' : 'gym');
      if (typeof currentPreset !== 'undefined') currentPreset = nextPreset;
      if (typeof document !== 'undefined' && document.querySelectorAll) {
        document.querySelectorAll('.btn-preset').forEach(b => b.classList.remove('active'));
        const formattedKey = nextPreset === 'kb_heavy' ? 'Kb_heavy' : (nextPreset.charAt(0).toUpperCase() + nextPreset.slice(1));
        const presetBtn = document.getElementById(`preset${formattedKey}`);
        if (presetBtn) presetBtn.classList.add('active');
      }
      if (typeof updateEquipmentTriggerSummary === 'function') updateEquipmentTriggerSummary();
      if (typeof _saveEquipmentProfile === 'function') _saveEquipmentProfile({ fromBoot: Boolean(opts && opts.fromBoot) });
    }
    if (typeof window !== 'undefined') {
      window._syncGearConfigToMode = _syncGearConfigToMode;
    }

    function _formatActiveGearStatus(archKey, kbSubMode) {
      if (archKey === 'option_kb') {
        if (typeof window !== 'undefined' && window._activePlanIsFallbackSequence) {
          return 'Joint-Safe KB Adaptation (Flows Restricted)';
        }
        return kbSubMode === 'flow_2h'
          ? '2H KB Flow (30m AMRAP)'
          : (kbSubMode === 'flow_1h' ? '1H KB Flow (30m AMRAP)' : `Heavy KB (${(typeof gearConfig !== 'undefined' && gearConfig.kb && gearConfig.kb.weight) || '20kg'})`);
      }
      if (archKey === 'option_a') {
        const g = (typeof gearConfig !== 'undefined' && gearConfig) ? gearConfig : {};
        const parts = [];
        if (g.barbell && g.barbell.active) parts.push('20kg Bar & Rack');
        if (g.bench && g.bench.active) parts.push('Flat Bench');
        if (g.pullupbar && g.pullupbar.active) parts.push('Pull-Up Bar');
        if (g.landmine && g.landmine.active) parts.push('Landmine');
        if (g.dipbar && g.dipbar.active) parts.push('Dip Station');
        if (g.db && g.db.active) parts.push('Dumbbells');
        return parts.length ? `Home Gym: ${parts.slice(0, 3).join(', ')}` : '20kg Bar, Squat Rack & Plates';
      }
      if (archKey === 'option_b') return 'Pick 1 Session (Zone 2, Rope, EMOM, AMRAP)';
      return 'Bodyweight & Incline Cadence';
    }
    if (typeof window !== 'undefined') {
      window._formatActiveGearStatus = _formatActiveGearStatus;
    }

    function loadDailyArchetype(key, options = null) {
      if (typeof inlineTimerState !== 'undefined' && inlineTimerState && inlineTimerState.overtimeActive) {
        if (typeof showToast === 'function') showToast('⏱ Finish or discard overtime first');
        return;
      }
      if (typeof clearInlineOvertimeState === 'function') clearInlineOvertimeState();
      if (typeof stopInlineTimer === 'function') stopInlineTimer();
      const opts = (options && typeof options === 'object') ? options : {};
      currentArchetypeKey = key || 'option_a';
      let kbSubMode = getKbSubMode();
      if (opts.kbSubModeOverride && ['flow_2h', 'flow_1h', 'grinds'].includes(opts.kbSubModeOverride)) {
        kbSubMode = opts.kbSubModeOverride;
        try { localStorage.setItem('pulse_kb_submode', opts.kbSubModeOverride); } catch (e) {}
      }
      const verdict = (typeof computeTodayWorkoutVerdict === 'function') ? computeTodayWorkoutVerdict() : null;
      const todayTimeMode = (typeof getTodayTimeMode === 'function') ? getTodayTimeMode() : '45m';
      let targetCount = todayTimeMode === '20m' ? 3 : (todayTimeMode === '35m' ? 4 : 5);
      if (typeof window !== 'undefined') {
        window._activePlanIsFallbackSequence = false;
        window._activePlanRestrictionBanner = null;
      }

      if (currentArchetypeKey === 'option_a' && typeof gearConfig !== 'undefined' && gearConfig && gearConfig.barbell && !gearConfig.barbell.active) {
        _syncGearConfigToMode('gym', { fromBoot: false });
      } else if (currentArchetypeKey === 'option_kb' && typeof gearConfig !== 'undefined' && gearConfig && gearConfig.kb && !gearConfig.kb.active) {
        _syncGearConfigToMode('kb', { fromBoot: false });
      }

      const exerciseMatrix = {
        active_conditioning: {
          option_b: ['speed_rope_intervals', 'zone2_flush', 'tabata_rope_core', 'emom_hybrid_10', 'amrap_hybrid_10'],
          option_c: ['zone2_flush', 'glute_bridge_hold', 'thoracic_openers', 'couch_stretch_flow', 'deadbug_hold'],
          option_a: ['barbell_bench_press', 'landmine_row', 'deadbug_hold'],
          option_kb: ['kb_swings', 'kb_clean_and_strict_press', 'kb_gorilla_row', 'kb_suitcase_carry']
        },
        liss_cardio: {
          option_a: ['barbell_bench_press', 'barbell_pendlay_row', 'deadbug_hold'],
          option_kb: ['half_kneeling_kb_press', 'kb_gorilla_row', 'kb_suitcase_carry', 'deadbug_hold'],
          option_b: ['speed_rope_intervals', 'emom_hybrid_10', 'amrap_hybrid_10', 'zone2_flush'],
          option_c: ['zone2_flush', 'knee_tke', 'glute_bridge_hold', 'thoracic_openers', 'deadbug_hold']
        },
        lower_hinge: {
          option_a: ['barbell_squat', 'barbell_rdl', 'barbell_zercher_squat', 'hip_thrust_weighted', 'deadbug_hold'],
          option_kb: ['kb_front_rack_squat', 'kb_heavy_rdl', 'kb_swings', 'kb_suitcase_carry', 'deadbug_hold'],
          option_b: ['emom_hybrid_10', 'speed_rope_intervals', 'amrap_hybrid_10', 'for_time_kb_chipper', 'deadbug_hold'],
          option_c: ['zone2_flush', 'knee_tke', 'glute_bridge_hold', 'deadbug_hold', 'couch_stretch_flow']
        },
        upper_push_pull: {
          option_a: ['barbell_bench_press', 'pull_ups', 'landmine_press', 'barbell_pendlay_row', 'barbell_z_press'],
          option_kb: ['kb_clean_and_strict_press', 'pushups_renegade', 'kb_gorilla_row', 'narrow_pushups', 'kb_suitcase_carry'],
          option_b: ['pushups_renegade', 'narrow_pushups', 'tabata_rope_core', 'amrap_hybrid_10', 'deadbug_hold'],
          option_c: ['zone2_flush', 'thoracic_openers', 'deadbug_hold', 'knee_tke']
        },
        mobility_stretch: {
          option_c: ['thoracic_openers', 'couch_stretch_flow', 'glute_bridge_hold', 'deadbug_hold'],
          option_a: ['barbell_squat', 'barbell_bench_press', 'deadbug_hold'],
          option_kb: ['kb_swings', 'kb_suitcase_carry', 'deadbug_hold'],
          option_b: ['pushups_renegade', 'speed_rope_intervals', 'deadbug_hold']
        },
        rest_day: {
          option_c: ['thoracic_openers', 'couch_stretch_flow', 'glute_bridge_hold', 'deadbug_hold'],
          option_a: ['barbell_squat', 'barbell_bench_press', 'deadbug_hold'],
          option_kb: ['kb_swings', 'kb_suitcase_carry', 'deadbug_hold'],
          option_b: ['pushups_renegade', 'speed_rope_intervals', 'deadbug_hold']
        },
        full_body_strength: {
          option_a: ['barbell_squat', 'barbell_bench_press', 'barbell_rdl', 'barbell_pendlay_row', 'landmine_press'],
          option_kb: ['kb_front_rack_squat', 'kb_clean_and_strict_press', 'kb_heavy_rdl', 'kb_gorilla_row', 'kb_suitcase_carry'],
          option_b: ['kb_swings', 'db_press', 'slam_ball_slams', 'pushups_renegade', 'speed_rope_intervals'],
          option_c: ['zone2_flush', 'knee_tke', 'glute_bridge_hold', 'deadbug_hold']
        }
      };

      const hasExerciseOverride = Array.isArray(opts.exerciseIdsOverride) && opts.exerciseIdsOverride.length > 0;
      const focusMode = (opts.modeOverride && exerciseMatrix[opts.modeOverride])
        ? opts.modeOverride
        : ((verdict && verdict.mode && exerciseMatrix[verdict.mode]) ? verdict.mode : 'full_body_strength');
      const matrixForMode = exerciseMatrix[focusMode] || exerciseMatrix.full_body_strength;
      let rawExIds = hasExerciseOverride
        ? opts.exerciseIdsOverride.slice()
        : (matrixForMode[currentArchetypeKey] || matrixForMode.option_a || ['zone2_flush', 'knee_tke', 'deadbug_hold']);
      if (hasExerciseOverride) {
        targetCount = Math.min(5, Math.max(targetCount, rawExIds.length));
      }
      let isKbFlowRequest = false;

      if (!hasExerciseOverride && currentArchetypeKey === 'option_kb') {
        if (kbSubMode === 'flow_2h') {
          rawExIds = [
            'kb_flow_2h_out_about',
            'kb_flow_2h_tactical_upper',
            'kb_flow_2h_gladiator_post',
            'kb_flow_2h_pyramid_1_5',
            'kb_flow_2h_overhead_atlas',
            'kb_flow_2h_thruster_engine',
            'kb_flow_2h_skyline_ladder',
            'kb_flow_2h_swing_skip_gauntlet'
          ];
          isKbFlowRequest = true;
        } else if (kbSubMode === 'flow_1h') {
          rawExIds = [
            'kb_flow_1h_armor_chain',
            'kb_flow_1h_viking_warrior',
            'kb_flow_1h_dan_john_grind',
            'kb_flow_1h_combat_core',
            'kb_flow_1h_waiter_iron',
            'kb_flow_1h_snatch_lockout',
            'kb_flow_1h_turkish_titan'
          ];
          isKbFlowRequest = true;
        }
      } else if (currentArchetypeKey === 'option_b') {
        if (focusMode === 'active_conditioning' || focusMode === 'liss_cardio' || focusMode === 'mobility_stretch' || focusMode === 'rest_day' || (typeof getTodayFeeling === 'function' && getTodayFeeling() === 'beat_up')) {
          rawExIds = ['speed_rope_intervals', 'zone2_flush', 'tabata_rope_core', 'emom_hybrid_10', 'amrap_hybrid_10'];
        } else {
          rawExIds = ['emom_hybrid_10', 'amrap_hybrid_10', 'for_time_kb_chipper', 'speed_rope_intervals', 'zone2_flush'];
        }
      }

      const allExercises = getAllExercises();
      const resolveExObj = (id) => {
        const found = allExercises.find(e => e.id === id);
        return found ? { ...found } : {
          id,
          name: String(id).replace(/_/g, ' ').toUpperCase(),
          family: 'functional',
          setsCount: 3,
          rest: '75s',
          cue: '',
          rationale: '',
          requiredGear: []
        };
      };

      const preferredIds = hasExerciseOverride
        ? rawExIds.slice()
        : rawExIds.map((origExId, idx) => resolvePreferredExerciseId(origExId, null, `${currentArchetypeKey}_${idx}`));
      const gCfg = typeof gearConfig !== 'undefined' ? gearConfig : null;
      const swapOpts = currentArchetypeKey === 'option_kb'
        ? { preferredGear: 'kb' }
        : (currentArchetypeKey === 'option_a' ? { preferredGear: 'barbell' } : null);

      let plannedObjs = [];
      if (isKbFlowRequest) {
        const allowAllOverride = (typeof window !== 'undefined' && Boolean(window._allowAllKbFlowsOverride));
        const safeFlowIds = [];
        const blockedDomains = [];
        preferredIds.forEach((fid) => {
          const doms = getContraindicatingDomains(fid, athleteInjuries);
          if (doms.length === 0) {
            safeFlowIds.push(fid);
          } else {
            doms.forEach((d) => { if (!blockedDomains.includes(d)) blockedDomains.push(d); });
          }
        });

        if (allowAllOverride) {
          plannedObjs = preferredIds.map((fid) => {
            const ex = resolveExObj(fid);
            const rx = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad(ex.id, ex) : null;
            return {
              ...ex,
              targetWeight: rx ? rx.weight : (typeof ex.getBaseWeight === 'function' ? ex.getBaseWeight() : (ex.targetWeight ?? 'Body')),
              targetReps: rx ? rx.reps : (typeof ex.getBaseReps === 'function' ? ex.getBaseReps() : (ex.targetReps ?? 8))
            };
          });
          if (blockedDomains.length > 0 && typeof window !== 'undefined') {
            window._activePlanRestrictionBanner = {
              type: 'flow_override',
              domains: blockedDomains,
              subMode: kbSubMode,
              message: `⚠️ All ${plannedObjs.length} ${kbSubMode === 'flow_1h' ? '1H' : '2H'} KB Flows unlocked (${_formatJointDomainList(blockedDomains)} override active — stop if sharp pain)`
            };
          }
        } else if (safeFlowIds.length > 0) {
          plannedObjs = safeFlowIds.map((fid) => {
            const ex = resolveExObj(fid);
            const rx = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad(ex.id, ex) : null;
            return {
              ...ex,
              targetWeight: rx ? rx.weight : (typeof ex.getBaseWeight === 'function' ? ex.getBaseWeight() : (ex.targetWeight ?? 'Body')),
              targetReps: rx ? rx.reps : (typeof ex.getBaseReps === 'function' ? ex.getBaseReps() : (ex.targetReps ?? 8))
            };
          });
          if (safeFlowIds.length < preferredIds.length && typeof window !== 'undefined') {
            const filteredCount = preferredIds.length - safeFlowIds.length;
            window._activePlanRestrictionBanner = {
              type: 'flow_filtered',
              domains: blockedDomains,
              filteredCount,
              subMode: kbSubMode,
              message: `🛡️ Adapted for ${_formatJointDomainList(blockedDomains)} restriction • ${filteredCount} KB Flow${filteredCount === 1 ? '' : 's'} hidden (showing joint-safe flow)`
            };
          }
        } else {
          const fallbackRawIds = matrixForMode.option_kb || ['kb_front_rack_squat', 'kb_clean_and_strict_press', 'kb_heavy_rdl', 'kb_gorilla_row', 'kb_suitcase_carry'];
          const fallbackObjs = fallbackRawIds.map((origId, idx) => resolveExObj(resolvePreferredExerciseId(origId, null, `option_kb_${idx}`)));
          plannedObjs = applyJointSafeSwaps(fallbackObjs, targetCount, athleteInjuries, gCfg, { preferredGear: 'kb' });
          if (typeof window !== 'undefined') {
            window._activePlanIsFallbackSequence = true;
            window._activePlanRestrictionBanner = {
              type: 'flow_fallback',
              domains: blockedDomains,
              subMode: kbSubMode,
              message: `🛡️ ${kbSubMode === 'flow_1h' ? '1H' : '2H'} KB Flows restricted (${_formatJointDomainList(blockedDomains)}) • Loaded Joint-Safe KB Grinds instead`
            };
          }
        }
      } else {
        const candidateObjs = preferredIds.map((fid) => resolveExObj(fid));
        const gearFilteredObjs = _filterAndSwapForEquipment(candidateObjs, gCfg, allExercises, athleteInjuries, swapOpts, currentArchetypeKey);
        plannedObjs = applyJointSafeSwaps(gearFilteredObjs, targetCount, athleteInjuries, gCfg, swapOpts);
      }

      if (currentArchetypeKey === 'option_a') {
        plannedObjs = orderExercisesByStation(plannedObjs);
      }

      activeWorkoutPlan = plannedObjs.map((ex) => {
        let modified = { ...ex };
        if (modified.targetWeight === undefined || modified.targetReps === undefined) {
          if (typeof getPrescribedLoad === 'function') {
            const rx = getPrescribedLoad(ex.id, ex);
            modified.targetWeight = rx.weight;
            modified.targetReps = rx.reps;
          } else {
            modified.targetWeight = typeof ex.getBaseWeight === 'function' ? ex.getBaseWeight() : (ex.targetWeight !== undefined ? ex.targetWeight : 'Body');
            modified.targetReps = typeof ex.getBaseReps === 'function' ? ex.getBaseReps() : (ex.targetReps !== undefined ? ex.targetReps : 8);
          }
        }

        if (currentArchetypeKey === 'option_kb' && ex.format !== 'kb_flow' && Array.isArray(ex.requiredGear) && ex.requiredGear.includes('kb') && typeof gearConfig !== 'undefined' && gearConfig.kb && gearConfig.kb.weight) {
          modified.targetWeight = gearConfig.kb.weight;
        }

        const retestDomains = getLightRetestDomains(modified, (typeof athleteInjuries !== 'undefined' ? athleteInjuries : null));
        if (retestDomains.length > 0 && modified.format !== 'kb_flow') {
          const origW = modified.targetWeight;
          if (typeof origW === 'number' && Number.isFinite(origW) && origW > 0) {
            const scaledW = Math.max(2.5, Math.round((origW * 0.7) / 2.5) * 2.5);
            modified.targetWeight = scaledW;
            modified.lightRetestInfo = { domains: retestDomains, originalWeight: origW, scaledWeight: scaledW };
          } else if (typeof modified.targetReps === 'number' && Number.isFinite(modified.targetReps) && modified.targetReps > 0) {
            const origR = modified.targetReps;
            const scaledR = Math.max(3, Math.round(origR * 0.75));
            modified.targetReps = scaledR;
            modified.lightRetestInfo = { domains: retestDomains, originalWeight: origW, scaledWeight: origW, originalReps: origR, scaledReps: scaledR };
          } else {
            modified.lightRetestInfo = { domains: retestDomains, originalWeight: origW, scaledWeight: origW };
          }
        }
        if (isDeloadWeekActive() && modified.format !== 'kb_flow') {
          const baseSets = Number(modified.setsCount || 3);
          modified.setsCount = Math.max(2, baseSets - 1);
          const origDW = modified.targetWeight;
          if (typeof origDW === 'number' && Number.isFinite(origDW) && origDW > 0) {
            const isBarLift = Array.isArray(modified.requiredGear) && modified.requiredGear.includes('barbell') && !String(modified.id || '').startsWith('landmine_') && origDW >= 20;
            const minDeloadKg = isBarLift ? 20 : 2.5;
            const scaledDW = Math.max(minDeloadKg, Math.round((origDW * 0.9) / 2.5) * 2.5);
            modified.targetWeight = scaledDW;
            modified.deloadInfo = { originalSets: baseSets, scaledSets: modified.setsCount, originalWeight: origDW, scaledWeight: scaledDW };
          } else {
            modified.deloadInfo = { originalSets: baseSets, scaledSets: modified.setsCount, originalWeight: origDW, scaledWeight: origDW };
          }
        }
        return modified;
      });

      currentExIdx = 0;

      const badgeEl = document.getElementById('wPlanBadge');
      if (badgeEl) {
        const optionLabel = (verdict && verdict.optionLabels && verdict.optionLabels[currentArchetypeKey])
          ? verdict.optionLabels[currentArchetypeKey].replace(/⭐\s*/g, '')
          : (dailyArchetypes[currentArchetypeKey] ? dailyArchetypes[currentArchetypeKey].title : currentArchetypeKey.toUpperCase());
        badgeEl.innerText = isDeloadWeekActive() ? `${optionLabel.toUpperCase()} • DELOAD WEEK` : optionLabel.toUpperCase();
      }

      ['option_a', 'option_kb', 'option_b', 'option_c'].forEach(k => {
        const btn = document.getElementById(`btnArchetype_${k}`);
        if (btn) {
          if (k === currentArchetypeKey) btn.classList.add('active');
          else btn.classList.remove('active');
        }
      });

      const kbSubBar = document.getElementById('kbSubModeBar');
      if (kbSubBar) {
        kbSubBar.style.display = currentArchetypeKey === 'option_kb' ? 'grid' : 'none';
        ['flow_2h', 'flow_1h', 'grinds'].forEach(m => {
          const sb = document.getElementById(`btnKbSub_${m}`);
          if (sb) {
            if (m === kbSubMode) sb.classList.add('active');
            else sb.classList.remove('active');
          }
        });
      }

      const gearStatusEl = document.getElementById('trainGearStatus');
      if (gearStatusEl) {
        gearStatusEl.innerText = _formatActiveGearStatus(currentArchetypeKey, kbSubMode);
      }

      const pivotBarEl = document.getElementById('planBPivotBar');
      if (pivotBarEl) {
        pivotBarEl.style.display = (currentArchetypeKey === 'option_a' || currentArchetypeKey === 'option_kb') ? 'flex' : 'none';
      }

      renderSavedTemplatesBar();
      renderCurrentExercise();
    }

    function toggleAllowAllKbFlows(forceVal = null) {
      if (typeof window !== 'undefined') {
        const next = (forceVal === null || forceVal === undefined) ? !Boolean(window._allowAllKbFlowsOverride) : Boolean(forceVal);
        window._allowAllKbFlowsOverride = next;
      }
      if (typeof showToast === 'function') {
        const isAll = typeof window !== 'undefined' && Boolean(window._allowAllKbFlowsOverride);
        showToast(isAll ? '🔓 All 7 KB Flows unlocked for today' : '🛡️ Joint-safe KB Flow filter re-enabled');
      }
      if (typeof beep === 'function') beep(660, 0.05);
      loadDailyArchetype('option_kb');
      return typeof window !== 'undefined' ? Boolean(window._allowAllKbFlowsOverride) : false;
    }
    if (typeof window !== 'undefined') window.toggleAllowAllKbFlows = toggleAllowAllKbFlows;

    const DELOAD_LS_KEY = 'pulse_deload_week_active';
    const SAVED_TEMPLATES_LS_KEY = 'pulse_saved_workout_templates';
    const DAILY_HABITS_LS_KEY = 'pulse_daily_habits';

    function isDeloadWeekActive() {
      try {
        const raw = localStorage.getItem(DELOAD_LS_KEY);
        if (raw === null || raw === undefined) return false;
        return raw === 'true' || JSON.parse(raw) === true;
      } catch (e) {
        return false;
      }
    }

    function toggleDeloadWeek(forceVal = null) {
      const next = (forceVal === null || forceVal === undefined) ? !isDeloadWeekActive() : Boolean(forceVal);
      try {
        localStorage.setItem(DELOAD_LS_KEY, JSON.stringify(next));
      } catch (e) {}
      if (typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud({ deload_week_active: next }, true);
      }
      if (typeof loadDailyArchetype === 'function' && typeof currentArchetypeKey !== 'undefined') {
        loadDailyArchetype(currentArchetypeKey || 'option_a');
      }
      if (typeof renderTodayTrainingRecommendations === 'function') {
        renderTodayTrainingRecommendations();
      }
      if (typeof showToast === 'function') {
        showToast(next ? '🧪 Deload Week ACTIVE (-1 set, -10% load)' : '✅ Normal Progression Volume restored');
      }
      return next;
    }

    function computeLocalMesocycleStatus() {
      const cloudMeso = (typeof window !== 'undefined' && window.PULSE_ANALYTICS_SUMMARY && window.PULSE_ANALYTICS_SUMMARY.mesocycle)
        ? window.PULSE_ANALYTICS_SUMMARY.mesocycle
        : null;
      const deloadActive = isDeloadWeekActive();
      if (cloudMeso && typeof cloudMeso === 'object') {
        return {
          block_week: Number(cloudMeso.block_week || 1),
          grinder_count_7d: Number(cloudMeso.grinder_count_7d || 0),
          deload_active: deloadActive,
          deload_recommended: Boolean(!deloadActive && cloudMeso.deload_recommended),
          reason: cloudMeso.reason || ''
        };
      }
      const hist = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && Array.isArray(window.BAKED_LIVE_STATE.session_history))
        ? window.BAKED_LIVE_STATE.session_history
        : [];
      const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
      let grinders = 0;
      hist.forEach((s) => {
        if (!s || !s.efforts || typeof s.efforts !== 'object') return;
        const ts = s.date ? new Date(String(s.date).replace(' ', 'T')).getTime() : NaN;
        if (Number.isFinite(ts) && ts >= cutoff) {
          Object.values(s.efforts).forEach((ev) => {
            if (String(ev).toLowerCase() === 'grinder') grinders++;
          });
        }
      });
      return {
        block_week: Math.min(4, Math.max(1, Math.ceil(Math.min(4, Math.max(1, hist.length / 3))))),
        grinder_count_7d: grinders,
        deload_active: deloadActive,
        deload_recommended: !deloadActive && grinders >= 2,
        reason: deloadActive ? 'Deload Week active (-1 set, -10% load).' : (grinders >= 2 ? `${grinders} Grinder tags in 7d — Deload advised.` : 'Block progressing normally.')
      };
    }

    function getSavedWorkoutTemplates() {
      try {
        const raw = localStorage.getItem(SAVED_TEMPLATES_LS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed.filter(t => t && t.name && Array.isArray(t.exercise_ids) && t.exercise_ids.length > 0).slice(0, 5) : [];
      } catch (e) {
        return [];
      }
    }

    function _persistSavedTemplates(list) {
      const clean = (Array.isArray(list) ? list : []).slice(0, 5);
      try {
        localStorage.setItem(SAVED_TEMPLATES_LS_KEY, JSON.stringify(clean));
      } catch (e) {}
      if (typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud({ saved_workout_templates: clean }, true);
      }
      renderSavedTemplatesBar();
      return clean;
    }

    function saveCurrentWorkoutAsTemplate(nameOpt = null) {
      const plan = (typeof activeWorkoutPlan !== 'undefined' && Array.isArray(activeWorkoutPlan)) ? activeWorkoutPlan : [];
      const exIds = plan.map(x => x && x.id).filter(Boolean).slice(0, 8);
      if (exIds.length === 0) return null;
      const defaultName = `${currentArchetypeKey === 'option_kb' ? 'KB' : 'Gym'} Routine (${exIds.length} ex)`;
      const name = String(nameOpt || defaultName).trim().slice(0, 60) || defaultName;
      const list = getSavedWorkoutTemplates().filter(t => t.name.toLowerCase() !== name.toLowerCase());
      list.unshift({
        name,
        archetypeKey: typeof currentArchetypeKey !== 'undefined' ? currentArchetypeKey : 'option_a',
        exercise_ids: exIds,
        created_at: new Date().toISOString().slice(0, 10)
      });
      _persistSavedTemplates(list.slice(0, 5));
      if (typeof showToast === 'function') showToast(`⭐ Saved template: ${name}`);
      return list[0];
    }

    function loadSavedWorkoutTemplate(idx) {
      if (typeof inlineTimerState !== 'undefined' && inlineTimerState && inlineTimerState.overtimeActive) {
        if (typeof showToast === 'function') showToast('⏱ Finish or discard overtime first');
        return false;
      }
      const list = getSavedWorkoutTemplates();
      const tmpl = list[idx];
      if (!tmpl || !Array.isArray(tmpl.exercise_ids)) return false;
      if (typeof clearInlineOvertimeState === 'function') clearInlineOvertimeState();
      if (typeof stopInlineTimer === 'function') stopInlineTimer();
      const allEx = (typeof getAllExercises === 'function') ? getAllExercises() : [];
      const resolved = tmpl.exercise_ids.map(id => {
        const base = allEx.find(e => e && e.id === id);
        if (!base) return null;
        const rx = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad(base.id, base) : null;
        return {
          ...base,
          targetWeight: rx ? rx.weight : (typeof base.getBaseWeight === 'function' ? base.getBaseWeight() : (base.targetWeight ?? 'Body')),
          targetReps: rx ? rx.reps : (typeof base.getBaseReps === 'function' ? base.getBaseReps() : (base.targetReps ?? 8))
        };
      }).filter(Boolean);
      if (resolved.length === 0) return false;
      activeWorkoutPlan = (typeof orderExercisesByStation === 'function') ? orderExercisesByStation(resolved) : resolved;
      currentExIdx = 0;
      const badgeEl = typeof document !== 'undefined' ? document.getElementById('wPlanBadge') : null;
      if (badgeEl) badgeEl.innerText = String(tmpl.name).toUpperCase();
      if (typeof renderCurrentExercise === 'function') renderCurrentExercise();
      if (typeof showToast === 'function') showToast(`▶ Loaded template: ${tmpl.name}`);
      return true;
    }

    function deleteSavedWorkoutTemplate(idx) {
      const list = getSavedWorkoutTemplates();
      if (idx < 0 || idx >= list.length) return [];
      list.splice(idx, 1);
      return _persistSavedTemplates(list);
    }

    function renderSavedTemplatesBar() {
      const el = typeof document !== 'undefined' ? document.getElementById('savedTemplatesBar') : null;
      if (!el) return;
      const list = getSavedWorkoutTemplates();
      const esc = (typeof escapeHtml === 'function') ? escapeHtml : (v => String(v ?? ''));
      el.innerHTML = `
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:${list.length ? '6px' : '0'};">
<span style="font-size:10.5px; color:var(--text-muted);">${list.length ? `${list.length}/5 saved home-gym routines` : 'Save your current station lineup for 1-tap launch'}</span>
<button type="button" onclick="saveCurrentWorkoutAsTemplate()" style="padding:3px 8px; font-size:10.5px; font-weight:800; border-radius:6px; border:1px solid rgba(0,229,255,0.4); background:rgba(0,229,255,0.12); color:var(--primary); cursor:pointer;">+ Save Current Lineup</button>
</div>
${list.map((t, idx) => `
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:4px 7px; border-radius:6px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.07); margin-top:4px;">
<button type="button" onclick="loadSavedWorkoutTemplate(${idx})" style="flex:1; text-align:left; background:none; border:none; color:#fff; font-size:11px; font-weight:700; cursor:pointer; padding:2px 0;">▶ ${esc(t.name)} <span style="color:var(--text-muted); font-weight:500;">(${t.exercise_ids.length} ex)</span></button>
<button type="button" onclick="deleteSavedWorkoutTemplate(${idx})" title="Delete template" style="background:none; border:none; color:var(--text-muted); font-size:11px; cursor:pointer; padding:2px 5px;">✕</button>
</div>
`).join('')}
      `;
    }

    function _readAllDailyHabits() {
      try {
        const raw = localStorage.getItem(DAILY_HABITS_LS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
      } catch (e) {
        return {};
      }
    }

    function getTodayDailyHabits() {
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      const all = _readAllDailyHabits();
      const row = all[todayIso] || {};
      return {
        creatine: Boolean(row.creatine),
        electrolytes: Boolean(row.electrolytes),
        mobility: Boolean(row.mobility)
      };
    }

    function getDailyHabitStreak(habitKey) {
      const all = _readAllDailyHabits();
      let streak = 0;
      const now = new Date();
      for (let off = 0; off < 30; off++) {
        const d = new Date(now.getTime() - off * 86400 * 1000);
        const key = (typeof getLocalDateStr === 'function') ? getLocalDateStr(d) : d.toISOString().slice(0, 10);
        if (all[key] && all[key][habitKey]) {
          streak++;
        } else if (off > 0) {
          break;
        }
      }
      return streak;
    }

    function toggleDailyHabit(habitKey) {
      if (!['creatine', 'electrolytes', 'mobility'].includes(habitKey)) return getTodayDailyHabits();
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      const all = _readAllDailyHabits();
      const cur = all[todayIso] && typeof all[todayIso] === 'object' ? { ...all[todayIso] } : {};
      cur[habitKey] = !Boolean(cur[habitKey]);
      all[todayIso] = cur;
      // Keep last 30 dates bounded
      const sortedKeys = Object.keys(all).sort().slice(-30);
      const trimmed = {};
      sortedKeys.forEach(k => { trimmed[k] = all[k]; });
      try {
        localStorage.setItem(DAILY_HABITS_LS_KEY, JSON.stringify(trimmed));
      } catch (e) {}
      if (typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud({ daily_habits: trimmed }, true);
      }
      if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
      if (typeof beep === 'function') beep(660, 0.04);
      return getTodayDailyHabits();
    }

    if (typeof window !== 'undefined') {
      window.isDeloadWeekActive = isDeloadWeekActive;
      window.toggleDeloadWeek = toggleDeloadWeek;
      window.computeLocalMesocycleStatus = computeLocalMesocycleStatus;
      window.getSavedWorkoutTemplates = getSavedWorkoutTemplates;
      window.saveCurrentWorkoutAsTemplate = saveCurrentWorkoutAsTemplate;
      window.loadSavedWorkoutTemplate = loadSavedWorkoutTemplate;
      window.deleteSavedWorkoutTemplate = deleteSavedWorkoutTemplate;
      window.renderSavedTemplatesBar = renderSavedTemplatesBar;
      window.getTodayDailyHabits = getTodayDailyHabits;
      window.getDailyHabitStreak = getDailyHabitStreak;
      window.toggleDailyHabit = toggleDailyHabit;
    }

    function pivotToPlanB(choice = 'skipping') {
      if (typeof inlineTimerState !== 'undefined' && inlineTimerState && inlineTimerState.overtimeActive) {
        if (typeof showToast === 'function') showToast('⏱ Finish or discard overtime first');
        return;
      }
      if (typeof clearInlineOvertimeState === 'function') clearInlineOvertimeState();
      if (typeof stopInlineTimer === 'function') stopInlineTimer();
      try { localStorage.removeItem('pulse_active_session'); } catch(e) {}
      if (typeof sessionLoggedSets !== 'undefined') sessionLoggedSets = {};
      if (typeof sessionExerciseEfforts !== 'undefined') sessionExerciseEfforts = {};
      try { localStorage.setItem('pulse_today_feeling', 'beat_up'); } catch(e) {}
      if (typeof window !== 'undefined') window._userManualArchetype = true;
      const targetArch = choice === 'walk' ? 'option_c' : 'option_b';
      loadDailyArchetype(targetArch);
      if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
      if (typeof switchTab === 'function') switchTab('train');
      if (typeof switchTrainView === 'function') switchTrainView('prescribed');
      if (typeof beep === 'function') beep(680, 0.08);
      if (typeof showToast === 'function') {
        showToast('🛡️ Smart Plan B active — skipping / light flush counts as a win!');
      }
    }
    if (typeof window !== 'undefined') {
      window.pivotToPlanB = pivotToPlanB;
    }

    function loadPreset(key) {
      loadDailyArchetype(key);
    }

    function launchArchetypeSession(key) {
      loadDailyArchetype(key);
      switchTab('train');
      switchTrainView('prescribed');
      requestWakeLock();
      beep(750, 0.08);
      const cueMap = {
        option_a: "Option A Barbell Strength loaded. Let's work!",
        option_kb: "Option KB Heavy Kettlebell Strength loaded. Let's work!",
        option_b: "Option B Hybrid Work Capacity loaded. Let's get it!",
        option_c: "Option C Aerobic Flush and Prehab loaded."
      };
      speak(cueMap[key] || "Workout session loaded. Let's work!");
    }


    // ==================== DYNAMIC WEIGHT & REP PROGRESSION HELPER ====================
    function getPrescribedLoad(exId, ex) {
      let rxMap = {};
      try {
        const raw = localStorage.getItem('pulse_strength_prescriptions');
        if (raw) rxMap = JSON.parse(raw) || {};
      } catch(e) {}

      const bakedMap = (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.strength_prescriptions) || {};
      let localRx = rxMap[exId] || null;
      let bakedRx = bakedMap[exId] || null;
      if (typeof repairCorruptedPrescription === 'function') {
        if (localRx) {
          const repLocal = repairCorruptedPrescription(localRx);
          if (repLocal.repaired) {
            localRx = repLocal.rx;
            rxMap[exId] = localRx;
            try { localStorage.setItem('pulse_strength_prescriptions', JSON.stringify(rxMap)); } catch (e) {}
          }
        }
        if (bakedRx) {
          const repBaked = repairCorruptedPrescription(bakedRx);
          if (repBaked.repaired) {
            bakedRx = repBaked.rx;
            bakedMap[exId] = bakedRx;
          }
        }
      }
      const parseTs = (obj) => {
        if (!obj) return 0;
        const rawTs = obj.last_updated || obj.updated_at || 0;
        const ms = typeof rawTs === 'number' ? rawTs : Date.parse(String(rawTs));
        return Number.isFinite(ms) ? ms : 0;
      };
      let rx = {};
      if (localRx && bakedRx) {
        rx = parseTs(bakedRx) > parseTs(localRx) ? bakedRx : localRx;
      } else {
        rx = localRx || bakedRx || {};
      }

      let weight = rx.weight ?? rx.last_logged_weight ?? (ex && typeof ex.getBaseWeight === 'function' ? ex.getBaseWeight() : (ex?.targetWeight ?? 'Body'));
      const reps = rx.reps ?? rx.last_logged_reps ?? (ex && typeof ex.getBaseReps === 'function' ? ex.getBaseReps() : (ex?.targetReps ?? 8));
      const isBarbellEx = Boolean(ex && Array.isArray(ex.requiredGear) && ex.requiredGear.includes('barbell'));
      if (isBarbellEx && (weight === 'Body' || weight === 'body' || (typeof weight === 'number' && weight <= 0))) {
        const baseW = (ex && typeof ex.getBaseWeight === 'function' ? ex.getBaseWeight() : ex?.targetWeight);
        weight = (typeof baseW === 'number' && baseW > 0) ? baseW : 40;
      }

      return {
        weight,
        reps,
        lastWeight: rx.last_logged_weight,
        lastReps: rx.last_logged_reps
      };
    }

    // ==================== 48-HOUR MUSCLE-GROUP FATIGUE ROTATION ====================
    function _isLowIntensityRecoveryActivity(act) {
      if (!act || typeof act !== 'object') return false;
      const typeKey = String(act.activity_type_key || act.type || '').toLowerCase();
      const text = `${act.name || ''} ${act.subTitle || act.sub_title || ''} ${typeKey}`.toLowerCase();
      const avgHr = Number(act.avgHr || act.avg_hr || 0);
      const aerobicTe = Number(act.aerobicTe || act.aerobic_te || 0);
      const anaerobicTe = Number(act.anaerobicTe || act.anaerobic_te || 0);

      if (
        /\b(strength|barbell|kettlebell|kb|hiit|combat|run|running|jog|sprint|skip|skipping|jump|plyo|circuit|emom|amrap|swim|cycle|cycling|row|rowing|ruck|hike|hiking|stair|crossfit|weight)\b/.test(text) ||
        avgHr >= 115 ||
        anaerobicTe >= 1.0 ||
        aerobicTe >= 2.5
      ) {
        return false;
      }

      if (
        /\b(walk|walking|stroll|casual_walking|speed_walking|yoga|mobility|stretch|stretching|pilates|breathwork|meditation|recovery|flush|prehab)\b/.test(text) ||
        (act.source === 'garmin_via_mnd_bridge' && /steps|movement/i.test(String(act.name || '')))
      ) {
        return true;
      }

      const durMin = Number(act.durationMin ?? act.duration_min ?? 0);
      const cals = Number(act.calories ?? act.workout_calories ?? 0);
      if (
        /\b(indoor_cardio|cardio)\b/.test(text) &&
        avgHr > 0 && avgHr < 115 &&
        aerobicTe < 1.5 && anaerobicTe < 0.5 &&
        ((durMin > 0 && durMin <= 15) || (cals > 0 && cals < 150))
      ) {
        return true;
      }

      return false;
    }
    if (typeof window !== 'undefined') {
      window._isLowIntensityRecoveryActivity = _isLowIntensityRecoveryActivity;
    }

    function classifyPulseSessionPatterns(session) {
      const res = {
        h_push: false,
        v_push: false,
        h_pull: false,
        hinge: false,
        knee_dom: false,
        isKbFlow: false,
        isStrength: false,
        flowName: '',
        exerciseNames: []
      };
      if (!session || typeof session !== 'object') return res;

      const allEx = (typeof getAllExercises === 'function') ? getAllExercises() : [];
      const textChunks = [];
      const seenExIds = new Set();

      const inspectEx = (exIdRaw, fallbackName = '', extraSteps = null) => {
        const exId = String(exIdRaw || '').trim();
        const me = exId ? allEx.find(e => e && e.id === exId) : null;
        if (exId) seenExIds.add(exId.toLowerCase());
        const nm = (me && me.name) || fallbackName || '';
        if (nm && !res.exerciseNames.includes(nm)) res.exerciseNames.push(nm);
        const stepsArr = Array.isArray(extraSteps) && extraSteps.length
          ? extraSteps
          : (me && Array.isArray(me.flowSteps) ? me.flowSteps : []);
        const fam = me && me.family ? String(me.family).toLowerCase() : '';
        const formatStr = me && me.format ? String(me.format).toLowerCase() : '';

        if (exId.toLowerCase().startsWith('kb_flow_') || formatStr === 'kb_flow') {
          res.isKbFlow = true;
          if (!res.flowName && nm) res.flowName = nm;
        }
        if (['horizontal_push', 'vertical_push', 'pull', 'hip_hinge', 'squat'].includes(fam)) {
          res.isStrength = true;
        }
        if (fam === 'horizontal_push') res.h_push = true;
        if (fam === 'vertical_push') res.v_push = true;
        if (fam === 'pull') res.h_pull = true;
        if (fam === 'hip_hinge') res.hinge = true;
        if (fam === 'squat') res.knee_dom = true;

        textChunks.push(`${exId} ${nm} ${fam} ${stepsArr.join(' ')}`);
      };

      if (session.details && typeof session.details === 'object') {
        Object.entries(session.details).forEach(([k, set]) => {
          if (!set || typeof set !== 'object') return;
          if (set.logged === false) return;
          const exId = String(set.exercise_id || k.replace(/_(?:wu)?\d+$/, '') || '').trim();
          if (exId) inspectEx(exId, set.exercise_name || '');
        });
      }

      if (session.conditioningDrill && typeof session.conditioningDrill === 'object') {
        const cd = session.conditioningDrill;
        const cdId = cd.exerciseId || cd.exercise_id || cd.exId || cd.id || '';
        if (String(cd.format || '').toLowerCase() === 'kb_flow' || String(cdId).toLowerCase().startsWith('kb_flow_')) {
          res.isKbFlow = true;
          if (!res.flowName && cd.name) res.flowName = cd.name;
        }
        inspectEx(cdId, cd.name || '', cd.flowSteps || cd.steps || null);
      }

      if (session.title) textChunks.push(String(session.title));
      const combined = textChunks.join(' ').toLowerCase();

      if (/kb_flow_|kettlebell\s+flow|\bkb\s+flow\b/i.test(combined)) {
        res.isKbFlow = true;
      }
      if (/barbell|option[\s_]*(a|kb)|heavy\s*kb|kb\s*grind|floor\s*press|bench\s*press|pendlay|z[-_\s]?press|rdl/i.test(combined) || session.preset === 'gym' || session.preset === 'kb_heavy') {
        res.isStrength = true;
      }

      if (/bench|floor\s*press|crush\s*floor\s*press|push[-_\s]?up|\bdips?\b|chest/i.test(combined)) res.h_push = true;
      if (/z[-_\s]?press|landmine[\s_]*press|overhead|\boh\b|strict\s*press|push\s*press|thruster|snatch|waiter|get[-_\s]?up|tricep|shoulder\s*press/i.test(combined)) res.v_push = true;
      if (/\brows?\b|pull[-_\s]?up|chin[-_\s]?up|high\s*pull|pullover|\bhalos?\b|\bcurls?\b|\bcleans?\b|renegade/i.test(combined)) res.h_pull = true;
      if (/\brdl\b|swing|deadlift|hinge|snatch|\bclean\b|glute|hip[\s_]*thrust|kang/i.test(combined)) res.hinge = true;
      if (/squat|lunge|thruster|step[-_\s]?up|goblet\s*squat/i.test(combined)) res.knee_dom = true;

      return res;
    }
    if (typeof window !== 'undefined') window.classifyPulseSessionPatterns = classifyPulseSessionPatterns;

    function _hasLoggedSessionWork(s) {
      if (!s || typeof s !== 'object') return false;
      const cd = (s.conditioningDrill && typeof s.conditioningDrill === 'object') ? s.conditioningDrill : null;
      const hasCdWork = Boolean(cd && (Number(cd.roundsCompleted || cd.rounds || 0) > 0 || Number(cd.totalSeconds || 0) >= 180));
      return Number(s.setsLogged || 0) > 0
        || (s.details && typeof s.details === 'object' && Object.keys(s.details).length > 0)
        || hasCdWork;
    }

    function _collectAllPulseSessions(cutoffMs = 0) {
      const collected = [];
      const _getTsMs = (dStr) => {
        if (!dStr) return NaN;
        const ms = new Date(String(dStr).replace(' ', 'T')).getTime();
        return Number.isFinite(ms) ? ms : new Date(dStr).getTime();
      };
      const _getSessionExIds = (s) => {
        const ids = [];
        if (s && s.details && typeof s.details === 'object') {
          Object.entries(s.details).forEach(([k, v]) => {
            if (!v || typeof v !== 'object' || v.logged === false) return;
            const id = String(v.exercise_id || k.replace(/_(?:wu)?\d+$/, '') || '').trim().toLowerCase();
            if (id && !ids.includes(id)) ids.push(id);
          });
        }
        if (s && s.conditioningDrill && typeof s.conditioningDrill === 'object') {
          const cid = String(s.conditioningDrill.exerciseId || s.conditioningDrill.exercise_id || s.conditioningDrill.exId || s.conditioningDrill.id || '').trim().toLowerCase();
          if (cid && !ids.includes(cid)) ids.push(cid);
        }
        return ids;
      };
      const _hasNearbyMatch = (exIdLower, titleLower, tMs) => {
        return collected.some(existing => {
          const exMs = _getTsMs(existing.date);
          if (!Number.isFinite(exMs) || !Number.isFinite(tMs) || Math.abs(exMs - tMs) > 20 * 60 * 1000) return false;
          if (exIdLower && _getSessionExIds(existing).includes(exIdLower)) return true;
          if (titleLower && String(existing.title || '').trim().toLowerCase() === titleLower) return true;
          return false;
        });
      };

      const addLoggedSession = (s) => {
        if (!s || !s.date || !_hasLoggedSessionWork(s)) return;
        const tMs = _getTsMs(s.date);
        if (!Number.isFinite(tMs)) return;
        if (cutoffMs > 0 && tMs < cutoffMs) return;
        const isDup = collected.some(existing =>
          (existing.id && s.id && existing.id === s.id)
          || (existing.client_event_id && s.client_event_id && existing.client_event_id === s.client_event_id)
          || (existing.date === s.date && existing.title === s.title)
        );
        if (!isDup) collected.push(s);
      };

      // 1-3. pulse_session_history + BAKED_LIVE_STATE.session_history + BAKED_LIVE_STATE.last_workout_session
      try {
        const localHist = JSON.parse(localStorage.getItem('pulse_session_history') || '[]');
        if (Array.isArray(localHist)) localHist.forEach(addLoggedSession);
      } catch(e) {}
      try {
        const baked = (typeof window !== 'undefined' && window.BAKED_LIVE_STATE) ? window.BAKED_LIVE_STATE : null;
        if (baked && Array.isArray(baked.session_history)) {
          baked.session_history.forEach(addLoggedSession);
        }
        if (baked && baked.last_workout_session) {
          addLoggedSession(baked.last_workout_session);
        }
      } catch(e) {}

      const addCondNormalized = (c, exIdOverride = '') => {
        if (!c || typeof c !== 'object') return;
        const stamp = c.date || c.lastDate;
        if (!stamp) return;
        const tMs = _getTsMs(stamp);
        if (!Number.isFinite(tMs)) return;
        if (cutoffMs > 0 && tMs < cutoffMs) return;
        const exId = String(exIdOverride || c.exId || c.exerciseId || c.exercise_id || '').trim();
        const fmt = String(c.format || c.mode || '').toLowerCase();
        const title = String(c.name || c.sub_title || exId || 'Conditioning').trim();
        if (_hasNearbyMatch(exId.toLowerCase(), title.toLowerCase(), tMs)) return;
        const rounds = Math.max(1, Number(c.roundsCompleted || c.amrapRounds || c.rounds || 1));
        const durMin = Number(c.duration_min || c.durationMin || (c.totalSeconds ? Math.round(c.totalSeconds / 60) : (c.durationSec ? Math.round(c.durationSec / 60) : 0)) || 0);
        const totalSec = Number(c.totalSeconds || c.durationSec || (durMin * 60) || 600);
        const isKb = fmt === 'kb_flow' || exId.toLowerCase().startsWith('kb_flow_') || /kb_flow|kettlebell\s+flow|\bkb\s+flow\b/i.test(title);
        collected.push({
          date: stamp,
          title,
          preset: isKb ? 'kb_heavy' : 'combat',
          calories: Number(c.calories || c.estBurn || 0) || 0,
          durationMin: durMin,
          setsLogged: rounds,
          conditioningDrill: {
            exerciseId: exId,
            name: title,
            format: fmt,
            roundsCompleted: rounds,
            totalSeconds: totalSec
          }
        });
      };

      // 4. pulse_conditioning_history (Array or legacy plain Object)
      try {
        const rawCond = localStorage.getItem('pulse_conditioning_history');
        if (rawCond) {
          const parsedCond = JSON.parse(rawCond);
          if (Array.isArray(parsedCond)) {
            parsedCond.forEach(entry => addCondNormalized(entry));
          } else if (parsedCond && typeof parsedCond === 'object') {
            Object.entries(parsedCond).forEach(([k, v]) => addCondNormalized(v, k));
          }
        }
      } catch(e) {}

      // 5. pulse_conditioning_progression ({ [exId]: entry })
      try {
        const rawProg = localStorage.getItem('pulse_conditioning_progression');
        if (rawProg) {
          const parsedProg = JSON.parse(rawProg);
          if (parsedProg && typeof parsedProg === 'object' && !Array.isArray(parsedProg)) {
            Object.entries(parsedProg).forEach(([exId, entry]) => addCondNormalized(entry, exId));
          }
        }
      } catch(e) {}

      // 6. pulse_active_session (today's logged in-progress sets / inline conditioning)
      try {
        const rawAct = localStorage.getItem('pulse_active_session');
        if (rawAct) {
          const sess = JSON.parse(rawAct);
          const nowObj = new Date();
          const todayIsoLocal = (typeof getLocalDateStr === 'function')
            ? getLocalDateStr(nowObj)
            : `${nowObj.getFullYear()}-${String(nowObj.getMonth()+1).padStart(2,'0')}-${String(nowObj.getDate()).padStart(2,'0')}`;
          if (sess && sess.date === todayIsoLocal && sess.sets && typeof sess.sets === 'object' && !Array.isArray(sess.sets)) {
            const loggedEntries = Object.entries(sess.sets).filter(([, v]) => v && typeof v === 'object' && v.logged !== false);
            if (loggedEntries.length > 0) {
              const stampIso = sess.timestamp ? new Date(sess.timestamp).toISOString() : `${sess.date}T12:00:00`;
              const tMs = _getTsMs(stampIso);
              if (Number.isFinite(tMs) && (cutoffMs <= 0 || tMs >= cutoffMs)) {
                const activeExIds = loggedEntries.map(([k, v]) => String(v.exercise_id || k.replace(/_(?:wu)?\d+$/, '') || '').trim().toLowerCase()).filter(Boolean);
                const todayCollectedExIds = new Set();
                collected.forEach(c => {
                  const cd = new Date(String(c.date).replace(' ', 'T'));
                  const isTodayC = (!isNaN(cd.getTime()) && cd.toDateString() === nowObj.toDateString()) || String(c.date).startsWith(todayIsoLocal);
                  if (isTodayC) _getSessionExIds(c).forEach(id => todayCollectedExIds.add(id));
                });
                const hasUncovered = activeExIds.some(id => !todayCollectedExIds.has(id));
                if (hasUncovered) {
                  collected.push({
                    date: stampIso,
                    title: (sess.activeSessionMeta && sess.activeSessionMeta.title) || '',
                    preset: sess.preset || '',
                    setsLogged: loggedEntries.length,
                    details: sess.sets
                  });
                }
              }
            }
          }
        }
      } catch(e) {}

      return collected;
    }

    function getSkippedSorePatterns48h(windowHours = 48) {
      const patterns = { hinge: false, h_push: false, h_pull: false, v_push: false, knee_dom: false };
      const labels = [];
      const now = Date.now();
      const safeHours = (Number.isFinite(Number(windowHours)) && Number(windowHours) > 0) ? Number(windowHours) : 48;
      const cutoff48h = now - (safeHours * 60 * 60 * 1000);
      const allEx = (typeof getAllExercises === 'function') ? getAllExercises() : [];

      const applySkippedItem = (exId, name, familyRaw) => {
        let fam = String(familyRaw || '').toLowerCase();
        if (!fam && exId) {
          const found = allEx.find(e => e && e.id === exId);
          if (found && found.family) fam = String(found.family).toLowerCase();
        }
        if (fam === 'hip_hinge') patterns.hinge = true;
        else if (fam === 'horizontal_push') patterns.h_push = true;
        else if (fam === 'vertical_push') patterns.v_push = true;
        else if (fam === 'pull') patterns.h_pull = true;
        else if (fam === 'squat') patterns.knee_dom = true;
        else if (typeof classifyPulseSessionPatterns === 'function') {
          const fallbackPat = classifyPulseSessionPatterns({ title: `${exId || ''} ${name || ''}` });
          if (fallbackPat.hinge) patterns.hinge = true;
          if (fallbackPat.h_push) patterns.h_push = true;
          if (fallbackPat.v_push) patterns.v_push = true;
          if (fallbackPat.h_pull) patterns.h_pull = true;
          if (fallbackPat.knee_dom) patterns.knee_dom = true;
        }
        if (name && !labels.includes(name)) labels.push(name);
      };

      try {
        const raw = localStorage.getItem('pulse_skipped_sore_patterns');
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            arr.forEach(item => {
              if (!item || typeof item !== 'object') return;
              const ts = new Date(String(item.timestamp || item.date || '').replace(' ', 'T')).getTime();
              if (!Number.isFinite(ts) || ts < cutoff48h) return;
              applySkippedItem(item.exId || item.id, item.name, item.family);
            });
          }
        }
      } catch(e) {}

      try {
        const sessions = _collectAllPulseSessions(cutoff48h);
        sessions.forEach(s => {
          if (!s || !Array.isArray(s.skippedExercises)) return;
          s.skippedExercises.forEach(sk => {
            if (sk && sk.reason === 'sore_tight') {
              applySkippedItem(sk.id || sk.exId, sk.name, sk.family);
            }
          });
        });
      } catch(e) {}

      return { patterns, labels };
    }
    if (typeof window !== 'undefined') window.getSkippedSorePatterns48h = getSkippedSorePatterns48h;

    function getFatiguedPatterns48h(windowHours = 48) {
      const fatigued = {
        hinge: false,
        h_push: false,
        h_pull: false,
        v_push: false,
        knee_dom: false
      };

      const now = Date.now();
      const safeHours = (Number.isFinite(Number(windowHours)) && Number(windowHours) > 0) ? Number(windowHours) : 48;
      const cutoff48h = now - (safeHours * 60 * 60 * 1000);

      // 0. Incorporate Sore / Tight skipped exercises (last 48h or override window)
      try {
        const sk = getSkippedSorePatterns48h(safeHours);
        if (sk && sk.patterns) {
          if (sk.patterns.hinge) fatigued.hinge = true;
          if (sk.patterns.h_push) fatigued.h_push = true;
          if (sk.patterns.h_pull) fatigued.h_pull = true;
          if (sk.patterns.v_push) fatigued.v_push = true;
          if (sk.patterns.knee_dom) fatigued.knee_dom = true;
        }
      } catch(e) {}

      // 1. Inspect all PULSE logged workouts, conditioning history, progression & active session (last 48h)
      try {
        const sessions = _collectAllPulseSessions(cutoff48h);
        sessions.forEach(s => {
          const pat = classifyPulseSessionPatterns(s);
          if (pat.hinge) fatigued.hinge = true;
          if (pat.h_push) fatigued.h_push = true;
          if (pat.h_pull) fatigued.h_pull = true;
          if (pat.v_push) fatigued.v_push = true;
          if (pat.knee_dom) fatigued.knee_dom = true;

          if (s.preset === 'gym') {
            fatigued.hinge = true;
            fatigued.h_push = true;
          }
        });
      } catch(e) {}

      // 2. Inspect Garmin recentActivitiesData (last 48 hours, including user_notes)
      const acts = (typeof recentActivitiesData !== 'undefined' && Array.isArray(recentActivitiesData)) ? recentActivitiesData : [];
      acts.forEach(act => {
        if (!act) return;
        let actTime = 0;
        if (act.rawDate) {
          actTime = new Date(String(act.rawDate).replace(' ', 'T')).getTime();
        } else if (act.date) {
          actTime = new Date(String(act.date).replace(' ', 'T')).getTime();
        }
        if (isNaN(actTime) || actTime === 0) {
          if (act.isToday || (typeof act.date === 'string' && act.date.toLowerCase().includes('today'))) {
            actTime = now;
          }
        }
        if (actTime && actTime < cutoff48h) return;

        const text = `${act.name || ''} ${act.subTitle || act.sub_title || ''} ${act.user_notes || ''} ${act.notes || ''}`.toLowerCase();
        const duration = act.durationMin || act.duration_min || 0;
        const steps = act.steps || 0;
        const isLowIntRec = _isLowIntensityRecoveryActivity(act);

        // Garmin running, plyometrics, high-step (>12,000 steps), or strenuous cardio >= 45 min
        if (
          !isLowIntRec && (
            text.includes('run') ||
            text.includes('plyo') ||
            text.includes('skip') ||
            text.includes('jump') ||
            steps > 12000 ||
            ((text.includes('cardio') || text.includes('walk') || text.includes('hike') || text.includes('ruck') || text.includes('hiit')) && duration >= 45)
          )
        ) {
          fatigued.knee_dom = true;
        }

        if (/\bkb\b|kettlebell/.test(text)) {
          fatigued.hinge = true;
          if (/flow|clean|snatch|high[-_\s]?pull|row|halo|upper|pull/.test(text)) {
            fatigued.h_pull = true;
          }
          if (/flow|press|overhead|snatch|thruster|waiter|get[-_\s]?up|upper/.test(text)) {
            fatigued.v_push = true;
          }
          if (/flow|squat|lunge|thruster/.test(text)) {
            fatigued.knee_dom = true;
          }
        }

        if (/swing|rdl|deadlift|hinge|snatch|clean/.test(text)) fatigued.hinge = true;
        if (/bench|floor press|pushup|push-up|dip/.test(text)) fatigued.h_push = true;
        if (/z-press|overhead|strict press|shoulder press/.test(text)) fatigued.v_push = true;
        if (/row|pullup|pull-up|chin|lat/.test(text)) fatigued.h_pull = true;
        if (/squat|lunge|thruster|goblet/.test(text)) fatigued.knee_dom = true;

        if (text.includes('strength') || text.includes('weight')) {
          if (text.includes('upper') || text.includes('push')) fatigued.h_push = true;
          if (text.includes('pull') || text.includes('back')) fatigued.h_pull = true;
          if (text.includes('leg') || text.includes('squat')) fatigued.knee_dom = true;
          if (text.includes('hinge') || text.includes('deadlift')) fatigued.hinge = true;
        }
      });

      return fatigued;
    }

    function getRotatedExercisesForOption(opt) {
      if (!opt) return { exerciseIds: [], rotationNote: null };
      const f = getFatiguedPatterns48h();

      let ids = [];
      let note = null;

      if (opt.id === 'bb_upper_hinge' && (f.hinge || f.h_push)) {
        if (!f.knee_dom) {
          ids = ["barbell_squat", "barbell_pendlay_row", "barbell_z_press", "kb_suitcase_carry", "deadbug_hold"];
          note = "Rotated for 48h muscle recovery (Fresh Squat, Pull, Overhead & Core)";
        } else {
          ids = ["barbell_pendlay_row", "barbell_z_press", "glute_bridge_hold", "kb_suitcase_carry", "deadbug_hold"];
          note = "Rotated for 48h muscle recovery (Fresh Pull, Overhead & Core)";
        }
      } else if (opt.id === 'bb_squat_press' && f.knee_dom) {
        ids = ["barbell_rdl", "barbell_bench_press", "barbell_pendlay_row", "weighted_dips"];
        note = "Rotated: Knee extensors rested (Posterior & Bench Press focus)";
      } else {
        ids = opt.exerciseIds ? [...opt.exerciseIds] : [];
        note = null;
      }

      const resolvedIds = ids.map(id => resolvePreferredExerciseId(id));
      return {
        exerciseIds: resolvedIds,
        rotationNote: note
      };
    }



    const PLATE_INVENTORY_LS_KEY = 'pulse_plate_inventory_v1';
    const PLATE_DENOMS = [25, 20, 15, 10, 5, 2.5, 1.25];
    const DEFAULT_PLATE_INVENTORY = {
      enabled: false,
      pairs: { '25': 0, '20': 2, '15': 1, '10': 1, '5': 1, '2.5': 1, '1.25': 1 }
    };

    function getPlateInventoryConfig() {
      const base = {
        enabled: false,
        pairs: { ...DEFAULT_PLATE_INVENTORY.pairs }
      };
      try {
        const raw = localStorage.getItem(PLATE_INVENTORY_LS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            base.enabled = Boolean(parsed.enabled);
            if (parsed.pairs && typeof parsed.pairs === 'object') {
              PLATE_DENOMS.forEach((d) => {
                const v = Number(parsed.pairs[String(d)]);
                if (Number.isFinite(v) && v >= 0 && v <= 12) {
                  base.pairs[String(d)] = Math.round(v);
                }
              });
            }
          }
        }
      } catch (e) {}
      return base;
    }

    function savePlateInventoryConfig(cfg, opts = {}) {
      const norm = {
        enabled: Boolean(cfg && cfg.enabled),
        pairs: { ...DEFAULT_PLATE_INVENTORY.pairs }
      };
      if (cfg && cfg.pairs && typeof cfg.pairs === 'object') {
        PLATE_DENOMS.forEach((d) => {
          const v = Number(cfg.pairs[String(d)]);
          if (Number.isFinite(v) && v >= 0 && v <= 12) {
            norm.pairs[String(d)] = Math.round(v);
          }
        });
      }
      try {
        localStorage.setItem(PLATE_INVENTORY_LS_KEY, JSON.stringify(norm));
      } catch (e) {}
      renderPlateInventoryControls();
      if (!(opts && opts.fromBoot)) {
        _saveEquipmentProfile({ fromBoot: false });
        if (typeof renderCurrentExercise === 'function') renderCurrentExercise();
      }
      return norm;
    }

    function togglePlateInventoryEnabled(enabled) {
      const cfg = getPlateInventoryConfig();
      cfg.enabled = Boolean(enabled);
      savePlateInventoryConfig(cfg);
      if (typeof beep === 'function') beep(cfg.enabled ? 740 : 540, 0.05);
    }

    function stepPlateInventoryPair(plateKg, delta) {
      const cfg = getPlateInventoryConfig();
      const key = String(plateKg);
      if (!Object.prototype.hasOwnProperty.call(cfg.pairs, key)) return;
      const cur = Number(cfg.pairs[key] || 0);
      cfg.pairs[key] = Math.max(0, Math.min(12, cur + Number(delta || 0)));
      if (delta > 0 && !cfg.enabled) cfg.enabled = true;
      savePlateInventoryConfig(cfg);
      if (typeof beep === 'function') beep(620, 0.04);
    }

    function renderPlateInventoryControls() {
      const cfg = getPlateInventoryConfig();
      if (typeof document === 'undefined') return;
      const cb = document.getElementById('plateInventoryEnabled');
      if (cb) cb.checked = Boolean(cfg.enabled);
      const badge = document.getElementById('plateInventorySummaryBadge');
      if (badge) {
        if (!cfg.enabled) {
          badge.innerText = 'Default Plates';
          badge.style.color = 'var(--text-muted)';
        } else {
          const activePairs = PLATE_DENOMS
            .filter(d => Number(cfg.pairs[String(d)] || 0) > 0)
            .map(d => `${cfg.pairs[String(d)]}×${d}`)
            .join(', ');
          badge.innerText = activePairs || 'No Pairs';
          badge.style.color = 'var(--primary)';
        }
      }
      PLATE_DENOMS.forEach((d) => {
        const el = document.getElementById(`platePairVal_${d}`);
        if (el) el.innerText = String(cfg.pairs[String(d)] ?? 0);
      });
    }

    if (typeof window !== 'undefined') {
      window.getPlateInventoryConfig = getPlateInventoryConfig;
      window.savePlateInventoryConfig = savePlateInventoryConfig;
      window.togglePlateInventoryEnabled = togglePlateInventoryEnabled;
      window.stepPlateInventoryPair = stepPlateInventoryPair;
      window.renderPlateInventoryControls = renderPlateInventoryControls;
    }

    function _saveEquipmentProfile(opts = {}) {
      const payload = {
        preset: currentPreset || 'gym',
        focus: typeof currentSessionFocus !== 'undefined' ? currentSessionFocus : 'strength',
        gear: JSON.parse(JSON.stringify(gearConfig || {})),
        plate_inventory: getPlateInventoryConfig()
      };
      try {
        localStorage.setItem('pulse_equipment_profile', JSON.stringify(payload));
      } catch (e) {}
      if (!(opts && opts.fromBoot) && typeof syncClientPreferencesToCloud === 'function') {
        syncClientPreferencesToCloud({ equipment_profile: payload });
      }
      return payload;
    }

    function applyEquipmentProfile(profile, opts = {}) {
      if (!profile || typeof profile !== 'object') return;
      if (profile.plate_inventory && typeof profile.plate_inventory === 'object') {
        savePlateInventoryConfig(profile.plate_inventory, { fromBoot: true });
      }
      if (profile.gear && typeof profile.gear === 'object') {
        Object.keys(profile.gear).forEach((k) => {
          if (!gearConfig[k]) return;
          const entry = profile.gear[k];
          if (entry && typeof entry === 'object') {
            gearConfig[k].active = Boolean(entry.active);
            const el = document.getElementById(`gear_${k}`);
            if (el) {
              el.classList.toggle('checked', gearConfig[k].active);
            }
            if (entry.weight !== undefined && entry.weight !== null) {
              gearConfig[k].weight = entry.weight;
              const sel = document.getElementById(`select_${k}`);
              if (sel) sel.value = entry.weight;
            }
          }
        });
      }
      if (profile.preset) {
        currentPreset = String(profile.preset);
        document.querySelectorAll('.btn-preset').forEach(b => b.classList.remove('active'));
        const formattedKey = currentPreset === 'kb_heavy'
          ? 'Kb_heavy'
          : (currentPreset.charAt(0).toUpperCase() + currentPreset.slice(1));
        const presetBtn = document.getElementById(`preset${formattedKey}`);
        if (presetBtn) presetBtn.classList.add('active');
      }
      if (profile.focus && typeof setSessionFocus === 'function') {
        setSessionFocus(profile.focus, { fromBoot: true });
      }
      updateEquipmentTriggerSummary();
      generateWorkoutFromGearAndGoal();
      _saveEquipmentProfile({ fromBoot: Boolean(opts && opts.fromBoot) });
    }
    if (typeof window !== 'undefined') {
      window.applyEquipmentProfile = applyEquipmentProfile;
    }

    function toggleGear(gearKey) {
      gearConfig[gearKey].active = !gearConfig[gearKey].active;
      const el = document.getElementById(`gear_${gearKey}`);
      if (gearConfig[gearKey].active) el.classList.add('checked');
      else el.classList.remove('checked');
      beep(650, 0.05);

      currentPreset = 'custom';
      const hasBarbell = Boolean(gearConfig.barbell && gearConfig.barbell.active);
      const hasKb = Boolean(gearConfig.kb && gearConfig.kb.active);
      if (gearKey === 'kb' && !hasKb) {
        if (typeof window !== 'undefined') {
          window._userManualArchetype = false;
          window._userManualKbSubMode = false;
        }
        if (typeof currentArchetypeKey !== 'undefined' && currentArchetypeKey === 'option_kb') {
          currentArchetypeKey = hasBarbell ? 'option_a' : 'option_b';
        }
      }
      try { localStorage.setItem('pulse_tomorrow_gear', (!hasBarbell && hasKb) ? 'kb_heavy' : (hasBarbell ? 'gym' : 'custom')); } catch(e) {}
      document.querySelectorAll('.btn-preset').forEach(b => b.classList.remove('active'));
      const customBtn = document.getElementById('presetCustom');
      if (customBtn) customBtn.classList.add('active');
      generateWorkoutFromGearAndGoal();
      _saveEquipmentProfile();
    }

    function updateGearWeight(gearKey, weightVal) {
      gearConfig[gearKey].weight = weightVal;
      if (!gearConfig[gearKey].active) {
        gearConfig[gearKey].active = true;
        const gEl = document.getElementById(`gear_${gearKey}`);
        if (gEl) gEl.classList.add('checked');
      }
      beep(700, 0.06);

      currentPreset = 'custom';
      document.querySelectorAll('.btn-preset').forEach(b => b.classList.remove('active'));
      const customBtn = document.getElementById('presetCustom');
      if (customBtn) customBtn.classList.add('active');
      generateWorkoutFromGearAndGoal();
      _saveEquipmentProfile();
      showToast(`Set ${gearKey.toUpperCase()} weight to ${weightVal}`);
    }

    function applyPreset(presetKey, opts = {}) {
      if (!(opts && opts.fromBoot) && typeof inlineTimerState !== 'undefined' && inlineTimerState && inlineTimerState.overtimeActive) {
        if (typeof showToast === 'function') showToast('⏱ Finish or discard overtime first');
        return;
      }
      currentPreset = presetKey;
      if (typeof window !== 'undefined') {
        window._userManualArchetype = false;
        window._userManualKbSubMode = false;
      }
      if (presetKey === 'gym' && typeof currentArchetypeKey !== 'undefined' && currentArchetypeKey === 'option_kb') {
        currentArchetypeKey = 'option_a';
      }
      const isFromBoot = Boolean(opts && opts.fromBoot);
      const prevKbWeight = (typeof gearConfig !== 'undefined' && gearConfig.kb && gearConfig.kb.weight) ? gearConfig.kb.weight : null;
      document.querySelectorAll('.btn-preset').forEach(b => b.classList.remove('active'));
      const formattedKey = presetKey === 'kb_heavy' ? 'Kb_heavy' : (presetKey.charAt(0).toUpperCase() + presetKey.slice(1));
      const presetBtn = document.getElementById(`preset${formattedKey}`);
      if (presetBtn) presetBtn.classList.add('active');

      const profile = presetProfiles[presetKey];
      if (profile && profile.gear) {
        Object.keys(profile.gear).forEach(k => {
          if (!gearConfig[k]) gearConfig[k] = { active: Boolean(profile.gear[k]) };
          else gearConfig[k].active = Boolean(profile.gear[k]);
          const el = document.getElementById(`gear_${k}`);
          if (el) {
            if (gearConfig[k].active) el.classList.add('checked');
            else el.classList.remove('checked');
          }
        });

        if (profile.weights) {
          Object.keys(profile.weights).forEach(k => {
            gearConfig[k].weight = profile.weights[k];
            const sel = document.getElementById(`select_${k}`);
            if (sel) sel.value = profile.weights[k];
          });
        }
      }

      if (!isFromBoot && prevKbWeight && presetKey !== 'cardio' && gearConfig.kb) {
        gearConfig.kb.weight = prevKbWeight;
        const selKb = document.getElementById('select_kb');
        if (selKb) selKb.value = prevKbWeight;
      }

      if (!isFromBoot) {
        const mappedTodayGear = presetKey === 'kb_heavy' ? 'kb' : (presetKey === 'cardio' ? 'bodyweight' : (presetKey === 'gym' ? 'gym' : null));
        if (mappedTodayGear) {
          try { localStorage.setItem('pulse_today_gear', mappedTodayGear); } catch(e) {}
        }
      }

      if (presetKey === 'kb_heavy') {
        try {
          localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
          localStorage.setItem('pulse_kb_submode', 'grinds');
        } catch(e) {}
        if (!isFromBoot) loadDailyArchetype('option_kb');
      } else if (presetKey === 'gym' && !isFromBoot) {
        loadDailyArchetype('option_a');
      }

      if (!isFromBoot) beep(780, 0.08);
      generateWorkoutFromGearAndGoal();
      _saveEquipmentProfile(opts);
      if (!isFromBoot && typeof renderTodayTrainingRecommendations === 'function') {
        renderTodayTrainingRecommendations();
      }
      if (!isFromBoot && window.userInteracted) showToast(`Loaded ${presetKey === 'kb_heavy' ? 'HEAVY KETTLEBELL' : (presetKey === 'gym' ? 'HOME GYM' : presetKey.toUpperCase())} equipment profile`);
    }

    
    // UI ACCORDION & MODAL PROGRESSIVE DISCLOSURE HELPERS
    function toggleBenefitAccordion(actId) {
      const body = document.getElementById('benefit_body_' + actId);
      const arrow = document.getElementById('arrow_' + actId);
      if (!body) return;
      const isHidden = body.style.display === 'none' || !body.style.display;
      body.style.display = isHidden ? 'flex' : 'none';
      if (arrow) {
        if (isHidden) arrow.classList.add('open');
        else arrow.classList.remove('open');
      }
      beep(650, 0.04);
    }

    function openEquipmentModal(caller) {
      if (typeof gearConfig !== 'undefined' && gearConfig) {
        Object.keys(gearConfig).forEach((k) => {
          const el = document.getElementById(`gear_${k}`);
          if (el) el.classList.toggle('checked', Boolean(gearConfig[k] && gearConfig[k].active));
          if (gearConfig[k] && gearConfig[k].weight !== undefined) {
            const sel = document.getElementById(`select_${k}`);
            if (sel) sel.value = gearConfig[k].weight;
          }
        });
      }
      const modal = document.getElementById('equipmentModal');
      if (typeof renderPlateInventoryControls === 'function') renderPlateInventoryControls();
      if (modal) {
        modal.dataset.caller = caller || 'today';
        modal.classList.add('open');
      }
      beep(720, 0.05);
    }

    function closeEquipmentModal() {
      const modal = document.getElementById('equipmentModal');
      if (modal) modal.classList.remove('open');
      updateEquipmentTriggerSummary();
      if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
      beep(620, 0.04);
    }

    let currentSessionFocus = 'strength';
    function setSessionFocus(focusKey, opts = {}) {
      currentSessionFocus = focusKey;
      ['strength', 'capacity', 'flush'].forEach(k => {
        const btn = document.getElementById(`focusBtn_${k}`);
        if (btn) {
          if (k === focusKey) btn.classList.add('active');
          else btn.classList.remove('active');
        }
      });
      const badge = document.getElementById('focusIndicatorBadge');
      if (badge) {
        const labels = {
          strength: 'HEAVY STRENGTH',
          capacity: 'WORK CAPACITY',
          flush: 'RECOVERY FLUSH'
        };
        badge.innerText = labels[focusKey] || 'HEAVY STRENGTH';
      }
      _saveEquipmentProfile(opts);
      if (!(opts && opts.fromBoot)) beep(700, 0.04);
    }

    function applyCustomEquipmentAndGenerate() {
      const modal = document.getElementById('equipmentModal');
      if (modal) modal.classList.remove('open');

      const isTomorrow = modal && modal.dataset.caller === 'tomorrow';
      const focus = currentSessionFocus || 'strength';

      const hasBarbell = gearConfig.barbell && gearConfig.barbell.active;
      const hasKb = gearConfig.kb && gearConfig.kb.active;
      if (typeof window !== 'undefined') {
        window._userManualArchetype = false;
        window._userManualKbSubMode = false;
      }
      const mappedTodayGear = hasBarbell ? 'gym' : (hasKb ? 'kb' : 'bodyweight');
      try { localStorage.setItem('pulse_today_gear', mappedTodayGear); } catch(e) {}

      if (!hasBarbell && hasKb && focus === 'strength') {
        currentPreset = 'kb_heavy';
        try {
          localStorage.setItem('pulse_tomorrow_gear', 'kb_heavy');
          localStorage.setItem('pulse_kb_submode', 'grinds');
        } catch(e) {}
        loadDailyArchetype('option_kb');
        showToast(`✓ Generated Heavy Kettlebell Strength workout (${(gearConfig.kb && gearConfig.kb.weight) || '20kg'})!`);
      } else {
        try {
          localStorage.setItem('pulse_tomorrow_gear', (!hasBarbell && hasKb) ? 'kb_heavy' : (hasBarbell ? 'gym' : 'custom'));
        } catch(e) {}
        currentPreset = 'custom';
        currentArchetypeKey = hasBarbell ? 'option_a' : 'option_b';
        generateWorkoutFromGearAndGoal();
        showToast(`✓ Generated Custom ${focus.toUpperCase()} workout based on selected equipment!`);
      }

      // Autoregulate volume from live Garmin telemetry (same inputs as Options A/B/C)
      let readiness = null, sleepScore = null;
      try {
        const g = window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin;
        if (g && g.training_readiness != null && Number.isFinite(Number(g.training_readiness))) readiness = Number(g.training_readiness);
        if (g && g.sleep_score != null && Number.isFinite(Number(g.sleep_score))) sleepScore = Number(g.sleep_score);
      } catch(e) {}
      if ((readiness != null && Number.isFinite(readiness) && readiness < 60) || (sleepScore != null && Number.isFinite(sleepScore) && sleepScore < 60)) {
        activeWorkoutPlan = activeWorkoutPlan.map(ex => ({
          ...ex,
          setsCount: Math.max(2, (ex.setsCount || 3) - 1),
          rationale: `[Autoregulated: Readiness ${readiness ?? '--'} / Sleep ${sleepScore ?? '--'} → −1 set] ` + (ex.rationale || '')
        }));
      }

      const gearStatusEl = document.getElementById('trainGearStatus');
      if (gearStatusEl) {
        const names = [];
        if (hasBarbell) names.push('20kg Bar & Rack');
        if (gearConfig.pullupbar && gearConfig.pullupbar.active) names.push('Pull-Up Bar');
        if (gearConfig.landmine && gearConfig.landmine.active) names.push('Landmine');
        if (hasKb) names.push(`KB ${(gearConfig.kb && gearConfig.kb.weight) || ''}`.trim());
        if (gearConfig.db && gearConfig.db.active) names.push(`DB ${gearConfig.db.weight}`);
        if (gearConfig.slamball && gearConfig.slamball.active) names.push('Slam Ball');
        if (gearConfig.sandbag && gearConfig.sandbag.active) names.push('Sandbag');
        gearStatusEl.innerText = names.length ? names.join(', ') : 'Bodyweight';
      }
      currentExIdx = 0;
      renderCurrentExercise();
      if (!isTomorrow) {
        switchTab('train');
        switchTrainView('prescribed');
      }

      updateEquipmentTriggerSummary();
      _saveEquipmentProfile();
      renderTodayTrainingRecommendations();
      beep(880, 0.12);
    }

    function updateEquipmentTriggerSummary() {
      const titleEl = document.getElementById('gearTriggerTitle');
      const subEl = document.getElementById('gearTriggerSub');
      if (!titleEl || !subEl) return;

      const pKey = currentPreset || 'gym';
      titleEl.innerText = `Equipment Setup • ${pKey.toUpperCase()} Profile`;

      const activeNames = [];
      const labelMap = {
        barbell: '20kg Bar & Rack', pullupbar: 'Pull-Up Bar', landmine: 'Bar Landmine', bench: 'Bench', dipbar: 'Dip Bar',
        db: `DB (${(gearConfig.db && gearConfig.db.weight) || '22.5kg'})`,
        kb: `KB (${(gearConfig.kb && gearConfig.kb.weight) || '20kg'})`,
        slamball: `Slam Ball (${(gearConfig.slamball && gearConfig.slamball.weight) || '10kg'})`,
        sandbag: `Sandbag (${(gearConfig.sandbag && gearConfig.sandbag.weight) || '15kg'})`,
        ropes: 'Battle Ropes', speedrope: 'Speed Rope', lowceiling: 'Studio Ceiling Safe'
      };
      Object.keys(gearConfig).forEach(k => {
        if (gearConfig[k] && gearConfig[k].active && labelMap[k]) {
          activeNames.push(labelMap[k]);
        }
      });
      subEl.innerText = activeNames.slice(0, 4).join(', ') + (activeNames.length > 4 ? ` +${activeNames.length - 4} more` : '');
    }

function generateWorkoutFromGearAndGoal() {
      const goal = athleteGoals[currentGoalKey];
      const profile = presetProfiles[currentPreset] || presetProfiles.custom;

      if (currentPreset === 'custom') {
        const activeItems = Object.keys(gearConfig).filter(k => gearConfig[k].active);
        const weightNotes = [];
        if (gearConfig.kb.active) weightNotes.push(`${gearConfig.kb.weight} KB`);
        if (gearConfig.slamball.active) weightNotes.push(`${gearConfig.slamball.weight} Slam Ball`);
        if (gearConfig.db.active) weightNotes.push(`${gearConfig.db.weight} DBs`);
        if (gearConfig.sandbag.active) weightNotes.push(`${gearConfig.sandbag.weight} Sandbag`);

        const badgeEl = document.getElementById('aiRecBadge');
        if (badgeEl) badgeEl.innerText = "TIER 1 • CUSTOM HYBRID SETUP";
        const titleEl = document.getElementById('aiRecTitle');
        if (titleEl) titleEl.innerText = gearConfig.barbell.active 
          ? "Custom Barbell & Hybrid Strength" 
          : "Custom Functional Conditioning Session";
        const sumEl = document.getElementById('aiRecSummary');
        if (sumEl) sumEl.innerText = `Tailored for Readiness 80 using: ${activeItems.join(', ')} (${weightNotes.join(', ') || 'bodyweight'}). Calibrated to hit your ${goal ? goal.title : 'Target'}.`;
      } else {
        const badgeEl = document.getElementById('aiRecBadge');
        if (badgeEl) badgeEl.innerText = profile.badge;
        const titleEl = document.getElementById('aiRecTitle');
        if (titleEl) titleEl.innerText = profile.title;
        const sumEl = document.getElementById('aiRecSummary');
        if (sumEl) sumEl.innerText = profile.summary;
      }

      const allCatalog = (typeof getAllExercises === 'function') ? getAllExercises() : masterExercises;
      let filtered = allCatalog.filter(ex => {
        if (!_hasRequiredGearForExercise(ex, gearConfig)) return false;
        return !isExerciseContraindicated(ex, athleteInjuries);
      });

      const focusKey = (typeof currentSessionFocus !== 'undefined' && currentSessionFocus) || 'strength';
      const scoreEx = (ex) => {
        let s = Array.isArray(ex.goals) && ex.goals.includes(currentGoalKey) ? 1 : 0;
        if (focusKey === 'strength') {
          if (Array.isArray(ex.goals) && ex.goals.includes('kb_strength')) s += 3;
          if (['hip_hinge','horizontal_push','vertical_push','pull','squat'].includes(ex.family) && ex.family !== 'cardio') s += 1;
          if (ex.family === 'cardio') s -= 3;
        } else if (focusKey === 'capacity') {
          if (Array.isArray(ex.goals) && ex.goals.includes('work_capacity')) s += 3;
          if (ex.family === 'cardio') s += 1;
        } else if (focusKey === 'flush') {
          if (ex.family === 'cardio' || ex.family === 'core_carry') s += 3;
          if (ex.id === 'pushups_renegade') s += 1;
        }
        return s;
      };
      filtered.sort((a, b) => scoreEx(b) - scoreEx(a));

      // Family-balanced pool before joint-safe swap & slice
      const picked = [];
      const seenFam = new Set();
      filtered.forEach(ex => { if (!seenFam.has(ex.family)) { picked.push(ex); seenFam.add(ex.family); } });
      filtered.forEach(ex => { if (!picked.includes(ex)) picked.push(ex); });

      const baseCandidates = picked.map(ex => {
        const rx = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad(ex.id, ex) : null;
        return {
          ...ex,
          targetWeight: rx ? rx.weight : (typeof ex.getBaseWeight === 'function' ? ex.getBaseWeight() : (ex.targetWeight ?? 'Body')),
          targetReps: rx ? rx.reps : (typeof ex.getBaseReps === 'function' ? ex.getBaseReps() : (ex.targetReps ?? 8))
        };
      });
      activeWorkoutPlan = applyJointSafeSwaps(baseCandidates, 5, athleteInjuries, gearConfig);

      const gcEl = document.getElementById('aiRecGearCount');
      if (gcEl) gcEl.innerText = `${activeWorkoutPlan.length} Exercises Loaded`;
      const listEl = document.getElementById('aiRecList');
      if (listEl) {
        listEl.innerHTML = '';
        activeWorkoutPlan.forEach(ex => {
          const chip = document.createElement('div');
          chip.className = 'workout-rec-chip';
          const weightTag = typeof ex.targetWeight === 'number' ? `${ex.targetWeight}kg` : ex.targetWeight;
          chip.innerText = `${ex.name.split('(')[0].trim()} (${weightTag} × ${ex.targetReps})`;
          listEl.appendChild(chip);
        });
      }

      const wpEl = document.getElementById('wPlanBadge');
      if (wpEl) wpEl.innerText = profile.title.toUpperCase();
      currentExIdx = 0;
      updateEquipmentTriggerSummary();
    }

    function renderWeeklyPatternBalance() {
      const el = document.getElementById('weeklyPatternBalance');
      if (!el) return;
      const now = Date.now();
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
      const counts = { Hinge: 0, Squat: 0, Push: 0, Pull: 0, Conditioning: 0 };

      const classifyExId = (exId, sets) => {
        const id = String(exId || '').toLowerCase();
        if (id.includes('rdl') || id.includes('hinge') || id.includes('swing') || id.includes('bridge')) counts.Hinge += sets;
        else if (id.includes('squat') || id.includes('lunge')) counts.Squat += sets;
        else if (id.includes('press') || id.includes('dip') || id.includes('push')) counts.Push += sets;
        else if (id.includes('row') || id.includes('pull')) counts.Pull += sets;
        else counts.Conditioning += sets;
      };

      try {
        const rawSess = localStorage.getItem('pulse_session_history');
        if (rawSess) {
          const sessions = JSON.parse(rawSess);
          if (Array.isArray(sessions)) {
            sessions.forEach(s => {
              const dt = s && s.date ? new Date(s.date).getTime() : 0;
              if (!dt || isNaN(dt) || (now - dt) > sevenDaysMs) return;
              if (s.details && typeof s.details === 'object') {
                const allEx = (typeof getAllExercises === 'function') ? getAllExercises() : [];
                Object.entries(s.details).forEach(([k, setObj]) => {
                  const exId = (setObj && typeof setObj === 'object' && setObj.exercise_id)
                    ? setObj.exercise_id
                    : ((allEx.find(e => e && e.id && k.startsWith(e.id + '_'))?.id) || k.replace(/_\d+$/, ''));
                  classifyExId(exId, 1);
                });
              }
            });
          }
        }
      } catch(e) {}

      try {
        const rawStr = localStorage.getItem('pulse_strength_history');
        if (rawStr) {
          const map = JSON.parse(rawStr);
          Object.entries(map).forEach(([exId, entry]) => {
            const dt = entry && (entry.lastDate || entry.date) ? new Date(entry.lastDate || entry.date).getTime() : now;
            if (!isNaN(dt) && (now - dt) > sevenDaysMs) return;
            const sets = Number(entry.sets || entry.setsCount || 3);
            classifyExId(exId, sets);
          });
        }
      } catch(e) {}

      const _seenCondTimestamps = new Set();
      const _addCondEntries = (raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed)
          ? parsed
          : (parsed && typeof parsed === 'object' ? Object.values(parsed) : []);
        list.forEach(entry => {
          if (!entry || typeof entry !== 'object') return;
          const stamp = String(entry.lastDate || entry.date || '');
          const dt = stamp ? new Date(stamp).getTime() : 0;
          if (!dt || (now - dt) > sevenDaysMs) return;
          const dedupKey = `${stamp}_${entry.format || entry.mode || ''}`;
          if (_seenCondTimestamps.has(dedupKey)) return;
          _seenCondTimestamps.add(dedupKey);
          counts.Conditioning += Math.max(1, Number(entry.amrapRounds || entry.roundsCompleted || entry.rounds || 2));
        });
      };
      try { _addCondEntries(localStorage.getItem('pulse_conditioning_history')); } catch(e) {}
      try { _addCondEntries(localStorage.getItem('pulse_conditioning_progression')); } catch(e) {}

      const acts = Array.isArray(recentActivitiesData) ? recentActivitiesData : [];
      acts.forEach(a => {
        if (!a) return;
        const dt = new Date(String(a.rawDate || a.date || '').replace(' ', 'T')).getTime();
        if (!isNaN(dt) && (now - dt) <= sevenDaysMs) {
          const nm = String(`${a.name || ''} ${a.subTitle || a.sub_title || ''}`).toLowerCase();
          if (typeof parseWorkoutNoteDetails === 'function') {
            const p = parseWorkoutNoteDetails(nm, a);
            const setsToAdd = p.sets || 3;
            let matchedPattern = false;
            if (p.hasHinge) { counts.Hinge += setsToAdd; matchedPattern = true; }
            if (p.hasSquat) { counts.Squat += setsToAdd; matchedPattern = true; }
            if (p.hasPush) { counts.Push += setsToAdd; matchedPattern = true; }
            if (p.hasPull) { counts.Pull += setsToAdd; matchedPattern = true; }
            if (p.hasBodyCombat) {
              counts.Conditioning += Math.max(3, setsToAdd);
              if (p.isCombatUpper) counts.Push += 1;
              if (p.isCombatLower) counts.Squat += 1;
              matchedPattern = true;
            } else if (p.hasJumpRope || !nm.includes('strength')) {
              counts.Conditioning += 2;
            } else if (!matchedPattern && nm.includes('strength')) {
              counts.Push += 2; counts.Pull += 2; counts.Hinge += 2;
            }
          } else {
            if (nm.includes('strength')) { counts.Push += 2; counts.Pull += 2; counts.Hinge += 2; }
            else counts.Conditioning += 2;
          }
        }
      });

      const targets = { Hinge: 8, Squat: 8, Push: 10, Pull: 10, Conditioning: 6 };
      const colors = { Hinge: '#f59e0b', Squat: '#00e5ff', Push: '#ec4899', Pull: '#8b5cf6', Conditioning: '#10b981' };

      const barsHtml = Object.keys(counts).map(k => {
        const pct = Math.min(100, Math.round((counts[k] / targets[k]) * 100));
        return `
<div style="display:flex; align-items:center; gap:8px; font-size:10.5px;">
<span style="width:82px; font-weight:700; color:var(--text-secondary);">${k}</span>
<div style="flex:1; height:6px; background:rgba(255,255,255,0.06); border-radius:999px; overflow:hidden;">
<div style="width:${pct}%; height:100%; background:${colors[k]}; border-radius:999px;"></div>
</div>
<span style="width:42px; text-align:right; font-family:var(--font-mono); font-weight:700; color:#fff;">${counts[k]}/${targets[k]}</span>
</div>
        `;
      }).join('');

      el.innerHTML = `
<div style="background:rgba(15,23,42,0.85); border:1px solid var(--border); border-radius:12px; padding:10px 12px;">
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:7px;">
<strong style="font-size:11.5px; color:#fff;">⚖️ 7-Day Movement Pattern Balance</strong>
<span style="font-size:10px; color:var(--text-muted);">Sets / Blocks vs Target</span>
</div>
<div style="display:flex; flex-direction:column; gap:5px;">${barsHtml}</div>
</div>
      `;
    }
    window.renderWeeklyPatternBalance = renderWeeklyPatternBalance;

    // WORKOUT TAB SUBVIEW SWITCHER (Prescribed vs Programs vs Conditioning Timer vs Completed History)
    function switchTrainView(viewKey) {
      currentTrainView = viewKey;
      if (viewKey !== 'prescribed' && typeof _exitWorkoutFocusMode === 'function') {
        _exitWorkoutFocusMode();
      }
      document.querySelectorAll('.train-subview-nav .btn-subview').forEach(b => b.classList.remove('active'));
      const balEl = document.getElementById('weeklyPatternBalance');
      const bp = document.getElementById('btnTrainPrescribed');
      const bpr = document.getElementById('btnTrainPrograms');
      const bt = document.getElementById('btnTrainTimer');
      const bh = document.getElementById('btnTrainHistory');
      const vp = document.getElementById('trainViewPrescribed');
      const vpr = document.getElementById('trainViewPrograms');
      const vt = document.getElementById('trainViewTimer');
      const vh = document.getElementById('trainViewHistory');
      const tb = document.getElementById('trainHistoryToolbar');

      if (viewKey === 'prescribed') {
        if (bp) bp.classList.add('active');
        if (vp) vp.style.display = 'flex';
        if (vpr) vpr.style.display = 'none';
        if (vt) vt.style.display = 'none';
        if (vh) vh.style.display = 'none';
        if (balEl) balEl.style.display = 'none';
        if (tb) tb.style.display = 'none';
        renderCurrentExercise();
      } else if (viewKey === 'programs') {
        if (bpr) bpr.classList.add('active');
        if (vp) vp.style.display = 'none';
        if (vpr) vpr.style.display = 'flex';
        if (vt) vt.style.display = 'none';
        if (vh) vh.style.display = 'none';
        if (balEl) balEl.style.display = 'none';
        if (tb) tb.style.display = 'none';
        if (typeof renderWorkoutProgramsView === 'function') renderWorkoutProgramsView();
      } else if (viewKey === 'timer') {
        if (bt) bt.classList.add('active');
        if (vp) vp.style.display = 'none';
        if (vpr) vpr.style.display = 'none';
        if (vt) vt.style.display = 'flex';
        if (vh) vh.style.display = 'none';
        if (balEl) balEl.style.display = 'none';
        if (tb) tb.style.display = 'none';
      } else {
        if (bh) bh.classList.add('active');
        if (vp) vp.style.display = 'none';
        if (vpr) vpr.style.display = 'none';
        if (vt) vt.style.display = 'none';
        if (vh) vh.style.display = 'flex';
        if (balEl) {
          balEl.style.display = 'block';
          renderWeeklyPatternBalance();
        }
        if (tb) tb.style.display = 'flex';
        renderHistoryList();
      }
      beep(550, 0.04);
    }


    // ==================== TODAY SCREEN POST-WORKOUT RECOVERY & NEXT-DAY ENGINE ====================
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

    function _getTodayLoggedPulseSessions(todayIsoDate, todayStr) {
      const allSessions = _collectAllPulseSessions(0);
      const merged = allSessions.filter(s => {
        if (!s || !s.date) return false;
        const d = new Date(String(s.date).replace(' ', 'T'));
        return (!isNaN(d.getTime()) && d.toDateString() === todayStr)
          || Boolean(todayIsoDate && String(s.date).startsWith(todayIsoDate));
      });

      const pulseTitles = [];
      let hasPulseStrengthOrKbFlow = false;
      let didKbFlowToday = false;
      const patterns = { h_push: false, v_push: false, h_pull: false, hinge: false, knee_dom: false };

      merged.forEach(s => {
        const pat = (typeof classifyPulseSessionPatterns === 'function')
          ? classifyPulseSessionPatterns(s)
          : { h_push: false, v_push: false, h_pull: false, hinge: false, knee_dom: false, isKbFlow: false, isStrength: false, flowName: '' };
        const label = pat.flowName || s.title || '';
        if (label && !pulseTitles.includes(label)) pulseTitles.push(label);
        if (pat.isKbFlow) didKbFlowToday = true;
        if (pat.isKbFlow || pat.isStrength || pat.h_push || pat.v_push || pat.h_pull || pat.hinge || pat.knee_dom) {
          hasPulseStrengthOrKbFlow = true;
        }
        if (pat.h_push) patterns.h_push = true;
        if (pat.v_push) patterns.v_push = true;
        if (pat.h_pull) patterns.h_pull = true;
        if (pat.hinge) patterns.hinge = true;
        if (pat.knee_dom) patterns.knee_dom = true;
      });

      return { sessions: merged, pulseTitles, hasPulseStrengthOrKbFlow, didKbFlowToday, patterns };
    }

    function getTodayCompletedWorkout() {
      const now = new Date();
      const todayIsoDate = (typeof getLocalDateStr === 'function')
        ? getLocalDateStr(now)
        : `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
      const todayStr = now.toDateString();

      // 1. Check merged local + synced PULSE session history strictly for TODAY (with logged work)
      const pulseToday = _getTodayLoggedPulseSessions(todayIsoDate, todayStr);
      const inAppTodaySessions = pulseToday.sessions;
      const pulseTitles = pulseToday.pulseTitles;
      const hasPulseStrengthOrKbFlow = pulseToday.hasPulseStrengthOrKbFlow;

      // 2. Check today_activities or recentActivitiesData for any workout completed TODAY (Garmin fēnix 8)
      const actsToCheck = (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin && Array.isArray(window.BAKED_LIVE_STATE.garmin.today_activities) && window.BAKED_LIVE_STATE.garmin.today_activities.length > 0)
        ? window.BAKED_LIVE_STATE.garmin.today_activities
        : (Array.isArray(recentActivitiesData) ? recentActivitiesData : []);

      if (Array.isArray(actsToCheck)) {
        const hasRealToday = actsToCheck.some(a => !_isBridgeActivity(a));
        const todayActs = actsToCheck.filter(a => {
          if (!a) return false;
          if (hasRealToday && _isBridgeActivity(a)) return false;
          const isRealWorkout = (Number(a.duration_min || a.durationMin || 0) >= 10) || (Number(a.calories || 0) >= 80);
          if (!isRealWorkout) return false;
          if (a.date && String(a.date).startsWith(todayIsoDate)) return true;
          const fmt = (typeof formatActivityDisplay === 'function') ? formatActivityDisplay(a) : { isToday: false };
          return fmt.isToday;
        });
        if (todayActs.length > 0) {
          const totalCalsToday = todayActs.reduce((sum, a) => sum + Number(a.calories || a.workout_calories || 0), 0);
          const totalDurToday = todayActs.reduce((sum, a) => sum + Number(a.durationMin || a.duration_min || 0), 0);
          const sessionCount = todayActs.length;
          const hasFullStrength = todayActs.some(a => {
            const label = `${a.name || ''} ${a.sub_title || ''} ${a.subTitle || ''}`.toLowerCase();
            return (label.includes('strength') || label.includes('barbell') || label.includes('kettlebell')) && Number(a.calories || 0) >= 300;
          });
          const primaryAct = todayActs[0];
          const isStr = todayActs.some(a => `${a.name || ''} ${a.sub_title || ''} ${a.subTitle || ''}`.toLowerCase().includes('strength'));
          let manualDone = false;
          try {
            manualDone = localStorage.getItem('pulse_strength_done_today') === 'true' && localStorage.getItem('pulse_workout_completed_date') === todayIsoDate;
          } catch(e) {}
          const sessionTitles = todayActs.map(a => a.sub_title || a.subTitle || a.name || 'Session');
          const combinedTitle = sessionTitles.length > 1
            ? sessionTitles.slice(0, 2).join(' + ') + (sessionTitles.length > 2 ? ` (+${sessionTitles.length - 2} more)` : '')
            : (sessionTitles[0] || 'Completed Workout Session');
          const resolvedIsStrength = isStr || hasFullStrength || hasPulseStrengthOrKbFlow;
          return {
            title: combinedTitle,
            pulseTitle: pulseTitles[0] || '',
            pulseSessions: inAppTodaySessions,
            sessionCount,
            sessionSummaries: todayActs.map(a => ({
              title: a.sub_title || a.subTitle || a.name || 'Session',
              calories: Math.round(Number(a.calories || a.workout_calories || 0)),
              durationMin: Math.round(Number(a.durationMin || a.duration_min || 0))
            })),
            durationMin: Math.round(totalDurToday || primaryAct.durationMin || primaryAct.duration_min || 30),
            calories: Math.round(totalCalsToday || primaryAct.calories || 250),
            recoveryHours: resolvedIsStrength ? 48 : 24,
            recoveryPill: resolvedIsStrength ? '⏳ 24–48h Recovery Window • In Progress' : '⚡ Aerobic Recovery • In Progress',
            isStrength: resolvedIsStrength,
            isLightOrNonStrength: !manualDone && !hasPulseStrengthOrKbFlow && sessionCount === 1 && (!hasFullStrength || totalCalsToday < 300),
            manualComplete: manualDone,
            source: 'Garmin fēnix 8 Sync',
            completedAt: primaryAct.rawDate || primaryAct.date
          };
        }
      }

      if (inAppTodaySessions.length > 0) {
        const found = inAppTodaySessions[0];
        const cals = inAppTodaySessions.reduce((s, x) => s + Number(x.calories || 320), 0);
        const dur = inAppTodaySessions.reduce((s, x) => s + Number(x.durationMin || 45), 0);
        const sessionCount = inAppTodaySessions.length;
        const fallbackTitle = found.preset === 'gym'
          ? 'Option A: Heavy Barbell Strength & Hinge'
          : (found.preset === 'combat' ? 'Option B: Hybrid Work Capacity Circuit' : 'Option C: Active Recovery & Zone 2 Flush');
        return {
          title: pulseTitles[0] || fallbackTitle,
          pulseTitle: pulseTitles[0] || '',
          pulseSessions: inAppTodaySessions,
          sessionCount,
          durationMin: dur,
          calories: cals,
          recoveryHours: 48,
          recoveryPill: '⏳ 24–48h Recovery Window • In Progress',
          isStrength: found.preset === 'gym' || hasPulseStrengthOrKbFlow,
          isLightOrNonStrength: !hasPulseStrengthOrKbFlow && sessionCount === 1 && (cals < 300 || found.preset !== 'gym'),
          manualComplete: false,
          source: 'In-App Workout Player',
          completedAt: found.date
        };
      }

      // 3. User manual completion flag (strictly scoped to today's date)
      try {
        const manualFlag = localStorage.getItem('pulse_strength_done_today');
        const manualDate = localStorage.getItem('pulse_workout_completed_date');
        const manualType = localStorage.getItem('pulse_workout_completed_type');
        const manualTypeDate = localStorage.getItem('pulse_workout_completed_type_date');
        if (manualFlag === 'true' && manualDate === todayIsoDate) {
          if (manualType === 'rest' && manualTypeDate === todayIsoDate) {
            return {
              title: 'Rest / Recovery Day Logged',
              isRestDay: true,
              durationMin: 0,
              calories: 0,
              sessionCount: 0,
              sessionSummaries: [],
              recoveryHours: 24,
              recoveryPill: '🧘 Recovery Day Logged',
              isStrength: false,
              isLightOrNonStrength: false,
              manualComplete: true,
              source: 'manual_rest',
              completedAt: todayIsoDate
            };
          }
          return {
            title: 'Option A: Heavy Barbell Strength & Hinge',
            isRestDay: false,
            durationMin: 45,
            calories: 320,
            sessionCount: 1,
            sessionSummaries: [],
            recoveryHours: 48,
            recoveryPill: '⏳ 24–48h Recovery Window • In Progress',
            isStrength: true,
            isLightOrNonStrength: false,
            manualComplete: true,
            source: 'Manually Logged Today',
            completedAt: todayIsoDate
          };
        }
      } catch(e) {}

      return null;
    }

    // ==================== NEXT-DAY AUTOREGULATION & PREVIEW ENGINE ====================
    window.tomorrowSleepScenario = window.tomorrowSleepScenario || 'good';
    window.setTomorrowSleepScenario = function(scen) {
      window.tomorrowSleepScenario = scen;
      if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
      if (typeof pulseHaptic === 'function') pulseHaptic(15);
    };

    function _getSystemicOverreachState(opts = {}) {
      const forTomorrow = Boolean(opts && opts.forTomorrow);
      const summary = (typeof window !== 'undefined' && window.PULSE_ANALYTICS_SUMMARY) ? window.PULSE_ANALYTICS_SUMMARY : null;
      const ov = summary && summary.overreaching ? summary.overreaching : null;
      const auto = summary && summary.autonomic ? summary.autonomic : null;

      const acwrRaw = (ov && ov.acwr !== null && ov.acwr !== undefined && ov.acwr !== '') ? Number(ov.acwr) : null;
      const acwr = Number.isFinite(acwrRaw) ? acwrRaw : null;
      const acwrStatus = String((ov && ov.status) || '').toLowerCase();

      const alertLevel = Number((auto && auto.alert_level) || 0) || 0;
      const systemState = String((auto && auto.system_state) || '').toUpperCase();
      const illnessActive = Boolean(auto && auto.illness && auto.illness.active_today);
      const postIllnessRamp = Boolean(!illnessActive && auto && auto.illness && auto.illness.post_illness_ramp_active);

      const now = new Date();
      const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const todayIso = (typeof getLocalDateStr === 'function')
        ? getLocalDateStr()
        : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      // Tomorrow's rolling 7-day window drops day -6 (keeps today + prior 5 days)
      const maxDiffDays = forTomorrow ? 5 : 6;

      const rawActs = [];
      if (typeof recentActivitiesData !== 'undefined' && Array.isArray(recentActivitiesData)) {
        for (const a of recentActivitiesData) {
          if (a) rawActs.push(a);
        }
      }
      if (typeof window !== 'undefined' && window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin && Array.isArray(window.BAKED_LIVE_STATE.garmin.today_activities)) {
        for (const a of window.BAKED_LIVE_STATE.garmin.today_activities) {
          if (a) rawActs.push(a);
        }
      }

      const hasRealToday = rawActs.some((a) => {
        if (!a || (typeof _isBridgeActivity === 'function' && _isBridgeActivity(a))) return false;
        const dStr = String(a.rawDate || a.start_time || a.startTimeLocal || a.date || '');
        return Boolean(a.isToday || (todayIso && dStr.startsWith(todayIso)));
      });

      const seenKeys = new Set();
      const hiitDaysSet = new Set();
      let hiitBouts7d = 0;
      let hadHighIntensityToday = false;
      let hadHighIntensityYesterday = false;
      for (const a of rawActs) {
        if (!a) continue;
        if (hasRealToday && typeof _isBridgeActivity === 'function' && _isBridgeActivity(a)) continue;

        let isoDate = '';
        const rawDateStr = String(a.rawDate || a.start_time || a.startTimeLocal || a.date || '').trim();
        const isoMatch = rawDateStr.match(/^(\d{4}-\d{2}-\d{2})/);
        if (isoMatch) {
          isoDate = isoMatch[1];
        } else if (a.timestamp) {
          const tsMs = Number(a.timestamp) > 1e12 ? Number(a.timestamp) : Number(a.timestamp) * 1000;
          if (Number.isFinite(tsMs) && tsMs > 0) {
            const dt = new Date(tsMs);
            isoDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
          }
        } else if (a.isToday) {
          isoDate = todayIso;
        }
        if (!isoDate) continue;

        const parts = isoDate.split('-').map(Number);
        if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) continue;
        const actMidnight = new Date(parts[0], parts[1] - 1, parts[2]).getTime();
        const diffDays = Math.round((todayMidnight - actMidnight) / 86400000);
        if (diffDays < 0 || diffDays > maxDiffDays) continue;

        const label = String(a.subTitle || a.sub_title || a.name || a.activityName || a.type || a.typeKey || '').trim().toLowerCase();
        const cals = Math.round(Number(a.calories || a.workout_calories || 0) || 0);
        const dedupeKey = (a.garmin_id || a.activityId || a.id)
          ? `id:${String(a.garmin_id || a.activityId || a.id)}`
          : `sig:${isoDate}:${cals}:${label.slice(0, 28)}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);

        const avgHr = Number(a.avgHr ?? a.avg_hr ?? a.averageHR ?? 0) || 0;
        const aerobicTe = Number(a.aerobicTE ?? a.aerobic_te ?? a.aerobicTrainingEffect ?? 0) || 0;
        const durMin = Number(a.durationMin ?? a.duration_min ?? (a.duration ? Number(a.duration) / 60 : 0)) || 0;
        const isWalkOrMobility = /\b(walk|walking|mobility|stretch|yoga|recovery|pilates)\b/.test(label)
          && !/\b(run|jog|hiit|skip|jump|circuit|combat)\b/.test(label);
        const isIntenseKeyword = /\b(hiit|combat|kickbox|boxing|run|running|sprint|interval|skip|skipping|jump\s*rope|tabata|metcon|cardio\s*circuit)\b/.test(label);
        const isHighIntensity = !isWalkOrMobility && (
          avgHr >= 135 ||
          aerobicTe >= 3.2 ||
          (isIntenseKeyword && (durMin === 0 || durMin >= 8))
        );
        if (isHighIntensity) {
          hiitBouts7d += 1;
          hiitDaysSet.add(isoDate);
          if (diffDays === 0) hadHighIntensityToday = true;
          if (diffDays === 1) hadHighIntensityYesterday = true;
        }
      }

      let hiitDays7d = hiitDaysSet.size;
      if (ov && Number.isFinite(Number(ov.high_intensity_days_7d))) {
        hiitDays7d = Math.max(hiitDays7d, Number(ov.high_intensity_days_7d));
      }

      const acwrHigh = acwrStatus === 'deload_recommended' || acwrStatus === 'overreaching' || (acwr !== null && acwr >= 1.30);
      const acwrElevated = acwrHigh || acwrStatus === 'caution' || (acwr !== null && acwr >= 1.20);
      const hrvWatch = alertLevel >= 1 || systemState === 'WATCH' || systemState === 'CAUTION';
      const autonomicHigh = alertLevel >= 2 || systemState === 'ACUTE_EPISODE' || systemState === 'POST_EPISODE_RECOVERY';
      const highHiitBurst = hiitDays7d >= 5;
      const tookEasyDayToday = !hadHighIntensityToday;
      const recentRecoveryDayCredited = forTomorrow
        ? tookEasyDayToday
        : (!hadHighIntensityYesterday && !hadHighIntensityToday);

      // If an easy/recovery day was already taken right before the target day and ACWR has cooled (<1.25)
      // with no active illness/high alert, release the aging 7-day count deload lock.
      const recoveryDayReleased = Boolean(
        recentRecoveryDayCredited &&
        !illnessActive &&
        !(!forTomorrow && postIllnessRamp) &&
        !autonomicHigh &&
        !acwrHigh &&
        (acwr === null || acwr < 1.25) &&
        !(hrvWatch && acwrElevated)
      );

      const needsSystemicRecovery = recoveryDayReleased
        ? false
        : Boolean(
            illnessActive ||
            (!forTomorrow && postIllnessRamp) ||
            autonomicHigh ||
            acwrHigh ||
            highHiitBurst ||
            (hrvWatch && (acwrElevated || hiitDays7d >= 4))
          );

      const reasons = [];
      if (illnessActive) {
        reasons.push('Illness Recovery active');
      } else if (!forTomorrow && postIllnessRamp) {
        reasons.push('Post-Illness Return Ramp active');
      } else if (autonomicHigh) {
        reasons.push('Autonomic Alert active');
      }
      if (acwr !== null && (acwr >= 1.20 || acwrHigh)) {
        reasons.push(`ACWR ${acwr.toFixed(2)}`);
      } else if (acwrHigh) {
        reasons.push('ACWR Deload active');
      }
      if (hiitDays7d >= 4) {
        reasons.push(`${hiitDays7d} high-intensity days in 7d`);
      }
      if (hrvWatch && !autonomicHigh) {
        reasons.push('HRV Watch active');
      }

      return {
        needsSystemicRecovery,
        forTomorrow,
        recoveryDayReleased,
        tookEasyDayToday,
        hadHighIntensityToday,
        hadHighIntensityYesterday,
        acwr,
        acwrStatus,
        acwrHigh,
        acwrElevated,
        alertLevel,
        hrvWatch,
        autonomicHigh,
        illnessActive,
        postIllnessRamp,
        hiitDays7d,
        hiitBouts7d,
        hiitCount7d: hiitDays7d,
        reasons
      };
    }

    function _getActiveEquipmentFlags(gCfg, tomorrowGear = null) {
      const g = (gCfg && typeof gCfg === 'object') ? gCfg : {};
      const hasBarbell = Boolean(g.barbell && g.barbell.active);
      const hasBench = Boolean(g.bench && g.bench.active);
      const hasPullup = Boolean(g.pullupbar && g.pullupbar.active);
      const hasLandmine = Boolean(g.landmine && g.landmine.active);
      const hasDipbar = Boolean(g.dipbar && g.dipbar.active);
      const hasDb = Boolean(g.db && g.db.active);
      const presetName = (typeof currentPreset !== 'undefined' && currentPreset) ? String(currentPreset) : 'gym';
      const hasKb = Boolean((g.kb && g.kb.active) || (presetName !== 'custom' && tomorrowGear === 'kb_heavy'));
      const hasSlamball = Boolean(g.slamball && g.slamball.active);
      const hasSandbag = Boolean(g.sandbag && g.sandbag.active);
      const hasRopes = Boolean(g.ropes && g.ropes.active);
      const hasSpeedrope = Boolean(g.speedrope && g.speedrope.active);
      const lowCeiling = Boolean(g.lowceiling && g.lowceiling.active);
      return {
        hasBarbell,
        hasBench,
        hasPullup,
        hasLandmine,
        hasDipbar,
        hasDb,
        hasKb,
        hasSlamball,
        hasSandbag,
        hasRopes,
        hasSpeedrope,
        lowCeiling
      };
    }

    function _formatBarbellEquipmentLabel(eq) {
      const parts = [];
      if (eq && eq.hasBarbell) parts.push('Barbell', 'Squat Rack');
      if (eq && eq.hasBench) parts.push('Flat Bench');
      if (eq && eq.hasPullup) parts.push('Pull-Up Bar');
      if (eq && eq.hasLandmine) parts.push('Landmine');
      if (parts.length === 0) return 'Bodyweight';
      if (parts.length === 1) return parts[0];
      return `${parts.slice(0, -1).join(', ')} & ${parts[parts.length - 1]}`;
    }

    function generateTomorrowRecommendation(completedToday, scenarioOverride = null) {
      const acts = Array.isArray(recentActivitiesData) ? recentActivitiesData.filter(Boolean) : [];
      const scen = scenarioOverride || window.tomorrowSleepScenario || 'good';
      const sysLoad = _getSystemicOverreachState({ forTomorrow: true });

      let sleepScore = (window.athleteProfile && window.athleteProfile.sleepScore != null && Number.isFinite(Number(window.athleteProfile.sleepScore)))
        ? Number(window.athleteProfile.sleepScore)
        : null;
      let readiness = (window.athleteProfile && window.athleteProfile.readiness != null && Number.isFinite(Number(window.athleteProfile.readiness)))
        ? Number(window.athleteProfile.readiness)
        : null;
      let restingHr = (window.athleteProfile && window.athleteProfile.restingHr != null && Number.isFinite(Number(window.athleteProfile.restingHr)))
        ? Number(window.athleteProfile.restingHr)
        : null;
      let hrvStatus = "Balanced (Optimal Parasympathetic Rebound)";
      let scaleWeight = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.weightKg)) && Number(window.athleteProfile.weightKg) > 0)
        ? Number(window.athleteProfile.weightKg)
        : null;
      let bodyFatPct = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.bodyFatPct)) && Number(window.athleteProfile.bodyFatPct) > 0)
        ? Number(window.athleteProfile.bodyFatPct)
        : null;
      let leanMass = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.leanMassKg)) && Number(window.athleteProfile.leanMassKg) > 0)
        ? Number(window.athleteProfile.leanMassKg)
        : null;
      let fatToLose = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.fatToLoseKg)))
        ? Number(window.athleteProfile.fatToLoseKg)
        : null;
      let targetWeight = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.targetWeightKg)) && Number(window.athleteProfile.targetWeightKg) > 0)
        ? Number(window.athleteProfile.targetWeightKg)
        : null;

      if (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin) {
        const g = window.BAKED_LIVE_STATE.garmin;
        if (g.sleep_score != null && Number.isFinite(Number(g.sleep_score))) sleepScore = Number(g.sleep_score);
        if (g.training_readiness != null && Number.isFinite(Number(g.training_readiness))) readiness = Number(g.training_readiness);
        if (g.resting_hr != null && Number.isFinite(Number(g.resting_hr))) restingHr = Number(g.resting_hr);
        if (g.readiness_feedback) hrvStatus = g.readiness_feedback;
      }
      if (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.renpho) {
        const r = window.BAKED_LIVE_STATE.renpho;
        if (r.weight_kg != null && Number.isFinite(Number(r.weight_kg)) && Number(r.weight_kg) > 0) scaleWeight = Number(r.weight_kg);
        if (r.body_fat_pct != null && Number.isFinite(Number(r.body_fat_pct)) && Number(r.body_fat_pct) > 0) bodyFatPct = Number(r.body_fat_pct);
        if (r.lean_mass_kg != null && Number.isFinite(Number(r.lean_mass_kg)) && Number(r.lean_mass_kg) > 0) leanMass = Number(r.lean_mass_kg);
        if (r.fat_to_lose_kg != null && Number.isFinite(Number(r.fat_to_lose_kg))) fatToLose = Number(r.fat_to_lose_kg);
        if (r.target_weight_at_15pct != null && Number.isFinite(Number(r.target_weight_at_15pct)) && Number(r.target_weight_at_15pct) > 0) targetWeight = Number(r.target_weight_at_15pct);
      }
      const scaleWtStr = scaleWeight !== null ? `${scaleWeight.toFixed(1)} kg` : '-- kg';
      const bfPctStr = bodyFatPct !== null ? `${bodyFatPct.toFixed(1)}%` : '--%';
      const leanMassStr = leanMass !== null ? `${leanMass.toFixed(2)} kg` : 'your lean muscle mass';
      const fatToLoseStr = fatToLose !== null ? `${fatToLose.toFixed(2)} kg` : '-- kg';
      const targetWtStr = targetWeight !== null ? `${targetWeight.toFixed(2)} kg` : '-- kg';

      const now = new Date();
      const todayIsoDate = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
      const todayStr = now.toDateString();
      const pulseToday = _getTodayLoggedPulseSessions(todayIsoDate, todayStr);
      const todayPulseSessions = pulseToday.sessions;
      const todayPulseNames = pulseToday.pulseTitles;
      const didKbFlowToday = pulseToday.didKbFlowToday;
      const todayPat = pulseToday.patterns;

      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : todayIsoDate;
      const isTodayAct = (a) => {
        if (!a) return false;
        if (todayIso && String(a.rawDate || a.date || '').startsWith(todayIso)) return true;
        if (a.isToday) return true;
        const fmt = (typeof formatActivityDisplay === 'function') ? formatActivityDisplay(a) : { isToday: false };
        return fmt.isToday;
      };
      const hasRealTodayActs = acts.some(a => a && !_isBridgeActivity(a) && isTodayAct(a));
      const todayActsList = acts.filter(a => a && (!hasRealTodayActs || !_isBridgeActivity(a)) && isTodayAct(a));
      const todayAct = todayActsList[0] || null;
      const latestAct = todayAct || acts[0] || null;
      const actLabelRaw = (todayAct && (todayAct.subTitle || todayAct.sub_title || todayAct.name))
        || (latestAct && (latestAct.subTitle || latestAct.sub_title || latestAct.name))
        || '';

      const pulseTodayCals = todayPulseSessions.reduce((sum, s) => sum + Number(s.calories || s.workout_calories || 0), 0);
      const actsTodayCals = todayActsList.reduce((sum, a) => sum + Number(a.calories || a.workout_calories || 0), 0);
      const todayCalories = Math.round(Number(completedToday?.calories || 0) || actsTodayCals || pulseTodayCals || 0);
      const todaySessionCount = Number(completedToday?.sessionCount || 0) || todayActsList.length || todayPulseSessions.length;
      const highDailyLoad = todayCalories >= 750 || (todayCalories >= 600 && todaySessionCount >= 2);
      const extremeDailyLoad = todayCalories >= 900;

      let todaySessionDesc = '';
      if (todayPulseNames.length > 0) {
        const pName = escapeHtml(todayPulseNames[0]);
        if (todayCalories > 0 && todaySessionCount > 1) {
          todaySessionDesc = `today's ${pName} + ${todaySessionCount - 1} other session${todaySessionCount - 1 > 1 ? 's' : ''} (${todayCalories} kcal)`;
        } else if (todayCalories > 0) {
          todaySessionDesc = `today's ${pName} (${todayCalories} kcal)`;
        } else {
          todaySessionDesc = `today's ${pName}`;
        }
      } else if (completedToday && completedToday.title) {
        todaySessionDesc = `today's ${escapeHtml(completedToday.title)}${completedToday.calories ? ` (${completedToday.calories} kcal)` : ''}`;
      } else if (todayAct) {
        todaySessionDesc = `today's ${escapeHtml(actLabelRaw)}`;
      } else if (latestAct) {
        todaySessionDesc = `your recent ${escapeHtml(actLabelRaw)}`;
      } else {
        todaySessionDesc = 'your recent training volume';
      }

      const curBb = window.BAKED_LIVE_STATE?.garmin?.body_battery;
      const batteryPhrase = (curBb !== undefined && curBb !== null) ? `${curBb}%` : 'current levels';

      const garminTodayText = `${completedToday?.title || ''} ${actLabelRaw}`.toLowerCase();
      const fullTodayText = `${garminTodayText} ${todayPulseNames.join(' ').toLowerCase()}`;
      const fatigued = (typeof getFatiguedPatterns48h === 'function') ? getFatiguedPatterns48h(24) : { hinge: false, h_push: false, h_pull: false, v_push: false, knee_dom: false };
      const didSkipAndSwings = /skip|jump/.test(fullTodayText) && /swing|kb|kettlebell/.test(fullTodayText);
      const explicitLowerKeyword = /\b(squat|rdl|deadlift|lunge|option a)\b/.test(fullTodayText);
      const garminLowerHint = todayPulseSessions.length === 0 && (garminTodayText.includes('barbell') || garminTodayText.includes('strength'));
      const isLowerHeavy = explicitLowerKeyword || garminLowerHint;

      const upperPushFatigued = Boolean(fatigued.h_push || fatigued.v_push || todayPat.h_push || todayPat.v_push);
      const upperPullFatigued = Boolean(fatigued.h_pull || todayPat.h_pull);
      const upperFatigued = upperPushFatigued || upperPullFatigued;
      const lowerFatigued = Boolean(isLowerHeavy || didSkipAndSwings || fatigued.hinge || fatigued.knee_dom || todayPat.hinge || todayPat.knee_dom);
      const bothChainsFatigued = upperFatigued && lowerFatigued;

      const estGoodBattery = extremeDailyLoad ? '~74%' : (highDailyLoad ? '~78%' : '~85%');
      const estGoodReadiness = extremeDailyLoad ? '~73' : (highDailyLoad ? '~76' : '~82');
      const estModBattery = highDailyLoad ? '~60%' : '~65%';
      const estModReadiness = highDailyLoad ? '~63' : '~68';

      let latestAvgHr = 128;
      if (latestAct && (latestAct.avgHr || latestAct.avg_hr)) latestAvgHr = latestAct.avgHr || latestAct.avg_hr;

      let tomorrowGear = null;
      try { tomorrowGear = localStorage.getItem('pulse_tomorrow_gear'); } catch(e) {}
      const eq = _getActiveEquipmentFlags(typeof gearConfig !== 'undefined' ? gearConfig : null, tomorrowGear);
      const bbEquipLabel = _formatBarbellEquipmentLabel(eq);
      const kbW = escapeHtml((typeof gearConfig !== 'undefined' && gearConfig && gearConfig.kb && gearConfig.kb.weight) || '24kg');
      const dbW = escapeHtml((typeof gearConfig !== 'undefined' && gearConfig && gearConfig.db && gearConfig.db.weight) || '2×22.5kg');
      const sbW = escapeHtml((typeof gearConfig !== 'undefined' && gearConfig && gearConfig.slamball && gearConfig.slamball.weight) || '10kg');
      const pressName = eq.hasBench ? 'Barbell Flat Bench Press' : (eq.hasLandmine ? 'Half-Kneeling Bar Landmine Press' : 'Barbell Overhead / Z-Press');
      const pressCue = eq.hasBench
        ? 'Shoulder blades retracted on bench, leg drive, touch lower sternum.'
        : (eq.hasLandmine
          ? 'Half-kneeling with rear glute squeezed, press bar end along natural arc without lumbar arch.'
          : 'Seated strict overhead press with braced core; zero lower-back arch.');

      const rxSquat = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad('barbell_squat', getAllExercises().find(e => e.id === 'barbell_squat')) : { weight: 100, reps: 8 };
      const rxBench = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad('barbell_bench_press', getAllExercises().find(e => e.id === 'barbell_bench_press')) : { weight: 65, reps: 8 };
      const rxRdl = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad('barbell_rdl', getAllExercises().find(e => e.id === 'barbell_rdl')) : { weight: 70, reps: 8 };
      const rxRow = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad('barbell_pendlay_row', getAllExercises().find(e => e.id === 'barbell_pendlay_row')) : { weight: 85, reps: 8 };
      const rxZPress = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad('barbell_z_press', getAllExercises().find(e => e.id === 'barbell_z_press')) : { weight: 45, reps: 10 };
      const fmtLoad = (w) => (typeof w === 'number' ? `${w}kg` : `${w}`);

      // SCENARIO 3: POOR SLEEP (<65)
      if (scen === 'poor') {
        return {
          presetKey: 'option_c',
          title: 'Option C: 20-Min Zone 2 Incline Walk & Thoracic/Hip Mobility Reset',
          subtitle: 'Cortisol Control, Lower-Body Flush & Zero CNS Debt',
          durationMin: 25,
          calories: 140,
          estMorningBattery: '<50%',
          estReadiness: '~55',
          fatigueImpact: '0h CNS Debt',
          equipment: 'Bodyweight, Foam Roller & Resistance Band',
          badge: 'POOR SLEEP CONTINGENCY (<65)',
          summary: `If tonight's sleep score drops below 65 (Morning Battery <50%, Readiness <58), avoid heavy axial spinal compression. A 20-minute Zone 2 walk + hip/ankle mobility lowers cortisol to protect all ${leanMassStr} in your 350 kcal deficit while flushing residual soreness after ${todaySessionDesc}.`,
          reasoning: [
            {
              title: 'Cortisol & Lean Mass Protection',
              desc: `Under poor sleep (<65), heavy barbell loading spikes cortisol and catabolic breakdown in a caloric deficit. Zone 2 locomotion oxidizes pure fat without taxing your sympathetic nervous system.`
            },
            {
              title: 'Achilles & Posterior Chain Flush',
              desc: `Promotes synovial fluid circulation and gentle blood flow to calves, Achilles tendons, and hamstrings following ${todaySessionDesc}.`
            },
            {
              title: 'Autonomic Parasympathetic Reset',
              desc: `Keeps heart rate strictly under 110 bpm so your Body Battery rebounds for a heavy compound session the following day.`
            },
            {
              title: 'Deficit Runway Alignment',
              desc: `Adds ~140 kcal of clean NEAT expenditure while keeping hunger hormones (ghrelin) suppressed at ${scaleWtStr} (${bfPctStr} BF → 15.0% goal).`
            }
          ],
          blueprint: [
            { name: 'Zone 2 Brisk Walk / Incline Treadmill', prescription: '20 min @ 100–112 bpm', cue: 'Nasal breathing only, relaxed shoulders, smooth heel-to-toe cadence.' },
            { name: 'Eccentric Calf & Achilles Wall Stretch', prescription: '2 × 45s/side (30s rest)', cue: 'Bent-knee soleus + straight-knee gastrocnemius decompression.' },
            { name: '90/90 Hip & Hamstring Flossing', prescription: '2 × 10 reps/side', cue: 'Restore posterior hip capsule glide and lumbar freedom.' },
            { name: 'Deadbug Isometric Core Reset', prescription: '3 × 30s hold', cue: 'Press lower back flat into floor, slow diaphragmatic exhales.' }
          ],
          alternative: (upperFatigued || sysLoad.needsSystemicRecovery)
            ? {
                presetKey: 'option_c',
                title: 'Option C: Extended 30-Min Zone 2 Walk & Core Stability',
                desc: 'If you feel better than expected, add 10 minutes of Zone 2 walking and gentle hip/thoracic mobility while letting systemic fatigue and upper push/pull finish remodeling.'
              }
            : (eq.hasKb
                ? {
                    presetKey: 'option_kb',
                    title: 'Option KB: Light Kettlebell Technique (2 Sets Only)',
                    desc: 'If you wake up feeling better than expected, perform 2 light sets of KB Strict Press & Rows at 3–4 RIR.'
                  }
                : (eq.hasBarbell
                    ? {
                        presetKey: 'option_a',
                        title: 'Option A: Light Barbell Technique (2 Sets Only)',
                        desc: 'If you wake up feeling better than expected, perform 2 light sets of Barbell Press & Rows at 3–4 RIR.'
                      }
                    : {
                        presetKey: 'option_c',
                        title: 'Option C: Extended 30-Min Zone 2 Walk & Core Stability',
                        desc: 'If you feel better than expected, add 10 minutes of Zone 2 walking and controlled bodyweight core work.'
                      }))
        };
      }

      // SYSTEMIC OVERREACH / ACWR / HRV DELOAD OVERRIDE (Applies to both Good & Moderate sleep)
      if (sysLoad.needsSystemicRecovery) {
        const reasonSummary = escapeHtml(sysLoad.reasons.join(' • ') || 'Cumulative load & autonomic stress elevated');
        const sleepLabel = scen === 'moderate'
          ? `moderate sleep (65–79, est. Morning Battery ${estModBattery})`
          : `good sleep (80+, est. Morning Battery ${estGoodBattery})`;
        return {
          presetKey: 'option_c',
          title: 'Option C: Zone 2 Recovery Walk & Parasympathetic Reset (Systemic Deload)',
          subtitle: 'ACWR / HRV Systemic Deload — Zero Circuits, HIIT or Heavy Lifting',
          durationMin: 30,
          calories: 185,
          estMorningBattery: scen === 'moderate' ? estModBattery : estGoodBattery,
          estReadiness: scen === 'moderate' ? estModReadiness : estGoodReadiness,
          fatigueImpact: '0h CNS Debt • Systemic Reset',
          equipment: 'Walking Shoes, Foam Roller & Resistance Band',
          badge: 'SYSTEMIC DELOAD • ACWR / HRV PROTECTED',
          summary: `Even with ${sleepLabel}, your 7-day systemic load guard is active (${reasonSummary}). Override circuits, skipping, and heavy loading tomorrow in favour of 25–30 min Zone 2 walking (&lt;115 bpm) and gentle mobility so ACWR cools below 1.25 and HRV rebounds cleanly to Calm while protecting ${leanMassStr}.`,
          reasoning: [
            {
              title: 'Systemic Load & Overreaching Guard',
              desc: `Triggered by <strong>${reasonSummary}</strong>. Stacking another high-output circuit or barbell block tomorrow compounds sympathetic stress even after a single good night's sleep.`
            },
            {
              title: 'Parasympathetic HRV Rebound',
              desc: `Strict Zone 2 locomotion (100–115 bpm, nasal breathing) accelerates vagal recovery and clears residual stress after ${todaySessionDesc} without adding CNS debt.`
            },
            {
              title: 'Tendon, Joint & Lean Mass Protection',
              desc: `Gives Achilles, calves, shoulders, and nervous system a true 48h remodeling window while protein and whole foods anchor ${leanMassStr} at ${scaleWtStr} (${bfPctStr} BF).`
            },
            {
              title: 'Deficit Runway Alignment',
              desc: `Adds ~185 kcal of clean NEAT expenditure toward your ${fatToLoseStr} target without spiking cortisol or hunger hormones.`
            }
          ],
          blueprint: [
            { name: 'Zone 2 Brisk Recovery Walk', prescription: '25–30 min @ 100–115 bpm', cue: 'Nasal breathing cadence, relaxed shoulders, zero sprints or skipping.' },
            { name: 'Banded Thoracic & Shoulder Openers', prescription: '2 × 12 reps', cue: 'Smooth overhead sweep to decompress lats, pecs, and upper back.' },
            { name: '90/90 Hip & Achilles / Calf Flossing', prescription: '2 × 45s/side', cue: 'Gentle lower-body tendon decompression after recent cardio/skipping volume.' },
            { name: 'Deadbug Isometric Core Reset', prescription: '3 × 30s hold', cue: 'Lumbar flat to floor, slow 4-second exhales to down-regulate heart rate.' }
          ],
          alternative: {
            presetKey: 'option_c',
            title: 'Option C: Extended 40-Min Easy Walk & Mobility Only',
            desc: 'Hold off on circuits, skipping, or heavy barbell/KB sessions until ACWR cools and HRV Watch returns to Calm.'
          }
        };
      }

      // SCENARIO 2: MODERATE SLEEP (65–79)
      if (scen === 'moderate') {
        if (bothChainsFatigued || didKbFlowToday || highDailyLoad) {
          return {
            presetKey: 'option_c',
            title: 'Option C: 30-Min Zone 2 Recovery Walk & Joint Restoration',
            subtitle: '48h Full-Body Deload, Glycogen Repletion & Cortisol Control (Upper & Lower Spared)',
            durationMin: 30,
            calories: 190,
            estMorningBattery: estModBattery,
            estReadiness: estModReadiness,
            fatigueImpact: '0h CNS Debt',
            equipment: 'Walking Shoes, Foam Roller & Resistance Band',
            badge: 'MODERATE SLEEP (65–79) • RECOVERY PRIORITY',
            summary: `With moderate sleep (Score 65–79, Morning Battery ${estModBattery}, Readiness ${estModReadiness}) after ${todaySessionDesc}, prioritize Zone 2 locomotion and joint restoration rather than stacking overhead pressing, heavy rows, or hinge volume on fatigued tissue.`,
            reasoning: [
              {
                title: '48h Multi-Chain Recovery Window',
                desc: `Following ${todaySessionDesc}, upper/lower musculature and systemic glycogen stores benefit from parasympathetic blood flow instead of back-to-back mechanical tension.`
              },
              {
                title: 'Zero Spinal & Shoulder Joint Stress',
                desc: `Eliminates overhead pressing and heavy pulling under moderate readiness (${estModReadiness}) so shoulders, grip, and posterior chain rebound cleanly.`
              },
              {
                title: 'Parasympathetic Heart Rate Cap',
                desc: `Sustains 102–115 bpm aerobic output to restore HRV and Body Battery without spiking cortisol.`
              },
              {
                title: 'Deficit Runway Alignment',
                desc: `Adds ~190 kcal of clean NEAT expenditure at ${scaleWtStr} (${bfPctStr} BF) to keep fat loss moving while safeguarding ${leanMassStr}.`
              }
            ],
            blueprint: [
              { name: 'Zone 2 Brisk Recovery Walk', prescription: '25 min @ 102–115 bpm', cue: 'Nasal breathing cadence, relaxed arm swing, outdoors or slight incline.' },
              { name: 'Banded Thoracic & Shoulder Openers', prescription: '2 × 12 reps', cue: 'Smooth overhead sweep without impingement; loosen lats and pec minor.' },
              { name: '90/90 Hip Capsule & Hamstring Flossing', prescription: '2 × 10 reps/side', cue: 'Slow controlled hip transitions with tall spine.' },
              { name: 'Deadbug Isometric Core Reset', prescription: '3 × 35s hold', cue: 'Lumbar flat to floor, slow 4-second exhales.' }
            ],
            alternative: eq.hasKb
              ? {
                  presetKey: 'option_kb',
                  title: `Option KB: Light Lower-Body & Core Technique (No Overhead Press / Rows)`,
                  desc: `If waking up well recovered, perform 2–3 crisp sets of ${kbW} Goblet Squat and Suitcase Carry with zero overhead pressing or heavy rows.`
                }
              : (eq.hasBarbell
                  ? {
                      presetKey: 'option_a',
                      title: 'Option A: Light Lower-Body Barbell & Core (No Pressing / Rows)',
                      desc: 'If waking up well recovered, perform 2–3 crisp sets of light Barbell Squat and Deadbug Core with zero pressing or heavy rows.'
                    }
                  : {
                      presetKey: 'option_c',
                      title: 'Option C: Extended 35-Min Zone 2 Walk & Core',
                      desc: 'If waking up well recovered, add 10 minutes of brisk Zone 2 walking and gentle hip mobility.'
                    })
          };
        }

        if (upperFatigued && !lowerFatigued) {
          if (eq.hasKb && (!eq.hasBarbell || tomorrowGear === 'kb_heavy')) {
            return {
              presetKey: 'option_kb',
              title: 'Option KB: 28-Min Lower-Body & Core Kettlebell Focus (Upper Spared)',
              subtitle: 'Goblet Squats, Controlled RDLs, Reverse Lunges & Core Bracing (Zero Pressing/Rows)',
              durationMin: 28,
              calories: 270,
              estMorningBattery: estModBattery,
              estReadiness: estModReadiness,
              fatigueImpact: 'Upper Spared • Moderate CNS',
              equipment: `Single Heavy Kettlebell (${kbW})`,
              badge: 'MODERATE SLEEP (65–79) • UPPER SPARED',
              summary: `Assuming moderate sleep (Score 65–79, Morning Battery ${estModBattery}, Readiness ${estModReadiness}) and upper-body fatigue from ${todaySessionDesc}, tomorrow shifts all ${kbW} tension into fresh lower-body and core patterns with zero pressing or rowing.`,
              reasoning: [
                {
                  title: 'Upper Push/Pull Protection',
                  desc: `Chest, deltoids, triceps, and lats are actively remodeling after ${todaySessionDesc}; all overhead pressing and rowing is omitted tomorrow.`
                },
                {
                  title: 'Fresh Lower-Body Stimulus',
                  desc: `Quads, glutes, and hamstrings have clear recovery bandwidth for controlled ${kbW} Goblet Squats, RDLs, and Reverse Lunges to protect ${leanMassStr}.`
                },
                {
                  title: 'Controlled Heart Rate Zone',
                  desc: `75-second rest intervals hold heart rate in the 110–125 bpm strength range without adding systemic glycolytic stress.`
                },
                {
                  title: 'Deficit Runway Alignment',
                  desc: `Burns ~270 active kcal at ${scaleWtStr} (${bfPctStr} BF) while maintaining anabolic signaling.`
                }
              ],
              blueprint: [
                { name: 'KB Goblet Squat (Tempo 3-1-1)', prescription: `3 × 10 @ ${kbW} (75s rest)`, cue: 'Elbows tucked, 1s pause in hole, drive evenly through midfoot.' },
                { name: 'KB Controlled Romanian Deadlift', prescription: `3 × 10 @ ${kbW} (75s rest)`, cue: '3-second eccentric hinge, lats packed, snap hips to lockout.' },
                { name: 'KB Goblet Reverse Lunge', prescription: `3 × 8/side @ ${kbW} (60s rest)`, cue: 'Vertical shin on front leg, controlled knee kiss, tall torso.' },
                { name: 'Weighted Glute Bridge', prescription: `3 × 12 @ ${kbW} (60s rest)`, cue: '1s glute squeeze at top without lumbar hyperextension.' },
                { name: 'Deadbug Isometric Core Reset', prescription: '3 × 35s hold (45s rest)', cue: 'Press lower back flat into floor; zero neck tension.' }
              ],
              alternative: {
                presetKey: 'option_c',
                title: 'Option C: 20-Min Zone 2 Walk & Mobility',
                desc: 'If legs feel heavy during warm-up, swap to a relaxed 20-min outdoor walk.'
              }
            };
          }
          if (eq.hasBarbell) {
            return {
              presetKey: 'option_a',
              title: 'Option A: 30-Min Controlled Lower-Body Barbell & Core (Upper Spared)',
              subtitle: 'Controlled Back Squat, RDL, Hip Thrust & Core (Zero Pressing/Rows)',
              durationMin: 30,
              calories: 275,
              estMorningBattery: estModBattery,
              estReadiness: estModReadiness,
              fatigueImpact: 'Upper Spared • Moderate CNS',
              equipment: bbEquipLabel,
              badge: 'MODERATE SLEEP (65–79) • UPPER SPARED',
              summary: `Assuming moderate sleep (Score 65–79, Morning Battery ${estModBattery}, Readiness ${estModReadiness}) and upper-body fatigue from ${todaySessionDesc}, tomorrow shifts controlled barbell tension into fresh lower-body and core patterns with zero pressing or rowing.`,
              reasoning: [
                {
                  title: 'Upper Push/Pull Protection',
                  desc: `Chest, deltoids, triceps, and lats are actively remodeling after ${todaySessionDesc}; all pressing and rowing is omitted tomorrow.`
                },
                {
                  title: 'Fresh Lower-Body Stimulus',
                  desc: `Quads, glutes, and hamstrings have clear recovery bandwidth for controlled Barbell Squats (${fmtLoad(rxSquat.weight)}) and RDLs (${fmtLoad(rxRdl.weight)}) to protect ${leanMassStr}.`
                },
                {
                  title: 'Controlled Heart Rate Zone',
                  desc: `90-second rest intervals keep heart rate controlled without adding systemic glycolytic stress.`
                },
                {
                  title: 'Deficit Runway Alignment',
                  desc: `Burns ~275 active kcal at ${scaleWtStr} (${bfPctStr} BF) while maintaining anabolic signaling.`
                }
              ],
              blueprint: [
                { name: 'Barbell Back Squat', prescription: `3 × ${rxSquat.reps} @ ${fmtLoad(rxSquat.weight)} (90s rest)`, cue: 'Brace core tight, crisp reps leaving 2–3 reps in reserve.' },
                { name: 'Barbell Romanian Deadlift (Controlled)', prescription: `3 × ${rxRdl.reps} @ ${fmtLoad(rxRdl.weight)} (90s rest)`, cue: '3-second eccentric hinge, lats packed, snap hips to lockout.' },
                { name: 'Barbell Hip Thrust', prescription: '3 × 10 (75s rest)', cue: '1s glute squeeze at top without lumbar hyperextension.' },
                { name: 'Deadbug Isometric Core Reset', prescription: '3 × 35s hold (45s rest)', cue: 'Press lower back flat into floor; zero neck tension.' }
              ],
              alternative: {
                presetKey: 'option_c',
                title: 'Option C: 20-Min Zone 2 Walk & Mobility',
                desc: 'If legs feel heavy during warm-up, swap to a relaxed 20-min outdoor walk.'
              }
            };
          }
          if (eq.hasDb) {
            return {
              presetKey: 'option_b',
              title: 'Option B: 28-Min Dumbbell Lower-Body & Core (Upper Spared)',
              subtitle: 'Controlled DB Squats, RDLs, Reverse Lunges & Core Bracing',
              durationMin: 28,
              calories: 255,
              estMorningBattery: estModBattery,
              estReadiness: estModReadiness,
              fatigueImpact: 'Upper Spared • Moderate CNS',
              equipment: `Dumbbells (${dbW})`,
              badge: 'MODERATE SLEEP (65–79) • UPPER SPARED',
              summary: `Assuming moderate sleep (Score 65–79, Morning Battery ${estModBattery}, Readiness ${estModReadiness}) and upper-body fatigue from ${todaySessionDesc}, tomorrow uses ${dbW} dumbbells for controlled lower-body and core work with zero pressing or rowing.`,
              reasoning: [
                { title: 'Upper Push/Pull Protection', desc: `Chest, shoulders, triceps, and lats recover while lower patterns carry controlled work.` },
                { title: 'Fresh Lower-Body Stimulus', desc: `DB Squats and RDLs preserve ${leanMassStr} with low spinal compression.` },
                { title: 'Controlled Heart Rate Zone', desc: `60–75s rest keeps HR controlled under moderate readiness.` },
                { title: 'Deficit Runway Alignment', desc: `Burns ~255 active kcal at ${scaleWtStr} (${bfPctStr} BF).` }
              ],
              blueprint: [
                { name: 'Dumbbell Romanian Deadlift', prescription: `3 × 10 @ ${dbW} (75s rest)`, cue: 'Hinge hips back, flat spine, squeeze glutes at top.' },
                { name: 'Dumbbell Split Squat', prescription: `3 × 8/side @ ${dbW} (60s rest)`, cue: 'Controlled descent, drive evenly through front midfoot.' },
                { name: 'Dumbbell Glute Bridge', prescription: `3 × 12 @ ${dbW} (60s rest)`, cue: '1s peak glute pause without lumbar arch.' },
                { name: 'Deadbug Isometric Core Reset', prescription: '3 × 35s hold (45s rest)', cue: 'Press lower back flat into floor.' }
              ],
              alternative: {
                presetKey: 'option_c',
                title: 'Option C: 20-Min Zone 2 Walk & Mobility',
                desc: 'If legs feel heavy during warm-up, swap to a relaxed 20-min outdoor walk.'
              }
            };
          }
          return {
            presetKey: 'option_c',
            title: 'Option C: 25-Min Bodyweight Lower & Core (Upper Spared)',
            subtitle: 'Split Squats, Glute Bridges, Deadbugs & Zone 2 Walk',
            durationMin: 25,
            calories: 175,
            estMorningBattery: estModBattery,
            estReadiness: estModReadiness,
            fatigueImpact: 'Upper Spared • Low CNS',
            equipment: 'Bodyweight',
            badge: 'MODERATE SLEEP (65–79) • UPPER SPARED',
            summary: `Assuming moderate sleep (Score 65–79, Morning Battery ${estModBattery}, Readiness ${estModReadiness}) and upper-body fatigue from ${todaySessionDesc}, tomorrow stays bodyweight-only on lower-body stability and core while upper body recovers.`,
            reasoning: [
              { title: 'Upper Push/Pull Protection', desc: `Spares chest, shoulders, and back while lower muscles get gentle blood flow.` },
              { title: 'Low Joint & CNS Stress', desc: `Bodyweight tempo work reinforces stability without heavy fatigue.` },
              { title: 'Controlled Heart Rate Zone', desc: `Keeps HR strictly aerobic under moderate readiness.` },
              { title: 'Deficit Runway Alignment', desc: `Adds ~175 kcal clean expenditure at ${scaleWtStr} (${bfPctStr} BF).` }
            ],
            blueprint: [
              { name: 'Bodyweight Reverse Lunge (Tempo 3-1-1)', prescription: '3 × 10/side (45s rest)', cue: 'Tall torso, gentle back knee touch.' },
              { name: 'Glute Bridge Hold', prescription: '3 × 40s hold (45s rest)', cue: 'Drive through heels, squeeze glutes tight.' },
              { name: 'Deadbug Isometric Core Reset', prescription: '3 × 35s hold (45s rest)', cue: 'Lumbar flat to floor, steady exhales.' },
              { name: 'Zone 2 Brisk Walk', prescription: '15 min @ 102–115 bpm', cue: 'Nasal breathing cadence, smooth stride.' }
            ],
            alternative: {
              presetKey: 'option_c',
              title: 'Option C: Easy 20-Min Walk Only',
              desc: 'If legs feel flat on warm-up, keep it strictly to an easy walk.'
            }
          };
        }

        if (eq.hasKb && (!eq.hasBarbell || tomorrowGear === 'kb_heavy')) {
          return {
            presetKey: 'option_kb',
            previewMode: 'upper_push_pull',
            previewKbSubMode: 'grinds',
            previewExerciseIds: ['kb_clean_and_strict_press', 'pushups_renegade', 'kb_gorilla_row', 'narrow_pushups', 'kb_suitcase_carry'],
            title: 'Option KB: 28-Min Controlled Upper-Biased Kettlebell Grinds',
            subtitle: 'Strict Press, Tempo Push-Ups, Gorilla Rows & Suitcase Carry (No Ballistic Hinging)',
            durationMin: 28,
            calories: 280,
            estMorningBattery: estModBattery,
            estReadiness: estModReadiness,
            fatigueImpact: 'Moderate CNS',
            equipment: `Single Heavy Kettlebell (${kbW})`,
            badge: 'MODERATE SLEEP FORECAST (65–79)',
            summary: `Assuming moderate sleep (Score 65–79, Morning Battery ${estModBattery}, Readiness ${estModReadiness}), skip heavy spinal barbell loading and ballistic swings. Focus on controlled ${kbW} Kettlebell Upper Push/Pull grinds (Strict Press, Tempo Push-Ups, Rows) alongside your recovery after ${todaySessionDesc}.`,
            reasoning: [
              {
                title: 'Kinetic Chain Rotation (Upper Push/Pull Focus)',
                desc: `Accounting for ${todaySessionDesc}${didSkipAndSwings || fatigued.hinge ? ', which taxed your calves, Achilles, and posterior chain,' : ','} tomorrow's controlled ${kbW} KB grinds target your chest, shoulders, lats, and core stability.`
              },
              {
                title: 'Zero Spinal Axial Compression',
                desc: `With moderate readiness (${estModReadiness}), unilateral kettlebell pressing and rowing stimulate high motor-unit recruitment to protect ${leanMassStr} without heavy barbell CNS drain.`
              },
              {
                title: 'Controlled Heart Rate Zone',
                desc: `75-second rest intervals keep HR in the 110–128 bpm hypertrophy/strength zone rather than adding glycolytic fatigue.`
              },
              {
                title: 'Deficit Runway Alignment',
                desc: `Burns ~280 active kcal to widen your nutrition runway at ${scaleWtStr} (${bfPctStr} BF) while preserving upper-body muscle fullness.`
              }
            ],
            blueprint: [
              { name: 'KB Single-Arm Strict Overhead Press', prescription: `4 × 6/side @ ${kbW} (75s rest)`, cue: 'Brace core and glutes tight; press vertically with zero leg drive.' },
              { name: 'Floor Push-ups (Tempo 3-0-1)', prescription: '4 × 15 @ Bodyweight (60s rest)', cue: '3-second eccentric lowering, full chest stretch, explosive concentric lockout.' },
              { name: 'KB Gorilla / Single-Arm Row', prescription: `4 × 10/side @ ${kbW} (75s rest)`, cue: 'Hinge lightly, pull bell to hip pocket, 1s lat squeeze at top.' },
              { name: 'Narrow / Close-Grip Push-Ups', prescription: '3 × 12 @ Bodyweight (60s rest)', cue: 'Elbows tucked tight to ribs, rigid plank line, tricep & inner-chest drive.' },
              { name: 'KB Suitcase Anti-Rotation Carry', prescription: `3 × 45s/side @ ${kbW} (60s rest)`, cue: 'Walk tall, ribs stacked over pelvis, resist lateral tilt.' }
            ],
            alternative: {
              presetKey: 'option_c',
              title: 'Option C: 20-Min Zone 2 Walk & Mobility',
              desc: 'If calves or hamstrings feel stiff on warm-up, pivot to an easy 20-min outdoor walk.'
            }
          };
        }
        if (eq.hasBarbell) {
          return {
            presetKey: 'option_a',
            previewMode: 'upper_push_pull',
            title: 'Option A: 30-Min Controlled Upper-Biased Barbell Strength (Moderate Sleep)',
            subtitle: `${eq.hasBench ? 'Flat Bench' : (eq.hasLandmine ? 'Landmine Press' : 'Overhead Press')}, Pendlay Rows, Overhead Z-Press & Core (2–3 RIR)`,
            durationMin: 30,
            calories: 270,
            estMorningBattery: estModBattery,
            estReadiness: estModReadiness,
            fatigueImpact: 'Moderate CNS • Capped Volume',
            equipment: bbEquipLabel,
            badge: 'MODERATE SLEEP FORECAST (65–79)',
            summary: `Assuming moderate sleep (Score 65–79, Morning Battery ${estModBattery}, Readiness ${estModReadiness}), keep barbell volume controlled at 3 crisp sets (2–3 RIR) focused on upper-body pressing, rowing, and core stability after ${todaySessionDesc}.`,
            reasoning: [
              {
                title: 'Kinetic Chain Rotation (Upper Push/Pull Focus)',
                desc: `Accounting for ${todaySessionDesc}, tomorrow's controlled barbell pressing and rowing target chest, shoulders, lats, and trunk stability.`
              },
              {
                title: 'Autoregulated Volume Cap',
                desc: `Under moderate readiness (${estModReadiness}), capping main lifts at 3 sets preserves ${leanMassStr} without piling on systemic fatigue.`
              },
              {
                title: 'Controlled Heart Rate Zone',
                desc: `75–90s rest intervals hold HR in the strength zone rather than adding glycolytic stress.`
              },
              {
                title: 'Deficit Runway Alignment',
                desc: `Burns ~270 active kcal at ${scaleWtStr} (${bfPctStr} BF) while maintaining upper-body muscle fullness.`
              }
            ],
            blueprint: [
              { name: pressName, prescription: `3 × ${rxBench.reps} @ ${fmtLoad(rxBench.weight)} (90s rest)`, cue: pressCue },
              { name: 'Barbell Pendlay Row', prescription: `3 × ${rxRow.reps} @ ${fmtLoad(rxRow.weight)} (90s rest)`, cue: 'Dead-stop from floor each rep, brace core, strict torso.' },
              { name: 'Barbell Overhead / Z-Press', prescription: `3 × ${rxZPress.reps} @ ${fmtLoad(rxZPress.weight)} (75s rest)`, cue: 'Strict vertical press with ribs stacked over pelvis.' },
              { name: 'Floor Push-ups (Tempo 3-0-1)', prescription: '3 × 15 @ Bodyweight (60s rest)', cue: '3-second eccentric lowering; crisp lockout.' },
              { name: 'Deadbug Isometric Core Reset', prescription: '3 × 35s hold (45s rest)', cue: 'Lumbar flat to floor, slow diaphragmatic exhales.' }
            ],
            alternative: {
              presetKey: 'option_c',
              title: 'Option C: 20-Min Zone 2 Walk & Mobility',
              desc: 'If energy feels flat on warm-up, pivot to an easy 20-min outdoor walk.'
            }
          };
        }
        if (eq.hasDb) {
          return {
            presetKey: 'option_b',
            title: 'Option B: 28-Min Controlled Upper-Biased Dumbbell Strength',
            subtitle: 'Floor Press, Single-Arm Row, Tempo Push-Ups & Core',
            durationMin: 28,
            calories: 255,
            estMorningBattery: estModBattery,
            estReadiness: estModReadiness,
            fatigueImpact: 'Moderate CNS',
            equipment: `Dumbbells (${dbW})`,
            badge: 'MODERATE SLEEP FORECAST (65–79)',
            summary: `Assuming moderate sleep (Score 65–79, Morning Battery ${estModBattery}, Readiness ${estModReadiness}), use controlled ${dbW} dumbbell pressing, rowing, and tempo push-ups alongside your recovery after ${todaySessionDesc}.`,
            reasoning: [
              { title: 'Upper Push/Pull Focus', desc: `Targets chest, shoulders, lats, and trunk with low axial load.` },
              { title: 'Moderate Readiness Cap', desc: `Controlled 3-set dosing protects ${leanMassStr} without CNS overload.` },
              { title: 'Controlled Heart Rate Zone', desc: `60–75s rest keeps intensity aerobic-strength balanced.` },
              { title: 'Deficit Runway Alignment', desc: `Burns ~255 active kcal at ${scaleWtStr} (${bfPctStr} BF).` }
            ],
            blueprint: [
              { name: 'Dumbbell Chest Floor Press', prescription: `3 × 10 @ ${dbW} (75s rest)`, cue: 'Pause triceps softly on floor, press straight up.' },
              { name: 'Single-Arm Dumbbell Row', prescription: `3 × 10/side @ ${dbW} (75s rest)`, cue: 'Flat back, pull elbow toward hip pocket.' },
              { name: 'Floor Push-ups (Tempo 3-0-1)', prescription: '3 × 15 @ Bodyweight (60s rest)', cue: '3-second eccentric lowering; clean lockout.' },
              { name: 'Deadbug Isometric Core Reset', prescription: '3 × 35s hold (45s rest)', cue: 'Lumbar flat to floor, slow exhales.' }
            ],
            alternative: {
              presetKey: 'option_c',
              title: 'Option C: 20-Min Zone 2 Walk & Mobility',
              desc: 'If energy feels flat on warm-up, pivot to an easy 20-min outdoor walk.'
            }
          };
        }
        return {
          presetKey: 'option_b',
          title: 'Option B: 25-Min Bodyweight Upper Push & Core',
          subtitle: 'Tempo Push-Ups, Narrow Push-Ups, Plank Taps & Deadbugs',
          durationMin: 25,
          calories: 190,
          estMorningBattery: estModBattery,
          estReadiness: estModReadiness,
          fatigueImpact: 'Low CNS',
          equipment: 'Bodyweight',
          badge: 'MODERATE SLEEP FORECAST (65–79)',
          summary: `Assuming moderate sleep (Score 65–79, Morning Battery ${estModBattery}, Readiness ${estModReadiness}), focus on controlled bodyweight upper pushing and core bracing after ${todaySessionDesc}.`,
          reasoning: [
            { title: 'Upper & Trunk Focus', desc: `Maintains upper-body tension cleanly without external equipment.` },
            { title: 'Low Joint & CNS Stress', desc: `Tempo control builds density while managing fatigue.` },
            { title: 'Controlled Heart Rate Zone', desc: `60s rest holds HR steady under moderate readiness.` },
            { title: 'Deficit Runway Alignment', desc: `Adds ~190 kcal expenditure at ${scaleWtStr} (${bfPctStr} BF).` }
          ],
          blueprint: [
            { name: 'Floor Push-ups (Tempo 3-0-1)', prescription: '3 × 15 @ Bodyweight (60s rest)', cue: '3-second lowering, full scapular protraction at top.' },
            { name: 'Narrow / Diamond Push-ups', prescription: '3 × 10 @ Bodyweight (60s rest)', cue: 'Elbows tucked tight to ribs, rigid plank line.' },
            { name: 'Hollow Plank Shoulder Taps', prescription: '3 × 40s (45s rest)', cue: 'Zero hip sway, breathe smoothly through nose.' },
            { name: 'Deadbug Isometric Core Reset', prescription: '3 × 35s hold (45s rest)', cue: 'Press lower back flat into floor.' }
          ],
          alternative: {
            presetKey: 'option_c',
            title: 'Option C: 20-Min Zone 2 Walk & Mobility',
            desc: 'If energy feels flat on warm-up, swap to a relaxed outdoor walk.'
          }
        };
      }

      // SCENARIO 1: GOOD SLEEP (80+)
      const didGenericHiitToday = todayActsList.some(a => /\bhiit\b|circuit|crossfit|kettlebell|\bkb\b/i.test(`${a.name || ''} ${a.subTitle || a.sub_title || ''} ${a.user_notes || ''}`))
        || /\bhiit\b/i.test(garminTodayText);
      if (((bothChainsFatigued || didKbFlowToday) && highDailyLoad) || (extremeDailyLoad && (didGenericHiitToday || (lowerFatigued && todaySessionCount >= 2)))) {
        const recoveryReasonText = (bothChainsFatigued || didKbFlowToday)
          ? `${todaySessionDesc} combined upper push/pull and lower-body tension across a high ${todayCalories} kcal output`
          : `${todaySessionDesc} drove extreme cumulative strain (${todayCalories} kcal across ${Math.max(1, todaySessionCount)} sessions, including high-intensity conditioning)`;
        return {
          presetKey: 'option_c',
          title: 'Option C: Active Recovery Walk, Mobility & Optional Light Core',
          subtitle: '48h Upper/Lower Remodeling Window After High-Output Day',
          durationMin: 35,
          calories: 210,
          estMorningBattery: estGoodBattery,
          estReadiness: estGoodReadiness,
          fatigueImpact: '0h CNS Debt • 48h Supercompensation',
          equipment: 'Walking Shoes, Foam Roller & Resistance Band',
          badge: 'ASSUMING GOOD SLEEP (80+) • RECOVERY PROTECTED',
          summary: `Even with restorative sleep tonight (Sleep ~82+, Morning Battery ${estGoodBattery}, Readiness ${estGoodReadiness}), ${recoveryReasonText}. Tomorrow prioritizes a 24–48h remodeling day to protect ${leanMassStr} instead of stacking back-to-back heavy pressing or pulling.`,
          reasoning: [
            {
              title: 'Full-Body Tissue & CNS Remodeling',
              desc: (bothChainsFatigued || didKbFlowToday)
                ? `Because ${todaySessionDesc} loaded shoulders, lats, grip, and posterior chain together, stacking another heavy session inside 24h elevates cortisol without extra hypertrophy upside.`
                : `High-output multi-session training (${todayCalories} kcal) including HIIT/conditioning stresses systemic recovery and connective tissues, making heavy upper pressing/pulling counterproductive inside 24h.`
            },
            {
              title: 'High Daily Burn Cushion (${todayCalories} kcal)',
              desc: `Today's ${todayCalories} kcal expenditure created real glycogen and autonomic debt, tempering morning projection to ${estGoodBattery} Battery / ${estGoodReadiness} Readiness.`
            },
            {
              title: 'Lean Mass Retention in Deficit',
              desc: `Protecting recovery between hard bouts preserves myofibrillar protein synthesis across ${leanMassStr} at ${scaleWtStr} (${bfPctStr} BF).`
            },
            {
              title: 'Supercompensation Setup',
              desc: `A clean aerobic flush + thoracic/hip decompression tomorrow primes you for peak loads 48h after today's work.`
            }
          ],
          blueprint: [
            { name: 'Zone 2 Brisk Walk (Outdoors / Incline)', prescription: '30 min @ 105–118 bpm', cue: 'Nasal breathing cadence, tall posture, stimulate systemic blood flow.' },
            { name: 'Banded Shoulder Dislocates & Thoracic Openers', prescription: '2 × 12 reps', cue: 'Gentle end-range scapular glide; zero shoulder strain.' },
            { name: '90/90 Hip Switch & Ankle Dorsiflexion', prescription: '2 × 10/side', cue: 'Restore hip capsule internal/external rotation and calf compliance.' },
            { name: 'Deadbug / Bird-Dog Core Stability', prescription: '3 × 35s/drill', cue: 'Braced ribcage, zero lumbar arch, controlled breath.' }
          ],
          alternative: (!eq.hasKb && eq.hasBarbell)
            ? {
                presetKey: 'option_a',
                title: 'Optional Lower-Body Only (2–3 Sets Squat + Core)',
                desc: 'If soreness is zero tomorrow morning, do 2–3 crisp sets of Barbell Squats + Deadbug Core only — avoid overhead pressing and heavy rows.'
              }
            : {
                presetKey: (eq.hasKb && tomorrowGear === 'kb_heavy') ? 'option_kb' : 'option_a',
                title: 'Optional Lower-Body & Core Only (If Waking Up 85+)',
                desc: eq.hasKb
                  ? 'If soreness is zero tomorrow morning, do 2–3 crisp sets of Goblet Squats + Carries only — avoid overhead pressing and heavy rows.'
                  : 'If soreness is zero tomorrow morning, do 2–3 crisp sets of Bodyweight Split Squats + Deadbug Core only.'
              }
        };
      }

      if (eq.hasKb && (tomorrowGear === 'kb_heavy' || !eq.hasBarbell)) {
        if (bothChainsFatigued || didKbFlowToday) {
          return {
            presetKey: 'option_c',
            title: 'Option C: 30-Min Zone 2 Flush & Joint Mobility (48h KB Flow Recovery)',
            subtitle: 'Shoulder, Grip & Posterior Chain Supercompensation (No Back-to-Back Pressing/Rows)',
            durationMin: 30,
            calories: 195,
            estMorningBattery: estGoodBattery,
            estReadiness: estGoodReadiness,
            fatigueImpact: '0h CNS Debt • 48h Recovery',
            equipment: 'Walking Shoes, Foam Roller & Resistance Band',
            badge: 'ASSUMING GOOD SLEEP (80+) • 48H KB RECOVERY',
            summary: `Assuming good sleep tonight (Sleep ~82+, Morning Battery ${estGoodBattery}, Readiness ${estGoodReadiness}), ${todaySessionDesc} already taxed both upper push/pull and lower-body stabilizers. Tomorrow rotates to Zone 2 walking and mobility to let connective tissue and ${leanMassStr} supercompensate.`,
            reasoning: [
              {
                title: 'Full-Body KB Flow Recovery Window',
                desc: `Kettlebell flows integrate overhead holds, cleans, hinges, and squats simultaneously — all chains enter a 24–48h remodeling window.`
              },
              {
                title: 'Heart Rate & Parasympathetic Flush',
                desc: `Zone 2 aerobic work (105–118 bpm) clears metabolites without compounding grip or shoulder fatigue.`
              },
              {
                title: 'Projected Morning Readiness (${estGoodReadiness})',
                desc: `With restorative sleep tonight, Body Battery rebounds toward ${estGoodBattery} — bank that rebound rather than spending it prematurely.`
              },
              {
                title: 'Deficit Runway Alignment',
                desc: `Preserves ${leanMassStr} at ${scaleWtStr} (${bfPctStr} BF → 15.0% goal) with steady low-cortisol expenditure.`
              }
            ],
            blueprint: [
              { name: 'Zone 2 Brisk Walk', prescription: '25 min @ 105–118 bpm', cue: 'Smooth stride, relaxed grip and shoulders, nasal breathing.' },
              { name: 'Banded Shoulder & T-Spine Openers', prescription: '2 × 12 reps', cue: 'Decompress overhead capsule and upper back.' },
              { name: '90/90 Hip & Hamstring Flossing', prescription: '2 × 10/side', cue: 'Smooth posterior chain tissue glide.' },
              { name: 'Deadbug Isometric Core Reset', prescription: '3 × 35s hold', cue: 'Flatten lower back, slow exhalations.' }
            ],
            alternative: {
              presetKey: 'option_kb',
              title: 'Optional Light Lower & Carry (If Feeling 100% Fresh)',
              desc: `If zero soreness remains tomorrow, limit lifting to 2–3 light sets of ${kbW} Goblet Squat and Suitcase Carry (no pressing or rowing).`
            }
          };
        }

        if (upperFatigued && !lowerFatigued) {
          return {
            presetKey: 'option_kb',
            previewMode: 'lower_hinge',
            previewKbSubMode: 'grinds',
            previewExerciseIds: ['kb_front_rack_squat', 'kb_heavy_rdl', 'kb_bulgarian_split_squat', 'glute_bridge_hold', 'kb_suitcase_carry'],
            title: 'Option KB: Heavy Kettlebell Lower-Body & Core (Upper Push/Pull Spared)',
            subtitle: 'Front-Rack Squats, Heavy RDLs, Reverse Lunges & Anti-Rotation Core',
            durationMin: 36,
            calories: 320,
            estMorningBattery: estGoodBattery,
            estReadiness: estGoodReadiness,
            fatigueImpact: 'Upper Spared • Lower Prime',
            equipment: `Single Heavy Kettlebell (${kbW})`,
            badge: 'ASSUMING GOOD SLEEP (80+) • LOWER KB FOCUS',
            summary: `Assuming a restorative night's sleep (Sleep ~82+, Morning Battery ${estGoodBattery}, Readiness ${estGoodReadiness}), ${todaySessionDesc} loaded your upper body while leaving your lower kinetic chain fresh. Tomorrow prioritizes ${kbW} Squats, Heavy RDLs, and Lunges while sparing overhead pressing and rows.`,
            reasoning: [
              {
                title: 'Kinetic Chain Rotation (Lower Priority)',
                desc: `Upper push/pull patterns from ${todaySessionDesc} get a full 48h recovery window while fresh quads, glutes, and hamstrings take heavy unilateral load.`
              },
              {
                title: 'Heart Rate & Cardiovascular Load',
                desc: `Recent sessions averaged <strong>${latestAvgHr} bpm</strong>. 75s rest intervals keep this session in a controlled strength zone (~108–126 bpm).`
              },
              {
                title: 'Projected Morning Readiness (${estGoodReadiness})',
                desc: `With quality sleep tonight, Morning Body Battery projects to <strong>${estGoodBattery}</strong> and Readiness to <strong>${estGoodReadiness}</strong>.`
              },
              {
                title: 'Deficit Runway Alignment',
                desc: `At ${scaleWtStr} / ${bfPctStr} BF with ${fatToLoseStr} to reach 15% (${targetWtStr}), heavy lower-body tension preserves ${leanMassStr}.`
              }
            ],
            blueprint: [
              { name: 'KB Front-Rack / Goblet Squat', prescription: `${highDailyLoad ? 3 : 4} × 10 @ ${kbW} (75s)`, cue: 'Brace core hard, upright torso, drive out of the hole cleanly.' },
              { name: 'KB Heavy Romanian Deadlift (RDL)', prescription: `${highDailyLoad ? 3 : 4} × 10 @ ${kbW} (75s)`, cue: 'Push hips back, bell tight to shins, strong glute lockout.' },
              { name: 'KB Goblet Reverse Lunge', prescription: `3 × 8/side @ ${kbW} (60s)`, cue: 'Control the descent, drive through front heel.' },
              { name: 'Weighted Glute Bridge', prescription: `3 × 12 @ ${kbW} (60s)`, cue: 'Full hip extension pause without lower-back arch.' },
              { name: 'KB Suitcase Carry / March', prescription: `3 × 45s/side @ ${kbW} (60s)`, cue: 'Tall posture, shoulders level, anti-lateral flexion brace.' }
            ],
            alternative: {
              presetKey: 'option_c',
              title: 'Option C: Incline Cadence Flush & Prehab',
              desc: 'If readiness or sleep drops below 70, swap to Zone 2 walking + prehab.'
            }
          };
        }

        const kbSetCount = highDailyLoad ? 3 : 4;
        return {
          presetKey: 'option_kb',
          previewMode: 'upper_push_pull',
          previewKbSubMode: 'grinds',
          previewExerciseIds: ['kb_clean_and_strict_press', 'pushups_renegade', 'kb_gorilla_row', 'kb_heavy_rdl', 'kb_suitcase_carry'],
          title: 'Option KB: Heavy Kettlebell Strength (Upper Push/Pull Priority)',
          subtitle: lowerFatigued ? 'Upper-Biased Press, Tempo Push-Ups, Row & Carry (Hinge Volume Reduced)' : 'Press, Push-Ups, Hinge, Row & Carry — Full-Body Tension',
          durationMin: 40,
          calories: 340,
          estMorningBattery: estGoodBattery,
          estReadiness: estGoodReadiness,
          fatigueImpact: lowerFatigued ? 'Low Posterior Load' : 'Moderate CNS',
          equipment: `Single Heavy Kettlebell (${kbW})`,
          badge: highDailyLoad ? 'ASSUMING GOOD SLEEP (80+) • CAPPED KB VOLUME' : 'ASSUMING GOOD SLEEP (80+) • HEAVY KB',
          summary: `Assuming a restorative night's sleep (Sleep ~82+, Morning Battery ${estGoodBattery}), your CNS will be fresh tomorrow. ${lowerFatigued ? `Because ${todaySessionDesc} loaded your lower/posterior kinetic chain while keeping Upper Push & Pull fresh,` : `With recovery clear after ${todaySessionDesc},`} tomorrow prioritizes heavy unilateral ${kbW} KB Pressing, Tempo Push-Ups, and Rows${highDailyLoad ? ' (capped at 3 working sets after today\'s high output)' : ''}.`,
          reasoning: [
            {
              title: 'Musculoskeletal Load Management',
              desc: lowerFatigued
                ? `Accounting for ${todaySessionDesc}, posterior chain fatigue is managed by biasing tomorrow toward strict press, tempo push-ups, and gorilla rows while reducing RDL volume.`
                : `Posterior chain is recovered. Heavy KB RDLs (${kbSetCount} × 10) plus unilateral press and row cover every major movement pattern without barbell spinal compression.`
            },
            {
              title: 'Heart Rate & Cardiovascular Load',
              desc: `Recent sessions averaged <strong>${latestAvgHr} bpm</strong>. 75s rest periods keep this session in a strength zone (~105–125 bpm) rather than a conditioning zone.`
            },
            {
              title: `Projected Morning Readiness (${estGoodReadiness})`,
              desc: `With 7.5–8h of restorative sleep tonight, Morning Body Battery projects to <strong>${estGoodBattery}</strong> and Readiness to <strong>${estGoodReadiness}</strong> — cleared for crisp sets at 1–2 RIR.`
            },
            {
              title: 'Deficit Runway Alignment',
              desc: `At ${scaleWtStr} / ${bfPctStr} BF with ${fatToLoseStr} to reach 15% (${targetWtStr}), heavy tension preserves ${leanMassStr} while in a 350 kcal deficit.`
            }
          ],
          blueprint: [
            { name: 'KB Single-Arm Clean & Strict Press', prescription: `${kbSetCount} × 6/side @ ${kbW} (75s)`, cue: 'Clean to rack, strict press, no leg drive; brace and squeeze glutes.' },
            { name: 'Floor Push-ups (Tempo 3-0-1)', prescription: `${kbSetCount} × 15 @ Bodyweight (60s)`, cue: '3-second eccentric lowering, screw hands into floor, explosive chest & tricep drive.' },
            { name: 'KB Gorilla / Single-Arm Row', prescription: `${kbSetCount} × 10/side @ ${kbW} (75s)`, cue: 'Flat back, elbow to hip, 1s squeeze at top.' },
            { name: 'KB Romanian Deadlift (Controlled)', prescription: `${lowerFatigued ? 2 : kbSetCount} × 10 @ ${kbW} (75s)`, cue: 'Hips back, bell close to legs, 3s lowering, spare lower back.' },
            { name: 'KB Suitcase Carry / March', prescription: `3 × 45s/side @ ${kbW} (60s)`, cue: 'Tall posture, shoulders level, resist the lean.' }
          ],
          alternative: {
            presetKey: 'option_c',
            title: 'Option C: Incline Cadence Flush & Prehab',
            desc: 'If readiness or sleep drops below 70, swap to Zone 2 walking + prehab.'
          }
        };
      }

      if (bothChainsFatigued || didKbFlowToday) {
        return {
          presetKey: 'option_c',
          title: 'Option C: Active Recovery & Synovial Restoration (48h Full-Body Recovery)',
          subtitle: 'Upper & Lower Kinetic Chain Deload After Full-Body Load',
          durationMin: 30,
          calories: 195,
          estMorningBattery: estGoodBattery,
          estReadiness: estGoodReadiness,
          fatigueImpact: '0h CNS Debt • 48h Recovery',
          equipment: 'Walking Shoes, Foam Roller & Resistance Band',
          badge: 'ASSUMING GOOD SLEEP (80+) • 48H RECOVERY',
          summary: `Assuming good sleep tonight (Sleep ~82+, Morning Battery ${estGoodBattery}, Readiness ${estGoodReadiness}), ${todaySessionDesc} challenged both upper and lower movement patterns. A Zone 2 walk + mobility flush tomorrow prevents stacking fatigue before your next heavy barbell day.`,
          reasoning: [
            {
              title: 'Multi-Chain Recovery Protection',
              desc: `Because ${todaySessionDesc} fatigued both upper push/pull and lower/posterior musculature, a 24–48h flush protects connective tissue recovery.`
            },
            {
              title: 'Zero Cortisol Spike in Deficit',
              desc: `Low-intensity Zone 2 movement maintains expenditure without driving catabolic fatigue on ${leanMassStr}.`
            },
            {
              title: 'Projected Morning Readiness (${estGoodReadiness})',
              desc: `Restorative sleep raises Battery toward ${estGoodBattery}, positioning you at peak readiness the day after.`
            },
            {
              title: 'Deficit Runway Alignment',
              desc: `Maintains momentum toward 15.0% body fat (${targetWtStr}) at ${scaleWtStr} (${bfPctStr} BF).`
            }
          ],
          blueprint: [
            { name: 'Zone 2 Brisk Walk', prescription: '25 min @ 105–118 bpm', cue: 'Nasal breathing, relaxed arm swing, outdoors or slight incline.' },
            { name: 'Banded Shoulder & Thoracic Openers', prescription: '2 × 12 reps', cue: 'Smooth scapular glide and thoracic extension.' },
            { name: '90/90 Hip & Hamstring Flossing', prescription: '2 × 10/side', cue: 'Unlock hip rotators and posterior chain.' },
            { name: 'Deadbug Isometric Core Reset', prescription: '3 × 35s hold', cue: 'Press lumbar into floor, slow diaphragmatic breaths.' }
          ],
          alternative: {
            presetKey: 'option_a',
            title: 'Optional Lower-Body Only (2–3 Sets Squat + Carry)',
            desc: 'If zero upper/lower soreness remains tomorrow, keep barbell work strictly to lower-body squats and carries.'
          }
        };
      }

      if (upperFatigued && !lowerFatigued) {
        return {
          presetKey: 'option_a',
          previewMode: 'lower_hinge',
          title: 'Option A: Lower-Body Barbell Strength & Core (Upper Push/Pull Spared)',
          subtitle: 'Heavy Back Squat, Controlled RDL & Core Bracing (No Bench / Rows / Overhead Press)',
          durationMin: 38,
          calories: 325,
          estMorningBattery: estGoodBattery,
          estReadiness: estGoodReadiness,
          fatigueImpact: 'Lower Prime • Upper Spared',
          equipment: bbEquipLabel,
          badge: 'ASSUMING GOOD SLEEP (80+) • LOWER PRIORITY',
          summary: `Assuming a restorative night's sleep (Sleep ~82+, Morning Battery ${estGoodBattery}, Readiness ${estGoodReadiness}), ${todaySessionDesc} fatigued your Upper Push & Pull musculature while leaving your lower body fresh. Tomorrow focuses on heavy Squat, RDL, and Core while completely sparing Bench, Rows, and Z-Press.`,
          reasoning: [
            {
              title: '100% Upper Push/Pull Recovery Protection',
              desc: `Chest, shoulders, triceps, and lats from ${todaySessionDesc} stay unloaded tomorrow for full 48h remodeling while quads, glutes, and hamstrings carry peak barbell tension.`
            },
            {
              title: 'Fresh Lower Kinetic Chain Stimulus',
              desc: `Barbell Back Squat (${fmtLoad(rxSquat.weight)}) and RDL (${fmtLoad(rxRdl.weight)}) deliver high mechanical tension to anchor ${leanMassStr}.`
            },
            {
              title: `Projected Morning Readiness (${estGoodReadiness})`,
              desc: `Morning Body Battery rebounds toward <strong>${estGoodBattery}</strong> with Readiness <strong>${estGoodReadiness}</strong> — ready for lower-body compound loading.`
            },
            {
              title: 'Deficit Runway Alignment',
              desc: `Protects ${leanMassStr} in your 350 kcal deficit at ${scaleWtStr} (${bfPctStr} BF → ${targetWtStr}).`
            }
          ],
          blueprint: [
            { name: 'Barbell Back Squat', prescription: `${highDailyLoad ? 3 : 4} × ${rxSquat.reps} @ ${fmtLoad(rxSquat.weight)} (120s rest)`, cue: 'Brace core tight, chest proud, drive hard through midfoot.' },
            { name: 'Barbell Romanian Deadlift (RDL)', prescription: `${highDailyLoad ? 3 : 4} × ${rxRdl.reps} @ ${fmtLoad(rxRdl.weight)} (90s rest)`, cue: 'Push hips back, bar close to legs, crisp glute lockout.' },
            { name: (eq.hasKb || eq.hasDb) ? 'Goblet / Barbell Split Squat' : 'Barbell Split Squat', prescription: '3 × 8/side (75s rest)', cue: 'Controlled eccentric, front knee tracks over midfoot.' },
            { name: 'Weighted Hip Thrust', prescription: '3 × 10 (75s rest)', cue: '1s peak glute squeeze at top, ribs down.' },
            { name: (eq.hasKb || eq.hasDb) ? 'Deadbug / Suitcase Carry' : 'Deadbug Isometric Core Reset', prescription: '3 × 45s (60s rest)', cue: 'Anti-extension and anti-lateral flexion trunk stability.' }
          ],
          alternative: {
            presetKey: 'option_c',
            title: 'Option C: Active Recovery & Synovial Restoration',
            desc: 'If readiness or sleep dips below 70, swap to 25-min Zone 2 walking & mobility.'
          }
        };
      }

      if (didSkipAndSwings) {
        return {
          presetKey: 'option_a',
          previewMode: 'upper_push_pull',
          title: 'Option A: Upper Push/Pull Priority + Compound Strength',
          subtitle: 'Heavy Bench Press, Pendlay Rows & Overhead Z-Press (Posterior Hinge Spared)',
          durationMin: 42,
          calories: 345,
          estMorningBattery: estGoodBattery,
          estReadiness: estGoodReadiness,
          fatigueImpact: 'Upper Prime • Hinge Spared',
          equipment: bbEquipLabel,
          badge: 'ASSUMING GOOD SLEEP (80+) • OPTIMAL PAIRING',
          summary: `Assuming a restorative night's sleep (Sleep ~82+, Morning Battery recharged to ${estGoodBattery}), your CNS will be fresh tomorrow. Because ${todaySessionDesc} loaded your calves, Achilles, and ballistic hip hinge while leaving your <strong>Upper Body Push & Pull 100% fresh</strong>, tomorrow is ideal for <strong>${pressName} (${fmtLoad(rxBench.weight)} × ${rxBench.reps}) & Pendlay Rows (${fmtLoad(rxRow.weight)} × ${rxRow.reps})</strong>, plus controlled squats or reduced RDL volume.`,
          reasoning: [
            {
              title: '100% Fresh Upper Push & Pull Kinetic Chains',
              desc: `Because ${todaySessionDesc} taxed the Achilles tendon complex, calves, and posterior chain, your <strong>Pectorals, Deltoids, Triceps, and Lats have minimal local fatigue</strong> and are primed for peak barbell loading.`
            },
            {
              title: 'Autoregulated Lower-Body Volume Adjustment',
              desc: `Since ballistic hinging already delivered potent posterior stimulus, tomorrow places <strong>${pressName} (${fmtLoad(rxBench.weight)})</strong> and <strong>Pendlay Rows (${fmtLoad(rxRow.weight)})</strong> first, keeps Back Squats controlled, and trims RDL volume to 2 controlled sets so hamstrings don't overreach.`
            },
            {
              title: 'Sleep & CNS Rebound Projection',
              desc: `Assuming 7.5–8h of quality sleep tonight (Sleep Score ~82+), your Body Battery will rebound from ${batteryPhrase} back to <strong>${estGoodBattery}</strong> with Readiness <strong>${estGoodReadiness}</strong> — optimal for high-threshold motor unit recruitment.`
            },
            {
              title: 'Lean Mass Anchor in Deficit',
              desc: `At <strong>${scaleWtStr} (${bfPctStr} BF)</strong> with <strong>${fatToLoseStr}</strong> to reach your 15.0% goal (${targetWtStr}), heavy upper-body compound tension anchors <strong>${leanMassStr}</strong>.`
            }
          ],
          blueprint: [
            { name: `${pressName} (Primary Push)`, prescription: `4 × ${rxBench.reps} @ ${fmtLoad(rxBench.weight)} (90s rest)`, cue: pressCue },
            { name: 'Barbell Pendlay Row (Primary Pull)', prescription: `4 × ${rxRow.reps} @ ${fmtLoad(rxRow.weight)} (90s rest)`, cue: 'Dead-stop from floor each rep, brace core to protect posterior chain.' },
            { name: 'Barbell Overhead / Z-Press', prescription: `3 × ${rxZPress.reps} @ ${fmtLoad(rxZPress.weight)} (75s rest)`, cue: 'Strict vertical deltoid & triceps press; zero lower-back arch.' },
            { name: 'Barbell Back Squat (Calf/Ankle Check)', prescription: `3 × ${rxSquat.reps} @ ${fmtLoad(rxSquat.weight)} (120s rest)`, cue: 'Perform 3 crisp sets if calves feel bouncy after plyometric work; stop at 2 RIR.' },
            { name: 'Barbell RDL (Reduced Hinge Volume)', prescription: `2 × ${rxRdl.reps} @ ${fmtLoad(rxRdl.weight)} (90s rest)`, cue: 'Capped at 2 sets since ballistic hinging already stimulated hamstrings.' }
          ],
          alternative: eq.hasKb
            ? {
                presetKey: 'option_kb',
                title: `Option KB: Heavy ${kbW} Kettlebell Upper Session`,
                desc: `If training away from the barbell rack tomorrow, tap Moderate or Change Gear for ${kbW} KB Strict Press & Rows.`
              }
            : {
                presetKey: 'option_c',
                title: 'Option C: 25-Min Zone 2 Walk & Mobility',
                desc: 'If readiness or sleep dips below 75, swap to Zone 2 walking & gentle upper/lower mobility.'
              }
        };
      }

      if (isLowerHeavy || lowerFatigued) {
        if (eq.hasBarbell && !eq.hasKb && !eq.hasDb) {
          const upperSetCount = highDailyLoad ? 3 : 4;
          return {
            presetKey: 'option_a',
            previewMode: 'upper_push_pull',
            title: 'Option A: Upper-Body Barbell Strength & Core (Lower Spared)',
            subtitle: `${eq.hasBench ? 'Flat Bench' : (eq.hasLandmine ? 'Landmine Press' : 'Overhead Press')}, Pendlay Rows, Overhead Z-Press & Core`,
            durationMin: 36,
            calories: 325,
            estMorningBattery: estGoodBattery,
            estReadiness: estGoodReadiness,
            fatigueImpact: 'Upper Prime • Lower Spared',
            equipment: bbEquipLabel,
            badge: 'ASSUMING GOOD SLEEP (80+) • AUTOREGULATED',
            summary: `Rotates mechanical stress away from lower prime movers fatigued after ${todaySessionDesc} into crisp upper-body barbell pressing, rowing, and core stability — built strictly from your active gear (${bbEquipLabel}).`,
            reasoning: [
              {
                title: 'Musculoskeletal & Biomechanical Shield',
                desc: `${completedToday ? 'Today delivered' : 'Recent training delivered'} peak mechanical tension to your lower body. These motor units require <strong>24–48 hours for myofibrillar remodeling</strong>. Option A rotates load cleanly into fresh upper push/pull barbell work.`
              },
              {
                title: 'Heart Rate & Cardiovascular Conditioning',
                desc: `Your recent workout telemetry logged controlled average HR (${latestAvgHr} bpm). Tomorrow's 75–90s strength rests preserve output while sparing lower-body tendons.`
              },
              {
                title: 'Projected Morning Recovery',
                desc: `Assuming Sleep Score <strong>80+</strong> and Morning Battery <strong>${estGoodBattery}</strong> (Readiness ${estGoodReadiness}), your autonomic nervous system is cleared for heavy upper-body tension tomorrow.`
              },
              {
                title: 'Deficit Runway Alignment',
                desc: `At <strong>${scaleWtStr}</strong> and <strong>${bfPctStr} body fat</strong>, you are <strong>${fatToLoseStr}</strong> away from 15.0% (${targetWtStr} target).`
              }
            ],
            blueprint: [
              { name: pressName, prescription: `${upperSetCount} × ${rxBench.reps} @ ${fmtLoad(rxBench.weight)} (90s rest)`, cue: pressCue },
              { name: 'Barbell Pendlay Row', prescription: `${upperSetCount} × ${rxRow.reps} @ ${fmtLoad(rxRow.weight)} (90s rest)`, cue: 'Dead-stop from floor each rep, brace core, strict horizontal torso.' },
              { name: 'Barbell Overhead / Z-Press', prescription: `3 × ${rxZPress.reps} @ ${fmtLoad(rxZPress.weight)} (75s rest)`, cue: 'Strict vertical deltoid & triceps press; zero lower-back arch.' },
              { name: 'Floor Push-ups (Tempo 3-0-1)', prescription: '3 × 15 @ Bodyweight (60s rest)', cue: '3-second lowering tempo, screw hands into floor.' },
              { name: 'Deadbug / Hollow Plank Core', prescription: '3 × 40s (45s rest)', cue: 'Ribs stacked over pelvis, steady diaphragmatic breathing.' }
            ],
            alternative: {
              presetKey: 'option_c',
              title: 'Option C: Incline Cadence Flush & Prehab',
              desc: 'If morning readiness or sleep drops below 75, pivot to Zone 2 walking & mobility (0h CNS debt).'
            }
          };
        }
        if (eq.hasKb || eq.hasDb || eq.hasSlamball || eq.hasSpeedrope) {
          const bEquipParts = [];
          if (eq.hasBarbell) bEquipParts.push(bbEquipLabel);
          if (eq.hasKb) bEquipParts.push(`Kettlebell (${kbW})`);
          if (eq.hasDb) bEquipParts.push(`Dumbbells (${dbW})`);
          if (eq.hasSlamball) bEquipParts.push(`Slam Ball (${sbW})`);
          if (eq.hasSpeedrope) bEquipParts.push('Speed Rope');
          const bEquipLabel = bEquipParts.join(', ');
          const bBp = [];
          if (eq.hasDb) {
            bBp.push({ name: 'Dumbbell Chest Floor Press', prescription: `4 × 10 @ ${dbW} (75s rest)`, cue: 'Pause briefly on floor to eliminate momentum; explosive concentric press.' });
          } else if (eq.hasBarbell) {
            bBp.push({ name: pressName, prescription: `4 × ${rxBench.reps} @ ${fmtLoad(rxBench.weight)} (90s rest)`, cue: pressCue });
          }
          if (eq.hasKb) {
            bBp.push({ name: 'Kettlebell Single-Arm Gorilla Row', prescription: `4 × 10/side @ ${kbW} (60s rest)`, cue: 'Brace core, drive elbow to hip.' });
          } else if (eq.hasBarbell) {
            bBp.push({ name: 'Barbell Pendlay Row', prescription: `4 × ${rxRow.reps} @ ${fmtLoad(rxRow.weight)} (75s rest)`, cue: 'Dead-stop from floor each rep, brace core tight.' });
          }
          if (eq.hasSlamball) {
            bBp.push({ name: 'Rotational Slam Ball Slams', prescription: `4 × 12 @ ${sbW} (45s rest)`, cue: 'Full overhead extension, drive ball into floor with core torque.' });
          }
          bBp.push({ name: 'Floor Push-ups (Tempo 3-0-1)', prescription: '3 × 18 @ Bodyweight (60s rest)', cue: '3-second lowering tempo, screw hands into floor.' });
          if (eq.hasKb) {
            bBp.push({ name: 'Kettlebell Suitcase Carry', prescription: `3 × 45s/side @ ${kbW} (60s rest)`, cue: 'Tall posture, anti-rotation oblique brace.' });
          } else if (eq.hasSpeedrope) {
            bBp.push({ name: 'Speed Rope Crisp Finisher', prescription: '4 × 45s (15s rest)', cue: 'Relaxed shoulders, light bounce on midfoot.' });
          } else {
            bBp.push({ name: 'Deadbug Isometric Core Reset', prescription: '3 × 40s (45s rest)', cue: 'Lumbar flat to floor, steady exhales.' });
          }
          const bSubParts = ['Upper Push/Pull & Core'];
          if (eq.hasKb) bSubParts.push('Kettlebell Dynamics');
          if (eq.hasDb) bSubParts.push('Dumbbell Floor Density');
          if (eq.hasSlamball) bSubParts.push('Rotational Torque');
          return {
            presetKey: 'option_b',
            title: 'Option B: Hybrid Work Capacity & Upper Core Circuit',
            subtitle: bSubParts.join(', '),
            durationMin: 32,
            calories: 385,
            estMorningBattery: estGoodBattery,
            estReadiness: estGoodReadiness,
            fatigueImpact: 'Low CNS Debt (0h)',
            equipment: bEquipLabel,
            badge: 'ASSUMING GOOD SLEEP (80+) • AUTOREGULATED',
            summary: `Rotates mechanical stress away from lower prime movers fatigued after ${todaySessionDesc} into dynamic core torque and upper-body pushing, sustaining your 350 kcal daily deficit without joint strain.`,
            reasoning: [
              {
                title: 'Musculoskeletal & Biomechanical Shield',
                desc: `${completedToday ? 'Today delivered' : 'Recent training delivered'} peak mechanical tension to your lower body. These motor units require <strong>24–48 hours for myofibrillar remodeling</strong>. Option B rotates load to rotational core and upper body pushing.`
              },
              {
                title: 'Heart Rate & Cardiovascular Conditioning',
                desc: `Your recent workout telemetry logged controlled average HR (${latestAvgHr} bpm). Tomorrow's interval circuit will tap Zone 2–3 conditioning (target 125–138 bpm).`
              },
              {
                title: 'Projected Morning Recovery',
                desc: `Assuming Sleep Score <strong>80+</strong> and Morning Battery <strong>${estGoodBattery}</strong> (Readiness ${estGoodReadiness}), your autonomic nervous system is cleared to handle dynamic work capacity tomorrow.`
              },
              {
                title: 'Deficit Runway Alignment',
                desc: `At <strong>${scaleWtStr}</strong> and <strong>${bfPctStr} body fat</strong>, you are <strong>${fatToLoseStr}</strong> away from 15.0% (${targetWtStr} target).`
              }
            ],
            blueprint: bBp,
            alternative: {
              presetKey: 'option_c',
              title: 'Option C: Incline Cadence Flush & Prehab',
              desc: 'If morning readiness or sleep drops below 75, pivot to Zone 2 walking & knee prehab (0h CNS debt).'
            }
          };
        }
        return {
          presetKey: 'option_b',
          title: 'Option B: Bodyweight Upper Push & Core Capacity',
          subtitle: 'Tempo Push-Ups, Plank Taps, Core Bracing & Zone 2 Walk',
          durationMin: 28,
          calories: 225,
          estMorningBattery: estGoodBattery,
          estReadiness: estGoodReadiness,
          fatigueImpact: 'Low CNS Debt (0h)',
          equipment: 'Bodyweight',
          badge: 'ASSUMING GOOD SLEEP (80+) • AUTOREGULATED',
          summary: `Rotates stress away from fatigued lower-body muscles after ${todaySessionDesc} into bodyweight upper pushing, core stability, and Zone 2 aerobic flushing.`,
          reasoning: [
            { title: 'Musculoskeletal Shield', desc: `Spares lower-body muscles for 24–48h remodeling using upper/core bodyweight density.` },
            { title: 'Heart Rate & Conditioning', desc: `Maintains controlled aerobic conditioning with zero extra equipment.` },
            { title: 'Projected Morning Recovery', desc: `Assuming Sleep Score <strong>80+</strong> and Morning Battery <strong>${estGoodBattery}</strong>, ready for crisp bodyweight sets.` },
            { title: 'Deficit Runway Alignment', desc: `At <strong>${scaleWtStr}</strong> (${bfPctStr} BF), adds clean expenditure toward ${targetWtStr}.` }
          ],
          blueprint: [
            { name: 'Floor Push-ups (Tempo 3-0-1)', prescription: '4 × 15 @ Bodyweight (60s rest)', cue: '3-second eccentric lowering; screw hands into floor.' },
            { name: 'Narrow / Diamond Push-ups', prescription: '3 × 10 @ Bodyweight (60s rest)', cue: 'Elbows tucked, rigid plank bodyline.' },
            { name: 'Hollow Plank Shoulder Taps', prescription: '3 × 40s (45s rest)', cue: 'Anti-rotation trunk control, zero hip sway.' },
            { name: 'Deadbug Isometric Core Reset', prescription: '3 × 40s (45s rest)', cue: 'Press lumbar flat into floor.' },
            { name: 'Zone 2 Brisk Walk', prescription: '15 min @ 105–118 bpm', cue: 'Nasal breathing cadence to flush lower legs.' }
          ],
          alternative: {
            presetKey: 'option_c',
            title: 'Option C: Incline Cadence Flush & Prehab',
            desc: 'If morning readiness or sleep drops below 75, pivot to Zone 2 walking & mobility (0h CNS debt).'
          }
        };
      }

      const mainSetCount = highDailyLoad ? 3 : 4;
      if (!eq.hasBarbell && eq.hasDb) {
        return {
          presetKey: 'option_b',
          title: 'Option B: Full-Body Dumbbell Strength & Core',
          subtitle: 'Floor Press, Single-Arm Row, DB RDL & Split Squat',
          durationMin: 38,
          calories: 310,
          estMorningBattery: estGoodBattery,
          estReadiness: estGoodReadiness,
          fatigueImpact: 'Moderate CNS',
          equipment: `Dumbbells (${dbW})`,
          badge: highDailyLoad ? 'ASSUMING GOOD SLEEP (80+) • VOLUME CAPPED' : 'ASSUMING GOOD SLEEP (80+) • TARGET',
          summary: `Assuming good sleep tonight (Sleep ~82+, Morning Battery ${estGoodBattery}), tomorrow delivers full-body mechanical tension built strictly from your ${dbW} dumbbells to anchor ${leanMassStr}.`,
          reasoning: [
            { title: 'Full-Body Mechanical Tension', desc: `Covers push, pull, hinge, and squat patterns using ${dbW} dumbbells.` },
            { title: 'Heart Rate & Cardiac EPOC', desc: `75s rest periods sustain muscular tension with controlled cardiovascular demand.` },
            { title: 'Projected Sleep & CNS Priming', desc: `Assuming an <strong>80+ Sleep Score</strong> and <strong>${estGoodBattery} Morning Battery</strong> (Readiness ${estGoodReadiness}).` },
            { title: 'Deficit Runway Alignment', desc: `Anchors ${leanMassStr} while driving the ${fatToLoseStr} fat loss toward 15.0%.` }
          ],
          blueprint: [
            { name: 'Dumbbell Chest Floor Press', prescription: `${mainSetCount} × 10 @ ${dbW} (75s rest)`, cue: 'Pause triceps softly on floor, press explosively.' },
            { name: 'Single-Arm Dumbbell Row', prescription: `${mainSetCount} × 10/side @ ${dbW} (75s rest)`, cue: 'Flat spine, drive elbow to hip pocket.' },
            { name: 'Dumbbell Romanian Deadlift', prescription: `${mainSetCount} × 10 @ ${dbW} (75s rest)`, cue: 'Push hips back, crisp glute lockout.' },
            { name: 'Dumbbell Split Squat', prescription: `3 × 8/side @ ${dbW} (75s rest)`, cue: 'Controlled descent, drive through front midfoot.' },
            { name: 'Deadbug Isometric Core Reset', prescription: '3 × 40s (45s rest)', cue: 'Lumbar flat, slow steady exhales.' }
          ],
          alternative: {
            presetKey: 'option_c',
            title: 'Option C: Active Recovery & Synovial Restoration',
            desc: 'Light 25-min outdoor recovery walk + banded joint restoration if joints require deload.'
          }
        };
      }
      if (!eq.hasBarbell && !eq.hasDb) {
        return {
          presetKey: 'option_b',
          title: 'Option B: Bodyweight Full-Body Strength & Conditioning',
          subtitle: 'Push-Ups, Split Squats, Glute Bridges, Core & Zone 2 Walk',
          durationMin: 32,
          calories: 240,
          estMorningBattery: estGoodBattery,
          estReadiness: estGoodReadiness,
          fatigueImpact: 'Low-Moderate CNS',
          equipment: 'Bodyweight',
          badge: highDailyLoad ? 'ASSUMING GOOD SLEEP (80+) • VOLUME CAPPED' : 'ASSUMING GOOD SLEEP (80+) • TARGET',
          summary: `Assuming good sleep tonight (Sleep ~82+, Morning Battery ${estGoodBattery}), tomorrow delivers full-body bodyweight tension and aerobic conditioning with no extra gear needed.`,
          reasoning: [
            { title: 'Zero-Gear Tension & Control', desc: `Uses tempo bodyweight push, lunge, bridge, and plank patterns to anchor ${leanMassStr}.` },
            { title: 'Heart Rate & Conditioning', desc: `Steady pacing delivers clean expenditure with minimal joint strain.` },
            { title: 'Projected Sleep & CNS Priming', desc: `Assuming an <strong>80+ Sleep Score</strong> and <strong>${estGoodBattery} Morning Battery</strong> (Readiness ${estGoodReadiness}).` },
            { title: 'Deficit Runway Alignment', desc: `Sustains momentum toward 15.0% body fat (${targetWtStr}).` }
          ],
          blueprint: [
            { name: 'Floor Push-ups (Tempo 3-0-1)', prescription: `${mainSetCount} × 15 @ Bodyweight (60s rest)`, cue: '3-second eccentric, rigid plank bodyline.' },
            { name: 'Bodyweight Split Squat', prescription: '3 × 10/side (60s rest)', cue: 'Tall torso, controlled knee touch.' },
            { name: 'Glute Bridge Hold', prescription: '3 × 45s (45s rest)', cue: 'Drive through heels, strong glute squeeze.' },
            { name: 'Hollow Plank Shoulder Taps', prescription: '3 × 40s (45s rest)', cue: 'Zero hip sway, smooth nasal breathing.' },
            { name: 'Zone 2 Brisk Walk', prescription: '15 min @ 105–118 bpm', cue: 'Relaxed stride, nasal breathing.' }
          ],
          alternative: {
            presetKey: 'option_c',
            title: 'Option C: Active Recovery & Synovial Restoration',
            desc: 'Light 25-min outdoor recovery walk + mobility if joints feel stiff.'
          }
        };
      }
      return {
        presetKey: 'option_a',
        title: `Option A: Heavy Barbell Squat, ${eq.hasBench ? 'Bench' : (eq.hasLandmine ? 'Landmine' : 'Overhead Press')} & Hinge`,
        subtitle: `Full-Body Compound Mechanical Tension (${bbEquipLabel})`,
        durationMin: 45,
        calories: 340,
        estMorningBattery: estGoodBattery,
        estReadiness: estGoodReadiness,
        fatigueImpact: 'High Mechanical Tension',
        equipment: bbEquipLabel,
        badge: highDailyLoad ? 'ASSUMING GOOD SLEEP (80+) • VOLUME CAPPED' : 'ASSUMING GOOD SLEEP (80+) • TARGET',
        summary: `Assuming good sleep tonight (Sleep ~82+, Morning Battery ${estGoodBattery}), tomorrow delivers heavy compound mechanical tension across Squat, ${eq.hasBench ? 'Bench Press' : (eq.hasLandmine ? 'Landmine Press' : 'Overhead Press')}, RDL, and Row${highDailyLoad ? ` (capped at 3 sets to respect today's ${todayCalories} kcal load)` : ''}, anchoring ${leanMassStr}.`,
        reasoning: [
          {
            title: 'High Mechanical Tension Required',
            desc: `To protect <strong>${leanMassStr}</strong> in your 350 kcal deficit, tomorrow delivers high mechanical load to quads, chest, lats, and posterior chain.`
          },
          {
            title: 'Heart Rate & Cardiac EPOC',
            desc: `Tomorrow's compound strength format utilizes 90–120s rest intervals, keeping heart rate controlled while taxing muscular motor units directly.`
          },
          {
            title: 'Projected Sleep & CNS Priming',
            desc: `Assuming an <strong>80+ Sleep Score</strong> and <strong>${estGoodBattery} Morning Battery</strong> (Readiness ${estGoodReadiness}), your central nervous system will be primed for heavy compound lifting.`
          },
          {
            title: 'Deficit Runway Alignment',
            desc: `Anchors ${leanMassStr} while driving the ${fatToLoseStr} fat loss toward 15.0%.`
          }
        ],
        blueprint: [
          { name: 'Barbell Back Squat', prescription: `${mainSetCount} × ${rxSquat.reps} @ ${fmtLoad(rxSquat.weight)} (120s rest)`, cue: 'Unrack from squat rack, chest up, knees track over toes, drive through midfoot.' },
          { name: pressName, prescription: `${mainSetCount} × ${rxBench.reps} @ ${fmtLoad(rxBench.weight)} (90s rest)`, cue: pressCue },
          { name: 'Barbell Romanian Deadlift (RDL)', prescription: `${mainSetCount} × ${rxRdl.reps} @ ${fmtLoad(rxRdl.weight)} (90s rest)`, cue: 'Hips back, neutral spine, explosive glute lockout.' },
          { name: 'Barbell Pendlay Row', prescription: `${mainSetCount} × ${rxRow.reps} @ ${fmtLoad(rxRow.weight)} (90s rest)`, cue: 'Dead-stop from floor each rep, strict horizontal torso.' },
          { name: 'Barbell Overhead / Z-Press', prescription: `3 × ${rxZPress.reps} @ ${fmtLoad(rxZPress.weight)} (60s rest)`, cue: 'Strict overhead deltoid press; core braced tight.' }
        ],
        alternative: {
          presetKey: 'option_c',
          title: 'Option C: Active Recovery & Synovial Restoration',
          desc: 'Light 25-min outdoor recovery walk + banded joint restoration if joints require deload.'
        }
      };
    }

    function renderTomorrowPreviewCard(completedToday, recOpt = null) {
      const rec = recOpt || generateTomorrowRecommendation(completedToday);
      if (typeof window !== 'undefined') window._lastTomorrowRecommendation = rec;
      const scen = window.tomorrowSleepScenario || 'good';
      const isTentative = !completedToday;
      const pillStyle = (active, colorHex, bgRgba, borderRgba) => active
        ? `flex:1; padding:6px 8px; border-radius:7px; font-size:10.5px; font-weight:800; background:${bgRgba}; border:1.5px solid ${borderRgba}; color:${colorHex}; cursor:pointer; text-align:center;`
        : `flex:1; padding:6px 8px; border-radius:7px; font-size:10.5px; font-weight:700; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); color:var(--text-muted); cursor:pointer; text-align:center;`;

      const isSystemicDeloadBadge = String(rec.badge || '').includes('SYSTEMIC DELOAD');
      const badgeStyle = isSystemicDeloadBadge
        ? 'background:rgba(245,158,11,0.15); border:1px solid rgba(245,158,11,0.42); color:#fbbf24;'
        : 'background:var(--primary-dim, rgba(48,209,88,0.12)); border:1px solid rgba(48,209,88,0.3); color:var(--primary, #30d158);';

      return `
        
<div id="tomorrowForecastCard" class="card" style="padding:16px; margin-top:10px; margin-bottom:12px; background:var(--surface-card, #14161e); border:1px solid ${isSystemicDeloadBadge ? 'rgba(245,158,11,0.38)' : 'rgba(0,229,255,0.28)'}; border-radius:14px; position:relative; box-shadow:0 4px 20px rgba(0,0,0,0.35);">
          
          
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:6px;">
<div style="display:flex; align-items:center; gap:6px;">
<span style="font-size:11px; font-weight:800; color:#00e5ff; letter-spacing:0.05em; text-transform:uppercase;">
                🌙 TOMORROW'S TRAINING FORECAST
</span>
</div>
<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
${isTentative ? `<span style="background:rgba(148,163,184,0.14); border:1px solid rgba(148,163,184,0.32); color:var(--text-secondary); font-size:9.5px; font-weight:800; padding:2px 7px; border-radius:4px; text-transform:uppercase; letter-spacing:0.04em;">Tentative (Pre-Workout)</span>` : ''}
<span style="${badgeStyle} font-size:9.5px; font-weight:800; padding:2px 7px; border-radius:4px; text-transform:uppercase; letter-spacing:0.04em;">
              ${rec.badge}
</span>
</div>
</div>

          
<div style="display:flex; gap:6px; margin-bottom:10px;">
<button type="button" onclick="setTomorrowSleepScenario('good')" style="${pillStyle(scen === 'good', '#30d158', 'rgba(48,209,88,0.15)', 'rgba(48,209,88,0.5)')}">
              🟢 Good Sleep (80+)
</button>
<button type="button" onclick="setTomorrowSleepScenario('moderate')" style="${pillStyle(scen === 'moderate', '#fbbf24', 'rgba(251,191,36,0.15)', 'rgba(251,191,36,0.5)')}">
              🟡 Moderate (65–79)
</button>
<button type="button" onclick="setTomorrowSleepScenario('poor')" style="${pillStyle(scen === 'poor', '#f87171', 'rgba(248,113,113,0.15)', 'rgba(248,113,113,0.5)')}">
              🔴 Poor (&lt;65)
</button>
</div>

          
<div style="font-size:16px; font-weight:800; color:#fff; font-family:var(--font-sans); line-height:1.3; margin-top:2px;">
            ${rec.title}
</div>
<div style="font-size:11.5px; color:var(--text-muted); margin-top:3px;">
            ${rec.subtitle} • ${rec.equipment}
</div>

          
<div onclick="openEquipmentModal('tomorrow')" style="margin-top:8px; display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; background:rgba(0,229,255,0.06); border:1px solid rgba(0,229,255,0.25); border-radius:8px; cursor:pointer;">
<span style="font-size:11px; color:var(--text-secondary);">Equipment: <strong style="color:#fff;">${rec.equipment}</strong></span>
<span style="font-size:11px; font-weight:800; color:var(--primary); white-space:nowrap;">Change Gear ⚙</span>
</div>

          
<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-top:10px;">
<div style="background:#1a1d26; border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:7px 4px; text-align:center;">
<div style="font-size:12.5px; font-weight:800; color:#00e5ff;">${rec.estMorningBattery || '~85%'}</div>
<div style="font-size:9px; font-weight:600; color:var(--text-muted); text-transform:uppercase;">Est. Morning Battery</div>
</div>
<div style="background:#1a1d26; border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:7px 4px; text-align:center;">
<div style="font-size:12.5px; font-weight:800; color:#10b981;">${rec.estReadiness || '~82'}</div>
<div style="font-size:9px; font-weight:600; color:var(--text-muted); text-transform:uppercase;">Est. Readiness</div>
</div>
<div style="background:#1a1d26; border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:7px 4px; text-align:center;">
<div style="font-size:12.5px; font-weight:800; color:var(--primary, #30d158);">~${rec.calories} kcal</div>
<div style="font-size:9px; font-weight:600; color:var(--text-muted); text-transform:uppercase;">Target Burn (${rec.durationMin}m)</div>
</div>
</div>

          
<div style="margin-top:10px; padding:10px 12px; background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.05); border-radius:8px; font-size:11.5px; color:#d4d4d8; line-height:1.45;">
            ${rec.summary}
</div>

          
<details data-details-key="tomorrow_rationale" style="margin-top:8px; background:#0d0f14; border:1px solid rgba(255,255,255,0.06); border-radius:9px; overflow:hidden;">
<summary style="font-size:11px; font-weight:700; color:var(--text-secondary); padding:9px 12px; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;">
<span>🔬 View Physiological Rationale & Wearable Biometrics (4 Factors)</span>
<span style="font-size:11px; color:var(--text-muted);">▾</span>
</summary>
<div style="padding:10px 12px; display:flex; flex-direction:column; gap:8px; border-top:1px solid rgba(255,255,255,0.05); font-size:11px; line-height:1.45;">
              ${rec.reasoning.map((r, i) => `
<div style="border-left:2px solid ${i === 0 ? 'var(--primary, #30d158)' : (i === 1 ? '#38bdf8' : (i === 2 ? '#a78bfa' : '#f59e0b'))}; padding-left:8px;">
<div style="font-weight:700; color:#fff; text-transform:uppercase; font-size:10.5px; letter-spacing:0.03em;">
                    ${i+1}. ${r.title}
</div>
<div style="color:#a1a1aa; margin-top:2px;">
                    ${r.desc}
</div>
</div>
              `).join('')}
</div>
</details>

          
<details data-details-key="tomorrow_blueprint" style="margin-top:6px; background:#0d0f14; border:1px solid rgba(255,255,255,0.06); border-radius:9px; overflow:hidden;">
<summary style="font-size:11px; font-weight:700; color:var(--text-secondary); padding:9px 12px; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;">
<span>📋 View Prescribed Movement Blueprint (${rec.blueprint.length} Drills)</span>
<span style="font-size:11px; color:var(--text-muted);">▾</span>
</summary>
<div style="padding:10px 12px; display:flex; flex-direction:column; gap:7px; border-top:1px solid rgba(255,255,255,0.05);">
              ${rec.blueprint.map((b, i) => `
<div style="border-bottom:1px solid rgba(255,255,255,0.04); padding-bottom:5px;">
<div style="display:flex; justify-content:space-between; align-items:baseline; font-size:11.5px;">
<span style="color:#fff; font-weight:700;">${i+1}. ${b.name}</span>
<span style="color:var(--primary, #30d158); font-weight:800;">${b.prescription}</span>
</div>
<div style="font-size:10.5px; color:var(--text-muted); margin-top:2px;">Cue: ${b.cue}</div>
</div>
              `).join('')}
</div>
</details>

          
<div style="margin-top:12px; display:flex; flex-direction:column; gap:6px;">
<div style="display:flex; gap:8px; flex-wrap:wrap;">
<button class="btn-action-primary" onclick="setTomorrowTargetPlan('${rec.presetKey}')" style="flex:2; min-width:170px; height:40px; font-size:11.5px; font-weight:800; background:var(--primary, #30d158); color:#000; border-radius:8px; border:none; display:flex; align-items:center; justify-content:center; gap:6px; letter-spacing:0.03em; cursor:pointer;">
                LOCK & PRE-LOAD FOR TOMORROW ➔
</button>
<button class="btn-action-primary" onclick="previewTomorrowRecommendation();" style="flex:1; min-width:140px; height:40px; font-size:11px; font-weight:700; background:rgba(0,229,255,0.1); border:1px solid rgba(0,229,255,0.3); color:#00e5ff; border-radius:8px; display:flex; align-items:center; justify-content:center; gap:5px; cursor:pointer;">
                Preview in Workout Tab ➔
</button>
</div>
<div style="font-size:10.5px; color:var(--text-muted); text-align:center; margin-top:2px;">
              Contingency: <em>${rec.alternative.title}</em> (${rec.alternative.desc})
</div>
</div>

</div>
      `;
    }

    function previewTomorrowRecommendation(recOverride = null) {
      const rec = recOverride
        || (typeof window !== 'undefined' && window._lastTomorrowRecommendation)
        || (typeof generateTomorrowRecommendation === 'function'
            ? generateTomorrowRecommendation(typeof getTodayCompletedWorkout === 'function' ? getTodayCompletedWorkout() : null)
            : null);
      const presetKey = (rec && rec.presetKey) ? rec.presetKey : 'option_a';
      let modeOverride = (rec && rec.previewMode) ? rec.previewMode : null;
      if (!modeOverride && rec) {
        const titleTxt = `${rec.title || ''} ${rec.subtitle || ''}`;
        if (presetKey === 'option_c') modeOverride = 'liss_cardio';
        else if (/upper push\/pull|upper-body|upper-biased/i.test(titleTxt)) modeOverride = 'upper_push_pull';
        else if (/lower-body|lower priority|lower kb/i.test(titleTxt)) modeOverride = 'lower_hinge';
        else modeOverride = 'full_body_strength';
      }
      const kbSubModeOverride = (rec && rec.previewKbSubMode)
        ? rec.previewKbSubMode
        : (presetKey === 'option_kb' ? 'grinds' : null);
      const exerciseIdsOverride = (rec && Array.isArray(rec.previewExerciseIds) && rec.previewExerciseIds.length > 0)
        ? rec.previewExerciseIds
        : null;
      if (typeof window !== 'undefined') {
        window._userManualArchetype = true;
        if (kbSubModeOverride) window._userManualKbSubMode = true;
      }
      loadDailyArchetype(presetKey, {
        modeOverride,
        kbSubModeOverride,
        exerciseIdsOverride,
        previewTitle: rec ? rec.title : ''
      });
      if (typeof switchTab === 'function') switchTab('train');
      if (typeof showToast === 'function' && rec && rec.title) {
        showToast(`Previewing Tomorrow: ${rec.title}`);
      }
    }
    if (typeof window !== 'undefined') window.previewTomorrowRecommendation = previewTomorrowRecommendation;

    function setTomorrowTargetPlan(presetKey) {
      try {
        localStorage.setItem('pulse_tomorrow_plan', presetKey);
      } catch(e) {}
      beep(880, 0.15);
      const lockLabels = { option_a: "Option A (Barbell Strength)", option_kb: "Option KB (Heavy Kettlebell)", option_b: "Option B (Work Capacity)", option_c: "Option C (Recovery Flush)" };
      showToast("Locked " + (lockLabels[presetKey] || presetKey) + " as tomorrow focus.");
    }

    // ==================== CONTEXT STATE & PILL CONTROLS ====================
    function getTodayFeeling() {
      try { return localStorage.getItem('pulse_today_feeling') || 'normal'; } catch(e) { return 'normal'; }
    }
    function getTodayGearMode() {
      try { return localStorage.getItem('pulse_today_gear') || 'gym'; } catch(e) { return 'gym'; }
    }
    function getTodayTimeMode() {
      try { return localStorage.getItem('pulse_today_time') || '45m'; } catch(e) { return '45m'; }
    }
    function setTodayContext(key, val) {
      try {
        if (key === 'feeling' || key === 'pulse_today_feeling') localStorage.setItem('pulse_today_feeling', val);
        if (key === 'gear' || key === 'pulse_today_gear') localStorage.setItem('pulse_today_gear', val);
        if (key === 'time' || key === 'pulse_today_time') localStorage.setItem('pulse_today_time', val);
      } catch(e) {}
      const isGearSwitch = (key === 'gear' || key === 'pulse_today_gear');
      if (isGearSwitch) {
        if (typeof window !== 'undefined') {
          window._userManualArchetype = false;
          window._userManualKbSubMode = false;
        }
        _syncGearConfigToMode(val, { fromBoot: false });
      }
      if (typeof renderTodayTrainingRecommendations === 'function') {
        renderTodayTrainingRecommendations();
      }
      if (typeof computeTodayWorkoutVerdict === 'function') {
        const v = computeTodayWorkoutVerdict();
        if (typeof updateArchetypeStarBadge === 'function') {
          updateArchetypeStarBadge(v.archetypeKey, v.optionLabels);
        }
        if (v.archetypeKey === 'option_kb' && v.recommendedKbSubMode && (isGearSwitch || !(typeof window !== 'undefined' && window._userManualKbSubMode))) {
          try { localStorage.setItem('pulse_kb_submode', v.recommendedKbSubMode); } catch(e) {}
        }
        if (typeof loadDailyArchetype === 'function') {
          const targetArch = (isGearSwitch || !(typeof window !== 'undefined' && window._userManualArchetype))
            ? v.archetypeKey
            : (currentArchetypeKey || v.archetypeKey);
          loadDailyArchetype(targetArch);
        }
      }
    }

    const _DOMS_LS_KEY = 'pulse_today_doms';
    const _VALID_DOMS_GROUPS = ['quads', 'hamstrings', 'chest', 'back', 'shoulders'];

    function getTodayDomsGroups() {
      const todayIso = (typeof getLocalDateStr === 'function')
        ? getLocalDateStr()
        : new Date().toISOString().slice(0, 10);
      try {
        const raw = localStorage.getItem(_DOMS_LS_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (parsed && parsed.date === todayIso && Array.isArray(parsed.groups)) {
          return parsed.groups.filter(g => _VALID_DOMS_GROUPS.includes(g));
        }
      } catch (e) {}
      return [];
    }

    function toggleTodayDomsGroup(groupKey) {
      if (!_VALID_DOMS_GROUPS.includes(groupKey)) return [];
      const todayIso = (typeof getLocalDateStr === 'function')
        ? getLocalDateStr()
        : new Date().toISOString().slice(0, 10);
      const cur = getTodayDomsGroups();
      const idx = cur.indexOf(groupKey);
      if (idx >= 0) cur.splice(idx, 1);
      else cur.push(groupKey);
      try {
        localStorage.setItem(_DOMS_LS_KEY, JSON.stringify({ date: todayIso, groups: cur }));
      } catch (e) {}
      if (typeof renderTodayTrainingRecommendations === 'function') renderTodayTrainingRecommendations();
      if (typeof computeTodayWorkoutVerdict === 'function' && typeof loadDailyArchetype === 'function') {
        const v = computeTodayWorkoutVerdict();
        if (!window._userManualArchetype) loadDailyArchetype(v.archetypeKey);
      }
      if (typeof beep === 'function') beep(640, 0.04);
      return cur;
    }

    if (typeof window !== 'undefined') {
      window.getTodayDomsGroups = getTodayDomsGroups;
      window.toggleTodayDomsGroup = toggleTodayDomsGroup;
    }

    function computeWeeklyHybridScorecard(verdictOpt = null) {
      const v = verdictOpt || ((typeof computeTodayWorkoutVerdict === 'function') ? computeTodayWorkoutVerdict() : {});
      const nowMs = Date.now();
      const sevenDaysMs = 7 * 24 * 3600 * 1000;
      const todayIso = (typeof getLocalDateStr === 'function') ? getLocalDateStr() : new Date().toISOString().slice(0, 10);
      const recentActs = (typeof recentActivitiesData !== 'undefined' && Array.isArray(recentActivitiesData) && recentActivitiesData.length > 0)
        ? recentActivitiesData
        : ((window.BAKED_LIVE_STATE?.garmin?.recent_activities) || []);

      const acts7d = recentActs.filter(a => {
        if (!a) return false;
        const dStr = a.rawDate || a.date || '';
        const t = dStr ? new Date(String(dStr).replace(' ', 'T')).getTime() : NaN;
        if (Number.isFinite(t)) return (nowMs - t) <= sevenDaysMs;
        return Boolean(a.isToday);
      });

      const strengthDates = new Set();
      const condDates = new Set();
      acts7d.forEach(a => {
        const dKey = String(a.rawDate || a.date || (a.isToday ? todayIso : '')).slice(0, 10);
        if (!dKey) return;
        const txt = `${a.name || ''} ${a.subTitle || a.sub_title || ''} ${a.matched_exercises_summary || ''} ${a.activity_type_key || ''}`.toLowerCase();
        const isStrength = /strength|barbell|lift|gym|kb\s*grinds|heavy\s*kb/i.test(txt) || a.preset === 'kb_heavy';
        const durMin = Number(a.durationMin ?? a.duration_min ?? 0) || 0;
        const avgHr = Number(a.avgHr ?? a.avg_hr ?? 0) || 0;
        const isCond = !isStrength && durMin >= 10 && (/hiit|cardio|rope|skip|combat|kettlebell|emom|amrap/i.test(txt) || avgHr >= 120);
        if (isStrength) strengthDates.add(dKey);
        else if (isCond) condDates.add(dKey);
      });

      const checkSessList = (arr) => {
        if (!Array.isArray(arr)) return;
        arr.forEach(s => {
          if (!s || !s.date) return;
          const t = new Date(s.date).getTime();
          if (!Number.isFinite(t) || (nowMs - t) > sevenDaysMs) return;
          const details = (s.details && typeof s.details === 'object') ? s.details : {};
          const keys = Object.keys(details).filter(k => details[k] && details[k].logged !== false);
          if (keys.length === 0 && Number(s.setsLogged || 0) <= 0) return;
          const dk = String(s.date).slice(0, 10);
          if (s.preset === 'gym' || s.preset === 'kb_heavy' || keys.some(k => /^(barbell_|landmine_|kb_|pull_)/.test(k))) {
            strengthDates.add(dk);
          } else if (keys.some(k => /(rope|emom|amrap|for_time)/.test(k))) {
            condDates.add(dk);
          }
        });
      };
      try {
        checkSessList(JSON.parse(localStorage.getItem('pulse_session_history') || '[]'));
      } catch (e) {}
      if (window.BAKED_LIVE_STATE?.session_history) checkSessList(window.BAKED_LIVE_STATE.session_history);

      const strengthCount = strengthDates.size;
      const condCount = condDates.size;

      const mndDays = (window.BAKED_LIVE_STATE?.mnd_history?.days || []).filter(d => d && Number(d.calories || 0) > 0).slice(-7);
      const avgProtein7d = mndDays.length > 0
        ? Math.round(mndDays.reduce((s, d) => s + Number(d.protein_g ?? d.protein ?? 0), 0) / mndDays.length)
        : (Number(window.BAKED_LIVE_STATE?.mnd_logged?.protein_g || 0) || null);

      let avgSteps7d = null;
      const bioHist = (window.BAKED_LIVE_STATE?.daily_biometrics_7d || []);
      const stepSamples = Array.isArray(bioHist)
        ? bioHist.map(b => Number(b && b.steps)).filter(n => Number.isFinite(n) && n > 0)
        : [];
      if (stepSamples.length > 0) {
        avgSteps7d = Math.round(stepSamples.reduce((s, x) => s + x, 0) / stepSamples.length);
      } else if (Number(v.stepsToday || 0) > 0) {
        avgSteps7d = Math.round(Number(v.stepsToday));
      }

      const strPct = Math.min(1, strengthCount / 3);
      const condPct = Math.min(1, condCount / 2);
      const protPct = avgProtein7d ? Math.min(1, avgProtein7d / 200) : 0.75;
      const stepPct = avgSteps7d ? Math.min(1, avgSteps7d / 10000) : 0.7;
      const scorePct = Math.round((strPct * 0.4 + condPct * 0.25 + protPct * 0.2 + stepPct * 0.15) * 100);

      const remStr = Math.max(0, 3 - strengthCount);
      const remCond = Math.max(0, 2 - condCount);
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const baseDate = new Date();
      const labelForOffset = (off) => {
        if (off === 1) return 'Tomorrow';
        const d = new Date(baseDate.getTime() + off * 86400000);
        return dayNames[d.getDay()];
      };

      const lookahead = [];
      let strLeft = remStr > 0 ? remStr : 1;
      let condLeft = remCond > 0 ? remCond : 1;
      const todayIsHeavy = (v.mode === 'full_body_strength' || v.mode === 'lower_hinge' || v.mode === 'upper_push_pull');
      for (let off = 1; off <= 3; off++) {
        const prevWasHeavy = (off === 1 && todayIsHeavy) || (off > 1 && lookahead[off - 2].type === 'strength');
        let plan = 'Zone 2 Walk + Mobility';
        let type = 'flush';
        if (strLeft > 0 && !prevWasHeavy) {
          plan = (v.mode === 'upper_push_pull' && off === 1)
            ? 'Lower / Hinge (35m–45m)'
            : (v.mode === 'lower_hinge' && off === 1 ? 'Upper Push/Pull' : 'Home Gym Strength');
          type = 'strength';
          strLeft--;
        } else if (condLeft > 0) {
          const _hasSpeedrope = !(typeof gearConfig !== 'undefined' && gearConfig && gearConfig.speedrope && !gearConfig.speedrope.active);
          plan = _hasSpeedrope ? 'Skipping / Conditioning' : 'Conditioning / Work Capacity';
          type = 'cond';
          condLeft--;
        }
        lookahead.push({ day: labelForOffset(off), plan, type });
      }

      return {
        strengthCount,
        strengthTarget: 3,
        conditioningCount: condCount,
        conditioningTarget: 2,
        avgProtein7d,
        avgSteps7d,
        scorePct,
        lookahead
      };
    }

    if (typeof window !== 'undefined') {
      window.computeWeeklyHybridScorecard = computeWeeklyHybridScorecard;
    }

    // ==================== DYNAMIC TODAY WORKOUT VERDICT & AUTOREGULATION ====================
    function updateArchetypeStarBadge(activeKey, optionLabels) {
      const archetypes = [
        { key: 'option_a', defaultLabel: 'Option A (BB)' },
        { key: 'option_kb', defaultLabel: 'Option KB' },
        { key: 'option_b', defaultLabel: 'Option B (Work)' },
        { key: 'option_c', defaultLabel: 'Option C (Flush)' }
      ];

      archetypes.forEach(arch => {
        const btn = document.getElementById(`btnArchetype_${arch.key}`);
        if (btn) {
          const rawLabel = (optionLabels && optionLabels[arch.key]) ? optionLabels[arch.key] : arch.defaultLabel;
          const cleanLabel = rawLabel.replace(/^⭐\s*/, '');

          if (arch.key === activeKey) {
            btn.innerHTML = `⭐ ${cleanLabel}`;
            btn.style.color = "var(--primary)";
            btn.style.fontWeight = "700";
            btn.classList.add('active');
          } else {
            btn.innerHTML = cleanLabel;
            btn.style.color = "";
            btn.style.fontWeight = "";
            btn.classList.remove('active');
          }
        }
      });
    }

    function computeTodayWorkoutVerdict() {
      let sleepScore = 82;
      let sleepDuration = "7h 34m";
      let readiness = 80;
      let restingHr = null;
      let bodyBattery = 72;
      let activeCaloriesToday = 0;

      if (window.athleteProfile) {
        if (window.athleteProfile.sleepScore != null && Number.isFinite(Number(window.athleteProfile.sleepScore))) sleepScore = Number(window.athleteProfile.sleepScore);
        if (window.athleteProfile.sleepDuration != null) sleepDuration = window.athleteProfile.sleepDuration;
        if (window.athleteProfile.readiness != null && Number.isFinite(Number(window.athleteProfile.readiness))) readiness = Number(window.athleteProfile.readiness);
        if (window.athleteProfile.restingHr != null && Number.isFinite(Number(window.athleteProfile.restingHr))) restingHr = Number(window.athleteProfile.restingHr);
      }

      if (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin) {
        const g = window.BAKED_LIVE_STATE.garmin;
        if (g.sleep_score !== undefined && g.sleep_score !== null && Number.isFinite(Number(g.sleep_score))) sleepScore = Number(g.sleep_score);
        if (g.sleep_duration !== undefined && g.sleep_duration !== null) sleepDuration = g.sleep_duration;
        if (g.training_readiness !== undefined && g.training_readiness !== null && Number.isFinite(Number(g.training_readiness))) readiness = Number(g.training_readiness);
        if (g.resting_hr !== undefined && g.resting_hr !== null && Number.isFinite(Number(g.resting_hr))) restingHr = Number(g.resting_hr);
        if (g.body_battery !== undefined && g.body_battery !== null && Number.isFinite(Number(g.body_battery))) bodyBattery = Number(g.body_battery);
        if (g.active_calories !== undefined && g.active_calories !== null && Number.isFinite(Number(g.active_calories))) activeCaloriesToday = Number(g.active_calories);
      }

      // Gather activities
      let acts = [];
      if (typeof recentActivitiesData !== 'undefined' && Array.isArray(recentActivitiesData) && recentActivitiesData.length > 0) {
        acts = recentActivitiesData;
      } else if (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin && Array.isArray(window.BAKED_LIVE_STATE.garmin.recent_activities)) {
        acts = window.BAKED_LIVE_STATE.garmin.recent_activities;
      }

      const todayIsoStr = (typeof getLocalDateStr === 'function')
        ? getLocalDateStr()
        : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
      const [ty, tm, td] = todayIsoStr.split('-').map(Number);
      const todayDateObj = new Date(ty, tm - 1, td);
      const oneDayMs = 24 * 60 * 60 * 1000;

      const actDayMap = {};
      let burn72h = 0;
      let workoutsLast4Days = 0;
      let todayLogged = false;

      const _isShortPairedWarmup = (cand) => {
        if (!cand) return false;
        const dur = Number(cand.durationMin ?? cand.duration_min ?? 0);
        if (!(dur > 0 && dur <= 12)) return false;
        const nm = String(cand.name || cand.activity_type_key || '').toLowerCase();
        if (nm.includes('strength')) return false;
        const candDt = new Date(String(cand.rawDate || cand.date || '').replace(' ', 'T'));
        if (isNaN(candDt.getTime())) return false;
        const candEndMs = candDt.getTime() + dur * 60000;
        return acts.some((other) => {
          if (!other || other === cand || String(other.id || '') === String(cand.id || '')) return false;
          const oDur = Number(other.durationMin ?? other.duration_min ?? 0);
          if (oDur <= dur) return false;
          const oDt = new Date(String(other.rawDate || other.date || '').replace(' ', 'T'));
          if (isNaN(oDt.getTime())) return false;
          const gapMin = (oDt.getTime() - candEndMs) / 60000;
          return gapMin >= -2 && gapMin <= 15;
        });
      };

      acts.forEach(a => {
        if (!a) return;
        const dateStr = a.rawDate || a.date || '';
        let actDate = null;
        if (dateStr) {
          const parsed = new Date(String(dateStr).replace(' ', 'T'));
          if (!isNaN(parsed.getTime())) {
            actDate = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
          }
        }
        if (!actDate) {
          if (a.isToday || (typeof a.date === 'string' && a.date.toLowerCase().includes('today'))) {
            actDate = todayDateObj;
          } else {
            return;
          }
        }

        const diffDays = Math.round((todayDateObj.getTime() - actDate.getTime()) / oneDayMs);
        const cal = a.calories || a.workout_calories || 0;
        const isRecoveryAct = _isLowIntensityRecoveryActivity(a);
        const isWarmupPrecursor = _isShortPairedWarmup(a);

        if (diffDays >= 0 && diffDays < 3) {
          burn72h += cal;
        }
        if (diffDays >= 0 && diffDays < 4 && !isRecoveryAct && !isWarmupPrecursor) {
          workoutsLast4Days++;
        }
        if (diffDays === 0) {
          todayLogged = true;
        }

        if (diffDays >= 0 && !isRecoveryAct) {
          actDayMap[diffDays] = (actDayMap[diffDays] || 0) + 1;
        }
      });

      let consecutiveDays = 0;
      const startOffset = actDayMap[0] ? 0 : (actDayMap[1] ? 1 : null);
      if (startOffset !== null) {
        let check = startOffset;
        while (actDayMap[check]) {
          consecutiveDays++;
          check++;
        }
      }

      if (activeCaloriesToday === 0 && actDayMap[0]) {
        acts.forEach(a => {
          if (a && (a.isToday || (a.rawDate && String(a.rawDate).startsWith(todayIsoStr)))) {
            activeCaloriesToday += (a.calories || 0);
          }
        });
      }

      const fatigued = (typeof getFatiguedPatterns48h === 'function')
        ? getFatiguedPatterns48h()
        : { hinge: false, h_push: false, h_pull: false, v_push: false, knee_dom: false };

      const todayFeeling = getTodayFeeling();
      const todayGearMode = getTodayGearMode();
      const todayTimeMode = getTodayTimeMode();

      let effectiveReadiness = readiness;
      let effectiveBodyBattery = bodyBattery;

      if (todayFeeling === 'fresh') {
        effectiveReadiness = Math.min(100, readiness + 12);
        effectiveBodyBattery = Math.min(100, bodyBattery + 15);
      } else if (todayFeeling === 'beat_up') {
        effectiveReadiness = Math.max(0, readiness - 15);
        effectiveBodyBattery = Math.max(0, bodyBattery - 15);
      }

      // Priority order for mode
      const streakNeedsDeload = consecutiveDays >= 3 && todayFeeling !== 'fresh' && (effectiveReadiness < 80 || effectiveBodyBattery < 75);
      const upperFatigued = Boolean(fatigued.h_push || fatigued.h_pull || fatigued.v_push);
      const lowerFatigued = Boolean(fatigued.hinge || fatigued.knee_dom);
      const fullBodyFatigued48h = upperFatigued && lowerFatigued;
      const domsGroups = todayFeeling === 'beat_up' ? getTodayDomsGroups() : [];
      const lowerDoms = domsGroups.some(g => g === 'quads' || g === 'hamstrings');
      const upperDoms = domsGroups.some(g => g === 'chest' || g === 'back' || g === 'shoulders');
      let domsRoute = null;
      let mode = 'full_body_strength';
      if (effectiveReadiness < 50 || effectiveBodyBattery < 35 || (sleepScore < 58 && consecutiveDays >= 3)) {
        mode = 'rest_day';
      } else if (todayFeeling === 'beat_up') {
        if (lowerDoms && !upperDoms && effectiveReadiness >= 60 && effectiveBodyBattery >= 55) {
          mode = 'upper_push_pull';
          domsRoute = 'upper_focus';
        } else if (upperDoms && !lowerDoms && effectiveReadiness >= 60 && effectiveBodyBattery >= 55) {
          mode = 'active_conditioning';
          domsRoute = 'cond_focus';
        } else {
          mode = (effectiveReadiness >= 60 && effectiveBodyBattery >= 55) ? 'liss_cardio' : 'mobility_stretch';
        }
      } else if ((effectiveBodyBattery < 55 || streakNeedsDeload) && sleepScore >= 72) {
        mode = 'liss_cardio';
      } else if ((effectiveReadiness >= 50 && effectiveReadiness <= 62) || (sleepScore < 68 && consecutiveDays >= 2)) {
        mode = 'mobility_stretch';
      } else if (fullBodyFatigued48h && todayFeeling !== 'fresh') {
        mode = (effectiveReadiness >= 65 && effectiveBodyBattery >= 65) ? 'active_conditioning' : 'liss_cardio';
      } else if (upperFatigued && !lowerFatigued) {
        mode = 'lower_hinge';
      } else if (lowerFatigued && !upperFatigued) {
        mode = 'upper_push_pull';
      } else {
        mode = 'full_body_strength';
      }

      const _allJointKeys = ['lumbar', 'shoulders', 'knees', 'elbows', 'wrists', 'ankles'];
      const activeRestrictionJoints = (typeof athleteInjuries !== 'undefined' && athleteInjuries)
        ? _allJointKeys.filter((k) => Boolean(athleteInjuries[k]))
        : [];
      const _hasActiveInjuryJoint = activeRestrictionJoints.length > 0;
      const _isRedFlagRest = Boolean(
        _hasActiveInjuryJoint
        && athleteInjuries.last_diagnostic_summary
        && athleteInjuries.last_diagnostic_summary.triage_level === 'red_seek_care'
      );
      if (_isRedFlagRest) {
        mode = 'rest_day';
      }

      const _autonomicState = (typeof window !== 'undefined' && window.PULSE_ANALYTICS_SUMMARY && window.PULSE_ANALYTICS_SUMMARY.autonomic)
        ? window.PULSE_ANALYTICS_SUMMARY.autonomic
        : null;
      const _illnessToday = Boolean(_autonomicState && _autonomicState.illness && _autonomicState.illness.active_today);
      const _postIllnessRamp = Boolean(!_illnessToday && _autonomicState && _autonomicState.illness && _autonomicState.illness.post_illness_ramp_active);
      const _autonomicHighAlert = Boolean(
        _autonomicState && (
          Number(_autonomicState.alert_level || 0) >= 2 ||
          _autonomicState.system_state === 'ACUTE_EPISODE' ||
          _autonomicState.system_state === 'POST_EPISODE_RECOVERY'
        )
      );
      const _sysOverreach = _getSystemicOverreachState({ forTomorrow: false });
      if (_illnessToday) {
        mode = 'rest_day';
      } else if (_postIllnessRamp && mode !== 'rest_day') {
        mode = 'liss_cardio';
      } else if (_sysOverreach.needsSystemicRecovery && mode !== 'rest_day' && todayFeeling !== 'fresh') {
        mode = 'liss_cardio';
      }

      const muscleStatus = {
        upperPush: (fatigued.h_push || fatigued.v_push) ? 'Fatigued (48h volume)' : 'Fresh & Primed',
        upperPull: fatigued.h_pull ? 'Fatigued (48h volume)' : 'Fresh & Primed',
        lowerHinge: (fatigued.hinge || fatigued.knee_dom) ? 'Fatigued (48h volume)' : 'Fresh & Primed',
        cns: (effectiveReadiness < 65 || effectiveBodyBattery < 50 || streakNeedsDeload || _sysOverreach.needsSystemicRecovery) ? 'Autonomic Debt' : 'Fully Recovered'
      };

      let archetypeKey = 'option_a';
      let optionLabels = {};
      let badge = '';
      let title = '';
      let goldfishReason = '';
      let isRest = false;
      let ctaText = 'Start Workout ➔';
      let optionId = 'bb_upper_hinge';

      const _gc = (typeof gearConfig !== 'undefined' && gearConfig) ? gearConfig : {};
      const _hasLandmine = !(_gc.landmine && !_gc.landmine.active);
      const _hasBench = !(_gc.bench && !_gc.bench.active);
      const _hasSpeedrope = !(_gc.speedrope && !_gc.speedrope.active);
      const _hasKb = !(_gc.kb && !_gc.kb.active);
      const gearTitleMap = {
        gym: _hasLandmine ? 'Home Gym Barbell & Landmine' : (_hasBench ? 'Home Gym Barbell & Bench' : 'Home Gym Barbell'),
        kb: 'Heavy Kettlebell Grinds',
        bodyweight: 'Work Capacity & Bodyweight'
      };
      const restrictionAdaptNote = activeRestrictionJoints.length > 0
        ? `Adapted for active ${_formatJointDomainList(activeRestrictionJoints)} guardrail — contraindicated lifts auto-swap to joint-safe alternatives.`
        : '';

      if (mode === 'rest_day') {
        archetypeKey = 'option_c';
        optionId = 'mobility_stretch';
        optionLabels = {
          option_a: 'Barbell Deload',
          option_kb: 'Light KB Flow',
          option_b: 'Work Capacity',
          option_c: '⭐ Rest & Walk'
        };
        badge = '🛌 REST DAY RECOMMENDED';
        title = 'Full Rest & Parasympathetic Recovery';
        goldfishReason = `Accumulated autonomic debt with ${consecutiveDays} consecutive training days (Readiness ${effectiveReadiness}, Battery ${effectiveBodyBattery}%). Prioritize deep sleep (${sleepScore}), clean hydration, and myofibrillar repair.`;
        ctaText = '✓ Log Rest Day';
        isRest = true;
        if (_isRedFlagRest) {
          badge = '🚨 CLINICAL REST ADVISED';
          title = 'Protective Rest & Medical Evaluation';
          goldfishReason = 'Red-flag biomechanical triage active: ' + (athleteInjuries.last_diagnostic_summary.summary_headline || 'Pause aggravating training and seek clinical evaluation.');
          ctaText = '🛡️ Review Triage';
        }
        if (_illnessToday) {
          badge = '🤒 ILLNESS RECOVERY MODE';
          title = 'Rest & Immune Recovery (No Hard Training)';
          goldfishReason = 'Illness Recovery Mode is active today. Skip strenuous loading, eat at Maintenance (protein locked), hydrate, and prioritize sleep until symptoms resolve.';
          ctaText = '🤒 Manage Sick Log';
        }
      } else if (mode === 'liss_cardio') {
        archetypeKey = 'option_c';
        optionId = 'recovery_flush_walk';
        optionLabels = {
          option_a: 'Option A (BB)',
          option_kb: 'Option KB',
          option_b: 'Option B (Work)',
          option_c: '⭐ Zone 2 Flush'
        };
        if (_postIllnessRamp) {
          badge = '🛡️ POST-ILLNESS RETURN RAMP';
          title = 'Day-1 Gentle Flush & Mobility (75% Cap)';
          goldfishReason = 'First day back after illness: keep exertion gentle (Zone 2 flush / mobility, ~75% volume cap) and avoid solo high-intensity pushing while autonomic baseline stabilizes.';
        } else if (_sysOverreach.needsSystemicRecovery) {
          const _sysReasonsStr = _sysOverreach.reasons.join(' • ') || 'elevated 7-day workload & autonomic load';
          badge = '🛡️ SYSTEMIC DELOAD • ACWR / HRV GUARD';
          title = 'Zone 2 Recovery Walk & Mobility (Systemic Deload)';
          goldfishReason = `Systemic load guard active (${_sysReasonsStr}). Swap heavy lifting, skipping, and HIIT circuits for 25–30 min Zone 2 walking (<115 bpm) and mobility so HRV rebounds and ACWR cools.`;
        } else if (todayFeeling === 'beat_up') {
          badge = '🛡️ SMART PLAN B • DOMS / LOW-ENERGY';
          title = 'Autoregulated Plan B: Skipping, Walk or Flush';
          goldfishReason = 'Listening to heavy DOMS, fatigue, or tough conditions is smart autoregulation — not a missed workout. Pick a 10–20m skipping block, Zone 2 walk, or gentle mobility flush to move blood through sore tissue.';
        } else {
          badge = '🚶 ZONE 2 LISS RECOMMENDED';
          title = 'Zone 2 Aerobic Engine & Flush';
          goldfishReason = `Sleep restored (${sleepScore}, ${sleepDuration}) but cumulative workload (${consecutiveDays} consecutive days, Battery ${effectiveBodyBattery}%) favors low CNS aerobic work. Flushes metabolic waste without joint shear.`;
        }
        ctaText = 'Open Recommended Workouts →';
        isRest = false;
      } else if (mode === 'mobility_stretch') {
        archetypeKey = 'option_c';
        optionId = 'mobility_stretch';
        optionLabels = {
          option_a: 'Barbell Deload',
          option_kb: 'KB Mobility',
          option_b: 'Core Capacity',
          option_c: '⭐ Mobility Flow'
        };
        if (todayFeeling === 'beat_up') {
          badge = '🛡️ SMART PLAN B • DOMS / LOW-ENERGY';
          title = 'Autoregulated Plan B: Mobility & Decompression';
          goldfishReason = 'Listening to heavy DOMS, fatigue, or tough conditions is smart autoregulation — not a missed workout. Pick a gentle mobility flow or easy walk to restore range of motion and clear soreness.';
        } else {
          badge = '🧘 MOBILITY & STRETCH RECOMMENDED';
          title = 'Thoracic & Hip Mobility Reset';
          goldfishReason = `Moderate recovery debt detected (Readiness ${effectiveReadiness}, Sleep ${sleepScore}). 20 minutes of joint decompression restores range of motion and clears connective tissue stiffness.`;
        }
        ctaText = 'Open Recommended Workouts →';
        isRest = false;
      } else if (mode === 'active_conditioning') {
        archetypeKey = 'option_b';
        optionId = 'hybrid_work_capacity';
        optionLabels = {
          option_a: 'Barbell Deload',
          option_kb: 'Light KB Flow',
          option_b: _hasSpeedrope ? '⭐ Skipping / Cond' : '⭐ Work Capacity',
          option_c: 'Zone 2 Flush'
        };
        badge = domsRoute === 'cond_focus'
          ? '🛡️ SMART PLAN B • CONDITIONING (UPPER SORE)'
          : '⚡ ACTIVE CONDITIONING RECOMMENDED';
        title = domsRoute === 'cond_focus'
          ? (_hasSpeedrope ? 'Smart Plan B: Lower Conditioning & Skipping (Upper Resting)' : 'Smart Plan B: Lower Conditioning & Work Capacity (Upper Resting)')
          : (_hasSpeedrope ? 'Skipping & Conditioning Flush (Muscles Rebuilding)' : 'Conditioning & Work Capacity Flush (Muscles Rebuilding)');
        goldfishReason = domsRoute === 'cond_focus'
          ? (_hasSpeedrope ? 'Upper body soreness noted — pivoting to lower-body conditioning or skipping keeps fat burn high while chest, back, and shoulders recover.' : 'Upper body soreness noted — pivoting to lower-body conditioning keeps fat burn high while chest, back, and shoulders recover.')
          : (_hasSpeedrope ? 'Upper and lower strength patterns were both loaded within 48h. Skipping or light conditioning keeps your engine sharp and flushes DOMS while muscles rebuild — zero junk volume.' : 'Upper and lower strength patterns were both loaded within 48h. Light conditioning keeps your engine sharp and flushes DOMS while muscles rebuild — zero junk volume.');
        ctaText = 'Open Recommended Workouts →';
        isRest = false;
      } else if (mode === 'lower_hinge') {
        archetypeKey = todayGearMode === 'kb' ? 'option_kb' : (todayGearMode === 'bodyweight' ? 'option_b' : 'option_a');
        optionId = todayGearMode === 'kb' ? 'kb_complex' : (todayGearMode === 'bodyweight' ? 'hybrid_work_capacity' : 'bb_upper_hinge');
        optionLabels = {
          option_a: 'Lower/Hinge (BB)',
          option_kb: 'KB Lower/Core',
          option_b: 'Work Capacity',
          option_c: 'LISS Flush'
        };
        badge = '🦵 LOWER & HINGE RECOMMENDED';
        title = `Lower Posterior Chain & Hinge (${gearTitleMap[todayGearMode] || 'Gym'})`;
        goldfishReason = `Upper pushing and pulling volume fatigued from past 48h. Posterior chain and knee-friendly hinges are fresh, primed, and ${activeRestrictionJoints.length > 0 ? restrictionAdaptNote : 'cleared for mechanical loading.'}`;
        ctaText = 'Open Recommended Workouts →';
        isRest = false;
      } else if (mode === 'upper_push_pull') {
        archetypeKey = todayGearMode === 'kb' ? 'option_kb' : (todayGearMode === 'bodyweight' ? 'option_b' : 'option_a');
        optionId = todayGearMode === 'kb' ? 'kb_complex' : (todayGearMode === 'bodyweight' ? 'hybrid_work_capacity' : 'bb_upper_hinge');
        optionLabels = {
          option_a: 'Upper Push/Pull',
          option_kb: 'KB Upper Tension',
          option_b: 'Push-Up Density',
          option_c: 'Joint Flush'
        };
        badge = domsRoute === 'upper_focus'
          ? '🛡️ SMART PLAN B • UPPER FOCUS (LEGS SORE)'
          : '💪 UPPER PUSH & PULL RECOMMENDED';
        title = domsRoute === 'upper_focus'
          ? 'Smart Plan B: Upper Body Focus (Legs Resting)'
          : `Upper Body Push & Pull (${gearTitleMap[todayGearMode] || 'Gym'})`;
        goldfishReason = domsRoute === 'upper_focus'
          ? `Lower-body DOMS tagged — keeping heavy leg work parked while training crisp upper push/pull (Readiness ${effectiveReadiness}, Battery ${effectiveBodyBattery}%).`
          : `Lower body and hinge patterns carrying 48h fatigue. Upper pectorals, lats, and triceps are primed for high myofibrillar tension.${activeRestrictionJoints.length > 0 ? ` ${restrictionAdaptNote}` : ''}`;
        ctaText = 'Open Recommended Workouts →';
        isRest = false;
      } else {
        // full_body_strength
        archetypeKey = todayGearMode === 'kb' ? 'option_kb' : (todayGearMode === 'bodyweight' ? 'option_b' : 'option_a');
        optionId = todayGearMode === 'kb' ? 'kb_complex' : (todayGearMode === 'bodyweight' ? 'hybrid_work_capacity' : 'bb_upper_hinge');
        optionLabels = {
          option_a: 'Barbell Option A',
          option_kb: 'Option KB',
          option_b: 'Work Capacity',
          option_c: 'LISS Flush'
        };
        badge = todayGearMode === 'kb' ? '⭐ HEAVY KETTLEBELL RECOMMENDED' : (todayGearMode === 'bodyweight' ? '⭐ WORK CAPACITY RECOMMENDED' : '⭐ HEAVY BARBELL RECOMMENDED');
        title = `Full Body Strength & Muscle Anchor (${gearTitleMap[todayGearMode] || 'Gym'})`;
        goldfishReason = `High systemic readiness (${effectiveReadiness}), solid body battery (${effectiveBodyBattery}%), and quality rest (${sleepScore}, ${sleepDuration}). ${activeRestrictionJoints.length > 0 ? restrictionAdaptNote : 'Fully cleared for peak mechanical tension.'}`;
        ctaText = 'Open Recommended Workouts →';
        isRest = false;
      }

      const stepsToday = Number((window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.garmin && window.BAKED_LIVE_STATE.garmin.steps) || 0);
      const stepGoal = 12000;
      const stepsRemaining = Math.max(0, stepGoal - stepsToday);
      const stepPct = Math.min(100, Math.round((stepsToday / stepGoal) * 100));

      // 14-day Renpho plateau detection (smoothed multi-day trend + overnight water/glycogen spike guard)
      let isPlateaued = false;
      let plateauSuppressedBySpike = false;
      let weightDeltaKg = 0;
      let bfDeltaPct = 0;
      let trendDays = 0;
      const rawHist = Array.isArray(window.PULSE_RENPHO_HISTORY) ? window.PULSE_RENPHO_HISTORY : [];
      const cutoff14Ts = Math.floor(Date.now() / 1000) - (14 * 86400);
      const hist = rawHist.filter(r => r && (!r.timestamp || Number(r.timestamp) >= cutoff14Ts));
      const _medianNum = (arr) => {
        const nums = arr.map(Number).filter(n => Number.isFinite(n)).sort((a, b) => a - b);
        if (!nums.length) return null;
        const mid = Math.floor(nums.length / 2);
        return nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
      };
      if (hist.length >= 2) {
        const sorted = hist.slice().sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
        // Deduplicate to latest reading per calendar day so multiple same-day weigh-ins don't skew window
        const byDayMap = new Map();
        sorted.forEach((r, idx) => {
          const dKey = r.date_str
            ? String(r.date_str).slice(0, 10)
            : (r.timestamp ? new Date(Number(r.timestamp) * 1000).toISOString().slice(0, 10) : `idx_${idx}`);
          byDayMap.set(dKey, r);
        });
        const dailySorted = Array.from(byDayMap.values()).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
        const first = dailySorted[0];
        const last = dailySorted[dailySorted.length - 1];
        const tsDiffDays = ((last.timestamp || 0) - (first.timestamp || 0)) / 86400;
        trendDays = Math.round(tsDiffDays);

        const scaleShieldActive = Boolean(
          (typeof window !== 'undefined' &&
          window.PULSE_ANALYTICS_SUMMARY &&
          window.PULSE_ANALYTICS_SUMMARY.flex_refeed &&
          window.PULSE_ANALYTICS_SUMMARY.flex_refeed.scale_shield &&
          window.PULSE_ANALYTICS_SUMMARY.flex_refeed.scale_shield.active) ||
          (typeof getHolidayModeState === 'function' && getHolidayModeState().scale_shield_active)
        );
        const cachedCoach7 = (typeof _readCachedWeeklyCoachReview === 'function') ? _readCachedWeeklyCoachReview(7) : null;
        const coachSpikeActive = Boolean(cachedCoach7 && cachedCoach7.scale_context && cachedCoach7.scale_context.is_spike);

        let recentWaterSpike = false;
        if (dailySorted.length >= 3 && Number(last.weight_kg) > 0) {
          const priorSlice = dailySorted.slice(Math.max(0, dailySorted.length - 4), dailySorted.length - 1);
          const priorMedW = _medianNum(priorSlice.map(r => r.weight_kg).filter(v => Number(v) > 0));
          if (priorMedW !== null && (Number(last.weight_kg) - priorMedW) >= 0.75) {
            recentWaterSpike = true;
          }
        }
        plateauSuppressedBySpike = Boolean(scaleShieldActive || coachSpikeActive || recentWaterSpike);

        // Compare smoothed early cluster vs smoothed late cluster (excluding a single-day spike tail)
        const trendRows = (recentWaterSpike && dailySorted.length >= 4)
          ? dailySorted.slice(0, dailySorted.length - 1)
          : dailySorted;
        const clusterN = trendRows.length >= 6 ? 3 : (trendRows.length >= 4 ? 2 : 1);
        const earlyW = _medianNum(trendRows.slice(0, clusterN).map(r => r.weight_kg).filter(v => Number(v) > 0));
        const lateW = _medianNum(trendRows.slice(trendRows.length - clusterN).map(r => r.weight_kg).filter(v => Number(v) > 0));
        if (earlyW !== null && lateW !== null) {
          weightDeltaKg = Number((lateW - earlyW).toFixed(2));
        } else if (first.weight_kg && last.weight_kg) {
          weightDeltaKg = Number((last.weight_kg - first.weight_kg).toFixed(2));
        }

        const earlyBf = _medianNum(trendRows.slice(0, clusterN).map(r => r.body_fat_pct).filter(v => Number(v) > 0));
        const lateBf = _medianNum(trendRows.slice(trendRows.length - clusterN).map(r => r.body_fat_pct).filter(v => Number(v) > 0));
        if (earlyBf !== null && lateBf !== null) {
          bfDeltaPct = Number((lateBf - earlyBf).toFixed(2));
        } else if (first.body_fat_pct && last.body_fat_pct) {
          bfDeltaPct = Number((last.body_fat_pct - first.body_fat_pct).toFixed(2));
        }

        const adaptiveTrendWk = (
          typeof window !== 'undefined' &&
          window.PULSE_ANALYTICS_SUMMARY &&
          window.PULSE_ANALYTICS_SUMMARY.adaptive_tdee &&
          window.PULSE_ANALYTICS_SUMMARY.adaptive_tdee.status === 'ready' &&
          Number.isFinite(Number(window.PULSE_ANALYTICS_SUMMARY.adaptive_tdee.weight_trend_kg_per_week))
        ) ? Number(window.PULSE_ANALYTICS_SUMMARY.adaptive_tdee.weight_trend_kg_per_week) : null;
        const activelyLosingByTdee = adaptiveTrendWk !== null && adaptiveTrendWk <= -0.2;

        if (
          tsDiffDays >= 10 &&
          dailySorted.length >= 4 &&
          !plateauSuppressedBySpike &&
          !activelyLosingByTdee &&
          (weightDeltaKg >= -0.2 && bfDeltaPct >= -0.2)
        ) {
          isPlateaued = true;
        }
      }

      const activeTrim = (typeof getPlateauKcalTrimState === 'function') ? getPlateauKcalTrimState() : { active: false, trim_kcal: 0, applied_today: false, scheduled_future: false };
      const rawCalTarget = Number(
        (typeof getCanonicalDailyCalorieTarget === 'function' ? getCanonicalDailyCalorieTarget() : 0) ||
        (typeof myNetDiaryData !== 'undefined' && myNetDiaryData?.targets?.calories) ||
        window.BAKED_LIVE_STATE?.nutrition?.calorie_target ||
        2437
      );
      const baseCalTarget = activeTrim.applied_today ? (rawCalTarget + Number(activeTrim.trim_kcal || 0)) : rawCalTarget;
      const consumedCals = Number((typeof myNetDiaryData !== 'undefined' && myNetDiaryData?.totals?.calories) || 0);
      const tighterCalTarget = Math.max(1850, baseCalTarget - 250);

      // Second-Session ("Room for More") evaluation with Recovery-Day & Tomorrow-Aware Guard
      const completedCheck = (typeof getTodayCompletedWorkout === 'function') ? getTodayCompletedWorkout() : null;
      const isRecoveryDayMode = Boolean(
        mode === 'rest_day' ||
        mode === 'liss_cardio' ||
        mode === 'mobility_stretch' ||
        mode === 'active_conditioning' ||
        (fullBodyFatigued48h && todayFeeling !== 'fresh') ||
        streakNeedsDeload
      );
      let tomorrowPreview = null;
      try {
        if (typeof generateTomorrowRecommendation === 'function') {
          tomorrowPreview = generateTomorrowRecommendation(completedCheck, 'good');
        }
      } catch(e) {}
      const tomorrowIsHeavyStrength = Boolean(
        tomorrowPreview &&
        (tomorrowPreview.presetKey === 'option_a' || tomorrowPreview.presetKey === 'option_kb')
      );
      const _autonomicWatchOrHigher = Boolean(
        _autonomicState && (
          Number(_autonomicState.alert_level || 0) >= 1 ||
          _autonomicHighAlert
        )
      );
      const burnMoreGuarded = Boolean(
        _illnessToday ||
        _postIllnessRamp ||
        _autonomicWatchOrHigher ||
        _sysOverreach.needsSystemicRecovery
      );
      const roomForMore = Boolean(
        !_illnessToday &&
        !_postIllnessRamp &&
        !_autonomicHighAlert &&
        !_autonomicWatchOrHigher &&
        !_sysOverreach.needsSystemicRecovery &&
        !isRecoveryDayMode &&
        completedCheck &&
        !completedCheck.isRestDay &&
        completedCheck.isLightOrNonStrength &&
        todayFeeling !== 'beat_up' &&
        effectiveBodyBattery >= 50 &&
        effectiveReadiness >= 55
      );
      const bankingForTomorrow = Boolean(
        !_illnessToday &&
        !_postIllnessRamp &&
        !_autonomicHighAlert &&
        isRecoveryDayMode &&
        completedCheck &&
        completedCheck.isLightOrNonStrength
      );
      const stepTopUpHint = stepsRemaining >= 4000
        ? ` Optional: an easy walk later to chip away at your remaining ${stepsRemaining.toLocaleString()} steps — no extra lifting.`
        : '';
      const tomorrowProtectionNote = bankingForTomorrow
        ? (tomorrowIsHeavyStrength && tomorrowPreview && tomorrowPreview.title
            ? `Today's recovery session (${completedCheck.calories} kcal) is complete — banking your ${effectiveBodyBattery}% Body Battery for tomorrow's ${tomorrowPreview.title}. Skip extra barbell or KB lifting today so you hit tomorrow fresh.${stepTopUpHint}`
            : `Today's prescribed recovery work (${completedCheck.calories} kcal) is complete. Bank your remaining ${effectiveBodyBattery}% Body Battery instead of adding extra strength volume today.${stepTopUpHint}`)
        : '';
      if (_autonomicHighAlert && !_illnessToday) {
        goldfishReason = `${goldfishReason} ⚠️ Autonomic alert/recovery active — avoid solo high-risk physical exertion until normalized.`.trim();
      }
      if (_sysOverreach.needsSystemicRecovery && todayFeeling === 'fresh' && !_illnessToday && !_postIllnessRamp) {
        const _sysNote = _sysOverreach.reasons.join(', ') || 'elevated 7d load';
        goldfishReason = `${goldfishReason} ⚠️ Systemic load elevated (${_sysNote}) — keep 2 reps in reserve and skip HIIT finishers.`.trim();
      }

      let secondSession = null;
      if (roomForMore) {
        if (!completedCheck.isStrength && todayGearMode !== 'bodyweight') {
          const secArch = todayGearMode === 'kb' ? 'option_kb' : 'option_a';
          const secStrengthTitle = todayGearMode === 'kb'
            ? (mode === 'upper_push_pull' ? 'KB Upper Push & Pull Block' : (mode === 'lower_hinge' ? 'KB Lower & Core Block' : 'Heavy Kettlebell Strength Block'))
            : (mode === 'upper_push_pull' ? 'Focused Upper Push & Pull Strength' : (mode === 'lower_hinge' ? 'Focused Lower-Body & Hinge Strength' : 'Focused Barbell Strength & Hinge'));
          secondSession = {
            archetypeKey: secArch,
            title: secStrengthTitle,
            durationMin: todayTimeMode === '20m' ? 25 : 35,
            targetBurn: 290,
            reason: `Your morning session (${completedCheck.calories} kcal) was light cardio/movement, leaving ${stepsRemaining.toLocaleString()} steps to your 12,000 target and high recovery (${effectiveBodyBattery}% Battery, ${effectiveReadiness} Readiness). Adding focused resistance drives muscle retention and afterburn.`
          };
        } else if (stepsRemaining >= 4000) {
          secondSession = {
            archetypeKey: 'option_b',
            title: 'Work Capacity + Zone 2 Step Finisher',
            durationMin: 30,
            targetBurn: 280,
            reason: `Your morning session (${completedCheck.calories} kcal) left ${stepsRemaining.toLocaleString()} steps to hit 12,000 today. A brisk 30m Zone 2 / conditioning finisher adds ~3,500–4,000 steps and ~280 kcal without CNS overload.`
          };
        } else {
          secondSession = {
            archetypeKey: 'option_b',
            title: _hasKb ? '20–30m Conditioning / Kettlebell Finisher' : '20–30m Conditioning Finisher',
            durationMin: 25,
            targetBurn: 260,
            reason: `With ${effectiveBodyBattery}% Body Battery remaining and a light ${completedCheck.calories} kcal morning session, a crisp conditioning finisher widens today's caloric deficit cleanly.`
          };
        }
      }

      const finalArchetypeKey = roomForMore && secondSession ? secondSession.archetypeKey : archetypeKey;
      const recommendedKbSubMode = (finalArchetypeKey === 'option_kb' && (
        mode === 'full_body_strength' ||
        mode === 'lower_hinge' ||
        mode === 'upper_push_pull' ||
        (roomForMore && secondSession && secondSession.archetypeKey === 'option_kb')
      )) ? 'grinds' : 'flow_2h';

      return {
        mode,
        archetypeKey: finalArchetypeKey,
        recommendedArchetype: finalArchetypeKey,
        recommendedKbSubMode,
        activeRestrictionJoints,
        optionId,
        badge,
        title,
        goldfishReason,
        ctaText,
        isRest,
        sleepScore,
        sleepDuration,
        readiness,
        effectiveReadiness,
        bodyBattery,
        effectiveBodyBattery,
        restingHr,
        activeCaloriesToday,
        consecutiveDays,
        burn72h,
        workoutsLast4Days,
        todayLogged,
        muscleStatus,
        optionLabels,
        todayFeeling,
        todayGearMode,
        todayTimeMode,
        stepsToday,
        stepGoal,
        stepsRemaining,
        stepPct,
        isPlateaued,
        plateauSuppressedBySpike,
        plateauTrim: activeTrim,
        burnMoreGuarded,
        weightDeltaKg,
        bfDeltaPct,
        trendDays,
        baseCalTarget,
        consumedCals,
        tighterCalTarget,
        isRecoveryDayMode,
        systemicOverreach: _sysOverreach,
        bankingForTomorrow,
        tomorrowIsHeavyStrength,
        tomorrowPreviewTitle: tomorrowPreview ? tomorrowPreview.title : null,
        tomorrowProtectionNote,
        roomForMore,
        secondSession
      };
    }

    function _buildIntradayAndEveningCloseout(v, comp) {
      let ukHour = 12;
      try {
        ukHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: 'numeric', hour12: false }).format(new Date()));
      } catch(e) {}

      const morningBb = (v.sleepScore || 93) >= 90
        ? 100
        : Math.min(100, Math.round((v.sleepScore || 93) * 1.05));
      const currBb = Number(v.bodyBattery || 64);
      const bbDrain = Math.max(1, morningBb - currBb);
      const activeBurn = Number(v.activeCaloriesToday ?? (comp ? comp.calories : 0) ?? 0);
      const kcalPerBbPt = Math.round((activeBurn / bbDrain) * 10) / 10;
      const cleanLoad = kcalPerBbPt >= 8 || bbDrain <= 45;

      const mndTotals = (typeof myNetDiaryData !== 'undefined' && myNetDiaryData && myNetDiaryData.totals) ? myNetDiaryData.totals : {};
      const mndTargets = (typeof myNetDiaryData !== 'undefined' && myNetDiaryData && myNetDiaryData.targets) ? myNetDiaryData.targets : {};
      const calTarget = (typeof getCanonicalDailyCalorieTarget === 'function')
        ? Number(getCanonicalDailyCalorieTarget() || v.baseCalTarget || 2570)
        : Number(v.baseCalTarget || 2570);
      const loggedCals = Number(mndTotals.calories ?? v.consumedCals ?? 0) || 0;
      const remCals = Math.max(0, Math.round(calTarget - loggedCals));
      const pTarget = Math.max(1, Math.round(Number(mndTargets.protein || window.BAKED_LIVE_STATE?.nutrition?.protein_target_g || 200)));
      const fTarget = Math.max(1, Math.round(Number(mndTargets.fat || window.BAKED_LIVE_STATE?.nutrition?.fat_target_g || 75)));
      const loggedP = Math.round(Number(mndTotals.protein || 0));
      const remP = Math.max(0, pTarget - loggedP);
      const loggedF = Math.round(Number(mndTotals.fat || 0));
      const remF = Math.max(0, fTarget - loggedF);
      const estTomorrowReadiness = Math.min(95, Math.round(currBb * 0.45 + 55));
      const isEvening = ukHour >= 17;

      const goldfishLine = isEvening
        ? `🌙 EVENING RECOVERY CLOSE-OUT • ${remP}g Protein &amp; ${remF}g Healthy Fat left • Est. Tomorrow Readiness ~${estTomorrowReadiness}`
        : `🔋 INTRADAY BATTERY PACE: ${morningBb}% ➔ ${currBb}% (-${bbDrain} pts for ${activeBurn} active kcal • ${kcalPerBbPt} kcal/pt)`;

      const headline = isEvening
        ? `🌙 Evening Close-Out: ${remCals.toLocaleString()} kcal • ${remP}g P • ${remF}g F left`
        : `🔋 Battery Pace: ${morningBb}% ➔ ${currBb}% (${kcalPerBbPt} kcal/pt • ${remCals.toLocaleString()} kcal left)`;

      const statusBadge = isEvening
        ? `<span style="font-size:9.5px; font-weight:800; padding:2px 7px; border-radius:5px; background:rgba(139,92,246,0.18); border:1px solid rgba(139,92,246,0.4); color:#c4b5fd;">${remCals} kcal runway</span>`
        : `<span style="font-size:9.5px; font-weight:800; padding:2px 7px; border-radius:5px; background:${cleanLoad ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.16)'}; border:1px solid ${cleanLoad ? 'rgba(16,185,129,0.35)' : 'rgba(245,158,11,0.38)'}; color:${cleanLoad ? '#10b981' : '#fbbf24'};">${cleanLoad ? '✅ Clean Autonomic Load' : '⚠️ Elevated Non-Training Stress'}</span>`;

      const html = `
<div style="margin-top:0; background:rgba(15,23,42,0.65); border:1px solid rgba(56,189,248,0.22); border-radius:10px; padding:9px 11px;">
<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
<div style="font-size:10.5px; font-weight:800; color:${isEvening ? '#c4b5fd' : '#38bdf8'}; line-height:1.35;">
                ${goldfishLine}
</div>
              ${statusBadge}
</div>
<details data-details-key="today_evening_closeout" style="margin-top:7px; background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.06); border-radius:7px; overflow:hidden;">
<summary style="font-size:10.5px; font-weight:700; color:var(--text-secondary); padding:6px 9px; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;">
<span>🔬 View Intraday Autonomic Drain &amp; Pre-Sleep Close-Out Protocol</span>
<span style="color:var(--text-muted);">▾</span>
</summary>
<div style="padding:8px 10px; border-top:1px solid rgba(255,255,255,0.06); font-size:11px; color:#cbd5e1; line-height:1.45; display:flex; flex-direction:column; gap:5px;">
<div>• <strong>Autonomic Drain Efficiency:</strong> <strong>-${bbDrain}%</strong> Body Battery (${morningBb}% ➔ ${currBb}%) vs <strong>${activeBurn} active kcal</strong> + <strong>${Number(v.stepsToday || 0).toLocaleString()} steps</strong> = <strong>${kcalPerBbPt} kcal/pt</strong> (${cleanLoad ? 'High Metabolic Efficiency / Low Non-Training Stress' : 'Elevated sympathetic stress outside training'}).</div>
<div>• <strong>Pre-Sleep Macro Close-Out:</strong> <strong>${remP}g protein</strong> (${loggedP}g / ${pTarget}g) &amp; <strong>${remF}g healthy fat</strong> (${loggedF}g / ${fTarget}g) remaining within <strong>${remCals} kcal</strong> remaining runway.</div>
<div>• <strong>Evening Checklist:</strong> Cut off heavy hydration &amp; screens 90m pre-bed, take magnesium/electrolytes with final protein-rich feed, and target 7.5–8h sleep to rebound Body Battery toward ~${Math.min(100, currBb + 34)}% (est. tomorrow Readiness ~<strong>${estTomorrowReadiness}</strong>).</div>
</div>
</details>
</div>
      `;
      return { html, headline, remCals, remP, remF };
    }

    function _buildActionCloseoutPreviewHtml(closeoutHeadline, tomorrowRec) {
      const tomTitle = (tomorrowRec && tomorrowRec.title)
        ? `🌙 Tomorrow: ${escapeHtml(tomorrowRec.title)}`
        : '🌙 Tomorrow: Open Coach Forecast';
      return `
<button type="button" class="today-action-preview-strip" onclick="if (typeof switchTodayView === 'function') switchTodayView('coach');">
<div class="today-action-preview-lines">
<span class="today-action-preview-line1">${closeoutHeadline}</span>
<span class="today-action-preview-line2">${tomTitle}</span>
</div>
<span class="today-action-preview-arrow" aria-hidden="true">➔</span>
</button>
      `;
    }

    function refreshTodayCloseoutPreviews() {
      const coachCloseoutSlot = document.getElementById('todayCoachCloseoutSlot');
      const actionPreviewSlot = document.getElementById('todayActionCloseoutPreviewSlot');
      if (!coachCloseoutSlot && !actionPreviewSlot) return;
      const runUpdate = () => {
        const verdict = computeTodayWorkoutVerdict();
        const completed = (typeof getTodayCompletedWorkout === 'function') ? getTodayCompletedWorkout() : null;
        const closeoutObj = _buildIntradayAndEveningCloseout(verdict, completed);
        const tomorrowRec = (typeof window !== 'undefined' && window._lastTomorrowRec)
          ? window._lastTomorrowRec
          : ((typeof generateTomorrowRecommendation === 'function') ? generateTomorrowRecommendation(completed || null) : null);
        if (coachCloseoutSlot) coachCloseoutSlot.innerHTML = closeoutObj.html;
        if (actionPreviewSlot) actionPreviewSlot.innerHTML = _buildActionCloseoutPreviewHtml(closeoutObj.headline, tomorrowRec);
      };
      if (typeof _withPreservedDetails === 'function') _withPreservedDetails(runUpdate);
      else runUpdate();
    }
    if (typeof window !== 'undefined') window.refreshTodayCloseoutPreviews = refreshTodayCloseoutPreviews;

    function renderTodayTrainingRecommendations() {
      const slot = document.getElementById('todayTrainingDynamicSlot');
      const dot = document.getElementById('todayTrainingDot');
      const hdrText = document.getElementById('todayTrainingHeaderText');
      if (!slot) return;

      const verdict = computeTodayWorkoutVerdict();
      if (typeof updateArchetypeStarBadge === 'function') {
        updateArchetypeStarBadge(verdict.archetypeKey, verdict.optionLabels);
      }
      const _hasInProgressWorkout = (typeof hasLoggedSessionWork === 'function'
        ? hasLoggedSessionWork(typeof sessionLoggedSets !== 'undefined' ? sessionLoggedSets : null, typeof inlineTimerState !== 'undefined' ? inlineTimerState : null)
        : Boolean(typeof sessionLoggedSets !== 'undefined' && sessionLoggedSets && Object.values(sessionLoggedSets).some((s) => s && s.logged)))
        || (typeof hasActivePulseTimer === 'function' && hasActivePulseTimer());
      if (!window._userManualArchetype && !_hasInProgressWorkout && typeof loadDailyArchetype === 'function') {
        if (verdict.archetypeKey === 'option_kb' && !window._userManualKbSubMode && verdict.recommendedKbSubMode) {
          try { localStorage.setItem('pulse_kb_submode', verdict.recommendedKbSubMode); } catch(e) {}
        }
        if (currentArchetypeKey !== verdict.archetypeKey) {
          loadDailyArchetype(verdict.archetypeKey);
        }
      }

      const restrictionBannerHtml = (verdict.activeRestrictionJoints && verdict.activeRestrictionJoints.length > 0 && !verdict.isRest) ? `
<div style="margin-top:8px; padding:6px 10px; border-radius:8px; background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.35); display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:11px; color:#fcd34d; font-weight:700;">
<span>🛡️ ${escapeHtml(_formatJointDomainList(verdict.activeRestrictionJoints))} Guardrail Active • Contraindicated lifts auto-swapped</span>
<span onclick="switchTab('body')" style="text-decoration:underline; cursor:pointer; white-space:nowrap; color:#fde68a;">Manage →</span>
</div>
      ` : '';

      const completed = (typeof getTodayCompletedWorkout === 'function') ? getTodayCompletedWorkout() : null;
      const tomorrowRec = (typeof generateTomorrowRecommendation === 'function')
        ? generateTomorrowRecommendation(completed || null)
        : null;
      if (typeof window !== 'undefined') window._lastTomorrowRec = tomorrowRec;

      if (dot) {
        dot.style.background = completed ? 'var(--primary, #30d158)' : 'var(--primary)';
        dot.style.boxShadow = 'none';
      }
      if (hdrText) {
        if (completed) {
          hdrText.innerText = completed.isRestDay ? "TODAY'S RECOVERY • LOGGED" : "TODAY'S TRAINING COMPLETE";
          hdrText.style.color = "var(--primary, #30d158)";
        } else {
          hdrText.innerText = "TODAY'S TRAINING RECOMMENDATIONS";
          hdrText.style.color = "var(--text-muted)";
        }
      }

      let scaleWeight = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.weightKg)) && Number(window.athleteProfile.weightKg) > 0)
        ? Number(window.athleteProfile.weightKg)
        : null;
      let bodyFatPct = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.bodyFatPct)) && Number(window.athleteProfile.bodyFatPct) > 0)
        ? Number(window.athleteProfile.bodyFatPct)
        : null;
      let leanMass = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.leanMassKg)) && Number(window.athleteProfile.leanMassKg) > 0)
        ? Number(window.athleteProfile.leanMassKg)
        : null;
      let fatToLose = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.fatToLoseKg)))
        ? Number(window.athleteProfile.fatToLoseKg)
        : null;
      let targetWeight = (window.athleteProfile && Number.isFinite(Number(window.athleteProfile.targetWeightKg)) && Number(window.athleteProfile.targetWeightKg) > 0)
        ? Number(window.athleteProfile.targetWeightKg)
        : null;

      if (window.BAKED_LIVE_STATE && window.BAKED_LIVE_STATE.renpho) {
        const r = window.BAKED_LIVE_STATE.renpho;
        if (r.weight_kg != null && Number.isFinite(Number(r.weight_kg)) && Number(r.weight_kg) > 0) scaleWeight = Number(r.weight_kg);
        if (r.body_fat_pct != null && Number.isFinite(Number(r.body_fat_pct)) && Number(r.body_fat_pct) > 0) bodyFatPct = Number(r.body_fat_pct);
        if (r.lean_mass_kg != null && Number.isFinite(Number(r.lean_mass_kg)) && Number(r.lean_mass_kg) > 0) leanMass = Number(r.lean_mass_kg);
        if (r.fat_to_lose_kg != null && Number.isFinite(Number(r.fat_to_lose_kg))) fatToLose = Number(r.fat_to_lose_kg);
        if (r.target_weight_at_15pct != null && Number.isFinite(Number(r.target_weight_at_15pct)) && Number(r.target_weight_at_15pct) > 0) targetWeight = Number(r.target_weight_at_15pct);
      }

      // Compact context pill strips
      const f = verdict.todayFeeling;
      const g = verdict.todayGearMode;
      const t = verdict.todayTimeMode;

      const pillActiveStyle = "background:var(--primary); color:#000; font-weight:800; border-color:var(--primary);";
      const pillInactiveStyle = "background:rgba(255,255,255,0.05); color:var(--text-secondary); border-color:rgba(255,255,255,0.12);";

      const _holidayTodayState = (typeof getHolidayModeState === 'function') ? getHolidayModeState() : null;
      const _holidayPillHtml = (_holidayTodayState && _holidayTodayState.active_today)
        ? `<button type="button" class="holiday-today-pill" onclick="switchTab('fuel'); if(typeof switchFuelView==='function') switchFuelView('plan');">🎄 ${typeof escapeHtml === 'function' ? escapeHtml(_holidayTodayState.label || 'Holiday Mode') : 'Holiday Mode'} • Food Tracking Paused →</button>`
        : '';

      const contextPillsHtml = `
<div style="margin-bottom:10px; display:flex; flex-direction:column; gap:6px;">
${_holidayPillHtml}
          
<div style="display:flex; gap:6px; overflow-x:auto; padding-bottom:2px;">
<button type="button" class="header-pill-btn" onclick="setTodayContext('feeling', 'fresh')" style="flex:1; min-height:30px; font-size:11px; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap; ${f === 'fresh' ? pillActiveStyle : pillInactiveStyle}">
              ⚡ Feeling Fresh
</button>
<button type="button" class="header-pill-btn" onclick="setTodayContext('feeling', 'normal')" style="flex:1; min-height:30px; font-size:11px; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap; ${f === 'normal' ? pillActiveStyle : pillInactiveStyle}">
              ⚖️ As Metrics Say
</button>
<button type="button" class="header-pill-btn" onclick="setTodayContext('feeling', 'beat_up')" style="flex:1; min-height:30px; font-size:11px; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap; ${f === 'beat_up' ? pillActiveStyle : pillInactiveStyle}">
              🪫 Sore / Plan B
</button>
</div>
${f === 'beat_up' ? (() => {
  const activeDoms = getTodayDomsGroups();
  const domsChips = [
    { k: 'quads', l: 'Quads' },
    { k: 'hamstrings', l: 'Hams/Glutes' },
    { k: 'chest', l: 'Chest/Tris' },
    { k: 'back', l: 'Back/Lats' },
    { k: 'shoulders', l: 'Shoulders' }
  ];
  return `
<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap; padding:5px 7px; border-radius:7px; background:rgba(245,158,11,0.08); border:1px solid rgba(245,158,11,0.28);">
<span style="font-size:10px; font-weight:800; color:#fde68a;">Sore muscles:</span>
${domsChips.map(c => {
  const on = activeDoms.includes(c.k);
  return `<button type="button" onclick="toggleTodayDomsGroup('${c.k}')" style="padding:2px 7px; font-size:10px; font-weight:800; border-radius:5px; cursor:pointer; border:1px solid ${on ? 'var(--primary)' : 'rgba(255,255,255,0.16)'}; background:${on ? 'var(--primary)' : 'rgba(255,255,255,0.05)'}; color:${on ? '#000' : '#e2e8f0'};">${c.l}</button>`;
}).join('')}
</div>`;
})() : ''}

          
<div style="display:flex; gap:6px; align-items:center; overflow-x:auto; padding-bottom:2px;">
<button type="button" class="header-pill-btn" onclick="setTodayContext('gear', 'gym')" style="flex:1; min-height:30px; font-size:11px; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap; ${g === 'gym' ? pillActiveStyle : pillInactiveStyle}">
              🏋️ Gym
</button>
<button type="button" class="header-pill-btn" onclick="setTodayContext('gear', 'kb')" style="flex:1; min-height:30px; font-size:11px; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap; ${g === 'kb' ? pillActiveStyle : pillInactiveStyle}">
              🔔 KB
</button>
<button type="button" class="header-pill-btn" onclick="setTodayContext('gear', 'bodyweight')" style="flex:1; min-height:30px; font-size:11px; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap; ${g === 'bodyweight' ? pillActiveStyle : pillInactiveStyle}">
              🤸 Bodyweight
</button>
<div style="width:1px; height:18px; background:rgba(255,255,255,0.15); margin:0 2px;"></div>
<button type="button" class="header-pill-btn" onclick="setTodayContext('time', '20m')" style="min-height:30px; font-size:11px; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap; ${t === '20m' ? pillActiveStyle : pillInactiveStyle}">
              ⏱ 20m
</button>
<button type="button" class="header-pill-btn" onclick="setTodayContext('time', '35m')" style="min-height:30px; font-size:11px; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap; ${t === '35m' ? pillActiveStyle : pillInactiveStyle}">
              ⏱ 35m
</button>
<button type="button" class="header-pill-btn" onclick="setTodayContext('time', '45m')" style="min-height:30px; font-size:11px; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap; ${t === '45m' ? pillActiveStyle : pillInactiveStyle}">
              ⏱ 45m
</button>
</div>
</div>
      `;

      // Read-only 72h Muscle Recovery Map for Vitals subview
      const vitalsRecoveryHtml = `
<details data-details-key="today_72h_recovery" style="background:#0d0f14; border:1px solid rgba(255,255,255,0.06); border-radius:10px; overflow:hidden;">
<summary style="font-size:11.5px; font-weight:700; color:var(--text-secondary); padding:10px 12px; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;">
<span>🔬 View Full Biometrics, 72h Load &amp; Muscle Recovery Map</span>
<span style="font-size:11.5px; color:var(--text-muted);">▾</span>
</summary>
<div style="padding:10px 12px; font-size:11px; color:#a1a1aa; line-height:1.5; border-top:1px solid rgba(255,255,255,0.05); display:flex; flex-direction:column; gap:6px;">
<div>• <strong>Biometrics:</strong> Sleep ${verdict.sleepScore} (${verdict.sleepDuration}) • Body Battery ${verdict.bodyBattery}% • Readiness ${verdict.readiness} • RHR ${verdict.restingHr != null ? `${verdict.restingHr} bpm` : '--'}</div>
<div>• <strong>Cumulative Workload:</strong> ${verdict.consecutiveDays} consecutive training days • ~${verdict.burn72h} kcal burned across last 72 hours (${verdict.workoutsLast4Days} workouts in 4 days) • Today active burn: ${verdict.activeCaloriesToday} kcal</div>
<div style="background:rgba(255,255,255,0.02); padding:8px; border-radius:6px; border:1px solid rgba(255,255,255,0.04); margin-top:2px;">
<div style="font-weight:700; color:#fff; margin-bottom:3px; text-transform:uppercase; font-size:10px; letter-spacing:0.04em;">Muscle Recovery Map:</div>
<div>• Upper Push: <strong style="color:${verdict.muscleStatus.upperPush.includes('Fatigued') ? '#f59e0b' : 'var(--primary)'};">${verdict.muscleStatus.upperPush}</strong></div>
<div>• Upper Pull: <strong style="color:${verdict.muscleStatus.upperPull.includes('Fatigued') ? '#f59e0b' : 'var(--primary)'};">${verdict.muscleStatus.upperPull}</strong></div>
<div>• Lower &amp; Hinge: <strong style="color:${verdict.muscleStatus.lowerHinge.includes('Fatigued') ? '#f59e0b' : 'var(--primary)'};">${verdict.muscleStatus.lowerHinge}</strong></div>
<div>• CNS Recovery: <strong style="color:${verdict.muscleStatus.cns.includes('Debt') ? '#ef4444' : 'var(--primary)'};">${verdict.muscleStatus.cns}</strong></div>
</div>
<div>• <strong>Body Recomp Target:</strong> Current ${scaleWeight != null ? scaleWeight : '--'} kg (${bodyFatPct != null ? bodyFatPct : '--'}% BF) ➔ Goal ${targetWeight != null ? targetWeight : '--'} kg (15.0% BF, ${fatToLose != null ? fatToLose : '--'} kg fat to lose, ${leanMass != null ? leanMass : '--'} kg lean mass preserved)</div>
</div>
</details>
      `;

      // 7-Day Recomp Ledger computation (Coach subview)
      const now7 = Date.now();
      const sevenDaysMs = 7 * 24 * 3600 * 1000;
      const allRecentActs = (typeof recentActivitiesData !== 'undefined' && Array.isArray(recentActivitiesData) && recentActivitiesData.length > 0)
        ? recentActivitiesData
        : ((window.BAKED_LIVE_STATE?.garmin?.recent_activities) || []);
      const acts7d = allRecentActs.filter(a => {
        if (!a) return false;
        const rawD = a.rawDate || a.date || '';
        const t = new Date(String(rawD).replace(' ', 'T')).getTime();
        return !isNaN(t) && (now7 - t) <= sevenDaysMs && (now7 - t) >= -86400000;
      });
      const totalActiveBurn7d = acts7d.reduce((s, a) => s + Number(a.calories || 0), 0);
      const avgActiveBurn7d = Math.round(totalActiveBurn7d / 7);
      const _toDayKey = (rawVal) => {
        if (!rawVal) return '';
        const dt = new Date(String(rawVal).replace(' ', 'T'));
        if (!isNaN(dt.getTime())) {
          return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        }
        return String(rawVal).slice(0, 10);
      };
      const strengthDates7d = new Set();
      acts7d.forEach(a => {
        const label = `${a.name || ''} ${a.subTitle || a.sub_title || ''} ${a.activity_type_key || ''}`;
        if (/strength|barbell|kettlebell|\bkb\b/i.test(label)) {
          const dk = _toDayKey(a.rawDate || a.date);
          if (dk) strengthDates7d.add(dk);
        }
      });
      try {
        const localSess = JSON.parse(localStorage.getItem('pulse_session_history') || '[]');
        const bakedSess = (window.BAKED_LIVE_STATE && Array.isArray(window.BAKED_LIVE_STATE.session_history))
          ? window.BAKED_LIVE_STATE.session_history
          : [];
        const combinedSess = [];
        if (Array.isArray(localSess)) combinedSess.push(...localSess);
        bakedSess.forEach(bs => {
          if (bs && !combinedSess.some(ls => ls && ls.date === bs.date && ls.title === bs.title)) {
            combinedSess.push(bs);
          }
        });
        combinedSess.forEach(s => {
          if (!s || !s.date) return;
          const sTime = new Date(String(s.date).replace(' ', 'T')).getTime();
          if (isNaN(sTime) || (now7 - sTime) > sevenDaysMs || (now7 - sTime) < -86400000) return;
          const hasLoggedWork = Number(s.setsLogged || 0) > 0 || (s.details && typeof s.details === 'object' && Object.keys(s.details).length > 0);
          if (!hasLoggedWork) return;
          const presetKey = String(s.preset || '').toLowerCase();
          const detailKeys = (s.details && typeof s.details === 'object') ? Object.keys(s.details).join(' ') : '';
          const isStrSession = ['gym', 'kb_heavy', 'option_a', 'option_kb'].includes(presetKey)
            || /strength|barbell|kettlebell|option\s*(a|kb)|\bkb\b/i.test(`${s.title || ''} ${detailKeys}`);
          if (isStrSession) {
            const dk = _toDayKey(s.date);
            if (dk) strengthDates7d.add(dk);
          }
        });
      } catch(e) {}
      const strengthSessions7d = strengthDates7d.size;
      const targetDeficit = Number(window.BAKED_LIVE_STATE?.nutrition?.deficit || 350);
      const weeklyFatLossEstG = Math.round(((targetDeficit + Math.round(avgActiveBurn7d * 0.25)) * 7) / 7.7);

      const scorecard = computeWeeklyHybridScorecard(verdict);
      const meso = computeLocalMesocycleStatus();
      const habits = getTodayDailyHabits();
      const habitItems = [
        { k: 'creatine', label: '💊 Creatine 5g' },
        { k: 'electrolytes', label: '💧 Electrolytes' },
        { k: 'mobility', label: '🧘 5m Mobility' }
      ];
      const weeklyScorecardHtml = `
<div style="padding:10px 12px; background:rgba(255,255,255,0.03); border:1px solid rgba(0,229,255,0.2); border-radius:10px;">
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
<strong style="font-size:11px; color:#fff; letter-spacing:0.04em;">🗓 WEEKLY HYBRID SCORECARD • ZERO-GUILT LEDGER</strong>
<span style="font-size:10.5px; font-weight:800; color:${scorecard.scorePct >= 75 ? '#34d399' : 'var(--primary)'};">${scorecard.scorePct}% Week Score</span>
</div>
<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-top:7px; text-align:center;">
<div style="background:rgba(0,0,0,0.28); padding:5px 4px; border-radius:7px; border:1px solid rgba(255,255,255,0.06);">
<div style="font-size:9px; color:var(--text-muted); font-weight:700;">STRENGTH</div>
<div style="font-size:12px; font-weight:800; color:${scorecard.strengthCount >= 3 ? '#34d399' : '#fff'}; margin-top:1px;">${scorecard.strengthCount} / 3</div>
</div>
<div style="background:rgba(0,0,0,0.28); padding:5px 4px; border-radius:7px; border:1px solid rgba(255,255,255,0.06);">
<div style="font-size:9px; color:var(--text-muted); font-weight:700;">CONDITIONING</div>
<div style="font-size:12px; font-weight:800; color:${scorecard.conditioningCount >= 2 ? '#34d399' : '#fff'}; margin-top:1px;">${scorecard.conditioningCount} / 2</div>
</div>
<div style="background:rgba(0,0,0,0.28); padding:5px 4px; border-radius:7px; border:1px solid rgba(255,255,255,0.06);">
<div style="font-size:9px; color:var(--text-muted); font-weight:700;">7D PROTEIN</div>
<div style="font-size:12px; font-weight:800; color:var(--cyan); margin-top:1px;">${scorecard.avgProtein7d != null ? `${scorecard.avgProtein7d}g` : '--'}</div>
</div>
</div>
<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-top:8px; padding-top:7px; border-top:1px solid rgba(255,255,255,0.06); text-align:center;">
<div>
<div style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase; font-weight:700;">7d Active Burn</div>
<div style="font-size:11.5px; font-weight:800; color:var(--primary); margin-top:1px;">${totalActiveBurn7d.toLocaleString()} kcal <span style="font-size:9.5px; color:var(--text-muted);">(${avgActiveBurn7d}/d)</span></div>
</div>
<div>
<div style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase; font-weight:700;">7d Strength</div>
<div style="font-size:11.5px; font-weight:800; color:${strengthSessions7d >= 3 ? '#10b981' : '#fbbf24'}; margin-top:1px;">${strengthSessions7d} / 3 Sessions</div>
</div>
<div>
<div style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase; font-weight:700;">7d Deficit Pace</div>
<div style="font-size:11.5px; font-weight:800; color:#c4b5fd; margin-top:1px;">-${targetDeficit}/d (~${weeklyFatLossEstG}g/wk)</div>
</div>
</div>
<div style="margin-top:7px; display:flex; flex-wrap:wrap; gap:5px; align-items:center; font-size:10.5px; color:var(--text-secondary);">
<span style="font-weight:700; color:var(--text-muted);">Lookahead:</span>
${scorecard.lookahead.map(d => `<span style="padding:2px 6px; border-radius:5px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:#e2e8f0;"><strong>${escapeHtml(d.day)}:</strong> ${escapeHtml(d.plan)}</span>`).join('')}
</div>
<div style="margin-top:7px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.06); display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
<span style="font-size:10px; color:${meso.deload_active ? '#fbbf24' : (meso.deload_recommended ? '#f59e0b' : 'var(--text-muted)')}; font-weight:700;">
🧱 Block Week ${meso.block_week}/4${meso.deload_active ? ' • DELOAD ACTIVE (-10%)' : (meso.deload_recommended ? ' • Deload Advised' : '')}
</span>
<button type="button" id="btnDeloadToggle" onclick="toggleDeloadWeek()" style="padding:2px 7px; font-size:10px; font-weight:800; border-radius:5px; cursor:pointer; border:1px solid ${meso.deload_active ? '#f59e0b' : 'rgba(255,255,255,0.16)'}; background:${meso.deload_active ? 'rgba(245,158,11,0.22)' : 'rgba(255,255,255,0.05)'}; color:${meso.deload_active ? '#fcd34d' : 'var(--text-secondary)'};">${meso.deload_active ? '🧪 Deload ON' : '🧪 Deload Week'}</button>
</div>
<div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:5px; align-items:center;">
<span style="font-size:10px; font-weight:700; color:var(--text-muted);">Baseline:</span>
${habitItems.map(h => {
  const on = habits[h.k];
  const st = getDailyHabitStreak(h.k);
  return `<button type="button" onclick="toggleDailyHabit('${h.k}')" style="padding:2px 7px; font-size:10px; font-weight:800; border-radius:5px; cursor:pointer; border:1px solid ${on ? 'rgba(16,185,129,0.55)' : 'rgba(255,255,255,0.14)'}; background:${on ? 'rgba(16,185,129,0.18)' : 'rgba(255,255,255,0.04)'}; color:${on ? '#34d399' : '#cbd5e1'};">${h.label}${st > 0 ? ` (${st}d)` : ''}</button>`;
}).join('')}
</div>
</div>
      `;

      // Slim continuous Daily Steps bar (remains visible on Action outside collapsed completed workout)
      const dailyStepsOnlyHtml = `
<div style="margin-top:8px; padding:8px 11px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.07); border-radius:9px;">
<div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; margin-bottom:5px;">
<span style="color:var(--text-secondary); font-weight:700;">👣 Daily Total Steps: <strong style="color:#fff;">${verdict.stepsToday.toLocaleString()}</strong> / 12,000</span>
<span style="color:${verdict.stepsRemaining === 0 ? '#10b981' : 'var(--primary)'}; font-weight:800;">
              ${verdict.stepsRemaining === 0 ? '✓ 12k Goal Hit' : `${verdict.stepsRemaining.toLocaleString()} left`}
</span>
</div>
<div style="width:100%; height:5px; background:rgba(255,255,255,0.07); border-radius:999px; overflow:hidden;">
<div style="width:${verdict.stepPct}%; height:100%; background:linear-gradient(90deg, #00F0FF, #3B82F6); border-radius:999px;"></div>
</div>
</div>
      `;

      const closeoutObj = _buildIntradayAndEveningCloseout(verdict, completed);

      const sessCount = completed ? (completed.isRestDay ? 0 : (completed.sessionCount || 1)) : 0;
      const bonusOptionLabel = verdict.burnMoreGuarded
        ? 'Easy Zone 2 walk only (Recovery Guard — no HIIT/strength finishers)'
        : (sessCount >= 2
          ? (verdict.stepsRemaining >= 2000 ? `Top up ${verdict.stepsRemaining.toLocaleString()} steps (15–20m walk)` : 'Optional 15m core / mobility flush')
          : (verdict.stepsRemaining >= 3500 ? 'Add 30–40m brisk walk or second session' : 'Add 25m strength / KB finisher'));
      const bonusKcalVal = verdict.burnMoreGuarded
        ? 150
        : (sessCount >= 2 ? (verdict.stepsRemaining >= 2000 ? 150 : 120) : (verdict.secondSession ? verdict.secondSession.targetBurn : 280));

      const opt1BtnLabel = verdict.burnMoreGuarded
        ? 'Load Zone 2 Walk ➔'
        : ((verdict.roomForMore && verdict.secondSession)
          ? 'Load 2nd Session ➔'
          : (sessCount >= 2 ? 'Load Walk / Flush ➔' : (verdict.stepsRemaining >= 3500 ? 'Load Walk / Session ➔' : 'Load Finisher ➔')));
      const pTrim = verdict.plateauTrim || ((typeof getPlateauKcalTrimState === 'function') ? getPlateauKcalTrimState() : { active: false, trim_kcal: 0, applied_today: false, scheduled_future: false });
      const pRemoval = (typeof evaluatePlateauTrimRemovalSignal === 'function')
        ? evaluatePlateauTrimRemovalSignal()
        : { shouldRemove: false, code: null, tone: 'none', badge: '', reason: '' };
      const remColor = pRemoval.tone === 'danger' ? '#fca5a5' : (pRemoval.tone === 'success' ? '#6ee7b7' : '#fcd34d');
      const remBg = pRemoval.tone === 'danger' ? 'rgba(239,68,68,0.12)' : (pRemoval.tone === 'success' ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)');
      const remBorder = pRemoval.tone === 'danger' ? 'rgba(239,68,68,0.42)' : (pRemoval.tone === 'success' ? 'rgba(16,185,129,0.42)' : 'rgba(245,158,11,0.42)');
      const plateauRemovalHtml = (pTrim.active && pRemoval.shouldRemove) ? `
<div id="todayPlateauTrimRemovalCard" style="margin-top:8px; padding:10px 12px; background:${remBg}; border:1px solid ${remBorder}; border-radius:10px;">
<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
<strong style="font-size:10.5px; color:${remColor}; text-transform:uppercase; letter-spacing:0.04em;">${escapeHtml(pRemoval.badge)} • Remove -${pTrim.trim_kcal} kcal Cut</strong>
</div>
<div style="font-size:11.5px; color:#e2e8f0; margin-top:4px; line-height:1.4;">${escapeHtml(pRemoval.reason)}</div>
<button type="button" id="btnTodayRestoreNormalTarget" onclick="clearPlateauEatLessLever()" style="margin-top:7px; width:100%; padding:7px 10px; font-size:11px; font-weight:800; background:rgba(255,255,255,0.14); color:#fff; border:1px solid ${remBorder}; border-radius:6px; cursor:pointer;">Restore Normal Target</button>
</div>
      ` : '';

      const alreadyPastTighterCap = verdict.consumedCals >= verdict.tighterCalTarget;
      const opt2Header = pTrim.active
        ? (pTrim.applied_today ? '✓ Option 2: Eat Less Active' : '✓ Option 2: Starts Tomorrow')
        : 'Option 2: Eat Less';
      const opt2Headline = pTrim.active
        ? (pTrim.applied_today ? `-${pTrim.trim_kcal} kcal/d (~${verdict.tighterCalTarget.toLocaleString()} kcal)` : `-${pTrim.trim_kcal} kcal/d from ${pTrim.effective_from || 'tomorrow'}`)
        : (alreadyPastTighterCap ? '-250 kcal/d From Tomorrow' : `Cap ~${verdict.tighterCalTarget.toLocaleString()} kcal`);
      const opt2Sub = pTrim.active
        ? (pTrim.applied_today ? 'Active today & going forwards (Protein locked)' : `Today already at ${verdict.consumedCals.toLocaleString()} kcal — active going forwards`)
        : (alreadyPastTighterCap ? `Already at ${verdict.consumedCals.toLocaleString()} kcal today — applies from tomorrow onwards` : `-250 kcal today & onwards (${verdict.consumedCals.toLocaleString()} logged)`);
      const opt2BtnLabel = pTrim.active
        ? (pTrim.applied_today ? 'Undo -250 kcal Cut' : 'Cancel Tomorrow Cut')
        : (alreadyPastTighterCap ? 'Start Tomorrow (-250) ➔' : 'Apply -250 kcal Cut ➔');
      const opt2CardStyle = pTrim.active
        ? 'background:rgba(16,185,129,0.10); border:1px solid rgba(16,185,129,0.42); border-radius:8px; padding:8px; cursor:pointer;'
        : 'background:rgba(139,92,246,0.08); border:1px solid rgba(139,92,246,0.28); border-radius:8px; padding:8px; cursor:pointer;';
      const opt2BtnStyle = pTrim.active
        ? 'margin-top:6px; width:100%; padding:5px 6px; font-size:10.5px; font-weight:800; background:rgba(16,185,129,0.22); color:#a7f3d0; border:1px solid rgba(16,185,129,0.5); border-radius:5px; cursor:pointer;'
        : 'margin-top:6px; width:100%; padding:5px 6px; font-size:10.5px; font-weight:800; background:rgba(139,92,246,0.25); color:#fff; border:1px solid rgba(139,92,246,0.45); border-radius:5px; cursor:pointer;';

      const plateauDualHtml = `${plateauRemovalHtml}${(verdict.isPlateaued || verdict.roomForMore) ? `
<div style="margin-top:8px; padding:10px; background:rgba(245,158,11,0.06); border:1px solid rgba(245,158,11,0.25); border-radius:10px;">
<div style="font-size:10.5px; font-weight:800; color:#fbbf24; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:6px;">
            ⚖️ ${verdict.isPlateaued && verdict.trendDays >= 3 ? `Weight/BF Plateau (${verdict.weightDeltaKg >= 0 ? '+' : ''}${verdict.weightDeltaKg}kg over ${verdict.trendDays}d)` : `Goal Runway (${scaleWeight}kg / ${bodyFatPct}% → 15.0%)`} • Pick Your Lever
</div>
<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
<div onclick="applyPlateauBurnMoreLever()" style="background:rgba(0,229,255,0.07); border:1px solid rgba(0,229,255,0.25); border-radius:8px; padding:8px; cursor:pointer;">
<div style="font-size:10px; font-weight:800; color:var(--primary); text-transform:uppercase;">${verdict.burnMoreGuarded ? '🛡️ Option 1: Easy Walk' : 'Option 1: Burn More'}</div>
<div style="font-size:11.5px; font-weight:700; color:#fff; margin-top:2px;">+${bonusKcalVal} kcal Output</div>
<div style="font-size:10px; color:var(--text-muted); margin-top:2px; line-height:1.35;">${bonusOptionLabel}</div>
<button type="button" id="btnPlateauBurnMore" onclick="event.stopPropagation(); applyPlateauBurnMoreLever()" style="margin-top:6px; width:100%; padding:5px 6px; font-size:10.5px; font-weight:800; background:var(--primary); color:#000; border:none; border-radius:5px; cursor:pointer;">${opt1BtnLabel}</button>
</div>
<div onclick="applyPlateauEatLessLever()" style="${opt2CardStyle}">
<div style="font-size:10px; font-weight:800; color:${pTrim.active ? '#6ee7b7' : '#c4b5fd'}; text-transform:uppercase;">${opt2Header}</div>
<div style="font-size:11.5px; font-weight:700; color:#fff; margin-top:2px;">${opt2Headline}</div>
<div style="font-size:10px; color:var(--text-muted); margin-top:2px; line-height:1.35;">${opt2Sub}</div>
<button type="button" id="btnPlateauEatLess" onclick="event.stopPropagation(); applyPlateauEatLessLever()" style="${opt2BtnStyle}">${opt2BtnLabel}</button>
${pTrim.active ? `<div style="margin-top:5px; text-align:center;"><a href="#" onclick="event.preventDefault(); event.stopPropagation(); switchTab('fuel'); if(typeof window.scrollTo==='function'){try{window.scrollTo({top:0,behavior:'smooth'});}catch(e){}}" style="font-size:10px; font-weight:700; color:#c4b5fd; text-decoration:underline;">View Fuel Target ➔</a></div>` : ''}
</div>
</div>
</div>
      ` : ''}`;

      const writeSlots = () => {
        if (completed && verdict.roomForMore && verdict.secondSession) {
          if (hdrText) {
            hdrText.innerText = "TODAY'S TRAINING • ROOM FOR MORE";
            hdrText.style.color = "var(--primary)";
          }
          const sec = verdict.secondSession;
          slot.innerHTML = `
            ${contextPillsHtml}
<div class="card" style="padding:14px; background:var(--surface-card, #14161e); border:1px solid rgba(0,229,255,0.4); border-radius:12px; box-shadow:0 4px 20px rgba(0,0,0,0.35);">
<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
<span style="font-size:10px; font-weight:800; color:#000; background:var(--primary); padding:3px 8px; border-radius:4px; text-transform:uppercase; letter-spacing:0.04em;">
                ⚡ LIGHT AM (${completed.calories} kcal) • ROOM FOR MORE
</span>
</div>
<div style="font-size:16px; font-weight:800; color:#fff; margin-top:8px; font-family:var(--font-sans);">
              Second Session: ${escapeHtml(sec.title)}
</div>
<div style="font-size:12px; color:#d4d4d8; line-height:1.45; margin-top:5px;">
              ${sec.reason}
</div>
            ${restrictionBannerHtml}
<div style="display:flex; gap:8px; margin-top:12px; flex-wrap:wrap;">
<button type="button" class="btn-action-primary" onclick="openWorkoutTabFromVerdict()" style="flex:2; min-width:190px; height:44px; font-size:12.5px; font-weight:800; background:var(--primary); color:#000; box-shadow:0 0 15px rgba(0,229,255,0.25); cursor:pointer;">
                ▶ Open Second Session (~${sec.durationMin}m) ➔
</button>
<button type="button" class="btn-action-primary" onclick="viewCompletedWorkoutBreakdown()" style="flex:1; min-width:120px; height:44px; font-size:11.5px; font-weight:700; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.15); color:#fff; cursor:pointer;">
                AM Log (${completed.calories})
</button>
</div>
<div style="text-align:center; margin-top:10px;">
<span style="font-size:10.5px; color:var(--text-muted); text-decoration:underline; cursor:pointer;" onclick="toggleWorkoutCompleteManual(true, 'workout')">
                ✓ I'm Done for Today (Mark Complete)
</span>
</div>
</div>
            ${dailyStepsOnlyHtml}
            ${plateauDualHtml}
          `;
        } else if (completed) {
          const isRestDone = Boolean(completed.isRestDay);
          const proteinTarget = (window.BAKED_LIVE_STATE?.nutrition?.protein_target_g) || 200;
          const badgeLabel = isRestDone
            ? '🧘 REST / RECOVERY DAY LOGGED'
            : (sessCount >= 2
              ? `✓ ${sessCount} SESSIONS LOGGED TODAY (${completed.calories} KCAL)`
              : (verdict.bankingForTomorrow
                  ? (verdict.tomorrowIsHeavyStrength ? '🛡️ RECOVERY COMPLETE • BANKING FOR TOMORROW' : '✓ RECOVERY COMPLETE')
                  : `✓ TODAY'S TRAINING COMPLETE`));
          if (hdrText) {
            hdrText.innerText = isRestDone
              ? "TODAY'S RECOVERY • LOGGED"
              : (sessCount >= 2
                ? `TODAY'S TRAINING • ${sessCount} SESSIONS COMPLETE`
                : (verdict.bankingForTomorrow ? "TODAY'S RECOVERY • COMPLETE" : "TODAY'S TRAINING COMPLETE"));
            hdrText.style.color = "var(--primary, #30d158)";
          }

          const tomorrowProtectionHtml = verdict.tomorrowProtectionNote
            ? `<div id="tomorrowProtectionCallout" style="margin-top:9px; padding:9px 11px; border-radius:8px; background:rgba(0,229,255,0.08); border:1px solid rgba(0,229,255,0.28); font-size:11.5px; color:#e0f7fa; line-height:1.45;">
                <strong>🛡️ Protecting Tomorrow's Session:</strong> ${escapeHtml(verdict.tomorrowProtectionNote)}
              </div>`
            : '';

          const sessionChipsHtml = (Array.isArray(completed.sessionSummaries) && completed.sessionSummaries.length > 1)
            ? `<div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:4px;">
                ${completed.sessionSummaries.map((s, idx) => `
<span style="font-size:10.5px; font-weight:700; color:${idx === 0 ? 'var(--primary)' : 'var(--cyan)'}; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); padding:3px 8px; border-radius:6px;">
                    Session ${idx + 1}: ${escapeHtml(s.title)} (${s.durationMin}m • ${s.calories} kcal)
</span>
                `).join('')}
</div>`
            : '';

          const durVal = completed.durationMin != null ? completed.durationMin : 45;
          const calVal = completed.calories != null ? completed.calories : 320;
          const summaryMetaHtml = isRestDone
            ? ''
            : `<div style="font-size:11px; color:var(--text-muted);">${sessCount} ${sessCount === 1 ? 'session' : 'sessions'} • ${durVal}m • ${calVal} kcal</div>`;

          slot.innerHTML = `
<details data-details-key="today_completed_workout" class="today-completed-details">
<summary class="today-completed-summary">
<div style="display:flex; flex-direction:column; gap:4px; min-width:0; flex:1;">
<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
<span style="font-size:9.5px; font-weight:800; color:var(--primary, #30d158); background:rgba(48,209,88,0.12); border:1px solid rgba(48,209,88,0.3); padding:2px 7px; border-radius:4px; text-transform:uppercase; letter-spacing:0.04em;">
                    ${badgeLabel}
</span>
</div>
<div style="font-size:14.5px; font-weight:800; color:#fff; font-family:var(--font-sans); line-height:1.25;">
                  ${escapeHtml(completed.title || 'Completed Session')}
</div>
                ${summaryMetaHtml}
</div>
<span class="today-completed-chevron" aria-hidden="true">▾</span>
</summary>
<div class="today-completed-body">
              ${sessionChipsHtml}
<div style="font-size:12px; color:#d4d4d8; line-height:1.45;">
                ${isRestDone
                  ? `Rest / recovery day logged. Lock in your ${proteinTarget}g protein anchor and restorative sleep so tomorrow's readiness rebounds cleanly.`
                  : `You've completed <strong>${sessCount} ${sessCount === 1 ? 'session' : 'sessions'}</strong> totaling <strong>${durVal}m</strong> (<strong>${calVal} kcal</strong> active burn) today. Lock in your ${proteinTarget}g protein anchor and recovery so lean mass rebuilds cleanly.`}
</div>
              ${tomorrowProtectionHtml}
<div style="margin-top:6px;">${contextPillsHtml}</div>
<div style="display:flex; gap:8px; margin-top:4px; flex-wrap:wrap;">
                ${isRestDone ? '' : `<button type="button" class="btn-action-primary" onclick="viewCompletedWorkoutBreakdown()" style="flex:1; min-width:150px; height:42px; font-size:12px; font-weight:700; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.15); color:#fff; display:inline-flex; align-items:center; justify-content:center; gap:6px; cursor:pointer;">View Logged Sessions (${sessCount}) ➔</button>`}
<button type="button" class="btn-action-primary" onclick="if (typeof switchTodayView === 'function') switchTodayView('coach', 'tomorrowForecastCard');" style="flex:1; min-width:170px; height:42px; font-size:12px; font-weight:700; background:rgba(0,229,255,0.12); border:1px solid rgba(0,229,255,0.3); color:var(--primary); display:inline-flex; align-items:center; justify-content:center; gap:6px; cursor:pointer;">
                  Open Tomorrow's Focus ➔
</button>
</div>
<div style="text-align:center; margin-top:6px;">
<span style="font-size:10.5px; color:var(--text-muted); text-decoration:underline; cursor:pointer;" onclick="toggleWorkoutCompleteManual(false)">
                  ↺ Log Another Session
</span>
</div>
</div>
</details>
            ${dailyStepsOnlyHtml}
            ${plateauDualHtml}
          `;
        } else {
          // NOT completed
          const ctaButtonsHtml = verdict.isRest
            ? `
<div style="display:flex; gap:8px; margin-top:12px; flex-wrap:wrap;">
<button type="button" class="btn-action-primary" onclick="toggleWorkoutCompleteManual(true, 'rest')" style="flex:1; min-width:160px; height:42px; font-size:12px; font-weight:800; background:var(--primary); color:#000; cursor:pointer;">
                ✓ Log Rest Day
</button>
<button type="button" class="btn-action-primary" onclick="openWorkoutTabFromVerdict()" style="flex:1; min-width:160px; font-size:12px; font-weight:700; background:rgba(255,255,255,0.08); color:#fff; border:1px solid rgba(255,255,255,0.12); cursor:pointer;">
                Open Recovery Options →
</button>
</div>
            `
            : `
<button type="button" class="btn-action-primary" onclick="openWorkoutTabFromVerdict()" style="height:44px; font-size:13px; font-weight:800; width:100%; margin-top:12px; background:var(--primary); color:#000; box-shadow:0 0 15px rgba(0,229,255,0.25); cursor:pointer;">
<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="display:inline-block; vertical-align:middle; margin-right:4px;"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
              Open Recommended Workouts →
</button>
<div style="text-align:center; margin-top:8px;">
<span style="font-size:10.5px; color:var(--text-muted); text-decoration:underline; cursor:pointer;" onclick="toggleWorkoutCompleteManual(true, 'workout')">
              ✓ Mark Today Complete
</span>
</div>
            `;

          slot.innerHTML = `
            ${contextPillsHtml}
<div class="card" style="padding:14px; background:var(--surface-card, #14161e); border:1px solid rgba(0,229,255,0.3); border-radius:12px; box-shadow:0 4px 20px rgba(0,0,0,0.35);">
<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
<span style="font-size:10px; font-weight:800; color:var(--primary); background:var(--primary-dim); padding:3px 8px; border-radius:4px; text-transform:uppercase; letter-spacing:0.04em;">
                ${verdict.badge}
</span>
</div>
<div style="font-size:16px; font-weight:800; color:#fff; margin-top:8px; font-family:var(--font-sans);">
              ${verdict.title}
</div>
<div style="font-size:12px; color:#d4d4d8; line-height:1.45; margin-top:5px;">
              ${verdict.goldfishReason}
</div>
            ${restrictionBannerHtml}
            ${ctaButtonsHtml}
</div>
            ${dailyStepsOnlyHtml}
            ${plateauDualHtml}
          `;
        }

        // Populate Action 2-line Evening Close-Out & Tomorrow Preview strip
        const actionPreviewSlot = document.getElementById('todayActionCloseoutPreviewSlot');
        if (actionPreviewSlot) {
          actionPreviewSlot.innerHTML = _buildActionCloseoutPreviewHtml(closeoutObj.headline, tomorrowRec);
        }

        // Populate Coach subview slots
        const scorecardSlot = document.getElementById('todayCoachScorecardSlot');
        if (scorecardSlot) {
          scorecardSlot.innerHTML = weeklyScorecardHtml;
        }
        const coachCloseoutSlot = document.getElementById('todayCoachCloseoutSlot');
        if (coachCloseoutSlot) {
          coachCloseoutSlot.innerHTML = closeoutObj.html;
        }
        const tomorrowSlot = document.getElementById('todayCoachTomorrowSlot');
        if (tomorrowSlot) {
          tomorrowSlot.innerHTML = (typeof renderTomorrowPreviewCard === 'function')
            ? renderTomorrowPreviewCard(completed || null, tomorrowRec)
            : '';
        }

        // Populate Vitals subview 72h recovery slot
        const vitalsRecoverySlot = document.getElementById('todayVitalsRecoverySlot');
        if (vitalsRecoverySlot) {
          vitalsRecoverySlot.innerHTML = vitalsRecoveryHtml;
        }
      };

      if (typeof _withPreservedDetails === 'function') {
        _withPreservedDetails(writeSlots);
      } else {
        writeSlots();
      }

      const coachAssessmentSlot = document.getElementById('todayCoachAssessmentSlot');
      if (coachAssessmentSlot && !coachAssessmentSlot.innerHTML && typeof renderWeeklyCoachReviewCard === 'function') {
        try { renderWeeklyCoachReviewCard(); } catch(e) {}
      }
    }

    function openWorkoutTabFromVerdict() {
      const verdict = computeTodayWorkoutVerdict();
      window._userManualKbSubMode = false;
      _syncGearConfigToMode(verdict.todayGearMode || getTodayGearMode(), { fromBoot: false });
      if (verdict.archetypeKey === 'option_kb' && verdict.recommendedKbSubMode) {
        try { localStorage.setItem('pulse_kb_submode', verdict.recommendedKbSubMode); } catch(e) {}
      }
      switchTab('train');
      switchTrainView('prescribed');
      loadDailyArchetype(verdict.archetypeKey);
      window._userManualArchetype = true;
      updateArchetypeStarBadge(verdict.archetypeKey, verdict.optionLabels);
      requestWakeLock();
      beep(750, 0.08);
      speak((verdict.title || "Workout") + " loaded. Let's work!");
    }

    function applyPlateauBurnMoreLever() {
      const verdict = computeTodayWorkoutVerdict();
      const completed = (typeof getTodayCompletedWorkout === 'function') ? getTodayCompletedWorkout() : null;
      const sessCount = completed ? (completed.sessionCount || 1) : 0;
      let targetArch = verdict.archetypeKey || 'option_b';
      let targetTime = '20m';
      let targetKbSub = null;
      let toastLabel = '';

      if (verdict.burnMoreGuarded) {
        targetArch = 'option_c';
        targetTime = '20m';
        toastLabel = 'Easy Zone 2 Walk (Recovery Guard — no HIIT/strength finisher)';
      } else if (verdict.roomForMore && verdict.secondSession) {
        targetArch = verdict.secondSession.archetypeKey || 'option_b';
        targetTime = Number(verdict.secondSession.durationMin || 25) <= 25 ? '20m' : '35m';
        if (targetArch === 'option_kb') {
          targetKbSub = verdict.secondSession.title && /strength|block/i.test(verdict.secondSession.title) ? 'grinds' : 'flow_2h';
        }
        toastLabel = verdict.secondSession.title || '2nd Session';
      } else if (sessCount >= 2 || verdict.stepsRemaining >= 3500) {
        targetArch = 'option_c';
        targetTime = '20m';
        toastLabel = verdict.stepsRemaining >= 2000
          ? `Zone 2 Walk (${verdict.stepsRemaining.toLocaleString()} steps left)`
          : '15m Core & Mobility Flush';
      } else {
        const gearMode = verdict.todayGearMode || getTodayGearMode();
        const hasKb = gearMode === 'kb' || (typeof gearConfig !== 'undefined' && gearConfig && gearConfig.kettlebell);
        if (hasKb) {
          targetArch = 'option_kb';
          targetKbSub = 'flow_2h';
          toastLabel = '20–25m KB Flow Finisher (+280 kcal)';
        } else {
          targetArch = 'option_b';
          toastLabel = '25m Conditioning Finisher (+280 kcal)';
        }
        targetTime = '20m';
      }

      window._userManualKbSubMode = Boolean(targetKbSub);
      try { localStorage.setItem('pulse_today_time_mode', targetTime); } catch (e) {}
      if (targetKbSub) {
        try { localStorage.setItem('pulse_kb_submode', targetKbSub); } catch (e) {}
      }
      switchTab('train');
      switchTrainView('prescribed');
      loadDailyArchetype(targetArch);
      window._userManualArchetype = true;
      updateArchetypeStarBadge(targetArch, verdict.optionLabels);
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {}
      }
      if (typeof requestWakeLock === 'function') requestWakeLock();
      if (typeof beep === 'function') beep(750, 0.08);
      if (typeof showToast === 'function') showToast(`⚡ Loaded: ${toastLabel}`);
      if (typeof speak === 'function') speak(`${toastLabel} loaded. Let's work!`);
      return { archetypeKey: targetArch, timeMode: targetTime, kbSubMode: targetKbSub, label: toastLabel };
    }
    if (typeof window !== 'undefined') {
      window.applyPlateauBurnMoreLever = applyPlateauBurnMoreLever;
    }

    function launchDynamicWorkout(optionId) {
      const opt = todayWorkoutOptions.find(o => o.id === optionId) || todayWorkoutOptions[0];
      if (!opt) return;
      const rotatedInfo = (typeof getRotatedExercisesForOption === 'function') ? getRotatedExercisesForOption(opt) : { exerciseIds: opt.exerciseIds, rotationNote: null };
      const rawExerciseIds = rotatedInfo.exerciseIds || opt.exerciseIds || [];
      const preferredIds = rawExerciseIds.map((origExId, idx) => resolvePreferredExerciseId(origExId, null, `${opt.id}_${idx}`));
      const activeExerciseIds = (typeof applyJointSafeSwaps === 'function')
        ? applyJointSafeSwaps(preferredIds, preferredIds.length, typeof athleteInjuries !== 'undefined' ? athleteInjuries : {}, typeof gearConfig !== 'undefined' ? gearConfig : null)
        : preferredIds;

      activeWorkoutPlan = activeExerciseIds.map((exId) => {
        const ex = getAllExercises().find(e => e.id === exId) || { id: exId, name: exId, family: "functional", setsCount: 3, rest: "60s" };
        const rx = (typeof getPrescribedLoad === 'function') ? getPrescribedLoad(exId, ex) : { weight: (typeof ex.getBaseWeight === 'function' ? ex.getBaseWeight() : 'Body'), reps: (typeof ex.getBaseReps === 'function' ? ex.getBaseReps() : 8) };
        const targetW = rx.weight;
        const targetR = rx.reps;
        return {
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
      });
      window.activeSessionMeta = {
        id: opt.id,
        title: opt.title,
        preset: opt.preset || currentPreset,
        goal: opt.goal || (typeof currentGoalKey !== 'undefined' ? currentGoalKey : 'recomp')
      };
      currentExIdx = 0;
      const badgeEl = document.getElementById('wPlanBadge');
      if (badgeEl) badgeEl.innerText = opt.title.toUpperCase();
      switchTab('train');
      switchTrainView('prescribed');
      requestWakeLock();
      beep(750, 0.08);
      speak(opt.title + " loaded. Let's work!");
      renderCurrentExercise();
      saveActiveSessionToLocalStorage();
    }

    function startTodayOption(optId) {
      launchDynamicWorkout(optId);
    }

    function toggleWorkoutCompleteManual(isComplete, type = 'workout') {
      const todayIsoDate = typeof getLocalDateStr === 'function' ? getLocalDateStr() : new Date().toISOString().split('T')[0];
      try {
        if (isComplete) {
          localStorage.setItem('pulse_strength_done_today', 'true');
          localStorage.setItem('pulse_workout_completed_date', todayIsoDate);
          if (type === 'rest') {
            localStorage.setItem('pulse_workout_completed_type', 'rest');
            localStorage.setItem('pulse_workout_completed_type_date', todayIsoDate);
          } else {
            localStorage.removeItem('pulse_workout_completed_type');
            localStorage.removeItem('pulse_workout_completed_type_date');
          }
        } else {
          localStorage.setItem('pulse_strength_done_today', 'false');
          localStorage.removeItem('pulse_workout_completed_date');
          localStorage.removeItem('pulse_workout_completed_type');
          localStorage.removeItem('pulse_workout_completed_type_date');
        }
      } catch(e) {}
      beep(isComplete ? 880 : 600, 0.1);
      showToast(isComplete
        ? (type === 'rest' ? 'Rest / recovery day logged. Tomorrow forecast updated.' : "Today's session marked complete. Next-day recommendation generated.")
        : 'Reopened pre-workout prescription mode.');
      renderTodayTrainingRecommendations();
    }
function viewCompletedWorkoutBreakdown() {
      switchTab('train');
      switchTrainView('history');
      setTimeout(() => {
        const firstAct = recentActivitiesData[0];
        if (firstAct) {
          const body = document.getElementById('benefit_body_' + firstAct.id);
          const arrow = document.getElementById('arrow_' + firstAct.id);
          if (body) {
            body.style.display = 'flex';
            if (arrow) arrow.classList.add('open');
            body.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      }, 120);
    }

