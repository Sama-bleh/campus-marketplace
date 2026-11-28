// SERVICE C (Mostafa): the "Send request" and "Report" boxes for the listing details page.
// Marvel's ListingDetails page shows this for students who are NOT the seller:
//   import ListingActions from '../components/ListingActions';
//   {!isOwner && <ListingActions listing={listing} onChanged={load} />}
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { reportsApi, requestsApi } from '../api/client';
import { Alert, ErrorAlert } from './ui';
import { REPORT_REASONS } from './requestUi';

export default function ListingActions({ listing, onChanged }) {
  const navigate = useNavigate();
  const [message, setMessage] = useState('Hi! Is this still available?');
  const [report, setReport] = useState({ open: false, reason: 'scam', note: '' });
  const [feedback, setFeedback] = useState({});

  const run = async (action, successText) => {
    setFeedback({});
    try {
      const result = await action();
      if (successText) setFeedback({ ok: typeof successText === 'function' ? successText(result) : successText });
      return result;
    } catch (err) { setFeedback({ error: err }); return null; }
  };

  const sendRequest = async (e) => {
    e.preventDefault();
    const created = await run(() => requestsApi.create(listing.id, message.trim()));
    if (created) navigate(`/requests/${created.id}`); // go straight to the conversation
  };

  const sendReport = async (e) => {
    e.preventDefault();
    const result = await run(() => reportsApi.create(listing.id, report.reason, report.note.trim() || undefined),
      (r) => (r.autoHidden ? 'Thank you. Several students reported this listing, so it is now hidden until an admin reviews it.'
        : 'Thank you. An administrator will review your report.'));
    if (result) {
      setReport({ open: false, reason: 'scam', note: '' });
      if (result.autoHidden && onChanged) onChanged();
    }
  };

  return (
    <>
      {feedback.ok && <Alert type="success">{feedback.ok}</Alert>}
      <ErrorAlert error={feedback.error} />
      {listing.status === 'available' && (
        <form className="card" onSubmit={sendRequest}>
          <h2>Interested?</h2>
          <p className="muted small">Sending a request reserves the item for you while you talk to the seller.</p>
          <textarea required maxLength={1000} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
          <button type="submit">Send request</button>
        </form>
      )}
      {listing.status === 'reserved' && <Alert type="info">This item is reserved by another buyer.</Alert>}
      <div className="card">
        {!report.open ? (
          <button type="button" className="link-button danger-text" onClick={() => setReport({ ...report, open: true })}>Report this listing</button>
        ) : (
          <form onSubmit={sendReport}>
            <h3>Report listing</h3>
            <select value={report.reason} onChange={(e) => setReport({ ...report, reason: e.target.value })}>
              {REPORT_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <textarea placeholder={report.reason === 'other' ? 'Explain the problem (required)' : 'Extra details (optional)'}
              maxLength={500} rows={2} value={report.note} onChange={(e) => setReport({ ...report, note: e.target.value })} />
            <div className="actions">
              <button type="submit" className="danger">Submit report</button>
              <button type="button" className="secondary" onClick={() => setReport({ ...report, open: false })}>Cancel</button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}
