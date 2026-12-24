import React, { useRef, useState } from 'react';
import type { LevelDefinition, RayAxis, TileStyle, Vec3i } from '../core/blockTypes';
import type { NpcVisualKind, SpeakerKind, SpeakerMood } from '../core/dialogueTypes';
import type { LevelId } from '../engine/LevelLoader';
import { VoicePlayer } from '../engine/VoicePlayer';
import {
  createBlankLevel,
  type EditorState,
  type EditorTool,
  type EditorViewMode,
  type PlacementMode3D,
} from './EditorState';
import './EditorOverlay.css';

export interface EditorOverlayProps {
  state: EditorState;
  hoverCell: Vec3i | null;
  onRefresh: () => void;
  onLoadBuiltIn: (levelId: LevelId) => void;
  onPlaytest: () => void;
  onPreviewDialogue: (scriptId: string) => void;
  onCloseEditor: () => void;
}

const TERRAIN_TOOLS: { id: EditorTool; label: string }[] = [
  { id: 'paint_grass', label: 'Grass' },
  { id: 'paint_wood', label: 'Wood' },
  { id: 'paint_stone', label: 'Stone' },
  { id: 'paint_bridge', label: 'Bridge' },
  { id: 'box_fill', label: 'Box Fill' },
  { id: 'erase', label: 'Eraser' },
];

const ENTITY_TOOLS: { id: EditorTool; label: string }[] = [
  { id: 'select', label: 'Select' },
  { id: 'place_block', label: 'Block' },
  { id: 'place_npc', label: 'NPC' },
  { id: 'place_mirror', label: 'Mirror' },
  { id: 'place_portal', label: 'Portal' },
  { id: 'place_ray', label: 'Ray' },
  { id: 'place_track', label: 'Track' },
  { id: 'place_goal', label: 'Goal' },
  { id: 'place_trigger', label: 'Zone' },
];

