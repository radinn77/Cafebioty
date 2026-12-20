import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type {
  StorefrontFilterConfig,
  StorefrontHighlightItem,
} from '../lib/storefrontDefaults.ts';
import type { UserAvatarSettings } from '../lib/avatar.ts';
import type { RoutineSnapshotItem, SkinMetricItem } from '../lib/skinTrackingSchedule.ts';
export type { UserAvatarSettings, SkinMetricItem, RoutineSnapshotItem };

export interface ScientificReference {
  source: string;
  title: string;
  year: number;
  url?: string;
}

export interface ProductActiveIngredient {
  name: string;
  concentration: string;
  slug: string;
}

export interface ProductVariant {
  label: string;
  sizeMl: number;
  priceUsd: number;
  priceIrr: number;
  stock: number;
}

export interface VisualObservation {
  feature: string;
  confidence: 'high' | 'moderate' | 'low';
  noteEn: string;
  noteFa: string;
}

export interface WeeklyScheduleItem {
  day: string;
  focusEn: string;
  focusFa: string;
  specialActionEn?: string;
  specialActionFa?: string;
  isRestDay: boolean;
}

export interface OrderItemRecord {
  productId: number;
  nameEn: string;
  nameFa: string;
  variantLabel: string;
  quantity: number;
  unitPriceUsd: number;
  unitPriceIrr: number;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  phone: text('phone'),
  displayName: text('display_name'),
  avatarUrl: text('avatar_url'),
  avatarSettings: jsonb('avatar_settings').$type<UserAvatarSettings>(),
  role: text('role').default('user').notNull(),
  walletBalanceUsd: integer('wallet_balance_usd').default(0).notNull(),
  walletBalanceIrr: integer('wallet_balance_irr').default(0).notNull(),
  preferredLanguage: text('preferred_language').default('en').notNull(),
  preferredCurrency: text('preferred_currency').default('USD').notNull(),
  theme: text('theme').default('system').notNull(),
  privacyRetentionDays: integer('privacy_retention_days').default(30).notNull(),
  consentAccepted: boolean('consent_accepted').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const otpCodes = pgTable(
  'otp_codes',
  {
    id: serial('id').primaryKey(),
    phone: text('phone').notNull(),
    codeHash: text('code_hash').notNull(),
    salt: text('salt').notNull(),
    attempts: integer('attempts').default(0).notNull(),
    consumed: boolean('consumed').default(false).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_otp_phone_created').on(table.phone, table.createdAt),
    index('idx_otp_expires').on(table.expiresAt),
  ]
);

export const savedAddresses = pgTable(
  'saved_addresses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    label: text('label').default('Home').notNull(),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull(),
    address: text('address').notNull(),
    city: text('city').notNull(),
    postalCode: text('postal_code').notNull(),
    isDefault: boolean('is_default').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_saved_addresses_user').on(table.userId)]
);

export const walletTransactions = pgTable(
  'wallet_transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(),
    amountUsd: integer('amount_usd').default(0).notNull(),
    amountIrr: integer('amount_irr').default(0).notNull(),
    method: text('method').default('zarinpal').notNull(),
    status: text('status').default('pending').notNull(),
    authority: text('authority'),
    refId: text('ref_id'),
    descriptionEn: text('description_en').notNull(),
    descriptionFa: text('description_fa').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_wallet_tx_user_created').on(table.userId, table.createdAt),
    index('idx_wallet_tx_authority').on(table.authority),
  ]
);

