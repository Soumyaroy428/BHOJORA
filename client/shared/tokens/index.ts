/**
 * BHOJORA Design System — Unified Token Architecture (Gangasagar Marketplace)
 * Visual Source of Truth: /DESIGN.md
 */

import colors from './colors.json';
import typography from './typography.json';
import spacing from './spacing.json';

export const BhojoraColors = colors;
export const BhojoraTypography = typography;
export const BhojoraSpacing = spacing;

export type MarketplaceStatusKey =
  'open' | 'inProgress' | 'actionRequired' | 'suspended' | 'expired' | 'inactive';

export interface MarketplaceStatusBadgeConfig {
  label: string;
  background: string;
  border: string;
  text: string;
  icon: string;
  isActive: boolean;
}

export const MARKETPLACE_STATUS_REGISTRY: Record<
  MarketplaceStatusKey,
  MarketplaceStatusBadgeConfig
> = {
  open: {
    label: 'Open / Completed',
    background: colors.status.open.background,
    border: colors.status.open.border,
    text: colors.status.open.text,
    icon: colors.status.open.icon,
    isActive: true,
  },
  inProgress: {
    label: 'In Progress',
    background: colors.status.inProgress.background,
    border: colors.status.inProgress.border,
    text: colors.status.inProgress.text,
    icon: colors.status.inProgress.icon,
    isActive: true,
  },
  actionRequired: {
    label: 'Action Required',
    background: colors.status.actionRequired.background,
    border: colors.status.actionRequired.border,
    text: colors.status.actionRequired.text,
    icon: colors.status.actionRequired.icon,
    isActive: false,
  },
  suspended: {
    label: 'Suspended / Cancelled',
    background: colors.status.suspended.background,
    border: colors.status.suspended.border,
    text: colors.status.suspended.text,
    icon: colors.status.suspended.icon,
    isActive: false,
  },
  expired: {
    label: 'Expired / Renewal Due',
    background: colors.status.expired.background,
    border: colors.status.expired.border,
    text: colors.status.expired.text,
    icon: colors.status.expired.icon,
    isActive: false,
  },
  inactive: {
    label: 'Offline / Inactive',
    background: colors.status.inactive.background,
    border: colors.status.inactive.border,
    text: colors.status.inactive.text,
    icon: colors.status.inactive.icon,
    isActive: false,
  },
};

export const DIETARY_CONFIG = {
  PURE_VEG: {
    label: 'Pure Veg',
    border: colors.dietary.pureVeg.border,
    fill: colors.dietary.pureVeg.fill,
    shape: 'square-circle',
  },
  NON_VEG: {
    label: 'Non-Veg',
    border: colors.dietary.nonVeg.border,
    fill: colors.dietary.nonVeg.fill,
    shape: 'square-triangle',
  },
  EGG: {
    label: 'Contains Egg',
    border: colors.dietary.egg.border,
    fill: colors.dietary.egg.fill,
    shape: 'square-circle-yellow',
  },
} as const;

export default {
  colors: BhojoraColors,
  typography: BhojoraTypography,
  spacing: BhojoraSpacing,
  marketplaceStatuses: MARKETPLACE_STATUS_REGISTRY,
  dietary: DIETARY_CONFIG,
};
