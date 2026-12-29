import { SPRITE_GRID, TILE_DISPLAY, TILE_SPRITE_POS } from './tiles.js';

export const $ = (id) => document.getElementById(id);

let tileTheme = {
  mode: 'sprite', // 'sprite' | 'text'
  spriteUrl: 'assets/tiles/default-tiles.svg'
};

export function setTileTheme(next) {
  tileTheme = { ...tileTheme, ...next };
}

export function getTileTheme() {
  return tileTheme;
}

function applySpriteBg(el, spriteKey) {
  const pos = TILE_SPRITE_POS[spriteKey] || TILE_SPRITE_POS.BACK;
  const [col, row] = pos;
  const xPct = (col / (SPRITE_GRID.cols - 1)) * 100;
  const yPct = (row / (SPRITE_GRID.rows - 1)) * 100;
  el.style.backgroundImage = `url("${tileTheme.spriteUrl}")`;
  el.style.backgroundSize = `${SPRITE_GRID.cols * 100}% ${SPRITE_GRID.rows * 100}%`;
  el.style.backgroundPosition = `${xPct}% ${yPct}%`;
}

export function renderTileEl(tile, { small = false, playable = false, latest = false, riichiTile = false, drawnGap = false, onClick = null } = {}) {
  const [main, sub, cls] = TILE_DISPLAY[tile] || [tile, '', ''];
  const el = document.createElement('div');
  el.className = `tile ${cls}${small ? ' tile-sm' : ''}${playable ? ' playable' : ''}${latest ? ' latest-discard' : ''}${riichiTile ? ' riichi-tile' : ''}${drawnGap ? ' drawn-gap' : ''}`;

  if (tileTheme.mode === 'sprite') {
    el.classList.add('tile-sprite');
    applySpriteBg(el, tile);
    el.setAttribute('aria-label', sub);
    el.title = sub;
  } else {
    el.innerHTML = `<span class="tile-main">${main}</span><span class="tile-sub">${sub}</span>`;
  }

  if (onClick) el.addEventListener('click', onClick);
  return el;
}

export function renderTileBackEl() {
  const b = document.createElement('div');
  b.className = 'tile-back';
  if (tileTheme.mode === 'sprite') {
    b.classList.add('tile-sprite-back');
    applySpriteBg(b, 'BACK');
  }
  return b;
}

export function appendChat(sender, text, isSystem = false) {
  const box = $('chat-messages');
  const div = document.createElement('div');
  div.className = `chat-msg${isSystem ? ' system' : ''}`;
  div.textContent = isSystem ? text : `${sender}: ${text}`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

export function renderGame(viewState, { isHost, riichiArmed, onDiscard, onToggleRiichi, onAction }) {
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
              onClick: canClick ? () => onDiscard(tile) : null
            })
          );
        });
      }
    } else {
      const backEl = $(`hand-${pos}`);
      backEl.innerHTML = '';
      if (p) {
        for (let i = 0; i < p.handCount; i++) backEl.appendChild(renderTileBackEl());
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
    if (s.phase === 'claim') $('turn-banner').textContent = 'Call window open…';
    else if (s.phase === 'turn' && turnPlayer) {
      $('turn-banner').textContent = s.turn === s.mySeat ? 'Your Turn — Discard a tile' : `${turnPlayer.name}'s Turn`;
    } else {
      $('turn-banner').textContent = 'Round Complete';
    }

    for (const [pos, seatIdx] of Object.entries(seatMap)) {
      const pool = $(`discards-${pos}`);
      if (!pool) continue;
      pool.innerHTML = '';
      s.discards.forEach((d, idx) => {
        if (d.seat !== seatIdx) return;
        pool.appendChild(
          renderTileEl(d.tile, {
            small: true,
            latest: idx === s.discards.length - 1,
            riichiTile: d.isRiichiTile
          })
        );
      });
    }
  }

  renderActionBar(s, { riichiArmed, onToggleRiichi, onAction });
  renderRoundModal(s, isHost);
}

function renderActionBar(s, { riichiArmed, onToggleRiichi, onAction }) {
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
        b.onclick = () => onAction({ type: 'self_win' });
        btns.appendChild(b);
      }
      if (hasRiichi) {
        const b = document.createElement('button');
        b.className = `btn-xs${riichiArmed ? ' btn-win' : ''}`;
        b.textContent = riichiArmed ? 'Cancel Riichi' : 'Declare Riichi';
        b.onclick = onToggleRiichi;
        btns.appendChild(b);
      }
      for (const k of s.selfKanOptions) {
        const b = document.createElement('button');
        b.className = 'btn-xs';
        b.textContent = `Kan (${k.base})`;
        b.onclick = () => onAction({ type: 'self_kan', base: k.base });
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
      b.onclick = () => onAction({ type: 'claim', action: { type: 'ron' } });
      btns.appendChild(b);
    }
    if (opts.canKan) {
      const b = document.createElement('button');
      b.className = 'btn-xs';
      b.textContent = 'Kan';
      b.onclick = () => onAction({ type: 'claim', action: { type: 'kan' } });
      btns.appendChild(b);
    }
    if (opts.canPon) {
      const b = document.createElement('button');
      b.className = 'btn-xs';
      b.textContent = 'Pon';
      b.onclick = () => onAction({ type: 'claim', action: { type: 'pon' } });
      btns.appendChild(b);
    }
    for (const seq of opts.chis) {
      const b = document.createElement('button');
      b.className = 'btn-xs';
      b.textContent = `Chi (${seq.map((t) => TILE_DISPLAY[t][1]).join('-')})`;
      b.onclick = () => onAction({ type: 'claim', action: { type: 'chi', chiTiles: seq } });
      btns.appendChild(b);
    }
    const pass = document.createElement('button');
    pass.className = 'btn-xs';
    pass.textContent = 'Pass';
    pass.onclick = () => onAction({ type: 'claim', action: { type: 'pass' } });
    btns.appendChild(pass);
    return;
  }

  bar.hidden = true;
}

function renderRoundModal(s, isHost) {
  if (s.phase !== 'round_over' || !s.roundResult) {
    $('round-modal').hidden = true;
    return;
  }
  $('round-modal').hidden = false;
  const res = s.roundResult;
  if (res.type === 'win') {
    $('modal-title').textContent = `${res.winnerName} Wins! (${res.han} Han)`;
    $('modal-subtitle').textContent = `${res.winType === 'tsumo' ? 'Tsumo' : 'Ron'} · ${res.yaku.join(', ')}`;
    const mh = $('modal-hand');
    mh.innerHTML = '';
    for (const m of res.melds) for (const t of m.tiles) mh.appendChild(renderTileEl(t, { small: true }));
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
}
