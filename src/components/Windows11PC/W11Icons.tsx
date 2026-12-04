import React from 'react';

export type W11IconName =
  | 'store'
  | 'home'
  | 'crate'
  | 'cart'
  | 'delivery'
  | 'cctv'
  | 'staff'
  | 'calc'
  | 'notes'
  | 'cube3d'
  | 'tag'
  | 'chart'
  | 'bolt'
  | 'wrench'
  | 'clock'
  | 'power'
  | 'wifi'
  | 'star'
  | 'check';

export const W11FlagIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <rect x="2" y="2" width="9.2" height="9.2" rx="1.2" fill="#38BDF8" />
    <rect x="12.8" y="2" width="9.2" height="9.2" rx="1.2" fill="#0EA5E9" />
    <rect x="2" y="12.8" width="9.2" height="9.2" rx="1.2" fill="#0284C7" />
    <rect x="12.8" y="12.8" width="9.2" height="9.2" rx="1.2" fill="#0369A1" />
  </svg>
);

export const W11Icon: React.FC<{ name: string; size?: number }> = ({ name, size = 16 }) => {
  const s = size;
  let path: React.ReactNode = null;

  switch (name) {
    case 'store':
      path = (
        <path
          d="M4 10L6 4H18L20 10M4 10V19C4 19.6 4.4 20 5 20H19C19.6 20 20 19.6 20 19V10M4 10H20M9 20V14H15V20"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
      break;
    case 'home':
      path = (
        <path
          d="M3 10.5L12 3L21 10.5V20C21 20.6 20.6 21 20 21H4C3.4 21 3 20.6 3 20V10.5ZM9 21V13H15V21"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
      break;
    case 'crate':
      path = (
        <path
          d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3ZM12 12L20 7.5M12 12V21M12 12L4 7.5"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
      break;
    case 'cart':
      path = (
        <>
          <path
            d="M3 4H5.5L7.6 15H18.4L20.5 7H6.2"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="9.2" cy="18.8" r="1.4" fill="currentColor" />
          <circle cx="17.2" cy="18.8" r="1.4" fill="currentColor" />
        </>
      );
      break;
    case 'delivery':
      path = (
        <>
          <path
            d="M3 7H14V16H3V7ZM14 10H18.2L21 13V16H14V10Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="7" cy="17.5" r="1.8" fill="currentColor" />
          <circle cx="17.5" cy="17.5" r="1.8" fill="currentColor" />
        </>
      );
      break;
    case 'cctv':
      path = (
        <>
          <path
            d="M3 9L14 5L19 10L11 15L3 9ZM11 15V19H5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="17.5" cy="11.5" r="1.5" fill="currentColor" />
        </>
      );
      break;
    case 'staff':
      path = (
        <>
          <circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="1.9" />
          <path
            d="M3.5 19C4.2 15.8 6.4 14 9 14C11.6 14 13.8 15.8 14.5 19"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <circle cx="16.5" cy="9" r="2.3" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M15.5 14.5C17.8 14.8 19.6 16.4 20.2 19"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      );
      break;
    case 'calc':
      path = (
        <>
          <rect x="5" y="3" width="14" height="18" rx="2" stroke="currentColor" strokeWidth="1.9" />
          <path d="M8 7H16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="9" cy="12" r="1" fill="currentColor" />
          <circle cx="12" cy="12" r="1" fill="currentColor" />
          <circle cx="15" cy="12" r="1" fill="currentColor" />
          <circle cx="9" cy="15.5" r="1" fill="currentColor" />
          <circle cx="12" cy="15.5" r="1" fill="currentColor" />
          <circle cx="15" cy="15.5" r="1" fill="currentColor" />
        </>
      );
      break;
    case 'notes':
      path = (
        <>
          <path
            d="M6 3H14L19 8V20C19 20.6 18.6 21 18 21H6C5.4 21 5 20.6 5 20V4C5 3.4 5.4 3 6 3Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M9 11H15M9 15H15M14 3V8H19"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      );
      break;
    case 'cube3d':
      path = (
        <path
          d="M12 2.5L20 7V17L12 21.5L4 17V7L12 2.5ZM12 12L20 7M12 12V21.5M12 12L4 7"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
      break;
    case 'tag':
      path = (
        <>
          <path
            d="M4 11V5C4 4.4 4.4 4 5 4H11L20 13L13 20L4 11Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <circle cx="8.5" cy="8.5" r="1.3" fill="currentColor" />
        </>
      );
      break;
    case 'chart':
      path = (
        <path
          d="M4 19H20M7 16V11M12 16V7M17 16V13"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      );
      break;
    case 'bolt':
      path = (
        <path
          d="M13 2L5 13H11.5L10.5 22L19 10.5H12.5L13 2Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
      );
      break;
    case 'wrench':
      path = (
        <path
          d="M14.7 6.3C13.6 7.4 13.4 9.1 14.1 10.4L5.5 19L4 17.5L12.6 8.9C11.9 7.6 12.1 5.9 13.2 4.8C14.3 3.7 16 3.5 17.3 4.2L15.1 6.4L17.6 8.9L19.8 6.7C20.5 8 20.3 9.7 19.2 10.8C18.1 11.9 16.4 12.1 15.1 11.4"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
      break;
    case 'clock':
      path = (
        <>
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.9" />
          <path d="M12 7V12L15.5 14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </>
      );
      break;
    case 'power':
      path = (
        <path
          d="M12 3V11M7.2 6.2C5.2 7.8 4 10.2 4 13C4 17.4 7.6 21 12 21C16.4 21 20 17.4 20 13C20 10.2 18.8 7.8 16.8 6.2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      );
      break;
    case 'wifi':
      path = (
        <>
          <path
            d="M4 9C8.5 5 15.5 5 20 9M7 13C9.8 10.5 14.2 10.5 17 13M10.2 16.5C11.2 15.6 12.8 15.6 13.8 16.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="19.5" r="1.2" fill="currentColor" />
        </>
      );
      break;
    case 'star':
      path = (
        <path
          d="M12 3L14.7 8.5L20.8 9.4L16.4 13.7L17.4 19.8L12 16.9L6.6 19.8L7.6 13.7L3.2 9.4L9.3 8.5L12 3Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      );
      break;
    case 'check':
      path = (
        <path
          d="M5 12.5L9.5 17L19 7.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
      break;
    default:
      path = <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.9" />;
      break;
  }

  return (
    <span className="ui-ico" style={{ width: s, height: s }} aria-hidden="true">
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        {path}
      </svg>
    </span>
  );
};
