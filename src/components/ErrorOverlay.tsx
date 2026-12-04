import React from 'react';

interface ErrorOverlayProps {
  logs: string[];
  onDismiss: () => void;
}

export const ErrorOverlay: React.FC<ErrorOverlayProps> = ({ logs, onDismiss }) => {
  return (
    <div id="error-overlay" className={logs.length > 0 ? 'visible' : ''} role="alert">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <strong style={{ fontSize: 14, color: '#fca5a5' }}>PurzaBazaar Diagnostics (Error Log)</strong>
        <button
          className="icon-btn"
          id="btn-close-error"
          type="button"
          style={{ borderColor: '#f87171' }}
          onClick={onDismiss}
        >
          Dismiss
        </button>
      </div>
      <div id="error-log">{logs.join('\n\n---\n\n')}</div>
    </div>
  );
};
