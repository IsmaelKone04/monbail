'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type {
  Account,
  KycDossier,
  OrganisationSummary,
  OrganisationView,
} from '@monbail/domain';
import { useSession } from '@/lib/session';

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
