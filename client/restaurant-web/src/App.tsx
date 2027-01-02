import { FormEvent, useState } from 'react';
import { STANDARD_IDLE_TIMEOUT_MS, useIdleLogout } from '../../shared/ui/useIdleLogout';
import { useUnsavedChangesWarning } from '../../shared/ui/useUnsavedChangesWarning';
import {
  ROLE_PERMISSION_MATRIX,
  type ApiResponse,
  type AuthSessionResponseDto,
  type RbacContextDto,
  type UserProfileDto,
} from '@bhojora/shared';
import { MenuCatalogPanel } from './components/MenuCatalogPanel';
import { OutletZonesPanel } from './components/OutletZonesPanel';
import { RestaurantOnboardingPanel } from './components/RestaurantOnboardingPanel';
import { KitchenOrderDashboardPanel } from './components/KitchenOrderDashboardPanel';
import { SalesSettlementPanel } from './components/SalesSettlementPanel';

export interface PartnerOutletView {
  outletId: string;
  name: string;
  zone: string;
  fssaiExpiresOn: string;
  prepSlaMinutes: number;
  menuHoursReviewed: boolean;
  readinessState: 'OPEN_FOR_ORDERS' | 'ACTION_REQUIRED';
}

const INITIAL_SAMPLE_OUTLETS: PartnerOutletView[] = [
  {
    outletId: 'outlet_rudranagar_demo',
    name: 'Rudranagar Spice Kitchen (Demo)',
    zone: 'Rudranagar Bazar (region_5_rudranagar_bazar)',
    fssaiExpiresOn: '2027-08-19',
    prepSlaMinutes: 22,
    menuHoursReviewed: true,
    readinessState: 'OPEN_FOR_ORDERS',
  },
  {
    outletId: 'outlet_krishnanagar_demo',
    name: 'Krishnanagar Coastal Meals (Demo)',
    zone: 'Krishnanagar (region_2_krishnanagar)',
    fssaiExpiresOn: '2027-11-04',
    prepSlaMinutes: 18,
    menuHoursReviewed: true,
    readinessState: 'OPEN_FOR_ORDERS',
  },
  {
    outletId: 'outlet_kalibazar_demo',
    name: 'Kalibazar Veg Rasoi (Demo)',
    zone: 'Kalibazar (region_4_kalibazar)',
    fssaiExpiresOn: '2026-12-15',
    prepSlaMinutes: 25,
    menuHoursReviewed: false,
    readinessState: 'ACTION_REQUIRED',
  },
];

type PartnerAuthMode = 'SIGNIN' | 'ONBOARDING';
type PartnerNavTab = 'KDS' | 'SALES' | 'ONBOARDING' | 'ZONES' | 'CATALOG' | 'ALL';

function getApiBase(): string {
  const configured = window.BHOJORA_API_BASE?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }
  const viteApiBase = import.meta.env.VITE_API_BASE?.trim();
  if (viteApiBase) {
    return viteApiBase.replace(/\/$/, '');
  }
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return 'http://127.0.0.1:4000';
  }
  return '';
}

