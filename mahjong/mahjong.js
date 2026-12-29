(() => {
  'use strict';

  // ---------- Tile Definitions (34 base types, 136 tiles incl. Red 5s: 0m, 0p, 0s) ----------
  const SUITS = ['m', 'p', 's'];
  const WINDS = ['E', 'S', 'W', 'N'];
  const DRAGONS = ['C', 'F', 'P']; // Red (Chun), Green (Hatsu), White (Haku)
  const BASE_TYPES = [];
  for (const s of SUITS) {
    for (let v = 1; v <= 9; v++) BASE_TYPES.push(`${v}${s}`);
  }
  BASE_TYPES.push(...WINDS, ...DRAGONS);
  const BASE_INDEX = Object.fromEntries(BASE_TYPES.map((t, i) => [t, i]));

  function normTile(t) {
    if (t === '0m') return '5m';
    if (t === '0p') return '5p';
    if (t === '0s') return '5s';
    return t;
  }

  function isRedFive(t) {
    return t === '0m' || t === '0p' || t === '0s';
  }

  function isTerminalOrHonor(t) {
    const n = normTile(t);
    const idx = BASE_INDEX[n];
    if (idx >= 27) return true;
    const v = idx % 9;
    return v === 0 || v === 8;
  }

  function nextDoraFromIndicator(ind) {
    const n = normTile(ind);
    const idx = BASE_INDEX[n];
    if (idx < 27) {
      const suit = n[1];
      const v = parseInt(n[0], 10);
      return `${v === 9 ? 1 : v + 1}${suit}`;
    }
    if (idx < 31) {
      return WINDS[(idx - 27 + 1) % 4];
    }
    // White (P) -> Green (F) -> Red (C) -> White (P)
    const dOrder = ['P', 'F', 'C'];
    return dOrder[(dOrder.indexOf(n) + 1) % 3];
  }

  const TILE_DISPLAY = {
    '0m': ['五', '5M★', 'suit-man aka-dora'],
    '1m': ['一', '1M', 'suit-man'], '2m': ['二', '2M', 'suit-man'], '3m': ['三', '3M', 'suit-man'],
    '4m': ['四', '4M', 'suit-man'], '5m': ['五', '5M', 'suit-man'], '6m': ['六', '6M', 'suit-man'],
    '7m': ['七', '7M', 'suit-man'], '8m': ['八', '8M', 'suit-man'], '9m': ['九', '9M', 'suit-man'],
    '0p': ['⑤', '5P★', 'suit-pin aka-dora'],
    '1p': ['①', '1P', 'suit-pin'], '2p': ['②', '2P', 'suit-pin'], '3p': ['③', '3P', 'suit-pin'],
    '4p': ['④', '4P', 'suit-pin'], '5p': ['⑤', '5P', 'suit-pin'], '6p': ['⑥', '6P', 'suit-pin'],
    '7p': ['⑦', '7P', 'suit-pin'], '8p': ['⑧', '8P', 'suit-pin'], '9p': ['⑨', '9P', 'suit-pin'],
    '0s': ['5', '5S★', 'suit-sou aka-dora'],
    '1s': ['1', '1S', 'suit-sou'], '2s': ['2', '2S', 'suit-sou'], '3s': ['3', '3S', 'suit-sou'],
    '4s': ['4', '4S', 'suit-sou'], '5s': ['5', '5S', 'suit-sou'], '6s': ['6', '6S', 'suit-sou'],
    '7s': ['7', '7S', 'suit-sou'], '8s': ['8', '8S', 'suit-sou'], '9s': ['9', '9S', 'suit-sou'],
    E: ['東', 'E', 'suit-wind'], S: ['南', 'S', 'suit-wind'],
    W: ['西', 'W', 'suit-wind'], N: ['北', 'N', 'suit-wind'],
    C: ['中', 'Red', 'dragon-C'], F: ['發', 'Grn', 'dragon-F'], P: ['白', 'Wht', 'dragon-P']
  };

  function sortTiles(tiles) {
    return [...tiles].sort((a, b) => {
      const diff = BASE_INDEX[normTile(a)] - BASE_INDEX[normTile(b)];
      if (diff !== 0) return diff;
      return isRedFive(a) ? -1 : isRedFive(b) ? 1 : 0;
    });
  }

  function createWall() {
    const wall = [];
    for (const t of BASE_TYPES) {
      if (t === '5m' || t === '5p' || t === '5s') {
        wall.push(`0${t[1]}`, t, t, t); // 1 red 5 + 3 regular 5s
      } else {
        for (let i = 0; i < 4; i++) wall.push(t);
      }
    }
    for (let i = wall.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [wall[i], wall[j]] = [wall[j], wall[i]];
    }
    return wall;
  }

  // ---------- Riichi Hand & Yaku Solver ----------
  function toCounts(tiles) {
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

  function isShapeComplete(concealed, meldCount) {
    if (concealed.length + meldCount * 3 !== 14) return false;
    const counts = toCounts(concealed);
    if (meldCount === 0 && counts.every((c) => c === 0 || c === 2)) return true; // Chiitoitsu (7 distinct pairs)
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

  function getWaits(concealed13, meldCount) {
    const waits = [];
    for (const t of BASE_TYPES) {
      if (isShapeComplete([...concealed13, t], meldCount)) waits.push(t);
    }
    return waits;
  }

  function getRiichiDiscardOptions(hand14, melds) {
    if (melds.some((m) => m.open)) return [];
    const valid = new Set();
    for (let i = 0; i < hand14.length; i++) {
      const rem = hand14.filter((_, idx) => idx !== i);
      if (getWaits(rem, melds.length).length > 0) valid.add(hand14[i]);
    }
    return [...valid];
  }

  function evaluateWinningHand(concealed, openMelds, winTile, { isTsumo, isRiichi, seatWind, roundWind, doraInds, uraInds }) {
    const allTiles = [...concealed, ...openMelds.flatMap((m) => m.tiles)];
    if (allTiles.length < 14) return null;

    const isClosed = openMelds.every((m) => !m.open);
    const counts = toCounts(concealed);
    const meldsNeeded = 4 - openMelds.length;
    const candidates = [];

    // 1. Check Chiitoitsu (7 distinct pairs, closed only)
    if (isClosed && openMelds.length === 0 && counts.every((c) => c === 0 || c === 2)) {
      candidates.push({ chiitoi: true, pair: null, melds: [] });
    }

    // 2. Standard 4 melds + 1 pair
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
      const yaku = [];
      let han = 0;

      if (isRiichi) {
        yaku.push('Riichi (1)');
        han += 1;
      }
      if (isClosed && isTsumo) {
        yaku.push('Menzen Tsumo (1)');
        han += 1;
      }

      if (allTiles.every((t) => !isTerminalOrHonor(t))) {
        yaku.push('Tanyao (1)');
        han += 1;
      }

      if (cand.chiitoi) {
        yaku.push('Chiitoitsu (2)');
        han += 2;
      } else {
        // Yakuhai
        for (const m of cand.melds) {
          if (m.type === 'pung') {
            if (DRAGONS.includes(m.base)) {
              yaku.push(`Yakuhai ${TILE_DISPLAY[m.base][1]} (1)`);
              han += 1;
            }
            if (m.base === seatWind) {
              yaku.push('Seat Wind (1)');
              han += 1;
            }
            if (m.base === roundWind) {
              yaku.push('Round Wind (1)');
              han += 1;
            }
          }
        }

        // Pinfu: closed, all chows, valueless pair, two-sided wait
        const allChows = cand.melds.every((m) => m.type === 'chow');
        const valuelessPair = !DRAGONS.includes(cand.pair) && cand.pair !== seatWind && cand.pair !== roundWind;
        if (isClosed && allChows && valuelessPair) {
          const hasRyanmen = cand.melds.some((m) => {
            if (m.type !== 'chow' || m.base[1] !== winNorm[1]) return false;
            const start = parseInt(m.base[0], 10);
            const wv = parseInt(winNorm[0], 10);
            return (wv === start && start !== 7) || (wv === start + 2 && start !== 1);
          });
          if (hasRyanmen) {
            yaku.push('Pinfu (1)');
            han += 1;
          }
        }

        // Iipeikou (closed identical sequences)
        if (isClosed) {
          const chowKeys = cand.melds.filter((m) => m.type === 'chow').map((m) => m.base);
          const seen = new Set();
          for (const k of chowKeys) {
            if (seen.has(k)) {
              yaku.push('Iipeikou (1)');
              han += 1;
              break;
            }
            seen.add(k);
          }
        }

        // Toitoi
        if (cand.melds.every((m) => m.type === 'pung')) {
          yaku.push('Toitoi (2)');
          han += 2;
        }

        // Sanshoku Doujun
        const chows = cand.melds.filter((m) => m.type === 'chow');
        for (let v = 1; v <= 7; v++) {
          if (SUITS.every((s) => chows.some((c) => c.base === `${v}${s}`))) {
            const h = isClosed ? 2 : 1;
            yaku.push(`Sanshoku (${h})`);
            han += h;
            break;
          }
        }

        // Ittsu
        for (const s of SUITS) {
          if (['1', '4', '7'].every((v) => chows.some((c) => c.base === `${v}${s}`))) {
            const h = isClosed ? 2 : 1;
            yaku.push(`Ittsu (${h})`);
            han += h;
            break;
          }
        }
      }

      // Honitsu / Chinitsu
      const suitsPresent = new Set(allTiles.map((t) => normTile(t)).filter((t) => BASE_INDEX[t] < 27).map((t) => t[1]));
      const hasHonors = allTiles.some((t) => BASE_INDEX[normTile(t)] >= 27);
      if (suitsPresent.size === 1) {
        if (hasHonors) {
          const h = isClosed ? 3 : 2;
          yaku.push(`Honitsu (${h})`);
          han += h;
        } else {
          const h = isClosed ? 6 : 5;
          yaku.push(`Chinitsu (${h})`);
          han += h;
        }
      }

      if (han === 0) continue; // Cannot win without at least 1 Yaku!

      // Count Dora + Akadora + Ura-Dora
      const doraTargets = doraInds.map(nextDoraFromIndicator);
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

      if (isRiichi && uraInds.length > 0) {
        const uraTargets = uraInds.map(nextDoraFromIndicator);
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

  function calculatePoints(han, isDealer) {
    let base;
    if (han >= 13) base = 8000;
    else if (han >= 11) base = 6000;
    else if (han >= 8) base = 4000;
    else if (han >= 6) base = 3000;
    else if (han >= 5) base = 2000;
    else {
      // Standard 30-fu base formula
      base = Math.min(2000, 30 * Math.pow(2, han + 2));
    }
    const ronPoints = Math.ceil((base * (isDealer ? 6 : 4)) / 100) * 100;
    const tsumoDealerPay = Math.ceil((base * 2) / 100) * 100;
    const tsumoNonDealerPay = Math.ceil(base / 100) * 100;
    return { ronPoints, tsumoDealerPay, tsumoNonDealerPay };
  }

  function getChiOptions(hand, tile) {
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

  function getSelfKanOptions(hand, melds, isRiichi) {
    const counts = toCounts(hand);
    const options = [];
    for (let i = 0; i < 34; i++) {
      if (counts[i] === 4) {
        options.push({ kind: 'concealed', base: BASE_TYPES[i] });
      }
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

  // ---------- Bot Heuristic ----------
  function chooseBotDiscard(hand) {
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

  // ---------- DOM Helpers ----------
  const $ = (id) => document.getElementById(id);

  function renderTileEl(tile, { small = false, playable = false, latest = false, riichiTile = false, drawnGap = false, onClick = null } = {}) {
    const [main, sub, cls] = TILE_DISPLAY[tile] || [tile, '', ''];
    const el = document.createElement('div');
    el.className = `tile ${cls}${small ? ' tile-sm' : ''}${playable ? ' playable' : ''}${latest ? ' latest-discard' : ''}${riichiTile ? ' riichi-tile' : ''}${drawnGap ? ' drawn-gap' : ''}`;
    el.innerHTML = `<span class="tile-main">${main}</span><span class="tile-sub">${sub}</span>`;
    if (onClick) el.addEventListener('click', onClick);
    return el;
  }

  // ---------- App / Network State ----------
  let peer = null;
  let isHost = false;
  let myName = '';
  let mySeat = 0;
  let roomCode = '';
  let hostConn = null;
  const guestConns = new Map();
  const adminConns = new Set();
  let botTimer = null;
  let riichiArmed = false;

  let hostState = null;
  let viewState = null;

  function makeRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function peerIdForRoom(code) {
    return `abhiram-riichi-${code.toUpperCase()}`;
  }

  function appendChat(sender, text, isSystem = false) {
    const box = $('chat-messages');
    const div = document.createElement('div');
    div.className = `chat-msg${isSystem ? ' system' : ''}`;
    div.textContent = isSystem ? text : `${sender}: ${text}`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function broadcastChat(sender, text, isSystem = false) {
    appendChat(sender, text, isSystem);
    for (const conn of guestConns.values()) {
      if (conn.open) conn.send({ type: 'chat', sender, text, isSystem });
    }
  }

  // ---------- Host Riichi Engine ----------
  function initHostState(hostName) {
    hostState = {
      phase: 'waiting',
      dealer: 0,
      roundWind: 'E',
      roundNum: 1,
      honba: 0,
      riichiSticks: 0,
      players: [
        { seat: 0, name: hostName, isBot: false, connected: true, score: 25000, hand: [], melds: [], discards: [], riichi: false, tempFuriten: false },
        null,
        null,
        null
      ],
      wall: [],
      deadWall: [],
      doraCount: 1,
      discards: [],
      turn: 0,
      drawnTile: null,
      lastDiscard: null,
      pendingClaims: {},
      roundResult: null
    };
  }

  function isPlayerFuriten(p) {
    const waits = getWaits(p.hand, p.melds.length);
    const ownDiscardNorms = new Set(p.discards.map(normTile));
    return p.tempFuriten || waits.some((w) => ownDiscardNorms.has(w));
  }

  function buildViewForSeat(seat) {
    const s = hostState;
    const doraIndicators = s.deadWall.slice(0, s.doraCount);
    const roundWindName = s.roundWind === 'E' ? 'East' : 'South';

    return {
      phase: s.phase,
      dealer: s.dealer,
      roundLabel: `${roundWindName} ${s.roundNum}${s.honba > 0 ? ` (${s.honba} Honba)` : ''}`,
      riichiSticks: s.riichiSticks,
      doraIndicators,
      mySeat: seat,
      turn: s.turn,
      wallCount: s.wall.length,
      discards: s.discards,
      lastDiscard: s.lastDiscard,
      drawnTile: seat === s.turn ? s.drawnTile : null,
      roundResult: s.roundResult,
      selfEval: s.phase === 'turn' && s.turn === seat
        ? evaluateWinningHand(
            s.players[seat].hand,
            s.players[seat].melds,
            s.drawnTile || s.players[seat].hand[s.players[seat].hand.length - 1],
            {
              isTsumo: true,
              isRiichi: s.players[seat].riichi,
              seatWind: WINDS[(seat - s.dealer + 4) % 4],
              roundWind: s.roundWind,
              doraInds: doraIndicators,
              uraInds: []
            }
          )
        : null,
      riichiDiscardOptions: s.phase === 'turn' && s.turn === seat && !s.players[seat].riichi && s.players[seat].score >= 1000 && s.wall.length >= 4
        ? getRiichiDiscardOptions(s.players[seat].hand, s.players[seat].melds)
        : [],
      selfKanOptions: s.phase === 'turn' && s.turn === seat && s.wall.length > 0
        ? getSelfKanOptions(s.players[seat].hand, s.players[seat].melds, s.players[seat].riichi)
        : [],
      claimOptions: s.phase === 'claim' && s.pendingClaims[seat] && !s.pendingClaims[seat].response
        ? s.pendingClaims[seat].options
        : null,
      players: s.players.map((p, idx) => {
        if (!p) return null;
        return {
          seat: idx,
          name: p.name,
          isBot: p.isBot,
          connected: p.connected,
          score: p.score,
          riichi: p.riichi,
          handCount: p.hand.length,
          hand: idx === seat ? p.hand : null,
          melds: p.melds
        };
      })
    };
  }

  function buildAdminState() {
    const s = hostState;
    const windName = s.roundWind === 'E' ? 'East' : 'South';
    return {
      roomCode,
      phase: s.phase,
      roundLabel: `${windName} ${s.roundNum}${s.honba > 0 ? ` (${s.honba} Honba)` : ''}`,
      riichiSticks: s.riichiSticks,
      players: s.players.map((p, idx) =>
        p
          ? { seat: idx, name: p.name, isBot: p.isBot, score: p.score, riichi: p.riichi }
          : { seat: idx, name: 'Empty Seat', empty: true, score: 0, riichi: false }
      )
    };
  }

  function syncAll() {
    if (!isHost || !hostState) return;
    viewState = buildViewForSeat(0);
    renderGame();
    for (const [seat, conn] of guestConns.entries()) {
      if (conn.open) conn.send({ type: 'state', state: buildViewForSeat(seat) });
    }
    const adminPayload = { type: 'admin_state', state: buildAdminState() };
    for (const conn of adminConns) {
      if (conn.open) conn.send(adminPayload);
    }
  }

  function startRound() {
    clearTimeout(botTimer);
    riichiArmed = false;
    const s = hostState;
    const full = createWall();
    s.deadWall = full.slice(0, 14);
    s.wall = full.slice(14);
    s.doraCount = 1;
    s.discards = [];
    s.lastDiscard = null;
    s.pendingClaims = {};
    s.roundResult = null;
    s.phase = 'turn';
    s.turn = s.dealer;

    for (let i = 0; i < 4; i++) {
      s.players[i].hand = [];
      s.players[i].melds = [];
      s.players[i].discards = [];
      s.players[i].riichi = false;
      s.players[i].tempFuriten = false;
      for (let k = 0; k < 13; k++) s.players[i].hand.push(s.wall.pop());
      s.players[i].hand = sortTiles(s.players[i].hand);
    }

    const drawn = s.wall.pop();
    s.players[s.dealer].hand.push(drawn);
    s.drawnTile = drawn;

    const windName = s.roundWind === 'E' ? 'East' : 'South';
    broadcastChat('', `${windName} ${s.roundNum} started. ${s.players[s.dealer].name} is East.`, true);
    syncAll();
    scheduleBotIfNeeded();
  }

  function drawForTurn(seat) {
    const s = hostState;
    if (s.wall.length === 0) {
      endRoundDraw();
      return;
    }
    s.phase = 'turn';
    s.turn = seat;
    s.lastDiscard = null;
    const p = s.players[seat];
    if (!p.riichi) p.tempFuriten = false;

    const drawn = s.wall.pop();
    p.hand.push(drawn);
    s.drawnTile = drawn;
    syncAll();

    if (p.riichi && !p.isBot) {
      const canTsumo = evaluateWinningHand(p.hand, p.melds, drawn, {
        isTsumo: true,
        isRiichi: true,
        seatWind: WINDS[(seat - s.dealer + 4) % 4],
        roundWind: s.roundWind,
        doraInds: s.deadWall.slice(0, s.doraCount),
        uraInds: []
      });
      if (!canTsumo) {
        setTimeout(() => handleDiscard(seat, drawn, false), 550);
        return;
      }
    }
    scheduleBotIfNeeded();
  }

  function endRoundWin(winnerSeat, fromSeat, winType, winTile) {
    clearTimeout(botTimer);
    const s = hostState;
    s.phase = 'round_over';
    const winner = s.players[winnerSeat];
    const isTsumo = winType === 'tsumo';
    const isDealer = winnerSeat === s.dealer;
    const doraInds = s.deadWall.slice(0, s.doraCount);
    const uraInds = winner.riichi ? s.deadWall.slice(5, 5 + s.doraCount) : [];

    const evalRes = evaluateWinningHand(winner.hand, winner.melds, winTile, {
      isTsumo,
      isRiichi: winner.riichi,
      seatWind: WINDS[(winnerSeat - s.dealer + 4) % 4],
      roundWind: s.roundWind,
      doraInds,
      uraInds
    }) || { han: 1, yaku: ['Riichi Hand (1)'] };

    const pts = calculatePoints(evalRes.han, isDealer);
    const honbaBonus = s.honba * 300;
    const stickBonus = s.riichiSticks * 1000;

    if (isTsumo) {
      let gained = stickBonus;
      for (let i = 0; i < 4; i++) {
        if (i === winnerSeat) continue;
        const pay = (i === s.dealer ? pts.tsumoDealerPay : pts.tsumoNonDealerPay) + s.honba * 100;
        s.players[i].score -= pay;
        gained += pay;
      }
      winner.score += gained;
    } else {
      const pay = pts.ronPoints + honbaBonus;
      s.players[fromSeat].score -= pay;
      winner.score += pay + stickBonus;
    }

    s.riichiSticks = 0;
    s.roundResult = {
      type: 'win',
      winnerSeat,
      winnerName: winner.name,
      winType,
      han: evalRes.han,
      yaku: evalRes.yaku,
      uraInds,
      hand: sortTiles(winner.hand),
      melds: winner.melds
    };

    if (isDealer) {
      s.honba++;
    } else {
      s.honba = 0;
      s.dealer = (s.dealer + 1) % 4;
      s.roundNum++;
      if (s.roundNum > 4) {
        s.roundNum = 1;
        s.roundWind = s.roundWind === 'E' ? 'S' : 'E';
      }
    }

    broadcastChat('', `${winner.name} wins (${isTsumo ? 'Tsumo' : 'Ron'}, ${evalRes.han} Han)!`, true);
    syncAll();
  }

  function endRoundDraw() {
    clearTimeout(botTimer);
    const s = hostState;
    s.phase = 'round_over';
    s.roundResult = { type: 'draw' };
    s.honba++;
    const dealerTenpai = getWaits(s.players[s.dealer].hand, s.players[s.dealer].melds.length).length > 0;
    if (!dealerTenpai) {
      s.dealer = (s.dealer + 1) % 4;
      s.roundNum++;
      if (s.roundNum > 4) {
        s.roundNum = 1;
        s.roundWind = s.roundWind === 'E' ? 'S' : 'E';
      }
    }
    broadcastChat('', 'Exhaustive draw (Ryuukyoku).', true);
    syncAll();
  }

  function handleDiscard(seat, tile, declareRiichi = false) {
    const s = hostState;
    if (s.phase !== 'turn' || s.turn !== seat) return;
    const player = s.players[seat];
    const idx = player.hand.indexOf(tile);
    if (idx === -1) return;

    if (declareRiichi) {
      if (player.riichi || player.score < 1000 || s.wall.length < 4) return;
      const validOpts = getRiichiDiscardOptions(player.hand, player.melds);
      if (!validOpts.includes(tile)) return;
      player.riichi = true;
      player.score -= 1000;
      s.riichiSticks++;
      broadcastChat('', `${player.name} declared RIICHI!`, true);
    }

    player.hand.splice(idx, 1);
    player.hand = sortTiles(player.hand);
    player.discards.push(tile);
    s.drawnTile = null;
    s.discards.push({ tile, seat, isRiichiTile: declareRiichi });
    s.lastDiscard = { tile, fromSeat: seat };

    s.pendingClaims = {};
    let hasAnyClaim = false;
    const doraInds = s.deadWall.slice(0, s.doraCount);

    for (let offset = 1; offset <= 3; offset++) {
      const other = (seat + offset) % 4;
      const p = s.players[other];
      const count = p.hand.filter((t) => normTile(t) === normTile(tile)).length;

      const evalRon = !isPlayerFuriten(p)
        ? evaluateWinningHand([...p.hand, tile], p.melds, tile, {
            isTsumo: false,
            isRiichi: p.riichi,
            seatWind: WINDS[(other - s.dealer + 4) % 4],
            roundWind: s.roundWind,
            doraInds,
            uraInds: []
          })
        : null;

      const canRon = Boolean(evalRon);
      const canKan = !p.riichi && count === 3 && s.wall.length > 0;
      const canPon = !p.riichi && count >= 2;
      const chis = !p.riichi && offset === 1 ? getChiOptions(p.hand, tile) : [];

      if (canRon || canKan || canPon || chis.length > 0) {
        hasAnyClaim = true;
        s.pendingClaims[other] = {
          options: { tile, canRon, canKan, canPon, chis },
          response: null
        };
      }
    }

    if (!hasAnyClaim) {
      drawForTurn((seat + 1) % 4);
    } else {
      s.phase = 'claim';
      syncAll();
      scheduleBotIfNeeded();
    }
  }

  function handleSelfWin(seat) {
    const s = hostState;
    if (s.phase !== 'turn' || s.turn !== seat) return;
    const p = s.players[seat];
    const winTile = s.drawnTile || p.hand[p.hand.length - 1];
    const evalRes = evaluateWinningHand(p.hand, p.melds, winTile, {
      isTsumo: true,
      isRiichi: p.riichi,
      seatWind: WINDS[(seat - s.dealer + 4) % 4],
      roundWind: s.roundWind,
      doraInds: s.deadWall.slice(0, s.doraCount),
      uraInds: []
    });
    if (!evalRes) return;
    endRoundWin(seat, null, 'tsumo', winTile);
  }

  function handleSelfKan(seat, baseTile) {
    const s = hostState;
    if (s.phase !== 'turn' || s.turn !== seat || s.wall.length === 0) return;
    const p = s.players[seat];
    const opts = getSelfKanOptions(p.hand, p.melds, p.riichi);
    const match = opts.find((o) => o.base === baseTile);
    if (!match) return;

    if (match.kind === 'concealed') {
      const taken = [];
      for (let i = p.hand.length - 1; i >= 0; i--) {
        if (normTile(p.hand[i]) === baseTile && taken.length < 4) {
          taken.push(p.hand.splice(i, 1)[0]);
        }
      }
      p.melds.push({ type: 'kong', tiles: taken, open: false });
    } else {
      const idx = p.hand.findIndex((t) => normTile(t) === baseTile);
      const added = p.hand.splice(idx, 1)[0];
      const meld = p.melds.find((m) => m.type === 'pung' && normTile(m.tiles[0]) === baseTile);
      meld.type = 'kong';
      meld.tiles.push(added);
    }

    if (s.doraCount < 5) s.doraCount++;
    broadcastChat('', `${p.name} declared Kan! New Dora revealed.`, true);
    const drawn = s.wall.pop();
    p.hand.push(drawn);
    s.drawnTile = drawn;
    syncAll();
    scheduleBotIfNeeded();
  }

  function handleClaimResponse(seat, action) {
    const s = hostState;
    if (s.phase !== 'claim' || !s.pendingClaims[seat] || s.pendingClaims[seat].response) return;
    s.pendingClaims[seat].response = action;

    // If they passed on a Ron, mark tempFuriten
    if (action.type === 'pass' && s.pendingClaims[seat].options.canRon) {
      s.players[seat].tempFuriten = true;
    }

    const allResponded = Object.values(s.pendingClaims).every((c) => c.response !== null);
    if (!allResponded) {
      syncAll();
      return;
    }

    const priority = { ron: 4, kan: 3, pon: 2, chi: 1, pass: 0 };
    const discarder = s.lastDiscard.fromSeat;
    let bestSeat = null;
    let bestAction = { type: 'pass' };

    for (let offset = 1; offset <= 3; offset++) {
      const candidate = (discarder + offset) % 4;
      const entry = s.pendingClaims[candidate];
      if (!entry) continue;
      if (priority[entry.response.type] > priority[bestAction.type]) {
        bestSeat = candidate;
        bestAction = entry.response;
      }
    }

    if (bestAction.type === 'pass' || bestSeat === null) {
      drawForTurn((discarder + 1) % 4);
      return;
    }

    const tile = s.lastDiscard.tile;
    const claimant = s.players[bestSeat];

    if (bestAction.type === 'ron') {
      claimant.hand.push(tile);
      s.discards.pop();
      endRoundWin(bestSeat, discarder, 'ron', tile);
      return;
    }

    s.discards.pop();
    s.lastDiscard = null;
    s.pendingClaims = {};

    if (bestAction.type === 'kan') {
      const taken = [tile];
      for (let i = claimant.hand.length - 1; i >= 0; i--) {
        if (normTile(claimant.hand[i]) === normTile(tile) && taken.length < 4) {
          taken.push(claimant.hand.splice(i, 1)[0]);
        }
      }
      claimant.melds.push({ type: 'kong', tiles: taken, open: true });
      if (s.doraCount < 5) s.doraCount++;
      broadcastChat('', `${claimant.name} called Kan!`, true);
      drawForTurn(bestSeat);
      return;
    }

    if (bestAction.type === 'pon') {
      const taken = [tile];
      for (let i = claimant.hand.length - 1; i >= 0; i--) {
        if (normTile(claimant.hand[i]) === normTile(tile) && taken.length < 3) {
          taken.push(claimant.hand.splice(i, 1)[0]);
        }
      }
      claimant.melds.push({ type: 'pung', tiles: taken, open: true });
      broadcastChat('', `${claimant.name} called Pon!`, true);
    } else if (bestAction.type === 'chi') {
      const seq = bestAction.chiTiles;
      let skipped = false;
      for (const t of seq) {
        if (t === tile && !skipped) {
          skipped = true;
          continue;
        }
        claimant.hand.splice(claimant.hand.indexOf(t), 1);
      }
      claimant.melds.push({ type: 'chow', tiles: seq, open: true });
      broadcastChat('', `${claimant.name} called Chi!`, true);
    }

    s.phase = 'turn';
    s.turn = bestSeat;
    s.drawnTile = null;
    syncAll();
    scheduleBotIfNeeded();
  }

  function scheduleBotIfNeeded() {
    clearTimeout(botTimer);
    if (!isHost || !hostState) return;
    const s = hostState;

    if (s.phase === 'turn') {
      const p = s.players[s.turn];
      if (p && p.isBot) {
        botTimer = setTimeout(() => {
          const winTile = s.drawnTile || p.hand[p.hand.length - 1];
          const canTsumo = evaluateWinningHand(p.hand, p.melds, winTile, {
            isTsumo: true,
            isRiichi: p.riichi,
            seatWind: WINDS[(s.turn - s.dealer + 4) % 4],
            roundWind: s.roundWind,
            doraInds: s.deadWall.slice(0, s.doraCount),
            uraInds: []
          });
          if (canTsumo) {
            handleSelfWin(s.turn);
          } else if (p.riichi && s.drawnTile) {
            handleDiscard(s.turn, s.drawnTile, false);
          } else {
            const riichiOpts = !p.riichi && p.score >= 1000 && s.wall.length >= 4 ? getRiichiDiscardOptions(p.hand, p.melds) : [];
            if (riichiOpts.length > 0) {
              handleDiscard(s.turn, riichiOpts[0], true);
            } else {
              handleDiscard(s.turn, chooseBotDiscard(p.hand), false);
            }
          }
        }, 650);
      }
    } else if (s.phase === 'claim') {
      const botSeats = Object.keys(s.pendingClaims)
        .map(Number)
        .filter((seat) => s.players[seat].isBot && !s.pendingClaims[seat].response);
      if (botSeats.length > 0) {
        botTimer = setTimeout(() => {
          for (const seat of botSeats) {
            const opts = s.pendingClaims[seat].options;
            if (opts.canRon) handleClaimResponse(seat, { type: 'ron' });
            else if (opts.canPon) handleClaimResponse(seat, { type: 'pon' });
            else handleClaimResponse(seat, { type: 'pass' });
          }
        }, 550);
      }
    }
  }

  // ---------- Networking (PeerJS) ----------
  function sendActionToHost(msg) {
    if (isHost) handleClientMessage(0, msg);
    else if (hostConn && hostConn.open) hostConn.send(msg);
  }

  function handleClientMessage(seat, msg) {
    if (!isHost) return;
    switch (msg.type) {
      case 'discard':
        handleDiscard(seat, msg.tile, Boolean(msg.riichi));
        break;
      case 'self_win':
        handleSelfWin(seat);
        break;
      case 'self_kan':
        handleSelfKan(seat, msg.base);
        break;
      case 'claim':
        handleClaimResponse(seat, msg.action);
        break;
      case 'chat':
        broadcastChat(hostState.players[seat].name, msg.text, false);
        break;
      default:
        break;
    }
  }

  function setupHost(name) {
    myName = name;
    isHost = true;
    mySeat = 0;
    roomCode = makeRoomCode();
    $('lobby-status').textContent = 'Creating Riichi table…';

    peer = new Peer(peerIdForRoom(roomCode));
    peer.on('open', () => {
      initHostState(name);
      enterGameView();
      appendChat('', `Riichi table ${roomCode} created. Share the invite link!`, true);
      syncAll();
    });

    peer.on('connection', (conn) => {
      conn.on('data', (data) => {
        if (data.type === 'admin_connect') {
          adminConns.add(conn);
          conn.send({ type: 'admin_state', state: buildAdminState() });
          return;
        }

        if (data.type === 'admin_set_scores' && adminConns.has(conn)) {
          if (Array.isArray(data.scores)) {
            data.scores.forEach((val, idx) => {
              const num = Number(val);
              if (hostState.players[idx] && Number.isFinite(num)) {
                hostState.players[idx].score = Math.round(num);
              }
            });
          }
          if (data.riichiSticks !== undefined && Number.isFinite(Number(data.riichiSticks))) {
            hostState.riichiSticks = Math.max(0, Math.round(Number(data.riichiSticks)));
          }
          broadcastChat('', 'Scores updated via admin portal.', true);
          syncAll();
          return;
        }

        if (data.type === 'join') {
          let seat = hostState.players.findIndex((p) => p === null);
          if (seat === -1) {
            seat = hostState.players.findIndex((p) => p && !p.isBot && !p.connected && p.name === data.name);
          }
          if (seat === -1) {
            conn.send({ type: 'error', message: 'Table is full (4/4).' });
            setTimeout(() => conn.close(), 300);
            return;
          }

          if (!hostState.players[seat]) {
            hostState.players[seat] = {
              seat,
              name: data.name,
              isBot: false,
              connected: true,
              score: 25000,
              hand: [],
              melds: [],
              discards: [],
              riichi: false,
              tempFuriten: false
            };
          } else {
            hostState.players[seat].connected = true;
          }

          guestConns.set(seat, conn);
          conn.send({ type: 'joined', seat, roomCode });
          broadcastChat('', `${data.name} joined seat ${seat + 1}.`, true);
          syncAll();
          return;
        }

        for (const [seat, c] of guestConns.entries()) {
          if (c === conn) {
            handleClientMessage(seat, data);
            break;
          }
        }
      });

      conn.on('close', () => {
        adminConns.delete(conn);
        for (const [seat, c] of guestConns.entries()) {
          if (c === conn) {
            guestConns.delete(seat);
            const p = hostState.players[seat];
            if (p) {
              if (hostState.phase === 'waiting') {
                hostState.players[seat] = null;
                broadcastChat('', `${p.name} left the table.`, true);
              } else {
                p.connected = false;
                p.isBot = true;
                broadcastChat('', `${p.name} disconnected (Bot took over).`, true);
                scheduleBotIfNeeded();
              }
              syncAll();
            }
            break;
          }
        }
      });
    });

    peer.on('error', (err) => {
      $('lobby-status').textContent = `Connection error: ${err.type || err.message}`;
    });
  }

  function joinAsGuest(name, code) {
    myName = name;
    isHost = false;
    roomCode = code.toUpperCase().trim();
    $('lobby-status').textContent = `Connecting to table ${roomCode}…`;

    peer = new Peer();
    peer.on('open', () => {
      hostConn = peer.connect(peerIdForRoom(roomCode), { reliable: true });
      hostConn.on('open', () => hostConn.send({ type: 'join', name }));
      hostConn.on('data', (data) => {
        if (data.type === 'error') {
          $('lobby-status').textContent = data.message;
          return;
        }
        if (data.type === 'joined') {
          mySeat = data.seat;
          enterGameView();
          return;
        }
        if (data.type === 'state') {
          viewState = data.state;
          riichiArmed = false;
          renderGame();
          return;
        }
        if (data.type === 'chat') {
          appendChat(data.sender, data.text, data.isSystem);
        }
      });
      hostConn.on('close', () => appendChat('', 'Disconnected from host.', true));
    });

    peer.on('error', (err) => {
      $('lobby-status').textContent = `Could not connect: ${err.type || err.message}`;
    });
  }

  function enterGameView() {
    $('lobby-view').hidden = true;
    $('game-view').hidden = false;
    $('display-room-code').textContent = roomCode;
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    window.history.replaceState({}, '', `?room=${roomCode}`);
    $('copy-invite-btn').dataset.url = url;
  }

  // ---------- Rendering ----------
  function renderGame() {
    if (!viewState) return;
    const s = viewState;
    const windLabels = ['E', 'S', 'W', 'N'];

    const seatMap = {
      bottom: s.mySeat,
      right: (s.mySeat + 1) % 4,
      top: (s.mySeat + 2) % 4,
      left: (s.mySeat + 3) % 4
    };

    for (const [pos, seatIdx] of Object.entries(seatMap)) {
      const p = s.players[seatIdx];
      const seatEl = $(`seat-${pos}`);
      const windIdx = (seatIdx - s.dealer + 4) % 4;
      $(`wind-${pos}`).textContent = windLabels[windIdx];
      $(`name-${pos}`).textContent = p ? `${p.name}${p.isBot ? ' (Bot)' : ''}` : 'Empty Seat';
      $(`score-${pos}`).textContent = p ? p.score.toLocaleString() : '0';

      seatEl.classList.toggle('active-turn', s.phase === 'turn' && s.turn === seatIdx);
      seatEl.classList.toggle('riichi-declared', Boolean(p && p.riichi));

      const meldsEl = $(`melds-${pos}`);
      meldsEl.innerHTML = '';
      if (p) {
        for (const m of p.melds) {
          const grp = document.createElement('div');
          grp.className = 'meld-group';
          for (const t of m.tiles) grp.appendChild(renderTileEl(t, { small: true }));
          meldsEl.appendChild(grp);
        }
      }

      if (pos === 'bottom') {
        const handEl = $('hand-bottom');
        handEl.innerHTML = '';
        if (p && p.hand) {
          const isMyTurn = s.phase === 'turn' && s.turn === s.mySeat;
          let gapUsed = false;
          p.hand.forEach((tile, i) => {
            const isDrawn = isMyTurn && s.drawnTile === tile && !gapUsed && i === p.hand.length - 1;
            if (isDrawn) gapUsed = true;
            const canClick = isMyTurn && (!riichiArmed || s.riichiDiscardOptions.includes(tile));
            handEl.appendChild(
              renderTileEl(tile, {
                playable: canClick,
                drawnGap: isDrawn,
                onClick: canClick
                  ? () => {
                      const useRiichi = riichiArmed;
                      riichiArmed = false;
                      sendActionToHost({ type: 'discard', tile, riichi: useRiichi });
                    }
                  : null
              })
            );
          });
        }
      } else {
        const backEl = $(`hand-${pos}`);
        backEl.innerHTML = '';
        if (p) {
          for (let i = 0; i < p.handCount; i++) {
            const b = document.createElement('div');
            b.className = 'tile-back';
            backEl.appendChild(b);
          }
        }
      }
    }

    const filledCount = s.players.filter(Boolean).length;
    $('player-count').textContent = String(filledCount);
    $('waiting-overlay').hidden = s.phase !== 'waiting';
    $('table-center-active').hidden = s.phase === 'waiting';

    if (s.phase === 'waiting') {
      $('round-info').textContent = `Waiting (${filledCount}/4)`;
      $('host-controls').hidden = !isHost;
      $('guest-wait-msg').hidden = isHost;
      $('add-bot-btn').disabled = filledCount >= 4;
      $('start-game-btn').disabled = filledCount < 4;
      $('start-game-btn').textContent = filledCount < 4 ? `Start Game (Need ${4 - filledCount} more)` : 'Start Game';
    } else {
      $('round-info').textContent = s.roundLabel;
      $('wall-count').textContent = String(s.wallCount);
      $('riichi-sticks').textContent = String(s.riichiSticks);

      const doraEl = $('dora-indicators');
      doraEl.innerHTML = '';
      for (const d of s.doraIndicators) doraEl.appendChild(renderTileEl(d, { small: true }));

      const turnPlayer = s.players[s.turn];
      if (s.phase === 'claim') {
        $('turn-banner').textContent = 'Call window open…';
      } else if (s.phase === 'turn' && turnPlayer) {
        $('turn-banner').textContent = s.turn === s.mySeat ? 'Your Turn — Discard a tile' : `${turnPlayer.name}'s Turn`;
      } else {
        $('turn-banner').textContent = 'Round Complete';
      }

      const river = $('discard-river');
      river.innerHTML = '';
      s.discards.forEach((d, idx) => {
        river.appendChild(
          renderTileEl(d.tile, {
            small: true,
            latest: idx === s.discards.length - 1,
            riichiTile: d.isRiichiTile
          })
        );
      });
      river.scrollTop = river.scrollHeight;
    }

    renderActionBar(s);

    if (s.phase === 'round_over' && s.roundResult) {
      $('round-modal').hidden = false;
      const res = s.roundResult;
      if (res.type === 'win') {
        $('modal-title').textContent = `${res.winnerName} Wins! (${res.han} Han)`;
        $('modal-subtitle').textContent = `${res.winType === 'tsumo' ? 'Tsumo' : 'Ron'} · ${res.yaku.join(', ')}`;
        const mh = $('modal-hand');
        mh.innerHTML = '';
        for (const m of res.melds) {
          for (const t of m.tiles) mh.appendChild(renderTileEl(t, { small: true }));
        }
        for (const t of res.hand) mh.appendChild(renderTileEl(t, { small: true }));
      } else {
        $('modal-title').textContent = 'Exhaustive Draw (Ryuukyoku)';
        $('modal-subtitle').textContent = 'No tiles remaining in the live wall.';
        $('modal-hand').innerHTML = '';
      }

      const ms = $('modal-scores');
      ms.innerHTML = '';
      s.players.forEach((p) => {
        const row = document.createElement('div');
        row.className = 'score-row';
        row.innerHTML = `<span>${p.name}</span><strong>${p.score.toLocaleString()}</strong>`;
        ms.appendChild(row);
      });

      $('next-round-btn').hidden = !isHost;
      $('waiting-next-msg').hidden = isHost;
    } else {
      $('round-modal').hidden = true;
    }
  }

  function renderActionBar(s) {
    const bar = $('action-bar');
    const prompt = $('action-prompt');
    const btns = $('action-buttons');
    btns.innerHTML = '';

    if (s.phase === 'turn' && s.turn === s.mySeat) {
      const hasTsumo = Boolean(s.selfEval);
      const hasRiichi = s.riichiDiscardOptions && s.riichiDiscardOptions.length > 0;
      const hasKan = s.selfKanOptions && s.selfKanOptions.length > 0;

      if (hasTsumo || hasRiichi || hasKan) {
        bar.hidden = false;
        prompt.textContent = riichiArmed ? 'Select a highlighted tile to discard for Riichi:' : 'Action available:';

        if (hasTsumo) {
          const b = document.createElement('button');
          b.className = 'btn-xs btn-win';
          b.textContent = `Tsumo (${s.selfEval.han} Han)`;
          b.onclick = () => sendActionToHost({ type: 'self_win' });
          btns.appendChild(b);
        }
        if (hasRiichi) {
          const b = document.createElement('button');
          b.className = `btn-xs${riichiArmed ? ' btn-win' : ''}`;
          b.textContent = riichiArmed ? 'Cancel Riichi' : 'Declare Riichi';
          b.onclick = () => {
            riichiArmed = !riichiArmed;
            renderGame();
          };
          btns.appendChild(b);
        }
        for (const k of s.selfKanOptions) {
          const b = document.createElement('button');
          b.className = 'btn-xs';
          b.textContent = `Kan (${k.base})`;
          b.onclick = () => sendActionToHost({ type: 'self_kan', base: k.base });
          btns.appendChild(b);
        }
        return;
      }
    }

    if (s.phase === 'claim' && s.claimOptions) {
      const opts = s.claimOptions;
      bar.hidden = false;
      prompt.textContent = `Call on ${TILE_DISPLAY[opts.tile][1]}?`;

      if (opts.canRon) {
        const b = document.createElement('button');
        b.className = 'btn-xs btn-win';
        b.textContent = 'Ron';
        b.onclick = () => sendActionToHost({ type: 'claim', action: { type: 'ron' } });
        btns.appendChild(b);
      }
      if (opts.canKan) {
        const b = document.createElement('button');
        b.className = 'btn-xs';
        b.textContent = 'Kan';
        b.onclick = () => sendActionToHost({ type: 'claim', action: { type: 'kan' } });
        btns.appendChild(b);
      }
      if (opts.canPon) {
        const b = document.createElement('button');
        b.className = 'btn-xs';
        b.textContent = 'Pon';
        b.onclick = () => sendActionToHost({ type: 'claim', action: { type: 'pon' } });
        btns.appendChild(b);
      }
      for (const seq of opts.chis) {
        const b = document.createElement('button');
        b.className = 'btn-xs';
        b.textContent = `Chi (${seq.map((t) => TILE_DISPLAY[t][1]).join('-')})`;
        b.onclick = () => sendActionToHost({ type: 'claim', action: { type: 'chi', chiTiles: seq } });
        btns.appendChild(b);
      }
      const pass = document.createElement('button');
      pass.className = 'btn-xs';
      pass.textContent = 'Pass';
      pass.onclick = () => sendActionToHost({ type: 'claim', action: { type: 'pass' } });
      btns.appendChild(pass);
      return;
    }

    bar.hidden = true;
  }

  // ---------- Event Listeners ----------
  const params = new URLSearchParams(window.location.search);
  if (params.has('room')) $('room-code-input').value = params.get('room').toUpperCase();

  $('create-room-btn').addEventListener('click', () => {
    const name = $('player-name').value.trim() || 'Player 1';
    setupHost(name);
  });

  $('join-room-btn').addEventListener('click', () => {
    const name = $('player-name').value.trim() || 'Guest';
    const code = $('room-code-input').value.trim();
    if (!code) {
      $('lobby-status').textContent = 'Please enter a room code.';
      return;
    }
    joinAsGuest(name, code);
  });

  $('copy-invite-btn').addEventListener('click', async () => {
    const url = $('copy-invite-btn').dataset.url || window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      $('copy-invite-btn').textContent = 'Copied!';
      setTimeout(() => ($('copy-invite-btn').textContent = 'Copy Invite Link'), 1500);
    } catch {
      $('copy-invite-btn').textContent = 'Copy failed';
    }
  });

  $('add-bot-btn').addEventListener('click', () => {
    if (!isHost || !hostState) return;
    const seat = hostState.players.findIndex((p) => p === null);
    if (seat === -1) return;
    const botNames = ['EastBot', 'SouthBot', 'WestBot', 'NorthBot'];
    hostState.players[seat] = {
      seat,
      name: botNames[seat],
      isBot: true,
      connected: true,
      score: 25000,
      hand: [],
      melds: [],
      discards: [],
      riichi: false,
      tempFuriten: false
    };
    broadcastChat('', `${botNames[seat]} added to seat ${seat + 1}.`, true);
    syncAll();
  });

  $('start-game-btn').addEventListener('click', () => {
    if (!isHost || !hostState) return;
    if (hostState.players.every(Boolean)) startRound();
  });

  $('next-round-btn').addEventListener('click', () => {
    if (isHost && hostState) startRound();
  });

  $('sort-btn').addEventListener('click', () => {
    if (isHost && hostState) {
      hostState.players[0].hand = sortTiles(hostState.players[0].hand);
      syncAll();
    } else if (viewState && viewState.players[mySeat]?.hand) {
      viewState.players[mySeat].hand = sortTiles(viewState.players[mySeat].hand);
      renderGame();
    }
  });

  $('chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('chat-input');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    sendActionToHost({ type: 'chat', text });
  });

  $('rules-btn').addEventListener('click', () => ($('rules-modal').hidden = false));
  $('close-rules-btn').addEventListener('click', () => ($('rules-modal').hidden = true));
  $('leave-btn').addEventListener('click', () => {
    if (peer) peer.destroy();
    window.location.href = window.location.pathname;
  });
})();
