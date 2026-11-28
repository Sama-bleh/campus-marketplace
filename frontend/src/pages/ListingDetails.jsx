// INTEGRATION page: one listing (minimal stand-in for Service B).
// Shows Service C's ListingActions (request / report) to everyone except the seller.
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { listingsApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ErrorAlert } from '../components/ui';
import { Spinner, StatusBadge, formatPrice } from '../components/requestUi';
import ListingActions from '../components/ListingActions';

export default function ListingDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const [listing, setListing] = useState(null);
  const [error, setError] = useState(null);

  // GET /api/listings/:id
  const load = useCallback(async () => {
    setError(null);
    try { setListing(await listingsApi.get(id)); } catch (err) { setError(err); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <div><ErrorAlert error={error} /><Link to="/listings">Back to listings</Link></div>;
  if (!listing) return <Spinner />;

  const isOwner = user?.id === listing.seller.id;

  return (
    <div>
      <p><Link to="/listings">&larr; Back to listings</Link></p>
      <div className="grid-2">
        <div className="card">
          <div className="gallery-main">
            {listing.image ? <img src={listing.image} alt={listing.title} /> : <span className="muted">No image</span>}
          </div>
        </div>
        <div>
          <div className="card">
            <div className="row-between">
              <h1>{listing.title}</h1>
              <StatusBadge status={listing.status} />
            </div>
            <p className="price">{formatPrice(listing.price)}</p>
            <p className="muted small">{listing.category} &middot; {listing.condition}</p>
            <p>{listing.description}</p>
            <p className="muted small">Seller: {listing.seller.name}{isOwner && ' (you)'}</p>
          </div>
          {!isOwner && <ListingActions listing={listing} onChanged={load} />}
        </div>
      </div>
    </div>
  );
}
