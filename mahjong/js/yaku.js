import { BASE_INDEX, DRAGONS, SUITS, TILE_DISPLAY, isTerminalOrHonor, normTile } from './tiles.js';

/**
 * Data-driven Yaku registry.
 * To add a new Yaku, append a rule object returning `{ name, han }` (or `null` if not matched).
 */
export const YAKU_RULES = [
  {
    name: 'Riichi',
    check: (ctx) => (ctx.isRiichi ? { name: 'Riichi', han: 1 } : null)
  },
  {
    name: 'Menzen Tsumo',
    check: (ctx) => (ctx.isClosed && ctx.isTsumo ? { name: 'Menzen Tsumo', han: 1 } : null)
  },
  {
    name: 'Tanyao',
    check: (ctx) => (ctx.allTiles.every((t) => !isTerminalOrHonor(t)) ? { name: 'Tanyao', han: 1 } : null)
  },
  {
    name: 'Chiitoitsu',
    check: (ctx) => (ctx.cand.chiitoi ? { name: 'Chiitoitsu', han: 2 } : null)
  },
  {
    name: 'Yakuhai',
    check: (ctx) => {
      if (ctx.cand.chiitoi) return null;
      const results = [];
      for (const m of ctx.cand.melds) {
        if (m.type !== 'pung') continue;
        if (DRAGONS.includes(m.base)) results.push({ name: `Yakuhai ${TILE_DISPLAY[m.base][1]}`, han: 1 });
        if (m.base === ctx.seatWind) results.push({ name: 'Seat Wind', han: 1 });
        if (m.base === ctx.roundWind) results.push({ name: 'Round Wind', han: 1 });
      }
      return results;
    }
  },
  {
    name: 'Pinfu',
    check: (ctx) => {
      if (ctx.cand.chiitoi || !ctx.isClosed) return null;
      const allChows = ctx.cand.melds.every((m) => m.type === 'chow');
      const valuelessPair = !DRAGONS.includes(ctx.cand.pair) && ctx.cand.pair !== ctx.seatWind && ctx.cand.pair !== ctx.roundWind;
      if (!allChows || !valuelessPair) return null;
      const hasRyanmen = ctx.cand.melds.some((m) => {
        if (m.type !== 'chow' || m.base[1] !== ctx.winNorm[1]) return false;
        const start = parseInt(m.base[0], 10);
        const wv = parseInt(ctx.winNorm[0], 10);
        return (wv === start && start !== 7) || (wv === start + 2 && start !== 1);
      });
      return hasRyanmen ? { name: 'Pinfu', han: 1 } : null;
    }
  },
  {
    name: 'Iipeikou',
    check: (ctx) => {
      if (ctx.cand.chiitoi || !ctx.isClosed) return null;
      const seen = new Set();
      for (const m of ctx.cand.melds) {
        if (m.type !== 'chow') continue;
        if (seen.has(m.base)) return { name: 'Iipeikou', han: 1 };
        seen.add(m.base);
      }
      return null;
    }
  },
  {
    name: 'Toitoi',
    check: (ctx) => (!ctx.cand.chiitoi && ctx.cand.melds.every((m) => m.type === 'pung') ? { name: 'Toitoi', han: 2 } : null)
  },
  {
    name: 'Sanshoku Doujun',
    check: (ctx) => {
      if (ctx.cand.chiitoi) return null;
      const chows = ctx.cand.melds.filter((m) => m.type === 'chow');
      for (let v = 1; v <= 7; v++) {
        if (SUITS.every((s) => chows.some((c) => c.base === `${v}${s}`))) {
          return { name: 'Sanshoku', han: ctx.isClosed ? 2 : 1 };
        }
      }
      return null;
    }
  },
  {
    name: 'Ittsu',
    check: (ctx) => {
      if (ctx.cand.chiitoi) return null;
      const chows = ctx.cand.melds.filter((m) => m.type === 'chow');
      for (const s of SUITS) {
        if (['1', '4', '7'].every((v) => chows.some((c) => c.base === `${v}${s}`))) {
          return { name: 'Ittsu', han: ctx.isClosed ? 2 : 1 };
        }
      }
      return null;
    }
  },
  {
    name: 'Honitsu / Chinitsu',
    check: (ctx) => {
      const suits = new Set(ctx.allTiles.map(normTile).filter((t) => BASE_INDEX[t] < 27).map((t) => t[1]));
      if (suits.size !== 1) return null;
      const hasHonors = ctx.allTiles.some((t) => BASE_INDEX[normTile(t)] >= 27);
      if (hasHonors) return { name: 'Honitsu', han: ctx.isClosed ? 3 : 2 };
      return { name: 'Chinitsu', han: ctx.isClosed ? 6 : 5 };
    }
  }
];
