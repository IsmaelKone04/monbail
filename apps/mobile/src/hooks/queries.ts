import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type {
  Account,
  BudgetAssistantInput,
  BudgetAssistantResult,
  Conversation,
  ConversationDetail,
  EscrowDetail,
  Listing,
  ListingAvailability,
  ListingPage,
  NotificationFeed,
  ReservationDetail,
  ReservationSummary,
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

export function useListingSearch(
  params: Partial<SearchListingsInput>,
): UseQueryResult<ListingPage> {
  return useQuery({
    queryKey: ['listings', 'search', params],
    queryFn: () => apiGet<ListingPage>(`/listings${queryString(params)}`),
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

export function useListing(id: string): UseQueryResult<Listing> {
  return useQuery({
    queryKey: ['listings', 'detail', id],
    queryFn: () => apiGet<Listing>(`/listings/${id}`),
    enabled: Boolean(id),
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

export function useConversations(): UseQueryResult<Conversation[]> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['chat', 'conversations'],
    queryFn: () => authFetch<Conversation[]>('/chat/conversations'),
    enabled: status === 'authenticated',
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

export function useNotifications(): UseQueryResult<NotificationFeed> {
  const { authFetch, status } = useSession();
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => authFetch<NotificationFeed>('/notifications'),
    enabled: status === 'authenticated',
    refetchInterval: 60_000,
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
