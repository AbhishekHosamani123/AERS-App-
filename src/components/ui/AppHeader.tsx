import { BRAND } from '../../branding/brand';
import { readinessPct } from '../../lib/progress';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Logo } from '../brand/Logo';
import { Icon } from '../icons/Icon';
import { assetUrl } from '../../utils/assetPath';
import './AppHeader.css';

export interface AppHeaderProps {
  unreadNotifs?: number;
  rightSlot?: ReactNode;
  subtitle?: string;
}

export function AppHeader({ unreadNotifs = BRAND.SHOW_SAMPLE_CONTENT ? 3 : 0, rightSlot, subtitle }: AppHeaderProps) {
  const navigate = useNavigate();

  return (
    <header className="app-header">
      <div
        className="app-header__left"
        onClick={() => navigate('/home')}
        role="button"
        tabIndex={0}
        title="AERS Home"
      >
        <Logo withWordmark size={26} />
        {subtitle && <span className="app-header__subtitle">{subtitle}</span>}
      </div>

      <div className="app-header__actions">
        {rightSlot ? (
          rightSlot
        ) : (
          <>
            <button
              className="app-header__passportpill"
              onClick={() => navigate('/account')}
              aria-label={`Passport ${readinessPct()}%`}
              title="AERS Passport"
            >
              <Icon name="shield" size={14} strokeWidth={2.4} />
              <span>Passport <strong>{readinessPct()}%</strong></span>
            </button>
            <button
              className="app-header__notifbtn"
              onClick={() => navigate('/notifications')}
              aria-label={`Notifications${unreadNotifs > 0 ? ` (${unreadNotifs} unread)` : ''}`}
              title="Notifications"
            >
              <img src={assetUrl('/bell_icon.png')} alt="Notifications" className="app-header__notif-bell-img" />
              {unreadNotifs > 0 && (
                <span className="app-header__notif-count-badge">
                  {unreadNotifs > 99 ? '99+' : unreadNotifs}
                </span>
              )}
            </button>
          </>
        )}
      </div>
    </header>
  );
}
