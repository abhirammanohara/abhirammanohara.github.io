import { BASE_INDEX, isRedFive, normTile } from './tiles.js';
import { getRiichiDiscardOptions, toCounts } from './riichi.js';

export function chooseBotDiscard(hand) {
  const counts = toCounts(hand);
  let bestTile = hand[hand.length - 1];
  let lowestScore = Infinity;

  for (const t of hand) {
    const idx = BASE_INDEX[normTile(t)];
    let score = counts[idx] * 3 + (isRedFive(t) ? 1.5 : 0);
    if (idx < 27) {
      const p = idx % 9;
      if (p > 0 && counts[idx - 1] > 0) score += 2;
      if (p < 8 && counts[idx + 1] > 0) score += 2;
      if (p > 1 && counts[idx - 2] > 0) score += 1;
      if (p < 7 && counts[idx + 2] > 0) score += 1;
    }
    if (score < lowestScore) {
      lowestScore = score;
      bestTile = t;
    }
  }
  return bestTile;
}

export function decideBotTurn(player, drawnTile, wallLength, canTsumo) {
  if (canTsumo) return { type: 'self_win' };
  if (player.riichi && drawnTile) return { type: 'discard', tile: drawnTile, riichi: false };

  const riichiOpts = !player.riichi && player.score >= 1000 && wallLength >= 4
    ? getRiichiDiscardOptions(player.hand, player.melds)
    : [];

  if (riichiOpts.length > 0) {
    return { type: 'discard', tile: riichiOpts[0], riichi: true };
  }
  return { type: 'discard', tile: chooseBotDiscard(player.hand), riichi: false };
}

export function decideBotClaim(opts) {
  if (opts.canRon) return { type: 'ron' };
  if (opts.canPon) return { type: 'pon' };
  return { type: 'pass' };
}
