interface BengaliBannerProps {
  inEnglish: boolean;
  onToggleLanguage: () => void;
}

export function BengaliBanner({ inEnglish, onToggleLanguage }: BengaliBannerProps) {
  return (
    <section className="container">
      <div className="bengali-banner">
        <div>
          <h3 id="bannerTitle" className="bengali-title" lang={inEnglish ? 'en' : 'bn'}>
            {inEnglish
              ? 'Local Food. Fast Reliable Delivery.'
              : 'স্থানীয় খাবার। দ্রুত নির্ভরযোগ্য ডেলিভারি।'}
          </h3>
          <p id="bannerText" className="bengali-text" lang={inEnglish ? 'en' : 'bn'}>
            {inEnglish
              ? 'Bhojora connects local restaurants, delivery partners, and customers on one marketplace — transparent menu pricing, COD ordering, and FSSAI-registered sellers.'
              : 'ভোজোরা (Bhojora) স্থানীয় রেস্তোরাঁ, ডেলিভারি পার্টনার এবং গ্রাহকদের একটি প্ল্যাটফর্মে যুক্ত করে — স্বচ্ছ মেনু মূল্য, ক্যাশ অন ডেলিভারি এবং FSSAI-নিবন্ধিত বিক্রেতা।'}
          </p>
        </div>
        <button
          type="button"
          id="langToggleBtn"
          className="btn btn-outline"
          style={{
            background: 'var(--cream)',
            color: 'var(--terracotta)',
            border: 'none',
            fontWeight: 700,
            whiteSpace: 'nowrap',
          }}
          onClick={onToggleLanguage}
        >
          {inEnglish ? 'বাংলা সংস্করণ' : 'Read in English'}
        </button>
      </div>
    </section>
  );
}