export const skinProfiles = pgTable('skin_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  skinType: text('skin_type').default('combination').notNull(),
  oilyAreas: jsonb('oily_areas').$type<string[]>().default([]).notNull(),
  dryAreas: jsonb('dry_areas').$type<string[]>().default([]).notNull(),
  sensitivityLevel: text('sensitivity_level').default('moderate').notNull(),
  concerns: jsonb('concerns').$type<string[]>().default([]).notNull(),
  currentProducts: text('current_products').default('').notNull(),
  productReactions: text('product_reactions').default('').notNull(),
  allergies: jsonb('allergies').$type<string[]>().default([]).notNull(),
  sunscreenHabit: text('sunscreen_habit').default('sometimes').notNull(),
  goals: jsonb('goals').$type<string[]>().default([]).notNull(),
  isPregnant: boolean('is_pregnant').default(false).notNull(),
  isBreastfeeding: boolean('is_breastfeeding').default(false).notNull(),
  activeMedications: text('active_medications').default('').notNull(),
  budgetMin: integer('budget_min').default(30).notNull(),
  budgetPreferred: integer('budget_preferred').default(95).notNull(),
  budgetMax: integer('budget_max').default(180).notNull(),
  routineTier: text('routine_tier').default('balanced').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const scientificIngredients = pgTable('scientific_ingredients', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameFa: text('name_fa').notNull(),
  category: text('category').notNull(),
  evidenceLevel: text('evidence_level').notNull(),
  knownConcentrations: text('known_concentrations').notNull(),
  suitableConcerns: jsonb('suitable_concerns').$type<string[]>().notNull(),
  contraindications: jsonb('contraindications').$type<string[]>().notNull(),
  interactions: jsonb('interactions').$type<string[]>().notNull(),
  safetyNotesEn: text('safety_notes_en').notNull(),
  safetyNotesFa: text('safety_notes_fa').notNull(),
  pregnancySafe: boolean('pregnancy_safe').default(true).notNull(),
  references: jsonb('references').$type<ScientificReference[]>().notNull(),
  lastVerifiedDate: text('last_verified_date').notNull(),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    sku: text('sku').notNull().unique(),
    nameEn: text('name_en').notNull(),
    nameFa: text('name_fa').notNull(),
    shortDescEn: text('short_desc_en').default('').notNull(),
    shortDescFa: text('short_desc_fa').default('').notNull(),
    longDescEn: text('long_desc_en').default('').notNull(),
    longDescFa: text('long_desc_fa').default('').notNull(),
    originCountry: text('origin_country').default('KR').notNull(),
    brand: text('brand').notNull(),
    category: text('category').notNull(),
    imageUrl: text('image_url').notNull(),
    fullIngredients: jsonb('full_ingredients').$type<string[]>().notNull(),
    activeIngredients: jsonb('active_ingredients').$type<ProductActiveIngredient[]>().notNull(),
    skinSuitability: jsonb('skin_suitability').$type<string[]>().notNull(),
    intendedConcerns: jsonb('intended_concerns').$type<string[]>().notNull(),
    applicationMethodEn: text('application_method_en').notNull(),
    applicationMethodFa: text('application_method_fa').notNull(),
    quantityEn: text('quantity_en').notNull(),
    quantityFa: text('quantity_fa').notNull(),
    frequency: text('frequency').notNull(),
    waitingSeconds: integer('waiting_seconds').default(0).notNull(),
    warningsEn: text('warnings_en').notNull(),
    warningsFa: text('warnings_fa').notNull(),
    contraindicatedFlags: jsonb('contraindicated_flags').$type<string[]>().default([]).notNull(),
    priceUsd: integer('price_usd').notNull(),
    priceIrr: integer('price_irr').notNull(),
    discountPercent: integer('discount_percent').default(0).notNull(),
    variants: jsonb('variants').$type<ProductVariant[]>().notNull(),
    stock: integer('stock').default(25).notNull(),
    isAvailable: boolean('is_available').default(true).notNull(),
    status: text('status').default('active').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_products_status_category').on(table.status, table.category)]
);

export const assessments = pgTable(
  'assessments',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(),
    hasImages: boolean('has_images').default(false).notNull(),
    imageQualitySummary: jsonb('image_quality_summary').$type<{
      lighting: string;
      sharpness: string;
      framing: string;
      warningsEn: string[];
      warningsFa: string[];
    }>(),
    visualObservations: jsonb('visual_observations').$type<VisualObservation[]>().default([]).notNull(),
    limitationsEn: text('limitations_en').notNull(),
    limitationsFa: text('limitations_fa').notNull(),
    aiSummaryEn: text('ai_summary_en').notNull(),
    aiSummaryFa: text('ai_summary_fa').notNull(),
    questionnaireSnapshot: jsonb('questionnaire_snapshot').$type<Record<string, unknown>>(),
    redFlagsDetected: jsonb('red_flags_detected').$type<string[]>().default([]).notNull(),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_assessments_user_created').on(table.userId, table.createdAt),
    index('idx_assessments_expires').on(table.expiresAt),
  ]
);

