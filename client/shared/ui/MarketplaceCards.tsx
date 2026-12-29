export interface RestaurantCardProps {
  name: string;
  imageUrl?: string;
  imageAlt?: string;
  cuisines: readonly string[];
  locality?: string;
  isOpen: boolean;
  etaMinutes?: number;
  distanceKm?: number;
  minPricePaise?: number;
  rating?: number;
  codAvailable?: boolean;
  fssaiNumber?: string;
  onSelect?: () => void;
}

function formatInr(paise: number): string {
  return `₹${Math.round(paise / 100)}`;
}

export function RestaurantCard({
  name,
  imageUrl,
  imageAlt,
  cuisines,
  locality,
  isOpen,
  etaMinutes,
  distanceKm,
  minPricePaise,
  rating,
  codAvailable = true,
  fssaiNumber,
  onSelect,
}: RestaurantCardProps) {
  return (
    <article className="bh-card">
      <div className="bh-card-media">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={imageAlt ?? `${name} food`}
            className="bh-card-img"
            loading="lazy"
          />
        ) : (
          <div className="bh-card-placeholder" aria-hidden="true">
            🍛
          </div>
        )}
        <span
          className={`bh-status-pill ${isOpen ? 'bh-status-pill--open' : 'bh-status-pill--closed'}`}
        >
          <span aria-hidden="true">{isOpen ? '●' : '⏸'}</span>
          <span>{isOpen ? 'Open' : 'Closed'}</span>
        </span>
      </div>

      <div className="bh-card-body">
        <div className="bh-card-title-row">
          <h3 className="bh-card-title">{name}</h3>
          {typeof rating === 'number' ? (
            <span
              className="bh-rating-pill bhojora-tabular"
              aria-label={`Rated ${rating} out of 5`}
            >
              <span aria-hidden="true">★</span>
              <span>{rating.toFixed(1)}</span>
            </span>
          ) : null}
        </div>

        <p className="bh-card-subtitle">
          {cuisines.join(' · ')}
          {locality ? ` — ${locality}` : ''}
        </p>

        <div className="bh-card-meta bhojora-tabular">
          {typeof etaMinutes === 'number' ? <span>⏱ {etaMinutes} mins</span> : null}
          {typeof distanceKm === 'number' ? <span>📍 {distanceKm.toFixed(1)} km</span> : null}
          {typeof minPricePaise === 'number' ? <span>From {formatInr(minPricePaise)}</span> : null}
          {codAvailable ? <span className="bh-cod-tag">💵 COD</span> : null}
        </div>

        {fssaiNumber ? (
          <p className="bh-card-caption bhojora-tabular">FSSAI Lic. {fssaiNumber}</p>
        ) : null}

        {onSelect ? (
          <button
            type="button"
            className="bh-btn bh-btn--primary bh-btn--full bhojora-focusable bh-card-cta"
            onClick={onSelect}
          >
            {isOpen ? 'View Menu' : 'Preview Menu'}
          </button>
        ) : null}
      </div>
    </article>
  );
}
