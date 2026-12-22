import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/icons/Icon';
import { AppHeader } from '../components/ui/AppHeader';
import { AERS_LEVELS } from '../data/journeyData';
import { readJourney } from '../lib/progress';
import './OffersScreen.css';

/** The student's own finished levels, shown on the Offers tab while mentor reviews are not live. */
export function MyWorkScreen() {
  const navigate = useNavigate();
  const { completedLevels, levelStars, currentLevel } = readJourney();
  const finished = AERS_LEVELS.filter((l) => completedLevels.includes(l.id));

  return (
    <div className="offers">
      <AppHeader />
      <div className="offers__scroll">
        <h1 className="offers__title offers__title--mywork">My work</h1>
        {finished.length === 0 ? (
          <div className="offers__empty-card">
            <span style={{ fontSize: 32, display: 'block', marginBottom: 8 }}>📁</span>
            <strong>Nothing here yet</strong>
            <p>Finish a level to see it here.</p>
            <button className="offers__rate-btn offers__rate-btn--blue" onClick={() => navigate(`/journey/level/${currentLevel}`)}>
              Start Level {currentLevel}
            </button>
          </div>
        ) : (
          finished.map((l) => {
            const stars = levelStars[l.id] || 1;
            return (
              <article key={l.id} className="coupon coupon--blue">
                <div className="coupon__text">
                  <div className="coupon__tag-row">
                    <span className="coupon__tag">Level {String(l.id).padStart(2, '0')}</span>
                    <span className="coupon__score-tag">✓ Done</span>
                  </div>
                  <h3>{l.title}</h3>
                  <span className="coupon__stars-row" aria-label={`${stars} of 3 stars`}>{'★'.repeat(stars)}</span>
                </div>
                <div className="coupon__actions">
                  <button className="coupon__go" onClick={() => navigate(`/journey/level/${l.id}`)}>
                    <span>Open Lesson</span> <Icon name="arrow-right" size={13} />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
