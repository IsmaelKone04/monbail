'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type {
  Account,
  KycDossier,
  Listing,
  ListingModerationRow,
  ListingPage,
  MyListing,
  OrganisationSummary,
  OrganisationView,
  SearchListingsInput,
} from '@monbail/domain';
import { apiGet } from '@/lib/api';
import { useSession } from '@/lib/session';

function searchQueryString(params: Partial<SearchListingsInput>): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '' && value !== null) q.set(key, String(value));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

export function useListingSearch(
  params: Partial<SearchListingsInput>,
): UseQueryResult<ListingPage> {
  return useQuery({
    queryKey: ['listings', 'search', params],
    queryFn: () => apiGet<ListingPage>(`/listings${searchQueryString(params)}`),
  });
}

export function useListing(id: string): UseQueryResult<Listing> {
  return useQuery({
    queryKey: ['listings', 'detail', id],
    queryFn: () => apiGet<Listing>(`/listings/${id}`),
  });
}

export function useMyListings(enabled: boolean): UseQueryResult<MyListing[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['listings', 'mine'],
    queryFn: () => authFetch<MyListing[]>('/listings/mine'),
    enabled,
  });
}

export function useAdminPendingListings(enabled: boolean): UseQueryResult<ListingModerationRow[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'listings', 'pending'],
    queryFn: () => authFetch<ListingModerationRow[]>('/admin/listings/pending'),
    enabled,
  });
}

export function useAccount(): UseQueryResult<Account> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['account'],
    queryFn: () => authFetch<Account>('/users/me'),
    enabled: status === 'authenticated',
  });
}

export function useKycDossier(): UseQueryResult<KycDossier> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['kyc', 'me'],
    queryFn: () => authFetch<KycDossier>('/kyc/me'),
    enabled: status === 'authenticated',
  });
}

export function useMyOrganisation(enabled: boolean): UseQueryResult<OrganisationView | null> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['organisation', 'mine'],
    queryFn: async () => {
      try {
        return await authFetch<OrganisationView>('/organisations/mine');
      } catch {
        return null;
      }
    },
    enabled,
  });
}

interface KycPendingRow {
  userId: string;
  fullName: string;
  phone: string;
  submittedAt: string;
}

export function useKycPending(enabled: boolean): UseQueryResult<KycPendingRow[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'kyc', 'pending'],
    queryFn: () => authFetch<KycPendingRow[]>('/kyc/pending'),
    enabled,
  });
}

export function useOrgPending(enabled: boolean): UseQueryResult<OrganisationSummary[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'org', 'pending'],
    queryFn: () => authFetch<OrganisationSummary[]>('/organisations/pending'),
    enabled,
  });
}

export type { KycPendingRow };
