/**
 * Typed saved-address API client wrappers for the existing Bhojora backend (/api/v1/addresses).
 * Mirrors SavedAddressDto from client/shared/contracts/customer.ts.
 */

import type { BhojoraApiClient } from '@/lib/apiClient';

export type AddressLabel = 'Home' | 'Work' | 'Other';

export interface SavedAddress {
  addressId: string;
  userId: string;
  label: AddressLabel;
  customLabel?: string | null;
  recipientName: string;
  contactPhoneMasked?: string | null;
  streetAddress: string;
  landmark: string;
  locality: string;
  city: string;
  postalCode: string;
  deliveryInstructions?: string | null;
  location: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAddressInput {
  label: AddressLabel;
  customLabel?: string;
  recipientName: string;
  contactPhone?: string;
  streetAddress: string;
  landmark: string;
  locality: string;
  city: string;
  postalCode: string;
  deliveryInstructions?: string;
  location: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };
  isDefault?: boolean;
}

export type UpdateAddressInput = Partial<CreateAddressInput>;

export function createAddressApi(apiClient: BhojoraApiClient) {
  return {
    listAddresses(): Promise<{ addresses: SavedAddress[] }> {
      return apiClient.request<{ addresses: SavedAddress[] }>('/addresses');
    },

    createAddress(input: CreateAddressInput): Promise<{ address: SavedAddress }> {
      return apiClient.request<{ address: SavedAddress }>('/addresses', {
        method: 'POST',
        body: input,
      });
    },

    updateAddress(
      addressId: string,
      input: UpdateAddressInput,
    ): Promise<{ address: SavedAddress }> {
      return apiClient.request<{ address: SavedAddress }>(
        `/addresses/${encodeURIComponent(addressId)}`,
        { method: 'PATCH', body: input },
      );
    },

    setDefaultAddress(addressId: string): Promise<{ address: SavedAddress }> {
      return apiClient.request<{ address: SavedAddress }>(
        `/addresses/${encodeURIComponent(addressId)}/default`,
        { method: 'POST' },
      );
    },

    selectAddress(addressId: string): Promise<{ address: SavedAddress }> {
      return apiClient.request<{ address: SavedAddress }>(
        `/addresses/${encodeURIComponent(addressId)}/select`,
        { method: 'POST' },
      );
    },

    deleteAddress(addressId: string): Promise<{ deleted: boolean; addressId: string }> {
      return apiClient.request<{ deleted: boolean; addressId: string }>(
        `/addresses/${encodeURIComponent(addressId)}`,
        { method: 'DELETE' },
      );
    },
  };
}
