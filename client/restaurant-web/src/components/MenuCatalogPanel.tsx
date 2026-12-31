import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  ALLERGEN_CODES,
  ALLERGEN_LABELS,
  DIETARY_LABELS,
  DIETARY_TYPES,
  formatInrFromPaise,
  GST_TAX_SLABS,
  type AllergenCode,
  type ApiResponse,
  type CatalogAuditEntryDto,
  type DietaryType,
  type GstTaxSlab,
  type MenuCategoryDto,
  type MenuItemDto,
  type OutletCatalogDto,
  type OutletDetailDto,
  type UserRole,
} from '@bhojora/shared';

interface OptionDraft {
  id: string;
  label: string;
  amountPaiseRaw: string;
  isAvailable: boolean;
}

const DEFAULT_VARIANTS_DRAFT: OptionDraft[] = [
  { id: 'v_0', label: 'Regular Portion', amountPaiseRaw: '0', isAvailable: true },
];
const DEFAULT_ADDONS_DRAFT: OptionDraft[] = [
  { id: 'a_0', label: 'Extra Aloo', amountPaiseRaw: '2000', isAvailable: true },
];

function nextDraftId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export interface MenuCatalogPanelProps {
  apiBase: string;
  accessToken: string | null;
  activeRole: UserRole;
  onStatusUpdate?: (message: string) => void;
}

