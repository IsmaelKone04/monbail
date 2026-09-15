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
  HelpArticle,
  HelpArticleListItem,
  KycDossier,
  Listing,
  ListingAvailability,
  ListingModerationRow,
  ListingPage,
  LocationVenteDetail,
  MediationThread,
  ReservationDetail,
  ReservationSummary,
  ModerationDashboard,
  MyListing,
  NotificationFeed,
  OrganisationSummary,
  OrganisationView,
  SaleEscrowDetail,
  SavedSearchView,
  ScoreDetailView,
  SearchListingsInput,
  SuggestionPrixQuery,
  SuggestionPrixResponse,
  SupportTicketListItem,
  SupportTicketView,
  Transparence,
  Tarifs,
  BoostView,
  SalePackView,
  ReceiptListItem,
  ReceiptView,
  ServiceOffre,
  ServiceProviderPublic,
  ServiceProviderView,
  ServiceRequestListItem,
  ServiceRequestView,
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

export function useSuggestionPrix(
  params: Partial<SuggestionPrixQuery>,
  enabled: boolean,
): UseQueryResult<SuggestionPrixResponse> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['barometre', 'prix-suggere', params],
    queryFn: () =>
      authFetch<SuggestionPrixResponse>(`/barometre/prix-suggere${queryString(params)}`),
    enabled,
    staleTime: 5 * 60_000,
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

export function useMyLocationVenteEscrows(): UseQueryResult<LocationVenteDetail[]> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['location-vente-escrow', 'mine'],
    queryFn: () => authFetch<LocationVenteDetail[]>('/sequestre-location-vente'),
    enabled: status === 'authenticated',
    refetchInterval: 8_000,
  });
}

export function useLocationVenteEscrow(id: string): UseQueryResult<LocationVenteDetail> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['location-vente-escrow', 'detail', id],
    queryFn: () => authFetch<LocationVenteDetail>(`/sequestre-location-vente/${id}`),
    enabled: status === 'authenticated' && Boolean(id),
    refetchInterval: 5_000,
  });
}

// ── Réservations courte durée (M15) ──────────────────────────────────────────

export function useListingAvailability(id: string): UseQueryResult<ListingAvailability> {
  return useQuery({
    queryKey: ['reservations', 'availability', id],
    queryFn: () => apiGet<ListingAvailability>(`/reservations/annonces/${id}/disponibilite`),
    enabled: Boolean(id),
  });
}

export function useMyReservations(): UseQueryResult<ReservationSummary[]> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['reservations', 'mine'],
    queryFn: () => authFetch<ReservationSummary[]>('/reservations'),
    enabled: status === 'authenticated',
    refetchInterval: 10_000,
  });
}

export function useReservation(id: string): UseQueryResult<ReservationDetail> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['reservations', 'detail', id],
    queryFn: () => authFetch<ReservationDetail>(`/reservations/${id}`),
    enabled: status === 'authenticated' && Boolean(id),
    refetchInterval: 5_000,
  });
}

interface LedgerIntegrity {
  equilibre: boolean;
  anomalies: Array<{
    escrowId: string | null;
    saleEscrowId: string | null;
    reservationEscrowId?: string | null;
    locationVenteEscrowId?: string | null;
    ecart: number;
  }>;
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

export function useAdminLocationVenteEscrows(enabled: boolean): UseQueryResult<LocationVenteDetail[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'escrow', 'location-vente'],
    queryFn: () => authFetch<LocationVenteDetail[]>('/admin/escrow/location-vente'),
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

export interface AdminPayoutRow {
  id: string;
  purpose: string;
  provider: string;
  status: string;
  amount: number;
  currency: string;
  operator: string | null;
  payerPhone: string | null;
  failureReason: string | null;
  initiatedAt: string;
  escrowId: string | null;
  saleEscrowId: string | null;
  reservationEscrowId: string | null;
  locationVenteEscrowId: string | null;
  tentatives: number;
}

export function useAdminPayouts(enabled: boolean): UseQueryResult<AdminPayoutRow[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'escrow', 'versements'],
    queryFn: () => authFetch<AdminPayoutRow[]>('/admin/escrow/versements'),
    enabled,
    refetchInterval: 10_000,
  });
}

