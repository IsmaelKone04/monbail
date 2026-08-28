'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type {
  Account,
  AffordabilityInput,
  AffordabilityResult,
  Barometre,
  BarometreQuery,
  Conversation,
  ConversationDetail,
  BudgetAssistantInput,
  BudgetAssistantResult,
  EscrowDetail,
  KycDossier,
  Listing,
  ListingModerationRow,
  ListingPage,
  MyListing,
  NotificationFeed,
  OrganisationSummary,
  OrganisationView,
  SaleEscrowDetail,
  SavedSearchView,
  SearchListingsInput,
} from '@monbail/domain';
import { apiGet } from '@/lib/api';
import { useSession } from '@/lib/session';

function queryString(params: Record<string, unknown>): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '' && value !== null) q.set(key, String(value));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}
const searchQueryString = queryString;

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

export function useBudgetAssistant(
  params: Partial<BudgetAssistantInput>,
  enabled: boolean,
): UseQueryResult<BudgetAssistantResult> {
  return useQuery({
    queryKey: ['recherche', 'assistant-budget', params],
    queryFn: () =>
      apiGet<BudgetAssistantResult>(`/recherche/assistant-budget${queryString(params)}`),
    enabled,
  });
}

export function useAffordability(
  params: Partial<AffordabilityInput>,
  enabled: boolean,
): UseQueryResult<AffordabilityResult> {
  return useQuery({
    queryKey: ['recherche', 'soutenabilite', params],
    queryFn: () => apiGet<AffordabilityResult>(`/recherche/soutenabilite${queryString(params)}`),
    enabled,
  });
}

export function useBarometre(params: Partial<BarometreQuery>): UseQueryResult<Barometre> {
  return useQuery({
    queryKey: ['barometre', params],
    queryFn: () => apiGet<Barometre>(`/barometre${queryString(params)}`),
  });
}

export function useSavedSearches(enabled: boolean): UseQueryResult<SavedSearchView[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['recherche', 'sauvegardees'],
    queryFn: () => authFetch<SavedSearchView[]>('/recherche/sauvegardees'),
    enabled,
  });
}

export function useNotifications(): UseQueryResult<NotificationFeed> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => authFetch<NotificationFeed>('/notifications'),
    enabled: status === 'authenticated',
    refetchInterval: 60_000,
  });
}

export function useConversations(): UseQueryResult<Conversation[]> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['chat', 'conversations'],
    queryFn: () => authFetch<Conversation[]>('/chat/conversations'),
    enabled: status === 'authenticated',
    // Le temps réel prend le relais ; ce filet évite les désyncs après reconnexion.
    refetchInterval: 30_000,
  });
}

export function useConversation(id: string): UseQueryResult<ConversationDetail> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['chat', 'conversation', id],
    queryFn: () => authFetch<ConversationDetail>(`/chat/conversations/${id}`),
    enabled: status === 'authenticated' && Boolean(id),
  });
}

export function useMyEscrows(): UseQueryResult<EscrowDetail[]> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['escrow', 'mine'],
    queryFn: () => authFetch<EscrowDetail[]>('/escrow'),
    enabled: status === 'authenticated',
    refetchInterval: 8_000,
  });
}

export function useEscrow(id: string): UseQueryResult<EscrowDetail> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['escrow', 'detail', id],
    queryFn: () => authFetch<EscrowDetail>(`/escrow/${id}`),
    enabled: status === 'authenticated' && Boolean(id),
    refetchInterval: 5_000,
  });
}

export function useMySaleEscrows(): UseQueryResult<SaleEscrowDetail[]> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['sale-escrow', 'mine'],
    queryFn: () => authFetch<SaleEscrowDetail[]>('/sequestre-vente'),
    enabled: status === 'authenticated',
    refetchInterval: 8_000,
  });
}

export function useSaleEscrow(id: string): UseQueryResult<SaleEscrowDetail> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['sale-escrow', 'detail', id],
    queryFn: () => authFetch<SaleEscrowDetail>(`/sequestre-vente/${id}`),
    enabled: status === 'authenticated' && Boolean(id),
    refetchInterval: 5_000,
  });
}

interface LedgerIntegrity {
  equilibre: boolean;
  anomalies: Array<{ escrowId: string | null; saleEscrowId: string | null; ecart: number }>;
}

export function useAdminEscrows(enabled: boolean): UseQueryResult<EscrowDetail[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'escrow', 'list'],
    queryFn: () => authFetch<EscrowDetail[]>('/admin/escrow'),
    enabled,
    refetchInterval: 10_000,
  });
}

export function useAdminSaleEscrows(enabled: boolean): UseQueryResult<SaleEscrowDetail[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'escrow', 'ventes'],
    queryFn: () => authFetch<SaleEscrowDetail[]>('/admin/escrow/ventes'),
    enabled,
    refetchInterval: 10_000,
  });
}

export function useLedgerIntegrity(enabled: boolean): UseQueryResult<LedgerIntegrity> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'escrow', 'integrite'],
    queryFn: () => authFetch<LedgerIntegrity>('/admin/escrow/integrite'),
    enabled,
    refetchInterval: 30_000,
  });
}

export type { LedgerIntegrity };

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
