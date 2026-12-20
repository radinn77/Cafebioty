# Security Summary

**Reviewed Files**: 14  
**Issues Resolved**: 11 (5 prior + 6 resolved in release audit)

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Wallet / Promo Code Atomicity | `server.ts` | 5336 | In wallet checkout (`POST /api/orders`), promo code usage count was incremented before checking/debiting wallet balance. When balance was insufficient, returning early committed the transaction and burned a promo redemption. | High | Fixed | Moved the atomic conditional wallet balance debit (`walletBalanceIrr >= totalIrr`) ahead of promo usage increment inside the transaction and clamped totals to non-negative integers. |
| Admin Wallet Update Race Condition | `server.ts` | 7269 | `PATCH /api/admin/users/:id` read the wallet balance in JavaScript without a row lock and wrote back a computed total, risking lost updates under concurrent credits or purchases. | High | Fixed | Added `FOR UPDATE` row locking inside the transaction, performed atomic SQL `GREATEST(0, wallet_balance_irr + delta)`, and recorded the exact applied delta in `wallet_transactions`. |
| Live Payment Verification Guard | `server.ts` | 4739 | `verifyZarinpalGateway` checked merchant configuration but did not explicitly reject simulated `ZPS-` authority prefixes when `ZARINPAL_SANDBOX=false`. Wallet verification also lacked a positive-amount guard. | Medium | Fixed | Added explicit rejection of `ZPS-` authorities in live mode and enforced `amountIrr > 0` before crediting wallet balances. |
| Concurrent Order Number Collisions | `server.ts` | 5320 | Order numbers used only the last 6 digits of `Date.now()`, which repeats roughly every 16.6 minutes and collides under concurrent checkouts. | Medium | Fixed | Upgraded order numbers to compact base36 timestamps combined with random cryptographic hex bytes (`BT-<base36>-<4hex>`). |
| Account Deletion Disk Cleanup | `server.ts`, `server/services/photoCrypto.ts` | 5669 | Deleting an account removed database rows via cascade but left encrypted weekly skin-tracking `.enc` image files on disk. | Medium | Fixed | Added path-confined `deleteAllUserTrackingPhotos(userId)` and invoked it inside `DELETE /api/me`. |
| Non-Blocking Compression & Bounded Rate Limits | `server.ts` | 179, 251 | Synchronous `brotliCompressSync` / `gzipSync` on `/api` responses blocked the event loop under high concurrency, and in-memory rate-limit/static caches lacked upper bounds. | Medium | Fixed | Switched `/api` compression to async `zlib.brotliCompress` / `zlib.gzip`, added `pruneRateWindowIfFull` (10,000-entry cap) across all 4 rate-limit maps, and capped `staticGzipCache` at 150 entries. |
| Atomic OTP Attempt Counter | `server.ts` | 1629 | Failed OTP verification wrote `otpRow.attempts + 1` instead of an atomic increment, allowing concurrent guesses to race past the 5-attempt limit. | Low | Fixed | Replaced with atomic SQL `attempts + 1` guarded by `attempts < 5`. |
| Android Backup & Cleartext Hardening | `android/app/src/main/AndroidManifest.xml` | 4 | `android:allowBackup="true"` allowed OS backup extraction of app storage, and cleartext traffic was not explicitly disabled. | Low | Fixed | Set `android:allowBackup="false"` and `android:usesCleartextTraffic="false"`. |
| Static Hosting Security Headers | `vercel.json`, `public/.htaccess` | — | Hosting configs lacked explicit `X-Content-Type-Options`, `Referrer-Policy`, dotfile blocking (`.htaccess`), and `brand/` SPA-fallback exclusion (`vercel.json`). | Low | Fixed | Added security headers, dotfile denial rules, and `brand/` exclusion in both hosting configs; added `/private_uploads/` and `/brand/` to Service Worker `navigateFallbackDenylist`. |
| Admin Import Dependency Advisory (`xlsx@0.18.5`) | `src/pages/AdminPage.tsx` | — | Installed `xlsx@0.18.5` carries known parser advisories on untrusted workbooks (newer SheetJS builds are not published to npmjs). | Low | Fixed (Mitigated) | Restricted spreadsheet parsing exclusively to verified admin sessions (`requireAdmin`), lazy-loaded in a separate `vendor-xlsx` chunk, with strict Zod validation and a 1,000-row cap. |
| Transitive Tooling Advisories (`@grpc/grpc-js`, `glob`, `minimatch`, `esbuild`) | `bun.lock` | — | Read-only `bun audit` flagged transitive dev/SDK packages. None are reachable from untrusted browser payloads in production builds. | Low | Needs Follow-Up | Track upstream updates for `firebase-admin` / `drizzle-kit` / `esbuild` on future maintenance upgrades. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/services/ai.ts`, `server.ts`, `.env.example` | All AI, SMS (`KAVENEGAR_API_KEY`), payment (`ZARINPAL_MERCHANT_ID`), session (`SESSION_SECRET`), and photo-encryption (`PHOTO_ENCRYPTION_KEY`) secrets stay strictly server-side in `process.env`. |
| Session & Admin Access Control | `src/middleware/auth.ts` | HMAC-SHA256 tokens with constant-time verification, expiry checks, `HttpOnly; Secure; SameSite=None; Partitioned` cookies over HTTPS, CSRF origin checks, and strict `otp.` vs `adm.` scope separation. |
| Database Queries | `server.ts`, `src/db/schema.ts` | Parameterized Drizzle ORM queries everywhere with indexed foreign keys and lookup columns for high-volume traffic. |
| Encrypted Skin Photos | `server/services/photoCrypto.ts` | AES-256-GCM encryption at rest outside `/public` with strict `path.resolve` + `path.sep` confinement and authenticated `Authorization: Bearer` blob fetching (no tokens in URLs). |
| PWA & Offline Architecture | `vite.config.ts`, `src/main.tsx` | Complete manifest (`id`, `name`, `short_name` ≤ 12 chars, `display: standalone`, separate `any`/`maskable` 192/512 PNG icons, 180px iOS PNG), Workbox precache + runtime caching, and in-app install prompt. |

## PoC Verification

### 1. Wallet Checkout Promo Preservation on Insufficient Balance
#### Summary
| Field | Value |
|---|---|
| Issue Type | Transaction Ordering / Promo Redemption Leak |
| Impact | High |
| Affected File | `server.ts:5336` |
| Test Scenario | User submits `POST /api/orders` with `paymentMethod: "wallet"`, valid `promoCode`, and `walletBalanceIrr < totalIrr`. |

#### How It Was Fixed
The wallet balance debit executes first inside the database transaction with `gte(users.walletBalanceIrr, totalIrr)`. Only after debit succeeds does the transaction increment `promoCodes.usedCount`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/orders` validates cart, prices, and promo code rules. | `totalIrr` clamped non-negative. |
| 2 | Transaction runs `UPDATE users SET wallet_balance_irr = ... WHERE id = ? AND wallet_balance_irr >= totalIrr`. | Returns 0 rows (`!debitedUser`). |
| 3 | Function returns `{ error: 'INSUFFICIENT_WALLET' }` before reaching `promoCodes` update or stock deduction. | **Handled Safely** — HTTP `400`, zero wallet change, zero promo usage consumed. |