export function useCinetPayBalance(
  enabled: boolean,
): UseQueryResult<
  { configure: false } | { configure: true; amount: number; available: number; currency: string }
> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'escrow', 'solde-cinetpay'],
    queryFn: () =>
      authFetch<
        | { configure: false }
        | { configure: true; amount: number; available: number; currency: string }
      >('/admin/escrow/solde-cinetpay'),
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

// ── Confiance & support (M8) ────────────────────────────────────────────────

export function useHelpArticles(): UseQueryResult<HelpArticleListItem[]> {
  return useQuery({
    queryKey: ['aide', 'liste'],
    queryFn: () => apiGet<HelpArticleListItem[]>('/aide'),
  });
}

export function useHelpArticle(slug: string): UseQueryResult<HelpArticle> {
  return useQuery({
    queryKey: ['aide', slug],
    queryFn: () => apiGet<HelpArticle>(`/aide/${slug}`),
    enabled: Boolean(slug),
  });
}

export function useSupportContact(): UseQueryResult<{
  whatsapp: string;
  telephone: string;
  email: string;
}> {
  return useQuery({
    queryKey: ['support', 'contact'],
    queryFn: () => apiGet<{ whatsapp: string; telephone: string; email: string }>('/support/contact'),
    staleTime: 3_600_000,
  });
}

export function useMyTickets(): UseQueryResult<SupportTicketListItem[]> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['support', 'mine'],
    queryFn: () => authFetch<SupportTicketListItem[]>('/support/tickets'),
    enabled: status === 'authenticated',
  });
}

export function useTicket(id: string): UseQueryResult<SupportTicketView> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['support', 'ticket', id],
    queryFn: () => authFetch<SupportTicketView>(`/support/tickets/${id}`),
    enabled: status === 'authenticated' && Boolean(id),
  });
}

export function useAdminTickets(enabled: boolean, statusFilter?: string): UseQueryResult<SupportTicketListItem[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'support', statusFilter ?? 'tous'],
    queryFn: () =>
      authFetch<SupportTicketListItem[]>(
        `/admin/support${statusFilter ? `?status=${statusFilter}` : ''}`,
      ),
    enabled,
    refetchInterval: 30_000,
  });
}

export function useAdminTicket(id: string, enabled: boolean): UseQueryResult<SupportTicketView> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'support', 'ticket', id],
    queryFn: () => authFetch<SupportTicketView>(`/admin/support/${id}`),
    enabled: enabled && Boolean(id),
  });
}

export function useMyScore(): UseQueryResult<ScoreDetailView> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['score', 'mine'],
    queryFn: () => authFetch<ScoreDetailView>('/compte/score'),
    enabled: status === 'authenticated',
  });
}

export function useTransparence(): UseQueryResult<Transparence> {
  return useQuery({
    queryKey: ['transparence'],
    queryFn: () => apiGet<Transparence>('/transparence'),
    staleTime: 300_000,
  });
}

export function useModerationDashboard(enabled: boolean): UseQueryResult<ModerationDashboard> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => authFetch<ModerationDashboard>('/admin/tableau-de-bord'),
    enabled,
    refetchInterval: 30_000,
  });
}

// ── Monétisation (M9) ──────────────────────────────────────────────────────

export function useTarifs(): UseQueryResult<Tarifs> {
  return useQuery({
    queryKey: ['tarifs'],
    queryFn: () => apiGet<Tarifs>('/tarifs'),
    staleTime: 300_000,
  });
}

export function useMyBoosts(): UseQueryResult<BoostView[]> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['boosts', 'mine'],
    queryFn: () => authFetch<BoostView[]>('/compte/boosts'),
    enabled: status === 'authenticated',
    refetchInterval: 10_000,
  });
}

export function useSalePack(listingId: string): UseQueryResult<SalePackView | null> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['pack-vente', listingId],
    queryFn: () => authFetch<SalePackView | null>(`/listings/${listingId}/pack-vente`),
    enabled: status === 'authenticated' && Boolean(listingId),
    refetchInterval: 15_000,
  });
}

