import { WINDS, createWall, normTile, sortTiles } from './tiles.js';
import {
  calculatePoints,
  evaluateWinningHand,
  getChiOptions,
  getRiichiDiscardOptions,
  getSelfKanOptions,
  getWaits
} from './riichi.js';
import { decideBotClaim, decideBotTurn } from './bot.js';
import { connectGuestPeer, createHostPeer, makeRoomCode } from './net.js';
import { $, appendChat, renderGame, setTileTheme } from './ui.js';

let peer = null;
let isHost = false;
let mySeat = 0;
let roomCode = '';
let guestClient = null;
const guestConns = new Map();
const adminConns = new Set();
let botTimer = null;
let riichiArmed = false;

let hostState = null;
let viewState = null;

function broadcastChat(sender, text, isSystem = false) {
  appendChat(sender, text, isSystem);
  for (const conn of guestConns.values()) {
    if (conn.open) conn.send({ type: 'chat', sender, text, isSystem });
  }
}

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
  const p = s.players[seat];
  const waits = p && p.hand.length % 3 === 1 ? getWaits(p.hand, p.melds.length) : [];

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
    waits,
    furiten: p ? isPlayerFuriten(p) : false,
    selfEval: s.phase === 'turn' && s.turn === seat
      ? evaluateWinningHand(
          p.hand,
          p.melds,
          s.drawnTile || p.hand[p.hand.length - 1],
          {
            isTsumo: true,
            isRiichi: p.riichi,
            seatWind: WINDS[(seat - s.dealer + 4) % 4],
            roundWind: s.roundWind,
            doraInds: doraIndicators,
            uraInds: []
          }
        )
      : null,
    riichiDiscardOptions: s.phase === 'turn' && s.turn === seat && !p.riichi && p.score >= 1000 && s.wall.length >= 4
      ? getRiichiDiscardOptions(p.hand, p.melds)
      : [],
    selfKanOptions: s.phase === 'turn' && s.turn === seat && s.wall.length > 0
      ? getSelfKanOptions(p.hand, p.melds, p.riichi)
      : [],
    claimOptions: s.phase === 'claim' && s.pendingClaims[seat] && !s.pendingClaims[seat].response
      ? s.pendingClaims[seat].options
      : null,
    players: s.players.map((pl, idx) => (
      pl
        ? {
            seat: idx,
            name: pl.name,
            isBot: pl.isBot,
            connected: pl.connected,
            score: pl.score,
            riichi: pl.riichi,
            handCount: pl.hand.length,
            hand: idx === seat ? pl.hand : null,
            melds: pl.melds
          }
        : null
    ))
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

function rerender() {
  renderGame(viewState, {
    isHost,
    riichiArmed,
    onDiscard: (tile) => {
      const useRiichi = riichiArmed;
      riichiArmed = false;
      sendActionToHost({ type: 'discard', tile, riichi: useRiichi });
    },
    onToggleRiichi: () => {
      riichiArmed = !riichiArmed;
      rerender();
    },
    onAction: sendActionToHost
  });
}

function syncAll() {
  if (!isHost || !hostState) return;
  viewState = buildViewForSeat(0);
  rerender();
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
    if (!getRiichiDiscardOptions(player.hand, player.melds).includes(tile)) return;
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
      s.pendingClaims[other] = { options: { tile, canRon, canKan, canPon, chis }, response: null };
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
  const match = getSelfKanOptions(p.hand, p.melds, p.riichi).find((o) => o.base === baseTile);
  if (!match) return;

  if (match.kind === 'concealed') {
    const taken = [];
    for (let i = p.hand.length - 1; i >= 0; i--) {
      if (normTile(p.hand[i]) === baseTile && taken.length < 4) taken.push(p.hand.splice(i, 1)[0]);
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
  if (action.type === 'pass' && s.pendingClaims[seat].options.canRon) s.players[seat].tempFuriten = true;

  if (!Object.values(s.pendingClaims).every((c) => c.response !== null)) {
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
    if (entry && priority[entry.response.type] > priority[bestAction.type]) {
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
      if (normTile(claimant.hand[i]) === normTile(tile) && taken.length < 4) taken.push(claimant.hand.splice(i, 1)[0]);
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
      if (normTile(claimant.hand[i]) === normTile(tile) && taken.length < 3) taken.push(claimant.hand.splice(i, 1)[0]);
    }
    claimant.melds.push({ type: 'pung', tiles: taken, open: true });
    broadcastChat('', `${claimant.name} called Pon!`, true);
  } else if (bestAction.type === 'chi') {
    const seq = bestAction.chiTiles;
    let skipped = false;
    for (const t of seq) {
      if (t === tile && !skipped) { skipped = true; continue; }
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
        const canTsumo = Boolean(evaluateWinningHand(p.hand, p.melds, winTile, {
          isTsumo: true,
          isRiichi: p.riichi,
          seatWind: WINDS[(s.turn - s.dealer + 4) % 4],
          roundWind: s.roundWind,
          doraInds: s.deadWall.slice(0, s.doraCount),
          uraInds: []
        }));
        const decision = decideBotTurn(p, s.drawnTile, s.wall.length, canTsumo);
        if (decision.type === 'self_win') handleSelfWin(s.turn);
        else handleDiscard(s.turn, decision.tile, decision.riichi);
      }, 650);
    }
  } else if (s.phase === 'claim') {
    const botSeats = Object.keys(s.pendingClaims)
      .map(Number)
      .filter((seat) => s.players[seat].isBot && !s.pendingClaims[seat].response);
    if (botSeats.length > 0) {
      botTimer = setTimeout(() => {
        for (const seat of botSeats) {
          handleClaimResponse(seat, decideBotClaim(s.pendingClaims[seat].options));
        }
      }, 550);
    }
  }
}

