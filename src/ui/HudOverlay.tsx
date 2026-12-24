import React from 'react';
import type { LevelMode, ShapeMode, Vec3i } from '../core/blockTypes';
import type { DialogueLine } from '../core/dialogueTypes';
import { FIXED_JUMP_HEIGHT, getSplitPairs } from '../core/rules';
import { getBlockPalette, isTriangularNumber } from '../core/shapeMath';
import { LEVEL_ENTRIES, type LevelId } from '../engine/LevelLoader';
import type { ActiveBlockingDialogue } from '../game/DialogueManager';
import { DialogueBox } from './DialogueBox';
import './HudOverlay.css';

export interface HudSnapshot {
  levelId: string;
  hasNextLevel: boolean;
  activeMode: LevelMode;
  selectedValue: number;
  selectedDimensions: Vec3i;
  selectedShapeMode: ShapeMode;
  hasRayAbility: boolean;
  isRayActive: boolean;
  recruitedCount: number;
  allowedActions: {
    combine: boolean;
    split: boolean;
    rearrange: boolean;
    stepSquad: boolean;
    irregular: boolean;
  };
  canCombine: boolean;
  canInteract: boolean;
  blockingDialogue: ActiveBlockingDialogue | null;
  bannerDialogue: DialogueLine | null;
  splitMenuOpen: boolean;
  muted: boolean;
  goalReached: boolean;
}

