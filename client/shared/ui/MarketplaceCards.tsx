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

export type DietaryType = 'PURE_VEG' | 'NON_VEG' | 'EGG';

const DIETARY_META: Record<DietaryType, { label: string; symbol: string; mod: string }> = {
  PURE_VEG: { label: 'Pure Veg', symbol: '●', mod: 'veg' },
  NON_VEG: { label: 'Non-Veg', symbol: '▲', mod: 'nonveg' },
  EGG: { label: 'Contains Egg', symbol: '●', mod: 'egg' },
};

export interface FoodItemCardProps {
  name: string;
  description?: string;
  pricePaise: number;
  dietary: DietaryType;
  imageUrl?: string;
  available?: boolean;
  quantity?: number;
  onAdd?: () => void;
  onIncrement?: () => void;
  onDecrement?: () => void;
}

export function FoodItemCard({
  name,
  description,
  pricePaise,
  dietary,
  imageUrl,
  available = true,
  quantity = 0,
  onAdd,
  onIncrement,
  onDecrement,
}: FoodItemCardProps) {
  const meta = DIETARY_META[dietary];

  return (
    <article className={`bh-dish ${!available ? 'bh-dish--unavailable' : ''}`.trim()}>
      <div className="bh-dish-body">
        <div className="bh-dish-dietary">
          <span className={`bh-dietary-mark bh-dietary-mark--${meta.mod}`} aria-hidden="true">
            {meta.symbol}
          </span>
          <span className="bh-dietary-label">{meta.label}</span>
        </div>

        <h3 className="bh-dish-title">{name}</h3>
        <p className="bh-dish-price bhojora-tabular">{formatInr(pricePaise)}</p>
        {description ? <p className="bh-dish-desc">{description}</p> : null}
      </div>

      <div className="bh-dish-aside">
        {imageUrl ? <img src={imageUrl} alt={name} className="bh-dish-img" loading="lazy" /> : null}

        {!available ? (
          <span className="bh-dish-soldout">Out of stock</span>
        ) : quantity > 0 && onIncrement && onDecrement ? (
          <div className="bh-stepper" role="group" aria-label={`Quantity for ${name}`}>
            <button
              type="button"
              className="bh-stepper-btn bhojora-focusable"
              aria-label={`Remove one ${name}`}
              onClick={onDecrement}
            >
              −
            </button>
            <span className="bh-stepper-qty bhojora-tabular" aria-live="polite">
              {quantity}
            </span>
            <button
              type="button"
              className="bh-stepper-btn bhojora-focusable"
              aria-label={`Add one more ${name}`}
              onClick={onIncrement}
            >
              +
            </button>
          </div>
        ) : onAdd ? (
          <button
            type="button"
            className="bh-btn bh-btn--secondary bhojora-focusable bh-dish-add"
            onClick={onAdd}
          >
            Add
          </button>
        ) : null}
      </div>
    </article>
  );
}
