import { BOARD_QUIVER, getBoardSpec } from './boardQuiver.js';

/**
 * Generates an accurate top-down SVG surfboard silhouette + fin cluster directly from
 * the board's lofting stations, resin/woodgrain palette, and finSetup.
 */
function renderBoardSvg(spec) {
  const sts = spec.stations;
  const zMin = sts[0].z;
  const zMax = sts[sts.length - 1].z;
  const maxL = 3.24; // Normalized to 10'6" Glider so board length scales visibly!
  const cx = 74;
  const cy = 128;
  const scale = 216 / maxL; // px per meter

  // Build right-hand edge (nose -> tail) and mirror left-hand edge (tail -> nose)
  const rightPts = [];
  const leftPts = [];
  const zMid = (zMin + zMax) * 0.5;
  rightPts.push([cx, cy + (zMin - 0.025 - zMid) * scale]);
  for (const s of sts) {
    const y = cy + (s.z - zMid) * scale;
    const xOff = s.hw * scale * 1.15;
    rightPts.push([cx + xOff, y]);
    leftPts.unshift([cx - xOff, y]);
  }
  rightPts.push([cx, cy + (zMax + 0.015 - zMid) * scale]);

  const allPts = [...rightPts, ...leftPts];
  const d =
    allPts
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`)
      .join(' ') + ' Z';

  const p = spec.palette;
  const noseY = cy + (zMin - zMid) * scale;
  const tailY = cy + (zMax - zMid) * scale;
  const boardH = tailY - noseY;

  // Fin indicators (subtle ghosted fins under the tail)
  let finsSvg = '';
  const fy = tailY - boardH * 0.14;
  if (spec.finSetup === 'single') {
    finsSvg = `<rect x="${cx - 2.2}" y="${fy - 10}" width="4.4" height="22" rx="2" fill="${p.panelColor}" opacity="0.9"/>`;
  } else if (spec.finSetup === 'twin') {
    finsSvg = `
      <rect x="${cx - 16}" y="${fy - 6}" width="3.8" height="16" rx="1.8" transform="rotate(-7 ${cx - 14} ${fy})" fill="${p.panelColor}" opacity="0.9"/>
      <rect x="${cx + 12.2}" y="${fy - 6}" width="3.8" height="16" rx="1.8" transform="rotate(7 ${cx + 14} ${fy})" fill="${p.panelColor}" opacity="0.9"/>`;
  } else if (spec.finSetup === 'thruster' || spec.finSetup === 'twoplusone') {
    const cH = spec.finSetup === 'twoplusone' ? 20 : 14;
    finsSvg = `
      <rect x="${cx - 2}" y="${fy - 4}" width="4" height="${cH}" rx="2" fill="${p.panelColor}" opacity="0.9"/>
      <rect x="${cx - 15}" y="${fy - 12}" width="3.4" height="12" rx="1.6" transform="rotate(-6 ${cx - 13} ${fy - 6})" fill="${p.panelColor}" opacity="0.82"/>
      <rect x="${cx + 11.6}" y="${fy - 12}" width="3.4" height="12" rx="1.6" transform="rotate(6 ${cx + 13} ${fy - 6})" fill="${p.panelColor}" opacity="0.82"/>`;
  } else if (spec.finSetup === 'quad') {
    finsSvg = `
      <rect x="${cx - 16}" y="${fy - 14}" width="3.2" height="12" rx="1.6" fill="${p.panelColor}" opacity="0.88"/>
      <rect x="${cx + 12.8}" y="${fy - 14}" width="3.2" height="12" rx="1.6" fill="${p.panelColor}" opacity="0.88"/>
      <rect x="${cx - 11}" y="${fy - 2}" width="3.0" height="11" rx="1.5" fill="${p.panelColor}" opacity="0.88"/>
      <rect x="${cx + 8}" y="${fy - 2}" width="3.0" height="11" rx="1.5" fill="${p.panelColor}" opacity="0.88"/>`;
  } else if (spec.finSetup === 'bonzer5') {
    finsSvg = `
      <rect x="${cx - 2.2}" y="${fy - 6}" width="4.4" height="18" rx="2" fill="${p.panelColor}" opacity="0.92"/>
      <rect x="${cx - 17}" y="${fy - 16}" width="2.8" height="9" rx="1.4" transform="rotate(-8 ${cx - 15} ${fy - 12})" fill="${p.stripeColor}" opacity="0.9"/>
      <rect x="${cx + 14.2}" y="${fy - 16}" width="2.8" height="9" rx="1.4" transform="rotate(8 ${cx + 15} ${fy - 12})" fill="${p.stripeColor}" opacity="0.9"/>
      <rect x="${cx - 13.5}" y="${fy - 5}" width="2.8" height="9" rx="1.4" transform="rotate(-8 ${cx - 12} ${fy - 1})" fill="${p.stripeColor}" opacity="0.9"/>
      <rect x="${cx + 10.7}" y="${fy - 5}" width="2.8" height="9" rx="1.4" transform="rotate(8 ${cx + 12} ${fy - 1})" fill="${p.stripeColor}" opacity="0.9"/>`;
  }

  const clipId = `board-clip-${spec.id}`;
  return `
    <svg viewBox="0 0 148 256" width="148" height="256" aria-hidden="true">
      <defs>
        <clipPath id="${clipId}">
          <path d="${d}"/>
        </clipPath>
      </defs>
      <!-- Drop shadow -->
      <path d="${d}" transform="translate(5, 6)" fill="#1f1510" opacity="0.22"/>
      <!-- Base board fill -->
      <path d="${d}" fill="${p.deckCenter}" stroke="#1f1510" stroke-width="2.6" stroke-linejoin="round"/>
      <!-- Resin nose/tail panels & stringer clipped to board outline -->
      <g clip-path="url(#${clipId})">
        <rect x="0" y="${noseY - 6}" width="148" height="${(boardH * 0.16 + 6).toFixed(1)}" fill="${p.panelColor}"/>
        <rect x="0" y="${(noseY + boardH * 0.16).toFixed(1)}" width="148" height="4" fill="${p.stripeColor}"/>
        <rect x="0" y="${(tailY - boardH * 0.16).toFixed(1)}" width="148" height="${(boardH * 0.16 + 8).toFixed(1)}" fill="${p.panelColor}"/>
        <rect x="0" y="${(tailY - boardH * 0.16 - 4).toFixed(1)}" width="148" height="4" fill="${p.stripeColor}"/>
        <line x1="${cx}" y1="${noseY - 6}" x2="${cx}" y2="${tailY + 6}" stroke="${p.stringerColor}" stroke-width="2.4" opacity="0.88"/>
        ${spec.id === 'glider-106' ? `<line x1="${cx - 10}" y1="${noseY - 6}" x2="${cx - 10}" y2="${tailY + 6}" stroke="${p.stringerColor}" stroke-width="1.2" opacity="0.65"/><line x1="${cx + 10}" y1="${noseY - 6}" x2="${cx + 10}" y2="${tailY + 6}" stroke="${p.stringerColor}" stroke-width="1.2" opacity="0.65"/>` : ''}
      </g>
      <!-- Crisp ink outline on top -->
      <path d="${d}" fill="none" stroke="#1f1510" stroke-width="2.6" stroke-linejoin="round"/>
      <!-- Fin setup indicator -->
      ${finsSvg}
    </svg>
  `;
}

function injectQuiverStyles() {
  if (document.getElementById('surf-vr-quiver-styles')) return;
  const style = document.createElement('style');
  style.id = 'surf-vr-quiver-styles';
  style.textContent = `
    .sleeve-board {
      cursor: pointer;
      transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), background 0.16s ease;
      user-select: none;
    }
    .sleeve-board:hover {
      transform: translateY(-1px) scale(1.03);
    }
    .sleeve-board::after {
      content: " ▾";
      opacity: 0.85;
    }
    .quiver-trigger-btn {
      appearance: none;
      background: var(--stock, #faf1de);
      color: var(--ink, #1f1510);
      border: 2px solid var(--ink, #1f1510);
      border-radius: 999px;
      padding: 6px 14px;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      cursor: pointer;
      box-shadow: 2px 2px 0 var(--ink, #1f1510);
      transition: transform 0.15s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.15s ease;
    }
    .quiver-trigger-btn:hover {
      transform: translate(-1px, -1px);
      box-shadow: 3px 3px 0 var(--ink, #1f1510);
    }
    .quiver-trigger-btn:active {
      transform: translate(1px, 1px);
      box-shadow: 1px 1px 0 var(--ink, #1f1510);
    }
    #quiver-modal {
      position: fixed;
      inset: 0;
      z-index: 60;
      display: none;
      flex-direction: column;
      align-items: center;
      padding: 14px 16px;
      background: rgba(20, 14, 10, 0.68);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
    }
    #quiver-modal.open {
      display: flex;
      animation: quiverFadeIn 0.18s ease-out;
    }
    @keyframes quiverFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes quiverPop {
      from { opacity: 0; transform: translateY(10px) scale(0.96); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes boardSlide {
      from { opacity: 0; transform: translateX(var(--slide-dir, 14px)) scale(0.96); }
      to { opacity: 1; transform: translateX(0) scale(1); }
    }
    .quiver-card {
      width: 100%;
      max-width: 600px;
      margin: auto 0;
      flex-shrink: 0;
      background: var(--cream, #f4e7ce);
      color: var(--ink, #1f1510);
      border: 2.5px solid var(--ink, #1f1510);
      border-radius: 16px;
      box-shadow: 9px 9px 0 var(--ink, #1f1510);
      overflow: hidden;
      animation: quiverPop 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .quiver-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 18px;
      background: var(--ink, #1f1510);
      color: var(--cream, #f4e7ce);
      border-bottom: 2.5px solid var(--ink, #1f1510);
    }
    .quiver-header-title {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }
    .quiver-close {
      appearance: none;
      background: var(--cream, #f4e7ce);
      color: var(--ink, #1f1510);
      border: 2px solid var(--cream, #f4e7ce);
      border-radius: 999px;
      width: 28px;
      height: 28px;
      font-weight: 900;
      font-size: 14px;
      line-height: 1;
      cursor: pointer;
    }
    .quiver-stage {
      display: grid;
      grid-template-columns: 44px 1fr 44px;
      align-items: center;
      gap: 10px;
      padding: 16px 14px 12px;
    }
    .quiver-arrow {
      appearance: none;
      width: 42px;
      height: 42px;
      border-radius: 999px;
      background: var(--stock, #faf1de);
      color: var(--ink, #1f1510);
      border: 2.5px solid var(--ink, #1f1510);
      box-shadow: 3px 3px 0 var(--ink, #1f1510);
      font-size: 20px;
      font-weight: 900;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.12s ease, box-shadow 0.12s ease;
    }
    .quiver-arrow:hover {
      transform: translate(-1px, -1px);
      box-shadow: 4px 4px 0 var(--ink, #1f1510);
    }
    .quiver-arrow:active {
      transform: translate(1px, 1px);
      box-shadow: 1px 1px 0 var(--ink, #1f1510);
    }
    .quiver-content {
      display: grid;
      grid-template-columns: 148px 1fr;
      gap: 16px;
      align-items: center;
      text-align: left;
    }
    .quiver-content.animating {
      animation: boardSlide 0.22s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .quiver-svg-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--stock, #faf1de);
      border: 2px solid var(--ink, #1f1510);
      border-radius: 12px;
      padding: 6px 0;
      box-shadow: inset 0 0 0 2px rgba(31, 21, 16, 0.05);
    }
    .quiver-board-name {
      font-family: "Fraunces", "Playfair Display", Georgia, serif;
      font-style: italic;
      font-weight: 900;
      font-size: 24px;
      line-height: 1.1;
      color: var(--ink, #1f1510);
      margin-bottom: 6px;
    }
    .quiver-fin-pill {
      display: inline-block;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 3px 9px;
      border-radius: 999px;
      background: var(--break-primary, #c85a28);
      color: #fff;
      border: 1.5px solid var(--ink, #1f1510);
      margin-bottom: 8px;
    }
    .quiver-default-tag {
      display: inline-block;
      margin-left: 6px;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--break-sun, #e8a317);
      color: var(--ink, #1f1510);
      border: 1.5px solid var(--ink, #1f1510);
      vertical-align: middle;
    }
    .quiver-note {
      font-size: 12.5px;
      line-height: 1.42;
      color: var(--umber, #5a4638);
      margin-bottom: 12px;
    }
    .quiver-stats {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 7px 12px;
    }
    .quiver-stat-label {
      display: flex;
      justify-content: space-between;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.06em;
      margin-bottom: 3px;
    }
    .quiver-stat-track {
      height: 8px;
      background: rgba(31, 21, 16, 0.12);
      border: 1.5px solid var(--ink, #1f1510);
      border-radius: 999px;
      overflow: hidden;
    }
    .quiver-stat-fill {
      height: 100%;
      background: var(--break-primary, #c85a28);
      transition: width 0.25s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .quiver-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 18px 14px;
      border-top: 2px solid rgba(31, 21, 16, 0.15);
      background: var(--stock, #faf1de);
    }
    .quiver-counter {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.1em;
      color: var(--umber, #5a4638);
    }
    .quiver-actions {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .quiver-btn-sec {
      appearance: none;
      background: var(--cream, #f4e7ce);
      color: var(--ink, #1f1510);
      border: 2px solid var(--ink, #1f1510);
      border-radius: 10px;
      padding: 8px 12px;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      font-weight: 800;
      cursor: pointer;
    }
    .quiver-btn-primary {
      appearance: none;
      background: var(--break-primary, #c85a28);
      color: #fff;
      border: 2.5px solid var(--ink, #1f1510);
      border-radius: 10px;
      padding: 9px 16px;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      box-shadow: 3px 3px 0 var(--ink, #1f1510);
      cursor: pointer;
      transition: transform 0.12s ease, box-shadow 0.12s ease;
    }
    .quiver-btn-primary:hover {
      transform: translate(-1px, -1px);
      box-shadow: 4px 4px 0 var(--ink, #1f1510);
    }
    @media (max-width: 540px) {
      .quiver-content {
        grid-template-columns: 1fr;
        text-align: center;
      }
      .quiver-svg-wrap svg {
        height: 164px;
        width: auto;
      }
      .quiver-stage {
        grid-template-columns: 36px 1fr 36px;
        gap: 6px;
      }
      .quiver-arrow {
        width: 34px;
        height: 34px;
        font-size: 16px;
      }
    }
  `;
  document.head.appendChild(style);
}

/**
 * Mounts the 1970s Sun-Funk Board Quiver Selector popup modal and wires it to
 * GameSettings + the home screen's .sleeve-board badge + a dedicated Quiver button.
 */
export function initQuiverSelector(settings, onBoardPicked = null) {
  if (typeof document === 'undefined' || !settings) return;
  injectQuiverStyles();

  // Add a dedicated tactile "Quiver" pill button into the audio toggle row on the home screen
  const audioRow = document.querySelector('.audio-row');
  let btnQuiver = document.getElementById('btn-quiver');
  if (audioRow && !btnQuiver) {
    btnQuiver = document.createElement('button');
    btnQuiver.id = 'btn-quiver';
    btnQuiver.type = 'button';
    btnQuiver.className = 'quiver-trigger-btn';
    audioRow.insertBefore(btnQuiver, audioRow.firstChild);
  }

  const sleeveBoard = document.querySelector('.sleeve-board');
  if (sleeveBoard) {
    sleeveBoard.title = 'Tap to swap boards from the 10-board SURF VR quiver';
  }

  // Build modal DOM
  const modal = document.createElement('div');
  modal.id = 'quiver-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'SURF VR Board Quiver Selector');
  modal.innerHTML = `
    <div class="quiver-card">
      <div class="quiver-header">
        <span class="quiver-header-title">THE QUIVER — CHOOSE YOUR CRAFT</span>
        <button type="button" class="quiver-close" id="quiver-close" aria-label="Close">✕</button>
      </div>
      <div class="quiver-stage">
        <button type="button" class="quiver-arrow" id="quiver-prev" aria-label="Previous board">‹</button>
        <div class="quiver-content" id="quiver-content">
          <div class="quiver-svg-wrap" id="quiver-svg-wrap"></div>
          <div>
            <div class="quiver-board-name" id="quiver-board-name"></div>
            <div>
              <span class="quiver-fin-pill" id="quiver-fin-pill"></span>
              <span class="quiver-default-tag" id="quiver-default-tag" style="display:none;">BREAK DEFAULT</span>
            </div>
            <p class="quiver-note" id="quiver-note"></p>
            <div class="quiver-stats" id="quiver-stats"></div>
          </div>
        </div>
        <button type="button" class="quiver-arrow" id="quiver-next" aria-label="Next board">›</button>
      </div>
      <div class="quiver-footer">
        <span class="quiver-counter" id="quiver-counter"></span>
        <div class="quiver-actions">
          <button type="button" class="quiver-btn-sec" id="quiver-reset">Break Default</button>
          <button type="button" class="quiver-btn-primary" id="quiver-select">Ride This Board →</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const elContent = modal.querySelector('#quiver-content');
  const elSvgWrap = modal.querySelector('#quiver-svg-wrap');
  const elName = modal.querySelector('#quiver-board-name');
  const elFin = modal.querySelector('#quiver-fin-pill');
  const elDefTag = modal.querySelector('#quiver-default-tag');
  const elNote = modal.querySelector('#quiver-note');
  const elStats = modal.querySelector('#quiver-stats');
  const elCounter = modal.querySelector('#quiver-counter');

  let previewIdx = Math.max(0, BOARD_QUIVER.findIndex((b) => b.id === settings.selectedBoardId));

  function syncHomeLabels() {
    const active = settings.getBoardSpec ? settings.getBoardSpec() : getBoardSpec(settings.selectedBoardId);
    if (sleeveBoard) sleeveBoard.textContent = active.badge;
    if (btnQuiver) btnQuiver.textContent = `Board: ${active.shortName} ▾`;
  }

  function renderPreview(dir = 0) {
    const spec = BOARD_QUIVER[previewIdx];
    elSvgWrap.innerHTML = renderBoardSvg(spec);
    elName.textContent = spec.name;
    elFin.textContent = spec.finLabel;
    elDefTag.style.display = spec.id === settings.defaultBoardId ? 'inline-block' : 'none';
    elNote.textContent = spec.shaperNote;
    elCounter.textContent = `${previewIdx + 1} / ${BOARD_QUIVER.length}`;

    const statRows = [
      ['SPEED', spec.stats.speed],
      ['CARVE', spec.stats.carve],
      ['GLIDE', spec.stats.glide],
      ['HOLD', spec.stats.hold],
    ];
    elStats.innerHTML = statRows
      .map(
        ([label, val]) => `
        <div>
          <div class="quiver-stat-label"><span>${label}</span><span>${val}</span></div>
          <div class="quiver-stat-track"><div class="quiver-stat-fill" style="width:${val}%"></div></div>
        </div>`
      )
      .join('');

    if (dir !== 0) {
      elContent.style.setProperty('--slide-dir', dir > 0 ? '18px' : '-18px');
      elContent.classList.remove('animating');
      void elContent.offsetWidth;
      elContent.classList.add('animating');
    }
  }

  function openModal() {
    previewIdx = Math.max(0, BOARD_QUIVER.findIndex((b) => b.id === settings.selectedBoardId));
    renderPreview(0);
    modal.classList.add('open');
  }

  function closeModal() {
    modal.classList.remove('open');
  }

  function stepBoard(delta) {
    previewIdx = ((previewIdx + delta) % BOARD_QUIVER.length + BOARD_QUIVER.length) % BOARD_QUIVER.length;
    renderPreview(delta);
    // Live-swap in the 3D scene behind the menu so you see your new board immediately!
    settings.setBoardById(BOARD_QUIVER[previewIdx].id);
  }

  if (btnQuiver) btnQuiver.addEventListener('click', openModal);
  if (sleeveBoard) sleeveBoard.addEventListener('click', openModal);
  modal.querySelector('#quiver-close').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  modal.querySelector('#quiver-prev').addEventListener('click', () => stepBoard(-1));
  modal.querySelector('#quiver-next').addEventListener('click', () => stepBoard(1));
  modal.querySelector('#quiver-reset').addEventListener('click', () => {
    previewIdx = Math.max(0, BOARD_QUIVER.findIndex((b) => b.id === settings.defaultBoardId));
    renderPreview(1);
    settings.setBoardById(settings.defaultBoardId);
  });
  modal.querySelector('#quiver-select').addEventListener('click', () => {
    const chosen = BOARD_QUIVER[previewIdx];
    settings.setBoardById(chosen.id);
    if (onBoardPicked) onBoardPicked(chosen);
    closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (!modal.classList.contains('open')) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepBoard(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepBoard(1);
    } else if (e.key === 'Escape' || e.key === 'Enter') {
      e.preventDefault();
      closeModal();
    }
  });

  settings.onChange(syncHomeLabels);
  syncHomeLabels();
}