function sendActionToHost(msg) {
  if (isHost) handleClientMessage(0, msg);
  else if (guestClient) guestClient.send(msg);
}

function handleClientMessage(seat, msg) {
  if (!isHost) return;
  switch (msg.type) {
    case 'discard': handleDiscard(seat, msg.tile, Boolean(msg.riichi)); break;
    case 'self_win': handleSelfWin(seat); break;
    case 'self_kan': handleSelfKan(seat, msg.base); break;
    case 'claim': handleClaimResponse(seat, msg.action); break;
    case 'chat': broadcastChat(hostState.players[seat].name, msg.text, false); break;
  }
}

function enterGameView() {
  $('lobby-view').hidden = true;
  $('game-view').hidden = false;
  $('display-room-code').textContent = roomCode;
  const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
  window.history.replaceState({}, '', `?room=${roomCode}`);
  $('copy-invite-btn').dataset.url = url;
}

function setupHost(name) {
  isHost = true;
  mySeat = 0;
  roomCode = makeRoomCode();
  $('lobby-status').textContent = 'Creating Riichi table…';

  peer = createHostPeer(roomCode, {
    onReady: () => {
      initHostState(name);
      enterGameView();
      appendChat('', `Riichi table ${roomCode} created. Share the invite link!`, true);
      syncAll();
    },
    onConnection: (conn) => {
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
              if (hostState.players[idx] && Number.isFinite(num)) hostState.players[idx].score = Math.round(num);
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
          if (seat === -1) seat = hostState.players.findIndex((p) => p && !p.isBot && !p.connected && p.name === data.name);
          if (seat === -1) {
            conn.send({ type: 'error', message: 'Table is full (4/4).' });
            setTimeout(() => conn.close(), 300);
            return;
          }
          if (!hostState.players[seat]) {
            hostState.players[seat] = {
              seat, name: data.name, isBot: false, connected: true, score: 25000,
              hand: [], melds: [], discards: [], riichi: false, tempFuriten: false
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
          if (c === conn) { handleClientMessage(seat, data); break; }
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
    },
    onError: (err) => {
      $('lobby-status').textContent = `Connection error: ${err.type || err.message}`;
    }
  });
}

function joinAsGuest(name, code) {
  isHost = false;
  roomCode = code.toUpperCase().trim();
  $('lobby-status').textContent = `Connecting to table ${roomCode}…`;

  guestClient = connectGuestPeer(roomCode, name, {
    onJoined: (data) => {
      mySeat = data.seat;
      enterGameView();
    },
    onState: (state) => {
      viewState = state;
      riichiArmed = false;
      rerender();
    },
    onChat: (data) => appendChat(data.sender, data.text, data.isSystem),
    onClose: () => appendChat('', 'Disconnected from host.', true),
    onError: (err) => {
      $('lobby-status').textContent = `Could not connect: ${err.type || err.message}`;
    }
  });
}

// ---------- Startup & UI Wiring ----------
const params = new URLSearchParams(window.location.search);
if (params.has('room')) $('room-code-input').value = params.get('room').toUpperCase();
if (params.has('tiles')) setTileTheme({ mode: 'sprite', spriteUrl: params.get('tiles') });

$('create-room-btn').addEventListener('click', () => setupHost($('player-name').value.trim() || 'Player 1'));
$('join-room-btn').addEventListener('click', () => {
  const code = $('room-code-input').value.trim();
  if (!code) { $('lobby-status').textContent = 'Please enter a room code.'; return; }
  joinAsGuest($('player-name').value.trim() || 'Guest', code);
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
    seat, name: botNames[seat], isBot: true, connected: true, score: 25000,
    hand: [], melds: [], discards: [], riichi: false, tempFuriten: false
  };
  broadcastChat('', `${botNames[seat]} added to seat ${seat + 1}.`, true);
  syncAll();
});

$('start-game-btn').addEventListener('click', () => {
  if (isHost && hostState && hostState.players.every(Boolean)) startRound();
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
    rerender();
  }
});

$('tile-theme-select').addEventListener('change', (e) => {
  const val = e.target.value;
  if (val === 'text') setTileTheme({ mode: 'text' });
  else if (val === 'default') setTileTheme({ mode: 'sprite', spriteUrl: 'assets/tiles/default-tiles.svg' });
  else if (val === 'custom') $('custom-sprite-input').click();
  rerender();
});

$('custom-sprite-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  setTileTheme({ mode: 'sprite', spriteUrl: url });
  rerender();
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
  if (guestClient) guestClient.destroy();
  window.location.href = window.location.pathname;
});
