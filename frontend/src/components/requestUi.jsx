// SERVICE C (Mostafa): small helpers for the request pages.
// Kept in their own file so Service C does not change the shared ui.jsx.

export function Spinner({ text = 'Loading...' }) {
  return <p className="muted">{text}</p>;
}

// Badge colours for request, listing and report statuses
const STATUS_COLORS = {
  pending: 'amber', accepted: 'green', declined: 'red', cancelled: 'grey', completed: 'blue',
  available: 'green', reserved: 'amber', sold: 'grey', hidden: 'red', removed: 'red',
  open: 'amber', actioned: 'green', dismissed: 'grey',
};
export function StatusBadge({ status }) {
  return <span className={`badge badge-${STATUS_COLORS[status] || 'grey'}`}>{status}</span>;
}

export const formatPrice = (price) => (Number(price) === 0 ? 'Free' : `EGP ${Number(price).toLocaleString()}`);
export const formatDate = (iso) => new Date(iso).toLocaleString();

export const REPORT_REASONS = [
  ['scam', 'Scam / fraud'],
  ['prohibited', 'Prohibited item'],
  ['wrong_category', 'Wrong category'],
  ['offensive', 'Offensive content'],
  ['other', 'Other'],
];
