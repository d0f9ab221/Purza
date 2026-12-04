import React from 'react';
import { fmtPKR } from '../data/catalog';
import type { PurzaEngine } from '../game/engine/PurzaEngine';
import type { BillingSession } from '../types/game';

interface BillingModalProps {
  open: boolean;
  session: BillingSession | null;
  engine: PurzaEngine | null;
}

const PKR_NOTES = [10, 50, 100, 500, 1000, 5000, 20000];

export const BillingModal: React.FC<BillingModalProps> = ({ open, session, engine }) => {
  const due = session ? session.gaveCash - session.total : 0;

  return (
    <div id="bill-modal" className={`modal-backdrop ${open ? 'open' : ''}`}>
      <div id="bill-window">
        <div className="modal-header">
          <span>
            Cash Counter Billing{' '}
            <small id="bill-cust-id" style={{ color: '#94a3b8' }}>
              {session ? `(Customer #${session.custId})` : ''}
            </small>
          </span>
          <button
            className="icon-btn"
            id="btn-close-bill"
            type="button"
            onClick={() => engine?.closeManualBilling()}
          >
            ✕
          </button>
        </div>

        <div className="bill-grid">
          <div className="bill-items" id="bill-items-list">
            {session?.items.map((it, idx) => (
              <div key={`${it.partId}-${idx}`} className={`bill-item-row ${it.scanned ? 'scanned' : ''}`}>
                <span>
                  {it.name} — <b>{fmtPKR(it.price)}</b>
                </span>
                <button
                  type="button"
                  className={it.scanned ? 'sh-btn-green' : 'sh-btn-outline'}
                  style={{ fontSize: 10.5 }}
                  onClick={() => engine?.scanBillingItem(idx)}
                >
                  {it.scanned ? '✓ Scanned' : 'Scan'}
                </button>
              </div>
            ))}
          </div>

          <div
            style={{
              background: '#1e293b',
              borderRadius: 8,
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
              fontSize: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Total Bill:</span>
              <b id="bill-total" style={{ color: '#34d399' }}>
                {fmtPKR(session?.total || 0)}
              </b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Customer Cash Diya:</span>
              <b id="bill-received" style={{ color: '#fbbf24' }}>
                {fmtPKR(session?.gaveCash || 0)}
              </b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Baqaya (Change Due):</span>
              <b id="bill-due" style={{ color: '#f87171' }}>
                {fmtPKR(due)}
              </b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Aapne Diya:</span>
              <b id="bill-given" style={{ color: '#38bdf8' }}>
                {fmtPKR(session?.changeReturned || 0)}
              </b>
            </div>

            <div className="pkr-notes">
              {PKR_NOTES.map((n) => (
                <button
                  key={n}
                  type="button"
                  className="note-btn"
                  onClick={() => engine?.addChangeNote(n)}
                >
                  +{n >= 1000 ? `${n / 1000}k` : n}
                </button>
              ))}
              <button
                type="button"
                className="note-btn"
                id="btn-exact-change"
                style={{ background: '#065f46', borderColor: '#10b981' }}
                onClick={() => engine?.setExactChange()}
              >
                Exact
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
              <button
                type="button"
                className="secondary-btn"
                id="btn-clear-change"
                style={{ flex: 1, height: 34, fontSize: 11.5 }}
                onClick={() => engine?.clearChange()}
              >
                Clear
              </button>
              <button
                type="button"
                className="primary-btn"
                id="btn-scan-all"
                style={{ flex: 1, height: 34, fontSize: 11.5, background: '#38bdf8' }}
                onClick={() => engine?.scanAllBillingItems()}
              >
                Scan All
              </button>
            </div>
            <button
              type="button"
              className="primary-btn"
              id="btn-complete-sale"
              style={{ height: 36, fontSize: 12.5, background: '#10b981', color: '#fff' }}
              onClick={() => engine?.completeManualSale()}
            >
              Payment Complete Karein
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
