import { onCall } from 'firebase-functions/v2/https';
import { requireTeacher } from '../shared/auth';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { failCallable } from '../shared/callable';
import { dailyLimitFor, usageSummary } from '../shared/usage';
import type { UsageSummaryResponse } from '../../../shared/contracts/case';

export const fcdUsageSummary = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<UsageSummaryResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const summary = await usageSummary(profile.uid, profile.classroomId);
      logEvent({
        fn: 'fcdUsageSummary',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
      });
      return {
        ...summary,
        dailyLimit: dailyLimitFor('teacher'),
      };
    } catch (error) {
      failCallable(error, { fn: 'fcdUsageSummary', requestId, uid, startedAt });
    }
  },
);