export interface HudActions {
  onMoveDir: (dirX: -1 | 0 | 1, dirZ?: -1 | 0 | 1) => void;
  onJump: (pressed: boolean) => void;
  onCycleRectangle: () => void;
  onRotateCameraLeft: () => void;
  onRotateCameraRight: () => void;
  onToggleStepSquad: () => void;
  onCombine: () => void;
  onInteract: () => void;
  onAdvanceDialogue: () => void;
  onToggleSplitMenu: () => void;
  onChooseSplit: (left: number, right: number) => void;
  onCloseSplitMenu: () => void;
  onCycleSelection: () => void;
  onSelectLevel: (levelId: LevelId) => void;
  onNextLevel: () => void;
  onReset: () => void;
  onToggleMute: () => void;
}

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export const HudOverlay: React.FC<{ state: HudSnapshot; actions: HudActions }> = ({
  state,
  actions,
}) => {
  const palette = getBlockPalette(state.selectedValue);
  const badgeColor = hexToCss(palette.trim ?? palette.main);
  const is3D = state.activeMode === 'MODE_3D';
  const canStepSquad = isTriangularNumber(state.selectedValue);
  const canSplit = state.selectedValue >= 2;
  const splitPairs = state.splitMenuOpen ? getSplitPairs(state.selectedValue) : [];
  const jumpPips = FIXED_JUMP_HEIGHT;

  return (
    <div className="hud-layer">
      {/* Top Bar: Current Block Visual Pill + Level Selector + Mute/Reset */}
      <div className="hud-top">
        <div className="hud-status-pill" aria-label="Selected block status">
          <div className="status-badge" style={{ backgroundColor: badgeColor }}>
            {state.selectedValue}
          </div>
          <div className="status-dims">
            <span>{state.selectedDimensions.x}</span>
            <span style={{ opacity: 0.45 }}>×</span>
            <span>{state.selectedDimensions.y}</span>
            {is3D && (
              <>
                <span style={{ opacity: 0.45 }}>×</span>
                <span>{state.selectedDimensions.z}</span>
              </>
            )}
          </div>
          <div className={`status-dim-badge ${is3D ? 'is-3d' : ''}`}>
            {is3D ? '3D' : '2D'}
          </div>
          {state.hasRayAbility && (
            <div className={`status-ray ${state.isRayActive ? '' : 'paused'}`}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="#f59e0b">
                <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5.9 20.6l1.4-6.8-5.1-4.7 6.9-.8L12 2z" />
              </svg>
            </div>
          )}
        </div>

        <div className="hud-top-right">
          <div className="level-pills" role="group" aria-label="Level selector">
            {LEVEL_ENTRIES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`level-pill ${state.levelId === entry.id ? 'active' : ''}`}
                onClick={() => actions.onSelectLevel(entry.id)}
                aria-label={entry.ariaLabel}
                title={entry.ariaLabel}
              >
                {entry.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="hud-btn hud-btn-round hud-btn-util"
            onClick={actions.onToggleMute}
            aria-label="Toggle sound"
          >
            {state.muted ? (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>

          <button
            type="button"
            className="hud-btn hud-btn-round hud-btn-util"
            onClick={actions.onReset}
            aria-label="Reset level"
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <polyline points="3 3 3 8 8 8" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom Controls: Adaptive 2D/3D Touch Pad + Big Icon Action Buttons */}
      <div className="hud-bottom">
        {is3D ? (
          <div className="hud-dpad-3d">
            <button
              type="button"
              className="hud-btn hud-btn-move hud-dpad-up"
              aria-label="Move back"
              onPointerDown={(e) => {
                e.preventDefault();
                actions.onMoveDir(0, -1);
              }}
              onPointerUp={() => actions.onMoveDir(0, 0)}
              onPointerLeave={() => actions.onMoveDir(0, 0)}
              onPointerCancel={() => actions.onMoveDir(0, 0)}
            >
              <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor">
                <path d="M5 15.5l7-7 7 7H5z" />
              </svg>
            </button>
            <button
              type="button"
              className="hud-btn hud-btn-move hud-dpad-left"
              aria-label="Move left"
              onPointerDown={(e) => {
                e.preventDefault();
                actions.onMoveDir(-1, 0);
              }}
              onPointerUp={() => actions.onMoveDir(0, 0)}
              onPointerLeave={() => actions.onMoveDir(0, 0)}
              onPointerCancel={() => actions.onMoveDir(0, 0)}
            >
              <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor">
                <path d="M15.5 5l-7 7 7 7V5z" />
              </svg>
            </button>
            <button
              type="button"
              className="hud-btn hud-btn-move hud-dpad-down"
              aria-label="Move forward"
              onPointerDown={(e) => {
                e.preventDefault();
                actions.onMoveDir(0, 1);
              }}
              onPointerUp={() => actions.onMoveDir(0, 0)}
              onPointerLeave={() => actions.onMoveDir(0, 0)}
              onPointerCancel={() => actions.onMoveDir(0, 0)}
            >
              <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor">
                <path d="M5 8.5l7 7 7-7H5z" />
              </svg>
            </button>
            <button
              type="button"
              className="hud-btn hud-btn-move hud-dpad-right"
              aria-label="Move right"
              onPointerDown={(e) => {
                e.preventDefault();
                actions.onMoveDir(1, 0);
              }}
              onPointerUp={() => actions.onMoveDir(0, 0)}
              onPointerLeave={() => actions.onMoveDir(0, 0)}
              onPointerCancel={() => actions.onMoveDir(0, 0)}
            >
              <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8.5 5l7 7-7 7V5z" />
              </svg>
            </button>
          </div>
        ) : (
          <div className="hud-dpad">
            <button
              type="button"
              className="hud-btn hud-btn-move"
              aria-label="Move left"
              onPointerDown={(e) => {
                e.preventDefault();
                actions.onMoveDir(-1, 0);
              }}
              onPointerUp={() => actions.onMoveDir(0, 0)}
              onPointerLeave={() => actions.onMoveDir(0, 0)}
              onPointerCancel={() => actions.onMoveDir(0, 0)}
            >
              <svg width="42" height="42" viewBox="0 0 24 24" fill="currentColor">
                <path d="M15.5 5l-7 7 7 7V5z" />
              </svg>
            </button>

            <button
              type="button"
              className="hud-btn hud-btn-move"
              aria-label="Move right"
              onPointerDown={(e) => {
                e.preventDefault();
                actions.onMoveDir(1, 0);
              }}
              onPointerUp={() => actions.onMoveDir(0, 0)}
              onPointerLeave={() => actions.onMoveDir(0, 0)}
              onPointerCancel={() => actions.onMoveDir(0, 0)}
            >
              <svg width="42" height="42" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8.5 5l7 7-7 7V5z" />
              </svg>
            </button>
          </div>
        )}

        <div className="hud-actions">
          {/* 3D Camera Orbit Buttons (Q / E) */}
          {is3D && (
            <>
              <button
                type="button"
                className="hud-btn hud-btn-rotate"
                onClick={actions.onRotateCameraLeft}
                aria-label="Rotate camera left"
              >
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 10a7 7 0 0 1 12.2-3.8" />
                  <polyline points="5 5 5 10 10 10" />
                  <rect x="6" y="13" width="12" height="7.5" rx="2" fill="currentColor" stroke="none" />
                  <circle cx="12" cy="16.7" r="2" fill="#0d9488" stroke="none" />
                </svg>
                <span className="key-hint">Q</span>
              </button>

              <button
                type="button"
                className="hud-btn hud-btn-rotate"
                onClick={actions.onRotateCameraRight}
                aria-label="Rotate camera right"
              >
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 10A7 7 0 0 0 6.8 6.2" />
                  <polyline points="19 5 19 10 14 10" />
                  <rect x="6" y="13" width="12" height="7.5" rx="2" fill="currentColor" stroke="none" />
                  <circle cx="12" cy="16.7" r="2" fill="#0d9488" stroke="none" />
                </svg>
                <span className="key-hint">E</span>
              </button>
            </>
          )}

          {/* Talk / Recruit nearby NPC or inactive Numberblock (V / Enter) */}
          {state.canInteract && (
            <button
              type="button"
              className="hud-btn hud-btn-talk pulse"
              onClick={actions.onInteract}
              aria-label="Talk"
            >
              <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor">
                <path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zm-11 9H7V9h2v2zm4 0h-2V9h2v2zm4 0h-2V9h2v2z" />
              </svg>
              <span className="key-hint">V</span>
            </button>
          )}

          {/* Switch Block */}
          <button
            type="button"
            className="hud-btn hud-btn-switch"
            disabled={state.recruitedCount <= 1}
            onClick={actions.onCycleSelection}
            aria-label="Switch block"
          >
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 2l4 4-4 4" />
              <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
              <path d="M7 22l-4-4 4-4" />
              <path d="M21 13v1a4 4 0 0 1-4 4H3" />
            </svg>
            <span className="key-hint">Tab</span>
          </button>

          {/* Split (X) */}
          {state.allowedActions.split && (
            <button
              type="button"
              className="hud-btn hud-btn-split"
              disabled={!canSplit}
              onClick={actions.onToggleSplitMenu}
              aria-label="Split block"
            >
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="7" width="7" height="10" rx="2" fill="currentColor" />
                <rect x="15" y="7" width="7" height="10" rx="2" fill="currentColor" />
                <path d="M12 4v16" strokeDasharray="3 3" />
              </svg>
              <span className="key-hint">X</span>
            </button>
          )}

          {/* Combine (C) */}
          {state.allowedActions.combine && (
            <button
              type="button"
              className={`hud-btn hud-btn-combine ${state.canCombine ? 'pulse' : ''}`}
              disabled={!state.canCombine}
              onClick={actions.onCombine}
              aria-label="Combine blocks"
            >
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span className="key-hint">C</span>
            </button>
          )}

          {/* Step Squad (T) */}
          {state.allowedActions.stepSquad && (
            <button
              type="button"
              className="hud-btn hud-btn-step"
              disabled={!canStepSquad}
              onClick={actions.onToggleStepSquad}
              aria-label="Step Squad form"
            >
              <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor">
                <rect x="3" y="15" width="5" height="6" rx="1.2" />
                <rect x="9.5" y="10" width="5" height="11" rx="1.2" />
                <rect x="16" y="4" width="5" height="17" rx="1.2" />
              </svg>
              <span className="key-hint">T</span>
            </button>
          )}

          {/* Rectangle Rearrange (R) */}
          {state.allowedActions.rearrange && (
            <button
              type="button"
              className="hud-btn hud-btn-rect"
              onClick={actions.onCycleRectangle}
              aria-label="Rearrange rectangle"
            >
              <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor">
                <rect x="3" y="4" width="7.5" height="7.5" rx="1.8" />
                <rect x="13.5" y="4" width="7.5" height="7.5" rx="1.8" />
                <rect x="3" y="13" width="7.5" height="7.5" rx="1.8" />
                <rect x="13.5" y="13" width="7.5" height="7.5" rx="1.8" />
              </svg>
              <span className="key-hint">R</span>
            </button>
          )}

          {/* Jump */}
          <button
            type="button"
            className="hud-btn hud-btn-jump"
            aria-label="Jump"
            onPointerDown={(e) => {
              e.preventDefault();
              actions.onJump(true);
            }}
            onPointerUp={() => actions.onJump(false)}
            onPointerLeave={() => actions.onJump(false)}
            onPointerCancel={() => actions.onJump(false)}
          >
            <div className="jump-pips">
              {Array.from({ length: jumpPips }).map((_, idx) => (
                <span key={idx} className="jump-pip" />
              ))}
            </div>
            <svg width="42" height="42" viewBox="0 0 24 24" fill="currentColor" style={{ marginTop: 8 }}>
              <path d="M12 4l-7 8h4.5v8h5v-8H19l-7-8z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Dialogue Overlay & Quick Banner */}
      <DialogueBox
        blocking={state.blockingDialogue}
        banner={state.bannerDialogue}
        onAdvance={actions.onAdvanceDialogue}
      />

      {/* Visual Split Pair Picker */}
      {state.splitMenuOpen && splitPairs.length > 0 && (
        <div className="split-backdrop" onClick={actions.onCloseSplitMenu}>
          <div className="split-card" onClick={(e) => e.stopPropagation()}>
            <div className="split-grid">
              {splitPairs.map(([a, b]) => {
                const colA = hexToCss(getBlockPalette(a).trim ?? getBlockPalette(a).main);
                const colB = hexToCss(getBlockPalette(b).trim ?? getBlockPalette(b).main);
                return (
                  <button
                    key={`${a}-${b}`}
                    type="button"
                    className="split-pair-btn"
                    onClick={() => actions.onChooseSplit(a, b)}
                    aria-label={`Split ${a} and ${b}`}
                  >
                    <span className="mini-block-pill" style={{ backgroundColor: colA }}>
                      {a}
                    </span>
                    <span className="split-plus">+</span>
                    <span className="mini-block-pill" style={{ backgroundColor: colB }}>
                      {b}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Goal Celebration Overlay */}
      {state.goalReached && (
        <div className="goal-overlay">
          <div className="goal-star-burst">
            <svg width="160" height="160" viewBox="0 0 24 24" fill="#fde047" stroke="#f59e0b" strokeWidth="1.2">
              <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5.9 20.6l1.4-6.8-5.1-4.7 6.9-.8L12 2z" />
            </svg>
          </div>
          <div className="goal-actions">
            <button
              type="button"
              className="goal-replay-btn"
              onClick={actions.onReset}
              aria-label="Play again"
            >
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <polyline points="3 3 3 8 8 8" />
              </svg>
            </button>
            {state.hasNextLevel && (
              <button
                type="button"
                className="goal-replay-btn goal-next-btn"
                onClick={actions.onNextLevel}
                aria-label="Next level"
              >
                <svg width="52" height="52" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