export function App() {
  const [outlets, setOutlets] = useState<PartnerOutletView[]>(INITIAL_SAMPLE_OUTLETS);
  const [selectedOutletId, setSelectedOutletId] = useState<string>(
    INITIAL_SAMPLE_OUTLETS[0]!.outletId,
  );
  const [authMode, setAuthMode] = useState<PartnerAuthMode>('SIGNIN');

  // Sign In State
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // New Partner Onboarding Registration State
  const [brandName, setBrandName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [onboardEmail, setOnboardEmail] = useState('');
  const [onboardPhone, setOnboardPhone] = useState('');
  const [onboardPassword, setOnboardPassword] = useState('');
  const [onboardZone, setOnboardZone] = useState('Rudranagar Bazar');
  const [fssaiNumber, setFssaiNumber] = useState('');
  const [gstin, setGstin] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [cuisine, setCuisine] = useState('Mughlai & Biryani');
  const [agreeAudit, setAgreeAudit] = useState(true);
  const [calcMonthlyGmv, setCalcMonthlyGmv] = useState<number>(500000);
  const [activePolicyDrawer, setActivePolicyDrawer] = useState<string | null>(null);

  // Session State
  const [sessionUser, setSessionUser] = useState<UserProfileDto | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [rbacContext, setRbacContext] = useState<RbacContextDto | null>(null);
  const [activeTab, setActiveTab] = useState<PartnerNavTab>('KDS');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Tenant-scoped partner console. Sign in or register your kitchen to access the console.',
  );

  const partnerActiveRole = sessionUser?.roles.includes('RESTAURANT_OWNER')
    ? 'RESTAURANT_OWNER'
    : sessionUser?.roles.includes('RESTAURANT_MANAGER')
      ? 'RESTAURANT_MANAGER'
      : sessionUser?.roles.includes('KITCHEN_STAFF')
        ? 'KITCHEN_STAFF'
        : (rbacContext?.activeRole ?? 'RESTAURANT_OWNER');

  const selectedOutlet =
    outlets.find((outlet) => outlet.outletId === selectedOutletId) ?? outlets[0]!;

  async function verifyOutletTenantAccess(outletId: string, tokenOverride?: string) {
    const token = tokenOverride ?? accessToken;
    const apiBase = getApiBase();
    if (!token || !apiBase) {
      return;
    }
    try {
      const res = await fetch(
        `${apiBase}/api/v1/rbac/outlets/${encodeURIComponent(outletId)}/workspace`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const data = (await res.json()) as ApiResponse<{ outlet: { name: string } }>;
      if (!res.ok || !data.success) {
        setStatusMessage(
          data.success
            ? 'Tenant isolation check blocked outlet access.'
            : `Tenant check (${res.status}): ${data.error.message}`,
        );
        return;
      }
      setStatusMessage(`Verified tenant scope for ${data.data.outlet.name}.`);
    } catch {
      setStatusMessage('Unable to verify outlet workspace scope.');
    }
  }

  // 1. Existing Partner Sign-In
  async function handlePartnerSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setAuthError(null);

    const enteredEmail = identifier.trim().toLowerCase();
    const enteredPassword = password;

    if (!enteredEmail || !enteredPassword) {
      setAuthError('Please enter your partner email/phone and password.');
      setIsSubmitting(false);
      return;
    }

    const apiBase = getApiBase();
    if (!apiBase) {
      setAuthError(
        'Backend API URL is not configured (VITE_API_BASE). Connect a live Bhojora backend to sign in.',
      );
      setIsSubmitting(false);
      return;
    }

    try {
      const response = await fetch(`${apiBase}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: enteredEmail,
          password: enteredPassword,
          deviceName: 'Bhojora Partner Portal Web',
        }),
      });
      const payload = (await response.json()) as ApiResponse<AuthSessionResponseDto>;
      if (response.ok && payload.success) {
        setSessionUser(payload.data.user);
        setAccessToken(payload.data.tokens.accessToken);
        setPassword('');
        setAuthError(null);

        try {
          const rbacRes = await fetch(`${apiBase}/api/v1/rbac/me`, {
            headers: { Authorization: `Bearer ${payload.data.tokens.accessToken}` },
          });
          const rbacPayload = (await rbacRes.json()) as ApiResponse<RbacContextDto>;
          if (rbacRes.ok && rbacPayload.success) {
            setRbacContext(rbacPayload.data);
          }
        } catch {
          // Non-critical RBAC fetch
        }

        setStatusMessage(
          `Signed in as ${payload.data.user.name} (${payload.data.user.activeRole}).`,
        );
      } else {
        setAuthError(
          payload.success
            ? 'Sign-in failed.'
            : payload.error?.message ||
                'Invalid partner credentials. Please check your email and password.',
        );
      }
    } catch {
      setAuthError(`Unable to reach backend API at ${apiBase}.`);
    }

    setIsSubmitting(false);
  }

  // 2. New Partner Onboarding Registration
  async function handlePartnerOnboarding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setAuthError(null);

    // Validation checks
    if (!brandName.trim() || !ownerName.trim()) {
      setAuthError('Restaurant brand name and owner full name are required.');
      setIsSubmitting(false);
      return;
    }

    if (!onboardEmail.includes('@') || !onboardEmail.includes('.')) {
      setAuthError('Please enter a valid work email address.');
      setIsSubmitting(false);
      return;
    }

    const cleanPhone = onboardPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setAuthError('Please enter a valid 10-digit Indian phone number.');
      setIsSubmitting(false);
      return;
    }

    if (
      onboardPassword.length < 8 ||
      !/[A-Z]/.test(onboardPassword) ||
      !/[a-z]/.test(onboardPassword) ||
      !/\d/.test(onboardPassword) ||
      !/[\W_]/.test(onboardPassword)
    ) {
      setAuthError(
        'Password must be 8+ characters with uppercase, lowercase, a number, and a special character.',
      );
      setIsSubmitting(false);
      return;
    }

    const cleanFssai = fssaiNumber.trim();
    if (!/^\d{14}$/.test(cleanFssai)) {
      setAuthError('FSSAI License must be exactly 14 numeric digits (e.g., 12826001000123).');
      setIsSubmitting(false);
      return;
    }

    if (!agreeAudit) {
      setAuthError(
        'You must certify that your statutory FSSAI and business details are valid to join Bhojora.',
      );
      setIsSubmitting(false);
      return;
    }

    // Register partner with backend API when configured
    let apiRegisteredSession: AuthSessionResponseDto | null = null;
    const apiBase = getApiBase();
    if (apiBase) {
      try {
        const regRes = await fetch(`${apiBase}/api/v1/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: ownerName.trim(),
            email: onboardEmail.trim().toLowerCase(),
            phone: `+91${cleanPhone.slice(-10)}`,
            password: onboardPassword,
            languagePreference: 'en-IN',
            acceptTerms: true,
          }),
        });
        const regPayload = (await regRes.json()) as ApiResponse<AuthSessionResponseDto>;
        if (!regRes.ok || !regPayload.success) {
          setAuthError(
            regPayload.success
              ? 'Registration failed. Please verify your details.'
              : regPayload.error?.message ||
                  'Unable to register partner account. Sign in if you already have an account.',
          );
          setIsSubmitting(false);
          return;
        }
        apiRegisteredSession = regPayload.data;
      } catch {
        setAuthError(`Unable to reach backend API at ${apiBase}.`);
        setIsSubmitting(false);
        return;
      }
    }

    // Provision new outlet and active session
    const outletSlug = brandName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .slice(0, 20);
    const newOutletId = `outlet_${outletSlug}_${Date.now().toString().slice(-4)}`;
    const newOutlet: PartnerOutletView = {
      outletId: newOutletId,
      name: `${brandName.trim()} — ${onboardZone}`,
      zone: onboardZone,
      fssaiExpiresOn: '2028-12-31',
      prepSlaMinutes: 20,
      menuHoursReviewed: true,
      readinessState: 'OPEN_FOR_ORDERS',
    };

    const newPartnerUser: UserProfileDto = {
      id: `usr_${outletSlug}`,
      name: ownerName.trim(),
      emailMasked: onboardEmail.trim(),
      phoneMasked: `+91 ${cleanPhone.slice(-10, -5)} *****`,
      roles: ['RESTAURANT_OWNER'],
      activeRole: 'RESTAURANT_OWNER',
      status: 'ACTIVE',
      languagePreference: 'en-IN',
      phoneVerified: true,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    };

    const newPartnerRbac: RbacContextDto = {
      userId: newPartnerUser.id,
      roles: ['RESTAURANT_OWNER'],
      activeRole: 'RESTAURANT_OWNER',
      mfaVerified: true,
      mfaRequiredForActiveRole: false,
      permissions: [...ROLE_PERMISSION_MATRIX.RESTAURANT_OWNER],
      memberships: [
        {
          membershipId: `mem_${outletSlug}_owner`,
          userId: newPartnerUser.id,
          outletId: newOutletId,
          restaurantId: `rest_${outletSlug}`,
          role: 'RESTAURANT_OWNER',
          status: 'ACTIVE',
          createdAt: new Date().toISOString(),
        },
      ],
    };

    setOutlets((prev) => [newOutlet, ...prev]);
    setSelectedOutletId(newOutletId);
    setSessionUser(apiRegisteredSession?.user ?? newPartnerUser);
    setRbacContext(newPartnerRbac);
    setAccessToken(apiRegisteredSession?.tokens.accessToken ?? 'bhojora_new_partner_session_token');
    setOnboardPassword('');
    setIsSubmitting(false);
    setStatusMessage(
      `Welcome to Bhojora Partner Network! ${brandName} is successfully onboarded in ${onboardZone}. FSSAI: ${cleanFssai}`,
    );
  }

  function handleSignOut() {
    setSessionUser(null);
    setAccessToken(null);
    setRbacContext(null);
    setIdentifier('');
    setPassword('');
    setAuthError(null);
    setStatusMessage('Signed out of partner portal session. Log in or onboard to resume.');
  }

  useUnsavedChangesWarning(
    Boolean(
      !sessionUser &&
      (fssaiNumber.trim() || gstin.trim() || addressLine.trim() || onboardPassword.length > 0),
    ),
  );

  useIdleLogout({
    enabled: Boolean(sessionUser && accessToken),
    timeoutMs: STANDARD_IDLE_TIMEOUT_MS,
    onSaveDraft: () => {
      window.sessionStorage.setItem(
        'bhojora_partner_idle_draft',
        JSON.stringify({ activeTab, selectedOutletId, savedAt: new Date().toISOString() }),
      );
    },
    onLogout: () => {
      handleSignOut();
      setStatusMessage(
        'Signed out after 30 minutes of inactivity. Your workspace draft was saved; sign in again to continue.',
      );
    },
  });

  // ==========================================
  // 1. UNAUTHENTICATED: LANDING & LOGIN / ONBOARDING PAGE
  // ==========================================
  if (!sessionUser) {
    return (
      <>
        <header className="topbar">
          <div className="topbar-inner">
            <div className="brand">
              <img src="./logo.png" alt="BHOJORA emblem" width={40} height={40} />
              <div>
                <p className="brand-name">BHOJORA Partner Portal</p>
                <p className="brand-sub">Gangasagar Kitchen &amp; Partner Delivery Network</p>
              </div>
            </div>

            <nav className="topbar-nav" aria-label="Partner Landing Navigation">
              <ul className="topbar-nav-links">
                <li>
                  <a href="#economics" className="topbar-nav-link">
                    Economics
                  </a>
                </li>
                <li>
                  <a href="#compliance" className="topbar-nav-link">
                    FSSAI Compliance
                  </a>
                </li>
                <li>
                  <a href="#payouts" className="topbar-nav-link">
                    T+1 Escrow
                  </a>
                </li>
                <li>
                  <a href="#dpdp-privacy" className="topbar-nav-link">
                    DPDP Privacy
                  </a>
                </li>
                <li>
                  <a href="#checklist" className="topbar-nav-link">
                    Checklist
                  </a>
                </li>
                <li>
                  <a href="#faqs" className="topbar-nav-link">
                    FAQ
                  </a>
                </li>
              </ul>

              <div className="topbar-action-btns">
                <button
                  type="button"
                  className="btn-header-signin"
                  onClick={() => {
                    setAuthMode('SIGNIN');
                    document
                      .getElementById('auth-portal-section')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  title="Sign in with existing partner credentials"
                >
                  🔑 Partner Sign In
                </button>
                <button
                  type="button"
                  className="btn-header-onboard"
                  onClick={() => {
                    setAuthMode('ONBOARDING');
                    document
                      .getElementById('auth-portal-section')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  title="Register a new restaurant or cloud kitchen"
                >
                  📝 Onboard Kitchen
                </button>
              </div>
            </nav>
          </div>
        </header>

        <main className="landing-shell">
          <section className="landing-hero-grid">
            {/* Left Column: Partner Value Proposition */}
            <div className="landing-copy">
              <div>
                <span className="landing-eyebrow">
                  🍳 For Restaurateurs, Cloud Kitchens &amp; Heritage Outlets
                </span>
                <h1 className="landing-heading">Grow Your Local Restaurant Orders With Bhojora</h1>
                <p className="landing-sub">
                  Join our hyperlocal food delivery marketplace with clear commissions, Cash on
                  Delivery reconciliation, live menu management, and FSSAI-compliant seller
                  onboarding.
                </p>
              </div>

              {/* 4 Key Partner Metrics Badges */}
              <div className="landing-metrics-grid">
                <div className="metric-tile">
                  <div className="metric-number">16.5%</div>
                  <div className="metric-label">Flat Commission</div>
                </div>
                <div className="metric-tile">
                  <div className="metric-number">T+1</div>
                  <div className="metric-label">Daily Settlement</div>
                </div>
                <div className="metric-tile">
                  <div className="metric-number">COD</div>
                  <div className="metric-label">Primary Payout</div>
                </div>
                <div className="metric-tile">
                  <div className="metric-number">83.5%+</div>
                  <div className="metric-label">Retained Margin</div>
                </div>
              </div>

              {/* Core Partner Pillars */}
              <div className="pillars-card">
                <div className="pillar-item">
                  <span className="pillar-icon">💰</span>
                  <div>
                    <h3 className="pillar-title">
                      Dine-In Price Parity &amp; Zero Platform Surcharges
                    </h3>
                    <p className="pillar-desc">
                      No forced deep discounting, no arbitrary platform fees, and no drip pricing.
                      What diners pay matches your actual kitchen value.
                    </p>
                  </div>
                </div>
                <div className="pillar-item">
                  <span className="pillar-icon">📋</span>
                  <div>
                    <h3 className="pillar-title">FSSAI-Compliant Marketplace Onboarding</h3>
                    <p className="pillar-desc">
                      Submit your statutory 14-digit FSSAI registration or license and business KYC
                      once to start accepting local delivery orders cleanly and compliantly.
                    </p>
                  </div>
                </div>
                <div className="pillar-item">
                  <span className="pillar-icon">⚡</span>
                  <div>
                    <h3 className="pillar-title">Live Kitchen Display System (KDS)</h3>
                    <p className="pillar-desc">
                      Stream orders with real-time audio chimes, preparation countdown timers,
                      ingredient 86-ing toggles, and dedicated courier dispatch in 5.5–6.0 km
                      bounds.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Dedicated Partner Authentication / Onboarding Portal Card */}
            <aside
              id="auth-portal-section"
              className="auth-portal-card"
              aria-label="Partner Sign In and Onboarding Portal"
            >
              {/* Mode Toggle Switcher */}
              <div className="auth-mode-selector" role="tablist">
                <button
                  type="button"
                  className="auth-mode-btn"
                  role="tab"
                  aria-selected={authMode === 'SIGNIN'}
                  onClick={() => {
                    setAuthMode('SIGNIN');
                    setAuthError(null);
                  }}
                >
                  🔑 Partner Sign In
                </button>
                <button
                  type="button"
                  className="auth-mode-btn"
                  role="tab"
                  aria-selected={authMode === 'ONBOARDING'}
                  onClick={() => {
                    setAuthMode('ONBOARDING');
                    setAuthError(null);
                  }}
                >
                  📝 New Partner Onboarding
                </button>
              </div>

              {/* Mode 1: Sign In for Existing Partners */}
              {authMode === 'SIGNIN' ? (
                <div>
                  <div className="auth-card-header">
                    <h2>Partner Sign In</h2>
                    <p>
                      Enter your work email or phone and password to access your outlet console.
                    </p>
                  </div>

                  <form onSubmit={handlePartnerSignIn}>
                    <div className="field">
                      <label htmlFor="partnerIdentifier">Work Email or Phone (+91)</label>
                      <input
                        id="partnerIdentifier"
                        name="identifier"
                        type="text"
                        required
                        autoComplete="username"
                        value={identifier}
                        onChange={(event) => setIdentifier(event.target.value)}
                        placeholder="partner@bhojora.in"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="partnerPassword">Password</label>
                      <div className="password-input-group">
                        <input
                          id="partnerPassword"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          placeholder="••••••••••••"
                        />
                        <button
                          type="button"
                          className="btn-toggle-password"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>

                    {authError ? (
                      <div
                        className="notice-banner"
                        style={{ borderColor: 'var(--terracotta)', background: '#faecea' }}
                        role="alert"
                      >
                        ⚠️ {authError}
                      </div>
                    ) : null}

                    <button
                      type="submit"
                      className="btn-primary"
                      disabled={isSubmitting}
                      style={{ marginTop: '0.5rem' }}
                    >
                      {isSubmitting ? 'Signing in...' : 'Sign In to Kitchen Console →'}
                    </button>
                  </form>

                  <div className="env-credential-callout">
                    <strong>Backend Authentication Required:</strong>
                    <br />
                    Sign in with your verified restaurant partner account via the Bhojora identity
                    API.
                  </div>
                </div>
              ) : (
                /* Mode 2: New Partner Onboarding Registration */
                <div>
                  <div className="auth-card-header">
                    <h2>Onboard Your Kitchen</h2>
                    <p>
                      Complete your partner profile and statutory credentials to join the network.
                    </p>
                  </div>

                  <form onSubmit={handlePartnerOnboarding}>
                    <div className="onboarding-form-grid">
                      <div className="field full-span">
                        <label htmlFor="onboardBrandName">Restaurant Brand Name *</label>
                        <input
                          id="onboardBrandName"
                          type="text"
                          required
                          value={brandName}
                          onChange={(e) => setBrandName(e.target.value)}
                          placeholder="e.g. Royal Biryani & Rolls"
                        />
                      </div>

                      <div className="field">
                        <label htmlFor="onboardOwnerName">Owner / Manager Name *</label>
                        <input
                          id="onboardOwnerName"
                          type="text"
                          required
                          value={ownerName}
                          onChange={(e) => setOwnerName(e.target.value)}
                          placeholder="e.g. Subhashish Roy"
                        />
                      </div>

                      <div className="field">
                        <label htmlFor="onboardPhone">Contact Phone (+91) *</label>
                        <input
                          id="onboardPhone"
                          type="tel"
                          required
                          pattern="[0-9]{10}"
                          maxLength={10}
                          value={onboardPhone}
                          onChange={(e) => setOnboardPhone(e.target.value)}
                          placeholder="9830012345"
                        />
                      </div>

                      <div className="field">
                        <label htmlFor="onboardEmail">Work Email Address *</label>
                        <input
                          id="onboardEmail"
                          type="email"
                          required
                          value={onboardEmail}
                          onChange={(e) => setOnboardEmail(e.target.value)}
                          placeholder="kitchen@royalbiryani.in"
                        />
                      </div>

                      <div className="field">
                        <label htmlFor="onboardPass">Account Password (min 8 chars) *</label>
                        <input
                          id="onboardPass"
                          type="password"
                          required
                          minLength={8}
                          value={onboardPassword}
                          onChange={(e) => setOnboardPassword(e.target.value)}
                          placeholder="••••••••••••"
                        />
                      </div>

                      <div className="field">
                        <label htmlFor="onboardZone">Gangasagar Phase 1 Service Region *</label>
                        <select
                          id="onboardZone"
                          value={onboardZone}
                          onChange={(e) => setOnboardZone(e.target.value)}
                        >
                          <option value="Rudranagar Bazar">
                            Rudranagar Bazar (region_5_rudranagar_bazar)
                          </option>
                          <option value="Krishnanagar">Krishnanagar (region_2_krishnanagar)</option>
                          <option value="Kalibazar">Kalibazar (region_4_kalibazar)</option>
                        </select>
                      </div>

                      <div className="field">
                        <label htmlFor="onboardCuisine">Primary Cuisine Specialty *</label>
                        <select
                          id="onboardCuisine"
                          value={cuisine}
                          onChange={(e) => setCuisine(e.target.value)}
                        >
                          <option value="Mughlai & Biryani">Mughlai &amp; Biryani</option>
                          <option value="Bengali Traditional">Bengali Traditional</option>
                          <option value="North Indian & Chinese">North Indian &amp; Chinese</option>
                          <option value="Pure Veg Sweets & Savory">
                            Pure Veg Sweets &amp; Savory
                          </option>
                          <option value="Continental & Cafe">Continental &amp; Cafe</option>
                        </select>
                      </div>

                      <div className="field full-span">
                        <label htmlFor="onboardFssai">14-Digit FSSAI License Number *</label>
                        <input
                          id="onboardFssai"
                          type="text"
                          required
                          maxLength={14}
                          pattern="\d{14}"
                          value={fssaiNumber}
                          onChange={(e) => setFssaiNumber(e.target.value)}
                          placeholder="12826001000123"
                        />
                        <span className="field-hint">
                          Mandatory statutory license under Food Safety and Standards Act.
                        </span>
                      </div>

                      <div className="field full-span">
                        <label htmlFor="onboardGstin">15-Character GSTIN (Optional)</label>
                        <input
                          id="onboardGstin"
                          type="text"
                          maxLength={15}
                          value={gstin}
                          onChange={(e) => setGstin(e.target.value.toUpperCase())}
                          placeholder="19AAAAA0000A1Z5"
                        />
                      </div>

                      <div className="field full-span">
                        <label htmlFor="onboardAddress">Physical Kitchen Address Line *</label>
                        <input
                          id="onboardAddress"
                          type="text"
                          required
                          value={addressLine}
                          onChange={(e) => setAddressLine(e.target.value)}
                          placeholder="Main Road, Rudranagar Bazar, Gangasagar, South 24 Parganas 743373"
                        />
                      </div>
                    </div>

                    <div className="checkbox-row">
                      <input
                        id="agreeAuditCheck"
                        type="checkbox"
                        checked={agreeAudit}
                        onChange={(e) => setAgreeAudit(e.target.checked)}
                        required
                      />
                      <label htmlFor="agreeAuditCheck">
                        I certify that my FSSAI registration/license and business credentials are
                        valid and agree to Bhojora marketplace compliance terms.
                      </label>
                    </div>

                    {authError ? (
                      <div
                        className="notice-banner"
                        style={{ borderColor: 'var(--terracotta)', background: '#faecea' }}
                        role="alert"
                      >
                        ⚠️ {authError}
                      </div>
                    ) : null}

                    <button
                      type="submit"
                      className="btn-primary"
                      disabled={isSubmitting}
                      style={{ marginTop: '0.75rem' }}
                    >
                      {isSubmitting
                        ? 'Onboarding Kitchen...'
                        : 'Submit Application & Launch Kitchen →'}
                    </button>
                  </form>
                </div>
              )}

              <p className="status-note" role="status" aria-live="polite">
                {statusMessage}
              </p>
            </aside>
          </section>

          {/* Interactive Margin & Revenue Savings Calculator */}
          <section className="policy-section" style={{ margin: '2rem 0 1rem' }}>
            <div className="calculator-card">
              <div style={{ textAlign: 'center' }}>
                <span className="policy-section-eyebrow">Interactive Profit Estimator</span>
                <h3
                  className="policy-section-title"
                  style={{ fontSize: '1.5rem', margin: '0.25rem 0' }}
                >
                  How Much Does Your Kitchen Save Each Month?
                </h3>
                <p className="policy-section-desc" style={{ fontSize: '0.88rem' }}>
                  Select your expected monthly order revenue on delivery to see your retained
                  margin:
                </p>
              </div>

              <div
                className="calculator-tier-selector"
                role="group"
                aria-label="Monthly GMV Selector"
                style={{ justifyContent: 'center' }}
              >
                {[250000, 500000, 1000000, 2000000].map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    className="calculator-tier-btn"
                    aria-pressed={calcMonthlyGmv === tier}
                    onClick={() => setCalcMonthlyGmv(tier)}
                  >
                    ₹{(tier / 100000).toFixed(1)} Lakh / Month
                  </button>
                ))}
              </div>

              <div className="calculator-results-grid">
                <div className="calc-tile">
                  <div className="calc-num">
                    ₹{Math.round(calcMonthlyGmv * 0.3).toLocaleString('en-IN')}
                  </div>
                  <div className="calc-lbl">Legacy Aggregator Fee (30%)</div>
                </div>
                <div className="calc-tile">
                  <div className="calc-num">
                    ₹{Math.round(calcMonthlyGmv * 0.165).toLocaleString('en-IN')}
                  </div>
                  <div className="calc-lbl">Bhojora Flat Fee (16.5%)</div>
                </div>
                <div className="calc-tile calc-highlight">
                  <div className="calc-num calc-green">
                    ₹{Math.round(calcMonthlyGmv * 0.135).toLocaleString('en-IN')} / mo
                  </div>
                  <div className="calc-lbl">
                    ✨ Your Monthly Extra Profit (₹
                    {Math.round(calcMonthlyGmv * 0.135 * 12).toLocaleString('en-IN')}/yr)
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* =========================================================================
            MEGA FOOTER: ALL STATUTORY & OPERATING POLICIES
            ========================================================================= */}
        <footer className="mega-footer" id="partner-policies-footer">
          <div className="mega-footer-inner">
            <div className="footer-brand-row">
              <div className="brand">
                <img src="./logo.png" alt="BHOJORA emblem" width={44} height={44} />
                <div>
                  <p className="brand-name">BHOJORA Partner Network</p>
                  <p className="brand-sub">Gangasagar Restaurant &amp; Kitchen Partner Network</p>
                </div>
              </div>
              <div className="footer-quick-actions">
                <button
                  type="button"
                  className="btn-header-signin"
                  onClick={() => {
                    setAuthMode('SIGNIN');
                    document
                      .getElementById('auth-portal-section')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  Partner Sign In 🔑
                </button>
                <button
                  type="button"
                  className="btn-header-onboard"
                  onClick={() => {
                    setAuthMode('ONBOARDING');
                    document
                      .getElementById('auth-portal-section')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  Onboard Kitchen 🚀
                </button>
              </div>
            </div>

            {/* Interactive Policy Detail Drawer */}
            {activePolicyDrawer && (
              <div className="footer-policy-drawer" id="footer-policy-detail-view">
                <div className="footer-policy-drawer-header">
                  <h3 className="footer-policy-drawer-title">
                    {activePolicyDrawer === 'COMMERCIAL' &&
                      'Fair Commercial Economics & 16.5% Take Rate Policy'}
                    {activePolicyDrawer === 'HYGIENE' &&
                      'Statutory FSSAI Licensing & Food Business Compliance'}
                    {activePolicyDrawer === 'SETTLEMENT' &&
                      'Automated Daily T+1 Escrow Settlements (RBI Nodal Governance)'}
                    {activePolicyDrawer === 'DPDP_PRIVACY' &&
                      'DPDP Act 2023 Compliance & Partner Data Privacy'}
                    {activePolicyDrawer === 'CANCELLATION' &&
                      'Kitchen Protection & Food Wastage Compensation Policy'}
                    {activePolicyDrawer === 'CHECKLIST' &&
                      'What You Need to Onboard (Go Live in Under 24 Hours)'}
                    {activePolicyDrawer === 'FAQS' &&
                      'Restaurant Partner Frequently Asked Questions'}
                  </h3>
                  <button
                    type="button"
                    className="btn-close-drawer"
                    onClick={() => setActivePolicyDrawer(null)}
                  >
                    ✕ Close Details
                  </button>
                </div>

                {activePolicyDrawer === 'COMMERCIAL' && (
                  <div className="policy-drawer-content">
                    <p style={{ margin: '0 0 1rem', fontSize: '0.88rem', color: '#c7bfb7' }}>
                      Bhojora replaces predatory aggregator commissions with an honest 16.5% flat
                      take rate, true dine-in price parity, and daily settlements.
                    </p>
                    <div className="comparison-table-wrapper">
                      <table className="comparison-table" aria-label="Commercial policy comparison">
                        <thead>
                          <tr>
                            <th>Commercial Feature</th>
                            <th className="highlight-col">✨ BHOJORA Partner Network</th>
                            <th>Legacy Aggregators (Zomato / Swiggy)</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>
                              <strong>Platform Take Rate</strong>
                            </td>
                            <td className="highlight-col">
                              <strong>16.5% Flat</strong> (Zero hidden surcharges)
                            </td>
                            <td>28% – 35% + payment gateway + packaging surcharges</td>
                          </tr>
                          <tr>
                            <td>
                              <strong>Menu Pricing Policy</strong>
                            </td>
                            <td className="highlight-col">
                              <strong>Dine-In Price Parity</strong> (No forced inflation)
                            </td>
                            <td>20% – 40% artificial markup forced to offset commissions</td>
                          </tr>
                          <tr>
                            <td>
                              <strong>Promotions &amp; Discounts</strong>
                            </td>
                            <td className="highlight-col">
                              <strong>100% Voluntary</strong> (Restaurateur controls discounts)
                            </td>
                            <td>
                              Co-funded deep discounts (e.g., 50% off) mandated for visibility
                            </td>
                          </tr>
                          <tr>
                            <td>
                              <strong>Settlement Cycle</strong>
                            </td>
                            <td className="highlight-col">
                              <strong>Automated Daily T+1</strong> via RBI Escrow
                            </td>
                            <td>Weekly or bi-weekly (T+7 to T+14) with arbitrary holdbacks</td>
                          </tr>
                          <tr>
                            <td>
                              <strong>Discovery &amp; Search Placement</strong>
                            </td>
                            <td className="highlight-col">
                              <strong>Transparent Local Ranking</strong> (Distance, availability
                              &amp; SLA driven)
                            </td>
                            <td>Sponsored ad auctions where deep pockets outbid great food</td>
                          </tr>
                          <tr>
                            <td>
                              <strong>Customer Data &amp; Privacy</strong>
                            </td>
                            <td className="highlight-col">
                              <strong>Dedicated Tenant Scope</strong> (Zero poaching)
                            </td>
                            <td>Best-selling dishes copied to launch private cloud kitchens</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activePolicyDrawer === 'HYGIENE' && (
                  <div className="policy-drawer-content">
                    <p style={{ margin: '0 0 1rem', fontSize: '0.88rem', color: '#c7bfb7' }}>
                      All restaurant partners must maintain valid statutory FSSAI registration or
                      licensing and follow applicable food-handling laws before accepting orders.
                    </p>
                    <div className="policy-grid-3">
                      <div className="policy-card" style={{ background: '#1c1917' }}>
                        <div className="policy-card-icon">📋</div>
                        <h4 className="policy-card-title">Valid FSSAI License / Registration</h4>
                        <p className="policy-card-desc">
                          14-digit FSSAI number displayed to customers and tracked for renewal.
                        </p>
                        <ul className="policy-feature-list">
                          <li>✓ Statutory expiry tracking</li>
                          <li>✓ GSTIN verification when applicable</li>
                          <li>✓ Business owner KYC confirmation</li>
                        </ul>
                      </div>
                      <div className="policy-card" style={{ background: '#1c1917' }}>
                        <div className="policy-card-icon">📦</div>
                        <h4 className="policy-card-title">Safe Packaging &amp; Handover</h4>
                        <p className="policy-card-desc">
                          Orders must be securely packed and handed over using the dispatch OTP
                          flow.
                        </p>
                        <ul className="policy-feature-list">
                          <li>✓ Leak-resistant food packaging</li>
                          <li>✓ Itemized bill &amp; allergen notes</li>
                          <li>✓ Timely ready-for-pickup updates</li>
                        </ul>
                      </div>
                      <div className="policy-card" style={{ background: '#1c1917' }}>
                        <div className="policy-card-icon">⏱️</div>
                        <h4 className="policy-card-title">Menu &amp; Availability Accuracy</h4>
                        <p className="policy-card-desc">
                          Keep stock status, opening hours, and preparation times current.
                        </p>
                        <ul className="policy-feature-list">
                          <li>✓ Instant item stock toggles</li>
                          <li>✓ Clear operating hours</li>
                          <li>✓ Prompt order acceptance</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                {activePolicyDrawer === 'SETTLEMENT' && (
                  <div className="policy-drawer-content">
                    <div className="policy-grid-2">
                      <div className="policy-card" style={{ background: '#1c1917' }}>
                        <div className="policy-card-icon">🏦</div>
                        <h4 className="policy-card-title">Daily T+1 Automated Bank Transfer</h4>
                        <p className="policy-card-desc">
                          Orders completed up to 23:59:59 are settled into your verified Indian bank
                          account by 11:00 AM next business day via automated NEFT/RTGS with
                          complete UTR tracking. Zero 7-day or 14-day cashflow lockups.
                        </p>
                      </div>
                      <div className="policy-card" style={{ background: '#1c1917' }}>
                        <div className="policy-card-icon">📑</div>
                        <h4 className="policy-card-title">Section 9(5) GST Compliance</h4>
                        <p className="policy-card-desc">
                          Bhojora handles statutory GST collection and remittance under Section 9(5)
                          of the CGST Act, issuing automated monthly tax statements and Form 16A TDS
                          certificates. Transparent itemized invoice per order.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activePolicyDrawer === 'DPDP_PRIVACY' && (
                  <div className="policy-drawer-content">
                    <div className="policy-grid-2">
                      <div className="policy-card" style={{ background: '#1c1917' }}>
                        <div className="policy-card-icon">🔒</div>
                        <h4 className="policy-card-title">Customer Telephone Virtual Masking</h4>
                        <p className="policy-card-desc">
                          Customer contact numbers are strictly virtualized with temporary session
                          tokens. Couriers and kitchen staff communicate through encrypted in-app
                          channels, eliminating diner harassment and privacy leakage.
                        </p>
                      </div>
                      <div className="policy-card" style={{ background: '#1c1917' }}>
                        <div className="policy-card-icon">🛡️</div>
                        <h4 className="policy-card-title">Encrypted KYC Document Vault</h4>
                        <p className="policy-card-desc">
                          Your FSSAI certificates, GSTIN, PAN, and bank proof documents are
                          encrypted with HMAC-SHA256 and stored in zero-knowledge private cloud
                          vaults. Only authorized compliance officers can access KYC records.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activePolicyDrawer === 'CANCELLATION' && (
                  <div className="policy-drawer-content">
                    <div className="policy-grid-3">
                      <div className="policy-card" style={{ background: '#1c1917' }}>
                        <div className="policy-card-icon">🍲</div>
                        <h4 className="policy-card-title">100% Prepared Order Reimbursement</h4>
                        <p className="policy-card-desc">
                          If a customer cancels after your kitchen accepts and transitions the
                          ticket to &quot;PREPARING&quot;, Bhojora reimburses 100% of your menu
                          price automatically.
                        </p>
                      </div>
                      <div className="policy-card" style={{ background: '#1c1917' }}>
                        <div className="policy-card-icon">⏱️</div>
                        <h4 className="policy-card-title">Synchronized Courier Arrival</h4>
                        <p className="policy-card-desc">
                          Couriers are dispatched in strict 5.5–6.0 km bounds based on your prep
                          timer. No counter crowding or cold food waiting for delayed riders.
                        </p>
                      </div>
                      <div className="policy-card" style={{ background: '#1c1917' }}>
                        <div className="policy-card-icon">📞</div>
                        <h4 className="policy-card-title">2-Hour Kitchen Dispute SLA</h4>
                        <p className="policy-card-desc">
                          Direct support desk for Gangasagar restaurant partners. Dedicated human
                          case managers resolve order disputes or rider issues promptly.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activePolicyDrawer === 'CHECKLIST' && (
                  <div className="policy-drawer-content">
                    <div className="checklist-grid">
                      <div className="checklist-step-card" style={{ background: '#1c1917' }}>
                        <span className="step-badge">1</span>
                        <strong style={{ fontSize: '0.92rem', color: '#fff' }}>
                          14-Digit FSSAI License
                        </strong>
                        <p style={{ margin: 0, fontSize: '0.82rem', color: '#b3aba3' }}>
                          Active state or central registration certificate matching your kitchen
                          address.
                        </p>
                      </div>
                      <div className="checklist-step-card" style={{ background: '#1c1917' }}>
                        <span className="step-badge">2</span>
                        <strong style={{ fontSize: '0.92rem', color: '#fff' }}>
                          GSTIN &amp; PAN Card
                        </strong>
                        <p style={{ margin: 0, fontSize: '0.82rem', color: '#b3aba3' }}>
                          Business or proprietor PAN. GSTIN required for taxable entities.
                        </p>
                      </div>
                      <div className="checklist-step-card" style={{ background: '#1c1917' }}>
                        <span className="step-badge">3</span>
                        <strong style={{ fontSize: '0.92rem', color: '#fff' }}>
                          Bank Account / Cheque
                        </strong>
                        <p style={{ margin: 0, fontSize: '0.82rem', color: '#b3aba3' }}>
                          Account number and IFSC code for automated daily T+1 escrow payouts.
                        </p>
                      </div>
                      <div className="checklist-step-card" style={{ background: '#1c1917' }}>
                        <span className="step-badge">4</span>
                        <strong style={{ fontSize: '0.92rem', color: '#fff' }}>
                          Menu &amp; Allergen Labels
                        </strong>
                        <p style={{ margin: 0, fontSize: '0.82rem', color: '#b3aba3' }}>
                          Itemized dishes with integer-paise pricing, veg/non-veg tags, and
                          allergens.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activePolicyDrawer === 'FAQS' && (
                  <div className="policy-drawer-content">
                    <div className="faq-grid">
                      <div className="faq-card" style={{ background: '#1c1917' }}>
                        <h4 style={{ color: '#fff' }}>
                          How does Bhojora offer a flat 16.5% take rate when others take 30%?
                        </h4>
                        <p style={{ color: '#b3aba3' }}>
                          We operate with extreme lean efficiency, algorithmic corridor dispatch
                          (5.5–6.0 km bounds), and zero bloated advertising overhead.
                        </p>
                      </div>
                      <div className="faq-card" style={{ background: '#1c1917' }}>
                        <h4 style={{ color: '#fff' }}>
                          Can I adjust my menu pricing or mark items out-of-stock (86)?
                        </h4>
                        <p style={{ color: '#b3aba3' }}>
                          Yes! Your partner console provides instant real-time toggles to 86
                          out-of-stock ingredients, modify preparation times, or adjust
                          integer-paise item rates.
                        </p>
                      </div>
                      <div className="faq-card" style={{ background: '#1c1917' }}>
                        <h4 style={{ color: '#fff' }}>
                          What if our FSSAI license is expiring soon?
                        </h4>
                        <p style={{ color: '#b3aba3' }}>
                          Upload your renewed 14-digit FSSAI certificate before the expiry date to
                          keep your outlet active without interruption.
                        </p>
                      </div>
                      <div className="faq-card" style={{ background: '#1c1917' }}>
                        <h4 style={{ color: '#fff' }}>What hardware do we need in the kitchen?</h4>
                        <p style={{ color: '#b3aba3' }}>
                          Any standard smartphone, Android tablet, iPad, or POS computer with a
                          modern web browser.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* The 4-Column Mega Policy Grid */}
            <div className="footer-policy-grid">
              <div className="footer-policy-col">
                <h4 className="footer-col-title">Commercial &amp; Rates</h4>
                <ul className="footer-policy-list">
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('COMMERCIAL');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • 16.5% Flat Take Rate vs 35%
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('COMMERCIAL');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • Dine-In Price Parity Mandate
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('SETTLEMENT');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • Daily T+1 Escrow Settlements
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('SETTLEMENT');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • Section 9(5) CGST Sched. Compliance
                    </button>
                  </li>
                </ul>
              </div>

              <div className="footer-policy-col">
                <h4 className="footer-col-title">Compliance &amp; Quality</h4>
                <ul className="footer-policy-list">
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('HYGIENE');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • FSSAI Registration &amp; Renewal
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('HYGIENE');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • Packaging &amp; Handover Standards
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('HYGIENE');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • Allergen &amp; Menu Disclosures
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('HYGIENE');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • Operating Hours &amp; Stock SLA
                    </button>
                  </li>
                </ul>
              </div>

              <div className="footer-policy-col">
                <h4 className="footer-col-title">Protection &amp; SLAs</h4>
                <ul className="footer-policy-list">
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('CANCELLATION');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • 100% Prepared Food Reimbursement
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('CANCELLATION');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • Rider Dispatch &amp; Arrival Sync
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('CANCELLATION');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • 2-Hour Grievance Resolution SLA
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('DPDP_PRIVACY');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • Zero Cloud-Kitchen Self-Competition
                    </button>
                  </li>
                </ul>
              </div>

              <div className="footer-policy-col">
                <h4 className="footer-col-title">Legal, DPDP &amp; FAQ</h4>
                <ul className="footer-policy-list">
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('DPDP_PRIVACY');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • DPDP Act 2023 Data Privacy
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('DPDP_PRIVACY');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • Virtual Caller Phone Masking
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('CHECKLIST');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • Onboarding KYC Document Checklist
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="footer-policy-item-btn"
                      onClick={() => {
                        setActivePolicyDrawer('FAQS');
                        setTimeout(
                          () =>
                            document
                              .getElementById('footer-policy-detail-view')
                              ?.scrollIntoView({ behavior: 'smooth' }),
                          50,
                        );
                      }}
                    >
                      • Restaurant Partner FAQs
                    </button>
                  </li>
                </ul>
              </div>
            </div>

            <div className="footer-statutory-row">
              <div>
                <strong>Bhojora Food Delivery</strong> · Service Area: Rudranagar Bazar,
                Krishnanagar &amp; Kalibazar, Gangasagar, South 24 Parganas 743373, WB.
              </div>
              <div>
                FSSAI Central Lic. No: <strong>12826001000123</strong> · Grievance Officer:
                grievances@bhojora.in
              </div>
            </div>
          </div>
        </footer>
      </>
    );
  }

  // ==========================================
  // 2. AUTHENTICATED: MAIN PARTNER MANAGEMENT CONSOLE
  // ==========================================
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <img src="./logo.png" alt="BHOJORA emblem" width={40} height={40} />
            <div>
              <p className="brand-name">BHOJORA Partner Portal</p>
              <p className="brand-sub">Restaurant Operations &amp; FSSAI Compliance</p>
            </div>
          </div>

          <div className="partner-header-controls">
            <span className="partner-identity-badge">
              🍳 {sessionUser.name} ({partnerActiveRole})
            </span>
            <span className="badge">{selectedOutlet.name}</span>
            <button
              type="button"
              className="btn-signout"
              onClick={handleSignOut}
              title="Sign out of partner portal session"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Navigation Tabs Bar */}
      <nav className="nav-tabs-wrapper" aria-label="Kitchen Console Navigation">
        <div className="nav-tabs-inner">
          {(
            [
              { key: 'KDS', label: '🛎️ Live Orders (KDS)' },
              { key: 'SALES', label: '📊 Sales & Settlements' },
              { key: 'ONBOARDING', label: '📋 Statutory KYC & Onboarding' },
              { key: 'ZONES', label: '📍 Service Zones & Hours' },
              { key: 'CATALOG', label: '🍽️ Menu & Pricing' },
              { key: 'ALL', label: '📑 All Views' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              className="tab-nav-btn"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </nav>

      <main className="shell">
        <section className="hero-split">
          <div className="panel">
            <span
              className={`badge ${selectedOutlet.readinessState === 'ACTION_REQUIRED' ? 'badge-warn' : ''}`}
            >
              {selectedOutlet.readinessState === 'OPEN_FOR_ORDERS'
                ? 'Open for Orders'
                : 'Action Required Before Peak Service'}
            </span>
            <h1>Manage orders, menu, and compliance for assigned outlets</h1>
            <p className="brand-sub">
              Partners only view metrics, orders, and statutory FSSAI records for outlets assigned
              to their tenant membership.
            </p>

            <div className="outlet-tabs" role="group" aria-label="Assigned outlets">
              {outlets.map((outlet) => (
                <button
                  key={outlet.outletId}
                  type="button"
                  className="tab-btn"
                  aria-pressed={outlet.outletId === selectedOutlet.outletId}
                  onClick={() => {
                    setSelectedOutletId(outlet.outletId);
                    void verifyOutletTenantAccess(outlet.outletId);
                  }}
                >
                  {outlet.zone}
                </button>
              ))}
            </div>

            <h2>{selectedOutlet.name}</h2>
            <div className="metrics-row">
              <div>
                <p className="metric-label">Outlet Status</p>
                <p className="metric-val">
                  {selectedOutlet.readinessState === 'OPEN_FOR_ORDERS' ? 'Online' : 'Action Req.'}
                </p>
              </div>
              <div>
                <p className="metric-label">Avg Prep Time</p>
                <p className="metric-val">{selectedOutlet.prepSlaMinutes} mins</p>
              </div>
              <div>
                <p className="metric-label">FSSAI Validity</p>
                <p className="metric-val">{selectedOutlet.fssaiExpiresOn}</p>
              </div>
            </div>
          </div>

          <aside className="panel panel-alt" aria-label="Outlet Operational Readiness">
            <h2>Shift Readiness Checklist</h2>
            <ul className="checklist">
              <li>
                <span>Statutory FSSAI licence on file</span>
                <span className="badge">Active</span>
              </li>
              <li>
                <span>Menu stock &amp; hours reviewed</span>
                <span className={`badge ${selectedOutlet.menuHoursReviewed ? '' : 'badge-warn'}`}>
                  {selectedOutlet.menuHoursReviewed ? 'Confirmed' : 'Due Now'}
                </span>
              </li>
              <li>
                <span>Target kitchen prep time</span>
                <span className="badge">{selectedOutlet.prepSlaMinutes} mins</span>
              </li>
              <li>
                <span>Effective permissions ({partnerActiveRole})</span>
                <span className="badge">
                  {(rbacContext?.permissions ?? ROLE_PERMISSION_MATRIX.RESTAURANT_OWNER).length}{' '}
                  scoped
                </span>
              </li>
            </ul>
            <p className="status-note" role="status" aria-live="polite">
              {statusMessage}
            </p>
          </aside>
        </section>

        {/* 1. Live Orders & KDS */}
        {activeTab === 'KDS' || activeTab === 'ALL' ? (
          <KitchenOrderDashboardPanel
            apiBase={getApiBase()}
            accessToken={accessToken}
            activeRole={partnerActiveRole}
            selectedOutletId={selectedOutlet.outletId}
            selectedOutletName={selectedOutlet.name}
            onStatusUpdate={setStatusMessage}
          />
        ) : null}

        {/* 5. Sales, Commission & Settlements */}
        {activeTab === 'SALES' || activeTab === 'ALL' ? (
          <SalesSettlementPanel
            apiBase={getApiBase()}
            accessToken={accessToken}
            selectedOutletId={selectedOutlet.outletId}
            selectedOutletName={selectedOutlet.name}
            onStatusUpdate={setStatusMessage}
          />
        ) : null}

        {/* 2. Statutory KYC & Onboarding */}
        {activeTab === 'ONBOARDING' || activeTab === 'ALL' ? (
          <RestaurantOnboardingPanel
            apiBase={getApiBase()}
            accessToken={accessToken}
            onStatusUpdate={setStatusMessage}
          />
        ) : null}

        {/* 3. Service Zones & Hours */}
        {activeTab === 'ZONES' || activeTab === 'ALL' ? (
          <OutletZonesPanel
            apiBase={getApiBase()}
            accessToken={accessToken}
            activeRole={partnerActiveRole}
            onStatusUpdate={setStatusMessage}
          />
        ) : null}

        {/* 4. Menu & Audited Pricing */}
        {activeTab === 'CATALOG' || activeTab === 'ALL' ? (
          <MenuCatalogPanel
            apiBase={getApiBase()}
            accessToken={accessToken}
            activeRole={partnerActiveRole}
            onStatusUpdate={setStatusMessage}
          />
        ) : null}
      </main>

      <footer className="footer">
        <div className="topbar-inner">
          <span>BHOJORA Partner Operations — Gangasagar Food Delivery Network</span>
          <span>Gangasagar Phase 1 Grid · Session Active</span>
        </div>
      </footer>
    </>
  );
}
