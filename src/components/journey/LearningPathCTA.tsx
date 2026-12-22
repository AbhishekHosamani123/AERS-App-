import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AERS_LEVELS, AERS_MODULES } from '../../data/journeyData';
import { readJourney, TOTAL_LEVELS } from '../../lib/progress';
import { assetUrl } from '../../utils/assetPath';
import './LearningPathCTA.css';


export function LearningPathCTA() {
  const navigate = useNavigate();
  const progress = useMemo(() => readJourney(), []);

  // Find active level data
  const currentLevel = useMemo(() => {
    return AERS_LEVELS.find((l) => l.id === progress.currentLevel) || AERS_LEVELS[0];
  }, [progress.currentLevel]);

  // Find active module data
  const currentModule = useMemo(() => {
    return AERS_MODULES.find((m) => m.id === currentLevel.moduleId) || AERS_MODULES[0];
  }, [currentLevel.moduleId]);

  // Calculate stats
  const totalStars = Object.values(progress.levelStars || {}).reduce((acc, s) => acc + s, 0);
  const completedCount = progress.completedLevels ? progress.completedLevels.length : 1;
  const progressPct = Math.round((completedCount / 24) * 100);

  function handleResume() {
    if (currentLevel.id >= 1 && currentLevel.id <= 4) {
      navigate(`/journey/level/${currentLevel.id}`);
    } else {
      navigate('/journey');
    }
  }

  return (
    <section className="learning-cta-card" aria-label="Current Learning Stage">
      {/* Decorative Compass Graphic Asset in Top-Right Corner */}
      <div className="learning-cta-card__compass-wrap" aria-hidden="true">
        <img
          src={assetUrl('/clock.png')}
          alt=""
          className="learning-cta-card__compass-img"
        />
      </div>

      {/* Top Section with Status Badge & Module Title */}
      <div className="learning-cta-card__header-row">
        <div className="learning-cta-card__header-left">
          <div className="learning-cta-card__stage-pill">
            <span className="learning-cta-card__stage-dot" />
            <span>NOW LEARNING</span>
          </div>

          <div className="learning-cta-card__module-info">
            <h2 className="learning-cta-card__module-title">{currentModule.name}</h2>
          </div>
        </div>
      </div>

      {/* Level Section with Blue Badge and Details */}
      <div className="learning-cta-card__level-row">
        <div className="learning-cta-card__level-badge">
          <span className="learning-cta-card__level-num">{currentLevel.numberStr}</span>
          <span className="learning-cta-card__level-label">Level</span>
        </div>

        <div className="learning-cta-card__level-details">
          <h3 className="learning-cta-card__level-title">{currentLevel.title}</h3>
        </div>
      </div>

      {/* Overall Journey Progress */}
      <div className="learning-cta-card__progress-block">
        <div className="learning-cta-card__progress-meta">
          <span className="learning-cta-card__progress-title">Overall Progress</span>
          <span className="learning-cta-card__progress-stat">
            {progressPct}% ({completedCount}/24 Levels)
          </span>
        </div>
        <div className="learning-cta-card__progress-track">
          <div
            className="learning-cta-card__progress-fill"
            style={{ width: `${Math.max(progressPct, 5)}%` }}
          />
        </div>
      </div>

      {/* Stats Row (3 Columns: Stars, Streak, Goal) */}
      <div className="learning-cta-card__stats-row">
        <div className="learning-cta-card__stat-col">
          <span className="learning-cta-card__stat-icon">⭐</span>
          <div className="learning-cta-card__stat-text">
            <strong>{totalStars} / 72</strong>
            <small>Stars Earned</small>
          </div>
        </div>

        <div className="learning-cta-card__stat-divider" />

        <div className="learning-cta-card__stat-col">
          <span className="learning-cta-card__stat-icon">📘</span>
          <div className="learning-cta-card__stat-text">
            <strong>{completedCount} / {TOTAL_LEVELS}</strong>
            <small>Levels Done</small>
          </div>
        </div>
      </div>

      {/* Primary Action Button */}
      <button
        className="learning-cta-card__cta-btn"
        onClick={handleResume}
        aria-label={`Continue Level ${currentLevel.id}: ${currentLevel.title}`}
      >
        <span className="learning-cta-card__cta-text">Continue Level {currentLevel.id}</span>
        <span className="learning-cta-card__cta-arrow">→</span>
      </button>
    </section>
  );
}
