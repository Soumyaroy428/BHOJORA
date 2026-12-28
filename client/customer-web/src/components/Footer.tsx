export function Footer() {
  return (
    <footer id="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-col">
            <div className="brand-logo" style={{ marginBottom: '12px' }}>
              <div className="logo-emblem" style={{ width: '34px', height: '34px' }}>
                <img src="./logo.png" alt="BHOJORA Logo" />
              </div>
              <span style={{ fontSize: '20px' }}>BHOJORA</span>
            </div>
            <p style={{ fontSize: '13px', lineHeight: 1.6, maxWidth: '320px' }}>
              Local Food. Fast Reliable Delivery.
              <br />
              Built with transparent COD ordering, live order tracking, and statutory FSSAI seller
              disclosures.
            </p>
          </div>
          <div className="footer-col">
            <h3 style={{ fontSize: '14px', color: 'var(--neutral-950)', marginBottom: '14px' }}>
              Ecosystem
            </h3>
            <ul>
              <li>
                <a href="#discover">Bhojora Customer App</a>
              </li>
              <li>
                <a href="#discover">Bhojora Restaurant Portal</a>
              </li>
              <li>
                <a href="#discover">Bhojora Delivery Fleet</a>
              </li>
              <li>
                <a href="#kolkata-launch">Delivery Zones</a>
              </li>
            </ul>
          </div>
          <div className="footer-col">
            <h3 style={{ fontSize: '14px', color: 'var(--neutral-950)', marginBottom: '14px' }}>
              Compliance &amp; Support
            </h3>
            <ul>
              <li>
                <a href="#discover">FSSAI Seller Details</a>
              </li>
              <li>
                <a href="#discover">Cash on Delivery Policy</a>
              </li>
              <li>
                <a href="#discover">Order Help &amp; Complaints</a>
              </li>
              <li>
                <a href="#discover">Cancellation &amp; Refunds</a>
              </li>
            </ul>
          </div>
          <div className="footer-col">
            <h3 style={{ fontSize: '14px', color: 'var(--neutral-950)', marginBottom: '14px' }}>
              Kolkata Launch
            </h3>
            <ul>
              <li>Salt Lake (Sector V)</li>
              <li>Park Street / Central</li>
              <li>New Town Kolkata</li>
              <li>South Kolkata Hub</li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <div>&copy; 2026 BHOJORA Technologies Pvt. Ltd. All rights reserved.</div>
          <div style={{ color: 'var(--trust-green-text)', fontWeight: 600 }}>
            Hyperlocal Food Delivery • Cash on Delivery Primary
          </div>
        </div>
      </div>
    </footer>
  );
}