export const routines = pgTable(
  'routines',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    assessmentId: integer('assessment_id').references(() => assessments.id),
    titleEn: text('title_en').notNull(),
    titleFa: text('title_fa').notNull(),
    tier: text('tier').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    safetyNotesEn: text('safety_notes_en').notNull(),
    safetyNotesFa: text('safety_notes_fa').notNull(),
    weeklySchedule: jsonb('weekly_schedule').$type<WeeklyScheduleItem[]>().notNull(),
    ownedProductIds: jsonb('owned_product_ids').$type<number[]>().default([]).notNull(),
    packAcknowledged: boolean('pack_acknowledged').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_routines_user_active').on(table.userId, table.isActive)]
);

export const routineSteps = pgTable(
  'routine_steps',
  {
    id: serial('id').primaryKey(),
    routineId: integer('routine_id')
      .references(() => routines.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id)
      .notNull(),
    period: text('period').notNull(),
    stepOrder: integer('step_order').notNull(),
    scheduledTime: text('scheduled_time').notNull(),
    frequency: text('frequency').notNull(),
    waitingSeconds: integer('waiting_seconds').default(0).notNull(),
    whySelectedEn: text('why_selected_en').notNull(),
    whySelectedFa: text('why_selected_fa').notNull(),
    howToUseEn: text('how_to_use_en').notNull(),
    howToUseFa: text('how_to_use_fa').notNull(),
    precautionsEn: text('precautions_en').notNull(),
    precautionsFa: text('precautions_fa').notNull(),
  },
  (table) => [index('idx_routine_steps_routine').on(table.routineId)]
);

export const routineLogs = pgTable(
  'routine_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    routineStepId: integer('routine_step_id')
      .references(() => routineSteps.id, { onDelete: 'cascade' })
      .notNull(),
    logDate: text('log_date').notNull(),
    status: text('status').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_routine_logs_user_date').on(table.userId, table.logDate),
    index('idx_routine_logs_step').on(table.routineStepId),
  ]
);

export const reminders = pgTable(
  'reminders',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    category: text('category').notNull(),
    titleEn: text('title_en').notNull(),
    titleFa: text('title_fa').notNull(),
    timeOfDay: text('time_of_day').notNull(),
    daysOfWeek: jsonb('days_of_week').$type<number[]>().notNull(),
    enabled: boolean('enabled').default(true).notNull(),
    quietStart: text('quiet_start').default('22:30').notNull(),
    quietEnd: text('quiet_end').default('06:30').notNull(),
    timezone: text('timezone').default('UTC').notNull(),
  },
  (table) => [index('idx_reminders_user').on(table.userId)]
);

export const skinJourneyEntries = pgTable(
  'skin_journey_entries',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    entryDate: text('entry_date').notNull(),
    adherencePercent: integer('adherence_percent').notNull(),
    toleranceScore: integer('tolerance_score').notNull(),
    satisfactionScore: integer('satisfaction_score').notNull(),
    reportedChangesEn: text('reported_changes_en').notNull(),
    reportedChangesFa: text('reported_changes_fa').notNull(),
    irritationFlag: boolean('irritation_flag').default(false).notNull(),
    aiObservationEn: text('ai_observation_en').notNull(),
    aiObservationFa: text('ai_observation_fa').notNull(),
    lightingCondition: text('lighting_condition').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_journey_user_date').on(table.userId, table.entryDate)]
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantLabel: text('variant_label').default('Standard').notNull(),
    quantity: integer('quantity').default(1).notNull(),
  },
  (table) => [index('idx_cart_items_user').on(table.userId)]
);

