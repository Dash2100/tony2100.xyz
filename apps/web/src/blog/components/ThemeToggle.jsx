import { useState } from 'react';
import { isDark, toggleTheme } from '../theme.js';

/** Sun and moon share one SVG; CSS morphs between them from the `.dark` class. */
export default function ThemeToggle({ className = '', iconClassName = '' }) {
  const [dark, setDark] = useState(isDark);
  const label = dark ? '切換為淺色模式' : '切換為深色模式';
  return (
    <button type="button" className={`theme-toggle nav-link ${className}`}
      aria-label={label} title={label} aria-pressed={dark}
      onClick={() => setDark(toggleTheme())}>
      <svg className={iconClassName} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <g className="theme-sun">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
        </g>
        <path className="theme-moon" d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
      </svg>
    </button>
  );
}