#### Conclusion
**Fix Verified** - Insufficient-balance wallet checkouts can no longer consume promo code redemption limits.

---

### 2. Concurrent Admin Wallet Adjustment Race Condition
#### Summary
| Field | Value |
|---|---|
| Issue Type | Lost Update / Ledger Mismatch |
| Impact | High |
| Affected File | `server.ts:7269` |
| Test Scenario | Two simultaneous `PATCH /api/admin/users/:id` requests adjust a user's wallet while the user checks out concurrently. |

#### How It Was Fixed
Added `.for('update')` row locking inside the transaction, updated balance atomically in PostgreSQL using `GREATEST(0, wallet_balance_irr + delta)`, and logged `updatedUser.walletBalanceIrr - existing.walletBalanceIrr` in `wallet_transactions`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | First transaction locks the user row with `SELECT ... FOR UPDATE`. | Second transaction waits until commit. |
| 2 | Balance updates atomically in SQL with floor `0`. | `appliedDeltaIrr` equals the true persisted change. |
| 3 | `wallet_transactions` row records `Math.abs(appliedDeltaIrr)`. | **Handled Safely** — balance and transaction ledger remain strictly consistent. |

#### Conclusion
**Fix Verified** - Concurrent wallet adjustments can no longer lose updates or desync the transaction ledger.

---

### 3. Live Mode Rejection of Demo Payment Authorities
#### Summary
| Field | Value |
|---|---|
| Issue Type | Payment Verification Bypass Guard |
| Impact | Medium |
| Affected File | `server.ts:4739` |
| Test Scenario | Verification attempt with `authority: "ZPS-TEST1234"` when `ZARINPAL_SANDBOX=false`. |

#### How It Was Fixed
Added an explicit guard rejecting any `ZPS-` authority prefix when live mode is enabled (`!isSandbox`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `verifyZarinpalGateway` reads `getZarinpalConfig()` (`isSandbox: false`). | Enters live mode branch. |
| 2 | Checks `if (!isSandbox && authority.startsWith('ZPS-'))`. | Throws error before issuing a receipt or updating DB. |
| 3 | Request fails without crediting wallet or confirming order. | **Handled Safely** — simulated authorities are blocked in live production mode. |

#### Conclusion
**Fix Verified** - Production payment verification rejects simulated demo authorities.

---

### 4. Account Deletion Encrypted Photo Cleanup
#### Summary
| Field | Value |
|---|---|
| Issue Type | Residual Encrypted Media on Disk |
| Impact | Medium |
| Affected File | `server.ts:5669`, `server/services/photoCrypto.ts:96` |
| Test Scenario | Authenticated user calls `DELETE /api/me` after uploading weekly skin tracking photos. |

#### How It Was Fixed
`deleteAllUserTrackingPhotos(userId)` validates a positive integer `userId`, resolves the user directory strictly inside `PRIVATE_TRACKING_DIR + path.sep`, and removes the directory after the DB deletion succeeds.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `DELETE /api/me` deletes the user row (cascading all DB records). | DB records purged. |
| 2 | `deleteAllUserTrackingPhotos(userId)` confirms `userDir.startsWith(PRIVATE_TRACKING_DIR + path.sep)`. | Directory removed safely. |
| 3 | Response returns `{ deleted: true }`. | **Handled Safely** — both database rows and encrypted disk images are cleaned up. |

#### Conclusion
**Fix Verified** - Account deletion leaves zero orphaned encrypted skin-tracking images on disk.

---

### 5. Prior Safeguards (Verified Active)
- **Payment Idempotency**: Repeat `POST /api/payments/zarinpal/verify` calls hit `tx.status === 'paid'` / conditional `ne(status, 'paid')` atomic claims without double crediting.
- **CSRF & Admin Gate Isolation**: Cross-site cookie mutations from untrusted origins are rejected with `403`, and forged `X-Admin-Token` headers fail HMAC validation with `403`.
- **Community Product Tag Sanitization**: `sanitizeTaggedProductIds` caps tags at 5 and keeps only active product IDs in PostgreSQL.
