import { useEffect, useRef, useState } from 'react';
import { formatInrFromPaise, type PublicOutletReviewsSummaryDto } from '@bhojora/shared';
import { useDialogLightDismiss } from '../hooks/useDialogLightDismiss';
import { apiRequest } from '../lib/apiClient';
import { getRestaurantProfileMeta } from '../lib/restaurantProfileHelpers';
import type { KitchenOutlet } from '../types/domain';

interface RestaurantProfileDialogProps {
  kitchen: KitchenOutlet | null;
  onOpenMenu?: (kitchen: KitchenOutlet) => void;
  onClose: () => void;
}

export function RestaurantProfileDialog({
  kitchen,
  onOpenMenu,
  onClose,
}: RestaurantProfileDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [reviewsSummary, setReviewsSummary] = useState<PublicOutletReviewsSummaryDto | null>(null);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  useDialogLightDismiss(dialogRef);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (kitchen && !dialog.open) {
      dialog.showModal();
    } else if (!kitchen && dialog.open) {
      dialog.close();
    }
  }, [kitchen]);

  useEffect(() => {
    if (!kitchen) {
      setReviewsSummary(null);
      setSelectedPhotoIdx(0);
      return;
    }

    const outletId = kitchen.outletId || kitchen.key;
    let active = true;
    setSelectedPhotoIdx(0);

    void apiRequest<{ summary: PublicOutletReviewsSummaryDto }>(
      `/support/outlets/${encodeURIComponent(outletId)}/reviews?limit=6`,
    )
      .catch(() => null)
      .then((reviewsRes) => {
        if (!active) {
          return;
        }
        if (reviewsRes?.summary) {
          setReviewsSummary(reviewsRes.summary);
        }
      });

    return () => {
      active = false;
    };
  }, [kitchen]);

  const profileMeta = kitchen ? getRestaurantProfileMeta(kitchen) : null;
  const activePhoto = profileMeta
    ? (profileMeta.kitchenGallery[selectedPhotoIdx] ?? profileMeta.kitchenGallery[0])
    : null;

  return (
    <dialog
      ref={dialogRef}
      id="restaurantProfileModal"
      className="trust-dialog restaurant-profile-dialog"
      closedby="any"
      aria-labelledby="modalOutletName"
      onClose={onClose}
    >
      <div className="modal-header">
        <div>
          <h2 id="modalOutletName" style={{ fontSize: '18px' }}>
            {kitchen?.fullName ?? 'Partner Restaurant'}
          </h2>
          <p id="modalFssai" style={{ fontSize: '12px', color: 'var(--neutral-600)' }}>
            FSSAI Lic. / Reg. No: {kitchen?.fssai ?? 'On File'}
          </p>
        </div>
        <form method="dialog">
          <button
            type="submit"
            className="modal-close"
            aria-label="Close restaurant profile dialog"
          >
            &times;
          </button>
        </form>
      </div>

      {kitchen && profileMeta ? (
        <section
          className="restaurant-profile-overview"
          aria-label="Restaurant Details and Location"
        >
          <div className="restaurant-profile-facts-grid">
            <div className="restaurant-fact-row">
              <span>Cuisines &amp; Diet</span>
              <strong>
                {kitchen.cuisines} · {kitchen.isPureVeg ? '100% Pure Veg' : 'Veg & Non-Veg'}
              </strong>
            </div>
            <div className="restaurant-fact-row">
              <span>Restaurant Address</span>
              <strong>{profileMeta.outletAddress}</strong>
            </div>
            <div className="restaurant-fact-row">
              <span>Operating Hours &amp; Status</span>
              <strong>
                {kitchen.isOpenNow ? 'Open Now (IST)' : 'Closed'} · {profileMeta.operatingHours}
              </strong>
            </div>
            <div className="restaurant-fact-row">
              <span>Diner Rating &amp; Delivery</span>
              <strong>
                ★ {kitchen.rating} ({kitchen.reviewCount} ratings) · ETA {kitchen.etaMinutes} · From{' '}
                {formatInrFromPaise(kitchen.minPricePaise)}
              </strong>
            </div>
            <div className="restaurant-fact-row">
              <span>Kitchen Operations</span>
              <strong>
                {profileMeta.serviceStyle} ({profileMeta.prepWindowLabel})
              </strong>
            </div>
            <div className="restaurant-fact-row">
              <span>GPS Coordinates</span>
              <strong>
                {kitchen.coordinates[1].toFixed(4)}° N, {kitchen.coordinates[0].toFixed(4)}° E ·{' '}
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${kitchen.coordinates[1]},${kitchen.coordinates[0]}`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--terracotta)', textDecoration: 'underline' }}
                >
                  View on Google Maps ↗
                </a>
              </strong>
            </div>
          </div>

          <div className="restaurant-kitchen-gallery-section">
            <div className="restaurant-gallery-header">
              <h3 style={{ fontSize: '14px', margin: 0 }}>
                Kitchen &amp; Dish Photos ({profileMeta.kitchenGallery.length})
              </h3>
              <span style={{ fontSize: '12px', color: 'var(--neutral-600)' }}>
                Click any thumbnail to inspect photo
              </span>
            </div>

            {activePhoto ? (
              <figure className="restaurant-hero-figure">
                <img
                  src={activePhoto.url}
                  alt={`${kitchen.name} — ${activePhoto.station}: ${activePhoto.caption}`}
                  className="restaurant-hero-photo"
                  loading="lazy"
                />
                <figcaption className="restaurant-hero-caption">
                  <div>
                    <strong>{activePhoto.station}</strong> · {activePhoto.caption}
                  </div>
                </figcaption>
              </figure>
            ) : null}

            <div
              className="restaurant-gallery-thumbs"
              role="list"
              aria-label="Kitchen gallery thumbnails"
            >
              {profileMeta.kitchenGallery.map((photo, index) => (
                <button
                  key={photo.id}
                  type="button"
                  role="listitem"
                  className={`restaurant-thumb-btn ${selectedPhotoIdx === index ? 'is-active' : ''}`}
                  onClick={() => setSelectedPhotoIdx(index)}
                >
                  <img
                    src={photo.url}
                    alt={`${photo.station} thumbnail`}
                    className="restaurant-thumb-img"
                    loading="lazy"
                  />
                  <span className="restaurant-thumb-label">{photo.station}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {reviewsSummary && reviewsSummary.totalReviews > 0 ? (
        <section className="restaurant-reviews-box" aria-label="Verified Diner Reviews">
          <h3 style={{ fontSize: '14px', marginBottom: '8px' }}>
            Customer Reviews ({reviewsSummary.totalReviews} · Avg ★{' '}
            {reviewsSummary.overallAverageRating})
          </h3>
          <ul className="restaurant-reviews-list">
            {reviewsSummary.reviews.slice(0, 3).map((rev) => (
              <li key={rev.reviewId} className="restaurant-review-item">
                <div className="restaurant-review-top">
                  <strong>{rev.customerDisplayName}</strong>
                  <span>
                    ★ {rev.overallRating} (Food {rev.foodRating} · Restaurant {rev.restaurantRating}
                    )
                  </span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--neutral-800)' }}>
                  {rev.comment}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="disclaimer-box" style={{ marginTop: '14px' }}>
        <strong>Seller Compliance Disclosure:</strong>
        <br />
        Food business details and statutory FSSAI licence/registration information above are
        provided per seller onboarding records on Bhojora. Menu prices include partner-declared GST
        classifications calculated at checkout.
      </div>

      {kitchen && onOpenMenu ? (
        <div className="cart-footer-actions" style={{ marginTop: '16px' }}>
          <button
            type="button"
            id="profileOpenMenuBtn"
            className="btn btn-primary"
            onClick={() => {
              const target = kitchen;
              onClose();
              onOpenMenu(target);
            }}
          >
            View {kitchen.name} Menu &amp; Order
          </button>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Close Profile
          </button>
        </div>
      ) : null}
    </dialog>
  );
}