export const EditorOverlay: React.FC<EditorOverlayProps> = ({
  state,
  hoverCell,
  onRefresh,
  onLoadBuiltIn,
  onPlaytest,
  onPreviewDialogue,
  onCloseEditor,
}) => {
  const [rightTab, setRightTab] = useState<'entity' | 'dialogues' | 'level'>('entity');
  const [selectedScriptIdx, setSelectedScriptIdx] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const warnings = state.getWarnings();

  const setTool = (tool: EditorTool) => {
    state.tool = tool;
    onRefresh();
  };

  const setViewMode = (view: EditorViewMode) => {
    state.viewMode = view;
    onRefresh();
  };

  const setPlacement3D = (mode: PlacementMode3D) => {
    state.placementMode3D = mode;
    onRefresh();
  };

  const handleExportJson = () => {
    const def = state.toLevelDefinition();
    const blob = new Blob([JSON.stringify(def, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${def.id || 'level'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as LevelDefinition;
        if (parsed && Array.isArray(parsed.solids) && Array.isArray(parsed.blocks)) {
          state.loadLevel(parsed, true);
          onRefresh();
        }
      } catch {
        // Ignore invalid JSON file
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const renderEntityInspector = () => {
    const sel = state.selected;
    if (!sel) {
      return (
        <div className="ed-hint">
          Use the <strong>Select</strong> tool and click any Block, NPC, Mirror, Portal, Track,
          or Trigger Zone in the viewport to inspect and edit its properties.
        </div>
      );
    }

    if (sel.kind === 'block') {
      const b = state.blocks[sel.index];
      if (!b) return null;
      return (
        <div className="ed-card">
          <div className="ed-section-title">Numberblock Spawn</div>
          <label className="ed-field">
            Value
            <input
              type="number"
              min={1}
              max={30}
              className="ed-input"
              value={b.value}
              onChange={(e) => {
                state.mutate(() => {
                  b.value = Math.max(1, Math.min(30, Number(e.target.value) || 1));
                });
                onRefresh();
              }}
            />
          </label>
          <div className="ed-row">
            <label className="ed-field">
              X
              <input
                type="number"
                className="ed-input"
                value={b.x}
                onChange={(e) => {
                  state.mutate(() => {
                    b.x = Number(e.target.value) || 0;
                  });
                  onRefresh();
                }}
              />
            </label>
            <label className="ed-field">
              Y
              <input
                type="number"
                className="ed-input"
                value={b.y}
                onChange={(e) => {
                  state.mutate(() => {
                    b.y = Number(e.target.value) || 0;
                  });
                  onRefresh();
                }}
              />
            </label>
            <label className="ed-field">
              Z
              <input
                type="number"
                className="ed-input"
                value={b.z ?? 0}
                onChange={(e) => {
                  state.mutate(() => {
                    b.z = Number(e.target.value) || 0;
                  });
                  onRefresh();
                }}
              />
            </label>
          </div>
          <label className="ed-row" style={{ fontSize: 12 }}>
            <input
              type="checkbox"
              style={{ flex: 'none' }}
              checked={Boolean(b.recruitable)}
              onChange={(e) => {
                state.mutate(() => {
                  b.recruitable = e.target.checked;
                });
                onRefresh();
              }}
            />
            Recruitable (inactive until spoken to)
          </label>
          {b.recruitable && (
            <label className="ed-field">
              Recruit Dialogue Script
              <select
                className="ed-select"
                value={b.recruitDialogueId ?? ''}
                onChange={(e) => {
                  state.mutate(() => {
                    b.recruitDialogueId = e.target.value || undefined;
                  });
                  onRefresh();
                }}
              >
                <option value="">(None — instant recruit)</option>
                {state.dialogues.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.id}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className="ed-btn ed-btn-danger"
            onClick={() => {
              state.deleteSelected();
              onRefresh();
            }}
          >
            Delete Block
          </button>
        </div>
      );
    }

    if (sel.kind === 'npc') {
      const npc = state.npcs[sel.index];
      if (!npc) return null;
      return (
        <div className="ed-card">
          <div className="ed-section-title">NPC Character</div>
          <label className="ed-field">
            Name
            <input
              type="text"
              className="ed-input"
              value={npc.name}
              onChange={(e) => {
                state.mutate(() => {
                  npc.name = e.target.value;
                });
                onRefresh();
              }}
            />
          </label>
          <label className="ed-field">
            Archetype
            <select
              className="ed-select"
              value={npc.visual}
              onChange={(e) => {
                state.mutate(() => {
                  npc.visual = e.target.value as NpcVisualKind;
                });
                onRefresh();
              }}
            >
              <option value="numberblock_friend">Numberblock Friend</option>
              <option value="antagonist">Antagonist (Villain)</option>
              <option value="signpost">Signpost</option>
              <option value="star_guide">Star Guide</option>
            </select>
          </label>
          {npc.visual === 'numberblock_friend' && (
            <label className="ed-field">
              Friend Number
              <input
                type="number"
                min={1}
                max={20}
                className="ed-input"
                value={npc.value ?? 5}
                onChange={(e) => {
                  state.mutate(() => {
                    npc.value = Math.max(1, Number(e.target.value) || 1);
                  });
                  onRefresh();
                }}
              />
            </label>
          )}
          <label className="ed-field">
            Dialogue Script
            <select
              className="ed-select"
              value={npc.dialogueId}
              onChange={(e) => {
                state.mutate(() => {
                  npc.dialogueId = e.target.value;
                });
                onRefresh();
              }}
            >
              {state.dialogues.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.id}
                </option>
              ))}
            </select>
          </label>
          <div className="ed-row">
            <button
              type="button"
              className="ed-btn"
              onClick={() => onPreviewDialogue(npc.dialogueId)}
            >
              Preview Talk
            </button>
            <button
              type="button"
              className="ed-btn ed-btn-danger"
              onClick={() => {
                state.deleteSelected();
                onRefresh();
              }}
            >
              Delete
            </button>
          </div>
        </div>
      );
    }

    if (sel.kind === 'mirror') {
      const m = state.mirrors[sel.index];
      if (!m) return null;
      return (
        <div className="ed-card">
          <div className="ed-section-title">Magic Mirror</div>
          <label className="ed-field">
            Max Copies
            <input
              type="number"
              min={1}
              max={10}
              className="ed-input"
              value={m.maxCopies ?? 1}
              onChange={(e) => {
                state.mutate(() => {
                  m.maxCopies = Math.max(1, Number(e.target.value) || 1);
                });
                onRefresh();
              }}
            />
          </label>
          <div className="ed-row">
            <label className="ed-field">
              Exit dX
              <input
                type="number"
                className="ed-input"
                value={m.exitOffset.x}
                onChange={(e) => {
                  state.mutate(() => {
                    m.exitOffset.x = Number(e.target.value) || 0;
                  });
                  onRefresh();
                }}
              />
            </label>
            <label className="ed-field">
              Exit dZ
              <input
                type="number"
                className="ed-input"
                value={m.exitOffset.z}
                onChange={(e) => {
                  state.mutate(() => {
                    m.exitOffset.z = Number(e.target.value) || 0;
                  });
                  onRefresh();
                }}
              />
            </label>
          </div>
          <button
            type="button"
            className="ed-btn ed-btn-danger"
            onClick={() => {
              state.deleteSelected();
              onRefresh();
            }}
          >
            Delete Mirror
          </button>
        </div>
      );
    }

    if (sel.kind === 'track') {
      const t = state.numberTracks[sel.index];
      if (!t) return null;
      return (
        <div className="ed-card">
          <div className="ed-section-title">NumberTrack ({t.id})</div>
          <div className="ed-row">
            <label className="ed-field">
              Ray Factor
              <input
                type="number"
                min={1}
                max={12}
                className="ed-input"
                value={t.trackFactor}
                onChange={(e) => {
                  state.mutate(() => {
                    t.trackFactor = Math.max(1, Number(e.target.value) || 1);
                  });
                  onRefresh();
                }}
              />
            </label>
            <label className="ed-field">
              Ray Axis
              <select
                className="ed-select"
                value={t.rayAxis ?? 'y'}
                onChange={(e) => {
                  state.mutate(() => {
                    t.rayAxis = e.target.value as RayAxis;
                  });
                  onRefresh();
                }}
              >
                <option value="y">Y (Height)</option>
                <option value="z">Z (3D Width)</option>
                <option value="x">X (3D Width)</option>
              </select>
            </label>
          </div>
          <div className="ed-hint">
            Tip: With this track selected, switch to the <strong>Track</strong> tool and click in
            the viewport to append waypoints!
          </div>
          {t.waypoints.map((wp, idx) => (
            <div key={idx} className="ed-row">
              <span style={{ flex: 'none', fontSize: 11, color: '#94a3b8' }}>#{idx + 1}</span>
              <input
                type="number"
                step={0.5}
                className="ed-input"
                value={wp.x}
                onChange={(e) => {
                  state.mutate(() => {
                    wp.x = Number(e.target.value) || 0;
                  });
                  onRefresh();
                }}
              />
              <input
                type="number"
                step={0.5}
                className="ed-input"
                value={wp.y}
                onChange={(e) => {
                  state.mutate(() => {
                    wp.y = Number(e.target.value) || 0;
                  });
                  onRefresh();
                }}
              />
              <input
                type="number"
                step={0.5}
                className="ed-input"
                value={wp.z}
                onChange={(e) => {
                  state.mutate(() => {
                    wp.z = Number(e.target.value) || 0;
                  });
                  onRefresh();
                }}
              />
              {t.waypoints.length > 2 && (
                <button
                  type="button"
                  className="ed-btn ed-btn-danger"
                  style={{ flex: 'none', padding: '4px 7px' }}
                  onClick={() => {
                    state.mutate(() => {
                      t.waypoints.splice(idx, 1);
                    });
                    onRefresh();
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            className="ed-btn ed-btn-danger"
            onClick={() => {
              state.deleteSelected();
              onRefresh();
            }}
          >
            Delete Track
          </button>
        </div>
      );
    }

    if (sel.kind === 'trigger') {
      const tr = state.triggers[sel.index];
      if (!tr) return null;
      return (
        <div className="ed-card">
          <div className="ed-section-title">Story Trigger ({tr.id})</div>
          <label className="ed-field">
            Trigger Type
            <select
              className="ed-select"
              value={tr.type}
              onChange={(e) => {
                state.mutate(() => {
                  tr.type = e.target.value as 'onLevelStart' | 'onEnterZone' | 'onSimEvent';
                });
                onRefresh();
              }}
            >
              <option value="onEnterZone">On Enter Zone</option>
              <option value="onLevelStart">On Level Start</option>
              <option value="onSimEvent">On Sim Event</option>
            </select>
          </label>
          {tr.type === 'onSimEvent' && (
            <label className="ed-field">
              Event Type
              <select
                className="ed-select"
                value={tr.eventType ?? 'dimensionShift'}
                onChange={(e) => {
                  state.mutate(() => {
                    tr.eventType = e.target.value;
                  });
                  onRefresh();
                }}
              >
                <option value="dimensionShift">dimensionShift</option>
                <option value="rayPickup">rayPickup</option>
                <option value="trackMismatch">trackMismatch</option>
                <option value="mirrorClone">mirrorClone</option>
                <option value="combine">combine</option>
                <option value="split">split</option>
                <option value="blockRecruited">blockRecruited</option>
              </select>
            </label>
          )}
          <label className="ed-field">
            Dialogue Script
            <select
              className="ed-select"
              value={tr.dialogueId}
              onChange={(e) => {
                state.mutate(() => {
                  tr.dialogueId = e.target.value;
                });
                onRefresh();
              }}
            >
              {state.dialogues.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.id}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="ed-btn ed-btn-danger"
            onClick={() => {
              state.deleteSelected();
              onRefresh();
            }}
          >
            Delete Trigger
          </button>
        </div>
      );
    }

    return (
      <div className="ed-card">
        <div className="ed-section-title">Selected: {sel.kind}</div>
        {sel.kind !== 'goal' && (
          <button
            type="button"
            className="ed-btn ed-btn-danger"
            onClick={() => {
              state.deleteSelected();
              onRefresh();
            }}
          >
            Delete {sel.kind}
          </button>
        )}
      </div>
    );
  };

  const renderDialogueEditor = () => {
    const safeIdx = Math.min(selectedScriptIdx, Math.max(0, state.dialogues.length - 1));
    const script = state.dialogues[safeIdx];

    return (
      <>
        <div className="ed-row">
          <select
            className="ed-select"
            value={safeIdx}
            onChange={(e) => setSelectedScriptIdx(Number(e.target.value))}
          >
            {state.dialogues.length === 0 && <option value={0}>(No scripts yet)</option>}
            {state.dialogues.map((d, i) => (
              <option key={d.id} value={i}>
                {d.id} ({d.lines.length})
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ed-btn"
            style={{ flex: 'none' }}
            onClick={() => {
              state.addDialogueScript();
              setSelectedScriptIdx(state.dialogues.length - 1);
              onRefresh();
            }}
          >
            + Script
          </button>
        </div>

        {script && (
          <div className="ed-card">
            <div className="ed-row">
              <input
                type="text"
                className="ed-input"
                value={script.id}
                onChange={(e) => {
                  state.mutate(() => {
                    script.id = e.target.value;
                  });
                  onRefresh();
                }}
              />
              <button
                type="button"
                className="ed-btn"
                style={{ flex: 'none' }}
                onClick={() => onPreviewDialogue(script.id)}
              >
                Preview
              </button>
            </div>
            <label className="ed-row" style={{ fontSize: 12 }}>
              <input
                type="checkbox"
                style={{ flex: 'none' }}
                checked={script.blocking !== false}
                onChange={(e) => {
                  state.mutate(() => {
                    script.blocking = e.target.checked;
                  });
                  onRefresh();
                }}
              />
              Pause gameplay while open (blocking)
            </label>

            {script.lines.map((line, lIdx) => (
              <div key={lIdx} className="ed-card" style={{ background: 'rgba(15,23,42,0.75)' }}>
                <div className="ed-row">
                  <input
                    type="text"
                    className="ed-input"
                    placeholder="Line Audio ID"
                    value={line.id}
                    onChange={(e) => {
                      state.mutate(() => {
                        line.id = e.target.value;
                      });
                      onRefresh();
                    }}
                  />
                  {script.lines.length > 1 && (
                    <button
                      type="button"
                      className="ed-btn ed-btn-danger"
                      style={{ flex: 'none', padding: '4px 7px' }}
                      onClick={() => {
                        state.mutate(() => {
                          script.lines.splice(lIdx, 1);
                        });
                        onRefresh();
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
                <div className="ed-audio-tag">VO: {VoicePlayer.resolveAudioUrl(line)}</div>
                <div className="ed-row">
                  <input
                    type="text"
                    className="ed-input"
                    placeholder="Speaker Name"
                    value={line.speakerName}
                    onChange={(e) => {
                      state.mutate(() => {
                        line.speakerName = e.target.value;
                      });
                      onRefresh();
                    }}
                  />
                  <select
                    className="ed-select"
                    value={line.speakerKind}
                    onChange={(e) => {
                      state.mutate(() => {
                        line.speakerKind = e.target.value as SpeakerKind;
                      });
                      onRefresh();
                    }}
                  >
                    <option value="block">Block</option>
                    <option value="npc">NPC</option>
                    <option value="environment">Environment</option>
                    <option value="narrator">Narrator</option>
                  </select>
                </div>
                <div className="ed-row">
                  <select
                    className="ed-select"
                    value={line.mood ?? 'happy'}
                    onChange={(e) => {
                      state.mutate(() => {
                        line.mood = e.target.value as SpeakerMood;
                      });
                      onRefresh();
                    }}
                  >
                    <option value="happy">Happy</option>
                    <option value="excited">Excited</option>
                    <option value="curious">Curious</option>
                    <option value="thinking">Thinking</option>
                    <option value="mischievous">Mischievous</option>
                  </select>
                  <select
                    className="ed-select"
                    value={line.speakerVisual ?? ''}
                    onChange={(e) => {
                      state.mutate(() => {
                        line.speakerVisual = (e.target.value || undefined) as
                          | NpcVisualKind
                          | undefined;
                      });
                      onRefresh();
                    }}
                  >
                    <option value="">(Portrait: Value/Env)</option>
                    <option value="antagonist">Antagonist</option>
                    <option value="signpost">Signpost</option>
                    <option value="star_guide">Star Guide</option>
                    <option value="numberblock_friend">Friend</option>
                  </select>
                </div>
                <textarea
                  className="ed-textarea"
                  value={line.text}
                  onChange={(e) => {
                    state.mutate(() => {
                      line.text = e.target.value;
                    });
                    onRefresh();
                  }}
                />
              </div>
            ))}

            <div className="ed-row">
              <button
                type="button"
                className="ed-btn"
                onClick={() => {
                  state.addDialogueLine(safeIdx);
                  onRefresh();
                }}
              >
                + Add Line
              </button>
              <button
                type="button"
                className="ed-btn ed-btn-danger"
                onClick={() => {
                  state.mutate(() => {
                    state.dialogues.splice(safeIdx, 1);
                  });
                  setSelectedScriptIdx(Math.max(0, safeIdx - 1));
                  onRefresh();
                }}
              >
                Delete Script
              </button>
            </div>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="editor-shell" aria-label="Level Designer">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={handleImportFile}
      />

      {/* Top Studio Bar */}
      <div className="editor-topbar">
        <div className="editor-bar-group">
          <button type="button" className="ed-btn ed-btn-play" onClick={onPlaytest}>
            ▶ Playtest
          </button>
          <button
            type="button"
            className={`ed-btn ${state.viewMode === '2D' ? 'active' : ''}`}
            onClick={() => setViewMode('2D')}
          >
            2D Slice
          </button>
          <button
            type="button"
            className={`ed-btn ${state.viewMode === '3D' ? 'active' : ''}`}
            onClick={() => setViewMode('3D')}
          >
            3D Diorama
          </button>

          {state.viewMode === '2D' ? (
            <div className="editor-bar-group">
              <button
                type="button"
                className="ed-btn"
                onClick={() => {
                  state.activeZ -= 1;
                  onRefresh();
                }}
              >
                Z−
              </button>
              <span style={{ fontSize: 13, fontWeight: 800 }}>Z = {state.activeZ}</span>
              <button
                type="button"
                className="ed-btn"
                onClick={() => {
                  state.activeZ += 1;
                  onRefresh();
                }}
              >
                Z+
              </button>
            </div>
          ) : (
            <div className="editor-bar-group">
              <button
                type="button"
                className={`ed-btn ${state.placementMode3D === 'slice' ? 'active' : ''}`}
                onClick={() => setPlacement3D('slice')}
              >
                Floor Plane
              </button>
              <button
                type="button"
                className={`ed-btn ${state.placementMode3D === 'voxel' ? 'active' : ''}`}
                onClick={() => setPlacement3D('voxel')}
              >
                Face Snap
              </button>
              <button
                type="button"
                className="ed-btn"
                onClick={() => {
                  state.activeY = Math.max(0, state.activeY - 1);
                  onRefresh();
                }}
              >
                Y−
              </button>
              <span style={{ fontSize: 13, fontWeight: 800 }}>Y = {state.activeY}</span>
              <button
                type="button"
                className="ed-btn"
                onClick={() => {
                  state.activeY += 1;
                  onRefresh();
                }}
              >
                Y+
              </button>
            </div>
          )}
        </div>

        <div className="editor-bar-group">
          <button
            type="button"
            className="ed-btn"
            disabled={!state.canUndo()}
            onClick={() => {
              state.undo();
              onRefresh();
            }}
          >
            ↶ Undo
          </button>
          <button
            type="button"
            className="ed-btn"
            disabled={!state.canRedo()}
            onClick={() => {
              state.redo();
              onRefresh();
            }}
          >
            ↷ Redo
          </button>
          <button type="button" className="ed-btn" onClick={() => onLoadBuiltIn('level01')}>
            Load L1
          </button>
          <button type="button" className="ed-btn" onClick={() => onLoadBuiltIn('level02')}>
            Load L2
          </button>
          <button type="button" className="ed-btn" onClick={() => onLoadBuiltIn('demo01')}>
            Demo 1
          </button>
          <button type="button" className="ed-btn" onClick={() => onLoadBuiltIn('demo02')}>
            Demo 2
          </button>
          <button
            type="button"
            className="ed-btn"
            onClick={() => {
              state.loadLevel(createBlankLevel('MODE_2D'), true);
              onRefresh();
            }}
          >
            New 2D
          </button>
          <button
            type="button"
            className="ed-btn"
            onClick={() => {
              state.loadLevel(createBlankLevel('MODE_3D'), true);
              onRefresh();
            }}
          >
            New 3D
          </button>
          <button
            type="button"
            className="ed-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            Import
          </button>
          <button type="button" className="ed-btn" onClick={handleExportJson}>
            Export JSON
          </button>
          <span
            className={`ed-pill ${warnings.length > 0 ? 'warn' : ''}`}
            title={warnings.join('\n') || 'Level looks valid!'}
          >
            {warnings.length === 0 ? '✓ Valid' : `⚠ ${warnings.length}`}
          </span>
          <button type="button" className="ed-btn ed-btn-danger" onClick={onCloseEditor}>
            ✕ Exit
          </button>
        </div>
      </div>

      {/* Left Tool Palette & Right Inspector */}
      <div className="editor-middle">
        <aside className="editor-sidebar-left">
          <div>
            <div className="ed-section-title">Terrain</div>
            <div className="ed-tool-grid">
              {TERRAIN_TOOLS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`ed-btn ${state.tool === t.id ? 'active' : ''}`}
                  onClick={() => setTool(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {state.tool === 'box_fill' && (
            <label className="ed-field">
              Box Material
              <select
                className="ed-select"
                value={state.boxStyle}
                onChange={(e) => {
                  state.boxStyle = e.target.value as TileStyle;
                  onRefresh();
                }}
              >
                <option value="grass">Grass</option>
                <option value="wood">Wood</option>
                <option value="stone">Stone</option>
                <option value="bridge">Bridge</option>
              </select>
            </label>
          )}

          <div>
            <div className="ed-section-title">Entities & Story</div>
            <div className="ed-tool-grid">
              {ENTITY_TOOLS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`ed-btn ${state.tool === t.id ? 'active' : ''}`}
                  onClick={() => setTool(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Context Brush Settings */}
          {state.tool === 'place_block' && (
            <div className="ed-card">
              <div className="ed-section-title">Block Brush</div>
              <label className="ed-field">
                Number
                <input
                  type="number"
                  min={1}
                  max={20}
                  className="ed-input"
                  value={state.brushBlockValue}
                  onChange={(e) => {
                    state.brushBlockValue = Math.max(1, Number(e.target.value) || 1);
                    onRefresh();
                  }}
                />
              </label>
              <label className="ed-row" style={{ fontSize: 12 }}>
                <input
                  type="checkbox"
                  style={{ flex: 'none' }}
                  checked={state.brushBlockRecruitable}
                  onChange={(e) => {
                    state.brushBlockRecruitable = e.target.checked;
                    onRefresh();
                  }}
                />
                Start unrecruited
              </label>
            </div>
          )}

          {state.tool === 'place_npc' && (
            <div className="ed-card">
              <div className="ed-section-title">NPC Brush</div>
              <select
                className="ed-select"
                value={state.brushNpcVisual}
                onChange={(e) => {
                  state.brushNpcVisual = e.target.value as NpcVisualKind;
                  onRefresh();
                }}
              >
                <option value="numberblock_friend">Friend</option>
                <option value="antagonist">Antagonist</option>
                <option value="signpost">Signpost</option>
                <option value="star_guide">Star Guide</option>
              </select>
              {state.brushNpcVisual === 'numberblock_friend' && (
                <label className="ed-field">
                  Friend Value
                  <input
                    type="number"
                    min={1}
                    max={20}
                    className="ed-input"
                    value={state.brushNpcValue}
                    onChange={(e) => {
                      state.brushNpcValue = Math.max(1, Number(e.target.value) || 1);
                      onRefresh();
                    }}
                  />
                </label>
              )}
            </div>
          )}

          {state.tool === 'place_track' && (
            <div className="ed-card">
              <div className="ed-section-title">Track Brush</div>
              <div className="ed-row">
                <label className="ed-field">
                  Rays
                  <input
                    type="number"
                    min={1}
                    max={12}
                    className="ed-input"
                    value={state.brushTrackFactor}
                    onChange={(e) => {
                      state.brushTrackFactor = Math.max(1, Number(e.target.value) || 1);
                      onRefresh();
                    }}
                  />
                </label>
                <label className="ed-field">
                  Axis
                  <select
                    className="ed-select"
                    value={state.brushTrackAxis}
                    onChange={(e) => {
                      state.brushTrackAxis = e.target.value as RayAxis;
                      onRefresh();
                    }}
                  >
                    <option value="y">Y</option>
                    <option value="z">Z</option>
                    <option value="x">X</option>
                  </select>
                </label>
              </div>
            </div>
          )}
        </aside>

        <aside className="editor-sidebar-right">
          <div className="ed-tabs">
            <button
              type="button"
              className={`ed-btn ${rightTab === 'entity' ? 'active' : ''}`}
              onClick={() => setRightTab('entity')}
            >
              Entity
            </button>
            <button
              type="button"
              className={`ed-btn ${rightTab === 'dialogues' ? 'active' : ''}`}
              onClick={() => setRightTab('dialogues')}
            >
              Dialogues
            </button>
            <button
              type="button"
              className={`ed-btn ${rightTab === 'level' ? 'active' : ''}`}
              onClick={() => setRightTab('level')}
            >
              Level
            </button>
          </div>

          {rightTab === 'entity' && renderEntityInspector()}
          {rightTab === 'dialogues' && renderDialogueEditor()}
          {rightTab === 'level' && (
            <div className="ed-card">
              <div className="ed-section-title">Level Metadata</div>
              <label className="ed-field">
                Level ID
                <input
                  type="text"
                  className="ed-input"
                  value={state.id}
                  onChange={(e) => {
                    state.mutate(() => {
                      state.id = e.target.value;
                    });
                    onRefresh();
                  }}
                />
              </label>
              <label className="ed-field">
                Level Name
                <input
                  type="text"
                  className="ed-input"
                  value={state.name}
                  onChange={(e) => {
                    state.mutate(() => {
                      state.name = e.target.value;
                    });
                    onRefresh();
                  }}
                />
              </label>
              <label className="ed-field">
                Starting Mode
                <select
                  className="ed-select"
                  value={state.mode}
                  onChange={(e) => {
                    state.mutate(() => {
                      state.mode = e.target.value as 'MODE_2D' | 'MODE_3D';
                    });
                    onRefresh();
                  }}
                >
                  <option value="MODE_2D">MODE_2D (Flatland)</option>
                  <option value="MODE_3D">MODE_3D (Isometric 3D)</option>
                </select>
              </label>
              {warnings.length > 0 && (
                <div className="ed-card" style={{ borderColor: '#f59e0b' }}>
                  <div className="ed-section-title" style={{ color: '#fde68a' }}>
                    Warnings
                  </div>
                  {warnings.map((w, i) => (
                    <div key={i} className="ed-hint" style={{ color: '#fde68a' }}>
                      • {w}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Status Bar */}
      <div className="editor-statusbar">
        <span>
          Cursor:{' '}
          {hoverCell ? `(${hoverCell.x}, ${hoverCell.y}, ${hoverCell.z})` : '—'} | Voxels:{' '}
          {state.voxels.size} | Blocks: {state.blocks.length} | NPCs: {state.npcs.length}
        </span>
        <span>
          Left-click: Paint/Place • Right-drag: {state.viewMode === '3D' ? 'Orbit' : 'Pan'} •
          WASD/Arrows: Pan • Scroll: Zoom • [ / ]: Layer • F2: Toggle Editor
        </span>
      </div>
    </div>
  );
};
