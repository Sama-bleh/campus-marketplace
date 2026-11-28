// INTEGRATION page: browse available listings (minimal stand-in for Service B)
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listingsApi } from '../api/client';
import { ErrorAlert } from '../components/ui';
import { Spinner, formatPrice } from '../components/requestUi';

export default function Browse() {
  const [q, setQ] = useState('');
  const [listings, setListings] = useState(null);
  const [error, setError] = useState(null);

  // GET /api/listings?q=
  const load = useCallback(async (search) => {
    setError(null);
    setListings(null);
    try { setListings(await listingsApi.list(search)); } catch (err) { setError(err); setListings([]); }
  }, []);
  useEffect(() => { load(''); }, [load]);

  const onSearch = (e) => { e.preventDefault(); load(q.trim()); };

  return (
    <div>
      <h1>Browse listings</h1>
      <form className="filters" onSubmit={onSearch}>
        <input type="search" placeholder="Search by title" maxLength={100} value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit">Search</button>
      </form>
      <ErrorAlert error={error} />
      {!listings ? <Spinner /> : listings.length === 0 ? <p className="muted">No listings found.</p> : (
        <div className="listing-grid">
          {listings.map((l) => (
            <Link key={l.id} to={`/listings/${l.id}`} className="listing-card">
              <div className="listing-image">
                {l.image ? <img src={l.image} alt={l.title} /> : <span className="muted">No image</span>}
              </div>
              <div className="listing-body">
                <strong>{l.title}</strong>
                <p className="price">{formatPrice(l.price)}</p>
                <span className="muted small">{l.category}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