export function MenuCatalogPanel({
  apiBase,
  accessToken,
  activeRole,
  onStatusUpdate,
}: MenuCatalogPanelProps) {
  const [outlets, setOutlets] = useState<OutletDetailDto[]>([]);
  const [selectedOutletId, setSelectedOutletId] = useState<string>('');
  const [catalog, setCatalog] = useState<OutletCatalogDto | null>(null);
  const [audits, setAudits] = useState<CatalogAuditEntryDto[]>([]);
  const [busy, setBusy] = useState(false);

  // Category creation state
  const [catName, setCatName] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catSortOrder, setCatSortOrder] = useState('1');
  const catNameRef = useRef<HTMLInputElement | null>(null);

  // Item create / edit state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [pricePaiseRaw, setPricePaiseRaw] = useState('38000');
  const [gstTaxSlab, setGstTaxSlab] = useState<GstTaxSlab>('RESTAURANT_5_PCT');
  const [dietaryType, setDietaryType] = useState<DietaryType>('NON_VEG');
  const [allergens, setAllergens] = useState<AllergenCode[]>(['DAIRY']);
  const [allergenConfirmed, setAllergenConfirmed] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imagePreviewError, setImagePreviewError] = useState(false);
  const [variantsDraft, setVariantsDraft] = useState<OptionDraft[]>(DEFAULT_VARIANTS_DRAFT);
  const [addonsDraft, setAddonsDraft] = useState<OptionDraft[]>(DEFAULT_ADDONS_DRAFT);

  const [itemTouched, setItemTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [panelStatus, setPanelStatus] = useState(
    'Sign in as RESTAURANT_OWNER or RESTAURANT_MANAGER to manage categories, integer-paise prices, variants, add-ons, and allergen labels.',
  );

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const priceInputRef = useRef<HTMLInputElement | null>(null);

  function report(message: string) {
    setPanelStatus(message);
    onStatusUpdate?.(message);
  }

  function partnerHeaders(includeJson = false): Record<string, string> {
    return {
      ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      'X-Bhojora-Active-Role': activeRole,
    };
  }

  async function loadOutletsAndCatalog() {
    if (!apiBase || !accessToken) {
      return;
    }
    try {
      const res = await fetch(`${apiBase}/api/v1/restaurant/outlets`, {
        headers: partnerHeaders(false),
      });
      const payload = (await res.json()) as ApiResponse<{ outlets: OutletDetailDto[] }>;
      if (!res.ok || !payload.success) {
        report(
          payload.success
            ? 'Unable to load outlets for catalog management.'
            : `${payload.error.code}: ${payload.error.message}`,
        );
        return;
      }
      setOutlets(payload.data.outlets);
      const nextId = payload.data.outlets[0]?.outletId ?? '';
      if (nextId) {
        setSelectedOutletId(nextId);
        await loadCatalog(nextId);
      }
    } catch {
      report('Network error while loading partner outlets for menu catalog.');
    }
  }

  async function loadCatalog(outletId: string) {
    if (!apiBase || !accessToken || !outletId) {
      return;
    }
    try {
      const res = await fetch(
        `${apiBase}/api/v1/restaurant/outlets/${encodeURIComponent(outletId)}/menu`,
        {
          headers: partnerHeaders(false),
        },
      );
      const payload = (await res.json()) as ApiResponse<{
        catalog: OutletCatalogDto;
        audits: CatalogAuditEntryDto[];
      }>;
      if (!res.ok || !payload.success) {
        report(
          payload.success
            ? 'Failed to load outlet menu.'
            : `${payload.error.code}: ${payload.error.message}`,
        );
        return;
      }
      setCatalog(payload.data.catalog);
      setAudits(payload.data.audits);
      if (!categoryId && payload.data.catalog.categories[0]) {
        setCategoryId(payload.data.catalog.categories[0].categoryId);
      }
    } catch {
      report('Network error while loading outlet menu catalog.');
    }
  }

  useEffect(() => {
    if (accessToken) {
      void loadOutletsAndCatalog();
    }
  }, [accessToken, activeRole]);

  function validateIntegerPaiseInput(raw: string): number | null {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  }

  const parsedPricePaise = validateIntegerPaiseInput(pricePaiseRaw);

  async function handleCreateCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!apiBase || !accessToken || !selectedOutletId) {
      report('Sign in and select an outlet before creating a menu category.');
      return;
    }
    if (catName.trim().length < 2) {
      report('Error: Enter a category name of at least 2 characters.');
      catNameRef.current?.focus();
      return;
    }
    const sortNum = Number(catSortOrder);
    if (!Number.isInteger(sortNum) || sortNum < 0) {
      report('Error: Sort order must be a non-negative integer.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`${apiBase}/api/v1/restaurant/menu/categories`, {
        method: 'POST',
        headers: partnerHeaders(true),
        body: JSON.stringify({
          outletId: selectedOutletId,
          name: catName.trim(),
          description: catDescription.trim(),
          sortOrder: sortNum,
          isActive: true,
        }),
      });
      const payload = (await res.json()) as ApiResponse<{ category: MenuCategoryDto }>;
      if (!res.ok || !payload.success) {
        report(
          payload.success
            ? 'Failed to create category.'
            : `${payload.error.code}: ${payload.error.message}`,
        );
        return;
      }
      setCatName('');
      setCatDescription('');
      setCategoryId(payload.data.category.categoryId);
      await loadCatalog(selectedOutletId);
      report(`Created category "${payload.data.category.name}" and logged catalog audit entry.`);
    } catch {
      report('Network error while creating menu category.');
    } finally {
      setBusy(false);
    }
  }

  function resetItemForm() {
    setEditingItemId(null);
    setTitle('');
    setDescription('');
    setPricePaiseRaw('38000');
    setGstTaxSlab('RESTAURANT_5_PCT');
    setDietaryType('NON_VEG');
    setAllergens(['DAIRY']);
    setAllergenConfirmed(false);
    setImageUrl('');
    setImagePreviewError(false);
    setVariantsDraft(DEFAULT_VARIANTS_DRAFT);
    setAddonsDraft(DEFAULT_ADDONS_DRAFT);
    setItemTouched(false);
    setFormError(null);
  }

  function startEditItem(item: MenuItemDto) {
    setEditingItemId(item.itemId);
    setCategoryId(item.categoryId);
    setTitle(item.title);
    setDescription(item.description);
    setPricePaiseRaw(String(item.pricePaise));
    setGstTaxSlab(item.gstTaxSlab);
    setDietaryType(item.dietaryType);
    setAllergens([...item.allergens]);
    setAllergenConfirmed(true);
    setImageUrl(item.imageUrl ?? '');
    setImagePreviewError(false);
    setVariantsDraft(
      (item.variants[0]?.options ?? []).map((opt, idx) => ({
        id: opt.optionId || `ve_${idx}`,
        label: opt.label,
        amountPaiseRaw: String(opt.priceDeltaPaise),
        isAvailable: opt.isAvailable,
      })),
    );
    setAddonsDraft(
      (item.addonGroups[0]?.options ?? []).map((opt, idx) => ({
        id: opt.optionId || `ae_${idx}`,
        label: opt.label,
        amountPaiseRaw: String(opt.pricePaise),
        isAvailable: opt.isAvailable,
      })),
    );
    setItemTouched(false);
    setFormError(null);
    titleInputRef.current?.focus();
    report(`Editing "${item.title}". Save to update price, photo, and customizations.`);
  }

  async function handleSaveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setItemTouched(true);
    if (!apiBase || !accessToken || !selectedOutletId) {
      report('Sign in and select an outlet before saving a menu dish.');
      return;
    }
    if (!categoryId) {
      setFormError('Error: Create or select a menu category before saving an item.');
      return;
    }
    if (title.trim().length < 2) {
      setFormError('Error: Enter a dish title of at least 2 characters.');
      titleInputRef.current?.focus();
      return;
    }
    if (parsedPricePaise === null) {
      setFormError('Error: Price must be entered in whole integer paise (e.g. 38000 for ₹380).');
      priceInputRef.current?.focus();
      return;
    }
    if (!allergenConfirmed) {
      setFormError('Error: Confirm the allergen declaration checkbox before saving the dish.');
      return;
    }

    const activeVariantDrafts = variantsDraft.filter((opt) => opt.label.trim().length > 0);
    const variantOptions = [];
    for (let idx = 0; idx < activeVariantDrafts.length; idx += 1) {
      const opt = activeVariantDrafts[idx]!;
      const deltaPaise = validateIntegerPaiseInput(opt.amountPaiseRaw);
      if (deltaPaise === null) {
        setFormError(
          `Error: Variant "${opt.label.trim()}" delta must be an integer amount in paise.`,
        );
        return;
      }
      variantOptions.push({
        label: opt.label.trim(),
        priceDeltaPaise: deltaPaise,
        isDefault: idx === 0,
        isAvailable: opt.isAvailable,
      });
    }

    const activeAddonDrafts = addonsDraft.filter((opt) => opt.label.trim().length > 0);
    const addonOptions = [];
    for (const opt of activeAddonDrafts) {
      const addonPaise = validateIntegerPaiseInput(opt.amountPaiseRaw);
      if (addonPaise === null) {
        setFormError(
          `Error: Add-on "${opt.label.trim()}" price must be an integer amount in paise.`,
        );
        return;
      }
      addonOptions.push({
        label: opt.label.trim(),
        pricePaise: addonPaise,
        dietaryType: 'PURE_VEG' as const,
        allergens: [] as AllergenCode[],
        isAvailable: opt.isAvailable,
      });
    }

    const trimmedImage = imageUrl.trim();
    if (
      trimmedImage &&
      !/^https:\/\/\S+$/i.test(trimmedImage) &&
      !trimmedImage.startsWith('./assets/')
    ) {
      setFormError(
        'Error: Dish Photo URL must start with https:// or ./assets/ (no local/private paths).',
      );
      return;
    }

    const variantsPayload =
      variantOptions.length > 0
        ? [
            {
              name: 'Portion Size',
              required: true,
              minSelections: 1,
              maxSelections: 1,
              options: variantOptions,
            },
          ]
        : [];
    const addonGroupsPayload =
      addonOptions.length > 0
        ? [
            {
              name: 'Recommended Add-ons',
              minSelections: 0,
              maxSelections: Math.min(15, Math.max(1, addonOptions.length)),
              options: addonOptions,
            },
          ]
        : [];

    setFormError(null);
    setBusy(true);
    try {
      const isEditing = Boolean(editingItemId);
      const url = isEditing
        ? `${apiBase}/api/v1/restaurant/menu/items/${encodeURIComponent(editingItemId!)}`
        : `${apiBase}/api/v1/restaurant/menu/items`;
      const sharedFields = {
        categoryId,
        title: title.trim(),
        description: description.trim(),
        pricePaise: parsedPricePaise,
        gstTaxSlab,
        dietaryType,
        allergens,
        allergenDisclosureConfirmed: true as const,
        imageUrl: trimmedImage || null,
        variants: variantsPayload,
        addonGroups: addonGroupsPayload,
      };
      const res = await fetch(url, {
        method: isEditing ? 'PATCH' : 'POST',
        headers: partnerHeaders(true),
        body: JSON.stringify(
          isEditing
            ? sharedFields
            : { outletId: selectedOutletId, ...sharedFields, isAvailable: true },
        ),
      });
      const payload = (await res.json()) as ApiResponse<{ item: MenuItemDto }>;
      if (!res.ok || !payload.success) {
        const msg = payload.success
          ? `Failed to ${isEditing ? 'update' : 'create'} menu item.`
          : `${payload.error.code}: ${payload.error.message}`;
        setFormError(msg);
        report(msg);
        return;
      }
      resetItemForm();
      await loadCatalog(selectedOutletId);
      report(
        `${isEditing ? 'Updated' : 'Saved'} "${payload.data.item.title}" (${payload.data.item.formattedPriceInr} / ${payload.data.item.pricePaise} paise) with allergen audit.`,
      );
    } catch {
      report('Network error while saving menu item.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleAvailability(item: MenuItemDto) {
    if (!apiBase || !accessToken) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        `${apiBase}/api/v1/restaurant/menu/items/${encodeURIComponent(item.itemId)}/availability`,
        {
          method: 'PATCH',
          headers: partnerHeaders(true),
          body: JSON.stringify({
            isAvailable: !item.isAvailable,
            reason: !item.isAvailable ? 'Restocked in kitchen' : 'Marked sold out on line',
          }),
        },
      );
      const payload = (await res.json()) as ApiResponse<{ item: MenuItemDto }>;
      if (!res.ok || !payload.success) {
        report(
          payload.success
            ? 'Failed to update availability.'
            : `${payload.error.code}: ${payload.error.message}`,
        );
        return;
      }
      await loadCatalog(item.outletId);
      report(
        `Availability updated & audited for "${payload.data.item.title}": ${payload.data.item.isAvailable ? 'Available' : 'Out of Stock'}.`,
      );
    } catch {
      report('Network error while toggling item availability.');
    } finally {
      setBusy(false);
    }
  }

  function toggleAllergen(code: AllergenCode) {
    setAllergens((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  }

  return (
    <section className="panel" aria-labelledby="catalog-management-heading">
      <div className="topbar-inner" style={{ marginBottom: '0.75rem' }}>
        <div>
          <span className="badge">Catalog, Integer Paise &amp; Allergen Labels</span>
          <h2
            id="catalog-management-heading"
            style={{ marginTop: '0.5rem', marginBottom: '0.25rem' }}
          >
            Outlet Menu, Variants, Add-ons &amp; Audited Pricing
          </h2>
          <p className="brand-sub" role="status" aria-live="polite">
            {panelStatus}
          </p>
        </div>
        {selectedOutletId ? (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => void loadCatalog(selectedOutletId)}
          >
            Refresh Menu
          </button>
        ) : null}
      </div>

      {outlets.length > 0 ? (
        <div className="outlet-tabs" role="group" aria-label="Select outlet for menu catalog">
          {outlets.map((outlet) => (
            <button
              key={outlet.outletId}
              type="button"
              className="tab-btn"
              aria-pressed={outlet.outletId === selectedOutletId}
              onClick={() => {
                setSelectedOutletId(outlet.outletId);
                void loadCatalog(outlet.outletId);
              }}
            >
              {outlet.outletName}
            </button>
          ))}
        </div>
      ) : null}

      <div className="form-grid-2">
        <form
          aria-labelledby="cat-form-heading"
          className="fieldset-group"
          noValidate
          onSubmit={(e) => void handleCreateCategory(e)}
        >
          <h3 id="cat-form-heading" style={{ marginBottom: '0.75rem' }}>
            1. Add Menu Category
          </h3>
          <div className="field">
            <label htmlFor="catName">Category Title</label>
            <p className="field-hint">E.g. Chicken Biryani, Coastal Thalis, Pure Veg Mains</p>
            <input
              ref={catNameRef}
              id="catName"
              name="catName"
              type="text"
              required
              minLength={2}
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="catDescription">Description</label>
            <input
              id="catDescription"
              name="catDescription"
              type="text"
              value={catDescription}
              onChange={(e) => setCatDescription(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="catSortOrder">Display Sort Order</label>
            <input
              id="catSortOrder"
              name="catSortOrder"
              type="number"
              min={0}
              max={9999}
              required
              value={catSortOrder}
              onChange={(e) => setCatSortOrder(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-primary" disabled={busy || !accessToken}>
            Create Menu Category
          </button>
        </form>

        <form
          aria-labelledby="item-form-heading"
          className="fieldset-group"
          noValidate
          onSubmit={(e) => void handleSaveItem(e)}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.5rem',
              marginBottom: '0.75rem',
            }}
          >
            <h3 id="item-form-heading" style={{ margin: 0 }}>
              {editingItemId
                ? '2. Edit Dish (Price in Paise, Photo & Customizations)'
                : '2. Add Dish (Price in Paise + Allergens)'}
            </h3>
            {editingItemId ? (
              <button type="button" className="btn-ghost" onClick={resetItemForm}>
                Cancel edit
              </button>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="itemCategory">Category</label>
            <select
              id="itemCategory"
              name="categoryId"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">-- Select category --</option>
              {(catalog?.categories ?? []).map((cat) => (
                <option key={cat.categoryId} value={cat.categoryId}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="itemTitle">Dish Name</label>
            <input
              ref={titleInputRef}
              id="itemTitle"
              name="title"
              type="text"
              required
              minLength={2}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError(null);
              }}
            />
          </div>

          <div className="field">
            <label htmlFor="itemDescription">Dish Description</label>
            <textarea
              id="itemDescription"
              name="description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="itemPricePaise">Price (Integer Paise)</label>
              <p className="field-hint" id="paise-format-hint">
                Stored in paise (ADR-003):{' '}
                {parsedPricePaise !== null
                  ? formatInrFromPaise(parsedPricePaise)
                  : 'Enter whole digits'}
              </p>
              <input
                ref={priceInputRef}
                id="itemPricePaise"
                name="pricePaise"
                type="text"
                inputMode="numeric"
                pattern="\d+"
                required
                aria-describedby="paise-format-hint"
                aria-invalid={itemTouched && parsedPricePaise === null ? 'true' : 'false'}
                value={pricePaiseRaw}
                onChange={(e) => {
                  setPricePaiseRaw(e.target.value);
                  if (formError) setFormError(null);
                }}
                onBlur={() => setItemTouched(true)}
              />
            </div>

            <div className="field">
              <label htmlFor="itemGstSlab">GST Classification</label>
              <select
                id="itemGstSlab"
                name="gstTaxSlab"
                value={gstTaxSlab}
                onChange={(e) => setGstTaxSlab(e.target.value as GstTaxSlab)}
              >
                {GST_TAX_SLABS.map((slab) => (
                  <option key={slab} value={slab}>
                    {slab}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset className="fieldset-group" style={{ marginBottom: '0.85rem' }}>
            <legend>Indian FSSAI Dietary Classification</legend>
            <div className="allergen-chip-grid">
              {DIETARY_TYPES.map((type) => (
                <label key={type} className="allergen-toggle">
                  <input
                    type="radio"
                    name="dietaryType"
                    value={type}
                    checked={dietaryType === type}
                    onChange={() => setDietaryType(type)}
                  />
                  <span>
                    {type === 'NON_VEG' ? '▲' : '●'} {DIETARY_LABELS[type]}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="fieldset-group" style={{ marginBottom: '0.85rem' }}>
            <legend>Declared Allergens (Required Label Disclosure)</legend>
            <div className="allergen-chip-grid">
              {ALLERGEN_CODES.map((code) => (
                <label key={code} className="allergen-toggle">
                  <input
                    type="checkbox"
                    checked={allergens.includes(code)}
                    onChange={() => toggleAllergen(code)}
                  />
                  <span>{ALLERGEN_LABELS[code]}</span>
                </label>
              ))}
            </div>
            <label className="allergen-toggle" style={{ marginTop: '0.65rem', width: '100%' }}>
              <input
                type="checkbox"
                checked={allergenConfirmed}
                onChange={(e) => {
                  setAllergenConfirmed(e.target.checked);
                  if (formError) setFormError(null);
                }}
              />
              <span>
                I confirm declared allergens accurately reflect kitchen preparation for customer
                safety
              </span>
            </label>
          </fieldset>

          <fieldset className="fieldset-group" style={{ marginBottom: '0.85rem' }}>
            <legend>Portion Variants (First Option Is Default)</legend>
            {variantsDraft.map((opt, idx) => (
              <div
                key={opt.id}
                className="form-grid-2"
                style={{ alignItems: 'end', marginBottom: '0.5rem' }}
              >
                <div className="field">
                  <label htmlFor={`varLabel_${opt.id}`}>
                    Variant #{idx + 1} Label{idx === 0 ? ' (Default)' : ''}
                  </label>
                  <input
                    id={`varLabel_${opt.id}`}
                    type="text"
                    value={opt.label}
                    onChange={(e) =>
                      setVariantsDraft((prev) =>
                        prev.map((row) =>
                          row.id === opt.id ? { ...row, label: e.target.value } : row,
                        ),
                      )
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor={`varDelta_${opt.id}`}>Price Delta (Paise)</label>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <input
                      id={`varDelta_${opt.id}`}
                      type="text"
                      inputMode="numeric"
                      value={opt.amountPaiseRaw}
                      onChange={(e) =>
                        setVariantsDraft((prev) =>
                          prev.map((row) =>
                            row.id === opt.id ? { ...row, amountPaiseRaw: e.target.value } : row,
                          ),
                        )
                      }
                    />
                    <label className="allergen-toggle" style={{ whiteSpace: 'nowrap' }}>
                      <input
                        type="checkbox"
                        checked={opt.isAvailable}
                        onChange={(e) =>
                          setVariantsDraft((prev) =>
                            prev.map((row) =>
                              row.id === opt.id ? { ...row, isAvailable: e.target.checked } : row,
                            ),
                          )
                        }
                      />
                      <span>On</span>
                    </label>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() =>
                        setVariantsDraft((prev) => prev.filter((row) => row.id !== opt.id))
                      }
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
            <button
              type="button"
              className="btn-ghost"
              disabled={variantsDraft.length >= 12}
              onClick={() =>
                setVariantsDraft((prev) => [
                  ...prev,
                  { id: nextDraftId('v'), label: '', amountPaiseRaw: '0', isAvailable: true },
                ])
              }
            >
              + Add variant option
            </button>
          </fieldset>

          <fieldset className="fieldset-group" style={{ marginBottom: '0.85rem' }}>
            <legend>Optional Add-ons</legend>
            {addonsDraft.map((opt, idx) => (
              <div
                key={opt.id}
                className="form-grid-2"
                style={{ alignItems: 'end', marginBottom: '0.5rem' }}
              >
                <div className="field">
                  <label htmlFor={`addonLabel_${opt.id}`}>Add-on #{idx + 1} Label</label>
                  <input
                    id={`addonLabel_${opt.id}`}
                    type="text"
                    value={opt.label}
                    onChange={(e) =>
                      setAddonsDraft((prev) =>
                        prev.map((row) =>
                          row.id === opt.id ? { ...row, label: e.target.value } : row,
                        ),
                      )
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor={`addonPrice_${opt.id}`}>Price (Paise)</label>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <input
                      id={`addonPrice_${opt.id}`}
                      type="text"
                      inputMode="numeric"
                      value={opt.amountPaiseRaw}
                      onChange={(e) =>
                        setAddonsDraft((prev) =>
                          prev.map((row) =>
                            row.id === opt.id ? { ...row, amountPaiseRaw: e.target.value } : row,
                          ),
                        )
                      }
                    />
                    <label className="allergen-toggle" style={{ whiteSpace: 'nowrap' }}>
                      <input
                        type="checkbox"
                        checked={opt.isAvailable}
                        onChange={(e) =>
                          setAddonsDraft((prev) =>
                            prev.map((row) =>
                              row.id === opt.id ? { ...row, isAvailable: e.target.checked } : row,
                            ),
                          )
                        }
                      />
                      <span>On</span>
                    </label>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() =>
                        setAddonsDraft((prev) => prev.filter((row) => row.id !== opt.id))
                      }
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
            <button
              type="button"
              className="btn-ghost"
              disabled={addonsDraft.length >= 15}
              onClick={() =>
                setAddonsDraft((prev) => [
                  ...prev,
                  { id: nextDraftId('a'), label: '', amountPaiseRaw: '2000', isAvailable: true },
                ])
              }
            >
              + Add add-on option
            </button>
          </fieldset>

          <div className="field">
            <label htmlFor="itemImageUrl">Dish Photo URL (https:// public asset only)</label>
            <input
              id="itemImageUrl"
              name="imageUrl"
              type="url"
              placeholder="https://example.com/images/biryani.jpg"
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                setImagePreviewError(false);
              }}
            />
            <span className="field-hint">
              Direct binary dish-photo upload awaits cloud object storage configuration (Phase 17).
              Use a hosted https:// image URL or leave blank.
            </span>
            {imageUrl.trim() && /^https:\/\/\S+$/i.test(imageUrl.trim()) ? (
              imagePreviewError ? (
                <span className="field-error" role="alert">
                  Could not load preview image from this URL.
                </span>
              ) : (
                <img
                  src={imageUrl.trim()}
                  alt="Dish photo preview"
                  onError={() => setImagePreviewError(true)}
                  style={{
                    marginTop: '0.5rem',
                    width: '96px',
                    height: '72px',
                    objectFit: 'cover',
                    borderRadius: '8px',
                    border: '1px solid var(--border, #DDD5CD)',
                  }}
                />
              )
            ) : null}
          </div>

          {formError ? (
            <p className="field-error" role="alert" style={{ marginBottom: '0.75rem' }}>
              {formError}
            </p>
          ) : null}

          <button type="submit" className="btn-primary" disabled={busy || !accessToken}>
            {editingItemId ? 'Save Dish Changes' : 'Publish Audited Menu Item'}
          </button>
        </form>
      </div>

      {catalog && catalog.items.length > 0 ? (
        <div className="table-scroll" style={{ marginTop: '1rem' }}>
          <table className="data-table">
            <caption>Active outlet menu items stored in integer INR paise</caption>
            <thead>
              <tr>
                <th scope="col">Dish</th>
                <th scope="col">Dietary</th>
                <th scope="col">Price</th>
                <th scope="col">Declared Allergens</th>
                <th scope="col">Status &amp; Action</th>
              </tr>
            </thead>
            <tbody>
              {catalog.items.map((item) => (
                <tr key={item.itemId}>
                  <th scope="row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      {item.imageUrl && /^https:\/\/\S+$/i.test(item.imageUrl) ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          style={{
                            width: '40px',
                            height: '40px',
                            objectFit: 'cover',
                            borderRadius: '6px',
                            border: '1px solid var(--border, #DDD5CD)',
                            flexShrink: 0,
                          }}
                        />
                      ) : null}
                      <div>
                        {item.title}
                        <div className="field-hint">
                          {item.variants[0]?.options.length ?? 0} variant(s) ·{' '}
                          {item.addonGroups[0]?.options.length ?? 0} add-on(s)
                        </div>
                      </div>
                    </div>
                  </th>
                  <td>
                    <span
                      className={`dietary-tag ${
                        item.dietaryType === 'PURE_VEG'
                          ? 'dietary-tag-veg'
                          : item.dietaryType === 'EGG'
                            ? 'dietary-tag-egg'
                            : 'dietary-tag-nonveg'
                      }`}
                    >
                      {item.dietaryBadgeLabel}
                    </span>
                  </td>
                  <td>
                    <strong>{item.formattedPriceInr}</strong>
                    <div className="field-hint">{item.pricePaise} paise</div>
                  </td>
                  <td>
                    {item.allergenLabels.length > 0
                      ? item.allergenLabels.join(', ')
                      : 'Confirmed No Major Allergens'}
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <button
                        type="button"
                        className="btn-ghost"
                        disabled={busy}
                        onClick={() => startEditItem(item)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        disabled={busy}
                        onClick={() => void handleToggleAvailability(item)}
                      >
                        {item.isAvailable ? 'Available · Mark Out' : 'Sold Out · Restock'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {audits.length > 0 ? (
        <div className="table-scroll" style={{ marginTop: '1rem' }}>
          <table className="data-table">
            <caption>Append-only menu price, allergen &amp; availability audit trail</caption>
            <thead>
              <tr>
                <th scope="col">Action</th>
                <th scope="col">Actor Role</th>
                <th scope="col">Audit Summary</th>
                <th scope="col">Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {audits.slice(0, 8).map((audit) => (
                <tr key={audit.auditId}>
                  <th scope="row">{audit.action}</th>
                  <td>{audit.actorRole}</td>
                  <td>{audit.reason ?? audit.outcome}</td>
                  <td>{audit.createdAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
