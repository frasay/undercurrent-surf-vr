import { BOARD_QUIVER, getBoardSpec } from './boardQuiver.js';

// Shared settings, Cloudbreak-style outer-reef presets (2.2m-6.5m), Left-Hander default, and telemetry.

export const WAVE_PRESETS = [
  { name: 'Reef Warmup (2.2m)', scale: 0.78, steepness: 1.06 },
  { name: 'Ledge Session (3.2m)', scale: 1.14, steepness: 1.20 },
  { name: 'King Tide (4.5m)', scale: 1.60, steepness: 1.28 },
  { name: 'Cloudbreak Max (6.5m)', scale: 2.30, steepness: 1.32 },
];

export class GameSettings {
  constructor() {
    this.wavePresetIndex = 1; // Ledge Session (3.2m) default
    // -1.0 = Left-hander default (classic Cloudbreak / G-Land outer reef pass; switchable to Right!)
    this.breakDirection = -1.0;
    this.carveSensitivity = 1.10;
    this.horizonTiltFactor = 0.0;
    this.hapticsEnabled = true;
    this.soundEnabled = true;
    this.songEnabled = true;
    this.songTitle = 'Undercurrent';

    // Live session telemetry
    this.rideState = 'OUT BACK';
    this.boardSpeedMps = 0.0;
    this.pumpBoost = 0.0;
    this.currentRideTime = 0.0;
    this.bestRideTime = 0.0;
    this.currentRideDistance = 0.0;
    this.bestRideDistance = 0.0;
    this.currentTubeTime = 0.0;
    this.bestTubeTime = 0.0;
    this.tubesCompleted = 0;
    this.isInBarrel = false;
    this.topSpeedMps = 0.0;
    this.wavesCaught = 0;
    this.balanceStability = 1.0;
    this.nextWaveEta = 0.0;
    this.isVrActive = false;

    this.defaultBoardId = 'quad-66';
    this.selectedBoardId = this.defaultBoardId;
    this._listeners = new Set();
  }

  onChange(fn) {
    this._listeners.add(fn);
  }

  _emitChange() {
    for (const fn of this._listeners) fn();
  }

  getWaveHeightScale() {
    return WAVE_PRESETS[this.wavePresetIndex].scale;
  }

  getWaveSteepness() {
    return WAVE_PRESETS[this.wavePresetIndex].steepness;
  }

  getBarrelIntensity() {
    return 0.0;
  }

  getWavePresetName() {
    return WAVE_PRESETS[this.wavePresetIndex].name;
  }

  cycleWavePreset() {
    this.wavePresetIndex = (this.wavePresetIndex + 1) % WAVE_PRESETS.length;
    this._emitChange();
  }

  toggleBreakDirection() {
    this.breakDirection = -this.breakDirection;
    this._emitChange();
  }

  cycleCarveSensitivity() {
    if (this.carveSensitivity < 0.85) this.carveSensitivity = 1.10;
    else if (this.carveSensitivity < 1.25) this.carveSensitivity = 1.40;
    else this.carveSensitivity = 0.75;
    this._emitChange();
  }

  cycleHorizonTilt() {
    if (this.horizonTiltFactor < 0.05) this.horizonTiltFactor = 0.15;
    else if (this.horizonTiltFactor < 0.25) this.horizonTiltFactor = 0.30;
    else this.horizonTiltFactor = 0.0;
    this._emitChange();
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    this._emitChange();
  }

  toggleSong() {
    this.songEnabled = !this.songEnabled;
    this._emitChange();
  }

  setSongTitle(title) {
    this.songTitle = title || 'Undercurrent';
    this._emitChange();
  }

  recordTubeFinished() {
    this.currentTubeTime = 0.0;
    this.isInBarrel = false;
  }

  recordRideFinished() {
    if (this.currentRideTime > this.bestRideTime) {
      this.bestRideTime = this.currentRideTime;
    }
    if (this.currentRideDistance > this.bestRideDistance) {
      this.bestRideDistance = this.currentRideDistance;
    }
    this.recordTubeFinished();
    this.currentRideTime = 0.0;
    this.currentRideDistance = 0.0;
  }

  getBoardSpec() {
    return getBoardSpec(this.selectedBoardId || this.defaultBoardId);
  }

  setBoardById(boardId) {
    if (!boardId || boardId === this.selectedBoardId) return;
    this.selectedBoardId = boardId;
    this._emitChange();
  }

  cycleBoard(dir = 1) {
    const idx = BOARD_QUIVER.findIndex((b) => b.id === this.selectedBoardId);
    const next = ((idx + dir) % BOARD_QUIVER.length + BOARD_QUIVER.length) % BOARD_QUIVER.length;
    this.selectedBoardId = BOARD_QUIVER[next].id;
    this._emitChange();
  }
}
