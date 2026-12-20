import assert from 'node:assert/strict';
import {
  computeDirectionFromDelta,
  computeWeeklyTrackingState,
  getIranClockParts,
  getNextIranNotificationTime,
  isWithinIranNotificationWindow,
  normalizeSkinComparisonResult,
  SKIN_METRIC_DEFINITIONS,
} from '../src/lib/skinTrackingSchedule.ts';
import {
  decryptPhotoBuffer,
  encryptPhotoBuffer,
  resolvePrivateTrackingPath,
} from '../server/services/photoCrypto.ts';

// 1. Iran timezone window (Asia/Tehran is UTC+03:30 year-round)
// 05:30 UTC === 09:00 Tehran (start of window)
const tehran0900 = new Date('2026-06-10T05:30:00.000Z');
assert.equal(getIranClockParts(tehran0900).hour, 9);
assert.equal(isWithinIranNotificationWindow(tehran0900), true);

// 17:29 UTC === 20:59 Tehran (still inside window)
const tehran2059 = new Date('2026-06-10T17:29:00.000Z');
assert.equal(getIranClockParts(tehran2059).hour, 20);
assert.equal(isWithinIranNotificationWindow(tehran2059), true);

// 17:30 UTC === 21:00 Tehran (outside window -> deferred to next day 09:00 Tehran = 05:30 UTC)
const tehran2100 = new Date('2026-06-10T17:30:00.000Z');
assert.equal(isWithinIranNotificationWindow(tehran2100), false);
const nextFromEvening = getNextIranNotificationTime(tehran2100);
assert.equal(nextFromEvening.toISOString(), '2026-06-11T05:30:00.000Z');

// 02:00 UTC === 05:30 Tehran (early morning -> deferred to same day 09:00 Tehran = 05:30 UTC)
const tehran0530 = new Date('2026-06-10T02:00:00.000Z');
assert.equal(isWithinIranNotificationWindow(tehran0530), false);
const nextFromMorning = getNextIranNotificationTime(tehran0530);
assert.equal(nextFromMorning.toISOString(), '2026-06-10T05:30:00.000Z');

// 2. 7-day notification scheduling after routine start
const routineStart = new Date('2026-06-01T10:00:00.000Z');

// Day 5: not due yet, early check-in flag active if baseline exists
const day5State = computeWeeklyTrackingState({
  routineCreatedAt: routineStart,
  lastCheckInAt: null,
  hasBaseline: true,
  notificationsEnabled: true,
  now: new Date('2026-06-06T10:00:00.000Z'), // 13:30 Tehran
});
assert.equal(day5State.isDue, false);
assert.equal(day5State.showHomeCard, false);
assert.equal(day5State.shouldTrigger7DayNotif, false);
assert.equal(day5State.daysUntilNext, 2);
assert.equal(day5State.isEarlyCheckIn, true);

// Day 7 inside Iran window: 7-day notification + Home card must trigger
const day7State = computeWeeklyTrackingState({
  routineCreatedAt: routineStart,
  lastCheckInAt: null,
  hasBaseline: true,
  notificationsEnabled: true,
  now: new Date('2026-06-08T10:00:00.000Z'), // 13:30 Tehran
});
assert.equal(day7State.isDue, true);
assert.equal(day7State.dueStatus, 'due_7d');
assert.equal(day7State.showHomeCard, true);
assert.equal(day7State.shouldTrigger7DayNotif, true);
assert.equal(day7State.shouldTrigger2DayReminder, false);

// Day 7 outside Iran window (22:00 Tehran = 18:30 UTC): card shows, notification deferred
const day7Night = computeWeeklyTrackingState({
  routineCreatedAt: routineStart,
  lastCheckInAt: null,
  hasBaseline: true,
  notificationsEnabled: true,
  now: new Date('2026-06-08T18:30:00.000Z'),
});
assert.equal(day7Night.showHomeCard, true);
assert.equal(day7Night.shouldTrigger7DayNotif, false);

// Disabled notifications: card still shown, push notification suppressed
const day7Disabled = computeWeeklyTrackingState({
  routineCreatedAt: routineStart,
  lastCheckInAt: null,
  hasBaseline: true,
  notificationsEnabled: false,
  now: new Date('2026-06-08T10:00:00.000Z'),
});
assert.equal(day7Disabled.showHomeCard, true);
assert.equal(day7Disabled.shouldTrigger7DayNotif, false);
assert.equal(day7Disabled.shouldTrigger2DayReminder, false);

// 3. 2-day follow-up reminder: fires once after >= 2 days, never twice, and cancels on upload
const notif7dSentAt = new Date('2026-06-08T10:00:00.000Z');
const day8After7d = computeWeeklyTrackingState({
  routineCreatedAt: routineStart,
  lastCheckInAt: null,
  hasBaseline: true,
  last7DayNotifAt: notif7dSentAt,
  last7DayNotifAnchor: routineStart.toISOString(),
  notificationsEnabled: true,
  now: new Date('2026-06-09T10:00:00.000Z'), // only 1 day after 7d notice
});
assert.equal(day8After7d.shouldTrigger7DayNotif, false);
assert.equal(day8After7d.shouldTrigger2DayReminder, false);

