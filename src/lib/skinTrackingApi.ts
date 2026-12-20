import { auth } from './firebase';
import { getOtpSessionToken, resolveApiUrl } from './api';
import type {
  ComputedTrackingSchedule,
  RoutineSnapshotItem,
  SkinMetricItem,
} from './skinTrackingSchedule';

export interface SkinProgressCheckinRow {
  id: number;
  sequenceNumber: number;
  isBaseline: boolean;
  comparedAgainstFirstId: number | null;
  comparedAgainstPrevId: number | null;
  imageMimeType: string;
  overallScoreBefore: number | null;
  overallScoreAfter: number;
  overallChangePercent: number;
  metrics: SkinMetricItem[];
  summaryFa: string;
  routineSuggestionFa: string;
  qualityWarning: string | null;
  isApproximate: boolean;
  earlyCheckinWarning: boolean;
  routineSnapshot: RoutineSnapshotItem[];
  source: 'home' | 'chat' | 'changes';
  createdAt: string;
  photoEndpoint: string;
}

export interface SkinTrackingStatusResponse {
  schedule: ComputedTrackingSchedule;
  privacyConsentAccepted: boolean;
  privacyConsentAt: string | null;
  activeRoutine: {
    id: number;
    titleEn: string;
    titleFa: string;
    createdAt: string;
  } | null;
  hasBaseline: boolean;
  baselineId: number | null;
  latestId: number | null;
  checkins: SkinProgressCheckinRow[];
}

export interface SkinCheckinSubmitResponse {
  checkin: SkinProgressCheckinRow;
  status: SkinTrackingStatusResponse;
  chatMessagesInserted: boolean;
}

/**
 * Fetches an encrypted tracking photo via authenticated Authorization header
 * (never placing tokens in URL query params) and returns an ObjectURL.
 */
export async function fetchDecryptedTrackingPhotoUrl(photoEndpoint: string): Promise<string> {
  const headers = new Headers();
  const currentUser = auth.currentUser;
  if (currentUser) {
    const token = await currentUser.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  } else {
    const otpToken = getOtpSessionToken();
    if (otpToken) {
      headers.set('Authorization', `Bearer ${otpToken}`);
    }
  }

  const res = await fetch(resolveApiUrl(photoEndpoint), {
    credentials: 'include',
    headers,
  });
  if (!res.ok) {
    throw new Error('Failed to load encrypted photo');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