export const wishlists = pgTable(
  'wishlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [index('idx_wishlists_user').on(table.userId)]
);

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    orderNumber: text('order_number').notNull().unique(),
    items: jsonb('items').$type<OrderItemRecord[]>().notNull(),
    subtotalUsd: integer('subtotal_usd').notNull(),
    discountUsd: integer('discount_usd').default(0).notNull(),
    totalUsd: integer('total_usd').notNull(),
    subtotalIrr: integer('subtotal_irr').default(0).notNull(),
    discountIrr: integer('discount_irr').default(0).notNull(),
    shippingFeeIrr: integer('shipping_fee_irr').default(0).notNull(),
    totalIrr: integer('total_irr').default(0).notNull(),
    promoCode: text('promo_code'),
    freeShippingApplied: boolean('free_shipping_applied').default(false).notNull(),
    currency: text('currency').default('USD').notNull(),
    paymentMethod: text('payment_method').default('zarinpal').notNull(),
    paymentStatus: text('payment_status').default('pending').notNull(),
    zarinpalAuthority: text('zarinpal_authority'),
    zarinpalRefId: text('zarinpal_ref_id'),
    status: text('status').default('confirmed').notNull(),
    shippingDetails: jsonb('shipping_details')
      .$type<{
        fullName: string;
        phone: string;
        address: string;
        city: string;
        postalCode: string;
        trackingCode?: string;
        stageTimestamps?: Record<string, string>;
      }>()
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_orders_user_created').on(table.userId, table.createdAt),
    index('idx_orders_status').on(table.status),
    index('idx_orders_zarinpal_auth').on(table.zarinpalAuthority),
  ]
);

export const promoCodes = pgTable(
  'promo_codes',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    titleFa: text('title_fa').default('').notNull(),
    titleEn: text('title_en').default('').notNull(),
    discountType: text('discount_type').default('percent').notNull(), // 'percent' | 'fixed_irr' | 'free_shipping'
    discountPercent: integer('discount_percent').default(0).notNull(),
    discountAmountIrr: integer('discount_amount_irr').default(0).notNull(),
    maxDiscountIrr: integer('max_discount_irr'),
    freeShipping: boolean('free_shipping').default(false).notNull(),
    scope: text('scope').default('all').notNull(), // 'all' | 'selected'
    productIds: jsonb('product_ids').$type<number[]>().default([]).notNull(),
    minOrderIrr: integer('min_order_irr').default(0).notNull(),
    maxOrderIrr: integer('max_order_irr'),
    usageLimit: integer('usage_limit'),
    usedCount: integer('used_count').default(0).notNull(),
    perUserLimit: integer('per_user_limit').default(1),
    firstOrderOnly: boolean('first_order_only').default(false).notNull(),
    startsAt: timestamp('starts_at'),
    expiresAt: timestamp('expires_at'),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_promo_codes_active').on(table.isActive)]
);

export const aiUsageLogs = pgTable(
  'ai_usage_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    taskType: text('task_type').notNull(),
    model: text('model').notNull(),
    estimatedTokens: integer('estimated_tokens').default(0).notNull(),
    status: text('status').notNull(),
    latencyMs: integer('latency_ms').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_ai_usage_created').on(table.createdAt)]
);

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  resource: text('resource').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const productReviews = pgTable(
  'product_reviews',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    authorName: text('author_name').notNull(),
    skinTypeSnapshot: text('skin_type_snapshot'),
    rating: integer('rating').notNull(),
    comment: text('comment').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_reviews_product_created').on(table.productId, table.createdAt),
    index('idx_reviews_user').on(table.userId),
  ]
);

export const communityTopics = pgTable(
  'community_topics',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    authorName: text('author_name').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    category: text('category').default('skincare').notNull(),
    skinTypeTag: text('skin_type_tag'),
    taggedProductIds: jsonb('tagged_product_ids').$type<number[]>().default([]).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_topics_category_created').on(table.category, table.createdAt)]
);

