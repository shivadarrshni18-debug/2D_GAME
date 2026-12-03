(function (ns) {
  'use strict';

  const STORAGE_KEY = 'reverse_lap_g0568_records_v1';

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function wrapAngle(angle) {
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
  }

  function angleDiff(target, current) {
    return wrapAngle(target - current);
  }

  function distSq(ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    return dx * dx + dy * dy;
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function dot(ax, ay, bx, by) {
    return ax * bx + ay * by;
  }

  function normalize(x, y) {
    const len = Math.hypot(x, y);
    if (len < 1e-8) return { x: 1, y: 0 };
    return { x: x / len, y: y / len };
  }

  /**
   * Closed Catmull-Rom spline interpolation for 4 points at parameter t in [0, 1].
   */
  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return {
      x:
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      y:
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    };
  }

  function formatTime(seconds) {
    const s = Math.max(0, seconds);
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    const hundredths = Math.floor((s - Math.floor(s)) * 100);
    return (
      String(mins).padStart(2, '0') +
      ':' +
      String(secs).padStart(2, '0') +
      '.' +
      String(hundredths).padStart(2, '0')
    );
  }

  function formatScore(score) {
    return Math.max(0, Math.round(score)).toLocaleString('en-US');
  }

  const UNLOCK_KEY = 'reverse_lap_g0568_unlocked_v1';

  function loadRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveRecord(levelId, score, elapsedTime) {
    try {
      const records = loadRecords();
      const prev = records[levelId] || { bestScore: 0, bestTime: null };
      const next = {
        bestScore: Math.max(prev.bestScore || 0, Math.round(score)),
        bestTime:
          prev.bestTime == null
            ? elapsedTime
            : Math.min(prev.bestTime, elapsedTime),
      };
      records[levelId] = next;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      return next;
    } catch (_) {
      return { bestScore: Math.round(score), bestTime: elapsedTime };
    }
  }

  function loadUnlockedLevels(defaultId = 'speed-control') {
    try {
      const raw = localStorage.getItem(UNLOCK_KEY);
      const list = raw ? JSON.parse(raw) : [defaultId];
      if (!Array.isArray(list) || !list.includes(defaultId)) {
        return [defaultId, ...(Array.isArray(list) ? list : [])];
      }
      return list;
    } catch (_) {
      return [defaultId];
    }
  }

  function unlockLevel(levelId, defaultId = 'speed-control') {
    try {
      const list = loadUnlockedLevels(defaultId);
      if (!list.includes(levelId)) {
        list.push(levelId);
        localStorage.setItem(UNLOCK_KEY, JSON.stringify(list));
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  function clearProgressAndRecords() {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(UNLOCK_KEY);
    } catch (_) {
      // Ignore storage restrictions
    }
  }

  ns.Utils = {
    clamp,
    lerp,
    smoothstep,
    wrapAngle,
    angleDiff,
    distSq,
    dist,
    dot,
    normalize,
    catmullRom,
    formatTime,
    formatScore,
    loadRecords,
    saveRecord,
    loadUnlockedLevels,
    unlockLevel,
    clearProgressAndRecords,
  };
})(window.ReverseLap = window.ReverseLap || {});
