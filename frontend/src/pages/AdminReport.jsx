import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../api/client';
import { Alert, ErrorAlert, StatusBadge } from '../components/ui';

const ACTIONS = [
  ['dismiss', 'Dismiss report', 'secondary'],
  ['hide', 'Hide listing', ''],
  ['remove', 'Remove listing', 'danger'],
  ['suspend', 'Suspend seller', 'danger'],
];

export default function AdminReports() {
  const [status, setStatus] = useState('open');
  const [reports, setReports] = useState(null);
  const [notes, setNotes] = useState({}); // one note box per report
  const [message, setMessage] = useState('');
  const [error, setError] = useState(null);

  // GET /api/admin/reports?status=...  (runs again when the tab changes)
  const load = useCallback(async () => {
    setError(null);
    try {
      setReports(await adminApi.reports(status));
    } catch (err) {
      setError(err);
    }
  }, [status]);

  useEffect(() => { load(); }, [load]);

  // PATCH /api/admin/reports/:id
  const review = async (report, action) => {
    if ((action === 'remove' || action === 'suspend') && !window.confirm(`Are you sure you want to ${action}?`)) return;
    setMessage('');
    setError(null);
    try {
      const result = await adminApi.reviewReport(report.id, action, notes[report.id] || undefined);
      const extra = result.hiddenListings !== undefined
        ? ` ${result.hiddenListings} listing(s) hidden, ${result.cancelledRequests} request(s) cancelled.`
        : '';
      setMessage(`Done: ${action}.${extra}`);
      await load(); // refresh the list
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div>
      <h1>Moderation</h1>
      <div className="tabs">
        {['open', 'actioned', 'dismissed'].map((s) => (
          <button key={s} type="button" className={s === status ? 'tab active' : 'tab'} onClick={() => setStatus(s)}>
            {s}
          </button>
        ))}
      </div>

      <Alert type="success">{message}</Alert>
      <ErrorAlert error={error} />

      {!reports && <p className="muted">Loading...</p>}
      {reports && reports.length === 0 && <p className="muted">No {status} reports. 🎉</p>}
      {reports && reports.map((report) => (
        <div className="card" key={report.id}>
          <div className="row-between">
            <h3>{report.listing_title} <StatusBadge status={report.listing_status} /></h3>
            <span className="muted small">{new Date(report.created_at).toLocaleString()}</span>
          </div>
          <p><strong>{report.reason}</strong>{report.note && <> — “{report.note}”</>}</p>
          <p className="muted small">Reported by {report.reporter_name} · Seller: {report.seller_name}</p>

          {report.status === 'open' && (
            <>
              <input placeholder="Admin note (optional)" maxLength={500} value={notes[report.id] || ''}
                onChange={(e) => setNotes({ ...notes, [report.id]: e.target.value })} />
              <div className="actions">
                {ACTIONS.map(([action, label, style]) => (
                  <button key={action} type="button" className={style} onClick={() => review(report, action)}>
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}