export const communityReplies = pgTable(
  'community_replies',
  {
    id: serial('id').primaryKey(),
    topicId: integer('topic_id')
      .references(() => communityTopics.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    authorName: text('author_name').notNull(),
    body: text('body').notNull(),
    taggedProductIds: jsonb('tagged_product_ids').$type<number[]>().default([]).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_replies_topic_created').on(table.topicId, table.createdAt)]
);

export const topicVotes = pgTable(
  'topic_votes',
  {
    id: serial('id').primaryKey(),
    topicId: integer('topic_id')
      .references(() => communityTopics.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    vote: integer('vote').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('topic_votes_topic_user_idx').on(table.topicId, table.userId)]
);

export const adminAccessConfig = pgTable('admin_access_config', {
  id: serial('id').primaryKey(),
  designatedPhone: text('designated_phone').notNull(),
  passcodeHash: text('passcode_hash').notNull(),
  salt: text('salt').notNull(),
  configuredByUserId: integer('configured_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const storefrontConfig = pgTable('storefront_config', {
  id: serial('id').primaryKey(),
  highlights: jsonb('highlights').$type<StorefrontHighlightItem[]>().notNull(),
  filterConfig: jsonb('filter_config').$type<StorefrontFilterConfig>().notNull(),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiChatMessages = pgTable(
  'ai_chat_messages',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(), // 'user' | 'ai'
    text: text('text').notNull(),
    meta: jsonb('meta').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_ai_chat_user_created').on(table.userId, table.createdAt)]
);

export const skinProgressCheckins = pgTable(
  'skin_progress_checkins',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    sequenceNumber: integer('sequence_number').default(1).notNull(),
    isBaseline: boolean('is_baseline').default(false).notNull(),
    comparedAgainstFirstId: integer('compared_against_first_id'),
    comparedAgainstPrevId: integer('compared_against_prev_id'),
    encryptedImagePath: text('encrypted_image_path').notNull(),
    imageMimeType: text('image_mime_type').default('image/jpeg').notNull(),
    overallScoreBefore: integer('overall_score_before'),
    overallScoreAfter: integer('overall_score_after').notNull(),
    overallChangePercent: integer('overall_change_percent').default(0).notNull(),
    metrics: jsonb('metrics').$type<SkinMetricItem[]>().notNull(),
    summaryFa: text('summary_fa').notNull(),
    routineSuggestionFa: text('routine_suggestion_fa').default('').notNull(),
    qualityWarning: text('quality_warning'),
    isApproximate: boolean('is_approximate').default(false).notNull(),
    earlyCheckinWarning: boolean('early_checkin_warning').default(false).notNull(),
    routineSnapshot: jsonb('routine_snapshot').$type<RoutineSnapshotItem[]>().default([]).notNull(),
    source: text('source').default('home').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_skin_checkins_user_created').on(table.userId, table.createdAt)]
);

export const skinTrackingStates = pgTable('skin_tracking_states', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  privacyConsentAccepted: boolean('privacy_consent_accepted').default(false).notNull(),
  privacyConsentAt: timestamp('privacy_consent_at'),
  last7DayNotifAt: timestamp('last_7d_notif_at'),
  last7DayNotifAnchor: text('last_7d_notif_anchor'),
  last2DayReminderAt: timestamp('last_2d_reminder_at'),
  last2DayReminderAnchor: text('last_2d_reminder_anchor'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  skinProfile: one(skinProfiles),
  assessments: many(assessments),
  routines: many(routines),
  reminders: many(reminders),
  orders: many(orders),
  savedAddresses: many(savedAddresses),
  walletTransactions: many(walletTransactions),
  aiChatMessages: many(aiChatMessages),
}));

export const routinesRelations = relations(routines, ({ one, many }) => ({
  user: one(users, {
    fields: [routines.userId],
    references: [users.id],
  }),
  steps: many(routineSteps),
}));

export const routineStepsRelations = relations(routineSteps, ({ one }) => ({
  routine: one(routines, {
    fields: [routineSteps.routineId],
    references: [routines.id],
  }),
  product: one(products, {
    fields: [routineSteps.productId],
    references: [products.id],
  }),
}));
