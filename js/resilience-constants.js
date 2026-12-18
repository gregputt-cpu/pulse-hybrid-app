(function (root) {
  'use strict';

  const RESILIENCE_METRICS = [
    {
      key: 'broken_sleep',
      label: 'Broken Sleep',
      low_label: 'Slept straight through',
      high_label: "Woke & couldn't settle"
    },
    {
      key: 'deep_fatigue',
      label: 'Deep Fatigue',
      low_label: 'Normal, steady energy',
      high_label: 'Bone-tired / wiped out'
    },
    {
      key: 'push_through_urge',
      label: 'Push-Through Urge',
      low_label: 'Listened & eased off',
      high_label: 'Forced through pain'
    },
    {
      key: 'mask_withdrawal',
      label: 'Mask & Withdrawal',
      low_label: 'Fine around people',
      high_label: 'Heavy masking / done'
    },
    {
      key: 'brain_fog_edge',
      label: 'Brain Fog & Edge',
      low_label: 'Clear and steady',
      high_label: 'Foggy / jumpy / on edge'
    },
    {
      key: 'inner_critic',
      label: 'Inner Critic',
      low_label: 'Cut myself slack',
      high_label: 'Relentless / hated praise'
    }
  ];

  const RESILIENCE_METRIC_KEYS = RESILIENCE_METRICS.map(function (metric) {
    return metric.key;
  });

  const RESILIENCE_BANDS = {
    steady: { key: 'steady', label: 'Steady', min: 6, max: 12 },
    building: { key: 'building', label: 'Building', min: 13, max: 19 },
    high_strain: { key: 'high_strain', label: 'High Strain', min: 20, max: 30 }
  };

  /**
   * Map a total resilience pressure score to its band descriptor.
   * @param {number} score
   * @returns {{ key: 'steady' | 'building' | 'high_strain', label: 'Steady' | 'Building' | 'High Strain' }}
   */
  function getResilienceBand(score) {
    const value = Number(score);
    if (!Number.isFinite(value) || value <= 12) {
      return { key: 'steady', label: 'Steady' };
    }
    if (value <= 19) {
      return { key: 'building', label: 'Building' };
    }
    return { key: 'high_strain', label: 'High Strain' };
  }

  /**
   * Map a single metric rating (1..5) to its semantic pill tone key.
   * @param {number} value
   * @returns {'steady' | 'building' | 'high_strain'}
   */
  function getResiliencePillTone(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 2) {
      return 'steady';
    }
    if (n <= 3) {
      return 'building';
    }
    return 'high_strain';
  }

  const exported = {
    RESILIENCE_METRICS: RESILIENCE_METRICS,
    RESILIENCE_METRIC_KEYS: RESILIENCE_METRIC_KEYS,
    RESILIENCE_BANDS: RESILIENCE_BANDS,
    getResilienceBand: getResilienceBand,
    getResiliencePillTone: getResiliencePillTone
  };

  if (typeof window !== 'undefined') {
    Object.keys(exported).forEach(function (k) {
      window[k] = exported[k];
    });
  } else if (root && typeof root === 'object') {
    Object.keys(exported).forEach(function (k) {
      root[k] = exported[k];
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
