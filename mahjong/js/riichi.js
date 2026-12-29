import { BASE_INDEX, BASE_TYPES, isRedFive, nextDoraFromIndicator, normTile } from './tiles.js';
import { YAKU_RULES } from './yaku.js';

export function toCounts(tiles) {
  const counts = new Array(34).fill(0);
  for (const t of tiles) counts[BASE_INDEX[normTile(t)]]++;
  return counts;
}

function findMeldPartitions(counts, meldsNeeded, acc, out) {
  if (meldsNeeded === 0) {
    if (counts.every((c) => c === 0)) out.push([...acc]);
    return;
  }
  const idx = counts.findIndex((c) => c > 0);
  if (idx === -1) return;

  if (counts[idx] >= 3) {
    counts[idx] -= 3;
    acc.push({ type: 'pung', base: BASE_TYPES[idx] });
    findMeldPartitions(counts, meldsNeeded - 1, acc, out);
    acc.pop();
    counts[idx] += 3;
  }

  if (idx < 27 && idx % 9 <= 6 && counts[idx + 1] > 0 && counts[idx + 2] > 0) {
    counts[idx]--;
    counts[idx + 1]--;
    counts[idx + 2]--;
    acc.push({ type: 'chow', base: BASE_TYPES[idx] });
    findMeldPartitions(counts, meldsNeeded - 1, acc, out);
    acc.pop();
    counts[idx]++;
    counts[idx + 1]++;
    counts[idx + 2]++;
  }
}

export function isShapeComplete(concealed, meldCount) {
  if (concealed.length + meldCount * 3 !== 14) return false;
  const counts = toCounts(concealed);
  if (meldCount === 0 && counts.every((c) => c === 0 || c === 2)) return true;
  const meldsNeeded = 4 - meldCount;
  for (let i = 0; i < 34; i++) {
    if (counts[i] >= 2) {
      counts[i] -= 2;
      const out = [];
      findMeldPartitions(counts, meldsNeeded, [], out);
      counts[i] += 2;
      if (out.length > 0) return true;
    }
  }
  return false;
}

export function getWaits(concealed13, meldCount) {
  const waits = [];
  for (const t of BASE_TYPES) {
    if (isShapeComplete([...concealed13, t], meldCount)) waits.push(t);
  }
  return waits;
}

export function getRiichiDiscardOptions(hand14, melds) {
  if (melds.some((m) => m.open)) return [];
  const valid = new Set();
  for (let i = 0; i < hand14.length; i++) {
    const rem = hand14.filter((_, idx) => idx !== i);
    if (getWaits(rem, melds.length).length > 0) valid.add(hand14[i]);
  }
  return [...valid];
}

export function evaluateWinningHand(concealed, openMelds, winTile, opts) {
  const allTiles = [...concealed, ...openMelds.flatMap((m) => m.tiles)];
  if (allTiles.length < 14) return null;

  const isClosed = openMelds.every((m) => !m.open);
  const counts = toCounts(concealed);
  const meldsNeeded = 4 - openMelds.length;
  const candidates = [];

  if (isClosed && openMelds.length === 0 && counts.every((c) => c === 0 || c === 2)) {
    candidates.push({ chiitoi: true, pair: null, melds: [] });
  }

  for (let i = 0; i < 34; i++) {
    if (counts[i] >= 2) {
      counts[i] -= 2;
      const parts = [];
      findMeldPartitions(counts, meldsNeeded, [], parts);
      counts[i] += 2;
      for (const p of parts) {
        candidates.push({
          chiitoi: false,
          pair: BASE_TYPES[i],
          melds: [
            ...p.map((m) => ({ type: m.type, base: m.base, open: false })),
            ...openMelds.map((m) => ({
              type: m.type === 'kong' ? 'pung' : m.type,
              base: normTile(m.tiles[0]),
              open: m.open
            }))
          ]
        });
      }
    }
  }

  if (candidates.length === 0) return null;

  let bestResult = null;
  const winNorm = normTile(winTile);

  for (const cand of candidates) {
    const ctx = {
      cand,
      allTiles,
      isClosed,
      winNorm,
      isTsumo: opts.isTsumo,
      isRiichi: opts.isRiichi,
      seatWind: opts.seatWind,
      roundWind: opts.roundWind
    };

    const yaku = [];
    let han = 0;

    for (const rule of YAKU_RULES) {
      const res = rule.check(ctx);
      if (!res) continue;
      const items = Array.isArray(res) ? res : [res];
      for (const item of items) {
        yaku.push(`${item.name} (${item.han})`);
        han += item.han;
      }
    }

    if (han === 0) continue;

    const doraTargets = opts.doraInds.map(nextDoraFromIndicator);
    let doraCount = 0;
    for (const t of allTiles) {
      const n = normTile(t);
      for (const dt of doraTargets) if (n === dt) doraCount++;
      if (isRedFive(t)) doraCount++;
    }
    if (doraCount > 0) {
      yaku.push(`Dora (${doraCount})`);
      han += doraCount;
    }

    if (opts.isRiichi && opts.uraInds.length > 0) {
      const uraTargets = opts.uraInds.map(nextDoraFromIndicator);
      let uraCount = 0;
      for (const t of allTiles) {
        const n = normTile(t);
        for (const ut of uraTargets) if (n === ut) uraCount++;
      }
      if (uraCount > 0) {
        yaku.push(`Ura-Dora (${uraCount})`);
        han += uraCount;
      }
    }

    if (!bestResult || han > bestResult.han) {
      bestResult = { han, yaku };
    }
  }

  return bestResult;
}

export function calculatePoints(han, isDealer) {
  let base;
  if (han >= 13) base = 8000;
  else if (han >= 11) base = 6000;
  else if (han >= 8) base = 4000;
  else if (han >= 6) base = 3000;
  else if (han >= 5) base = 2000;
  else base = Math.min(2000, 30 * Math.pow(2, han + 2));

  return {
    ronPoints: Math.ceil((base * (isDealer ? 6 : 4)) / 100) * 100,
    tsumoDealerPay: Math.ceil((base * 2) / 100) * 100,
    tsumoNonDealerPay: Math.ceil(base / 100) * 100
  };
}

export function getChiOptions(hand, tile) {
  const n = normTile(tile);
  const idx = BASE_INDEX[n];
  if (idx >= 27) return [];
  const suit = n[1];
  const v = parseInt(n[0], 10);
  const findMatch = (num) => hand.find((t) => normTile(t) === `${num}${suit}`);
  const options = [];
  if (v >= 3 && findMatch(v - 2) && findMatch(v - 1)) options.push([findMatch(v - 2), findMatch(v - 1), tile]);
  if (v >= 2 && v <= 8 && findMatch(v - 1) && findMatch(v + 1)) options.push([findMatch(v - 1), tile, findMatch(v + 1)]);
  if (v <= 7 && findMatch(v + 1) && findMatch(v + 2)) options.push([tile, findMatch(v + 1), findMatch(v + 2)]);
  return options;
}

export function getSelfKanOptions(hand, melds, isRiichi) {
  const counts = toCounts(hand);
  const options = [];
  for (let i = 0; i < 34; i++) {
    if (counts[i] === 4) options.push({ kind: 'concealed', base: BASE_TYPES[i] });
  }
  if (!isRiichi) {
    for (const m of melds) {
      if (m.type === 'pung' && hand.some((t) => normTile(t) === normTile(m.tiles[0]))) {
        options.push({ kind: 'added', base: normTile(m.tiles[0]) });
      }
    }
  }
  return options;
}