export function useMyReceipts(): UseQueryResult<ReceiptListItem[]> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['recus', 'mine'],
    queryFn: () => authFetch<ReceiptListItem[]>('/compte/recus'),
    enabled: status === 'authenticated',
  });
}

export function useReceipt(id: string): UseQueryResult<ReceiptView> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['recus', id],
    queryFn: () => authFetch<ReceiptView>(`/compte/recus/${id}`),
    enabled: status === 'authenticated' && Boolean(id),
  });
}

export function useAdminReceipts(enabled: boolean): UseQueryResult<ReceiptListItem[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'recus'],
    queryFn: () => authFetch<ReceiptListItem[]>('/admin/recus'),
    enabled,
  });
}

export function useAdminPacks(enabled: boolean, statusFilter?: string): UseQueryResult<SalePackView[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'pack-vente', statusFilter ?? 'tous'],
    queryFn: () =>
      authFetch<SalePackView[]>(`/admin/pack-vente${statusFilter ? `?status=${statusFilter}` : ''}`),
    enabled,
    refetchInterval: 30_000,
  });
}

// ── Place de marché de services (M11) ──────────────────────────────────────

export function useServiceOffres(): UseQueryResult<ServiceOffre[]> {
  return useQuery({
    queryKey: ['services', 'offres'],
    queryFn: () => apiGet<ServiceOffre[]>('/services/offres'),
    staleTime: 3_600_000,
  });
}

export function useServiceProviders(type?: string): UseQueryResult<ServiceProviderPublic[]> {
  return useQuery({
    queryKey: ['services', 'prestataires', type ?? 'tous'],
    queryFn: () =>
      apiGet<ServiceProviderPublic[]>(`/services/prestataires${type ? `?type=${type}` : ''}`),
    staleTime: 300_000,
  });
}

export function useMyServiceRequests(): UseQueryResult<ServiceRequestListItem[]> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['services', 'mine'],
    queryFn: () => authFetch<ServiceRequestListItem[]>('/services/demandes'),
    enabled: status === 'authenticated',
    refetchInterval: 30_000,
  });
}

export function useServiceRequest(id: string): UseQueryResult<ServiceRequestView> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['services', 'demande', id],
    queryFn: () => authFetch<ServiceRequestView>(`/services/demandes/${id}`),
    enabled: status === 'authenticated' && Boolean(id),
    refetchInterval: 20_000,
  });
}

export function useAdminServiceRequests(
  enabled: boolean,
  statusFilter?: string,
  typeFilter?: string,
): UseQueryResult<ServiceRequestListItem[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'services', 'demandes', statusFilter ?? 'tous', typeFilter ?? 'tous'],
    queryFn: () =>
      authFetch<ServiceRequestListItem[]>(
        `/admin/services/demandes${searchQueryString({ status: statusFilter, type: typeFilter })}`,
      ),
    enabled,
    refetchInterval: 30_000,
  });
}

export function useAdminServiceRequest(
  id: string,
  enabled: boolean,
): UseQueryResult<ServiceRequestView> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'services', 'demande', id],
    queryFn: () => authFetch<ServiceRequestView>(`/admin/services/demandes/${id}`),
    enabled: enabled && Boolean(id),
  });
}

export function useAdminServiceProviders(enabled: boolean): UseQueryResult<ServiceProviderView[]> {
  const { authFetch } = useSession();
  return useQuery({
    queryKey: ['admin', 'services', 'prestataires'],
    queryFn: () => authFetch<ServiceProviderView[]>('/admin/services/prestataires'),
    enabled,
  });
}

export function useMediation(
  escrowId: string,
  admin = false,
  basePath = '/escrow',
): UseQueryResult<MediationThread> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['mediation', admin ? 'admin' : 'partie', escrowId],
    queryFn: () =>
      authFetch<MediationThread>(
        admin ? `/admin/escrow/litiges/${escrowId}/mediation` : `${basePath}/${escrowId}/mediation`,
      ),
    enabled: status === 'authenticated' && Boolean(escrowId),
    refetchInterval: 15_000,
  });
}
