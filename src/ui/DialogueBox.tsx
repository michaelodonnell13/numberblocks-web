import React from 'react';
import type { DialogueLine } from '../core/dialogueTypes';
import { getBlockPalette } from '../core/shapeMath';
import type { ActiveBlockingDialogue } from '../game/DialogueManager';

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

const SpeakerPortrait: React.FC<{ line: DialogueLine }> = ({ line }) => {
  if (line.speakerVisual === 'antagonist') {
    return (
      <div className="dialogue-avatar avatar-antagonist" aria-hidden="true">
        <svg width="42" height="42" viewBox="0 0 24 24" fill="none">
          <path d="M4 10l3-6 5 4 5-4 3 6H4z" fill="#f43f5e" />
          <rect x="4" y="10" width="16" height="11" rx="3" fill="#581c87" />
          <circle cx="9.5" cy="14.5" r="1.6" fill="#fef08a" />
          <circle cx="14.5" cy="14.5" r="1.6" fill="#fef08a" />
          <path d="M9 18.2q3 1.8 6-0.8" stroke="#f43f5e" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (line.speakerVisual === 'signpost') {
    return (
      <div className="dialogue-avatar avatar-signpost" aria-hidden="true">
        <svg width="38" height="38" viewBox="0 0 24 24" fill="none">
          <rect x="3" y="4" width="18" height="12" rx="3" fill="#fef3c7" stroke="#b45309" strokeWidth="2.2" />
          <rect x="10.5" y="16" width="3" height="5" fill="#92400e" />
          <path d="M12 7.2v3.8" stroke="#d97706" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="12" cy="13.4" r="1.3" fill="#d97706" />
        </svg>
      </div>
    );
  }

  if (line.speakerVisual === 'star_guide') {
    return (
      <div className="dialogue-avatar avatar-guide" aria-hidden="true">
        <svg width="38" height="38" viewBox="0 0 24 24" fill="#fde047" stroke="#ffffff" strokeWidth="1.4">
          <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5.9 20.6l1.4-6.8-5.1-4.7 6.9-.8L12 2z" />
        </svg>
      </div>
    );
  }

  if (line.speakerValue !== undefined) {
    const pal = getBlockPalette(line.speakerValue);
    const bg = hexToCss(pal.trim ?? pal.main);
    return (
      <div className="dialogue-avatar" style={{ backgroundColor: bg }} aria-hidden="true">
        {line.speakerValue}
      </div>
    );
  }

  return (
    <div className="dialogue-avatar avatar-env" aria-hidden="true">
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.2">
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      </svg>
    </div>
  );
};

export interface DialogueBoxProps {
  blocking: ActiveBlockingDialogue | null;
  banner: DialogueLine | null;
  onAdvance: () => void;
}

export const DialogueBox: React.FC<DialogueBoxProps> = ({ blocking, banner, onAdvance }) => {
  return (
    <>
      {/* Non-blocking quick reactive hint banner */}
      {!blocking && banner && (
        <div className="dialogue-banner" role="status" aria-live="polite">
          <SpeakerPortrait line={banner} />
          <div className="dialogue-banner-body">
            <div className="dialogue-speaker-name">{banner.speakerName}</div>
            <div className="dialogue-banner-text">{banner.text}</div>
          </div>
        </div>
      )}

      {/* Blocking story / NPC conversation card (pauses movement while open) */}
      {blocking && (
        <div
          className="dialogue-backdrop"
          onClick={onAdvance}
          role="dialog"
          aria-modal="true"
          aria-label={`${blocking.line.speakerName} speaking`}
        >
          <div
            className={`dialogue-card ${blocking.line.speakerVisual === 'antagonist' ? 'is-antagonist' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onAdvance();
            }}
          >
            <SpeakerPortrait line={blocking.line} />

            <div className="dialogue-content">
              <div className="dialogue-header">
                <span className="dialogue-speaker-name">{blocking.line.speakerName}</span>
                {blocking.totalLines > 1 && (
                  <span className="dialogue-dots" aria-hidden="true">
                    {Array.from({ length: blocking.totalLines }).map((_, i) => (
                      <span
                        key={i}
                        className={`dialogue-dot ${i === blocking.lineIndex ? 'active' : ''}`}
                      />
                    ))}
                  </span>
                )}
              </div>
              <p className="dialogue-text">{blocking.line.text}</p>
            </div>

            <button
              type="button"
              className="dialogue-next-btn"
              onClick={(e) => {
                e.stopPropagation();
                onAdvance();
              }}
              aria-label={
                blocking.lineIndex + 1 < blocking.totalLines ? 'Next dialogue' : 'Close dialogue'
              }
            >
              {blocking.lineIndex + 1 < blocking.totalLines ? (
                <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              ) : (
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