const day9After7d = computeWeeklyTrackingState({
  routineCreatedAt: routineStart,
  lastCheckInAt: null,
  hasBaseline: true,
  last7DayNotifAt: notif7dSentAt,
  last7DayNotifAnchor: routineStart.toISOString(),
  notificationsEnabled: true,
  now: new Date('2026-06-10T10:00:00.000Z'), // exactly 2 days after 7d notice
});
assert.equal(day9After7d.dueStatus, 'overdue_2d');
assert.equal(day9After7d.shouldTrigger2DayReminder, true);

// Once 2-day reminder is sent, it must NOT trigger a second time
const day11AlreadySent2d = computeWeeklyTrackingState({
  routineCreatedAt: routineStart,
  lastCheckInAt: null,
  hasBaseline: true,
  last7DayNotifAt: notif7dSentAt,
  last7DayNotifAnchor: routineStart.toISOString(),
  last2DayReminderAt: new Date('2026-06-10T10:05:00.000Z'),
  last2DayReminderAnchor: routineStart.toISOString(),
  notificationsEnabled: true,
  now: new Date('2026-06-12T10:00:00.000Z'),
});
assert.equal(day11AlreadySent2d.shouldTrigger7DayNotif, false);
assert.equal(day11AlreadySent2d.shouldTrigger2DayReminder, false);

// Photo upload at day 8 cancels pending 2-day reminder and resets 7-day cycle to lastCheckInAt
const photoUploadedAt = new Date('2026-06-09T11:00:00.000Z');
const afterUploadState = computeWeeklyTrackingState({
  routineCreatedAt: routineStart,
  lastCheckInAt: photoUploadedAt,
  hasBaseline: true,
  last7DayNotifAt: notif7dSentAt,
  last7DayNotifAnchor: routineStart.toISOString(),
  notificationsEnabled: true,
  now: new Date('2026-06-11T10:00:00.000Z'),
});
assert.equal(afterUploadState.isDue, false);
assert.equal(afterUploadState.shouldTrigger2DayReminder, false);
assert.equal(afterUploadState.daysElapsed, 1);

// 7 days after latest photo triggers next cycle
const nextCycleDue = computeWeeklyTrackingState({
  routineCreatedAt: routineStart,
  lastCheckInAt: photoUploadedAt,
  hasBaseline: true,
  notificationsEnabled: true,
  now: new Date('2026-06-16T12:00:00.000Z'),
});
assert.equal(nextCycleDue.isDue, true);
assert.equal(nextCycleDue.shouldTrigger7DayNotif, true);

// 4. Metric < 3% unchanged normalization & quality approximation
assert.equal(computeDirectionFromDelta(0), 'unchanged');
assert.equal(computeDirectionFromDelta(2), 'unchanged');
assert.equal(computeDirectionFromDelta(-2), 'unchanged');
assert.equal(computeDirectionFromDelta(3), 'improved');
assert.equal(computeDirectionFromDelta(-3), 'worsened');

const normalized = normalizeSkinComparisonResult({
  overall_score_before: 65,
  overall_score_after: 72,
  overall_change_percent: 7,
  quality_warning: 'نور محیط متفاوت بود',
  metrics: [
    { key: 'acne', score_before: 60, score_after: 62, change_percent: 2, direction: 'improved', note_fa: 'ثبات نسبی' },
    { key: 'redness', score_before: 74, score_after: 65, change_percent: -9, direction: 'worsened', note_fa: 'قرمزی کمی بیشتر شد' },
  ],
});
assert.equal(normalized.metrics.length, SKIN_METRIC_DEFINITIONS.length);
assert.equal(normalized.metrics.find((m) => m.key === 'acne')?.direction, 'unchanged');
assert.equal(normalized.metrics.find((m) => m.key === 'redness')?.direction, 'worsened');
assert.equal(normalized.is_approximate, true);

// 5. AES-256-GCM encryption/decryption roundtrip, tamper rejection & path traversal protection
const sampleBytes = Buffer.from('cafebioty-secret-facial-image-bytes-123456', 'utf8');
const encrypted = encryptPhotoBuffer(sampleBytes);
assert.notEqual(encrypted.toString('utf8'), sampleBytes.toString('utf8'));
const decrypted = decryptPhotoBuffer(encrypted);
assert.deepEqual(decrypted, sampleBytes);

// Flip 1 byte in ciphertext and ensure authTag verification fails
const tampered = Buffer.from(encrypted);
tampered[tampered.length - 1] ^= 0xff;
assert.throws(() => decryptPhotoBuffer(tampered));

// Ensure directory traversal outside PRIVATE_TRACKING_DIR is blocked
assert.throws(() => resolvePrivateTrackingPath('../../etc/passwd'));
assert.ok(resolvePrivateTrackingPath('42/photo.enc').endsWith('/42/photo.enc'));

console.log('skinTracking.test.ts: ALL ASSERTIONS PASSED');
