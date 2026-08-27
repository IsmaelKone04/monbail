import { NextResponse } from 'next/server';
import { API_INTERNAL_URL } from '@/lib/api';

/** Sonde de disponibilité du conteneur web (utilisée par le healthcheck Docker). */
export async function GET() {
  let apiReachable = false;
  try {
    const res = await fetch(`${API_INTERNAL_URL}/health/live`, { cache: 'no-store' });
    apiReachable = res.ok;
  } catch {
    apiReachable = false;
  }
  return NextResponse.json({ status: 'ok', apiReachable });
}
