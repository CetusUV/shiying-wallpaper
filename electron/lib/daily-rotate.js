'use strict';

/**
 * 每日轮换工具
 *
 * 目标：同一天内顺序稳定；跨天换一批，且一个周期内不重样。
 *
 * 做法：
 * 1) 用「图源 ID」作种子对整个图池洗一次牌（不含日期，保证顺序只在换周期时变）；
 * 2) 按距 epoch 的天数，每天把起点推进 batchSize 张；
 * 3) 一轮走完（len / batchSize 天）后，用周期号重新洗牌，进入下一轮。
 *
 * 这样每天开头的一屏是全新的图，不会像「每天独立随机」那样连着几天撞车。
 */

const BATCH_SIZE = 8;

/** 本地日期 YYYY-MM-DD（不用 toISOString，避免 UTC 跨天错位） */
function todayKey() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(items, seedText) {
  const rnd = mulberry32(hashSeed(seedText)());
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * @param {Array} items
 * @param {string} sourceId 图源 ID
 * @param {string} [dateKey] 可覆盖日期（用于测试）
 * @returns {Array} 新数组
 */
function rotateDaily(items, sourceId, dateKey = todayKey()) {
  if (!Array.isArray(items) || items.length < 2) return items.slice();

  const len = items.length;
  const dayNum = Math.floor(new Date(dateKey + 'T00:00:00').getTime() / 86400000);
  // 小图池减小批次，让一个周期至少覆盖 5 天，避免天天撞车
  const batch = Math.max(1, Math.min(BATCH_SIZE, Math.floor(len / 5) || 1));
  const cycleDays = Math.max(1, Math.ceil(len / batch));
  const cycle = Math.floor(dayNum / cycleDays);
  const dayInCycle = ((dayNum % cycleDays) + cycleDays) % cycleDays;

  // 每个换周期重新洗牌；周期内固定顺序，靠起点推进换批次
  const ordered = shuffled(items, `${sourceId}|cycle${cycle}`);
  const shift = (dayInCycle * batch) % len;
  return ordered.slice(shift).concat(ordered.slice(0, shift));
}

module.exports = { todayKey, rotateDaily, BATCH_SIZE };
