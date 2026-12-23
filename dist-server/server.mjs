var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server.ts
import "dotenv/config";
import crypto3 from "crypto";
import express from "express";
import fs3 from "fs";
import http from "http";
import zlib from "zlib";
import path2 from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { and as and3, asc as asc2, count as count2, desc, eq as eq5, gte, inArray, isNull as isNull2, lt, ne, or as or2, sql } from "drizzle-orm";
import { z } from "zod";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  adminAccessConfig: () => adminAccessConfig,
  aiChatMessages: () => aiChatMessages,
  aiUsageLogs: () => aiUsageLogs,
  assessments: () => assessments,
  auditLogs: () => auditLogs,
  cartItems: () => cartItems,
  communityReplies: () => communityReplies,
  communityTopics: () => communityTopics,
  inventoryMovements: () => inventoryMovements,
  orderFinancialSnapshots: () => orderFinancialSnapshots,
  orderStatusHistory: () => orderStatusHistory,
  orders: () => orders,
  otpCodes: () => otpCodes,
  productReviews: () => productReviews,
  products: () => products,
  promoCodes: () => promoCodes,
  refillTrackers: () => refillTrackers,
  reminders: () => reminders,
  routineLogs: () => routineLogs,
  routineSteps: () => routineSteps,
  routineStepsRelations: () => routineStepsRelations,
  routines: () => routines,
  routinesRelations: () => routinesRelations,
  savedAddresses: () => savedAddresses,
  scientificIngredients: () => scientificIngredients,
  shippingRules: () => shippingRules,
  skinJourneyEntries: () => skinJourneyEntries,
  skinProfiles: () => skinProfiles,
  skinProgressCheckins: () => skinProgressCheckins,
  skinTrackingStates: () => skinTrackingStates,
  smsDeliveryLogs: () => smsDeliveryLogs,
  storeSettings: () => storeSettings,
  storefrontConfig: () => storefrontConfig,
  topicVotes: () => topicVotes,
  users: () => users,
  usersRelations: () => usersRelations,
  walletTransactions: () => walletTransactions,
  wishlists: () => wishlists
});
import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex
} from "drizzle-orm/pg-core";
var users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(),
  email: text("email").notNull(),
  phone: text("phone"),
  displayName: text("display_name"),
  avatarUrl: text("avatar_url"),
  avatarSettings: jsonb("avatar_settings").$type(),
  role: text("role").default("user").notNull(),
  walletBalanceUsd: integer("wallet_balance_usd").default(0).notNull(),
  walletBalanceIrr: integer("wallet_balance_irr").default(0).notNull(),
  preferredLanguage: text("preferred_language").default("en").notNull(),
  preferredCurrency: text("preferred_currency").default("USD").notNull(),
  theme: text("theme").default("system").notNull(),
  privacyRetentionDays: integer("privacy_retention_days").default(30).notNull(),
  consentAccepted: boolean("consent_accepted").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var otpCodes = pgTable(
  "otp_codes",
  {
    id: serial("id").primaryKey(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    salt: text("salt").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    consumed: boolean("consumed").default(false).notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_otp_phone_created").on(table.phone, table.createdAt),
    index("idx_otp_expires").on(table.expiresAt)
  ]
);
var savedAddresses = pgTable(
  "saved_addresses",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    label: text("label").default("Home").notNull(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    address: text("address").notNull(),
    province: text("province").default("").notNull(),
    city: text("city").notNull(),
    postalCode: text("postal_code").notNull(),
    isDefault: boolean("is_default").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_saved_addresses_user").on(table.userId)]
);
var walletTransactions = pgTable(
  "wallet_transactions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    type: text("type").notNull(),
    amountUsd: integer("amount_usd").default(0).notNull(),
    amountIrr: integer("amount_irr").default(0).notNull(),
    method: text("method").default("zarinpal").notNull(),
    status: text("status").default("pending").notNull(),
    authority: text("authority"),
    refId: text("ref_id"),
    descriptionEn: text("description_en").notNull(),
    descriptionFa: text("description_fa").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_wallet_tx_user_created").on(table.userId, table.createdAt),
    index("idx_wallet_tx_authority").on(table.authority)
  ]
);
var skinProfiles = pgTable("skin_profiles", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull().unique(),
  skinType: text("skin_type").default("combination").notNull(),
  oilyAreas: jsonb("oily_areas").$type().default([]).notNull(),
  dryAreas: jsonb("dry_areas").$type().default([]).notNull(),
  sensitivityLevel: text("sensitivity_level").default("moderate").notNull(),
  concerns: jsonb("concerns").$type().default([]).notNull(),
  currentProducts: text("current_products").default("").notNull(),
  productReactions: text("product_reactions").default("").notNull(),
  allergies: jsonb("allergies").$type().default([]).notNull(),
  sunscreenHabit: text("sunscreen_habit").default("sometimes").notNull(),
  goals: jsonb("goals").$type().default([]).notNull(),
  isPregnant: boolean("is_pregnant").default(false).notNull(),
  isBreastfeeding: boolean("is_breastfeeding").default(false).notNull(),
  activeMedications: text("active_medications").default("").notNull(),
  budgetMin: integer("budget_min").default(30).notNull(),
  budgetPreferred: integer("budget_preferred").default(95).notNull(),
  budgetMax: integer("budget_max").default(180).notNull(),
  routineTier: text("routine_tier").default("balanced").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var scientificIngredients = pgTable("scientific_ingredients", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  nameEn: text("name_en").notNull(),
  nameFa: text("name_fa").notNull(),
  category: text("category").notNull(),
  evidenceLevel: text("evidence_level").notNull(),
  knownConcentrations: text("known_concentrations").notNull(),
  suitableConcerns: jsonb("suitable_concerns").$type().notNull(),
  contraindications: jsonb("contraindications").$type().notNull(),
  interactions: jsonb("interactions").$type().notNull(),
  safetyNotesEn: text("safety_notes_en").notNull(),
  safetyNotesFa: text("safety_notes_fa").notNull(),
  pregnancySafe: boolean("pregnancy_safe").default(true).notNull(),
  references: jsonb("references").$type().notNull(),
  lastVerifiedDate: text("last_verified_date").notNull()
});
var products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    sku: text("sku").notNull().unique(),
    nameEn: text("name_en").notNull(),
    nameFa: text("name_fa").notNull(),
    shortDescEn: text("short_desc_en").default("").notNull(),
    shortDescFa: text("short_desc_fa").default("").notNull(),
    longDescEn: text("long_desc_en").default("").notNull(),
    longDescFa: text("long_desc_fa").default("").notNull(),
    originCountry: text("origin_country").default("KR").notNull(),
    brand: text("brand").notNull(),
    category: text("category").notNull(),
    imageUrl: text("image_url").notNull(),
    fullIngredients: jsonb("full_ingredients").$type().notNull(),
    activeIngredients: jsonb("active_ingredients").$type().notNull(),
    skinSuitability: jsonb("skin_suitability").$type().notNull(),
    intendedConcerns: jsonb("intended_concerns").$type().notNull(),
    applicationMethodEn: text("application_method_en").notNull(),
    applicationMethodFa: text("application_method_fa").notNull(),
    quantityEn: text("quantity_en").notNull(),
    quantityFa: text("quantity_fa").notNull(),
    frequency: text("frequency").notNull(),
    waitingSeconds: integer("waiting_seconds").default(0).notNull(),
    warningsEn: text("warnings_en").notNull(),
    warningsFa: text("warnings_fa").notNull(),
    contraindicatedFlags: jsonb("contraindicated_flags").$type().default([]).notNull(),
    priceUsd: integer("price_usd").notNull(),
    priceIrr: integer("price_irr").notNull(),
    purchaseCostIrr: integer("purchase_cost_irr").default(0).notNull(),
    discountPercent: integer("discount_percent").default(0).notNull(),
    variants: jsonb("variants").$type().notNull(),
    stock: integer("stock").default(25).notNull(),
    lowStockThreshold: integer("low_stock_threshold").default(5).notNull(),
    weightGrams: integer("weight_grams").default(150).notNull(),
    volumeMl: integer("volume_ml").default(50).notNull(),
    disablePurchaseOutOfStock: boolean("disable_purchase_out_of_stock").default(true).notNull(),
    isAvailable: boolean("is_available").default(true).notNull(),
    status: text("status").default("active").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_products_status_category").on(table.status, table.category)]
);
var assessments = pgTable(
  "assessments",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    type: text("type").notNull(),
    hasImages: boolean("has_images").default(false).notNull(),
    imageQualitySummary: jsonb("image_quality_summary").$type(),
    visualObservations: jsonb("visual_observations").$type().default([]).notNull(),
    limitationsEn: text("limitations_en").notNull(),
    limitationsFa: text("limitations_fa").notNull(),
    aiSummaryEn: text("ai_summary_en").notNull(),
    aiSummaryFa: text("ai_summary_fa").notNull(),
    questionnaireSnapshot: jsonb("questionnaire_snapshot").$type(),
    redFlagsDetected: jsonb("red_flags_detected").$type().default([]).notNull(),
    expiresAt: timestamp("expires_at"),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_assessments_user_created").on(table.userId, table.createdAt),
    index("idx_assessments_expires").on(table.expiresAt)
  ]
);
var routines = pgTable(
  "routines",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    assessmentId: integer("assessment_id").references(() => assessments.id),
    titleEn: text("title_en").notNull(),
    titleFa: text("title_fa").notNull(),
    tier: text("tier").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    safetyNotesEn: text("safety_notes_en").notNull(),
    safetyNotesFa: text("safety_notes_fa").notNull(),
    weeklySchedule: jsonb("weekly_schedule").$type().notNull(),
    ownedProductIds: jsonb("owned_product_ids").$type().default([]).notNull(),
    packAcknowledged: boolean("pack_acknowledged").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_routines_user_active").on(table.userId, table.isActive)]
);
var routineSteps = pgTable(
  "routine_steps",
  {
    id: serial("id").primaryKey(),
    routineId: integer("routine_id").references(() => routines.id, { onDelete: "cascade" }).notNull(),
    productId: integer("product_id").references(() => products.id).notNull(),
    period: text("period").notNull(),
    stepOrder: integer("step_order").notNull(),
    scheduledTime: text("scheduled_time").notNull(),
    frequency: text("frequency").notNull(),
    waitingSeconds: integer("waiting_seconds").default(0).notNull(),
    whySelectedEn: text("why_selected_en").notNull(),
    whySelectedFa: text("why_selected_fa").notNull(),
    howToUseEn: text("how_to_use_en").notNull(),
    howToUseFa: text("how_to_use_fa").notNull(),
    precautionsEn: text("precautions_en").notNull(),
    precautionsFa: text("precautions_fa").notNull()
  },
  (table) => [index("idx_routine_steps_routine").on(table.routineId)]
);
var routineLogs = pgTable(
  "routine_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    routineStepId: integer("routine_step_id").references(() => routineSteps.id, { onDelete: "cascade" }).notNull(),
    logDate: text("log_date").notNull(),
    status: text("status").notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_routine_logs_user_date").on(table.userId, table.logDate),
    index("idx_routine_logs_step").on(table.routineStepId)
  ]
);
var reminders = pgTable(
  "reminders",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    category: text("category").notNull(),
    titleEn: text("title_en").notNull(),
    titleFa: text("title_fa").notNull(),
    timeOfDay: text("time_of_day").notNull(),
    daysOfWeek: jsonb("days_of_week").$type().notNull(),
    enabled: boolean("enabled").default(true).notNull(),
    quietStart: text("quiet_start").default("22:30").notNull(),
    quietEnd: text("quiet_end").default("06:30").notNull(),
    timezone: text("timezone").default("UTC").notNull()
  },
  (table) => [index("idx_reminders_user").on(table.userId)]
);
var skinJourneyEntries = pgTable(
  "skin_journey_entries",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    entryDate: text("entry_date").notNull(),
    adherencePercent: integer("adherence_percent").notNull(),
    toleranceScore: integer("tolerance_score").notNull(),
    satisfactionScore: integer("satisfaction_score").notNull(),
    reportedChangesEn: text("reported_changes_en").notNull(),
    reportedChangesFa: text("reported_changes_fa").notNull(),
    irritationFlag: boolean("irritation_flag").default(false).notNull(),
    aiObservationEn: text("ai_observation_en").notNull(),
    aiObservationFa: text("ai_observation_fa").notNull(),
    lightingCondition: text("lighting_condition").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_journey_user_date").on(table.userId, table.entryDate)]
);
var cartItems = pgTable(
  "cart_items",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    productId: integer("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
    variantLabel: text("variant_label").default("Standard").notNull(),
    quantity: integer("quantity").default(1).notNull()
  },
  (table) => [index("idx_cart_items_user").on(table.userId)]
);
var wishlists = pgTable(
  "wishlists",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    productId: integer("product_id").references(() => products.id, { onDelete: "cascade" }).notNull()
  },
  (table) => [index("idx_wishlists_user").on(table.userId)]
);
var orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    orderNumber: text("order_number").notNull().unique(),
    items: jsonb("items").$type().notNull(),
    subtotalUsd: integer("subtotal_usd").notNull(),
    discountUsd: integer("discount_usd").default(0).notNull(),
    totalUsd: integer("total_usd").notNull(),
    subtotalIrr: integer("subtotal_irr").default(0).notNull(),
    discountIrr: integer("discount_irr").default(0).notNull(),
    shippingFeeIrr: integer("shipping_fee_irr").default(0).notNull(),
    actualShippingCostIrr: integer("actual_shipping_cost_irr").default(0).notNull(),
    packagingCostIrr: integer("packaging_cost_irr").default(0).notNull(),
    totalWeightGrams: integer("total_weight_grams").default(0).notNull(),
    shippingMethod: text("shipping_method").default("pishtaz").notNull(),
    province: text("province").default("").notNull(),
    totalIrr: integer("total_irr").default(0).notNull(),
    promoCode: text("promo_code"),
    freeShippingApplied: boolean("free_shipping_applied").default(false).notNull(),
    currency: text("currency").default("USD").notNull(),
    paymentMethod: text("payment_method").default("zarinpal").notNull(),
    paymentStatus: text("payment_status").default("pending").notNull(),
    zarinpalAuthority: text("zarinpal_authority"),
    zarinpalRefId: text("zarinpal_ref_id"),
    status: text("status").default("confirmed").notNull(),
    adminNote: text("admin_note").default("").notNull(),
    stockRestored: boolean("stock_restored").default(false).notNull(),
    carrierProvider: text("carrier_provider").default("iran_post").notNull(),
    carrierTrackingCode: text("carrier_tracking_code"),
    carrierStatus: text("carrier_status").default("not_submitted").notNull(),
    carrierLastSyncedAt: timestamp("carrier_last_synced_at"),
    shippingDetails: jsonb("shipping_details").$type().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_orders_user_created").on(table.userId, table.createdAt),
    index("idx_orders_status").on(table.status),
    index("idx_orders_zarinpal_auth").on(table.zarinpalAuthority)
  ]
);
var promoCodes = pgTable(
  "promo_codes",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull().unique(),
    titleFa: text("title_fa").default("").notNull(),
    titleEn: text("title_en").default("").notNull(),
    discountType: text("discount_type").default("percent").notNull(),
    // 'percent' | 'fixed_irr' | 'free_shipping'
    discountPercent: integer("discount_percent").default(0).notNull(),
    discountAmountIrr: integer("discount_amount_irr").default(0).notNull(),
    maxDiscountIrr: integer("max_discount_irr"),
    freeShipping: boolean("free_shipping").default(false).notNull(),
    scope: text("scope").default("all").notNull(),
    // 'all' | 'selected'
    productIds: jsonb("product_ids").$type().default([]).notNull(),
    minOrderIrr: integer("min_order_irr").default(0).notNull(),
    maxOrderIrr: integer("max_order_irr"),
    usageLimit: integer("usage_limit"),
    usedCount: integer("used_count").default(0).notNull(),
    perUserLimit: integer("per_user_limit").default(1),
    firstOrderOnly: boolean("first_order_only").default(false).notNull(),
    startsAt: timestamp("starts_at"),
    expiresAt: timestamp("expires_at"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_promo_codes_active").on(table.isActive)]
);
var aiUsageLogs = pgTable(
  "ai_usage_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    taskType: text("task_type").notNull(),
    model: text("model").notNull(),
    estimatedTokens: integer("estimated_tokens").default(0).notNull(),
    status: text("status").notNull(),
    latencyMs: integer("latency_ms").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_ai_usage_created").on(table.createdAt)]
);
var auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  resource: text("resource").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var productReviews = pgTable(
  "product_reviews",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    authorName: text("author_name").notNull(),
    skinTypeSnapshot: text("skin_type_snapshot"),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_reviews_product_created").on(table.productId, table.createdAt),
    index("idx_reviews_user").on(table.userId)
  ]
);
var communityTopics = pgTable(
  "community_topics",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    authorName: text("author_name").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    category: text("category").default("skincare").notNull(),
    skinTypeTag: text("skin_type_tag"),
    taggedProductIds: jsonb("tagged_product_ids").$type().default([]).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_topics_category_created").on(table.category, table.createdAt)]
);
var communityReplies = pgTable(
  "community_replies",
  {
    id: serial("id").primaryKey(),
    topicId: integer("topic_id").references(() => communityTopics.id, { onDelete: "cascade" }).notNull(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    authorName: text("author_name").notNull(),
    body: text("body").notNull(),
    taggedProductIds: jsonb("tagged_product_ids").$type().default([]).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_replies_topic_created").on(table.topicId, table.createdAt)]
);
var topicVotes = pgTable(
  "topic_votes",
  {
    id: serial("id").primaryKey(),
    topicId: integer("topic_id").references(() => communityTopics.id, { onDelete: "cascade" }).notNull(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    vote: integer("vote").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [uniqueIndex("topic_votes_topic_user_idx").on(table.topicId, table.userId)]
);
var adminAccessConfig = pgTable("admin_access_config", {
  id: serial("id").primaryKey(),
  designatedPhone: text("designated_phone").notNull(),
  passcodeHash: text("passcode_hash").notNull(),
  salt: text("salt").notNull(),
  configuredByUserId: integer("configured_by_user_id").references(() => users.id, {
    onDelete: "set null"
  }),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var storefrontConfig = pgTable("storefront_config", {
  id: serial("id").primaryKey(),
  highlights: jsonb("highlights").$type().notNull(),
  filterConfig: jsonb("filter_config").$type().notNull(),
  updatedByUserId: integer("updated_by_user_id").references(() => users.id, {
    onDelete: "set null"
  }),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var aiChatMessages = pgTable(
  "ai_chat_messages",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    role: text("role").notNull(),
    // 'user' | 'ai'
    text: text("text").notNull(),
    meta: jsonb("meta").$type(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_ai_chat_user_created").on(table.userId, table.createdAt)]
);
var skinProgressCheckins = pgTable(
  "skin_progress_checkins",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    sequenceNumber: integer("sequence_number").default(1).notNull(),
    isBaseline: boolean("is_baseline").default(false).notNull(),
    comparedAgainstFirstId: integer("compared_against_first_id"),
    comparedAgainstPrevId: integer("compared_against_prev_id"),
    encryptedImagePath: text("encrypted_image_path").notNull(),
    imageMimeType: text("image_mime_type").default("image/jpeg").notNull(),
    overallScoreBefore: integer("overall_score_before"),
    overallScoreAfter: integer("overall_score_after").notNull(),
    overallChangePercent: integer("overall_change_percent").default(0).notNull(),
    metrics: jsonb("metrics").$type().notNull(),
    summaryFa: text("summary_fa").notNull(),
    routineSuggestionFa: text("routine_suggestion_fa").default("").notNull(),
    qualityWarning: text("quality_warning"),
    isApproximate: boolean("is_approximate").default(false).notNull(),
    earlyCheckinWarning: boolean("early_checkin_warning").default(false).notNull(),
    routineSnapshot: jsonb("routine_snapshot").$type().default([]).notNull(),
    source: text("source").default("home").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_skin_checkins_user_created").on(table.userId, table.createdAt)]
);
var skinTrackingStates = pgTable("skin_tracking_states", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull().unique(),
  privacyConsentAccepted: boolean("privacy_consent_accepted").default(false).notNull(),
  privacyConsentAt: timestamp("privacy_consent_at"),
  last7DayNotifAt: timestamp("last_7d_notif_at"),
  last7DayNotifAnchor: text("last_7d_notif_anchor"),
  last2DayReminderAt: timestamp("last_2d_reminder_at"),
  last2DayReminderAnchor: text("last_2d_reminder_anchor"),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var usersRelations = relations(users, ({ one, many }) => ({
  skinProfile: one(skinProfiles),
  assessments: many(assessments),
  routines: many(routines),
  reminders: many(reminders),
  orders: many(orders),
  savedAddresses: many(savedAddresses),
  walletTransactions: many(walletTransactions),
  aiChatMessages: many(aiChatMessages)
}));
var routinesRelations = relations(routines, ({ one, many }) => ({
  user: one(users, {
    fields: [routines.userId],
    references: [users.id]
  }),
  steps: many(routineSteps)
}));
var routineStepsRelations = relations(routineSteps, ({ one }) => ({
  routine: one(routines, {
    fields: [routineSteps.routineId],
    references: [routines.id]
  }),
  product: one(products, {
    fields: [routineSteps.productId],
    references: [products.id]
  })
}));
var orderStatusHistory = pgTable(
  "order_status_history",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }).notNull(),
    fromStatus: text("from_status").notNull(),
    toStatus: text("to_status").notNull(),
    changedByUserId: integer("changed_by_user_id").references(() => users.id, { onDelete: "set null" }),
    actorRole: text("actor_role").default("system").notNull(),
    note: text("note").default("").notNull(),
    smsTriggered: boolean("sms_triggered").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_order_history_order_created").on(table.orderId, table.createdAt)]
);
var orderFinancialSnapshots = pgTable(
  "order_financial_snapshots",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }).notNull(),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    productNameFa: text("product_name_fa").notNull(),
    productNameEn: text("product_name_en").notNull(),
    category: text("category").default("general").notNull(),
    quantity: integer("quantity").notNull(),
    unitCostIrr: integer("unit_cost_irr").default(0).notNull(),
    unitSaleIrr: integer("unit_sale_irr").default(0).notNull(),
    unitDiscountIrr: integer("unit_discount_irr").default(0).notNull(),
    lineRevenueIrr: integer("line_revenue_irr").default(0).notNull(),
    lineCostIrr: integer("line_cost_irr").default(0).notNull(),
    lineGrossProfitIrr: integer("line_gross_profit_irr").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_order_fin_order").on(table.orderId),
    index("idx_order_fin_product").on(table.productId),
    index("idx_order_fin_created").on(table.createdAt)
  ]
);
var inventoryMovements = pgTable(
  "inventory_movements",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
    orderId: integer("order_id").references(() => orders.id, { onDelete: "set null" }),
    movementType: text("movement_type").notNull(),
    delta: integer("delta").notNull(),
    stockBefore: integer("stock_before").notNull(),
    stockAfter: integer("stock_after").notNull(),
    reason: text("reason").default("").notNull(),
    actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_inv_mov_product_created").on(table.productId, table.createdAt),
    index("idx_inv_mov_order").on(table.orderId)
  ]
);
var shippingRules = pgTable(
  "shipping_rules",
  {
    id: serial("id").primaryKey(),
    nameFa: text("name_fa").notNull(),
    nameEn: text("name_en").notNull(),
    methodCode: text("method_code").default("pishtaz").notNull(),
    province: text("province").default("").notNull(),
    city: text("city").default("").notNull(),
    baseFeeIrr: integer("base_fee_irr").default(65e3).notNull(),
    perKgFeeIrr: integer("per_kg_fee_irr").default(25e3).notNull(),
    freeThresholdIrr: integer("free_threshold_irr").default(0).notNull(),
    estimatedDaysFa: text("estimated_days_fa").default("\u06F2 \u062A\u0627 \u06F4 \u0631\u0648\u0632 \u06A9\u0627\u0631\u06CC").notNull(),
    estimatedDaysEn: text("estimated_days_en").default("2-4 business days").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    isDefault: boolean("is_default").default(false).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_shipping_rules_method_active").on(table.methodCode, table.isActive)]
);
var storeSettings = pgTable("store_settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  config: jsonb("config").$type().notNull(),
  updatedByUserId: integer("updated_by_user_id").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var smsDeliveryLogs = pgTable(
  "sms_delivery_logs",
  {
    id: serial("id").primaryKey(),
    dedupeKey: text("dedupe_key").notNull().unique(),
    orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }),
    recipientRole: text("recipient_role").notNull(),
    // 'admin' | 'customer'
    recipientPhone: text("recipient_phone").notNull(),
    eventType: text("event_type").notNull(),
    // 'order_confirmed' | 'status_change' | 'tracking_code'
    messageBody: text("message_body").notNull(),
    status: text("status").default("pending").notNull(),
    // 'pending' | 'sent' | 'failed' | 'skipped'
    attempts: integer("attempts").default(0).notNull(),
    maxAttempts: integer("max_attempts").default(3).notNull(),
    lastError: text("last_error"),
    providerMessageId: text("provider_message_id"),
    nextRetryAt: timestamp("next_retry_at"),
    sentAt: timestamp("sent_at"),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_sms_logs_order").on(table.orderId),
    index("idx_sms_logs_status_retry").on(table.status, table.nextRetryAt)
  ]
);
var refillTrackers = pgTable(
  "refill_trackers",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    productId: integer("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
    volumeMl: integer("volume_ml").default(50).notNull(),
    firstUsedDate: text("first_used_date").notNull(),
    usesPerDay: integer("uses_per_day").default(1).notNull(),
    doseMlPerUse: text("dose_ml_per_use").default("1").notNull(),
    notifyBeforeDays: integer("notify_before_days").default(7).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    lastNotifiedAt: timestamp("last_notified_at"),
    notes: text("notes").default("").notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("idx_refill_user_product").on(table.userId, table.productId),
    index("idx_refill_user_active").on(table.userId, table.isActive)
  ]
);

// src/db/index.ts
var TRANSIENT_IDLE_CODES = /* @__PURE__ */ new Set(["ECONNRESET", "ETIMEDOUT", "EPIPE", "57P01", "57P02", "57P03"]);
function isTransientIdleError(err) {
  if (!err || typeof err !== "object") return false;
  const e = err;
  if (e.code && TRANSIENT_IDLE_CODES.has(e.code)) return true;
  const msg = (e.message || "").toLowerCase();
  return msg.includes("connection terminated unexpectedly") || msg.includes("terminating connection due to administrator command") || msg.includes("connection closed");
}
var createPool = () => {
  if (!global._postgresPool) {
    const isServerless = process.env.VERCEL === "1" || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME) || process.env.SERVERLESS === "true";
    const databaseUrl = (process.env.DATABASE_URL || "").trim();
    const useSsl = process.env.PG_SSL === "true" || databaseUrl.includes("sslmode=require") || databaseUrl.includes("ssl=true");
    const parsedMax = Number(process.env.PG_POOL_MAX);
    const poolMax = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : isServerless ? 3 : 20;
    const poolConfig = {
      ...databaseUrl ? { connectionString: databaseUrl } : {
        host: process.env.SQL_HOST,
        user: process.env.SQL_USER,
        password: process.env.SQL_PASSWORD,
        database: process.env.SQL_DB_NAME
      },
      ...useSsl ? { ssl: { rejectUnauthorized: false } } : {},
      max: poolMax,
      idleTimeoutMillis: isServerless ? 5e3 : 15e3,
      connectionTimeoutMillis: 15e3,
      allowExitOnIdle: isServerless,
      keepAlive: true,
      keepAliveInitialDelayMillis: 1e4
    };
    global._postgresPool = new Pool(poolConfig);
    global._postgresPool.on("connect", (client) => {
      client.on("error", (err) => {
        if (!isTransientIdleError(err)) {
          console.warn("SQL client notice:", err.message);
        }
      });
    });
    global._postgresPool.on("error", (err) => {
      if (!isTransientIdleError(err)) {
        console.warn("SQL pool notice:", err.message);
      }
    });
  }
  return global._postgresPool;
};
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });

// src/lib/storefrontDefaults.ts
var DEFAULT_ADMIN_SENDER_INFO = {
  senderName: "cafebioty",
  senderPhone: "",
  senderCity: "",
  senderAddress: "",
  senderPostalCode: ""
};
function normalizeAdminSenderInfo(raw, fallbackPhone) {
  const clean = (val, max) => typeof val === "string" ? val.trim().slice(0, max) : "";
  const senderName = clean(raw?.senderName, 120) || DEFAULT_ADMIN_SENDER_INFO.senderName;
  const senderPhone = clean(raw?.senderPhone, 32) || clean(fallbackPhone, 32);
  const senderCity = clean(raw?.senderCity, 80);
  const senderAddress = clean(raw?.senderAddress, 500);
  const senderPostalCode = clean(raw?.senderPostalCode, 24);
  return {
    senderName,
    senderPhone,
    senderCity,
    senderAddress,
    senderPostalCode
  };
}
var STOREFRONT_SKIN_TYPES = [
  { id: "oily", labelEn: "Oily", labelFa: "\u0686\u0631\u0628", iconKey: "droplets", enabled: true },
  { id: "dry", labelEn: "Dry", labelFa: "\u062E\u0634\u06A9", iconKey: "wind", enabled: true },
  { id: "combination", labelEn: "Combo", labelFa: "\u0645\u062E\u062A\u0644\u0637", iconKey: "contrast", enabled: true },
  { id: "sensitive", labelEn: "Sensitive", labelFa: "\u062D\u0633\u0627\u0633", iconKey: "feather", enabled: true },
  { id: "normal", labelEn: "Normal", labelFa: "\u0646\u0631\u0645\u0627\u0644", iconKey: "smile", enabled: true }
];
var STOREFRONT_CONCERN_OPTIONS = [
  { id: "acne", matchKeys: ["acne"], labelEn: "Acne & Blemish", labelFa: "\u0622\u06A9\u0646\u0647 \u0648 \u062C\u0648\u0634", enabled: true },
  { id: "spots", matchKeys: ["dark_spots", "post_acne_marks", "uneven_tone"], labelEn: "Spots & Tone", labelFa: "\u0644\u06A9 \u0648 \u062C\u0627\u06CC \u062C\u0648\u0634", enabled: true },
  { id: "dryness", matchKeys: ["dryness"], labelEn: "Hydration & Barrier", labelFa: "\u062E\u0634\u06A9\u06CC \u0648 \u0622\u0628\u0631\u0633\u0627\u0646\u06CC", enabled: true },
  { id: "redness", matchKeys: ["redness", "sensitivity"], labelEn: "Redness & Calm", labelFa: "\u0642\u0631\u0645\u0632\u06CC \u0648 \u0627\u0644\u062A\u0647\u0627\u0628", enabled: true },
  { id: "pores", matchKeys: ["pores"], labelEn: "Pores & Sebum", labelFa: "\u0645\u0646\u0627\u0641\u0630 \u0648 \u06A9\u0646\u062A\u0631\u0644 \u0686\u0631\u0628\u06CC", enabled: true },
  { id: "texture", matchKeys: ["texture"], labelEn: "Texture & Aging", labelFa: "\u0628\u0627\u0641\u062A \u0648 \u062C\u0648\u0627\u0646\u0633\u0627\u0632\u06CC", enabled: true },
  { id: "hair", matchKeys: ["hair_thinning", "scalp_oiliness", "scalp_dryness", "hair_damage"], labelEn: "Hair & Scalp", labelFa: "\u0631\u06CC\u0632\u0634 \u0648 \u062A\u0642\u0648\u06CC\u062A \u0645\u0648", enabled: true }
];
var STOREFRONT_ACTIVE_OPTIONS = [
  { id: "niacinamide", keywords: ["niacinamide"], labelEn: "Niacinamide", labelFa: "\u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F", enabled: true },
  { id: "ceramides", keywords: ["ceramide"], labelEn: "Ceramides", labelFa: "\u0633\u0631\u0627\u0645\u06CC\u062F", enabled: true },
  { id: "salicylic", keywords: ["salicylic", "bha"], labelEn: "Salicylic / BHA", labelFa: "\u0633\u0627\u0644\u06CC\u0633\u06CC\u0644\u06CC\u06A9 / BHA", enabled: true },
  { id: "azelaic", keywords: ["azelaic"], labelEn: "Azelaic Acid", labelFa: "\u0622\u0632\u0644\u0627\u0626\u06CC\u06A9 \u0627\u0633\u06CC\u062F", enabled: true },
  { id: "retinal", keywords: ["retinal", "retinol", "bakuchiol"], labelEn: "Retinal & Anti-Aging", labelFa: "\u0631\u062A\u06CC\u0646\u0627\u0644 \u0648 \u0636\u062F\u0686\u0631\u0648\u06A9", enabled: true },
  { id: "panthenol", keywords: ["panthenol", "hyaluronic", "centella"], labelEn: "Panthenol & Hyaluron", labelFa: "\u067E\u0627\u0646\u062A\u0646\u0648\u0644 \u0648 \u0647\u06CC\u0627\u0644\u0648\u0631\u0648\u0646\u06CC\u06A9", enabled: true },
  { id: "zinc_spf", keywords: ["zinc oxide", "spf"], labelEn: "Mineral SPF", labelFa: "\u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0645\u06CC\u0646\u0631\u0627\u0644", enabled: true },
  { id: "peptides_hair", keywords: ["peptide", "rosemary", "biotin", "caffeine", "keratin"], labelEn: "Hair Peptides", labelFa: "\u067E\u067E\u062A\u06CC\u062F \u0648 \u0631\u0632\u0645\u0627\u0631\u06CC \u0645\u0648", enabled: true }
];
var STOREFRONT_CATEGORY_OPTIONS = [
  { id: "cleansers", labelEn: "Cleansers", labelFa: "\u0634\u0648\u06CC\u0646\u062F\u0647 \u0635\u0648\u0631\u062A" },
  { id: "toners", labelEn: "Toners", labelFa: "\u062A\u0648\u0646\u0631\u0647\u0627" },
  { id: "serums", labelEn: "Serums", labelFa: "\u0633\u0631\u0645 \u0635\u0648\u0631\u062A" },
  { id: "moisturizers", labelEn: "Moisturizers", labelFa: "\u0645\u0631\u0637\u0648\u0628\u200C\u06A9\u0646\u0646\u062F\u0647" },
  { id: "sunscreens", labelEn: "Sunscreens", labelFa: "\u0636\u062F\u0622\u0641\u062A\u0627\u0628\u200C\u0647\u0627" },
  { id: "exfoliants", labelEn: "Exfoliants", labelFa: "\u0644\u0627\u06CC\u0647\u200C\u0628\u0631\u062F\u0627\u0631\u0647\u0627" },
  { id: "treatments", labelEn: "Treatments", labelFa: "\u062F\u0631\u0645\u0627\u0646 \u062A\u062E\u0635\u0635\u06CC" },
  { id: "eye_creams", labelEn: "Eye Care", labelFa: "\u062F\u0648\u0631 \u0686\u0634\u0645" },
  { id: "masks", labelEn: "Masks", labelFa: "\u0645\u0627\u0633\u06A9 \u0635\u0648\u0631\u062A" },
  { id: "hair_shampoos", labelEn: "Shampoos", labelFa: "\u0634\u0627\u0645\u067E\u0648 \u062A\u062E\u0635\u0635\u06CC" },
  { id: "hair_serums", labelEn: "Hair Serums", labelFa: "\u0633\u0631\u0645 \u0631\u0634\u062F \u0645\u0648" },
  { id: "hair_masks", labelEn: "Hair Masks", labelFa: "\u0645\u0627\u0633\u06A9 \u0645\u0648" },
  { id: "scalp_care", labelEn: "Scalp Care", labelFa: "\u0645\u0631\u0627\u0642\u0628\u062A \u06A9\u0641 \u0633\u0631" }
];
var DEFAULT_STOREFRONT_HIGHLIGHTS = [
  {
    id: "all",
    filterKind: "all",
    filterValue: "all",
    labelEn: "All Care",
    labelFa: "\u0647\u0645\u0647 \u0645\u062D\u0635\u0648\u0644\u0627\u062A",
    imageUrl: "/src/assets/images/hero_skincare_editorial_1796660040212.jpg",
    enabled: true
  },
  {
    id: "cleansers",
    filterKind: "category",
    filterValue: "cleansers",
    labelEn: "Cleansers",
    labelFa: "\u0634\u0648\u06CC\u0646\u062F\u0647 \u0635\u0648\u0631\u062A",
    imageUrl: "/src/assets/images/product_cleanser_silk_1796660037992.jpg",
    enabled: true
  },
  {
    id: "toners",
    filterKind: "category",
    filterValue: "toners",
    labelEn: "Toners",
    labelFa: "\u062A\u0648\u0646\u0631\u0647\u0627",
    imageUrl: "/src/assets/images/product_cleanser_silk_1796660037992.jpg",
    enabled: true
  },
  {
    id: "serums",
    filterKind: "category",
    filterValue: "serums",
    labelEn: "Serums",
    labelFa: "\u0633\u0631\u0645 \u0635\u0648\u0631\u062A",
    imageUrl: "/src/assets/images/product_serum_niacinamide_1796660038446.jpg",
    enabled: true
  },
  {
    id: "moisturizers",
    filterKind: "category",
    filterValue: "moisturizers",
    labelEn: "Moisturizers",
    labelFa: "\u0645\u0631\u0637\u0648\u0628\u200C\u06A9\u0646\u0646\u062F\u0647",
    imageUrl: "/src/assets/images/product_moisturizer_ceramide_1796660038857.jpg",
    enabled: true
  },
  {
    id: "sunscreens",
    filterKind: "category",
    filterValue: "sunscreens",
    labelEn: "Sunscreens",
    labelFa: "\u0636\u062F\u0622\u0641\u062A\u0627\u0628\u200C\u0647\u0627",
    imageUrl: "/src/assets/images/product_sunscreen_fluid_1796660039531.jpg",
    enabled: true
  },
  {
    id: "exfoliants",
    filterKind: "category",
    filterValue: "exfoliants",
    labelEn: "Exfoliants",
    labelFa: "\u0644\u0627\u06CC\u0647\u200C\u0628\u0631\u062F\u0627\u0631\u0647\u0627",
    imageUrl: "/src/assets/images/product_serum_niacinamide_1796660038446.jpg",
    enabled: true
  },
  {
    id: "treatments",
    filterKind: "category",
    filterValue: "treatments",
    labelEn: "Treatments",
    labelFa: "\u062F\u0631\u0645\u0627\u0646 \u062A\u062E\u0635\u0635\u06CC",
    imageUrl: "/src/assets/images/product_serum_niacinamide_1796660038446.jpg",
    enabled: true
  },
  {
    id: "eye_creams",
    filterKind: "category",
    filterValue: "eye_creams",
    labelEn: "Eye Care",
    labelFa: "\u062F\u0648\u0631 \u0686\u0634\u0645",
    imageUrl: "/src/assets/images/product_moisturizer_ceramide_1796660038857.jpg",
    enabled: true
  },
  {
    id: "masks",
    filterKind: "category",
    filterValue: "masks",
    labelEn: "Masks",
    labelFa: "\u0645\u0627\u0633\u06A9 \u0635\u0648\u0631\u062A",
    imageUrl: "/src/assets/images/product_moisturizer_ceramide_1796660038857.jpg",
    enabled: true
  },
  {
    id: "hair_shampoos",
    filterKind: "category",
    filterValue: "hair_shampoos",
    labelEn: "Shampoos",
    labelFa: "\u0634\u0627\u0645\u067E\u0648 \u062A\u062E\u0635\u0635\u06CC",
    imageUrl: "/src/assets/images/product_hair_shampoo_1796666246127.jpg",
    enabled: true
  },
  {
    id: "hair_serums",
    filterKind: "category",
    filterValue: "hair_serums",
    labelEn: "Hair Serums",
    labelFa: "\u0633\u0631\u0645 \u0631\u0634\u062F \u0645\u0648",
    imageUrl: "/src/assets/images/product_hair_serum_1796666246205.jpg",
    enabled: true
  },
  {
    id: "hair_masks",
    filterKind: "category",
    filterValue: "hair_masks",
    labelEn: "Hair Masks",
    labelFa: "\u0645\u0627\u0633\u06A9 \u0645\u0648",
    imageUrl: "/src/assets/images/product_hair_mask_1796666246256.jpg",
    enabled: true
  },
  {
    id: "scalp_care",
    filterKind: "category",
    filterValue: "scalp_care",
    labelEn: "Scalp Care",
    labelFa: "\u0645\u0631\u0627\u0642\u0628\u062A \u06A9\u0641 \u0633\u0631",
    imageUrl: "/src/assets/images/product_hair_serum_1796666246205.jpg",
    enabled: true
  }
];
var DEFAULT_STOREFRONT_FILTER_CONFIG = {
  storeTitleFa: "\u0641\u0631\u0648\u0634\u06AF\u0627\u0647 \u0645\u0631\u0627\u0642\u0628\u062A \u067E\u0648\u0633\u062A \u0648 \u0645\u0648",
  storeTitleEn: "Skincare & Hair Store",
  storeSubtitleFa: "",
  storeSubtitleEn: "",
  showPromoBanner: false,
  promoBannerFa: "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u06F1\u06F0\u066A \u0648\u06CC\u0698\u0647 \u0627\u0648\u0644\u06CC\u0646 \u0633\u0641\u0627\u0631\u0634: SCIENCE10",
  promoBannerEn: "Use code SCIENCE10 for 10% off your clinical routine",
  showScienceTab: true,
  showGridColsToggle: true,
  showThemeToggle: false,
  defaultThemeMode: "light",
  showSearchBar: true,
  searchPlaceholderFa: "\u062C\u0633\u062A\u062C\u0648\u06CC \u0645\u062D\u0635\u0648\u0644\u060C \u0628\u0631\u0646\u062F \u06CC\u0627 \u0645\u0627\u062F\u0647 \u0645\u0648\u062B\u0631\u0647\u2026",
  searchPlaceholderEn: "Search products, brands or active ingredients\u2026",
  defaultGridCols: 2,
  defaultSortBy: "recommended",
  showHighlights: true,
  showSkinTypeBar: true,
  showBrandBar: true,
  showCategoryPills: false,
  showAdvancedFilters: true,
  showSortControl: true,
  showCountryFilter: true,
  showSafetyToggles: true,
  showCardBrand: true,
  showCardFlag: true,
  showCardShortDesc: true,
  showCardWishlist: true,
  showCardStockBadge: false,
  buyButtonLabelFa: "\u0627\u0641\u0632\u0648\u062F\u0646 \u0628\u0647 \u0633\u0628\u062F",
  buyButtonLabelEn: "Add to Cart",
  shippingFeeIrr: 65e3,
  freeShippingThresholdIrr: 0,
  enabledSkinTypes: STOREFRONT_SKIN_TYPES.map((s) => s.id),
  enabledConcerns: STOREFRONT_CONCERN_OPTIONS.map((c) => c.id),
  enabledActives: STOREFRONT_ACTIVE_OPTIONS.map((a) => a.id),
  hiddenBrands: [],
  hiddenCountries: [],
  skinTypeOptions: STOREFRONT_SKIN_TYPES,
  concernOptions: STOREFRONT_CONCERN_OPTIONS,
  activeOptions: STOREFRONT_ACTIVE_OPTIONS,
  brandOptions: [],
  categoryOptions: STOREFRONT_CATEGORY_OPTIONS
};
function normalizeStorefrontFilterConfig(raw) {
  const merged = {
    ...DEFAULT_STOREFRONT_FILTER_CONFIG,
    ...raw || {}
  };
  const skinTypeOptions = merged.skinTypeOptions && merged.skinTypeOptions.length > 0 ? merged.skinTypeOptions : STOREFRONT_SKIN_TYPES.map((s) => ({
    ...s,
    enabled: merged.enabledSkinTypes.includes(s.id)
  }));
  const concernOptions = merged.concernOptions && merged.concernOptions.length > 0 ? merged.concernOptions : STOREFRONT_CONCERN_OPTIONS.map((c) => ({
    ...c,
    enabled: merged.enabledConcerns.includes(c.id)
  }));
  const activeOptions = merged.activeOptions && merged.activeOptions.length > 0 ? merged.activeOptions : STOREFRONT_ACTIVE_OPTIONS.map((a) => ({
    ...a,
    enabled: merged.enabledActives.includes(a.id)
  }));
  const categoryOptions = merged.categoryOptions && merged.categoryOptions.length > 0 ? merged.categoryOptions : STOREFRONT_CATEGORY_OPTIONS;
  return {
    storeTitleFa: merged.storeTitleFa ?? DEFAULT_STOREFRONT_FILTER_CONFIG.storeTitleFa,
    storeTitleEn: merged.storeTitleEn ?? DEFAULT_STOREFRONT_FILTER_CONFIG.storeTitleEn,
    storeSubtitleFa: merged.storeSubtitleFa ?? "",
    storeSubtitleEn: merged.storeSubtitleEn ?? "",
    showPromoBanner: merged.showPromoBanner ?? false,
    promoBannerFa: merged.promoBannerFa ?? DEFAULT_STOREFRONT_FILTER_CONFIG.promoBannerFa,
    promoBannerEn: merged.promoBannerEn ?? DEFAULT_STOREFRONT_FILTER_CONFIG.promoBannerEn,
    showScienceTab: merged.showScienceTab ?? true,
    showGridColsToggle: merged.showGridColsToggle ?? true,
    showThemeToggle: false,
    defaultThemeMode: "light",
    showSearchBar: merged.showSearchBar ?? true,
    searchPlaceholderFa: merged.searchPlaceholderFa ?? DEFAULT_STOREFRONT_FILTER_CONFIG.searchPlaceholderFa,
    searchPlaceholderEn: merged.searchPlaceholderEn ?? DEFAULT_STOREFRONT_FILTER_CONFIG.searchPlaceholderEn,
    defaultGridCols: merged.defaultGridCols === 3 ? 3 : 2,
    defaultSortBy: merged.defaultSortBy === "price_asc" || merged.defaultSortBy === "price_desc" ? merged.defaultSortBy : "recommended",
    showHighlights: merged.showHighlights ?? true,
    showSkinTypeBar: merged.showSkinTypeBar ?? true,
    showBrandBar: merged.showBrandBar ?? true,
    showCategoryPills: merged.showCategoryPills ?? false,
    showAdvancedFilters: merged.showAdvancedFilters ?? true,
    showSortControl: merged.showSortControl ?? true,
    showCountryFilter: merged.showCountryFilter ?? true,
    showSafetyToggles: merged.showSafetyToggles ?? true,
    showCardBrand: merged.showCardBrand ?? true,
    showCardFlag: merged.showCardFlag ?? true,
    showCardShortDesc: merged.showCardShortDesc ?? true,
    showCardWishlist: merged.showCardWishlist ?? true,
    showCardStockBadge: merged.showCardStockBadge ?? false,
    buyButtonLabelFa: merged.buyButtonLabelFa ?? DEFAULT_STOREFRONT_FILTER_CONFIG.buyButtonLabelFa,
    buyButtonLabelEn: merged.buyButtonLabelEn ?? DEFAULT_STOREFRONT_FILTER_CONFIG.buyButtonLabelEn,
    shippingFeeIrr: Math.max(0, Math.round(Number(merged.shippingFeeIrr ?? DEFAULT_STOREFRONT_FILTER_CONFIG.shippingFeeIrr ?? 65e3) || 0)),
    freeShippingThresholdIrr: Math.max(0, Math.round(Number(merged.freeShippingThresholdIrr ?? 0) || 0)),
    enabledSkinTypes: skinTypeOptions.filter((s) => s.enabled).map((s) => s.id),
    enabledConcerns: concernOptions.filter((c) => c.enabled).map((c) => c.id),
    enabledActives: activeOptions.filter((a) => a.enabled).map((a) => a.id),
    hiddenBrands: merged.hiddenBrands || [],
    hiddenCountries: merged.hiddenCountries || [],
    skinTypeOptions,
    concernOptions,
    activeOptions,
    brandOptions: merged.brandOptions || [],
    categoryOptions
  };
}

// src/db/seed.ts
import { and, count, eq } from "drizzle-orm";

// src/data/catalogSeedData.ts
var SEED_INGREDIENTS = [
  {
    slug: "niacinamide",
    nameEn: "Niacinamide (Vitamin B3)",
    nameFa: "\u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F (\u0648\u06CC\u062A\u0627\u0645\u06CC\u0646 B3)",
    category: "Barrier & Tone Modulator",
    evidenceLevel: "strong",
    knownConcentrations: "2% \u2013 5% (optimal tolerability; up to 10% for resilient oily skin)",
    suitableConcerns: ["uneven_tone", "pores", "acne", "redness", "dark_spots"],
    contraindications: ["rare_niacin_flush_sensitivity"],
    interactions: ["Generally compatible with retinoids, hyaluronic acid, and ceramides."],
    safetyNotesEn: "Well-tolerated across most skin types including sensitive and pregnancy-safe routines. Concentrations above 5% may occasionally cause mild warmth or stinging on compromised barriers.",
    safetyNotesFa: "\u0628\u0631\u0627\u06CC \u0627\u06A9\u062B\u0631 \u0627\u0646\u0648\u0627\u0639 \u067E\u0648\u0633\u062A \u0627\u0632 \u062C\u0645\u0644\u0647 \u067E\u0648\u0633\u062A \u062D\u0633\u0627\u0633 \u0648 \u062F\u0648\u0631\u0627\u0646 \u0628\u0627\u0631\u062F\u0627\u0631\u06CC \u0633\u0627\u0632\u06AF\u0627\u0631 \u0648 \u0627\u06CC\u0645\u0646 \u0627\u0633\u062A. \u063A\u0644\u0638\u062A\u200C\u0647\u0627\u06CC \u0628\u0627\u0644\u0627\u062A\u0631 \u0627\u0632 \u06F5\u066A \u062F\u0631 \u067E\u0648\u0633\u062A\u200C\u0647\u0627\u06CC \u0628\u0627 \u0633\u062F \u0622\u0633\u06CC\u0628\u200C\u062F\u06CC\u062F\u0647 \u0645\u0645\u06A9\u0646 \u0627\u0633\u062A \u06AF\u0631\u0645\u06CC \u06CC\u0627 \u0633\u0648\u0632\u0634 \u062E\u0641\u06CC\u0641 \u0627\u06CC\u062C\u0627\u062F \u06A9\u0646\u062F.",
    pregnancySafe: true,
    references: [
      {
        source: "PubMed / Dermatologic Surgery",
        title: "Niacinamide: A B vitamin that improves aging facial skin appearance",
        year: 2005,
        url: "https://pubmed.ncbi.nlm.nih.gov/16029679/"
      },
      {
        source: "British Journal of Dermatology",
        title: "The effect of niacinamide on reducing cutaneous pigmentation and suppression of melanosome transfer",
        year: 2002,
        url: "https://pubmed.ncbi.nlm.nih.gov/12100180/"
      }
    ],
    lastVerifiedDate: "2026-10-15"
  },
  {
    slug: "ceramides",
    nameEn: "Ceramides (NP, AP, EOP) & Cholesterol",
    nameFa: "\u0633\u0631\u0627\u0645\u06CC\u062F\u0647\u0627 (NP, AP, EOP) \u0648 \u06A9\u0644\u0633\u062A\u0631\u0648\u0644",
    category: "Barrier Lipid Complex",
    evidenceLevel: "strong",
    knownConcentrations: "Physiological 3:1:1 molar ratio with fatty acids and cholesterol",
    suitableConcerns: ["dryness", "redness", "texture", "sensitivity"],
    contraindications: [],
    interactions: ["Synergistic with glycerin, panthenol, and active retinoids to buffer irritation."],
    safetyNotesEn: "Skin-identical stratum corneum lipids that reinforce barrier cohesion and reduce transepidermal water loss. Safe for daily AM/PM use, sensitive skin, and pregnancy.",
    safetyNotesFa: "\u0644\u06CC\u067E\u06CC\u062F\u0647\u0627\u06CC \u0647\u0645\u200C\u0633\u0627\u062E\u062A \u0628\u0627 \u0644\u0627\u06CC\u0647 \u0634\u0627\u062E\u06CC \u067E\u0648\u0633\u062A \u06A9\u0647 \u0627\u0646\u0633\u062C\u0627\u0645 \u0633\u062F \u062F\u0641\u0627\u0639\u06CC \u0631\u0627 \u062A\u0642\u0648\u06CC\u062A \u06A9\u0631\u062F\u0647 \u0648 \u062A\u0628\u062E\u06CC\u0631 \u0622\u0628 \u0631\u0627 \u06A9\u0627\u0647\u0634 \u0645\u06CC\u200C\u062F\u0647\u0646\u062F. \u0627\u06CC\u0645\u0646 \u0628\u0631\u0627\u06CC \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0631\u0648\u0632\u0627\u0646\u0647\u060C \u067E\u0648\u0633\u062A \u062D\u0633\u0627\u0633 \u0648 \u0628\u0627\u0631\u062F\u0627\u0631\u06CC.",
    pregnancySafe: true,
    references: [
      {
        source: "American Academy of Dermatology (JAAD)",
        title: "Barrier repair therapy in atopic and sensitive skin conditions",
        year: 2018,
        url: "https://pubmed.ncbi.nlm.nih.gov/29601909/"
      }
    ],
    lastVerifiedDate: "2026-10-15"
  },
  {
    slug: "salicylic-acid",
    nameEn: "Salicylic Acid (BHA)",
    nameFa: "\u0633\u0627\u0644\u06CC\u0633\u06CC\u0644\u06CC\u06A9 \u0627\u0633\u06CC\u062F (BHA)",
    category: "Lipid-Soluble Beta Hydroxy Acid",
    evidenceLevel: "strong",
    knownConcentrations: "0.5% \u2013 2.0% in leave-on exfoliants and cleansers",
    suitableConcerns: ["acne", "pores", "texture", "post_acne_marks"],
    contraindications: ["pregnancy", "breastfeeding", "salicylate_allergy", "severely_compromised_barrier"],
    interactions: ["Do not layer simultaneously with leave-on retinoids or high-strength AHAs in the same step to minimize barrier irritation."],
    safetyNotesEn: "Oil-soluble keratolytic effective for follicular congestion. Introduce 2\u20133 nights weekly. Avoid leave-on high-dose salicylic acid during pregnancy as a precautionary rule.",
    safetyNotesFa: "\u0644\u0627\u06CC\u0647\u200C\u0628\u0631\u062F\u0627\u0631 \u0645\u062D\u0644\u0648\u0644 \u062F\u0631 \u0686\u0631\u0628\u06CC \u0628\u0631\u0627\u06CC \u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u0645\u0646\u0627\u0641\u0630 \u0648 \u062C\u0648\u0634. \u0647\u0641\u062A\u0647\u200C\u0627\u06CC \u06F2 \u062A\u0627 \u06F3 \u0634\u0628 \u0628\u0647\u200C\u0635\u0648\u0631\u062A \u062A\u062F\u0631\u06CC\u062C\u06CC \u0648\u0627\u0631\u062F \u0631\u0648\u062A\u06CC\u0646 \u0634\u0648\u062F. \u062F\u0631 \u062F\u0648\u0631\u0627\u0646 \u0628\u0627\u0631\u062F\u0627\u0631\u06CC \u0627\u0632 \u0645\u0635\u0631\u0641 \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0645\u0627\u0646\u062F\u06AF\u0627\u0631 \u0628\u0627 \u062F\u0648\u0632 \u0628\u0627\u0644\u0627 \u067E\u0631\u0647\u06CC\u0632 \u0634\u0648\u062F.",
    pregnancySafe: false,
    references: [
      {
        source: "American Academy of Dermatology (AAD)",
        title: "Guidelines of care for the management of acne vulgaris",
        year: 2024,
        url: "https://pubmed.ncbi.nlm.nih.gov/38300170/"
      }
    ],
    lastVerifiedDate: "2026-11-01"
  },
  {
    slug: "azelaic-acid",
    nameEn: "Azelaic Acid",
    nameFa: "\u0622\u0632\u0644\u0627\u0626\u06CC\u06A9 \u0627\u0633\u06CC\u062F",
    category: "Dicarboxylic Acid",
    evidenceLevel: "strong",
    knownConcentrations: "10% (cosmetic) \u2013 15\u201320% (clinical prescription)",
    suitableConcerns: ["post_acne_marks", "redness", "acne", "dark_spots", "uneven_tone"],
    contraindications: ["known_azelaic_hypersensitivity"],
    interactions: ["Can cause transient tingling if applied directly on damp skin or stacked immediately with BHA/AHA."],
    safetyNotesEn: "Multifunctional soothing and tone-evening molecule suitable for blemish-prone and redness-prone skin. Generally regarded as pregnancy-compatible when cleared by a clinician.",
    safetyNotesFa: "\u062A\u0631\u06A9\u06CC\u0628 \u0686\u0646\u062F\u06A9\u0627\u0631\u0647 \u0628\u0631\u0627\u06CC \u06A9\u0627\u0647\u0634 \u0644\u06A9\u200C\u0647\u0627\u06CC \u067E\u0633 \u0627\u0632 \u062C\u0648\u0634 \u0648 \u0642\u0631\u0645\u0632\u06CC \u067E\u0648\u0633\u062A. \u0645\u0639\u0645\u0648\u0644\u0627\u064B \u062F\u0631 \u062F\u0648\u0631\u0627\u0646 \u0628\u0627\u0631\u062F\u0627\u0631\u06CC \u0627\u06CC\u0645\u0646\u200C\u062A\u0631 \u0627\u0632 \u0631\u062A\u06CC\u0646\u0648\u0626\u06CC\u062F\u0647\u0627 \u0627\u0633\u062A (\u0628\u0627 \u0647\u0645\u0627\u0647\u0646\u06AF\u06CC \u067E\u0632\u0634\u06A9).",
    pregnancySafe: true,
    references: [
      {
        source: "NICE / Cochrane Dermatology",
        title: "Topical azelaic acid for mild-to-moderate inflammatory blemishes and post-inflammatory erythema",
        year: 2021,
        url: "https://pubmed.ncbi.nlm.nih.gov/33978979/"
      }
    ],
    lastVerifiedDate: "2026-10-20"
  },
  {
    slug: "zinc-oxide",
    nameEn: "Non-Nano Zinc Oxide & Titanium Dioxide",
    nameFa: "\u0632\u06CC\u0646\u06A9 \u0627\u06A9\u0633\u0627\u06CC\u062F \u063A\u06CC\u0631\u0646\u0627\u0646\u0648 \u0648 \u062F\u06CC\u200C\u0627\u06A9\u0633\u06CC\u062F \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645",
    category: "Broad-Spectrum Mineral UV Filter",
    evidenceLevel: "strong",
    knownConcentrations: "15% \u2013 22% Zinc Oxide for broad-spectrum UVA/UVB photoprotection",
    suitableConcerns: ["dark_spots", "post_acne_marks", "redness", "uneven_tone"],
    contraindications: [],
    interactions: ["No active conflicts; essential final morning step before UV exposure."],
    safetyNotesEn: "Physical UV filter ideal for reactive, post-procedure, and hyperpigmentation-prone skin. Apply two-finger length amount every morning and reapply every 2 hours outdoors.",
    safetyNotesFa: "\u0641\u06CC\u0644\u062A\u0631 \u0641\u06CC\u0632\u06CC\u06A9\u06CC \u0627\u06CC\u0645\u0646 \u0628\u0631\u0627\u06CC \u067E\u0648\u0633\u062A\u200C\u0647\u0627\u06CC \u062D\u0633\u0627\u0633 \u0648 \u0645\u0633\u062A\u0639\u062F \u0644\u06A9. \u0647\u0631 \u0635\u0628\u062D \u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u062F\u0648 \u0628\u0646\u062F \u0627\u0646\u06AF\u0634\u062A \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0648 \u062F\u0631 \u0641\u0636\u0627\u06CC \u0628\u0627\u0632 \u0647\u0631 \u06F2 \u0633\u0627\u0639\u062A \u062A\u0645\u062F\u06CC\u062F \u0634\u0648\u062F.",
    pregnancySafe: true,
    references: [
      {
        source: "American Academy of Dermatology",
        title: "Sunscreen FAQs and broad-spectrum photoprotection guidelines",
        year: 2024
      }
    ],
    lastVerifiedDate: "2026-11-05"
  },
  {
    slug: "panthenol",
    nameEn: "Panthenol (Provitamin B5)",
    nameFa: "\u067E\u0627\u0646\u062A\u0646\u0648\u0644 (\u067E\u0631\u0648\u0648\u06CC\u062A\u0627\u0645\u06CC\u0646 B5)",
    category: "Humectant & Soothing Agent",
    evidenceLevel: "moderate",
    knownConcentrations: "1% \u2013 5%",
    suitableConcerns: ["dryness", "redness", "sensitivity", "texture"],
    contraindications: [],
    interactions: ["Compatible with all skincare actives; supports recovery on rest days."],
    safetyNotesEn: "Binds water in the outer epidermis and calms transient dryness from exfoliating or acne routines.",
    safetyNotesFa: "\u0631\u0637\u0648\u0628\u062A \u0631\u0627 \u062F\u0631 \u0644\u0627\u06CC\u0647 \u0628\u06CC\u0631\u0648\u0646\u06CC \u067E\u0648\u0633\u062A \u0646\u06AF\u0647 \u0645\u06CC\u200C\u062F\u0627\u0631\u062F \u0648 \u062E\u0634\u06A9\u06CC \u0646\u0627\u0634\u06CC \u0627\u0632 \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u0641\u0639\u0627\u0644 \u0631\u0627 \u0622\u0631\u0627\u0645 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    pregnancySafe: true,
    references: [
      {
        source: "Journal of Dermatological Treatment",
        title: "Dexpanthenol in skin barrier recovery and hydration",
        year: 2017,
        url: "https://pubmed.ncbi.nlm.nih.gov/28503966/"
      }
    ],
    lastVerifiedDate: "2026-10-12"
  },
  {
    slug: "retinaldehyde",
    nameEn: "Encapsulated Retinaldehyde (0.05%)",
    nameFa: "\u0631\u062A\u06CC\u0646\u0627\u0644\u062F\u0647\u06CC\u062F \u06A9\u067E\u0633\u0648\u0644\u0647\u200C\u0634\u062F\u0647 (\u06F0.\u06F0\u06F5\u066A)",
    category: "Vitamin A Derivative (Retinoid)",
    evidenceLevel: "strong",
    knownConcentrations: "0.05% \u2013 0.1% encapsulated retinaldehyde",
    suitableConcerns: ["texture", "acne", "dark_spots", "uneven_tone"],
    contraindications: ["pregnancy", "breastfeeding", "high_sensitivity", "rosacea_flare"],
    interactions: ["Never layer with salicylic acid, glycolic acid, or benzoyl peroxide on the same evening."],
    safetyNotesEn: "Strictly contraindicated during pregnancy and breastfeeding. Introduce gradually 2 nights per week and pair with ceramide moisturizer.",
    safetyNotesFa: "\u0645\u0635\u0631\u0641 \u0622\u0646 \u062F\u0631 \u062F\u0648\u0631\u0627\u0646 \u0628\u0627\u0631\u062F\u0627\u0631\u06CC \u0648 \u0634\u06CC\u0631\u062F\u0647\u06CC \u0627\u06A9\u06CC\u062F\u0627\u064B \u0645\u0645\u0646\u0648\u0639 \u0627\u0633\u062A. \u0628\u0647\u200C\u0635\u0648\u0631\u062A \u062A\u062F\u0631\u06CC\u062C\u06CC (\u06F2 \u0634\u0628 \u062F\u0631 \u0647\u0641\u062A\u0647) \u0647\u0645\u0631\u0627\u0647 \u0628\u0627 \u0645\u0631\u0637\u0648\u0628\u200C\u06A9\u0646\u0646\u062F\u0647 \u0633\u0631\u0627\u0645\u06CC\u062F\u06CC \u0634\u0631\u0648\u0639 \u0634\u0648\u062F.",
    pregnancySafe: false,
    references: [
      {
        source: "PubMed / Clinical Interventions in Aging",
        title: "Retinoids in photoaging and epidermal renewal",
        year: 2019,
        url: "https://pubmed.ncbi.nlm.nih.gov/31190814/"
      }
    ],
    lastVerifiedDate: "2026-10-28"
  },
  {
    slug: "tranexamic-acid",
    nameEn: "Tranexamic Acid + Alpha Arbutin",
    nameFa: "\u062A\u0631\u0627\u0646\u06AF\u0632\u0627\u0645\u06CC\u06A9 \u0627\u0633\u06CC\u062F + \u0622\u0644\u0641\u0627 \u0622\u0631\u0628\u0648\u062A\u06CC\u0646",
    category: "Pigmentation Pathway Modulator",
    evidenceLevel: "moderate",
    knownConcentrations: "2% \u2013 5% Tranexamic Acid; 1% \u2013 2% Alpha Arbutin",
    suitableConcerns: ["dark_spots", "post_acne_marks", "uneven_tone"],
    contraindications: ["pregnancy_caution"],
    interactions: ["Requires strict daily broad-spectrum sunscreen to maintain results."],
    safetyNotesEn: "Targets visible dark spots and post-blemish marks with gentle non-hydroquinone pathways.",
    safetyNotesFa: "\u0644\u06A9\u200C\u0647\u0627\u06CC \u062A\u06CC\u0631\u0647 \u0648 \u062C\u0627\u06CC \u062C\u0648\u0634 \u0631\u0627 \u0628\u062F\u0648\u0646 \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u0647\u06CC\u062F\u0631\u0648\u06A9\u06CC\u0646\u0648\u0646\u06CC \u0628\u0647\u200C\u0622\u0631\u0627\u0645\u06CC \u0647\u062F\u0641 \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u062F\u0647\u062F \u0648 \u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u0645\u0635\u0631\u0641 \u0645\u0646\u0638\u0645 \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0627\u0633\u062A.",
    pregnancySafe: false,
    references: [
      {
        source: "Journal of Drugs in Dermatology",
        title: "Topical tranexamic acid for melasma and hyperpigmentation",
        year: 2020,
        url: "https://pubmed.ncbi.nlm.nih.gov/32550693/"
      }
    ],
    lastVerifiedDate: "2026-10-18"
  },
  {
    slug: "biotinyl-peptides",
    nameEn: "Biotinyl Tripeptide-1 & Caffeine Complex",
    nameFa: "\u067E\u067E\u062A\u06CC\u062F \u0628\u06CC\u0648\u062A\u06CC\u0646\u06CC\u0644 \u0648 \u06A9\u0627\u0641\u0626\u06CC\u0646 \u062A\u0642\u0648\u06CC\u062A\u06CC",
    category: "Follicle Density & Hair Growth Support",
    evidenceLevel: "moderate",
    knownConcentrations: "2% \u2013 3% Peptide Complex + 1% Caffeine",
    suitableConcerns: ["hair_thinning", "hair_damage", "scalp_dryness"],
    contraindications: [],
    interactions: ["Non-greasy leave-on scalp active; compatible with gentle amino shampoos and scalp exfoliation."],
    safetyNotesEn: "Supports scalp microcirculation and helps anchor fragile hair roots without hormone-disrupting actives. Safe for daily leave-on use.",
    safetyNotesFa: "\u06AF\u0631\u062F\u0634 \u062E\u0648\u0646 \u0633\u0637\u062D\u06CC \u06A9\u0641 \u0633\u0631 \u0631\u0627 \u062A\u0642\u0648\u06CC\u062A \u06A9\u0631\u062F\u0647 \u0648 \u0628\u0647 \u0627\u0633\u062A\u062D\u06A9\u0627\u0645 \u0631\u06CC\u0634\u0647 \u0645\u0648 \u0628\u062F\u0648\u0646 \u0627\u06CC\u062C\u0627\u062F \u0686\u0631\u0628\u06CC \u06CC\u0627 \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u0647\u0648\u0631\u0645\u0648\u0646\u06CC \u06A9\u0645\u06A9 \u0645\u06CC\u200C\u06A9\u0646\u062F. \u0627\u06CC\u0645\u0646 \u0628\u0631\u0627\u06CC \u0645\u0635\u0631\u0641 \u0631\u0648\u0632\u0627\u0646\u0647.",
    pregnancySafe: true,
    references: [
      {
        source: "International Journal of Trichology",
        title: "Peptides and caffeine modulation in follicular vitality and scalp comfort",
        year: 2021
      }
    ],
    lastVerifiedDate: "2026-11-10"
  },
  {
    slug: "rosemary-scalp",
    nameEn: "Rosemary Leaf Extract & Piroctone Olamine",
    nameFa: "\u0639\u0635\u0627\u0631\u0647 \u0631\u0632\u0645\u0627\u0631\u06CC \u0648 \u067E\u06CC\u0631\u0648\u06A9\u062A\u0648\u0646 \u0627\u0648\u0644\u0627\u0645\u06CC\u0646",
    category: "Scalp Microbiome & Sebum Balancer",
    evidenceLevel: "moderate",
    knownConcentrations: "1% \u2013 2% Botanical Rosemary + 0.5% Piroctone Olamine",
    suitableConcerns: ["scalp_oiliness", "hair_thinning", "scalp_dryness"],
    contraindications: [],
    interactions: ["Gentle sulfate-free cleansing pair; avoid mixing with strong leave-on facial retinoids on scalp."],
    safetyNotesEn: "Balances excess scalp oil and visible flaking while calming scalp sensitivity without stripping natural hair lipids.",
    safetyNotesFa: "\u0686\u0631\u0628\u06CC \u0627\u0636\u0627\u0641\u06CC \u0648 \u067E\u0648\u0633\u062A\u0647\u200C\u0631\u06CC\u0632\u06CC \u06A9\u0641 \u0633\u0631 \u0631\u0627 \u0645\u062A\u0639\u0627\u062F\u0644 \u06A9\u0631\u062F\u0647 \u0648 \u0628\u062F\u0648\u0646 \u062E\u0634\u06A9 \u06A9\u0631\u062F\u0646 \u0633\u0627\u0642\u0647 \u0645\u0648\u060C \u067E\u0648\u0633\u062A \u0633\u0631 \u0631\u0627 \u0622\u0631\u0627\u0645 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    pregnancySafe: true,
    references: [
      {
        source: "SKINmed Journal",
        title: "Rosemary oil and botanical scalp tonics in soothing scalp balance",
        year: 2015,
        url: "https://pubmed.ncbi.nlm.nih.gov/25842469/"
      }
    ],
    lastVerifiedDate: "2026-11-10"
  },
  {
    slug: "keratin-ceramide-hair",
    nameEn: "Hydrolyzed Keratin & Ceramide NG",
    nameFa: "\u06A9\u0631\u0627\u062A\u06CC\u0646 \u0647\u06CC\u062F\u0631\u0648\u0644\u06CC\u0632\u0634\u062F\u0647 \u0648 \u0633\u0631\u0627\u0645\u06CC\u062F \u0645\u0648",
    category: "Cuticle Repair Lipid Matrix",
    evidenceLevel: "strong",
    knownConcentrations: "2% Hydrolyzed Keratin + 1% Ceramide NG + Argan Squalane",
    suitableConcerns: ["hair_damage", "scalp_dryness"],
    contraindications: [],
    interactions: ["Apply mainly along mid-lengths and ends to smooth split cuticles without weighing down roots."],
    safetyNotesEn: "Rebuilds porous hair cuticles damaged by heat styling or coloring, restoring elasticity and glass-like shine.",
    safetyNotesFa: "\u06A9\u0648\u062A\u06CC\u06A9\u0648\u0644\u200C\u0647\u0627\u06CC \u0622\u0633\u06CC\u0628\u200C\u062F\u06CC\u062F\u0647 \u062F\u0631 \u0627\u062B\u0631 \u062D\u0631\u0627\u0631\u062A \u0648 \u0631\u0646\u06AF \u0645\u0648 \u0631\u0627 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u06A9\u0631\u062F\u0647 \u0648 \u062F\u0631\u062E\u0634\u0634 \u0648 \u0644\u0637\u0627\u0641\u062A \u0627\u0628\u0631\u06CC\u0634\u0645\u06CC \u0628\u0647 \u0633\u0627\u0642\u0647 \u0645\u0648 \u0628\u0627\u0632\u0645\u06CC\u200C\u06AF\u0631\u062F\u0627\u0646\u062F.",
    pregnancySafe: true,
    references: [
      {
        source: "Journal of Cosmetic Dermatology",
        title: "Ceramides and hydrolyzed proteins in hair cuticle lipid restoration",
        year: 2020
      }
    ],
    lastVerifiedDate: "2026-11-10"
  }
];
var SEED_PRODUCTS = [
  {
    sku: "BT-CLN-001",
    nameEn: "Velvet Amino Silk Cleanser",
    nameFa: "\u0634\u0648\u06CC\u0646\u062F\u0647 \u0645\u062E\u0645\u0644\u06CC \u0622\u0645\u06CC\u0646\u0648 \u0627\u0628\u0631\u06CC\u0634\u0645",
    shortDescEn: "Ultra-gentle sulfate-free amino cleanser with 2% Panthenol for soft barrier comfort.",
    shortDescFa: "\u0698\u0644 \u0634\u0633\u062A\u0634\u0648\u06CC \u0628\u0633\u06CC\u0627\u0631 \u0645\u0644\u0627\u06CC\u0645 \u0628\u062F\u0648\u0646 \u0633\u0648\u0644\u0641\u0627\u062A \u0628\u0627 \u06F2\u066A \u067E\u0627\u0646\u062A\u0646\u0648\u0644 \u0628\u0631\u0627\u06CC \u067E\u0627\u06A9\u06CC\u0632\u06AF\u06CC \u0628\u062F\u0648\u0646 \u062E\u0634\u06A9\u06CC.",
    longDescEn: "Formulated at skin-friendly pH 5.5 using mild amino surfactants, provitamin B5, and skin-identical ceramide NP. Effortlessly dissolves daily sunscreen and excess sebum while preserving natural epidermal lipids and preventing post-wash tightness.",
    longDescFa: "\u0641\u0631\u0645\u0648\u0644\u0647\u200C\u0634\u062F\u0647 \u0628\u0627 pH \u0641\u06CC\u0632\u06CC\u0648\u0644\u0648\u0698\u06CC\u06A9 \u06F5.\u06F5 \u0648 \u0633\u0648\u0631\u0641\u06A9\u062A\u0627\u0646\u062A\u200C\u0647\u0627\u06CC \u0622\u0645\u06CC\u0646\u0648\u0627\u0633\u06CC\u062F\u06CC \u0645\u0644\u0627\u06CC\u0645 \u0628\u0647 \u0647\u0645\u0631\u0627\u0647 \u067E\u0627\u0646\u062A\u0646\u0648\u0644 \u0648 \u0633\u0631\u0627\u0645\u06CC\u062F NP\u061B \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0648 \u0622\u0644\u0648\u062F\u06AF\u06CC \u0631\u0648\u0632\u0627\u0646\u0647 \u0631\u0627 \u0628\u062F\u0648\u0646 \u0622\u0633\u06CC\u0628 \u0628\u0647 \u0633\u062F \u062F\u0641\u0627\u0639\u06CC \u067E\u0648\u0633\u062A \u067E\u0627\u06A9 \u06A9\u0631\u062F\u0647 \u0648 \u062D\u0633 \u0644\u0637\u0627\u0641\u062A \u0648 \u06A9\u0634\u0633\u0627\u0646\u06CC \u0637\u0628\u06CC\u0639\u06CC \u067E\u0648\u0633\u062A \u0631\u0627 \u062D\u0641\u0638 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    originCountry: "KR",
    brand: "Beauty\u2019T Lab",
    category: "cleansers",
    imageUrl: "/src/assets/images/product_cleanser_silk_1796660037992.jpg",
    fullIngredients: ["Aqua", "Sodium Cocoyl Glycinate", "Glycerin", "Panthenol", "Allantoin", "Ceramide NP", "Betaine"],
    activeIngredients: [
      { name: "Panthenol (Provitamin B5)", concentration: "2.0%", slug: "panthenol" },
      { name: "Ceramide NP", concentration: "0.2%", slug: "ceramides" }
    ],
    skinSuitability: ["dry", "normal", "combination", "sensitive", "oily"],
    intendedConcerns: ["dryness", "sensitivity", "redness", "acne"],
    applicationMethodEn: "Massage gently onto damp facial skin for 45 seconds using lukewarm water, then rinse thoroughly and pat dry with a clean towel.",
    applicationMethodFa: "\u0631\u0648\u06CC \u067E\u0648\u0633\u062A \u0645\u0631\u0637\u0648\u0628 \u0635\u0648\u0631\u062A \u0628\u0647 \u0645\u062F\u062A \u06F4\u06F5 \u062B\u0627\u0646\u06CC\u0647 \u0628\u0627 \u0622\u0628 \u0648\u0644\u0631\u0645 \u0628\u0647\u200C\u0622\u0631\u0627\u0645\u06CC \u0645\u0627\u0633\u0627\u0698 \u062F\u0647\u06CC\u062F\u060C \u0633\u067E\u0633 \u06A9\u0627\u0645\u0644 \u0622\u0628\u06A9\u0634\u06CC \u0648 \u0628\u0627 \u062D\u0648\u0644\u0647 \u062A\u0645\u06CC\u0632 \u062E\u0634\u06A9 \u06A9\u0646\u06CC\u062F.",
    quantityEn: "1\u20132 pumps (almond size)",
    quantityFa: "\u06F1 \u062A\u0627 \u06F2 \u067E\u0645\u067E (\u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06CC\u06A9 \u0628\u0627\u062F\u0627\u0645)",
    frequency: "daily_am_pm",
    waitingSeconds: 0,
    warningsEn: "Avoid direct eye contact. Discontinue if persistent stinging occurs.",
    warningsFa: "\u0627\u0632 \u062A\u0645\u0627\u0633 \u0645\u0633\u062A\u0642\u06CC\u0645 \u0628\u0627 \u0686\u0634\u0645 \u062E\u0648\u062F\u062F\u0627\u0631\u06CC \u06A9\u0646\u06CC\u062F. \u062F\u0631 \u0635\u0648\u0631\u062A \u0633\u0648\u0632\u0634 \u0645\u062F\u0627\u0648\u0645 \u0645\u0635\u0631\u0641 \u0631\u0627 \u0645\u062A\u0648\u0642\u0641 \u06A9\u0646\u06CC\u062F.",
    contraindicatedFlags: [],
    priceUsd: 2400,
    priceIrr: 165e4,
    variants: [
      { label: "150 ml", sizeMl: 150, priceUsd: 2400, priceIrr: 165e4, stock: 42 },
      { label: "250 ml", sizeMl: 250, priceUsd: 3400, priceIrr: 23e5, stock: 20 }
    ],
    stock: 42,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-SRM-002",
    nameEn: "Niacinamide 4% + Zinc Barrier Serum",
    nameFa: "\u0633\u0631\u0645 \u0633\u062F \u062F\u0641\u0627\u0639\u06CC \u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F \u06F4\u066A \u0648 \u0632\u06CC\u0646\u06A9",
    shortDescEn: "Clinical 4% Niacinamide & Zinc PCA serum to refine pores and calm redness.",
    shortDescFa: "\u0633\u0631\u0645 \u0645\u062A\u0639\u0627\u062F\u0644\u200C\u06A9\u0646\u0646\u062F\u0647 \u0645\u0646\u0627\u0641\u0630 \u0648 \u06A9\u0646\u062A\u0631\u0644 \u0686\u0631\u0628\u06CC \u0628\u0627 \u06F4\u066A \u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F\u060C \u0632\u06CC\u0646\u06A9 PCA \u0648 \u0645\u0627\u062F\u06A9\u0627\u0633\u0648\u0632\u0627\u06CC\u062F.",
    longDescEn: "Calibrated at the clinically optimal 4% Niacinamide concentration paired with 1% Zinc PCA, Centella Madecassoside, and Sodium Hyaluronate. Helps balance T-zone oil output, visibly tighten enlarged pores, fade post-blemish marks, and strengthen barrier resilience without irritation.",
    longDescFa: "\u0628\u0627 \u063A\u0644\u0638\u062A \u0628\u0627\u0644\u06CC\u0646\u06CC \u0648 \u0627\u06CC\u0645\u0646 \u06F4\u066A \u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F \u0647\u0645\u0631\u0627\u0647 \u0628\u0627 \u0632\u06CC\u0646\u06A9 PCA \u0648 \u0639\u0635\u0627\u0631\u0647 \u0633\u0646\u062A\u0644\u0627\u060C \u062A\u0631\u0634\u062D \u0686\u0631\u0628\u06CC \u0646\u0627\u062D\u06CC\u0647 T \u0631\u0627 \u0645\u062A\u0639\u0627\u062F\u0644 \u06A9\u0631\u062F\u0647\u060C \u0638\u0627\u0647\u0631 \u0645\u0646\u0627\u0641\u0630 \u0628\u0627\u0632 \u0631\u0627 \u06A9\u0627\u0647\u0634 \u0645\u06CC\u200C\u062F\u0647\u062F\u060C \u0644\u06A9\u200C\u0647\u0627\u06CC \u062C\u0627\u06CC \u062C\u0648\u0634 \u0631\u0627 \u06A9\u0645\u0631\u0646\u06AF \u0645\u06CC\u200C\u06A9\u0646\u062F \u0648 \u0642\u0631\u0645\u0632\u06CC \u067E\u0648\u0633\u062A \u0631\u0627 \u0628\u062F\u0648\u0646 \u0627\u06CC\u062C\u0627\u062F \u062A\u062D\u0631\u06CC\u06A9 \u062A\u0633\u06A9\u06CC\u0646 \u0645\u06CC\u200C\u062F\u0647\u062F.",
    originCountry: "KR",
    brand: "Beauty\u2019T Lab",
    category: "serums",
    imageUrl: "/src/assets/images/product_serum_niacinamide_1796660038446.jpg",
    fullIngredients: ["Aqua", "Niacinamide", "Pentylene Glycol", "Zinc PCA", "Panthenol", "Madecassoside", "Sodium Hyaluronate"],
    activeIngredients: [
      { name: "Niacinamide", concentration: "4.0%", slug: "niacinamide" },
      { name: "Panthenol", concentration: "2.0%", slug: "panthenol" }
    ],
    skinSuitability: ["oily", "combination", "normal", "sensitive"],
    intendedConcerns: ["pores", "uneven_tone", "acne", "redness", "post_acne_marks"],
    applicationMethodEn: "Apply evenly across clean, slightly damp skin before moisturizer. Press gently into the T-zone and cheeks.",
    applicationMethodFa: "\u0631\u0648\u06CC \u067E\u0648\u0633\u062A \u062A\u0645\u06CC\u0632 \u0648 \u06A9\u0645\u06CC \u0645\u0631\u0637\u0648\u0628 \u067E\u06CC\u0634 \u0627\u0632 \u0645\u0631\u0637\u0648\u0628\u200C\u06A9\u0646\u0646\u062F\u0647 \u067E\u062E\u0634 \u06A9\u0646\u06CC\u062F \u0648 \u0628\u0647\u200C\u0622\u0631\u0627\u0645\u06CC \u0631\u0648\u06CC \u0646\u0627\u062D\u06CC\u0647 T \u0648 \u06AF\u0648\u0646\u0647\u200C\u0647\u0627 \u0636\u0631\u0628\u0647 \u0628\u0632\u0646\u06CC\u062F.",
    quantityEn: "3\u20134 drops",
    quantityFa: "\u06F3 \u062A\u0627 \u06F4 \u0642\u0637\u0631\u0647",
    frequency: "daily_am_pm",
    waitingSeconds: 45,
    warningsEn: "For external cosmetic use only. Perform a 24-hour patch test on inner forearm if highly reactive.",
    warningsFa: "\u0641\u0642\u0637 \u0628\u0631\u0627\u06CC \u0645\u0635\u0631\u0641 \u062E\u0627\u0631\u062C\u06CC. \u062F\u0631 \u067E\u0648\u0633\u062A\u200C\u0647\u0627\u06CC \u0628\u0633\u06CC\u0627\u0631 \u062D\u0633\u0627\u0633 \u067E\u06CC\u0634 \u0627\u0632 \u0645\u0635\u0631\u0641 \u0631\u0648\u06CC \u0633\u0627\u0639\u062F \u062A\u0633\u062A \u0634\u0648\u062F.",
    contraindicatedFlags: [],
    priceUsd: 3200,
    priceIrr: 22e5,
    variants: [
      { label: "30 ml", sizeMl: 30, priceUsd: 3200, priceIrr: 22e5, stock: 35 },
      { label: "50 ml", sizeMl: 50, priceUsd: 4600, priceIrr: 315e4, stock: 16 }
    ],
    stock: 35,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-MOI-003",
    nameEn: "Triple Ceramide Recovery Cream",
    nameFa: "\u06A9\u0631\u0645 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC\u200C\u06A9\u0646\u0646\u062F\u0647 \u0633\u0647\u200C\u06AF\u0627\u0646\u0647 \u0633\u0631\u0627\u0645\u06CC\u062F",
    shortDescEn: "Physiological 3:1:1 ceramide barrier cream locking in deep overnight hydration.",
    shortDescFa: "\u06A9\u0631\u0645 \u062A\u0631\u0645\u06CC\u0645\u200C\u06A9\u0646\u0646\u062F\u0647 \u0633\u062F \u062F\u0641\u0627\u0639\u06CC \u0628\u0627 \u06A9\u0645\u067E\u0644\u06A9\u0633 \u06F3 \u06AF\u0627\u0646\u0647 \u0633\u0631\u0627\u0645\u06CC\u062F\u060C \u0627\u0633\u06A9\u0648\u0627\u0644\u0627\u0646 \u0648 \u06A9\u0644\u0633\u062A\u0631\u0648\u0644.",
    longDescEn: "Powered by biomimetic Ceramides NP, AP, and EOP combined with cholesterol and plant squalane to mirror healthy skin lipids. Rapidly comforts flaky, tight, or sensitized complexions and buffers potential dryness from active night treatments.",
    longDescFa: "\u062A\u0631\u06A9\u06CC\u0628\u06CC \u0647\u0645\u200C\u0633\u0627\u062E\u062A \u0628\u0627 \u0644\u06CC\u067E\u06CC\u062F\u0647\u0627\u06CC \u0637\u0628\u06CC\u0639\u06CC \u067E\u0648\u0633\u062A \u0634\u0627\u0645\u0644 \u0633\u0631\u0627\u0645\u06CC\u062F\u0647\u0627\u06CC NP\u060C AP \u0648 EOP \u062F\u0631 \u06A9\u0646\u0627\u0631 \u0627\u0633\u06A9\u0648\u0627\u0644\u0627\u0646 \u0648 \u067E\u0627\u0646\u062A\u0646\u0648\u0644 \u06A9\u0647 \u0633\u062F \u0631\u0637\u0648\u0628\u062A\u06CC \u067E\u0648\u0633\u062A \u0631\u0627 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u06A9\u0631\u062F\u0647\u060C \u067E\u0648\u0633\u062A\u0647\u200C\u0631\u06CC\u0632\u06CC \u0648 \u06A9\u0634\u06CC\u062F\u06AF\u06CC \u0631\u0627 \u0628\u0631\u0637\u0631\u0641 \u0645\u06CC\u200C\u06A9\u0646\u062F \u0648 \u0627\u0632 \u062A\u0628\u062E\u06CC\u0631 \u0622\u0628 \u0637\u06CC \u0634\u0628 \u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u0645\u06CC\u200C\u0646\u0645\u0627\u06CC\u062F.",
    originCountry: "FR",
    brand: "Beauty\u2019T Lab",
    category: "moisturizers",
    imageUrl: "/src/assets/images/product_moisturizer_ceramide_1796660038857.jpg",
    fullIngredients: ["Aqua", "Caprylic/Capric Triglyceride", "Glycerin", "Squalane", "Ceramide NP", "Ceramide AP", "Ceramide EOP", "Cholesterol", "Panthenol"],
    activeIngredients: [
      { name: "Ceramides 3:1:1 Complex", concentration: "3.0%", slug: "ceramides" },
      { name: "Panthenol", concentration: "1.5%", slug: "panthenol" }
    ],
    skinSuitability: ["dry", "sensitive", "combination", "normal"],
    intendedConcerns: ["dryness", "redness", "sensitivity", "texture"],
    applicationMethodEn: "Warm a pearl-sized amount between fingertips and press smoothly over face and neck after serums.",
    applicationMethodFa: "\u0645\u0642\u062F\u0627\u0631\u06CC \u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06CC\u06A9 \u0645\u0631\u0648\u0627\u0631\u06CC\u062F \u0631\u0627 \u0628\u06CC\u0646 \u0627\u0646\u06AF\u0634\u062A\u0627\u0646 \u06AF\u0631\u0645 \u06A9\u0631\u062F\u0647 \u0648 \u067E\u0633 \u0627\u0632 \u0633\u0631\u0645 \u0631\u0648\u06CC \u0635\u0648\u0631\u062A \u0648 \u06AF\u0631\u062F\u0646 \u067E\u062E\u0634 \u06A9\u0646\u06CC\u062F.",
    quantityEn: "Pea to pearl size (1.2 g)",
    quantityFa: "\u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06CC\u06A9 \u0646\u062E\u0648\u062F \u062A\u0627 \u0645\u0631\u0648\u0627\u0631\u06CC\u062F (\u06F1.\u06F2 \u06AF\u0631\u0645)",
    frequency: "daily_am_pm",
    waitingSeconds: 60,
    warningsEn: "Fragrance-free, essential-oil-free formulation.",
    warningsFa: "\u0641\u0631\u0645\u0648\u0644\u0627\u0633\u06CC\u0648\u0646 \u0628\u062F\u0648\u0646 \u0639\u0637\u0631 \u0648 \u0627\u0633\u0627\u0646\u0633\u200C\u0647\u0627\u06CC \u062D\u0633\u0627\u0633\u06CC\u062A\u200C\u0632\u0627.",
    contraindicatedFlags: [],
    priceUsd: 3600,
    priceIrr: 245e4,
    variants: [
      { label: "50 ml", sizeMl: 50, priceUsd: 3600, priceIrr: 245e4, stock: 28 }
    ],
    stock: 28,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-SPF-004",
    nameEn: "Mineral Sheer Defense Fluid SPF 50+",
    nameFa: "\u0641\u0644\u0648\u0626\u06CC\u062F \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0645\u06CC\u0646\u0631\u0627\u0644 \u0634\u0641\u0627\u0641 SPF 50+",
    shortDescEn: "Weightless non-nano 18% Zinc Oxide SPF 50+ fluid with zero white cast.",
    shortDescFa: "\u0641\u0644\u0648\u0626\u06CC\u062F \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0641\u06CC\u0632\u06CC\u06A9\u06CC \u0633\u0628\u06A9 \u0628\u0627 \u0632\u06CC\u0646\u06A9 \u0627\u06A9\u0633\u0627\u06CC\u062F \u063A\u06CC\u0631\u0646\u0627\u0646\u0648 \u0648 \u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F \u0628\u062F\u0648\u0646 \u0631\u062F \u0633\u0641\u06CC\u062F\u06CC.",
    longDescEn: "Broad-spectrum UVA/UVB mineral protection engineered with micronized non-nano Zinc Oxide, soothing Bisabolol, and 2% Niacinamide. Leaves an invisible satin glass finish under makeup and protects hyperpigmentation-prone and sensitive skin.",
    longDescFa: "\u0645\u062D\u0627\u0641\u0638\u062A \u0637\u06CC\u0641\u200C\u06AF\u0633\u062A\u0631\u062F\u0647 UVA \u0648 UVB \u0628\u0627 \u06F1\u06F8\u066A \u0632\u06CC\u0646\u06A9 \u0627\u06A9\u0633\u0627\u06CC\u062F \u063A\u06CC\u0631\u0646\u0627\u0646\u0648\u060C \u0628\u06CC\u0632\u0627\u0628\u0648\u0644\u0648\u0644 \u0622\u0631\u0627\u0645\u200C\u0628\u062E\u0634 \u0648 \u06F2\u066A \u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F. \u0628\u0627\u0641\u062A\u06CC \u0628\u0633\u06CC\u0627\u0631 \u0633\u0628\u06A9 \u0648 \u0628\u062F\u0648\u0646 \u0686\u0631\u0628\u06CC \u0628\u0627 \u062C\u0630\u0628 \u0633\u0631\u06CC\u0639 \u0648 \u0628\u062F\u0648\u0646 \u0631\u062F \u0633\u0641\u06CC\u062F\u06CC \u06A9\u0647 \u0628\u0631\u0627\u06CC \u067E\u0648\u0633\u062A\u200C\u0647\u0627\u06CC \u062D\u0633\u0627\u0633 \u0648 \u0645\u0633\u062A\u0639\u062F \u0644\u06A9 \u0627\u06CC\u062F\u0647\u200C\u0622\u0644 \u0627\u0633\u062A.",
    originCountry: "KR",
    brand: "Beauty\u2019T Lab",
    category: "sunscreens",
    imageUrl: "/src/assets/images/product_sunscreen_fluid_1796660039531.jpg",
    fullIngredients: ["Aqua", "Zinc Oxide 18%", "Coco-Caprylate", "Squalane", "Niacinamide", "Bisabolol", "Tocopherol"],
    activeIngredients: [
      { name: "Non-Nano Zinc Oxide", concentration: "18.0%", slug: "zinc-oxide" },
      { name: "Niacinamide", concentration: "2.0%", slug: "niacinamide" }
    ],
    skinSuitability: ["dry", "oily", "combination", "normal", "sensitive"],
    intendedConcerns: ["dark_spots", "post_acne_marks", "redness", "uneven_tone"],
    applicationMethodEn: "Shake well. Apply generously using the two-finger rule across face, ears, and neck 15 minutes before daylight exposure. Reapply every 2 hours outdoors.",
    applicationMethodFa: "\u067E\u06CC\u0634 \u0627\u0632 \u0645\u0635\u0631\u0641 \u062E\u0648\u0628 \u062A\u06A9\u0627\u0646 \u062F\u0647\u06CC\u062F. \u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u062F\u0648 \u0628\u0646\u062F \u0627\u0646\u06AF\u0634\u062A \u0631\u0648\u06CC \u0635\u0648\u0631\u062A\u060C \u06AF\u0648\u0634\u200C\u0647\u0627 \u0648 \u06AF\u0631\u062F\u0646 \u06F1\u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0642\u0628\u0644 \u0627\u0632 \u0646\u0648\u0631 \u0631\u0648\u0632 \u0628\u0632\u0646\u06CC\u062F \u0648 \u062F\u0631 \u0641\u0636\u0627\u06CC \u0628\u0627\u0632 \u0647\u0631 \u06F2 \u0633\u0627\u0639\u062A \u062A\u0645\u062F\u06CC\u062F \u06A9\u0646\u06CC\u062F.",
    quantityEn: "Two-finger length (~1.25 ml)",
    quantityFa: "\u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u062F\u0648 \u0628\u0646\u062F \u0627\u0646\u06AF\u0634\u062A (\u062D\u062F\u0648\u062F \u06F1.\u06F2\u06F5 \u0645\u06CC\u0644\u06CC\u200C\u0644\u06CC\u062A\u0631)",
    frequency: "daily_am",
    waitingSeconds: 0,
    warningsEn: "Do not rely on sunscreen alone for prolonged midday sun; seek shade and wear protective headwear.",
    warningsFa: "\u062F\u0631 \u0633\u0627\u0639\u0627\u062A \u0627\u0648\u062C \u062A\u0627\u0628\u0634\u060C \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u06A9\u0644\u0627\u0647 \u0648 \u0633\u0627\u06CC\u0647 \u062F\u0631 \u06A9\u0646\u0627\u0631 \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0636\u0631\u0648\u0631\u06CC \u0627\u0633\u062A.",
    contraindicatedFlags: [],
    priceUsd: 2900,
    priceIrr: 195e4,
    variants: [
      { label: "50 ml", sizeMl: 50, priceUsd: 2900, priceIrr: 195e4, stock: 50 }
    ],
    stock: 50,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-EXF-005",
    nameEn: "BHA 1.5% + PHA Clarifying Botanical Essence",
    nameFa: "\u0627\u0633\u0646\u0633 \u0634\u0641\u0627\u0641\u200C\u06A9\u0646\u0646\u062F\u0647 BHA \u06F1.\u06F5\u066A \u0648 PHA \u06AF\u06CC\u0627\u0647\u06CC",
    shortDescEn: "Gentle oil-soluble BHA & soothing PHA essence to clear congested pores.",
    shortDescFa: "\u0627\u0633\u0646\u0633 \u0644\u0627\u06CC\u0647\u200C\u0628\u0631\u062F\u0627\u0631 \u0645\u0644\u0627\u06CC\u0645 \u0628\u0631\u0627\u06CC \u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u062C\u0648\u0634\u200C\u0647\u0627\u06CC \u0633\u0631\u0633\u06CC\u0627\u0647 \u0648 \u0645\u0646\u0627\u0641\u0630 \u0628\u0633\u062A\u0647.",
    longDescEn: "Combines 1.5% oil-soluble Salicylic Acid with gentle polyhydroxy acid (Gluconolactone) and Centella Asiatica extract to sweep away follicular buildup, smooth bumpy texture, and refine pores without harsh stripping.",
    longDescFa: "\u062A\u0631\u06A9\u06CC\u0628 \u062F\u0642\u06CC\u0642 \u06F1.\u06F5\u066A \u0633\u0627\u0644\u06CC\u0633\u06CC\u0644\u06CC\u06A9 \u0627\u0633\u06CC\u062F \u0645\u062D\u0644\u0648\u0644 \u062F\u0631 \u0686\u0631\u0628\u06CC \u0628\u0627 \u06AF\u0644\u0648\u06A9\u0648\u0646\u0648\u0644\u0627\u06A9\u062A\u0648\u0646 (PHA) \u0648 \u0639\u0635\u0627\u0631\u0647 \u0633\u0646\u062A\u0644\u0627 \u0622\u0633\u06CC\u0627\u062A\u06CC\u06A9\u0627 \u0628\u0631\u0627\u06CC \u062D\u0644 \u06A9\u0631\u062F\u0646 \u0686\u0631\u0628\u06CC \u062F\u0627\u062E\u0644 \u0645\u0646\u0627\u0641\u0630\u060C \u0635\u0627\u0641 \u0634\u062F\u0646 \u0628\u0627\u0641\u062A \u067E\u0648\u0633\u062A \u0648 \u067E\u06CC\u0634\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u062C\u0648\u0634\u200C\u0647\u0627\u06CC \u0633\u0631\u0633\u06CC\u0627\u0647 \u0628\u062F\u0648\u0646 \u0627\u06CC\u062C\u0627\u062F \u062E\u0634\u06A9\u06CC \u0634\u062F\u06CC\u062F.",
    originCountry: "DE",
    brand: "Beauty\u2019T Lab",
    category: "exfoliants",
    imageUrl: "/src/assets/images/product_exfoliant_bha_1796660039527.jpg",
    fullIngredients: ["Aqua", "Gluconolactone", "Salicylic Acid", "Centella Asiatica Extract", "Glycerin", "Panthenol"],
    activeIngredients: [
      { name: "Salicylic Acid (BHA)", concentration: "1.5%", slug: "salicylic-acid" },
      { name: "Panthenol", concentration: "1.0%", slug: "panthenol" }
    ],
    skinSuitability: ["oily", "combination", "normal"],
    intendedConcerns: ["acne", "pores", "texture"],
    applicationMethodEn: "In the evening only, sweep gently over clean, dry skin on congested zones using fingers or a soft pad. Wait 2 minutes before moisturizer.",
    applicationMethodFa: "\u0641\u0642\u0637 \u0634\u0628\u200C\u0647\u0627 \u0631\u0648\u06CC \u067E\u0648\u0633\u062A \u062A\u0645\u06CC\u0632 \u0648 \u06A9\u0627\u0645\u0644\u0627\u064B \u062E\u0634\u06A9 \u062F\u0631 \u0646\u0648\u0627\u062D\u06CC \u0645\u0633\u062A\u0639\u062F \u062C\u0648\u0634 \u067E\u062E\u0634 \u06A9\u0646\u06CC\u062F \u0648 \u067E\u06CC\u0634 \u0627\u0632 \u0645\u0631\u0637\u0648\u0628\u200C\u06A9\u0646\u0646\u062F\u0647 \u06F2 \u062F\u0642\u06CC\u0642\u0647 \u0635\u0628\u0631 \u06A9\u0646\u06CC\u062F.",
    quantityEn: "4\u20135 drops",
    quantityFa: "\u06F4 \u062A\u0627 \u06F5 \u0642\u0637\u0631\u0647",
    frequency: "weekly_2x",
    waitingSeconds: 120,
    warningsEn: "Do not combine in the same evening with retinoids. Avoid during pregnancy or if allergic to aspirin/salicylates. Use SPF every morning.",
    warningsFa: "\u062F\u0631 \u06CC\u06A9 \u0634\u0628 \u0647\u0645\u200C\u0632\u0645\u0627\u0646 \u0628\u0627 \u0631\u062A\u06CC\u0646\u0648\u0626\u06CC\u062F\u0647\u0627 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0646\u0634\u0648\u062F. \u062F\u0631 \u0628\u0627\u0631\u062F\u0627\u0631\u06CC \u06CC\u0627 \u062D\u0633\u0627\u0633\u06CC\u062A \u0628\u0647 \u0633\u0627\u0644\u06CC\u0633\u06CC\u0644\u0627\u062A \u0645\u0635\u0631\u0641 \u0646\u0634\u0648\u062F. \u0645\u0635\u0631\u0641 \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0631\u0648\u0632\u0627\u0646\u0647 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.",
    contraindicatedFlags: ["pregnancy", "breastfeeding", "salicylate_allergy", "acid_conflict", "high_sensitivity"],
    priceUsd: 3100,
    priceIrr: 21e5,
    variants: [
      { label: "120 ml", sizeMl: 120, priceUsd: 3100, priceIrr: 21e5, stock: 22 }
    ],
    stock: 22,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-TRT-006",
    nameEn: "Azelaic 10% Calming Tone Emulsion",
    nameFa: "\u0627\u0645\u0648\u0644\u0633\u06CC\u0648\u0646 \u0622\u0631\u0627\u0645\u200C\u0628\u062E\u0634 \u0648 \u0631\u0648\u0634\u0646\u200C\u06A9\u0646\u0646\u062F\u0647 \u0622\u0632\u0644\u0627\u0626\u06CC\u06A9 \u06F1\u06F0\u066A",
    shortDescEn: "Silky 10% Azelaic Acid emulsion targeting post-acne marks and redness.",
    shortDescFa: "\u0627\u0645\u0648\u0644\u0633\u06CC\u0648\u0646 \u0633\u0628\u06A9 \u06F1\u06F0\u066A \u0622\u0632\u0644\u0627\u0626\u06CC\u06A9 \u0627\u0633\u06CC\u062F \u0628\u0631\u0627\u06CC \u0645\u062D\u0648 \u06A9\u0631\u062F\u0646 \u062C\u0627\u06CC \u062C\u0648\u0634 \u0648 \u0642\u0631\u0645\u0632\u06CC \u067E\u0648\u0633\u062A.",
    longDescEn: "A velvety, non-gritty 10% Azelaic Acid treatment buffered with Bisabolol and Ceramide NP. Visibly brightens post-inflammatory dark marks, calms facial redness, and refines uneven skin tone gently across reactive skin types.",
    longDescFa: "\u0641\u0631\u0645\u0648\u0644\u0627\u0633\u06CC\u0648\u0646 \u0646\u0631\u0645 \u0648 \u0627\u0628\u0631\u06CC\u0634\u0645\u06CC \u0628\u0627 \u06F1\u06F0\u066A \u0622\u0632\u0644\u0627\u0626\u06CC\u06A9 \u0627\u0633\u06CC\u062F \u062E\u0627\u0644\u0635 \u0628\u0647 \u0647\u0645\u0631\u0627\u0647 \u0628\u06CC\u0632\u0627\u0628\u0648\u0644\u0648\u0644 \u0648 \u0633\u0631\u0627\u0645\u06CC\u062F \u0628\u0631\u0627\u06CC \u06A9\u0627\u0647\u0634 \u0642\u0631\u0645\u0632\u06CC\u060C \u06CC\u06A9\u062F\u0633\u062A \u0634\u062F\u0646 \u062A\u0646\u0627\u0698 \u067E\u0648\u0633\u062A \u0648 \u06A9\u0645\u0631\u0646\u06AF \u06A9\u0631\u062F\u0646 \u0644\u06A9\u200C\u0647\u0627\u06CC \u0642\u0631\u0645\u0632 \u0648 \u0642\u0647\u0648\u0647\u200C\u0627\u06CC \u067E\u0633 \u0627\u0632 \u062C\u0648\u0634.",
    originCountry: "FR",
    brand: "Beauty\u2019T Lab",
    category: "treatments",
    imageUrl: "/src/assets/images/product_moisturizer_ceramide_1796660038857.jpg",
    fullIngredients: ["Aqua", "Azelaic Acid", "Propanediol", "Bisabolol", "Glycerin", "Ceramide NP"],
    activeIngredients: [
      { name: "Azelaic Acid", concentration: "10.0%", slug: "azelaic-acid" },
      { name: "Ceramides", concentration: "1.0%", slug: "ceramides" }
    ],
    skinSuitability: ["oily", "combination", "sensitive", "normal"],
    intendedConcerns: ["post_acne_marks", "redness", "dark_spots", "acne", "uneven_tone"],
    applicationMethodEn: "Apply a thin layer to dry skin after cleansing in the evening (3 nights/week initially, increasing as tolerated).",
    applicationMethodFa: "\u06CC\u06A9 \u0644\u0627\u06CC\u0647 \u0646\u0627\u0632\u06A9 \u0631\u0648\u06CC \u067E\u0648\u0633\u062A \u062E\u0634\u06A9 \u067E\u0633 \u0627\u0632 \u0634\u0633\u062A\u0634\u0648 \u062F\u0631 \u0634\u0628 (\u0627\u0628\u062A\u062F\u0627 \u06F3 \u0634\u0628 \u062F\u0631 \u0647\u0641\u062A\u0647) \u0628\u0645\u0627\u0644\u06CC\u062F.",
    quantityEn: "Pea-sized amount",
    quantityFa: "\u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06CC\u06A9 \u0646\u062E\u0648\u062F",
    frequency: "weekly_3x",
    waitingSeconds: 60,
    warningsEn: "Mild temporary tingling may occur during the first week. Always apply on completely dry skin.",
    warningsFa: "\u0645\u0645\u06A9\u0646 \u0627\u0633\u062A \u062F\u0631 \u0647\u0641\u062A\u0647 \u0627\u0648\u0644 \u0633\u0648\u0632\u0646\u200C\u0633\u0648\u0632\u0646 \u0634\u062F\u0646 \u062E\u0641\u06CC\u0641 \u0648 \u06AF\u0630\u0631\u0627 \u062D\u0633 \u0634\u0648\u062F. \u062D\u062A\u0645\u0627\u064B \u0631\u0648\u06CC \u067E\u0648\u0633\u062A \u06A9\u0627\u0645\u0644\u0627\u064B \u062E\u0634\u06A9 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0634\u0648\u062F.",
    contraindicatedFlags: [],
    priceUsd: 3500,
    priceIrr: 24e5,
    variants: [
      { label: "30 ml", sizeMl: 30, priceUsd: 3500, priceIrr: 24e5, stock: 19 }
    ],
    stock: 19,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-TON-007",
    nameEn: "Soothing Panthenol Hydro-Toner",
    nameFa: "\u062A\u0648\u0646\u0631 \u0622\u0628\u0631\u0633\u0627\u0646 \u0648 \u0627\u0644\u062A\u06CC\u0627\u0645\u200C\u0628\u062E\u0634 \u067E\u0627\u0646\u062A\u0646\u0648\u0644",
    shortDescEn: "Alcohol-free 3% Panthenol & Beta-Glucan hydro-toner for instant glass bounce.",
    shortDescFa: "\u062A\u0648\u0646\u0631 \u0622\u0628\u0631\u0633\u0627\u0646 \u0628\u062F\u0648\u0646 \u0627\u0644\u06A9\u0644 \u0628\u0627 \u06F3\u066A \u067E\u0627\u0646\u062A\u0646\u0648\u0644\u060C \u0628\u062A\u0627\u06AF\u0644\u0648\u06A9\u0627\u0646 \u0648 \u0639\u0635\u0627\u0631\u0647 \u0633\u0646\u062A\u0644\u0627.",
    longDescEn: "Replenishes surface hydration immediately after cleansing with 3% Provitamin B5, Beta-Glucan, and Centella Asiatica. Preps the epidermis for better serum absorption while calming redness and dehydration lines.",
    longDescFa: "\u0628\u0644\u0627\u0641\u0627\u0635\u0644\u0647 \u067E\u0633 \u0627\u0632 \u0634\u0633\u062A\u0634\u0648 \u0631\u0637\u0648\u0628\u062A \u0627\u0632 \u062F\u0633\u062A\u200C\u0631\u0641\u062A\u0647 \u0644\u0627\u06CC\u0647 \u0633\u0637\u062D\u06CC \u067E\u0648\u0633\u062A \u0631\u0627 \u0628\u0627 \u06F3\u066A \u067E\u0627\u0646\u062A\u0646\u0648\u0644\u060C \u0628\u062A\u0627\u06AF\u0644\u0648\u06A9\u0627\u0646 \u0648 \u0622\u0644\u0627\u0646\u062A\u0648\u0626\u06CC\u0646 \u062C\u0628\u0631\u0627\u0646 \u06A9\u0631\u062F\u0647 \u0648 \u067E\u0648\u0633\u062A \u0631\u0627 \u0628\u0631\u0627\u06CC \u062C\u0630\u0628 \u0628\u0647\u062A\u0631 \u0633\u0631\u0645\u200C\u0647\u0627\u06CC \u0628\u0639\u062F\u06CC \u0622\u0645\u0627\u062F\u0647 \u0648 \u0634\u0627\u062F\u0627\u0628 \u0645\u06CC\u200C\u0633\u0627\u0632\u062F.",
    originCountry: "KR",
    brand: "Beauty\u2019T Lab",
    category: "toners",
    imageUrl: "/src/assets/images/product_exfoliant_bha_1796660039527.jpg",
    fullIngredients: ["Aqua", "Panthenol", "Glycerin", "Centella Asiatica", "Beta-Glucan", "Allantoin"],
    activeIngredients: [
      { name: "Panthenol (Provitamin B5)", concentration: "3.0%", slug: "panthenol" }
    ],
    skinSuitability: ["dry", "sensitive", "combination", "normal", "oily"],
    intendedConcerns: ["dryness", "sensitivity", "redness"],
    applicationMethodEn: "Pat gently onto freshly cleansed skin with clean palms before serums.",
    applicationMethodFa: "\u0628\u0644\u0627\u0641\u0627\u0635\u0644\u0647 \u067E\u0633 \u0627\u0632 \u0634\u0633\u062A\u0634\u0648 \u0628\u0627 \u06A9\u0641 \u062F\u0633\u062A \u062A\u0645\u06CC\u0632 \u0628\u0647\u200C\u0622\u0631\u0627\u0645\u06CC \u0631\u0648\u06CC \u067E\u0648\u0633\u062A \u0636\u0631\u0628\u0647 \u0628\u0632\u0646\u06CC\u062F.",
    quantityEn: "Half-teaspoon (2 ml)",
    quantityFa: "\u0646\u0635\u0641 \u0642\u0627\u0634\u0642 \u0686\u0627\u06CC\u200C\u062E\u0648\u0631\u06CC (\u06F2 \u0645\u06CC\u0644\u06CC\u200C\u0644\u06CC\u062A\u0631)",
    frequency: "daily_am_pm",
    waitingSeconds: 20,
    warningsEn: "Alcohol-free and fragrance-free.",
    warningsFa: "\u0628\u062F\u0648\u0646 \u0627\u0644\u06A9\u0644 \u0648 \u0628\u062F\u0648\u0646 \u0639\u0637\u0631.",
    contraindicatedFlags: [],
    priceUsd: 2100,
    priceIrr: 145e4,
    variants: [
      { label: "150 ml", sizeMl: 150, priceUsd: 2100, priceIrr: 145e4, stock: 38 }
    ],
    stock: 38,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-TRT-008",
    nameEn: "Encapsulated Retinal 0.05% Night Concentrate",
    nameFa: "\u06A9\u0646\u0633\u0627\u0646\u062A\u0631\u0647 \u0634\u0628 \u0631\u062A\u06CC\u0646\u0627\u0644 \u06A9\u067E\u0633\u0648\u0644\u0647\u200C\u0634\u062F\u0647 \u06F0.\u06F0\u06F5\u066A",
    shortDescEn: "Slow-release 0.05% encapsulated Retinaldehyde night serum for firm renewal.",
    shortDescFa: "\u0633\u0631\u0645 \u0634\u0628 \u0631\u062A\u06CC\u0646\u0627\u0644\u062F\u0647\u06CC\u062F \u06F0.\u06F0\u06F5\u066A \u06A9\u067E\u0633\u0648\u0644\u0647\u200C\u0634\u062F\u0647 \u0628\u0631\u0627\u06CC \u062C\u0648\u0627\u0646\u0633\u0627\u0632\u06CC\u060C \u0635\u0627\u0641 \u0634\u062F\u0646 \u0628\u0627\u0641\u062A \u0648 \u06A9\u0627\u0647\u0634 \u0644\u06A9.",
    longDescEn: "Time-released liposomal Retinaldehyde (0.05%) cushioned inside skin-soothing squalane, ceramide NP, and tocopherol. Accelerates nighttime cellular turnover and smooths fine lines and persistent uneven texture with minimized peeling.",
    longDescFa: "\u0631\u062A\u06CC\u0646\u0627\u0644\u062F\u0647\u06CC\u062F \u06A9\u067E\u0633\u0648\u0644\u0647\u200C\u0634\u062F\u0647 \u0628\u0627 \u0631\u0647\u0627\u0633\u0627\u0632\u06CC \u062A\u062F\u0631\u06CC\u062C\u06CC \u062F\u0631 \u067E\u0627\u06CC\u0647 \u0627\u0633\u06A9\u0648\u0627\u0644\u0627\u0646 \u0648 \u0633\u0631\u0627\u0645\u06CC\u062F NP \u06A9\u0647 \u0646\u0648\u0633\u0627\u0632\u06CC \u0633\u0644\u0648\u0644\u06CC \u0634\u0628\u0627\u0646\u0647 \u0631\u0627 \u062A\u062D\u0631\u06CC\u06A9 \u06A9\u0631\u062F\u0647\u060C \u062E\u0637\u0648\u0637 \u0631\u06CC\u0632\u060C \u06A9\u062F\u0631\u06CC \u0648 \u0628\u0627\u0641\u062A \u0646\u0627\u0647\u0645\u0648\u0627\u0631 \u067E\u0648\u0633\u062A \u0631\u0627 \u0628\u0627 \u06A9\u0645\u062A\u0631\u06CC\u0646 \u0645\u06CC\u0632\u0627\u0646 \u067E\u0648\u0633\u062A\u0647\u200C\u0631\u06CC\u0632\u06CC \u0628\u0647\u0628\u0648\u062F \u0645\u06CC\u200C\u0628\u062E\u0634\u062F.",
    originCountry: "CH",
    brand: "Beauty\u2019T Lab",
    category: "treatments",
    imageUrl: "/src/assets/images/product_serum_niacinamide_1796660038446.jpg",
    fullIngredients: ["Aqua", "Squalane", "Retinal", "Ceramide NP", "Bisabolol", "Tocopherol"],
    activeIngredients: [
      { name: "Encapsulated Retinaldehyde", concentration: "0.05%", slug: "retinaldehyde" },
      { name: "Ceramide NP", concentration: "0.5%", slug: "ceramides" }
    ],
    skinSuitability: ["oily", "combination", "normal"],
    intendedConcerns: ["texture", "dark_spots", "acne", "uneven_tone"],
    applicationMethodEn: "Evening only, 2 nights per week for the first 3 weeks. Apply a pea-sized amount over dry skin, followed by ceramide moisturizer.",
    applicationMethodFa: "\u0641\u0642\u0637 \u0634\u0628\u200C\u0647\u0627\u060C \u062F\u0631 \u06F3 \u0647\u0641\u062A\u0647 \u0627\u0648\u0644 \u0647\u0641\u062A\u0647\u200C\u0627\u06CC \u06F2 \u0634\u0628 \u0631\u0648\u06CC \u067E\u0648\u0633\u062A \u062E\u0634\u06A9 \u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06CC\u06A9 \u0646\u062E\u0648\u062F \u0628\u0632\u0646\u06CC\u062F \u0648 \u0633\u067E\u0633 \u06A9\u0631\u0645 \u0633\u0631\u0627\u0645\u06CC\u062F\u06CC \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u062F.",
    quantityEn: "Pea-sized amount",
    quantityFa: "\u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06CC\u06A9 \u0646\u062E\u0648\u062F",
    frequency: "weekly_2x",
    waitingSeconds: 90,
    warningsEn: "Strictly avoid during pregnancy or breastfeeding. Do not use on the same night as BHA/AHA exfoliants.",
    warningsFa: "\u062F\u0631 \u062F\u0648\u0631\u0627\u0646 \u0628\u0627\u0631\u062F\u0627\u0631\u06CC \u0648 \u0634\u06CC\u0631\u062F\u0647\u06CC \u0627\u06A9\u06CC\u062F\u0627\u064B \u0645\u0645\u0646\u0648\u0639 \u0627\u0633\u062A. \u0647\u0645\u200C\u0632\u0645\u0627\u0646 \u0628\u0627 \u0644\u0627\u06CC\u0647\u200C\u0628\u0631\u062F\u0627\u0631\u0647\u0627\u06CC \u0627\u0633\u06CC\u062F\u06CC \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0646\u0634\u0648\u062F.",
    contraindicatedFlags: ["pregnancy", "breastfeeding", "retinoid_conflict", "high_sensitivity"],
    priceUsd: 4800,
    priceIrr: 33e5,
    variants: [
      { label: "30 ml", sizeMl: 30, priceUsd: 4800, priceIrr: 33e5, stock: 14 }
    ],
    stock: 14,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-EYE-009",
    nameEn: "Peptide & Ceramide Eye Contour Balm",
    nameFa: "\u0628\u0627\u0644\u0645 \u062F\u0648\u0631 \u0686\u0634\u0645 \u067E\u067E\u062A\u06CC\u062F \u0648 \u0633\u0631\u0627\u0645\u06CC\u062F",
    shortDescEn: "Nourishing peptide and caffeine eye contour balm for brightness and firmness.",
    shortDescFa: "\u0628\u0627\u0644\u0645 \u0644\u0637\u06CC\u0641 \u062F\u0648\u0631 \u0686\u0634\u0645 \u062D\u0627\u0648\u06CC \u067E\u067E\u062A\u06CC\u062F\u060C \u06A9\u0627\u0641\u0626\u06CC\u0646 \u0648 \u0633\u0631\u0627\u0645\u06CC\u062F \u0628\u0631\u0627\u06CC \u0631\u0641\u0639 \u062A\u06CC\u0631\u06AF\u06CC \u0648 \u062E\u0637\u0648\u0637 \u0631\u06CC\u0632.",
    longDescEn: "Combines Palmitoyl Tripeptide-1, botanical Caffeine, and Ceramide NP in an ultra-gentle ophthalmic-tested cream-balm. Hydrates delicate orbital skin, reduces morning puffiness, and softens fine dehydration creases.",
    longDescFa: "\u062A\u0631\u06A9\u06CC\u0628\u06CC \u0645\u0644\u0627\u06CC\u0645 \u0648 \u062A\u062E\u0635\u0635\u06CC \u0627\u0632 \u067E\u067E\u062A\u06CC\u062F\u0647\u0627\u06CC \u06A9\u0644\u0627\u0698\u0646\u200C\u0633\u0627\u0632\u060C \u06A9\u0627\u0641\u0626\u06CC\u0646 \u0648 \u0633\u0631\u0627\u0645\u06CC\u062F \u0628\u0631\u0627\u06CC \u0646\u0627\u062D\u06CC\u0647 \u0638\u0631\u06CC\u0641 \u062F\u0648\u0631 \u0686\u0634\u0645 \u06A9\u0647 \u067E\u0641 \u0635\u0628\u062D\u06AF\u0627\u0647\u06CC\u060C \u062E\u0633\u062A\u06AF\u06CC \u0648 \u062E\u0637\u0648\u0637 \u06A9\u0645\u200C\u0622\u0628\u06CC \u0627\u0637\u0631\u0627\u0641 \u0686\u0634\u0645 \u0631\u0627 \u0628\u0647\u200C\u0637\u0648\u0631 \u0645\u0634\u0647\u0648\u062F\u06CC \u06A9\u0627\u0647\u0634 \u0645\u06CC\u200C\u062F\u0647\u062F.",
    originCountry: "US",
    brand: "Beauty\u2019T Lab",
    category: "eye_creams",
    imageUrl: "/src/assets/images/product_moisturizer_ceramide_1796660038857.jpg",
    fullIngredients: ["Aqua", "Squalane", "Palmitoyl Tripeptide-1", "Ceramide NP", "Caffeine", "Panthenol"],
    activeIngredients: [
      { name: "Ceramides", concentration: "1.5%", slug: "ceramides" },
      { name: "Panthenol", concentration: "1.0%", slug: "panthenol" }
    ],
    skinSuitability: ["dry", "normal", "combination", "sensitive", "oily"],
    intendedConcerns: ["dryness", "texture", "dark_spots"],
    applicationMethodEn: "Tap a grain-of-rice amount along the orbital bone with your ring finger AM and PM.",
    applicationMethodFa: "\u0645\u0642\u062F\u0627\u0631\u06CC \u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06CC\u06A9 \u062F\u0627\u0646\u0647 \u0628\u0631\u0646\u062C \u0631\u0627 \u0635\u0628\u062D \u0648 \u0634\u0628 \u0628\u0627 \u0627\u0646\u06AF\u0634\u062A \u062D\u0644\u0642\u0647 \u0631\u0648\u06CC \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u062F\u0648\u0631 \u0686\u0634\u0645 \u0636\u0631\u0628\u0647 \u0628\u0632\u0646\u06CC\u062F.",
    quantityEn: "Grain of rice per eye",
    quantityFa: "\u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06CC\u06A9 \u062F\u0627\u0646\u0647 \u0628\u0631\u0646\u062C \u0628\u0631\u0627\u06CC \u0647\u0631 \u0686\u0634\u0645",
    frequency: "daily_am_pm",
    waitingSeconds: 0,
    warningsEn: "Keep clear of lash line.",
    warningsFa: "\u0627\u0632 \u062E\u0637 \u0645\u0698\u0647 \u0641\u0627\u0635\u0644\u0647 \u0628\u06AF\u06CC\u0631\u06CC\u062F.",
    contraindicatedFlags: [],
    priceUsd: 2900,
    priceIrr: 198e4,
    variants: [
      { label: "15 ml", sizeMl: 15, priceUsd: 2900, priceIrr: 198e4, stock: 0 }
    ],
    stock: 0,
    isAvailable: false,
    status: "active"
  },
  {
    sku: "BT-MSK-010",
    nameEn: "Overnight Barrier Cica & Panthenol Mask",
    nameFa: "\u0645\u0627\u0633\u06A9 \u0634\u0628 \u062A\u0631\u0645\u06CC\u0645\u200C\u06A9\u0646\u0646\u062F\u0647 \u0633\u06CC\u06A9\u0627 \u0648 \u067E\u0627\u0646\u062A\u0646\u0648\u0644",
    shortDescEn: "Cushioning cica & 4% panthenol sleeping mask for intense overnight recovery.",
    shortDescFa: "\u0645\u0627\u0633\u06A9 \u0634\u0628 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC\u200C\u06A9\u0646\u0646\u062F\u0647 \u0628\u0627 \u06F4\u066A \u067E\u0627\u0646\u062A\u0646\u0648\u0644 \u0648 \u0645\u0627\u062F\u06A9\u0627\u0633\u0648\u0632\u0627\u06CC\u062F \u0628\u0631\u0627\u06CC \u067E\u0648\u0633\u062A\u200C\u0647\u0627\u06CC \u062E\u0633\u062A\u0647 \u0648 \u062E\u0634\u06A9.",
    longDescEn: "A breathable overnight cocoon enriched with 4% Panthenol, pure Centella Madecassoside, and 2% Ceramides. Seals in night skincare hydration and restores bouncy, calm luminosity by morning.",
    longDescFa: "\u06CC\u06A9 \u0644\u0627\u06CC\u0647 \u0645\u062D\u0627\u0641\u0638 \u0648 \u062A\u0646\u0641\u0633\u200C\u067E\u0630\u06CC\u0631 \u0634\u0628\u0627\u0646\u0647 \u063A\u0646\u06CC \u0627\u0632 \u06F4\u066A \u067E\u0627\u0646\u062A\u0646\u0648\u0644\u060C \u0639\u0635\u0627\u0631\u0647 \u062E\u0627\u0644\u0635 \u0633\u06CC\u06A9\u0627 \u0648 \u06F2\u066A \u0633\u0631\u0627\u0645\u06CC\u062F \u06A9\u0647 \u0631\u0637\u0648\u0628\u062A \u0634\u0628\u0627\u0646\u0647 \u067E\u0648\u0633\u062A \u0631\u0627 \u0642\u0641\u0644 \u06A9\u0631\u062F\u0647 \u0648 \u0627\u0644\u062A\u0647\u0627\u0628 \u06CC\u0627 \u062E\u0634\u06A9\u06CC \u0631\u0648\u0632\u0627\u0646\u0647 \u0631\u0627 \u062A\u0627 \u0635\u0628\u062D \u062A\u0631\u0645\u06CC\u0645 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    originCountry: "JP",
    brand: "Beauty\u2019T Lab",
    category: "masks",
    imageUrl: "/src/assets/images/product_cleanser_silk_1796660037992.jpg",
    fullIngredients: ["Aqua", "Panthenol", "Madecassoside", "Ceramide NP", "Shea Butter", "Glycerin"],
    activeIngredients: [
      { name: "Panthenol", concentration: "4.0%", slug: "panthenol" },
      { name: "Ceramides", concentration: "2.0%", slug: "ceramides" }
    ],
    skinSuitability: ["dry", "sensitive", "combination", "normal"],
    intendedConcerns: ["dryness", "redness", "sensitivity"],
    applicationMethodEn: "On recovery nights, apply as the final sealing layer over moisturizer twice weekly.",
    applicationMethodFa: "\u062F\u0631 \u0634\u0628\u200C\u0647\u0627\u06CC \u0627\u0633\u062A\u0631\u0627\u062D\u062A \u0648 \u0631\u06CC\u06A9\u0627\u0648\u0631\u06CC\u060C \u0647\u0641\u062A\u0647\u200C\u0627\u06CC \u062F\u0648 \u0628\u0627\u0631 \u0628\u0647\u200C\u0639\u0646\u0648\u0627\u0646 \u0622\u062E\u0631\u06CC\u0646 \u0644\u0627\u06CC\u0647 \u0631\u0648\u06CC \u0645\u0631\u0637\u0648\u0628\u200C\u06A9\u0646\u0646\u062F\u0647 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0634\u0648\u062F.",
    quantityEn: "Thin even layer (1.5 g)",
    quantityFa: "\u06CC\u06A9 \u0644\u0627\u06CC\u0647 \u0646\u0627\u0632\u06A9 \u0648 \u06CC\u06A9\u0646\u0648\u0627\u062E\u062A (\u06F1.\u06F5 \u06AF\u0631\u0645)",
    frequency: "weekly_2x",
    waitingSeconds: 0,
    warningsEn: "Rich occlusive texture; omit on congestion-prone zones if overly oily.",
    warningsFa: "\u0628\u0627\u0641\u062A \u063A\u0646\u06CC \u0648 \u0645\u062D\u0627\u0641\u0638\u061B \u062F\u0631 \u0646\u0648\u0627\u062D\u06CC \u0628\u0633\u06CC\u0627\u0631 \u0686\u0631\u0628 \u0628\u0627 \u0644\u0627\u06CC\u0647 \u0646\u0627\u0632\u06A9\u200C\u062A\u0631 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0634\u0648\u062F.",
    contraindicatedFlags: [],
    priceUsd: 3300,
    priceIrr: 225e4,
    variants: [
      { label: "75 ml", sizeMl: 75, priceUsd: 3300, priceIrr: 225e4, stock: 18 }
    ],
    stock: 18,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-HRS-011",
    nameEn: "Rosemary & Amino Scalp Balancing Shampoo",
    nameFa: "\u0634\u0627\u0645\u067E\u0648 \u0645\u062A\u0639\u0627\u062F\u0644\u200C\u06A9\u0646\u0646\u062F\u0647 \u0631\u0632\u0645\u0627\u0631\u06CC \u0648 \u0622\u0645\u06CC\u0646\u0648 \u0627\u0633\u06A9\u0627\u0644\u067E",
    shortDescEn: "Sulfate-free botanical rosemary shampoo purifying roots without drying lengths.",
    shortDescFa: "\u0634\u0627\u0645\u067E\u0648\u06CC \u0628\u062F\u0648\u0646 \u0633\u0648\u0644\u0641\u0627\u062A \u062D\u0627\u0648\u06CC \u0631\u0632\u0645\u0627\u0631\u06CC \u0648 \u067E\u06CC\u0631\u0648\u06A9\u062A\u0648\u0646 \u0628\u0631\u0627\u06CC \u062A\u0639\u0627\u062F\u0644 \u0686\u0631\u0628\u06CC \u0648 \u062A\u0642\u0648\u06CC\u062A \u06A9\u0641 \u0633\u0631.",
    longDescEn: "Mild amino-cleansing shampoo infused with Rosemary Leaf Extract, Piroctone Olamine, and 1.5% Niacinamide. Gently lifts excess scalp sebum and dandruff buildup while keeping hair cuticles supple and lightweight.",
    longDescFa: "\u0634\u0627\u0645\u067E\u0648\u06CC \u0622\u0645\u06CC\u0646\u0648\u0627\u0633\u06CC\u062F\u06CC \u0641\u0627\u0642\u062F \u0633\u0648\u0644\u0641\u0627\u062A \u0648 \u0633\u06CC\u0644\u06CC\u06A9\u0648\u0646 \u0628\u0627 \u0639\u0635\u0627\u0631\u0647 \u0631\u0632\u0645\u0627\u0631\u06CC\u060C \u067E\u06CC\u0631\u0648\u06A9\u062A\u0648\u0646 \u0627\u0648\u0644\u0627\u0645\u06CC\u0646 \u0648 \u06F1.\u06F5\u066A \u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F \u06A9\u0647 \u0686\u0631\u0628\u06CC \u0648 \u067E\u0648\u0633\u062A\u0647\u200C\u0631\u06CC\u0632\u06CC \u06A9\u0641 \u0633\u0631 \u0631\u0627 \u0628\u062F\u0648\u0646 \u062E\u0634\u06A9 \u06A9\u0631\u062F\u0646 \u0633\u0627\u0642\u0647 \u0645\u0648 \u0645\u062A\u0639\u0627\u062F\u0644 \u0645\u06CC\u200C\u0633\u0627\u0632\u062F.",
    originCountry: "IR",
    brand: "Beauty\u2019T Hair Lab",
    category: "hair_shampoos",
    imageUrl: "/src/assets/images/product_hair_shampoo_1796666246127.jpg",
    fullIngredients: ["Aqua", "Sodium Cocoyl Isethionate", "Rosmarinus Officinalis Leaf Extract", "Niacinamide", "Piroctone Olamine", "Panthenol"],
    activeIngredients: [
      { name: "Rosemary Extract & Piroctone", concentration: "2.0%", slug: "rosemary-scalp" },
      { name: "Niacinamide", concentration: "1.5%", slug: "niacinamide" }
    ],
    skinSuitability: ["oily", "combination", "normal", "sensitive", "dry"],
    intendedConcerns: ["scalp_oiliness", "hair_thinning", "scalp_dryness"],
    applicationMethodEn: "Massage gently into wet scalp for 60 seconds to cleanse follicles without stripping, then rinse with lukewarm water.",
    applicationMethodFa: "\u0631\u0648\u06CC \u06A9\u0641 \u0633\u0631 \u0645\u0631\u0637\u0648\u0628 \u0628\u0647 \u0645\u062F\u062A \u06F6\u06F0 \u062B\u0627\u0646\u06CC\u0647 \u0628\u0647\u200C\u0622\u0631\u0627\u0645\u06CC \u0645\u0627\u0633\u0627\u0698 \u062F\u0647\u06CC\u062F \u062A\u0627 \u0686\u0631\u0628\u06CC \u0648 \u0622\u0644\u0648\u062F\u06AF\u06CC \u0628\u062F\u0648\u0646 \u062E\u0634\u06A9\u06CC \u0633\u0627\u0642\u0647 \u067E\u0627\u06A9 \u0634\u0648\u062F\u060C \u0633\u067E\u0633 \u0622\u0628\u06A9\u0634\u06CC \u06A9\u0646\u06CC\u062F.",
    quantityEn: "1\u20132 pumps",
    quantityFa: "\u06F1 \u062A\u0627 \u06F2 \u067E\u0645\u067E",
    frequency: "daily_am",
    waitingSeconds: 60,
    warningsEn: "Sulfate-free and silicone-free. Avoid direct eye contact.",
    warningsFa: "\u0628\u062F\u0648\u0646 \u0633\u0648\u0644\u0641\u0627\u062A \u0648 \u0628\u062F\u0648\u0646 \u0633\u06CC\u0644\u06CC\u06A9\u0648\u0646. \u0627\u0632 \u062A\u0645\u0627\u0633 \u0628\u0627 \u0686\u0634\u0645 \u062E\u0648\u062F\u062F\u0627\u0631\u06CC \u0634\u0648\u062F.",
    contraindicatedFlags: [],
    priceUsd: 2600,
    priceIrr: 179e4,
    variants: [
      { label: "350 ml", sizeMl: 350, priceUsd: 2600, priceIrr: 179e4, stock: 34 }
    ],
    stock: 34,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-HRD-012",
    nameEn: "Peptide & Biotin Root Density Scalp Serum",
    nameFa: "\u0633\u0631\u0645 \u062A\u0642\u0648\u06CC\u062A\u200C\u06A9\u0646\u0646\u062F\u0647 \u0631\u06CC\u0634\u0647 \u0648 \u062A\u0631\u0627\u06A9\u0645 \u0645\u0648 \u067E\u067E\u062A\u06CC\u062F \u0648 \u0628\u06CC\u0648\u062A\u06CC\u0646",
    shortDescEn: "Leave-on 3% Biotinyl Peptide & Caffeine scalp drop supporting thicker roots.",
    shortDescFa: "\u0633\u0631\u0645 \u0633\u0628\u06A9 \u0628\u062F\u0648\u0646 \u0646\u06CC\u0627\u0632 \u0628\u0647 \u0622\u0628\u06A9\u0634\u06CC \u0628\u0627 \u067E\u067E\u062A\u06CC\u062F \u0628\u06CC\u0648\u062A\u06CC\u0646\u06CC\u0644 \u0648 \u06A9\u0627\u0641\u0626\u06CC\u0646 \u0628\u0631\u0627\u06CC \u0627\u0641\u0632\u0627\u06CC\u0634 \u062A\u0631\u0627\u06A9\u0645 \u0645\u0648.",
    longDescEn: "Fast-absorbing water-based scalp serum concentrated with Biotinyl Tripeptide-1, 1% Caffeine, Niacinamide, and Provitamin B5. Invigorates follicular microcirculation and reduces breakage-related shedding without greasy residue.",
    longDescFa: "\u0633\u0631\u0645 \u0622\u0628\u200C\u0631\u0633\u0627\u0646 \u0648 \u063A\u06CC\u0631\u0686\u0631\u0628 \u0645\u062E\u0635\u0648\u0635 \u0631\u06CC\u0634\u0647 \u0645\u0648 \u0628\u0627 \u063A\u0644\u0638\u062A \u06F3\u066A \u06A9\u0645\u067E\u0644\u06A9\u0633 \u067E\u067E\u062A\u06CC\u062F \u0628\u06CC\u0648\u062A\u06CC\u0646\u06CC\u0644\u060C \u06A9\u0627\u0641\u0626\u06CC\u0646\u060C \u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F \u0648 \u067E\u0627\u0646\u062A\u0646\u0648\u0644 \u06A9\u0647 \u0628\u0647 \u062A\u0642\u0648\u06CC\u062A \u0641\u0648\u0644\u06CC\u06A9\u0648\u0644\u200C\u0647\u0627\u060C \u06A9\u0627\u0647\u0634 \u0631\u06CC\u0632\u0634 \u0648 \u0627\u0641\u0632\u0627\u06CC\u0634 \u0636\u062E\u0627\u0645\u062A \u062A\u0627\u0631\u0647\u0627\u06CC \u0645\u0648 \u06A9\u0645\u06A9 \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    originCountry: "DE",
    brand: "Beauty\u2019T Hair Lab",
    category: "hair_serums",
    imageUrl: "/src/assets/images/product_hair_serum_1796666246205.jpg",
    fullIngredients: ["Aqua", "Biotinyl Tripeptide-1", "Caffeine", "Niacinamide", "Panthenol", "Propanediol", "Glycerin"],
    activeIngredients: [
      { name: "Biotinyl Peptides + Caffeine", concentration: "3.0%", slug: "biotinyl-peptides" },
      { name: "Panthenol (Provitamin B5)", concentration: "2.0%", slug: "panthenol" }
    ],
    skinSuitability: ["dry", "oily", "combination", "normal", "sensitive"],
    intendedConcerns: ["hair_thinning", "scalp_dryness", "hair_damage"],
    applicationMethodEn: "Part clean scalp into sections and apply 1 dropper nightly; massage gently with fingertips. Leave on without rinsing.",
    applicationMethodFa: "\u0634\u0628\u200C\u0647\u0627 \u06A9\u0641 \u0633\u0631 \u062A\u0645\u06CC\u0632 \u0631\u0627 \u0641\u0631\u0642 \u0628\u0627\u0632 \u06A9\u0631\u062F\u0647 \u0648 \u06CC\u06A9 \u0642\u0637\u0631\u0647 \u0686\u06A9\u0627\u0646 \u06A9\u0627\u0645\u0644 \u0628\u0632\u0646\u06CC\u062F\u061B \u0628\u0627 \u0646\u0648\u06A9 \u0627\u0646\u06AF\u0634\u062A \u0645\u0627\u0633\u0627\u0698 \u062F\u0647\u06CC\u062F (\u0646\u06CC\u0627\u0632 \u0628\u0647 \u0622\u0628\u06A9\u0634\u06CC \u0646\u062F\u0627\u0631\u062F).",
    quantityEn: "1 full dropper (1 ml)",
    quantityFa: "\u06F1 \u0642\u0637\u0631\u0647\u200C\u0686\u06A9\u0627\u0646 \u06A9\u0627\u0645\u0644 (\u06F1 \u0645\u06CC\u0644\u06CC\u200C\u0644\u06CC\u062A\u0631)",
    frequency: "daily_pm",
    waitingSeconds: 0,
    warningsEn: "Lightweight water-based serum; non-greasy and safe for color-treated hair.",
    warningsFa: "\u0633\u0631\u0645 \u0633\u0628\u06A9 \u0628\u0631 \u067E\u0627\u06CC\u0647 \u0622\u0628 \u0648 \u0628\u062F\u0648\u0646 \u0686\u0631\u0628\u06CC\u061B \u0627\u06CC\u0645\u0646 \u0628\u0631\u0627\u06CC \u0645\u0648\u0647\u0627\u06CC \u0631\u0646\u06AF\u200C\u0634\u062F\u0647.",
    contraindicatedFlags: [],
    priceUsd: 3800,
    priceIrr: 262e4,
    variants: [
      { label: "100 ml", sizeMl: 100, priceUsd: 3800, priceIrr: 262e4, stock: 29 }
    ],
    stock: 29,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-HRM-013",
    nameEn: "Keratin & Ceramide Deep Silk Hair Mask",
    nameFa: "\u0645\u0627\u0633\u06A9 \u062A\u0631\u0645\u06CC\u0645\u200C\u06A9\u0646\u0646\u062F\u0647 \u0639\u0645\u0642\u06CC \u06A9\u0631\u0627\u062A\u06CC\u0646 \u0648 \u0633\u0631\u0627\u0645\u06CC\u062F \u0645\u0648",
    shortDescEn: "Restorative hydrolyzed keratin & ceramide mask for frizz-free glossy lengths.",
    shortDescFa: "\u0645\u0627\u0633\u06A9 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC\u200C\u06A9\u0646\u0646\u062F\u0647 \u0633\u0627\u0642\u0647 \u0645\u0648 \u0628\u0627 \u06A9\u0631\u0627\u062A\u06CC\u0646 \u0647\u06CC\u062F\u0631\u0648\u0644\u06CC\u0632\u0634\u062F\u0647\u060C \u0633\u0631\u0627\u0645\u06CC\u062F NG \u0648 \u0631\u0648\u063A\u0646 \u0622\u0631\u06AF\u0627\u0646.",
    longDescEn: "Rebuilds porous, color-treated, or heat-stressed hair fibers using Hydrolyzed Keratin, Ceramide NG, Squalane, and Argan oil. Smooths lifted cuticles, tames frizz, and boosts silk-like elasticity without heaviness.",
    longDescFa: "\u0633\u0627\u062E\u062A\u0627\u0631 \u0645\u062A\u062E\u0644\u062E\u0644 \u0648 \u0622\u0633\u06CC\u0628\u200C\u062F\u06CC\u062F\u0647 \u0633\u0627\u0642\u0647 \u0645\u0648 \u062F\u0631 \u0627\u062B\u0631 \u0631\u0646\u06AF \u0648 \u062D\u0631\u0627\u0631\u062A \u0631\u0627 \u0628\u0627 \u06A9\u0631\u0627\u062A\u06CC\u0646 \u0647\u06CC\u062F\u0631\u0648\u0644\u06CC\u0632\u0634\u062F\u0647\u060C \u0633\u0631\u0627\u0645\u06CC\u062F NG\u060C \u0627\u0633\u06A9\u0648\u0627\u0644\u0627\u0646 \u0648 \u0622\u0631\u06AF\u0627\u0646 \u062A\u0631\u0645\u06CC\u0645 \u06A9\u0631\u062F\u0647 \u0648 \u062F\u0631\u062E\u0634\u0634 \u0627\u0628\u0631\u06CC\u0634\u0645\u06CC \u0648 \u0634\u0627\u0646\u0647\u200C\u067E\u0630\u06CC\u0631\u06CC \u0622\u0633\u0627\u0646 \u0628\u062F\u0648\u0646 \u0633\u0646\u06AF\u06CC\u0646\u06CC \u0627\u06CC\u062C\u0627\u062F \u0645\u06CC\u200C\u06A9\u0646\u062F.",
    originCountry: "IT",
    brand: "Beauty\u2019T Hair Lab",
    category: "hair_masks",
    imageUrl: "/src/assets/images/product_hair_mask_1796666246256.jpg",
    fullIngredients: ["Aqua", "Hydrolyzed Keratin", "Ceramide NG", "Argania Spinosa Kernel Oil", "Squalane", "Panthenol", "Glycerin"],
    activeIngredients: [
      { name: "Hydrolyzed Keratin & Ceramide NG", concentration: "3.0%", slug: "keratin-ceramide-hair" },
      { name: "Ceramides", concentration: "1.0%", slug: "ceramides" }
    ],
    skinSuitability: ["dry", "normal", "combination", "sensitive"],
    intendedConcerns: ["hair_damage", "scalp_dryness"],
    applicationMethodEn: "After shampooing, glide through damp mid-lengths and ends, wait 5 minutes, and rinse thoroughly.",
    applicationMethodFa: "\u067E\u0633 \u0627\u0632 \u0634\u0633\u062A\u0634\u0648 \u0631\u0648\u06CC \u0633\u0627\u0642\u0647 \u0648 \u0646\u0648\u06A9 \u0645\u0648\u06CC \u0646\u0645\u200C\u062F\u0627\u0631 \u0628\u0632\u0646\u06CC\u062F\u060C \u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0645\u06A9\u062B \u06A9\u0631\u062F\u0647 \u0648 \u06A9\u0627\u0645\u0644 \u0622\u0628\u06A9\u0634\u06CC \u06A9\u0646\u06CC\u062F.",
    quantityEn: "1\u20132 walnut-sized scoops",
    quantityFa: "\u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06F1 \u062A\u0627 \u06F2 \u06AF\u0631\u062F\u0648 \u0628\u0631\u0627\u06CC \u0633\u0627\u0642\u0647 \u0645\u0648",
    frequency: "weekly_2x",
    waitingSeconds: 300,
    warningsEn: "Focus on hair shafts and ends; avoid heavy application directly onto very oily scalps.",
    warningsFa: "\u0631\u0648\u06CC \u0633\u0627\u0642\u0647 \u0648 \u0646\u0648\u06A9 \u0645\u0648 \u0645\u062A\u0645\u0631\u06A9\u0632 \u0634\u0648\u062F\u061B \u062F\u0631 \u06A9\u0641 \u0633\u0631 \u0628\u0633\u06CC\u0627\u0631 \u0686\u0631\u0628 \u0645\u0633\u062A\u0642\u06CC\u0645 \u0631\u0648\u06CC \u0631\u06CC\u0634\u0647 \u0646\u0632\u0646\u06CC\u062F.",
    contraindicatedFlags: [],
    priceUsd: 3400,
    priceIrr: 235e4,
    variants: [
      { label: "200 ml", sizeMl: 200, priceUsd: 3400, priceIrr: 235e4, stock: 26 }
    ],
    stock: 26,
    isAvailable: true,
    status: "active"
  },
  {
    sku: "BT-HRS-014",
    nameEn: "BHA 1% + Rosemary Clarifying Scalp Tonic",
    nameFa: "\u062A\u0648\u0646\u06CC\u06A9 \u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u0648 \u062A\u0639\u0627\u062F\u0644 \u0627\u0633\u06A9\u0627\u0644\u067E BHA \u06F1\u066A \u0648 \u0631\u0632\u0645\u0627\u0631\u06CC",
    shortDescEn: "Pre-wash 1% Salicylic Acid & Rosemary scalp exfoliating tonic.",
    shortDescFa: "\u062A\u0648\u0646\u06CC\u06A9 \u0644\u0627\u06CC\u0647\u200C\u0628\u0631\u062F\u0627\u0631 \u0642\u0628\u0644 \u0627\u0632 \u062D\u0645\u0627\u0645 \u0628\u0627 \u06F1\u066A \u0633\u0627\u0644\u06CC\u0633\u06CC\u0644\u06CC\u06A9 \u0627\u0633\u06CC\u062F \u0648 \u0631\u0632\u0645\u0627\u0631\u06CC \u0628\u0631\u0627\u06CC \u067E\u0627\u06A9\u06CC\u0632\u06AF\u06CC \u06A9\u0641 \u0633\u0631.",
    longDescEn: "Targeted pre-shampoo scalp treatment combining 1% Salicylic Acid, Rosemary floral water, Zinc PCA, and Panthenol. Gently loosens stubborn sebum plugs, product buildup, and flaking for fresher scalp breathing.",
    longDescFa: "\u0645\u062D\u0644\u0648\u0644 \u062A\u062E\u0635\u0635\u06CC \u067E\u06CC\u0634 \u0627\u0632 \u0634\u0627\u0645\u067E\u0648 \u062D\u0627\u0648\u06CC \u06F1\u066A \u0633\u0627\u0644\u06CC\u0633\u06CC\u0644\u06CC\u06A9 \u0627\u0633\u06CC\u062F\u060C \u06AF\u0644\u0627\u0628 \u0631\u0632\u0645\u0627\u0631\u06CC \u0648 \u0632\u06CC\u0646\u06A9 PCA \u06A9\u0647 \u0631\u0633\u0648\u0628\u0627\u062A \u0686\u0631\u0628\u06CC\u060C \u0622\u0644\u0648\u062F\u06AF\u06CC \u0648 \u0634\u0648\u0631\u0647 \u0686\u0633\u0628\u06CC\u062F\u0647 \u0628\u0647 \u0645\u0646\u0627\u0641\u0630 \u06A9\u0641 \u0633\u0631 \u0631\u0627 \u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u06A9\u0631\u062F\u0647 \u0648 \u062A\u0646\u0641\u0633 \u0631\u06CC\u0634\u0647 \u0645\u0648 \u0631\u0627 \u0628\u0647\u0628\u0648\u062F \u0645\u06CC\u200C\u0628\u062E\u0634\u062F.",
    originCountry: "KR",
    brand: "Beauty\u2019T Hair Lab",
    category: "scalp_care",
    imageUrl: "/src/assets/images/product_hair_shampoo_1796666246127.jpg",
    fullIngredients: ["Aqua", "Rosmarinus Officinalis Water", "Salicylic Acid", "Panthenol", "Zinc PCA", "Glycerin"],
    activeIngredients: [
      { name: "Rosemary Leaf Extract", concentration: "2.0%", slug: "rosemary-scalp" },
      { name: "Salicylic Acid (BHA)", concentration: "1.0%", slug: "salicylic-acid" }
    ],
    skinSuitability: ["oily", "combination", "normal"],
    intendedConcerns: ["scalp_oiliness", "hair_thinning", "pores"],
    applicationMethodEn: "Apply directly to scalp 15 minutes before shampooing twice weekly to lift buildup and soothe root congestion.",
    applicationMethodFa: "\u0647\u0641\u062A\u0647\u200C\u0627\u06CC \u06F2 \u0628\u0627\u0631\u060C \u06F1\u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0642\u0628\u0644 \u0627\u0632 \u062D\u0645\u0627\u0645 \u0631\u0648\u06CC \u06A9\u0641 \u0633\u0631 \u0628\u0632\u0646\u06CC\u062F \u062A\u0627 \u062A\u062C\u0645\u0639 \u0686\u0631\u0628\u06CC \u0648 \u067E\u0648\u0633\u062A\u0647 \u0628\u0647\u200C\u0622\u0631\u0627\u0645\u06CC \u067E\u0627\u06A9 \u0634\u0648\u062F.",
    quantityEn: "6\u20138 nozzle lines across scalp",
    quantityFa: "\u06F6 \u062A\u0627 \u06F8 \u062E\u0637 \u0645\u0633\u062A\u0642\u06CC\u0645 \u0631\u0648\u06CC \u06A9\u0641 \u0633\u0631",
    frequency: "weekly_2x",
    waitingSeconds: 180,
    warningsEn: "Contains 1% Salicylic Acid; avoid on broken scalp skin or during pregnancy without doctor advice.",
    warningsFa: "\u062D\u0627\u0648\u06CC \u06F1\u066A \u0633\u0627\u0644\u06CC\u0633\u06CC\u0644\u06CC\u06A9 \u0627\u0633\u06CC\u062F\u061B \u0631\u0648\u06CC \u0632\u062E\u0645 \u0628\u0627\u0632 \u06A9\u0641 \u0633\u0631 \u06CC\u0627 \u062F\u0631 \u0628\u0627\u0631\u062F\u0627\u0631\u06CC \u0628\u062F\u0648\u0646 \u0645\u0634\u0648\u0631\u062A \u067E\u0632\u0634\u06A9 \u0645\u0635\u0631\u0641 \u0646\u0634\u0648\u062F.",
    contraindicatedFlags: ["pregnancy", "breastfeeding", "salicylate_allergy", "high_sensitivity"],
    priceUsd: 2900,
    priceIrr: 199e4,
    variants: [
      { label: "150 ml", sizeMl: 150, priceUsd: 2900, priceIrr: 199e4, stock: 21 }
    ],
    stock: 21,
    isAvailable: true,
    status: "active"
  }
];

// src/db/seed.ts
var seedPromise = null;
async function ensureDatabaseSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const [{ value: existingProductCount }] = await db.select({ value: count() }).from(products);
      const [{ value: existingPromoCount }] = await db.select({ value: count() }).from(promoCodes);
      if (Number(existingProductCount) >= SEED_PRODUCTS.length && Number(existingPromoCount) > 0) {
        return;
      }
      await db.insert(scientificIngredients).values(SEED_INGREDIENTS).onConflictDoNothing();
      await db.insert(products).values(SEED_PRODUCTS).onConflictDoNothing();
      for (const item of SEED_PRODUCTS) {
        await db.update(products).set({
          shortDescEn: item.shortDescEn,
          shortDescFa: item.shortDescFa,
          longDescEn: item.longDescEn,
          longDescFa: item.longDescFa,
          originCountry: item.originCountry
        }).where(and(eq(products.sku, item.sku), eq(products.shortDescEn, "")));
      }
      const [{ value: reviewsCount }] = await db.select({ value: count() }).from(productReviews);
      const [{ value: topicsCount }] = await db.select({ value: count() }).from(communityTopics);
      if (reviewsCount === 0 || topicsCount === 0) {
        await db.insert(users).values([
          {
            uid: "beautyt-community-sara",
            email: "sara.community@beautyt.local",
            displayName: "\u0633\u0627\u0631\u0627 \u0645\u062D\u0645\u062F\u06CC",
            role: "user",
            consentAccepted: true
          },
          {
            uid: "beautyt-community-aria",
            email: "aria.community@beautyt.local",
            displayName: "\u0622\u0631\u06CC\u0627 \u0631\u0627\u062F",
            role: "user",
            consentAccepted: true
          }
        ]).onConflictDoNothing();
        const [saraUser] = await db.select().from(users).where(eq(users.uid, "beautyt-community-sara")).limit(1);
        const [ariaUser] = await db.select().from(users).where(eq(users.uid, "beautyt-community-aria")).limit(1);
        if (saraUser && ariaUser) {
          if (reviewsCount === 0) {
            const firstProducts = await db.select().from(products).orderBy(products.id).limit(4);
            if (firstProducts.length > 0) {
              const seedReviews = [
                {
                  productId: firstProducts[0].id,
                  userId: saraUser.id,
                  authorName: "\u0633\u0627\u0631\u0627 \u0645\u062D\u0645\u062F\u06CC",
                  skinTypeSnapshot: "sensitive",
                  rating: 5,
                  comment: "\u067E\u0648\u0633\u062A \u0645\u0646 \u062E\u06CC\u0644\u06CC \u0628\u0647 \u0634\u0648\u06CC\u0646\u062F\u0647\u200C\u0647\u0627 \u0648\u0627\u06A9\u0646\u0634 \u0646\u0634\u0648\u0646 \u0645\u06CC\u062F\u0647 \u0648\u0644\u06CC \u0628\u0639\u062F \u0627\u0632 \u062F\u0648 \u0647\u0641\u062A\u0647 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0635\u0644\u0627\u064B \u062D\u0633 \u06A9\u0634\u06CC\u062F\u06AF\u06CC \u06CC\u0627 \u0642\u0631\u0645\u0632\u06CC \u0646\u062F\u0627\u0634\u062A\u0645 \u0648 \u06A9\u0627\u0645\u0644\u0627\u064B \u0645\u0644\u0627\u06CC\u0645\u0647."
                },
                ...firstProducts[1] ? [
                  {
                    productId: firstProducts[1].id,
                    userId: ariaUser.id,
                    authorName: "\u0622\u0631\u06CC\u0627 \u0631\u0627\u062F",
                    skinTypeSnapshot: "combination",
                    rating: 5,
                    comment: "\u062C\u0630\u0628 \u0628\u0633\u06CC\u0627\u0631 \u0633\u0631\u06CC\u0639 \u0628\u062F\u0648\u0646 \u0686\u0633\u0628\u0646\u062F\u06AF\u06CC\u061B \u0686\u0631\u0628\u06CC \u0646\u0627\u062D\u06CC\u0647 T \u0628\u0639\u062F \u0627\u0632 \u0633\u0647 \u0647\u0641\u062A\u0647 \u06A9\u0627\u0645\u0644\u0627\u064B \u0645\u062A\u0639\u0627\u062F\u0644 \u0634\u062F \u0648 \u0645\u0646\u0627\u0641\u0630 \u062E\u06CC\u0644\u06CC \u062A\u0645\u06CC\u0632\u062A\u0631 \u062F\u06CC\u062F\u0647 \u0645\u06CC\u0634\u0646."
                  }
                ] : [],
                ...firstProducts[2] ? [
                  {
                    productId: firstProducts[2].id,
                    userId: saraUser.id,
                    authorName: "\u0633\u0627\u0631\u0627 \u0645\u062D\u0645\u062F\u06CC",
                    skinTypeSnapshot: "dry",
                    rating: 5,
                    comment: "\u0634\u0628\u200C\u0647\u0627 \u0628\u0639\u062F \u0627\u0632 \u0633\u0631\u0645 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u06A9\u0646\u0645\u060C \u062A\u0627 \u0635\u0628\u062D \u0631\u0637\u0648\u0628\u062A \u067E\u0648\u0633\u062A \u0631\u0648 \u0646\u06AF\u0647 \u0645\u06CC\u200C\u062F\u0627\u0631\u0647 \u0648 \u067E\u0648\u0633\u062A\u0647\u200C\u0631\u06CC\u0632\u06CC \u0627\u0637\u0631\u0627\u0641 \u0628\u06CC\u0646\u06CC \u06A9\u0627\u0645\u0644 \u0628\u0631\u0637\u0631\u0641 \u0634\u062F."
                  }
                ] : []
              ];
              await db.insert(productReviews).values(seedReviews);
            }
          }
          if (topicsCount === 0) {
            const insertedTopics = await db.insert(communityTopics).values([
              {
                userId: saraUser.id,
                authorName: "\u0633\u0627\u0631\u0627 \u0645\u062D\u0645\u062F\u06CC",
                title: "\u062A\u0631\u06A9\u06CC\u0628 \u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F \u06F4\u066A \u0628\u0627 \u0622\u0632\u0644\u0627\u0626\u06CC\u06A9 \u0627\u0633\u06CC\u062F \u0628\u0631\u0627\u06CC \u062C\u0627\u06CC \u062C\u0648\u0634 \u0686\u0637\u0648\u0631\u0647\u061F",
                body: "\u067E\u0648\u0633\u062A\u0645 \u0645\u062E\u062A\u0644\u0637 \u0648 \u06A9\u0645\u06CC \u062D\u0633\u0627\u0633\u0647. \u0645\u06CC\u200C\u062E\u0648\u0627\u0645 \u0628\u062F\u0648\u0646\u0645 \u0628\u0647\u062A\u0631\u0647 \u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F \u0631\u0648 \u0635\u0628\u062D \u0628\u0632\u0646\u0645 \u0648 \u0622\u0632\u0644\u0627\u0626\u06CC\u06A9 \u0631\u0648 \u0634\u0628\u060C \u06CC\u0627 \u0645\u06CC\u0634\u0647 \u0647\u0631 \u062F\u0648 \u0631\u0648 \u06CC\u06A9 \u0634\u0628 \u067E\u0634\u062A \u0633\u0631 \u0647\u0645 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0631\u062F\u061F \u062A\u062C\u0631\u0628\u0647 \u0634\u0645\u0627 \u0686\u06CC\u0647\u061F",
                category: "ingredients",
                skinTypeTag: "combination"
              },
              {
                userId: ariaUser.id,
                authorName: "\u0622\u0631\u06CC\u0627 \u0631\u0627\u062F",
                title: "\u062A\u062C\u0631\u0628\u0647 \u0634\u0645\u0627 \u0627\u0632 \u0633\u0631\u0645 \u067E\u067E\u062A\u06CC\u062F \u0648 \u0631\u0632\u0645\u0627\u0631\u06CC \u0628\u0631\u0627\u06CC \u0686\u0631\u0628\u06CC \u06A9\u0641 \u0633\u0631 \u0648 \u062A\u0631\u0627\u06A9\u0645 \u0645\u0648",
                body: "\u062D\u062F\u0648\u062F \u0633\u0647 \u0647\u0641\u062A\u0647 \u0627\u0633\u062A \u0634\u0627\u0645\u067E\u0648\u06CC \u0631\u0632\u0645\u0627\u0631\u06CC \u0628\u062F\u0648\u0646 \u0633\u0648\u0644\u0641\u0627\u062A \u0648 \u0633\u0631\u0645 \u0631\u06CC\u0634\u0647 \u0645\u0648 \u0631\u0648 \u0634\u0631\u0648\u0639 \u06A9\u0631\u062F\u0645. \u0686\u0631\u0628\u06CC \u06A9\u0641 \u0633\u0631\u0645 \u062E\u06CC\u0644\u06CC \u0628\u0647\u062A\u0631 \u0634\u062F\u0647. \u0686\u0646\u062F \u0647\u0641\u062A\u0647 \u0637\u0648\u0644 \u06A9\u0634\u06CC\u062F \u062A\u0627 \u06A9\u0627\u0647\u0634 \u0631\u06CC\u0632\u0634 \u0631\u0648 \u0648\u0627\u0636\u062D \u0628\u0628\u06CC\u0646\u06CC\u062F\u061F",
                category: "haircare",
                skinTypeTag: "oily"
              },
              {
                userId: saraUser.id,
                authorName: "\u0633\u0627\u0631\u0627 \u0645\u062D\u0645\u062F\u06CC",
                title: "\u0628\u06CC\u0646 \u0633\u0631\u0645 \u0634\u0628 \u0631\u062A\u06CC\u0646\u0627\u0644 \u0648 \u0644\u0627\u06CC\u0647\u200C\u0628\u0631\u062F\u0627\u0631 BHA \u0686\u0646\u062F \u0634\u0628 \u0641\u0627\u0635\u0644\u0647 \u0628\u0630\u0627\u0631\u06CC\u0645\u061F",
                body: "\u0628\u0631\u0627\u06CC \u067E\u0648\u0633\u062A\u200C\u0647\u0627\u06CC \u0646\u0631\u0645\u0627\u0644 \u062A\u0627 \u0686\u0631\u0628 \u06A9\u0647 \u062A\u0627\u0632\u0647 \u0645\u06CC\u200C\u062E\u0648\u0627\u0646 \u0631\u062A\u06CC\u0646\u0627\u0644 \u06F0.\u06F0\u06F5\u066A \u0631\u0648 \u0648\u0627\u0631\u062F \u0631\u0648\u062A\u06CC\u0646 \u06A9\u0646\u0646\u060C \u0647\u0641\u062A\u0647\u200C\u0627\u06CC \u062F\u0648 \u0634\u0628 \u06A9\u0627\u0641\u06CC\u0647 \u06CC\u0627 \u0628\u0627 BHA \u062A\u062F\u0627\u062E\u0644 \u0627\u06CC\u062C\u0627\u062F \u0645\u06CC\u200C\u06A9\u0646\u0647\u061F",
                category: "routine",
                skinTypeTag: "oily"
              }
            ]).returning();
            if (insertedTopics.length > 0) {
              await db.insert(communityReplies).values([
                {
                  topicId: insertedTopics[0].id,
                  userId: ariaUser.id,
                  authorName: "\u0622\u0631\u06CC\u0627 \u0631\u0627\u062F",
                  body: "\u0645\u0646 \u062F\u0642\u06CC\u0642\u0627\u064B \u0647\u0645\u06CC\u0646 \u062A\u0631\u06A9\u06CC\u0628 \u0631\u0648 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u06A9\u0646\u0645\u061B \u0635\u0628\u062D\u200C\u0647\u0627 \u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F + \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0648 \u06CC\u06A9 \u0634\u0628 \u062F\u0631 \u0645\u06CC\u0648\u0646 \u0622\u0632\u0644\u0627\u0626\u06CC\u06A9 \u0627\u0633\u06CC\u062F \u0631\u0648\u06CC \u067E\u0648\u0633\u062A \u06A9\u0627\u0645\u0644\u0627\u064B \u062E\u0634\u06A9\u060C \u0647\u06CC\u0686 \u0633\u0648\u0632\u0634\u06CC \u0627\u06CC\u062C\u0627\u062F \u0646\u06A9\u0631\u062F."
                },
                ...insertedTopics[1] ? [
                  {
                    topicId: insertedTopics[1].id,
                    userId: saraUser.id,
                    authorName: "\u0633\u0627\u0631\u0627 \u0645\u062D\u0645\u062F\u06CC",
                    body: "\u0628\u0631\u0627\u06CC \u0645\u0646 \u0627\u0632 \u0647\u0641\u062A\u0647 \u0634\u0634\u0645 \u062A\u063A\u06CC\u06CC\u0631 \u062D\u062C\u0645 \u0648 \u06A9\u0645\u062A\u0631 \u0634\u062F\u0646 \u0631\u06CC\u0632\u0634 \u0645\u0648\u0642\u0639 \u0634\u0633\u062A\u0634\u0648 \u06A9\u0627\u0645\u0644\u0627\u064B \u0645\u062D\u0633\u0648\u0633 \u0628\u0648\u062F\u060C \u0645\u062E\u0635\u0648\u0635\u0627\u064B \u0648\u0642\u062A\u06CC \u0631\u0648\u06CC \u06A9\u0641 \u0633\u0631 \u062A\u0645\u06CC\u0632 \u0645\u0627\u0633\u0627\u0698 \u0645\u06CC\u062F\u0645."
                  }
                ] : []
              ]);
            }
          }
        }
      }
      const [{ value: votesCount }] = await db.select({ value: count() }).from(topicVotes);
      if (votesCount === 0) {
        const seedTopics = await db.select().from(communityTopics).orderBy(communityTopics.id).limit(3);
        const [saraUser] = await db.select().from(users).where(eq(users.uid, "beautyt-community-sara")).limit(1);
        const [ariaUser] = await db.select().from(users).where(eq(users.uid, "beautyt-community-aria")).limit(1);
        if (saraUser && ariaUser && seedTopics.length > 0) {
          const initialVotes = [
            { topicId: seedTopics[0].id, userId: saraUser.id, vote: 1 },
            { topicId: seedTopics[0].id, userId: ariaUser.id, vote: 1 },
            ...seedTopics[1] ? [{ topicId: seedTopics[1].id, userId: saraUser.id, vote: 1 }] : []
          ];
          await db.insert(topicVotes).values(initialVotes).onConflictDoNothing();
        }
      }
      const [{ value: promoCount }] = await db.select({ value: count() }).from(promoCodes);
      if (promoCount === 0) {
        await db.insert(promoCodes).values({
          code: "SCIENCE10",
          titleFa: "\u06F1\u06F0\u066A \u062A\u062E\u0641\u06CC\u0641 \u0639\u0644\u0645\u06CC \u0641\u0639\u0627\u0644 \u0634\u062F",
          titleEn: "10% Science discount applied",
          discountType: "percent",
          discountPercent: 10,
          discountAmountIrr: 0,
          maxDiscountIrr: null,
          freeShipping: false,
          scope: "all",
          productIds: [],
          minOrderIrr: 0,
          maxOrderIrr: null,
          usageLimit: null,
          usedCount: 0,
          perUserLimit: 0,
          firstOrderOnly: false,
          isActive: true
        }).onConflictDoNothing();
      }
    } catch (error) {
      seedPromise = null;
      console.error("Database seed warning:", error);
    }
  })();
  return seedPromise;
}

// src/lib/avatar.ts
var DEFAULT_AVATAR_SETTINGS = {
  zoom: 1,
  offsetX: 50,
  offsetY: 50,
  shape: "circle",
  ringStyle: "rose",
  filter: "natural",
  showInCommunity: true,
  preset: "balanced"
};
function clampNumber(value, min, max, fallback) {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}
function normalizeAvatarSettings(input) {
  const shape = input?.shape === "squircle" ? "squircle" : "circle";
  const ringStyle = input?.ringStyle === "pearl" || input?.ringStyle === "minimal" ? input.ringStyle : "rose";
  const filter = input?.filter === "warm" || input?.filter === "mono" ? input.filter : "natural";
  const preset = input?.preset === "ultra" || input?.preset === "hd" ? input.preset : "balanced";
  const normalized = {
    zoom: clampNumber(input?.zoom, 1, 2.5, DEFAULT_AVATAR_SETTINGS.zoom),
    offsetX: clampNumber(input?.offsetX, 0, 100, DEFAULT_AVATAR_SETTINGS.offsetX),
    offsetY: clampNumber(input?.offsetY, 0, 100, DEFAULT_AVATAR_SETTINGS.offsetY),
    shape,
    ringStyle,
    filter,
    showInCommunity: typeof input?.showInCommunity === "boolean" ? input.showInCommunity : DEFAULT_AVATAR_SETTINGS.showInCommunity,
    preset
  };
  if (typeof input?.compressedBytes === "number" && Number.isFinite(input.compressedBytes) && input.compressedBytes > 0) {
    normalized.compressedBytes = Math.round(input.compressedBytes);
  }
  if (typeof input?.originalBytes === "number" && Number.isFinite(input.originalBytes) && input.originalBytes > 0) {
    normalized.originalBytes = Math.round(input.originalBytes);
  }
  if (typeof input?.version === "number" && Number.isFinite(input.version) && input.version > 0) {
    normalized.version = Math.round(input.version);
  }
  return normalized;
}

// src/lib/pricing.ts
function getDiscountPercent(discountPercent) {
  const n = Number(discountPercent ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(95, Math.max(0, Math.round(n)));
}
function applyProductDiscount(priceUsd, priceIrr, discountPercent) {
  const pct = getDiscountPercent(discountPercent);
  const originalUsd = Math.max(0, Math.round(priceUsd || 0));
  const originalIrr = Math.max(0, Math.round(priceIrr || 0));
  if (pct <= 0) {
    return {
      discountPercent: 0,
      hasDiscount: false,
      finalUsd: originalUsd,
      finalIrr: originalIrr,
      originalUsd,
      originalIrr
    };
  }
  const factor = (100 - pct) / 100;
  return {
    discountPercent: pct,
    hasDiscount: true,
    finalUsd: Math.max(0, Math.round(originalUsd * factor)),
    finalIrr: Math.max(0, Math.round(originalIrr * factor)),
    originalUsd,
    originalIrr
  };
}

// src/lib/promo.ts
function computeBaseShippingFeeIrr(subtotalIrr, shippingFeeIrr, freeShippingThresholdIrr = 0) {
  if (subtotalIrr <= 0) return 0;
  const base = Math.max(0, Math.round(Number(shippingFeeIrr) || 0));
  if (base === 0) return 0;
  const threshold = Math.max(0, Math.round(Number(freeShippingThresholdIrr) || 0));
  if (threshold > 0 && subtotalIrr >= threshold) return 0;
  return base;
}
function toTimestamp(val) {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  const ts = d.getTime();
  return Number.isFinite(ts) ? ts : null;
}
function formatTomanEn(n) {
  return Math.round(n).toLocaleString("en-US");
}
function formatTomanFa(n) {
  return Math.round(n).toLocaleString("fa-IR");
}
function buildPromoSummaryLabels(promo) {
  if (promo.titleFa?.trim() && promo.titleEn?.trim()) {
    return { labelFa: promo.titleFa.trim(), labelEn: promo.titleEn.trim() };
  }
  const partsFa = [];
  const partsEn = [];
  if (promo.discountType === "percent" && promo.discountPercent > 0) {
    let fa = `${formatTomanFa(promo.discountPercent)}\u066A \u062A\u062E\u0641\u06CC\u0641`;
    let en = `${promo.discountPercent}% off`;
    if (promo.maxDiscountIrr && promo.maxDiscountIrr > 0) {
      fa += ` (\u062A\u0627 \u0633\u0642\u0641 ${formatTomanFa(promo.maxDiscountIrr)} \u062A\u0648\u0645\u0627\u0646)`;
      en += ` (up to ${formatTomanEn(promo.maxDiscountIrr)} Toman)`;
    }
    partsFa.push(fa);
    partsEn.push(en);
  } else if (promo.discountType === "fixed_irr" && promo.discountAmountIrr > 0) {
    const capped = promo.maxDiscountIrr && promo.maxDiscountIrr > 0 ? Math.min(promo.discountAmountIrr, promo.maxDiscountIrr) : promo.discountAmountIrr;
    partsFa.push(`${formatTomanFa(capped)} \u062A\u0648\u0645\u0627\u0646 \u062A\u062E\u0641\u06CC\u0641`);
    partsEn.push(`${formatTomanEn(capped)} Toman off`);
  }
  if (promo.freeShipping || promo.discountType === "free_shipping") {
    partsFa.push("\u0627\u0631\u0633\u0627\u0644 \u0631\u0627\u06CC\u06AF\u0627\u0646");
    partsEn.push("Free Shipping");
  }
  if (promo.scope === "selected") {
    partsFa.push("\u0631\u0648\u06CC \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0645\u0646\u062A\u062E\u0628");
    partsEn.push("on selected items");
  }
  return {
    labelFa: promo.titleFa?.trim() || partsFa.join(" + ") || "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0641\u0639\u0627\u0644 \u0634\u062F",
    labelEn: promo.titleEn?.trim() || partsEn.join(" + ") || "Promo code applied"
  };
}
function evaluatePromoForCart(params) {
  const {
    promo,
    items,
    shippingFeeIrr = 0,
    freeShippingThresholdIrr = 0,
    userCompletedOrdersCount = 0,
    userPromoUsedCount = 0,
    now = /* @__PURE__ */ new Date(),
    tomanPerUsdCent = 680
  } = params;
  const subtotalIrr = items.reduce(
    (sum, i) => sum + Math.max(0, Math.round(i.unitPriceIrr)) * Math.max(1, Math.round(i.quantity)),
    0
  );
  const subtotalUsd = items.reduce(
    (sum, i) => sum + Math.max(0, Math.round(i.unitPriceUsd)) * Math.max(1, Math.round(i.quantity)),
    0
  );
  const baseShippingFeeIrr = computeBaseShippingFeeIrr(
    subtotalIrr,
    shippingFeeIrr,
    freeShippingThresholdIrr
  );
  const baseTotalIrr = subtotalIrr + baseShippingFeeIrr;
  const baseShippingUsd = Math.round(baseShippingFeeIrr / tomanPerUsdCent);
  const baseTotalUsd = subtotalUsd + baseShippingUsd;
  const discountType = promo.discountType === "fixed_irr" || promo.discountType === "free_shipping" ? promo.discountType : "percent";
  const grantsFreeShipping = Boolean(promo.freeShipping || discountType === "free_shipping");
  const labels = buildPromoSummaryLabels(promo);
  const fail = (errorFa, errorEn) => ({
    valid: false,
    code: promo.code.toUpperCase(),
    discountType,
    discountPercent: 0,
    discountAmountIrr: 0,
    discountIrr: 0,
    discountUsd: 0,
    freeShipping: false,
    baseShippingFeeIrr,
    finalShippingFeeIrr: baseShippingFeeIrr,
    shippingSavedIrr: 0,
    subtotalIrr,
    subtotalUsd,
    eligibleSubtotalIrr: 0,
    eligibleProductIds: [],
    totalIrr: baseTotalIrr,
    totalUsd: baseTotalUsd,
    labelFa: labels.labelFa,
    labelEn: labels.labelEn,
    errorFa,
    errorEn
  });
  if (!promo.isActive) {
    return fail("\u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u062F\u0631 \u062D\u0627\u0644 \u062D\u0627\u0636\u0631 \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0627\u0633\u062A.", "This promo code is currently inactive.");
  }
  const nowTs = now.getTime();
  const startsTs = toTimestamp(promo.startsAt);
  if (startsTs !== null && nowTs < startsTs) {
    return fail("\u0632\u0645\u0627\u0646 \u0634\u0631\u0648\u0639 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0647\u0646\u0648\u0632 \u0641\u0631\u0627 \u0646\u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A.", "This promo code is not active yet.");
  }
  const expiresTs = toTimestamp(promo.expiresAt);
  if (expiresTs !== null && nowTs > expiresTs) {
    return fail("\u0645\u0647\u0644\u062A \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0628\u0647 \u067E\u0627\u06CC\u0627\u0646 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A.", "This promo code has expired.");
  }
  if (promo.usageLimit !== null && promo.usageLimit > 0 && promo.usedCount >= promo.usageLimit) {
    return fail(
      "\u0638\u0631\u0641\u06CC\u062A \u06A9\u0644 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0628\u0647 \u0627\u062A\u0645\u0627\u0645 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A.",
      "This promo code has reached its total usage limit."
    );
  }
  if (promo.firstOrderOnly && userCompletedOrdersCount > 0) {
    return fail(
      "\u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0641\u0642\u0637 \u0645\u062E\u0635\u0648\u0635 \u0627\u0648\u0644\u06CC\u0646 \u0633\u0641\u0627\u0631\u0634 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u062C\u062F\u06CC\u062F \u0627\u0633\u062A.",
      "This promo code is valid for your first order only."
    );
  }
  if (promo.perUserLimit !== null && promo.perUserLimit > 0 && userPromoUsedCount >= promo.perUserLimit) {
    return fail(
      "\u0633\u0642\u0641 \u0645\u062C\u0627\u0632 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0628\u0631\u0627\u06CC \u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0634\u0645\u0627 \u062A\u06A9\u0645\u06CC\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A.",
      "You have already reached the usage limit for this promo code."
    );
  }
  if (items.length === 0 || subtotalIrr <= 0) {
    return fail("\u0633\u0628\u062F \u062E\u0631\u06CC\u062F \u0634\u0645\u0627 \u062E\u0627\u0644\u06CC \u0627\u0633\u062A.", "Your cart is empty.");
  }
  const scope = promo.scope === "selected" ? "selected" : "all";
  const selectedSet = new Set(
    Array.isArray(promo.productIds) ? promo.productIds.map((id) => Number(id)).filter((id) => id > 0) : []
  );
  const eligibleItems = scope === "selected" ? items.filter((item) => selectedSet.has(item.productId)) : items;
  if (scope === "selected" && eligibleItems.length === 0) {
    return fail(
      "\u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0641\u0642\u0637 \u0631\u0648\u06CC \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0627\u0646\u062A\u062E\u0627\u0628\u06CC \u062A\u0639\u0631\u06CC\u0641\u200C\u0634\u062F\u0647 \u0627\u0639\u0645\u0627\u0644 \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u062F\u0631 \u0633\u0628\u062F \u0634\u0645\u0627 \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F.",
      "This promo code only applies to selected products not currently in your cart."
    );
  }
  if (promo.minOrderIrr > 0 && subtotalIrr < promo.minOrderIrr) {
    return fail(
      `\u062D\u062F\u0627\u0642\u0644 \u0645\u0628\u0644\u063A \u0633\u0628\u062F \u062E\u0631\u06CC\u062F \u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u06A9\u062F ${formatTomanFa(promo.minOrderIrr)} \u062A\u0648\u0645\u0627\u0646 \u0627\u0633\u062A.`,
      `Minimum cart subtotal of ${formatTomanEn(promo.minOrderIrr)} Toman is required.`
    );
  }
  if (promo.maxOrderIrr !== null && promo.maxOrderIrr > 0 && subtotalIrr > promo.maxOrderIrr) {
    return fail(
      `\u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0641\u0642\u0637 \u0628\u0631\u0627\u06CC \u0633\u0628\u062F\u0647\u0627\u06CC \u062E\u0631\u06CC\u062F \u062A\u0627 \u0633\u0642\u0641 ${formatTomanFa(promo.maxOrderIrr)} \u062A\u0648\u0645\u0627\u0646 \u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A.`,
      `This promo code is only valid for orders up to ${formatTomanEn(promo.maxOrderIrr)} Toman.`
    );
  }
  const eligibleSubtotalIrr = eligibleItems.reduce(
    (sum, i) => sum + Math.max(0, Math.round(i.unitPriceIrr)) * Math.max(1, Math.round(i.quantity)),
    0
  );
  let rawDiscountIrr = 0;
  let effectivePercent = 0;
  if (discountType === "percent") {
    effectivePercent = Math.min(95, Math.max(0, Math.round(promo.discountPercent)));
    rawDiscountIrr = Math.round(eligibleSubtotalIrr * (effectivePercent / 100));
  } else if (discountType === "fixed_irr") {
    rawDiscountIrr = Math.max(0, Math.round(promo.discountAmountIrr));
  }
  if (promo.maxDiscountIrr !== null && promo.maxDiscountIrr > 0) {
    rawDiscountIrr = Math.min(rawDiscountIrr, promo.maxDiscountIrr);
  }
  const discountIrr = Math.min(eligibleSubtotalIrr, Math.max(0, rawDiscountIrr));
  const discountUsd = subtotalIrr > 0 ? Math.min(subtotalUsd, Math.round(discountIrr / tomanPerUsdCent)) : 0;
  const finalShippingFeeIrr = grantsFreeShipping ? 0 : baseShippingFeeIrr;
  const shippingSavedIrr = Math.max(0, baseShippingFeeIrr - finalShippingFeeIrr);
  const finalShippingUsd = Math.round(finalShippingFeeIrr / tomanPerUsdCent);
  const totalIrr = Math.max(0, subtotalIrr - discountIrr) + finalShippingFeeIrr;
  const totalUsd = Math.max(0, subtotalUsd - discountUsd) + finalShippingUsd;
  return {
    valid: true,
    code: promo.code.toUpperCase(),
    discountType,
    discountPercent: effectivePercent,
    discountAmountIrr: promo.discountAmountIrr,
    discountIrr,
    discountUsd,
    freeShipping: grantsFreeShipping,
    baseShippingFeeIrr,
    finalShippingFeeIrr,
    shippingSavedIrr,
    subtotalIrr,
    subtotalUsd,
    eligibleSubtotalIrr,
    eligibleProductIds: Array.from(new Set(eligibleItems.map((i) => i.productId))),
    totalIrr,
    totalUsd,
    labelFa: labels.labelFa,
    labelEn: labels.labelEn
  };
}

// src/lib/orderWorkflow.ts
var ORDER_STATUS_META = {
  awaiting_payment: {
    value: "awaiting_payment",
    fa: "\u062B\u0628\u062A \u0633\u0641\u0627\u0631\u0634 (\u062F\u0631 \u0627\u0646\u062A\u0638\u0627\u0631 \u067E\u0631\u062F\u0627\u062E\u062A)",
    en: "Order Placed (Awaiting Payment)",
    shortFa: "\u062B\u0628\u062A \u0633\u0641\u0627\u0631\u0634",
    shortEn: "Placed",
    stepOrder: 0,
    smsImportant: false
  },
  confirmed: {
    value: "confirmed",
    fa: "\u062A\u0623\u06CC\u06CC\u062F \u067E\u0631\u062F\u0627\u062E\u062A",
    en: "Payment Confirmed",
    shortFa: "\u062A\u0623\u06CC\u06CC\u062F \u067E\u0631\u062F\u0627\u062E\u062A",
    shortEn: "Confirmed",
    stepOrder: 1,
    smsImportant: true
  },
  preparing: {
    value: "preparing",
    fa: "\u0622\u0645\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC \u0633\u0641\u0627\u0631\u0634",
    en: "Preparing Order",
    shortFa: "\u0622\u0645\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC",
    shortEn: "Preparing",
    stepOrder: 2,
    smsImportant: true
  },
  handed_to_carrier: {
    value: "handed_to_carrier",
    fa: "\u062A\u062D\u0648\u06CC\u0644 \u0628\u0647 \u0634\u0631\u06A9\u062A \u062D\u0645\u0644\u200C\u0648\u0646\u0642\u0644",
    en: "Handed to Carrier",
    shortFa: "\u062A\u062D\u0648\u06CC\u0644 \u0628\u0647 \u067E\u0633\u062A",
    shortEn: "With Carrier",
    stepOrder: 3,
    smsImportant: true
  },
  shipped: {
    value: "shipped",
    fa: "\u0627\u0631\u0633\u0627\u0644 \u0634\u062F\u0647",
    en: "Shipped",
    shortFa: "\u0627\u0631\u0633\u0627\u0644 \u0634\u062F\u0647",
    shortEn: "Shipped",
    stepOrder: 4,
    smsImportant: true
  },
  out_for_delivery: {
    value: "out_for_delivery",
    fa: "\u062F\u0631 \u062D\u0627\u0644 \u062A\u0648\u0632\u06CC\u0639",
    en: "Out for Delivery",
    shortFa: "\u062F\u0631 \u062D\u0627\u0644 \u062A\u0648\u0632\u06CC\u0639",
    shortEn: "Out for Delivery",
    stepOrder: 5,
    smsImportant: true
  },
  delivered: {
    value: "delivered",
    fa: "\u062A\u062D\u0648\u06CC\u0644 \u0645\u0634\u062A\u0631\u06CC",
    en: "Delivered to Customer",
    shortFa: "\u062A\u062D\u0648\u06CC\u0644 \u0645\u0634\u062A\u0631\u06CC",
    shortEn: "Delivered",
    stepOrder: 6,
    smsImportant: true
  },
  cancelled: {
    value: "cancelled",
    fa: "\u0644\u063A\u0648 \u0634\u062F\u0647",
    en: "Cancelled",
    shortFa: "\u0644\u063A\u0648 \u0634\u062F\u0647",
    shortEn: "Cancelled",
    stepOrder: -1,
    smsImportant: true
  },
  returned: {
    value: "returned",
    fa: "\u0645\u0631\u062C\u0648\u0639 \u0634\u062F\u0647",
    en: "Returned",
    shortFa: "\u0645\u0631\u062C\u0648\u0639 \u0634\u062F\u0647",
    shortEn: "Returned",
    stepOrder: -2,
    smsImportant: true
  }
};
var ORDER_STATUS_LIST = [
  ORDER_STATUS_META.awaiting_payment,
  ORDER_STATUS_META.confirmed,
  ORDER_STATUS_META.preparing,
  ORDER_STATUS_META.handed_to_carrier,
  ORDER_STATUS_META.shipped,
  ORDER_STATUS_META.out_for_delivery,
  ORDER_STATUS_META.delivered,
  ORDER_STATUS_META.cancelled,
  ORDER_STATUS_META.returned
];
var ALLOWED_ORDER_TRANSITIONS = {
  awaiting_payment: ["confirmed", "cancelled"],
  confirmed: ["preparing", "handed_to_carrier", "shipped", "cancelled"],
  preparing: ["handed_to_carrier", "shipped", "cancelled"],
  handed_to_carrier: ["shipped", "out_for_delivery", "delivered", "returned"],
  shipped: ["out_for_delivery", "delivered", "returned"],
  out_for_delivery: ["delivered", "returned"],
  delivered: ["returned"],
  cancelled: [],
  returned: []
};
function isValidOrderStatus(value) {
  return Object.prototype.hasOwnProperty.call(ORDER_STATUS_META, value);
}
function canTransitionOrderStatus(from, to) {
  if (!isValidOrderStatus(to)) return false;
  if (from === to) return true;
  if (!isValidOrderStatus(from)) return false;
  return ALLOWED_ORDER_TRANSITIONS[from].includes(to);
}
function getOrderStatusLabelFa(status) {
  return isValidOrderStatus(status) ? ORDER_STATUS_META[status].fa : status;
}
var SHIPPING_METHODS = [
  {
    code: "pishtaz",
    labelFa: "\u067E\u0633\u062A \u067E\u06CC\u0634\u062A\u0627\u0632",
    labelEn: "Pishtaz Post",
    estimatedDaysFa: "\u06F2 \u062A\u0627 \u06F4 \u0631\u0648\u0632 \u06A9\u0627\u0631\u06CC",
    estimatedDaysEn: "2-4 business days"
  },
  {
    code: "special",
    labelFa: "\u067E\u0633\u062A \u0648\u06CC\u0698\u0647",
    labelEn: "Special Express Post",
    estimatedDaysFa: "\u06F1 \u062A\u0627 \u06F2 \u0631\u0648\u0632 \u06A9\u0627\u0631\u06CC",
    estimatedDaysEn: "1-2 business days"
  },
  {
    code: "tipax",
    labelFa: "\u062A\u06CC\u067E\u0627\u06A9\u0633",
    labelEn: "Tipax Courier",
    estimatedDaysFa: "\u06F1 \u062A\u0627 \u06F3 \u0631\u0648\u0632 \u06A9\u0627\u0631\u06CC",
    estimatedDaysEn: "1-3 business days"
  },
  {
    code: "express_city",
    labelFa: "\u067E\u06CC\u06A9 \u0634\u0647\u0631\u06CC",
    labelEn: "Same-Day City Courier",
    estimatedDaysFa: "\u0647\u0645\u0627\u0646 \u0631\u0648\u0632 (\u0634\u0647\u0631 \u0645\u0628\u062F\u0627)",
    estimatedDaysEn: "Same day (origin city)"
  }
];
function normLoc(val) {
  return String(val || "").trim().replace(/\u200c/g, " ").replace(/ي/g, "\u06CC").replace(/ك/g, "\u06A9").replace(/\s+/g, " ").toLowerCase();
}
function calculateShippingQuote(params) {
  const targetMethod = (params.methodCode || "pishtaz").trim().toLowerCase();
  const normProvince = normLoc(params.province);
  const normCity = normLoc(params.city);
  const subtotal = Math.max(0, Math.round(params.subtotalIrr || 0));
  const totalWeightGrams = Math.max(0, Math.round(params.totalWeightGrams || 0));
  const billableKg = totalWeightGrams > 0 ? Math.max(0.5, Math.ceil(totalWeightGrams / 500) * 0.5) : 0.5;
  const activeRules = params.rules.filter(
    (r) => r.isActive && (!r.methodCode || r.methodCode.toLowerCase() === targetMethod)
  );
  const cityMatch = normCity ? activeRules.find(
    (r) => normLoc(r.city) === normCity && (!r.province || !normProvince || normLoc(r.province) === normProvince)
  ) : void 0;
  const provinceMatch = !cityMatch && normProvince ? activeRules.find((r) => !normLoc(r.city) && normLoc(r.province) === normProvince) : void 0;
  const defaultMatch = !cityMatch && !provinceMatch ? activeRules.find((r) => r.isDefault || !normLoc(r.province) && !normLoc(r.city)) : void 0;
  const matched = cityMatch || provinceMatch || defaultMatch;
  const matchedRuleScope = cityMatch ? "city" : provinceMatch ? "province" : defaultMatch ? "default" : "storefront_fallback";
  const methodMeta = SHIPPING_METHODS.find((m) => m.code === targetMethod) || SHIPPING_METHODS[0];
  const baseFeeIrr = matched ? Math.max(0, Math.round(matched.baseFeeIrr || 0)) : Math.max(0, Math.round(params.fallbackFeeIrr ?? 65e3));
  const perKgFeeIrr = matched ? Math.max(0, Math.round(matched.perKgFeeIrr || 0)) : 0;
  const freeThresholdIrr = matched ? Math.max(0, Math.round(matched.freeThresholdIrr || 0)) : Math.max(0, Math.round(params.fallbackFreeThresholdIrr ?? 0));
  const extraKg = Math.max(0, billableKg - 0.5);
  const weightFeeIrr = perKgFeeIrr > 0 ? Math.round(extraKg * perKgFeeIrr) : 0;
  const rawShippingIrr = baseFeeIrr + weightFeeIrr;
  const freeShippingApplied = freeThresholdIrr > 0 && subtotal >= freeThresholdIrr;
  const finalShippingIrr = freeShippingApplied ? 0 : rawShippingIrr;
  return {
    methodCode: targetMethod,
    ruleNameFa: matched?.nameFa || methodMeta.labelFa,
    ruleNameEn: matched?.nameEn || methodMeta.labelEn,
    estimatedDaysFa: matched?.estimatedDaysFa || methodMeta.estimatedDaysFa,
    estimatedDaysEn: matched?.estimatedDaysEn || methodMeta.estimatedDaysEn,
    totalWeightGrams,
    billableKg,
    baseFeeIrr,
    weightFeeIrr,
    rawShippingIrr,
    finalShippingIrr,
    freeShippingApplied,
    freeThresholdIrr,
    matchedRuleScope
  };
}

// src/lib/firebase-admin.ts
import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "steadfast-beach-37jcg",
  appId: "1:436866512738:web:6599c236f3ee0c6b9d5e3b",
  apiKey: "AIzaSyCFX3Q06QFfYV_dsy--ZnQGWFDhfaSQ3gE",
  authDomain: "steadfast-beach-37jcg.firebaseapp.com",
  storageBucket: "steadfast-beach-37jcg.firebasestorage.app",
  messagingSenderId: "436866512738",
  measurementId: "",
  oAuthClientId: "436866512738-ge1qsiip3gqaktlbvos5cqnfhbd98ll4.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/lib/firebase-admin.ts
if (!getApps().length) {
  initializeApp({
    projectId: firebase_applet_config_default.projectId
  });
}
var adminAuth = getAuth();

// src/middleware/auth.ts
import crypto from "crypto";
import { eq as eq3 } from "drizzle-orm";

// src/db/users.ts
import { eq as eq2 } from "drizzle-orm";
var INITIAL_ADMIN_EMAIL = "lilotokens@gmail.com";
async function getOrCreateUser(uid, email, displayName) {
  try {
    const isInitialAdmin = email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();
    const existing = await db.select().from(users).where(eq2(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      if (isInitialAdmin && current.role !== "admin") {
        const [updated] = await db.update(users).set({ role: "admin", email }).where(eq2(users.uid, uid)).returning();
        return updated;
      }
      return current;
    }
    const [created] = await db.insert(users).values({
      uid,
      email,
      displayName: displayName || email.split("@")[0],
      role: isInitialAdmin ? "admin" : "user"
    }).onConflictDoUpdate({
      target: users.uid,
      set: { email }
    }).returning();
    return created;
  } catch (error) {
    console.error("Failed to get or create user:", error);
    throw new Error("Database user lookup failed.", { cause: error });
  }
}

// src/middleware/auth.ts
import fs from "fs";
var OTP_COOKIE_NAME = "beautyt_otp_session";
var ADMIN_COOKIE_NAME = "beautyt_admin_session";
var RUNTIME_SECRET_PATH = "/tmp/.beautyt-session-secret";
function loadOrCreateRuntimeSecret() {
  try {
    if (fs.existsSync(RUNTIME_SECRET_PATH)) {
      const existing = fs.readFileSync(RUNTIME_SECRET_PATH, "utf8").trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(RUNTIME_SECRET_PATH, generated, { mode: 384 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString("hex");
  }
}
var RUNTIME_FALLBACK_SECRET = loadOrCreateRuntimeSecret();
function getSessionSecret() {
  return process.env.SESSION_SECRET || RUNTIME_FALLBACK_SECRET;
}
function isHttpsRequest(req) {
  const xfProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  return req.secure || xfProto === "https";
}
function setOtpAuthCookie(req, res, token) {
  const isHttps = isHttpsRequest(req);
  res.cookie(OTP_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    ...isHttps ? { partitioned: true } : {},
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1e3
  });
}
function clearOtpAuthCookie(req, res) {
  const isHttps = isHttpsRequest(req);
  res.clearCookie(OTP_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    ...isHttps ? { partitioned: true } : {},
    path: "/"
  });
}
function setAdminAuthCookie(req, res, token) {
  const isHttps = isHttpsRequest(req);
  res.cookie(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    ...isHttps ? { partitioned: true } : {},
    path: "/",
    maxAge: 4 * 60 * 60 * 1e3
  });
}
function clearAdminAuthCookie(req, res) {
  const isHttps = isHttpsRequest(req);
  res.clearCookie(ADMIN_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    ...isHttps ? { partitioned: true } : {},
    path: "/"
  });
}
function readCookieValue(req, cookieName) {
  const raw = req.headers.cookie;
  if (!raw) return null;
  const pairs = raw.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === cookieName) {
      try {
        return decodeURIComponent(pair.slice(idx + 1).trim());
      } catch {
        return pair.slice(idx + 1).trim();
      }
    }
  }
  return null;
}
function isAllowlistedCsrfOrigin(origin) {
  const normalized = origin.trim().replace(/\/+$/, "");
  if (normalized === "capacitor://localhost" || normalized === "ionic://localhost" || normalized === "https://localhost" || normalized === "http://localhost" || normalized === "http://localhost:3000") {
    return true;
  }
  const extra = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
  if (extra.includes(normalized)) return true;
  const appUrl = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (appUrl && normalized === appUrl) return true;
  const frontendUrl = (process.env.FRONTEND_URL || "").trim().replace(/\/+$/, "");
  if (frontendUrl && normalized === frontendUrl) return true;
  return false;
}
function hasValidCookieCsrf(req) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  if (req.headers["x-requested-with"] === "fetch") return true;
  const origin = req.headers.origin;
  const expectedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (origin && isAllowlistedCsrfOrigin(origin)) return true;
  if (origin && expectedHost) {
    try {
      const originHost = new URL(origin).host;
      return originHost === expectedHost;
    } catch {
      return false;
    }
  }
  return false;
}
function signOtpSessionToken(uid, ttlMs = 7 * 24 * 60 * 60 * 1e3) {
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Date.now() + ttlMs }),
    "utf8"
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
  return `otp.${payload}.${sig}`;
}
function verifyOtpSessionToken(token) {
  if (!token.startsWith("otp.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return { uid: parsed.uid };
  } catch {
    return null;
  }
}
var requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  let token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.split("Bearer ")[1] : null;
  let fromCookie = false;
  if (!token) {
    const cookieToken = readCookieValue(req, OTP_COOKIE_NAME);
    if (cookieToken && cookieToken.startsWith("otp.")) {
      if (!hasValidCookieCsrf(req)) {
        return res.status(403).json({ error: "Cross-site request rejected" });
      }
      token = cookieToken;
      fromCookie = true;
    }
  }
  if (!token) {
    return res.status(401).json({ error: "Authentication required" });
  }
  if (token.startsWith("otp.")) {
    const verified = verifyOtpSessionToken(token);
    if (!verified) {
      if (fromCookie) clearOtpAuthCookie(req, res);
      return res.status(401).json({ error: "Invalid or expired OTP session" });
    }
    try {
      const [dbUser] = await db.select().from(users).where(eq3(users.uid, verified.uid)).limit(1);
      if (!dbUser) {
        if (fromCookie) clearOtpAuthCookie(req, res);
        return res.status(401).json({ error: "Account not found" });
      }
      req.dbUser = dbUser;
      return next();
    } catch (error) {
      console.error("OTP user lookup failed:", error);
      return res.status(500).json({ error: "Authentication lookup failed" });
    }
  }
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decodedToken;
    const email = decodedToken.email || `${decodedToken.uid}@beautyt.local`;
    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      email,
      decodedToken.name || void 0
    );
    req.dbUser = dbUser;
    return next();
  } catch (error) {
    console.error("Error verifying Firebase ID token:", error);
    return res.status(401).json({ error: "Invalid or expired authentication token" });
  }
};
var optionalAuth = async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  let token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.split("Bearer ")[1] : null;
  if (!token) {
    const cookieToken = readCookieValue(req, OTP_COOKIE_NAME);
    if (cookieToken && cookieToken.startsWith("otp.")) {
      token = cookieToken;
    }
  }
  if (!token) return next();
  try {
    if (token.startsWith("otp.")) {
      const verified = verifyOtpSessionToken(token);
      if (verified) {
        const [dbUser] = await db.select().from(users).where(eq3(users.uid, verified.uid)).limit(1);
        if (dbUser) req.dbUser = dbUser;
      }
      return next();
    }
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decodedToken;
    const email = decodedToken.email || `${decodedToken.uid}@beautyt.local`;
    req.dbUser = await getOrCreateUser(
      decodedToken.uid,
      email,
      decodedToken.name || void 0
    );
  } catch {
  }
  return next();
};
function signAdminSessionToken(uid, ttlMs = 4 * 60 * 60 * 1e3) {
  const payload = Buffer.from(
    JSON.stringify({ uid, scope: "admin", exp: Date.now() + ttlMs }),
    "utf8"
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
  return `adm.${payload}.${sig}`;
}
function verifyAdminSessionToken(token) {
  if (!token.startsWith("adm.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed.uid || parsed.scope !== "admin" || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return { uid: parsed.uid, exp: parsed.exp };
  } catch {
    return null;
  }
}
function extractAdminTokenFromRequest(req) {
  const rawHeader = req.headers["x-admin-token"];
  if (typeof rawHeader === "string" && rawHeader.startsWith("adm.")) {
    return rawHeader;
  }
  const cookieToken = readCookieValue(req, ADMIN_COOKIE_NAME);
  if (cookieToken && cookieToken.startsWith("adm.")) {
    if (!hasValidCookieCsrf(req)) return null;
    return cookieToken;
  }
  return null;
}
var requireAdmin = async (req, res, next) => {
  await requireAuth(req, res, () => {
    const token = extractAdminTokenFromRequest(req) || "";
    const verified = token ? verifyAdminSessionToken(token) : null;
    if (!req.dbUser || !verified || verified.uid !== req.dbUser.uid) {
      return res.status(403).json({
        error: "Admin credentials verification required",
        adminLockRequired: true
      });
    }
    return next();
  });
};

// server/services/kavenegar.ts
function getKavenegarApiKey() {
  const key = (process.env.KAVENEGAR_API_KEY || process.env.SMS_API_KEY || "").trim();
  if (!key || key === "MY_KAVENEGAR_API_KEY") return null;
  return key;
}
function isKavenegarConfigured() {
  return Boolean(getKavenegarApiKey());
}
function toKavenegarReceptor(normalizedPhone) {
  const cleaned = normalizedPhone.trim();
  if (/^\+989\d{9}$/.test(cleaned)) {
    return `0${cleaned.slice(3)}`;
  }
  if (/^989\d{9}$/.test(cleaned)) {
    return `0${cleaned.slice(2)}`;
  }
  if (/^09\d{9}$/.test(cleaned)) {
    return cleaned;
  }
  if (cleaned.startsWith("+")) {
    return `00${cleaned.slice(1)}`;
  }
  return cleaned;
}
async function postKavenegarForm(apiKey, endpointPath, params) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== "") body.set(k, v);
  }
  const res = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/${endpointPath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      Accept: "application/json"
    },
    body: body.toString()
  });
  const payload = await res.json().catch(() => null);
  const status = payload?.return?.status;
  if (!res.ok || status !== 200) {
    const apiMsg = payload?.return?.message || res.statusText || "Kavenegar request failed";
    throw new Error(`\u062E\u0637\u0627\u06CC \u0633\u0631\u0648\u06CC\u0633 \u067E\u06CC\u0627\u0645\u06A9 \u06A9\u0627\u0648\u0647\u200C\u0646\u06AF\u0627\u0631 (${status ?? res.status}): ${apiMsg}`);
  }
  return {
    messageId: payload?.entries?.[0]?.messageid
  };
}
async function sendKavenegarOtpSms(normalizedPhone, code) {
  const apiKey = getKavenegarApiKey();
  if (!apiKey) {
    return { mode: "sandbox" };
  }
  const receptor = toKavenegarReceptor(normalizedPhone);
  const template = (process.env.KAVENEGAR_OTP_TEMPLATE || "").trim();
  if (template) {
    const sent2 = await postKavenegarForm(apiKey, "verify/lookup.json", {
      receptor,
      token: code,
      template,
      type: "sms"
    });
    return { mode: "kavenegar_lookup", messageId: sent2.messageId };
  }
  const sender = (process.env.KAVENEGAR_SENDER || "").trim();
  const message = `\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F Cafe Beauty:
${code}
\u0627\u06CC\u0646 \u06A9\u062F \u062A\u0627 \u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A.`;
  const params = {
    receptor,
    message
  };
  if (sender) {
    params.sender = sender;
  }
  const sent = await postKavenegarForm(apiKey, "sms/send.json", params);
  return { mode: "kavenegar_sms", messageId: sent.messageId };
}
async function checkKavenegarAccount() {
  const apiKey = getKavenegarApiKey();
  if (!apiKey) {
    return {
      configured: false,
      ok: false,
      error: "\u06A9\u0644\u06CC\u062F KAVENEGAR_API_KEY \u062F\u0631 \u0645\u062D\u06CC\u0637 \u0633\u0631\u0648\u0631 \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A (\u062D\u0627\u0644\u062A \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC OTP \u0641\u0639\u0627\u0644 \u0627\u0633\u062A)."
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8e3);
    const res = await fetch(
      `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/account/info.json`,
      {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal
      }
    ).finally(() => clearTimeout(timer));
    const payload = await res.json().catch(() => null);
    if (!res.ok || payload?.return?.status !== 200) {
      return {
        configured: true,
        ok: false,
        error: payload?.return?.message || `Kavenegar HTTP ${res.status}`
      };
    }
    return {
      configured: true,
      ok: true,
      remainCredit: payload.entries?.remaincredit,
      expireDate: payload.entries?.expiredate,
      type: payload.entries?.type
    };
  } catch (err) {
    return {
      configured: true,
      ok: false,
      error: err instanceof Error ? err.message : "Kavenegar connection failed"
    };
  }
}

// server/services/postalCarrier.ts
function getEnvValue(name) {
  const val = (process.env[name] || "").trim();
  if (!val || val.startsWith("MY_") || val === "YOUR_KEY_HERE") return null;
  return val;
}
function getCarrierStatuses() {
  const iranPostKey = getEnvValue("IRAN_POST_API_KEY");
  const iranPostClientId = getEnvValue("IRAN_POST_CLIENT_ID");
  const iranPostConfigured = Boolean(iranPostKey && iranPostClientId);
  const tipaxKey = getEnvValue("TIPAX_API_KEY");
  const tipaxConfigured = Boolean(tipaxKey);
  return [
    {
      provider: "iran_post",
      labelFa: "\u067E\u0633\u062A \u062C\u0645\u0647\u0648\u0631\u06CC \u0627\u0633\u0644\u0627\u0645\u06CC \u0627\u06CC\u0631\u0627\u0646 (\u067E\u06CC\u0634\u062A\u0627\u0632/\u0648\u06CC\u0698\u0647)",
      labelEn: "Iran Post (Pishtaz / Special)",
      configured: iranPostConfigured,
      mode: iranPostConfigured ? "live_api" : "requires_credentials",
      requiredEnvVars: ["IRAN_POST_API_KEY", "IRAN_POST_CLIENT_ID"],
      messageFa: iranPostConfigured ? "\u06A9\u0644\u06CC\u062F\u0647\u0627\u06CC \u0648\u0628\u200C\u0633\u0631\u0648\u06CC\u0633 \u067E\u0633\u062A \u0627\u06CC\u0631\u0627\u0646 \u062A\u0646\u0638\u06CC\u0645 \u0634\u062F\u0647 \u0627\u0633\u062A." : "\u0628\u0631\u0627\u06CC \u062B\u0628\u062A \u062E\u0648\u062F\u06A9\u0627\u0631 \u0645\u0631\u0633\u0648\u0644\u0647 \u0648 \u062F\u0631\u06CC\u0627\u0641\u062A \u0628\u0627\u0631\u06A9\u062F \u0631\u0633\u0645\u06CC \u0627\u0632 \u0627\u062F\u0627\u0631\u0647 \u067E\u0633\u062A\u060C \u0645\u062A\u063A\u06CC\u0631\u0647\u0627\u06CC IRAN_POST_API_KEY \u0648 IRAN_POST_CLIENT_ID \u0628\u0627\u06CC\u062F \u062A\u0646\u0638\u06CC\u0645 \u0634\u0648\u0646\u062F. \u0641\u0639\u0644\u0627\u064B \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0648\u0627\u0642\u0639\u06CC \u0631\u0627 \u0628\u0647 \u0635\u0648\u0631\u062A \u062F\u0633\u062A\u06CC \u062B\u0628\u062A \u06A9\u0646\u06CC\u062F.",
      messageEn: iranPostConfigured ? "Iran Post API credentials are configured." : "Set IRAN_POST_API_KEY and IRAN_POST_CLIENT_ID to enable automated Iran Post dispatch. You can record real tracking codes manually in the meantime."
    },
    {
      provider: "tipax",
      labelFa: "\u062A\u06CC\u067E\u0627\u06A9\u0633",
      labelEn: "Tipax Courier",
      configured: tipaxConfigured,
      mode: tipaxConfigured ? "live_api" : "requires_credentials",
      requiredEnvVars: ["TIPAX_API_KEY"],
      messageFa: tipaxConfigured ? "\u06A9\u0644\u06CC\u062F \u0648\u0628\u200C\u0633\u0631\u0648\u06CC\u0633 \u062A\u06CC\u067E\u0627\u06A9\u0633 \u062A\u0646\u0638\u06CC\u0645 \u0634\u062F\u0647 \u0627\u0633\u062A." : "\u0628\u0631\u0627\u06CC \u062B\u0628\u062A \u062E\u0648\u062F\u06A9\u0627\u0631 \u0648 \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0644\u062D\u0638\u0647\u200C\u0627\u06CC \u062A\u06CC\u067E\u0627\u06A9\u0633\u060C \u0645\u062A\u063A\u06CC\u0631 TIPAX_API_KEY \u0628\u0627\u06CC\u062F \u062A\u0646\u0638\u06CC\u0645 \u0634\u0648\u062F. \u0641\u0639\u0644\u0627\u064B \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0648\u0627\u0642\u0639\u06CC \u0631\u0627 \u062F\u0633\u062A\u06CC \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F.",
      messageEn: tipaxConfigured ? "Tipax API key is configured." : "Set TIPAX_API_KEY to enable automated Tipax integration. Manual tracking entry remains available."
    },
    {
      provider: "manual",
      labelFa: "\u062B\u0628\u062A \u062F\u0633\u062A\u06CC \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC / \u067E\u06CC\u06A9 \u0634\u0647\u0631\u06CC",
      labelEn: "Manual Tracking / Local Courier",
      configured: true,
      mode: "manual",
      requiredEnvVars: [],
      messageFa: "\u062B\u0628\u062A \u062F\u0633\u062A\u06CC \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0648\u0627\u0642\u0639\u06CC \u067E\u0633\u062A \u06CC\u0627 \u067E\u06CC\u06A9 \u0628\u062F\u0648\u0646 \u0646\u06CC\u0627\u0632 \u0628\u0647 \u06A9\u0644\u06CC\u062F API \u0641\u0639\u0627\u0644 \u0627\u0633\u062A.",
      messageEn: "Manual real tracking code entry works with zero external credentials."
    }
  ];
}
function mapExternalStatusToOrderStatus(rawStatus) {
  const s = rawStatus.toLowerCase();
  if (s.includes("deliver") && !s.includes("out")) return "delivered";
  if (s.includes("\u062A\u062D\u0648\u06CC\u0644 \u0634\u062F\u0647") || s.includes("\u062A\u062D\u0648\u06CC\u0644 \u0628\u0647 \u06AF\u06CC\u0631\u0646\u062F\u0647")) return "delivered";
  if (s.includes("out_for_delivery") || s.includes("\u062A\u0648\u0632\u06CC\u0639") || s.includes("\u0645\u0627\u0645\u0648\u0631")) return "out_for_delivery";
  if (s.includes("return") || s.includes("\u0645\u0631\u062C\u0648\u0639") || s.includes("\u0639\u0648\u062F\u062A")) return "returned";
  if (s.includes("transit") || s.includes("\u0631\u0647\u0633\u067E\u0627\u0631") || s.includes("\u0627\u0631\u0633\u0627\u0644")) return "shipped";
  if (s.includes("accepted") || s.includes("\u0642\u0628\u0648\u0644") || s.includes("picked")) return "handed_to_carrier";
  return void 0;
}
async function submitShipmentToCarrier(req) {
  const manualCode = (req.manualTrackingCode || "").trim();
  if (req.provider === "manual" || manualCode) {
    if (!manualCode) {
      return {
        ok: false,
        status: "error",
        provider: req.provider,
        carrierStatus: "missing_tracking_code",
        messageFa: "\u0628\u0631\u0627\u06CC \u062B\u0628\u062A \u062F\u0633\u062A\u06CC \u0645\u0631\u0633\u0648\u0644\u0647\u060C \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0648\u0627\u0642\u0639\u06CC \u067E\u0633\u062A \u06CC\u0627 \u067E\u06CC\u06A9 \u0631\u0627 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F.",
        messageEn: "Enter a real tracking code to record a manual shipment."
      };
    }
    if (manualCode.length < 4 || manualCode.length > 64) {
      return {
        ok: false,
        status: "error",
        provider: req.provider,
        carrierStatus: "invalid_tracking_code",
        messageFa: "\u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0648\u0627\u0631\u062F\u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A (\u0628\u0627\u06CC\u062F \u0628\u06CC\u0646 \u06F4 \u062A\u0627 \u06F6\u06F4 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F).",
        messageEn: "Tracking code must be between 4 and 64 characters."
      };
    }
    return {
      ok: true,
      status: "manual_recorded",
      provider: req.provider,
      trackingCode: manualCode,
      carrierStatus: "handed_to_carrier",
      suggestedOrderStatus: "handed_to_carrier",
      messageFa: "\u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0648\u0627\u0642\u0639\u06CC \u0645\u0631\u0633\u0648\u0644\u0647 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062B\u0628\u062A \u0634\u062F.",
      messageEn: "Real carrier tracking code recorded successfully."
    };
  }
  if (req.provider === "iran_post") {
    const apiKey = getEnvValue("IRAN_POST_API_KEY");
    const clientId = getEnvValue("IRAN_POST_CLIENT_ID");
    const baseUrl = getEnvValue("IRAN_POST_API_URL") || "https://api.post.ir/v1";
    if (!apiKey || !clientId) {
      return {
        ok: false,
        status: "requires_credentials",
        provider: "iran_post",
        carrierStatus: "requires_credentials",
        requiredEnvVars: ["IRAN_POST_API_KEY", "IRAN_POST_CLIENT_ID"],
        messageFa: "\u0627\u062A\u0635\u0627\u0644 \u0645\u0633\u062A\u0642\u06CC\u0645 \u0628\u0647 \u0648\u0628\u200C\u0633\u0631\u0648\u06CC\u0633 \u067E\u0633\u062A \u0627\u06CC\u0631\u0627\u0646 \u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u062A\u0646\u0638\u06CC\u0645 IRAN_POST_API_KEY \u0648 IRAN_POST_CLIENT_ID \u062F\u0631 \u0633\u0631\u0648\u0631 \u0627\u0633\u062A. \u0647\u06CC\u0686 \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0646\u0645\u0627\u06CC\u0634\u06CC \u062A\u0648\u0644\u06CC\u062F \u0646\u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0648\u0627\u0642\u0639\u06CC \u0631\u0633\u06CC\u062F \u067E\u0633\u062A\u06CC \u0631\u0627 \u0628\u0647 \u0635\u0648\u0631\u062A \u062F\u0633\u062A\u06CC \u062B\u0628\u062A \u06A9\u0646\u06CC\u062F.",
        messageEn: "Iran Post API requires IRAN_POST_API_KEY and IRAN_POST_CLIENT_ID on the server. No fake tracking code was generated; record the real receipt tracking code manually."
      };
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1e4);
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}/shipments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-API-Key": apiKey,
          "X-Client-Id": clientId
        },
        body: JSON.stringify({
          reference: req.orderNumber,
          weightGrams: Math.max(50, req.weightGrams),
          valueIrr: Math.max(0, req.declaredValueIrr),
          sender: {
            name: req.senderName,
            phone: req.senderPhone,
            address: req.senderAddress,
            postalCode: req.senderPostalCode
          },
          recipient: {
            name: req.recipientName,
            phone: req.recipientPhone,
            province: req.recipientProvince,
            city: req.recipientCity,
            address: req.recipientAddress,
            postalCode: req.recipientPostalCode
          }
        }),
        signal: controller.signal
      }).finally(() => clearTimeout(timer));
      const data = await res.json().catch(() => null);
      const trackingCode = String(data?.trackingCode || data?.barcode || data?.parcelCode || "").trim();
      if (!res.ok || !trackingCode) {
        return {
          ok: false,
          status: "error",
          provider: "iran_post",
          carrierStatus: "api_error",
          messageFa: `\u067E\u0627\u0633\u062E \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0632 \u0633\u0631\u0648\u06CC\u0633 \u067E\u0633\u062A \u0627\u06CC\u0631\u0627\u0646 (${res.status}). \u0644\u0637\u0641\u0627\u064B \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0642\u0631\u0627\u0631\u062F\u0627\u062F \u067E\u0633\u062A\u06CC \u06CC\u0627 \u062B\u0628\u062A \u062F\u0633\u062A\u06CC \u0631\u0627 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646\u06CC\u062F.`,
          messageEn: `Iran Post API rejected the shipment (${res.status}).`
        };
      }
      return {
        ok: true,
        status: "submitted",
        provider: "iran_post",
        trackingCode,
        carrierStatus: String(data?.status || "accepted"),
        suggestedOrderStatus: "handed_to_carrier",
        messageFa: "\u0645\u0631\u0633\u0648\u0644\u0647 \u062F\u0631 \u0648\u0628\u200C\u0633\u0631\u0648\u06CC\u0633 \u067E\u0633\u062A \u0627\u06CC\u0631\u0627\u0646 \u062B\u0628\u062A \u0648 \u0628\u0627\u0631\u06A9\u062F \u0631\u0633\u0645\u06CC \u062F\u0631\u06CC\u0627\u0641\u062A \u0634\u062F.",
        messageEn: "Shipment submitted to Iran Post and official barcode received."
      };
    } catch (err) {
      return {
        ok: false,
        status: "error",
        provider: "iran_post",
        carrierStatus: "network_error",
        messageFa: `\u062E\u0637\u0627 \u062F\u0631 \u0627\u0631\u062A\u0628\u0627\u0637 \u0628\u0627 \u0633\u0631\u0648\u0631 \u067E\u0633\u062A \u0627\u06CC\u0631\u0627\u0646: ${err instanceof Error ? err.message : "\u062E\u0637\u0627\u06CC \u0634\u0628\u06A9\u0647"}`,
        messageEn: `Failed to reach Iran Post API: ${err instanceof Error ? err.message : "network error"}`
      };
    }
  }
  const tipaxKey = getEnvValue("TIPAX_API_KEY");
  const tipaxBaseUrl = getEnvValue("TIPAX_API_URL") || "https://api.tipaxco.com/api/v2";
  if (!tipaxKey) {
    return {
      ok: false,
      status: "requires_credentials",
      provider: "tipax",
      carrierStatus: "requires_credentials",
      requiredEnvVars: ["TIPAX_API_KEY"],
      messageFa: "\u0627\u062A\u0635\u0627\u0644 \u0645\u0633\u062A\u0642\u06CC\u0645 \u0628\u0647 \u0648\u0628\u200C\u0633\u0631\u0648\u06CC\u0633 \u062A\u06CC\u067E\u0627\u06A9\u0633 \u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u062A\u0646\u0638\u06CC\u0645 TIPAX_API_KEY \u062F\u0631 \u0633\u0631\u0648\u0631 \u0627\u0633\u062A. \u0647\u06CC\u0686 \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0646\u0645\u0627\u06CC\u0634\u06CC \u062A\u0648\u0644\u06CC\u062F \u0646\u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0648\u0627\u0642\u0639\u06CC \u0631\u0627 \u062F\u0633\u062A\u06CC \u062B\u0628\u062A \u06A9\u0646\u06CC\u062F.",
      messageEn: "Tipax API requires TIPAX_API_KEY on the server. No fake tracking code was generated; record the real code manually."
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1e4);
    const res = await fetch(`${tipaxBaseUrl.replace(/\/$/, "")}/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${tipaxKey}`
      },
      body: JSON.stringify({
        orderReference: req.orderNumber,
        weightKg: Math.max(0.1, Number((req.weightGrams / 1e3).toFixed(2))),
        declaredValueIrr: req.declaredValueIrr,
        sender: {
          name: req.senderName,
          phone: req.senderPhone,
          address: req.senderAddress,
          postalCode: req.senderPostalCode
        },
        receiver: {
          name: req.recipientName,
          phone: req.recipientPhone,
          province: req.recipientProvince,
          city: req.recipientCity,
          address: req.recipientAddress,
          postalCode: req.recipientPostalCode
        }
      }),
      signal: controller.signal
    }).finally(() => clearTimeout(timer));
    const data = await res.json().catch(() => null);
    const trackingCode = String(data?.trackingCode || data?.contractNumber || data?.barcode || "").trim();
    if (!res.ok || !trackingCode) {
      return {
        ok: false,
        status: "error",
        provider: "tipax",
        carrierStatus: "api_error",
        messageFa: `\u067E\u0627\u0633\u062E \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0632 \u0633\u0631\u0648\u06CC\u0633 \u062A\u06CC\u067E\u0627\u06A9\u0633 (${res.status}).`,
        messageEn: `Tipax API rejected the shipment (${res.status}).`
      };
    }
    return {
      ok: true,
      status: "submitted",
      provider: "tipax",
      trackingCode,
      carrierStatus: String(data?.status || "accepted"),
      suggestedOrderStatus: "handed_to_carrier",
      messageFa: "\u0645\u0631\u0633\u0648\u0644\u0647 \u062F\u0631 \u0633\u0631\u0648\u06CC\u0633 \u062A\u06CC\u067E\u0627\u06A9\u0633 \u062B\u0628\u062A \u0648 \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0631\u0633\u0645\u06CC \u062F\u0631\u06CC\u0627\u0641\u062A \u0634\u062F.",
      messageEn: "Shipment submitted to Tipax successfully."
    };
  } catch (err) {
    return {
      ok: false,
      status: "error",
      provider: "tipax",
      carrierStatus: "network_error",
      messageFa: `\u062E\u0637\u0627 \u062F\u0631 \u0627\u0631\u062A\u0628\u0627\u0637 \u0628\u0627 \u062A\u06CC\u067E\u0627\u06A9\u0633: ${err instanceof Error ? err.message : "\u062E\u0637\u0627\u06CC \u0634\u0628\u06A9\u0647"}`,
      messageEn: `Failed to reach Tipax API: ${err instanceof Error ? err.message : "network error"}`
    };
  }
}
async function syncShipmentStatusFromCarrier(params) {
  const code = params.trackingCode.trim();
  if (!code) {
    return {
      ok: false,
      status: "error",
      provider: params.provider,
      trackingCode: "",
      carrierStatus: "missing_tracking_code",
      messageFa: "\u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0628\u0631\u0627\u06CC \u0627\u0633\u062A\u0639\u0644\u0627\u0645 \u0648\u0636\u0639\u06CC\u062A \u062B\u0628\u062A \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.",
      messageEn: "No tracking code recorded for this order."
    };
  }
  if (params.provider === "manual") {
    return {
      ok: false,
      status: "manual_only",
      provider: "manual",
      trackingCode: code,
      carrierStatus: "manual_tracking",
      messageFa: "\u0627\u06CC\u0646 \u0633\u0641\u0627\u0631\u0634 \u0628\u0647 \u0635\u0648\u0631\u062A \u062F\u0633\u062A\u06CC \u062B\u0628\u062A \u0634\u062F\u0647 \u0627\u0633\u062A\u061B \u0648\u0636\u0639\u06CC\u062A \u0622\u0646 \u0631\u0627 \u0627\u0632 \u0628\u062E\u0634 \u0645\u062F\u06CC\u0631\u06CC\u062A \u0633\u0641\u0627\u0631\u0634 \u0628\u0647\u200C\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u06A9\u0646\u06CC\u062F.",
      messageEn: "This shipment uses manual tracking; update its order status manually."
    };
  }
  if (params.provider === "iran_post") {
    const apiKey = getEnvValue("IRAN_POST_API_KEY");
    const clientId = getEnvValue("IRAN_POST_CLIENT_ID");
    const baseUrl = getEnvValue("IRAN_POST_API_URL") || "https://api.post.ir/v1";
    if (!apiKey || !clientId) {
      return {
        ok: false,
        status: "requires_credentials",
        provider: "iran_post",
        trackingCode: code,
        carrierStatus: "requires_credentials",
        messageFa: "\u0628\u0631\u0627\u06CC \u0627\u0633\u062A\u0639\u0644\u0627\u0645 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0648\u0636\u0639\u06CC\u062A \u0627\u0632 \u067E\u0633\u062A \u0627\u06CC\u0631\u0627\u0646\u060C IRAN_POST_API_KEY \u0648 IRAN_POST_CLIENT_ID \u0628\u0627\u06CC\u062F \u062A\u0646\u0638\u06CC\u0645 \u0634\u0648\u0646\u062F.",
        messageEn: "Set IRAN_POST_API_KEY and IRAN_POST_CLIENT_ID to sync Iran Post tracking status."
      };
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1e4);
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}/tracking/${encodeURIComponent(code)}`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "X-API-Key": apiKey,
          "X-Client-Id": clientId
        },
        signal: controller.signal
      }).finally(() => clearTimeout(timer));
      const data = await res.json().catch(() => null);
      const rawStatus = String(data?.status || data?.lastEvent || "").trim();
      if (!res.ok || !rawStatus) {
        return {
          ok: false,
          status: "error",
          provider: "iran_post",
          trackingCode: code,
          carrierStatus: "sync_failed",
          messageFa: `\u0627\u0633\u062A\u0639\u0644\u0627\u0645 \u0627\u0632 \u067E\u0633\u062A \u0627\u06CC\u0631\u0627\u0646 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F (${res.status}).`,
          messageEn: `Iran Post tracking query failed (${res.status}).`
        };
      }
      return {
        ok: true,
        status: "synced",
        provider: "iran_post",
        trackingCode: code,
        carrierStatus: rawStatus,
        mappedOrderStatus: mapExternalStatusToOrderStatus(rawStatus),
        messageFa: `\u0622\u062E\u0631\u06CC\u0646 \u0648\u0636\u0639\u06CC\u062A \u067E\u0633\u062A: ${rawStatus}`,
        messageEn: `Latest Iran Post status: ${rawStatus}`
      };
    } catch (err) {
      return {
        ok: false,
        status: "error",
        provider: "iran_post",
        trackingCode: code,
        carrierStatus: "network_error",
        messageFa: `\u062E\u0637\u0627 \u062F\u0631 \u0627\u0633\u062A\u0639\u0644\u0627\u0645 \u0648\u0636\u0639\u06CC\u062A \u067E\u0633\u062A: ${err instanceof Error ? err.message : "\u062E\u0637\u0627\u06CC \u0634\u0628\u06A9\u0647"}`,
        messageEn: `Tracking sync failed: ${err instanceof Error ? err.message : "network error"}`
      };
    }
  }
  const tipaxKey = getEnvValue("TIPAX_API_KEY");
  const tipaxBaseUrl = getEnvValue("TIPAX_API_URL") || "https://api.tipaxco.com/api/v2";
  if (!tipaxKey) {
    return {
      ok: false,
      status: "requires_credentials",
      provider: "tipax",
      trackingCode: code,
      carrierStatus: "requires_credentials",
      messageFa: "\u0628\u0631\u0627\u06CC \u0627\u0633\u062A\u0639\u0644\u0627\u0645 \u062E\u0648\u062F\u06A9\u0627\u0631 \u062A\u06CC\u067E\u0627\u06A9\u0633\u060C TIPAX_API_KEY \u0628\u0627\u06CC\u062F \u062A\u0646\u0638\u06CC\u0645 \u0634\u0648\u062F.",
      messageEn: "Set TIPAX_API_KEY to sync Tipax status."
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1e4);
    const res = await fetch(`${tipaxBaseUrl.replace(/\/$/, "")}/tracking/${encodeURIComponent(code)}`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${tipaxKey}`
      },
      signal: controller.signal
    }).finally(() => clearTimeout(timer));
    const data = await res.json().catch(() => null);
    const rawStatus = String(data?.status || data?.state || "").trim();
    if (!res.ok || !rawStatus) {
      return {
        ok: false,
        status: "error",
        provider: "tipax",
        trackingCode: code,
        carrierStatus: "sync_failed",
        messageFa: `\u0627\u0633\u062A\u0639\u0644\u0627\u0645 \u0627\u0632 \u062A\u06CC\u067E\u0627\u06A9\u0633 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F (${res.status}).`,
        messageEn: `Tipax tracking query failed (${res.status}).`
      };
    }
    return {
      ok: true,
      status: "synced",
      provider: "tipax",
      trackingCode: code,
      carrierStatus: rawStatus,
      mappedOrderStatus: mapExternalStatusToOrderStatus(rawStatus),
      messageFa: `\u0622\u062E\u0631\u06CC\u0646 \u0648\u0636\u0639\u06CC\u062A \u062A\u06CC\u067E\u0627\u06A9\u0633: ${rawStatus}`,
      messageEn: `Latest Tipax status: ${rawStatus}`
    };
  } catch (err) {
    return {
      ok: false,
      status: "error",
      provider: "tipax",
      trackingCode: code,
      carrierStatus: "network_error",
      messageFa: `\u062E\u0637\u0627 \u062F\u0631 \u0627\u0633\u062A\u0639\u0644\u0627\u0645 \u062A\u06CC\u067E\u0627\u06A9\u0633: ${err instanceof Error ? err.message : "\u062E\u0637\u0627\u06CC \u0634\u0628\u06A9\u0647"}`,
      messageEn: `Tipax sync failed: ${err instanceof Error ? err.message : "network error"}`
    };
  }
}

// server/services/smsDispatcher.ts
import { and as and2, asc, eq as eq4, isNull, lte, or } from "drizzle-orm";
function fmtToman(value) {
  return `${Math.max(0, Math.round(value || 0)).toLocaleString("fa-IR")} \u062A\u0648\u0645\u0627\u0646`;
}
function fmtPaymentMethodFa(method) {
  switch ((method || "").toLowerCase()) {
    case "wallet":
      return "\u06A9\u06CC\u0641 \u067E\u0648\u0644";
    case "zarinpal":
      return "\u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644";
    default:
      return method || "\u0622\u0646\u0644\u0627\u06CC\u0646";
  }
}
function formatAdminNewOrderSms(input) {
  const dt = input.createdAt instanceof Date ? input.createdAt : new Date(input.createdAt);
  let dateStr = "";
  try {
    dateStr = new Intl.DateTimeFormat("fa-IR", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).format(dt);
  } catch {
    dateStr = dt.toISOString();
  }
  const lines = input.items.map((item) => {
    const unit = item.unitPriceIrr > 0 ? item.unitPriceIrr : Math.round((item.unitPriceUsd || 0) * 680);
    return `\u2022 ${item.nameFa || item.nameEn} (${item.variantLabel || "\u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F"}) \xD7 ${item.quantity} \u2014 ${fmtToman(unit)}`;
  });
  return [
    `\u{1F6CD} \u0633\u0641\u0627\u0631\u0634 \u062C\u062F\u06CC\u062F Cafe Beauty`,
    `\u0634\u0645\u0627\u0631\u0647 \u0633\u0641\u0627\u0631\u0634: ${input.orderNumber}`,
    `\u062A\u0627\u0631\u06CC\u062E \u0648 \u0633\u0627\u0639\u062A: ${dateStr}`,
    `\u0646\u0627\u0645 \u0645\u0634\u062A\u0631\u06CC: ${input.customerName}`,
    `\u062A\u0644\u0641\u0646 \u0645\u0634\u062A\u0631\u06CC: ${input.customerPhone}`,
    `\u0627\u0633\u062A\u0627\u0646: ${input.province || "\u062B\u0628\u062A \u0646\u0634\u062F\u0647"}`,
    `\u0634\u0647\u0631: ${input.city}`,
    `\u0622\u062F\u0631\u0633: ${input.address}`,
    `\u06A9\u062F \u067E\u0633\u062A\u06CC: ${input.postalCode}`,
    `\u0627\u0642\u0644\u0627\u0645 \u0633\u0641\u0627\u0631\u0634:`,
    ...lines,
    `\u062C\u0645\u0639 \u0645\u062D\u0635\u0648\u0644\u0627\u062A: ${fmtToman(input.subtotalIrr)}`,
    `\u0647\u0632\u06CC\u0646\u0647 \u0627\u0631\u0633\u0627\u0644: ${fmtToman(input.shippingFeeIrr)}`,
    `\u062A\u062E\u0641\u06CC\u0641: ${fmtToman(input.discountIrr)}`,
    `\u0645\u0628\u0644\u063A \u0646\u0647\u0627\u06CC\u06CC \u067E\u0631\u062F\u0627\u062E\u062A\u200C\u0634\u062F\u0647: ${fmtToman(input.totalIrr)}`,
    `\u0631\u0648\u0634 \u067E\u0631\u062F\u0627\u062E\u062A: ${fmtPaymentMethodFa(input.paymentMethod)}`
  ].join("\n");
}
function formatCustomerOrderSms(params) {
  if (params.eventType === "order_confirmed") {
    const refPart = params.refId ? `
\u06A9\u062F \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u067E\u0631\u062F\u0627\u062E\u062A: ${params.refId}` : "";
    return `\u0645\u0634\u062A\u0631\u06CC \u06AF\u0631\u0627\u0645\u06CC\u060C \u0633\u0641\u0627\u0631\u0634 ${params.orderNumber} \u062F\u0631 Cafe Beauty \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062B\u0628\u062A \u0648 \u067E\u0631\u062F\u0627\u062E\u062A \u0634\u062F.${refPart}`;
  }
  if (params.eventType === "tracking_code" && params.trackingCode) {
    return `\u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0645\u0631\u0633\u0648\u0644\u0647 \u0633\u0641\u0627\u0631\u0634 ${params.orderNumber} \u062F\u0631 Cafe Beauty:
${params.trackingCode}
\u0628\u0627 \u062A\u0634\u06A9\u0631 \u0627\u0632 \u062E\u0631\u06CC\u062F \u0634\u0645\u0627.`;
  }
  const labelFa = getOrderStatusLabelFa(params.status || "");
  const trackingPart = params.trackingCode ? `
\u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC: ${params.trackingCode}` : "";
  return `\u0648\u0636\u0639\u06CC\u062A \u0633\u0641\u0627\u0631\u0634 ${params.orderNumber} \u062F\u0631 Cafe Beauty \u0628\u0647 \xAB${labelFa}\xBB \u062A\u063A\u06CC\u06CC\u0631 \u06CC\u0627\u0641\u062A.${trackingPart}`;
}
async function sendRawKavenegarText(phone, message) {
  const apiKey = (process.env.KAVENEGAR_API_KEY || process.env.SMS_API_KEY || "").trim();
  if (!apiKey || apiKey === "MY_KAVENEGAR_API_KEY") {
    throw new Error("KAVENEGAR_API_KEY \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.");
  }
  const receptor = toKavenegarReceptor(phone);
  const sender = (process.env.KAVENEGAR_SENDER || "").trim();
  const body = new URLSearchParams();
  body.set("receptor", receptor);
  body.set("message", message);
  if (sender) body.set("sender", sender);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1e4);
  const res = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/sms/send.json`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      Accept: "application/json"
    },
    body: body.toString(),
    signal: controller.signal
  }).finally(() => clearTimeout(timer));
  const payload = await res.json().catch(() => null);
  if (!res.ok || payload?.return?.status !== 200) {
    throw new Error(
      `\u062E\u0637\u0627\u06CC \u06A9\u0627\u0648\u0647\u200C\u0646\u06AF\u0627\u0631 (${payload?.return?.status ?? res.status}): ${payload?.return?.message || res.statusText}`
    );
  }
  return {
    messageId: payload?.entries?.[0]?.messageid ? String(payload.entries[0].messageid) : void 0
  };
}
async function attemptSendSmsLog(logId) {
  try {
    const [row] = await db.select().from(smsDeliveryLogs).where(eq4(smsDeliveryLogs.id, logId)).limit(1);
    if (!row) return { status: "missing" };
    if (row.status === "sent" || row.status === "skipped") return { status: row.status };
    const nextAttempt = row.attempts + 1;
    if (!isKavenegarConfigured()) {
      await db.update(smsDeliveryLogs).set({
        status: "skipped",
        attempts: nextAttempt,
        lastError: "KAVENEGAR_API_KEY \u062F\u0631 \u0645\u062D\u06CC\u0637 \u0633\u0631\u0648\u0631 \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A (\u0630\u062E\u06CC\u0631\u0647 \u062F\u0631 \u0635\u0641 \u0622\u0645\u0627\u062F\u0647 \u0627\u0631\u0633\u0627\u0644 \u0648\u0627\u0642\u0639\u06CC).",
        nextRetryAt: null
      }).where(eq4(smsDeliveryLogs.id, logId));
      return { status: "skipped", error: "KAVENEGAR_API_KEY not configured" };
    }
    try {
      const sent = await sendRawKavenegarText(row.recipientPhone, row.messageBody);
      await db.update(smsDeliveryLogs).set({
        status: "sent",
        attempts: nextAttempt,
        providerMessageId: sent.messageId || null,
        lastError: null,
        sentAt: /* @__PURE__ */ new Date(),
        nextRetryAt: null
      }).where(eq4(smsDeliveryLogs.id, logId));
      return { status: "sent" };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "SMS send failed";
      const exhausted = nextAttempt >= row.maxAttempts;
      const backoffMs = nextAttempt === 1 ? 2 * 6e4 : nextAttempt === 2 ? 10 * 6e4 : 30 * 6e4;
      await db.update(smsDeliveryLogs).set({
        status: "failed",
        attempts: nextAttempt,
        lastError: errMsg.slice(0, 500),
        nextRetryAt: exhausted ? null : new Date(Date.now() + backoffMs)
      }).where(eq4(smsDeliveryLogs.id, logId));
      return { status: "failed", error: errMsg };
    }
  } catch (err) {
    console.error("SMS dispatcher unexpected error:", err);
    return { status: "failed", error: err instanceof Error ? err.message : "unexpected" };
  }
}
async function enqueueAdminNewOrderSms(input) {
  try {
    const cleanPhone = (input.adminPhone || "").trim();
    if (!input.enabled || !cleanPhone) return;
    const dedupeKey = `admin:order_confirmed:${input.orderId}`;
    const messageBody = formatAdminNewOrderSms(input);
    const inserted = await db.insert(smsDeliveryLogs).values({
      dedupeKey,
      orderId: input.orderId,
      recipientRole: "admin",
      recipientPhone: cleanPhone,
      eventType: "order_confirmed",
      messageBody,
      status: "pending",
      attempts: 0,
      maxAttempts: 3
    }).onConflictDoNothing({ target: smsDeliveryLogs.dedupeKey }).returning({ id: smsDeliveryLogs.id });
    if (inserted[0]?.id) {
      void attemptSendSmsLog(inserted[0].id);
    }
  } catch (err) {
    console.error("Failed to enqueue admin new order SMS:", err);
  }
}
async function enqueueCustomerOrderSms(params) {
  try {
    const cleanPhone = (params.phone || "").trim();
    if (!cleanPhone) return;
    const suffix = params.dedupeSuffix || params.status || params.trackingCode || "once";
    const dedupeKey = `customer:${params.eventType}:${params.orderId}:${suffix}`;
    const messageBody = formatCustomerOrderSms({
      orderNumber: params.orderNumber,
      eventType: params.eventType,
      status: params.status,
      trackingCode: params.trackingCode,
      refId: params.refId
    });
    const inserted = await db.insert(smsDeliveryLogs).values({
      dedupeKey,
      orderId: params.orderId,
      recipientRole: "customer",
      recipientPhone: cleanPhone,
      eventType: params.eventType,
      messageBody,
      status: "pending",
      attempts: 0,
      maxAttempts: 3
    }).onConflictDoNothing({ target: smsDeliveryLogs.dedupeKey }).returning({ id: smsDeliveryLogs.id });
    if (inserted[0]?.id) {
      void attemptSendSmsLog(inserted[0].id);
    }
  } catch (err) {
    console.error("Failed to enqueue customer order SMS:", err);
  }
}
async function retryDueSmsLogs(limit = 20) {
  try {
    if (!isKavenegarConfigured()) return 0;
    const now = /* @__PURE__ */ new Date();
    const dueRows = await db.select({ id: smsDeliveryLogs.id, attempts: smsDeliveryLogs.attempts, maxAttempts: smsDeliveryLogs.maxAttempts }).from(smsDeliveryLogs).where(
      and2(
        or(eq4(smsDeliveryLogs.status, "pending"), eq4(smsDeliveryLogs.status, "failed")),
        or(isNull(smsDeliveryLogs.nextRetryAt), lte(smsDeliveryLogs.nextRetryAt, now))
      )
    ).orderBy(asc(smsDeliveryLogs.createdAt)).limit(limit);
    let processed = 0;
    for (const row of dueRows) {
      if (row.attempts >= row.maxAttempts) continue;
      await attemptSendSmsLog(row.id);
      processed += 1;
    }
    return processed;
  } catch (err) {
    console.error("SMS retry sweep failed:", err);
    return 0;
  }
}

// server/services/scienceEngine.ts
function evaluateDeterministicSafetyAndProducts(profile, catalog) {
  const excludedReasons = [];
  const redFlagsDetected = [];
  if (profile.isPregnant) redFlagsDetected.push("pregnancy_safety_filter_active");
  if (profile.isBreastfeeding) redFlagsDetected.push("breastfeeding_safety_filter_active");
  if (profile.sensitivityLevel === "high") redFlagsDetected.push("high_sensitivity_barrier_priority");
  if (profile.activeMedications.trim().length > 0) redFlagsDetected.push("concurrent_medication_screen");
  const safeProducts = catalog.filter((p) => {
    if (p.status !== "active" || !p.isAvailable || p.stock <= 0) {
      excludedReasons.push({
        productName: p.nameEn,
        reasonEn: "Currently out of stock or inactive in catalog",
        reasonFa: "\u062F\u0631 \u062D\u0627\u0644 \u062D\u0627\u0636\u0631 \u0646\u0627\u0645\u0648\u062C\u0648\u062F \u06CC\u0627 \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0627\u0633\u062A"
      });
      return false;
    }
    if (profile.isPregnant && p.contraindicatedFlags.includes("pregnancy")) {
      excludedReasons.push({
        productName: p.nameEn,
        reasonEn: "Excluded by deterministic pregnancy safety rule",
        reasonFa: "\u0637\u0628\u0642 \u0642\u0627\u0646\u0648\u0646 \u0627\u06CC\u0645\u0646\u06CC \u0628\u0627\u0631\u062F\u0627\u0631\u06CC \u062D\u0630\u0641 \u0634\u062F"
      });
      return false;
    }
    if (profile.isBreastfeeding && p.contraindicatedFlags.includes("breastfeeding")) {
      excludedReasons.push({
        productName: p.nameEn,
        reasonEn: "Excluded by deterministic breastfeeding safety rule",
        reasonFa: "\u0637\u0628\u0642 \u0642\u0627\u0646\u0648\u0646 \u0627\u06CC\u0645\u0646\u06CC \u062F\u0648\u0631\u0627\u0646 \u0634\u06CC\u0631\u062F\u0647\u06CC \u062D\u0630\u0641 \u0634\u062F"
      });
      return false;
    }
    if (profile.sensitivityLevel === "high" && p.contraindicatedFlags.includes("high_sensitivity")) {
      excludedReasons.push({
        productName: p.nameEn,
        reasonEn: "Excluded to protect highly sensitive skin barrier",
        reasonFa: "\u0628\u0631\u0627\u06CC \u0645\u062D\u0627\u0641\u0638\u062A \u0627\u0632 \u067E\u0648\u0633\u062A \u0628\u0633\u06CC\u0627\u0631 \u062D\u0633\u0627\u0633 \u062D\u0630\u0641 \u0634\u062F"
      });
      return false;
    }
    const lowerAllergies = profile.allergies.map((a) => a.toLowerCase().trim()).filter(Boolean);
    const hasAllergen = lowerAllergies.some(
      (allergy) => p.fullIngredients.some((ing) => ing.toLowerCase().includes(allergy))
    );
    if (hasAllergen) {
      excludedReasons.push({
        productName: p.nameEn,
        reasonEn: "Contains user-reported allergen",
        reasonFa: "\u062D\u0627\u0648\u06CC \u0645\u0627\u062F\u0647 \u062D\u0633\u0627\u0633\u06CC\u062A\u200C\u0632\u0627\u06CC \u06AF\u0632\u0627\u0631\u0634\u200C\u0634\u062F\u0647 \u062A\u0648\u0633\u0637 \u06A9\u0627\u0631\u0628\u0631 \u0627\u0633\u062A"
      });
      return false;
    }
    return true;
  });
  const preferredToman = profile.budgetPreferred > 5e4 ? profile.budgetPreferred : profile.budgetPreferred * 68e3;
  const maxToman = profile.budgetMax > 5e4 ? profile.budgetMax : profile.budgetMax * 68e3;
  const scoreProduct = (p) => {
    let score = 0;
    if (p.skinSuitability.includes(profile.skinType)) score += 10;
    for (const concern of profile.concerns) {
      if (p.intendedConcerns.includes(concern)) score += 6;
    }
    const prodToman = p.priceIrr > 0 ? p.priceIrr : Math.round((p.priceUsd || 0) * 680);
    if (prodToman <= preferredToman / 3) score += 3;
    return score;
  };
  const pickBest = (categories) => {
    const candidates = safeProducts.filter((p) => categories.includes(p.category)).sort((a, b) => scoreProduct(b) - scoreProduct(a));
    return candidates[0];
  };
  const cleanser = pickBest(["cleansers"]);
  const moisturizer = pickBest(["moisturizers"]);
  const sunscreen = pickBest(["sunscreens"]);
  let toner;
  let serum;
  let treatment;
  let mask;
  let hairCare;
  const tomanOf = (p) => p ? p.priceIrr > 0 ? p.priceIrr : Math.round((p.priceUsd || 0) * 680) : 0;
  let runningToman = tomanOf(cleanser) + tomanOf(moisturizer) + tomanOf(sunscreen);
  if (profile.routineTier === "balanced" || profile.routineTier === "advanced") {
    const bestSerum = pickBest(["serums"]);
    if (bestSerum && runningToman + tomanOf(bestSerum) <= maxToman + 1e6) {
      serum = bestSerum;
      runningToman += tomanOf(bestSerum);
    }
  }
  if (profile.routineTier === "advanced" || profile.concerns.includes("acne") || profile.concerns.includes("dark_spots") || profile.concerns.includes("post_acne_marks")) {
    const bestTreatment = pickBest(["treatments", "exfoliants"]);
    if (bestTreatment && runningToman + tomanOf(bestTreatment) <= maxToman + 15e5) {
      const isStrongAcidOrRetinoid = bestTreatment.contraindicatedFlags.includes("retinoid_conflict") || bestTreatment.contraindicatedFlags.includes("acid_conflict");
      if (!(profile.sensitivityLevel === "high" && isStrongAcidOrRetinoid)) {
        treatment = bestTreatment;
        runningToman += tomanOf(bestTreatment);
      }
    }
  }
  if (profile.routineTier === "advanced") {
    const bestToner = pickBest(["toners"]);
    if (bestToner && runningToman + tomanOf(bestToner) <= maxToman + 1e6) {
      toner = bestToner;
      runningToman += tomanOf(bestToner);
    }
    const bestMask = pickBest(["masks"]);
    if (bestMask && runningToman + tomanOf(bestMask) <= maxToman + 15e5) {
      mask = bestMask;
      runningToman += tomanOf(bestMask);
    }
  }
  const wantsHairCare = profile.concerns.some(
    (c) => ["hair_thinning", "scalp_oiliness", "scalp_dryness", "hair_damage"].includes(c)
  );
  if (wantsHairCare) {
    const bestHair = pickBest(["hair_serums", "hair_shampoos", "hair_masks", "scalp_care"]);
    if (bestHair && runningToman + tomanOf(bestHair) <= maxToman + 25e5) {
      hairCare = bestHair;
      runningToman += tomanOf(bestHair);
    }
  }
  if (runningToman > maxToman && profile.routineTier === "basic") {
    treatment = void 0;
    serum = void 0;
    toner = void 0;
    mask = void 0;
    hairCare = void 0;
    runningToman = tomanOf(cleanser) + tomanOf(moisturizer) + tomanOf(sunscreen);
  }
  const runningCents = (cleanser?.priceUsd || 0) + (toner?.priceUsd || 0) + (serum?.priceUsd || 0) + (treatment?.priceUsd || 0) + (moisturizer?.priceUsd || 0) + (sunscreen?.priceUsd || 0) + (mask?.priceUsd || 0) + (hairCare?.priceUsd || 0);
  const hasTargetedActive = Boolean(treatment);
  const weeklySchedule = [
    {
      day: "Mon",
      focusEn: "Barrier Hydration & UV Shield",
      focusFa: "\u0622\u0628\u0631\u0633\u0627\u0646\u06CC \u0633\u062F \u062F\u0641\u0627\u0639\u06CC \u0648 \u0645\u062D\u0627\u0641\u0638\u062A UV",
      specialActionEn: hasTargetedActive ? "Evening active treatment night (1/2)" : "Gentle barrier care",
      specialActionFa: hasTargetedActive ? "\u0634\u0628 \u062F\u0631\u0645\u0627\u0646 \u0641\u0639\u0627\u0644 (\u06F1 \u0627\u0632 \u06F2)" : "\u0645\u0631\u0627\u0642\u0628\u062A \u0645\u0644\u0627\u06CC\u0645 \u0633\u062F \u062F\u0641\u0627\u0639\u06CC",
      isRestDay: false
    },
    {
      day: "Tue",
      focusEn: "Barrier Recovery Day",
      focusFa: "\u0631\u0648\u0632 \u0627\u0633\u062A\u0631\u0627\u062D\u062A \u0648 \u0631\u06CC\u06A9\u0627\u0648\u0631\u06CC \u067E\u0648\u0633\u062A",
      specialActionEn: "No exfoliants \u2014 focus on ceramide moisture",
      specialActionFa: "\u0628\u062F\u0648\u0646 \u0644\u0627\u06CC\u0647\u200C\u0628\u0631\u062F\u0627\u0631 \u2014 \u062A\u0645\u0631\u06A9\u0632 \u0628\u0631 \u0645\u0631\u0637\u0648\u0628\u200C\u06A9\u0646\u0646\u062F\u0647 \u0633\u0631\u0627\u0645\u06CC\u062F\u06CC",
      isRestDay: true
    },
    {
      day: "Wed",
      focusEn: "Tone & Clarity Maintenance",
      focusFa: "\u062A\u0646\u0638\u06CC\u0645 \u0631\u0646\u06AF \u0648 \u0634\u0641\u0627\u0641\u06CC\u062A \u067E\u0648\u0633\u062A",
      specialActionEn: mask ? "Overnight barrier recovery mask" : "Gentle hydration focus",
      specialActionFa: mask ? "\u0645\u0627\u0633\u06A9 \u0634\u0628 \u062A\u0631\u0645\u06CC\u0645\u200C\u06A9\u0646\u0646\u062F\u0647 \u0633\u062F \u062F\u0641\u0627\u0639\u06CC" : "\u062A\u0645\u0631\u06A9\u0632 \u0628\u0631 \u0622\u0628\u0631\u0633\u0627\u0646\u06CC \u0645\u0644\u0627\u06CC\u0645",
      isRestDay: false
    },
    {
      day: "Thu",
      focusEn: "Targeted Evening Care",
      focusFa: "\u0645\u0631\u0627\u0642\u0628\u062A \u0647\u062F\u0641\u0645\u0646\u062F \u0634\u0628\u0627\u0646\u0647",
      specialActionEn: hasTargetedActive ? "Evening active treatment night (2/2)" : "Soothing peptide/niacinamide care",
      specialActionFa: hasTargetedActive ? "\u0634\u0628 \u062F\u0631\u0645\u0627\u0646 \u0641\u0639\u0627\u0644 (\u06F2 \u0627\u0632 \u06F2)" : "\u0645\u0631\u0627\u0642\u0628\u062A \u0622\u0631\u0627\u0645\u200C\u0628\u062E\u0634 \u0646\u06CC\u0627\u0633\u06CC\u0646\u0627\u0645\u06CC\u062F",
      isRestDay: false
    },
    {
      day: "Fri",
      focusEn: "Barrier Recovery Day",
      focusFa: "\u0631\u0648\u0632 \u0627\u0633\u062A\u0631\u0627\u062D\u062A \u0648 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC",
      specialActionEn: "Cleanse, hydrate, protect \u2014 rest from actives",
      specialActionFa: "\u0634\u0633\u062A\u0634\u0648\u060C \u0622\u0628\u0631\u0633\u0627\u0646\u06CC\u060C \u0645\u062D\u0627\u0641\u0638\u062A \u2014 \u0627\u0633\u062A\u0631\u0627\u062D\u062A \u0627\u0632 \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u0641\u0639\u0627\u0644",
      isRestDay: true
    },
    {
      day: "Sat",
      focusEn: "Soothing Hydration & UV Care",
      focusFa: "\u0622\u0628\u0631\u0633\u0627\u0646\u06CC \u062A\u0633\u06A9\u06CC\u0646\u200C\u062F\u0647\u0646\u062F\u0647 \u0648 \u0636\u062F\u0622\u0641\u062A\u0627\u0628",
      specialActionEn: hairCare ? "Scalp/Hair deep nourishment day" : mask ? "Recovery mask night" : "Consistent gentle routine",
      specialActionFa: hairCare ? "\u0631\u0648\u0632 \u062A\u0642\u0648\u06CC\u062A \u0645\u0648 \u0648 \u0627\u0633\u06A9\u0627\u0644\u067E" : mask ? "\u0634\u0628 \u0645\u0627\u0633\u06A9 \u062A\u0631\u0645\u06CC\u0645\u200C\u06A9\u0646\u0646\u062F\u0647" : "\u0631\u0648\u062A\u06CC\u0646 \u0645\u0646\u0638\u0645 \u0648 \u0645\u0644\u0627\u06CC\u0645",
      isRestDay: false
    },
    {
      day: "Sun",
      focusEn: "Weekly Reflection & Tolerance Check",
      focusFa: "\u0628\u0627\u0632\u0628\u06CC\u0646\u06CC \u0647\u0641\u062A\u06AF\u06CC \u0648 \u0628\u0631\u0631\u0633\u06CC \u0633\u0627\u0632\u06AF\u0627\u0631\u06CC \u067E\u0648\u0633\u062A",
      specialActionEn: "Log comfort & hydration feel in Skin Journey",
      specialActionFa: "\u062B\u0628\u062A \u062D\u0633 \u0631\u0627\u062D\u062A\u06CC \u0648 \u0631\u0637\u0648\u0628\u062A \u062F\u0631 \u0633\u0641\u0631 \u067E\u0648\u0633\u062A\u06CC",
      isRestDay: true
    }
  ];
  return {
    selectedProducts: {
      cleanser,
      toner,
      serum,
      treatment,
      moisturizer,
      sunscreen,
      mask,
      hairCare
    },
    excludedReasons,
    totalCostUsd: runningCents,
    totalCostIrr: runningToman,
    withinBudget: runningToman <= maxToman,
    redFlagsDetected,
    weeklySchedule
  };
}
function evaluateProductSafetyFit(profile, activeRoutineProducts, product) {
  const reasonsEn = [];
  const reasonsFa = [];
  let status = "compatible";
  if (profile) {
    if (profile.isPregnant && product.contraindicatedFlags.includes("pregnancy")) {
      status = "avoid";
      reasonsEn.push("Contraindicated during pregnancy.");
      reasonsFa.push("\u0645\u0635\u0631\u0641 \u062F\u0631 \u062F\u0648\u0631\u0627\u0646 \u0628\u0627\u0631\u062F\u0627\u0631\u06CC \u062A\u0648\u0635\u06CC\u0647 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F.");
    }
    if (profile.isBreastfeeding && product.contraindicatedFlags.includes("breastfeeding")) {
      status = "avoid";
      reasonsEn.push("Contraindicated during breastfeeding.");
      reasonsFa.push("\u0645\u0635\u0631\u0641 \u062F\u0631 \u062F\u0648\u0631\u0627\u0646 \u0634\u06CC\u0631\u062F\u0647\u06CC \u062A\u0648\u0635\u06CC\u0647 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F.");
    }
    const lowerAllergies = profile.allergies.map((a) => a.toLowerCase().trim()).filter(Boolean);
    if (lowerAllergies.some((a) => product.fullIngredients.some((ing) => ing.toLowerCase().includes(a)))) {
      status = "avoid";
      reasonsEn.push("Contains an allergen listed in your profile.");
      reasonsFa.push("\u062D\u0627\u0648\u06CC \u062A\u0631\u06A9\u06CC\u0628 \u062D\u0633\u0627\u0633\u06CC\u062A\u200C\u0632\u0627\u06CC \u062B\u0628\u062A\u200C\u0634\u062F\u0647 \u062F\u0631 \u067E\u0631\u0648\u0641\u0627\u06CC\u0644 \u0634\u0645\u0627\u0633\u062A.");
    }
    if (status !== "avoid" && profile.sensitivityLevel === "high" && product.contraindicatedFlags.includes("high_sensitivity")) {
      status = "caution";
      reasonsEn.push("Potent active \u2014 patch-test carefully for high sensitivity.");
      reasonsFa.push("\u062A\u0631\u06A9\u06CC\u0628 \u0641\u0639\u0627\u0644 \u0642\u0648\u06CC \u2014 \u0628\u0631\u0627\u06CC \u067E\u0648\u0633\u062A \u0628\u0633\u06CC\u0627\u0631 \u062D\u0633\u0627\u0633 \u0628\u0627 \u0627\u062D\u062A\u06CC\u0627\u0637 \u062A\u0633\u062A \u0634\u0648\u062F.");
    }
    const isHairProduct = ["hair_shampoos", "hair_serums", "hair_masks", "scalp_care"].includes(product.category);
    if (!isHairProduct && !product.skinSuitability.includes(profile.skinType) && status === "compatible") {
      status = "caution";
      reasonsEn.push(`Formulated primarily for ${product.skinSuitability.join(", ")} skin.`);
      reasonsFa.push("\u0641\u0631\u0645\u0648\u0644\u0627\u0633\u06CC\u0648\u0646 \u0627\u06CC\u0646 \u0645\u062D\u0635\u0648\u0644 \u0628\u06CC\u0634\u062A\u0631 \u0628\u0631\u0627\u06CC \u062A\u06CC\u067E\u200C\u0647\u0627\u06CC \u062F\u06CC\u06AF\u0631 \u067E\u0648\u0633\u062A \u0637\u0631\u0627\u062D\u06CC \u0634\u062F\u0647 \u0627\u0633\u062A.");
    }
  }
  const activeFlags = new Set(activeRoutineProducts.flatMap((p) => p.contraindicatedFlags));
  if (status !== "avoid" && (product.contraindicatedFlags.includes("retinoid_conflict") && activeFlags.has("acid_conflict") || product.contraindicatedFlags.includes("acid_conflict") && activeFlags.has("retinoid_conflict"))) {
    status = "caution";
    reasonsEn.push("Do not layer in the same evening with your active exfoliant/retinoid.");
    reasonsFa.push("\u062F\u0631 \u06CC\u06A9 \u0634\u0628 \u0647\u0645\u200C\u0632\u0645\u0627\u0646 \u0628\u0627 \u0644\u0627\u06CC\u0647\u200C\u0628\u0631\u062F\u0627\u0631 \u0627\u0633\u06CC\u062F\u06CC \u06CC\u0627 \u0631\u062A\u06CC\u0646\u0648\u0626\u06CC\u062F \u0631\u0648\u062A\u06CC\u0646 \u0641\u0639\u0644\u06CC \u0645\u0635\u0631\u0641 \u0646\u0634\u0648\u062F.");
  }
  if (reasonsEn.length === 0) {
    reasonsEn.push("Safety-compatible with your current profile and routine.");
    reasonsFa.push("\u0627\u0632 \u0646\u0638\u0631 \u0627\u06CC\u0645\u0646\u06CC \u0628\u0627 \u067E\u0631\u0648\u0641\u0627\u06CC\u0644 \u0648 \u0631\u0648\u062A\u06CC\u0646 \u0641\u0639\u0644\u06CC \u0634\u0645\u0627 \u06A9\u0627\u0645\u0644\u0627\u064B \u0633\u0627\u0632\u06AF\u0627\u0631 \u0627\u0633\u062A.");
  }
  return { status, reasonsEn, reasonsFa };
}

// server/services/commerceEngine.ts
function getPeriodBounds(period, nowInput) {
  const now = nowInput ? new Date(nowInput) : /* @__PURE__ */ new Date();
  const currentEnd = now;
  let durationMs = 24 * 60 * 60 * 1e3;
  if (period === "weekly") durationMs = 7 * 24 * 60 * 60 * 1e3;
  else if (period === "monthly") durationMs = 30 * 24 * 60 * 60 * 1e3;
  else if (period === "yearly") durationMs = 365 * 24 * 60 * 60 * 1e3;
  const currentStart = new Date(currentEnd.getTime() - durationMs);
  const prevEnd = new Date(currentStart.getTime());
  const prevStart = new Date(prevEnd.getTime() - durationMs);
  return { currentStart, currentEnd, prevStart, prevEnd };
}
function isCountedAsSale(order) {
  return order.paymentStatus === "paid" && order.status !== "cancelled" && order.status !== "returned";
}
function computeProfitReport(params) {
  const { currentStart, currentEnd } = getPeriodBounds(params.period, params.now);
  const inRange = (d) => {
    const t = (d instanceof Date ? d : new Date(d)).getTime();
    return t >= currentStart.getTime() && t <= currentEnd.getTime();
  };
  const rangeOrders = params.orders.filter((o) => inRange(o.createdAt));
  const paidOrders = rangeOrders.filter(isCountedAsSale);
  const paidOrderIds = new Set(paidOrders.map((o) => o.id));
  const cancelledOrderCount = rangeOrders.filter((o) => o.status === "cancelled").length;
  const returnedOrderCount = rangeOrders.filter((o) => o.status === "returned").length;
  const paidSnapshots = params.snapshots.filter((s) => paidOrderIds.has(s.orderId));
  let totalUnitsSold = 0;
  let grossProductRevenueIrr = 0;
  let totalProductCostIrr = 0;
  const categoryMap = /* @__PURE__ */ new Map();
  const productMap = /* @__PURE__ */ new Map();
  for (const snap of paidSnapshots) {
    const qty = Math.max(0, snap.quantity || 0);
    const rev = snap.lineRevenueIrr || 0;
    const cost = snap.lineCostIrr || 0;
    const gp = rev - cost;
    totalUnitsSold += qty;
    grossProductRevenueIrr += rev;
    totalProductCostIrr += cost;
    const catKey = snap.category || "general";
    const cat = categoryMap.get(catKey) || {
      category: catKey,
      unitsSold: 0,
      revenueIrr: 0,
      costIrr: 0,
      grossProfitIrr: 0
    };
    cat.unitsSold += qty;
    cat.revenueIrr += rev;
    cat.costIrr += cost;
    cat.grossProfitIrr += gp;
    categoryMap.set(catKey, cat);
    const pKey = snap.productId != null ? `id:${snap.productId}` : `name:${snap.productNameFa}`;
    const pEntry = productMap.get(pKey) || {
      productId: snap.productId,
      productNameFa: snap.productNameFa,
      productNameEn: snap.productNameEn,
      category: catKey,
      unitsSold: 0,
      revenueIrr: 0,
      costIrr: 0,
      grossProfitIrr: 0
    };
    pEntry.unitsSold += qty;
    pEntry.revenueIrr += rev;
    pEntry.costIrr += cost;
    pEntry.grossProfitIrr += gp;
    productMap.set(pKey, pEntry);
  }
  const snapshotOrderIds = new Set(paidSnapshots.map((s) => s.orderId));
  for (const order of paidOrders) {
    if (!snapshotOrderIds.has(order.id)) {
      grossProductRevenueIrr += Math.max(0, order.subtotalIrr - order.discountIrr);
    }
  }
  const totalDiscountsIrr = paidOrders.reduce((sum, o) => sum + Math.max(0, o.discountIrr || 0), 0);
  const shippingCollectedIrr = paidOrders.reduce((sum, o) => sum + Math.max(0, o.shippingFeeIrr || 0), 0);
  const actualShippingCostIrr = paidOrders.reduce((sum, o) => sum + Math.max(0, o.actualShippingCostIrr || 0), 0);
  const packagingCostIrr = paidOrders.reduce((sum, o) => sum + Math.max(0, o.packagingCostIrr || 0), 0);
  const grossProfitIrr = grossProductRevenueIrr - totalProductCostIrr;
  const netProfitIrr = grossProfitIrr + shippingCollectedIrr - actualShippingCostIrr - packagingCostIrr;
  const profitMarginPercent = grossProductRevenueIrr > 0 ? Math.round(netProfitIrr / grossProductRevenueIrr * 1e3) / 10 : 0;
  return {
    period: params.period,
    rangeStart: currentStart.toISOString(),
    rangeEnd: currentEnd.toISOString(),
    paidOrderCount: paidOrders.length,
    cancelledOrderCount,
    returnedOrderCount,
    totalUnitsSold,
    grossProductRevenueIrr,
    totalDiscountsIrr,
    shippingCollectedIrr,
    actualShippingCostIrr,
    packagingCostIrr,
    totalProductCostIrr,
    grossProfitIrr,
    netProfitIrr,
    profitMarginPercent,
    byCategory: [...categoryMap.values()].sort((a, b) => b.grossProfitIrr - a.grossProfitIrr),
    byProduct: [...productMap.values()].sort((a, b) => b.grossProfitIrr - a.grossProfitIrr)
  };
}
function computeProductSalesAnalytics(params) {
  const { currentStart, currentEnd, prevStart, prevEnd } = getPeriodBounds(params.period, params.now);
  const validOrderIds = new Set(params.orders.filter(isCountedAsSale).map((o) => o.id));
  const orderTime = new Map(
    params.orders.map((o) => [o.id, (o.createdAt instanceof Date ? o.createdAt : new Date(o.createdAt)).getTime()])
  );
  const stats = /* @__PURE__ */ new Map();
  for (const s of params.snapshots) {
    if (s.productId == null || !validOrderIds.has(s.orderId)) continue;
    const t = orderTime.get(s.orderId) ?? 0;
    const entry = stats.get(s.productId) || { units: 0, prevUnits: 0, revenue: 0, profit: 0 };
    if (t >= currentStart.getTime() && t <= currentEnd.getTime()) {
      entry.units += Math.max(0, s.quantity || 0);
      entry.revenue += s.lineRevenueIrr || 0;
      entry.profit += (s.lineRevenueIrr || 0) - (s.lineCostIrr || 0);
    } else if (t >= prevStart.getTime() && t < prevEnd.getTime()) {
      entry.prevUnits += Math.max(0, s.quantity || 0);
    }
    stats.set(s.productId, entry);
  }
  const allItems = params.catalog.filter((p) => p.status === "active").map((p) => {
    const st = stats.get(p.id) || { units: 0, prevUnits: 0, revenue: 0, profit: 0 };
    const growthPercent = st.prevUnits > 0 ? Math.round((st.units - st.prevUnits) / st.prevUnits * 100) : st.units > 0 ? 100 : null;
    return {
      productId: p.id,
      nameFa: p.nameFa,
      nameEn: p.nameEn,
      category: p.category,
      stock: p.stock,
      unitsSold: st.units,
      prevUnitsSold: st.prevUnits,
      growthPercent,
      revenueIrr: st.revenue,
      profitIrr: st.profit
    };
  });
  const sold = allItems.filter((i) => i.unitsSold > 0).sort((a, b) => b.unitsSold - a.unitsSold || b.revenueIrr - a.revenueIrr);
  const zeroSales = allItems.filter((i) => i.unitsSold === 0).sort((a, b) => b.stock - a.stock);
  const slowMovers = [...sold].sort((a, b) => a.unitsSold - b.unitsSold || a.revenueIrr - b.revenueIrr).slice(0, 10);
  const catTop = /* @__PURE__ */ new Map();
  for (const item of sold) {
    if (!catTop.has(item.category)) {
      catTop.set(item.category, item);
    }
  }
  return {
    period: params.period,
    rangeStart: currentStart.toISOString(),
    rangeEnd: currentEnd.toISOString(),
    bestSellers: sold.slice(0, 10),
    slowMovers,
    zeroSales,
    popularByCategory: [...catTop.entries()].map(([category, topProduct]) => ({ category, topProduct }))
  };
}
function calculateSmartRefill(params) {
  const volumeMl = Math.max(1, Number(params.volumeMl) || 50);
  const usesPerDay = Math.max(1, Number(params.usesPerDay) || 1);
  const doseMlPerUse = Math.max(0.05, Number(params.doseMlPerUse) || 1);
  const notifyBeforeDays = Math.max(1, Math.min(60, Math.round(Number(params.notifyBeforeDays) || 7)));
  const dailyUsageMl = Math.round(usesPerDay * doseMlPerUse * 100) / 100;
  const totalEstimatedDays = Math.max(1, Math.round(volumeMl / dailyUsageMl));
  const start = new Date(params.firstUsedDate);
  const now = params.now ? new Date(params.now) : /* @__PURE__ */ new Date();
  const validStart = Number.isNaN(start.getTime()) ? now : start;
  const daysElapsed = Math.max(0, Math.floor((now.getTime() - validStart.getTime()) / (24 * 60 * 60 * 1e3)));
  const estimatedRemainingDays = Math.max(0, totalEstimatedDays - daysElapsed);
  const depletionDate = new Date(validStart.getTime() + totalEstimatedDays * 24 * 60 * 60 * 1e3);
  const progressPercent = Math.min(100, Math.max(0, Math.round(daysElapsed / totalEstimatedDays * 100)));
  return {
    volumeMl,
    dailyUsageMl,
    totalEstimatedDays,
    daysElapsed,
    estimatedRemainingDays,
    estimatedDepletionDate: depletionDate.toISOString().slice(0, 10),
    shouldNotify: estimatedRemainingDays <= notifyBeforeDays,
    progressPercent,
    disclaimerFa: "\u0627\u06CC\u0646 \u0645\u062D\u0627\u0633\u0628\u0647 \u0628\u0631 \u0627\u0633\u0627\u0633 \u0645\u06CC\u0632\u0627\u0646 \u0645\u0635\u0631\u0641 \u0627\u0639\u0644\u0627\u0645\u200C\u0634\u062F\u0647 \u0634\u0645\u0627 \u06A9\u0627\u0645\u0644\u0627\u064B \u062A\u0642\u0631\u06CC\u0628\u06CC \u0627\u0633\u062A \u0648 \u0647\u0631 \u0632\u0645\u0627\u0646 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u0622\u0646 \u0631\u0627 \u0648\u06CC\u0631\u0627\u06CC\u0634 \u06A9\u0646\u06CC\u062F.",
    disclaimerEn: "This depletion forecast is an approximate estimate based on your reported usage and can be edited anytime."
  };
}
var AM_STEP_ORDER = {
  cleansers: 1,
  toners: 2,
  serums: 3,
  treatments: 4,
  moisturizers: 5,
  sunscreens: 6
};
var PM_STEP_ORDER = {
  cleansers: 1,
  toners: 2,
  exfoliants: 3,
  serums: 4,
  treatments: 5,
  masks: 6,
  moisturizers: 7
};
function optimizeRoutineDeterministically(input, catalog) {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const uniqueIds = [.../* @__PURE__ */ new Set([...input.currentProductIds, ...input.ownedProductIds])];
  const currentProducts = uniqueIds.map((id) => byId.get(id)).filter((p) => Boolean(p));
  const changes = [];
  const incompatiblePairs = [];
  let severeWarningFa = null;
  let severeWarningEn = null;
  if (input.severeReaction || input.irritation && input.redness && input.sensitivity) {
    severeWarningFa = "\u0647\u0634\u062F\u0627\u0631 \u0627\u06CC\u0645\u0646\u06CC: \u062F\u0631 \u0635\u0648\u0631\u062A \u0628\u0631\u0648\u0632 \u0648\u0627\u06A9\u0646\u0634 \u0634\u062F\u06CC\u062F (\u0633\u0648\u0632\u0634 \u0634\u062F\u06CC\u062F\u060C \u062A\u0648\u0631\u0645\u060C \u06A9\u0647\u06CC\u0631 \u06CC\u0627 \u062A\u0627\u0648\u0644)\u060C \u0645\u0635\u0631\u0641 \u0645\u062D\u0635\u0648\u0644 \u0645\u0634\u06A9\u0648\u06A9 \u0631\u0627 \u0641\u0648\u0631\u0627\u064B \u0645\u062A\u0648\u0642\u0641 \u06A9\u0631\u062F\u0647 \u0648 \u0628\u0631\u0627\u06CC \u0628\u0631\u0631\u0633\u06CC \u062A\u062E\u0635\u0635\u06CC \u0628\u0647 \u067E\u0632\u0634\u06A9 \u06CC\u0627 \u0645\u062A\u062E\u0635\u0635 \u067E\u0648\u0633\u062A \u0645\u0631\u0627\u062C\u0639\u0647 \u06A9\u0646\u06CC\u062F.";
    severeWarningEn = "Safety notice: If experiencing a severe reaction (intense burning, swelling, hives, or blistering), stop the suspected product immediately and consult a dermatologist or physician.";
  }
  const retinoids = currentProducts.filter((p) => p.contraindicatedFlags.includes("retinoid_conflict"));
  const acids = currentProducts.filter((p) => p.contraindicatedFlags.includes("acid_conflict"));
  for (const r of retinoids) {
    for (const a of acids) {
      if (r.id === a.id) continue;
      incompatiblePairs.push({
        aNameFa: r.nameFa,
        bNameFa: a.nameFa,
        warningFa: `\xAB${r.nameFa}\xBB \u0648 \xAB${a.nameFa}\xBB \u0646\u0628\u0627\u06CC\u062F \u062F\u0631 \u06CC\u06A9 \u0634\u0628 \u0647\u0645\u200C\u0632\u0645\u0627\u0646 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0634\u0648\u0646\u062F\u061B \u0622\u0646\u200C\u0647\u0627 \u0631\u0627 \u062F\u0631 \u0634\u0628\u200C\u0647\u0627\u06CC \u0645\u062A\u0646\u0627\u0648\u0628 \u0642\u0631\u0627\u0631 \u062F\u0647\u06CC\u062F.`,
        warningEn: `Avoid layering "${r.nameEn}" and "${a.nameEn}" on the same night; alternate evenings.`
      });
      changes.push({
        type: "conflict_warning",
        productId: r.id,
        productNameFa: r.nameFa,
        productNameEn: r.nameEn,
        messageFa: `\u062A\u0641\u06A9\u06CC\u06A9 \u0634\u0628\u0627\u0646\u0647 \u0628\u06CC\u0646 ${r.nameFa} \u0648 ${a.nameFa}`,
        messageEn: `Separate ${r.nameEn} and ${a.nameEn} onto alternating nights`,
        rationaleFa: "\u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0647\u0645\u200C\u0632\u0645\u0627\u0646 \u0631\u062A\u06CC\u0646\u0648\u0626\u06CC\u062F \u0648 \u0627\u0633\u06CC\u062F \u0644\u0627\u06CC\u0647\u200C\u0628\u0631\u062F\u0627\u0631 \u0631\u06CC\u0633\u06A9 \u062A\u062D\u0631\u06CC\u06A9 \u0633\u062F \u062F\u0641\u0627\u0639\u06CC \u0648 \u062E\u0634\u06A9\u06CC \u0631\u0627 \u0627\u0641\u0632\u0627\u06CC\u0634 \u0645\u06CC\u200C\u062F\u0647\u062F.",
        rationaleEn: "Layering retinoids and exfoliating acids increases irritation and barrier stress."
      });
    }
  }
  for (const p of currentProducts) {
    const fit = evaluateProductSafetyFit(input.profile, currentProducts.filter((x) => x.id !== p.id), p);
    if (fit.status === "avoid") {
      changes.push({
        type: "pause",
        productId: p.id,
        productNameFa: p.nameFa,
        productNameEn: p.nameEn,
        messageFa: `\u062A\u0648\u0642\u0641 \u0645\u0648\u0642\u062A \xAB${p.nameFa}\xBB`,
        messageEn: `Pause "${p.nameEn}"`,
        rationaleFa: fit.reasonsFa.join(" "),
        rationaleEn: fit.reasonsEn.join(" ")
      });
    }
  }
  if (input.irritation || input.redness || input.sensitivity || input.dryness) {
    for (const p of [...retinoids, ...acids]) {
      changes.push({
        type: "reduce_frequency",
        productId: p.id,
        productNameFa: p.nameFa,
        productNameEn: p.nameEn,
        messageFa: `\u06A9\u0627\u0647\u0634 \u062F\u0641\u0639\u0627\u062A \u0645\u0635\u0631\u0641 \xAB${p.nameFa}\xBB \u0628\u0647 \u06F1 \u062A\u0627 \u06F2 \u0634\u0628 \u062F\u0631 \u0647\u0641\u062A\u0647`,
        messageEn: `Reduce "${p.nameEn}" frequency to 1-2 nights per week`,
        rationaleFa: "\u06AF\u0632\u0627\u0631\u0634 \u0642\u0631\u0645\u0632\u06CC\u060C \u062E\u0634\u06A9\u06CC \u06CC\u0627 \u062D\u0633\u0627\u0633\u06CC\u062A \u0646\u0634\u0627\u0646 \u0645\u06CC\u200C\u062F\u0647\u062F \u067E\u0648\u0633\u062A \u0646\u06CC\u0627\u0632 \u0628\u0647 \u0641\u0631\u0635\u062A \u0628\u06CC\u0634\u062A\u0631 \u0628\u0631\u0627\u06CC \u062A\u0631\u0645\u06CC\u0645 \u0633\u062F \u062F\u0641\u0627\u0639\u06CC \u062F\u0627\u0631\u062F.",
        rationaleEn: "Reported redness, dryness, or sensitivity indicates your skin barrier needs more recovery time."
      });
    }
  }
  for (const p of currentProducts) {
    if (p.category === "sunscreens") {
      changes.push({
        type: "move_period",
        productId: p.id,
        productNameFa: p.nameFa,
        productNameEn: p.nameEn,
        messageFa: `\xAB${p.nameFa}\xBB \u0631\u0627 \u0622\u062E\u0631\u06CC\u0646 \u0645\u0631\u062D\u0644\u0647 \u0631\u0648\u062A\u06CC\u0646 \u0635\u0628\u062D \u0642\u0631\u0627\u0631 \u062F\u0647\u06CC\u062F`,
        messageEn: `Keep "${p.nameEn}" as the final AM step`,
        rationaleFa: "\u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0628\u0627\u06CC\u062F \u0631\u0648\u06CC \u0645\u0631\u0637\u0648\u0628\u200C\u06A9\u0646\u0646\u062F\u0647 \u0648 \u0628\u0647\u200C\u0639\u0646\u0648\u0627\u0646 \u0622\u062E\u0631\u06CC\u0646 \u0644\u0627\u06CC\u0647 \u0645\u062D\u0627\u0641\u0638\u062A\u06CC \u0635\u0628\u062D \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0634\u0648\u062F.",
        rationaleEn: "Sunscreen must be layered last in the morning routine for even UV protection."
      });
    }
    if (p.category === "exfoliants" || p.contraindicatedFlags.includes("retinoid_conflict")) {
      changes.push({
        type: "move_period",
        productId: p.id,
        productNameFa: p.nameFa,
        productNameEn: p.nameEn,
        messageFa: `\xAB${p.nameFa}\xBB \u0641\u0642\u0637 \u062F\u0631 \u0631\u0648\u062A\u06CC\u0646 \u0634\u0628 \u0645\u0635\u0631\u0641 \u0634\u0648\u062F`,
        messageEn: `Reserve "${p.nameEn}" for PM only`,
        rationaleFa: "\u0627\u06CC\u0646 \u062A\u0631\u06A9\u06CC\u0628 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u062D\u0633\u0627\u0633\u06CC\u062A \u067E\u0648\u0633\u062A \u0628\u0647 \u0646\u0648\u0631 \u0622\u0641\u062A\u0627\u0628 \u0631\u0627 \u0627\u0641\u0632\u0627\u06CC\u0634 \u062F\u0647\u062F \u0648 \u062F\u0631 \u0634\u0628 \u0627\u062B\u0631\u0628\u062E\u0634\u06CC \u0627\u06CC\u0645\u0646\u200C\u062A\u0631\u06CC \u062F\u0627\u0631\u062F.",
        rationaleEn: "These actives can heighten UV sensitivity and are best tolerated overnight."
      });
    }
  }
  const amOrder = currentProducts.filter((p) => Object.prototype.hasOwnProperty.call(AM_STEP_ORDER, p.category) && !p.contraindicatedFlags.includes("retinoid_conflict")).sort((a, b) => (AM_STEP_ORDER[a.category] ?? 99) - (AM_STEP_ORDER[b.category] ?? 99)).map((p) => ({ productId: p.id, nameFa: p.nameFa, nameEn: p.nameEn, category: p.category }));
  const pmOrder = currentProducts.filter((p) => Object.prototype.hasOwnProperty.call(PM_STEP_ORDER, p.category) && p.category !== "sunscreens").sort((a, b) => (PM_STEP_ORDER[a.category] ?? 99) - (PM_STEP_ORDER[b.category] ?? 99)).map((p) => ({ productId: p.id, nameFa: p.nameFa, nameEn: p.nameEn, category: p.category }));
  const existingCategories = new Set(currentProducts.map((p) => p.category));
  const currentIdSet = new Set(uniqueIds);
  const inStockSafe = catalog.filter((p) => {
    if (p.status !== "active" || !p.isAvailable || p.stock <= 0) return false;
    if (currentIdSet.has(p.id)) return false;
    const fit = evaluateProductSafetyFit(input.profile, currentProducts, p);
    return fit.status !== "avoid";
  });
  const alternatives = [];
  const pushAlt = (categories, reasonFa, reasonEn) => {
    const match = inStockSafe.find(
      (p) => categories.includes(p.category) && !alternatives.some((x) => x.productId === p.id) && (!input.dryness && !input.sensitivity ? true : !p.contraindicatedFlags.includes("high_sensitivity"))
    );
    if (match) {
      alternatives.push({
        productId: match.id,
        nameFa: match.nameFa,
        nameEn: match.nameEn,
        category: match.category,
        priceIrr: match.priceIrr,
        stock: match.stock,
        reasonFa,
        reasonEn
      });
    }
  };
  if (!existingCategories.has("sunscreens")) {
    pushAlt(["sunscreens"], "\u0628\u0631\u0627\u06CC \u0645\u062D\u0627\u0641\u0638\u062A \u0631\u0648\u0632\u0627\u0646\u0647 \u0648 \u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u0644\u06A9 \u0648 \u062A\u062D\u0631\u06CC\u06A9\u060C \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u062F\u0631 \u0631\u0648\u062A\u06CC\u0646 \u0645\u0648\u062C\u0648\u062F \u0646\u06CC\u0633\u062A.", "No sunscreen detected for daily UV defense.");
  }
  if ((input.dryness || input.redness || input.irritation) && !existingCategories.has("moisturizers")) {
    pushAlt(["moisturizers"], "\u0628\u0631\u0627\u06CC \u062A\u0631\u0645\u06CC\u0645 \u0633\u062F \u062F\u0641\u0627\u0639\u06CC \u0648 \u06A9\u0627\u0647\u0634 \u062E\u0634\u06A9\u06CC \u06CC\u0627 \u0642\u0631\u0645\u0632\u06CC\u060C \u0645\u0631\u0637\u0648\u0628\u200C\u06A9\u0646\u0646\u062F\u0647 \u0645\u0644\u0627\u06CC\u0645 \u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0645\u06CC\u200C\u0634\u0648\u062F.", "A gentle barrier moisturizer is recommended to calm dryness/redness.");
  } else if (input.dryness || input.irritation) {
    pushAlt(["serums", "moisturizers"], "\u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u0622\u0628\u0631\u0633\u0627\u0646 \u0648 \u062A\u0631\u0645\u06CC\u0645\u200C\u06A9\u0646\u0646\u062F\u0647 \u0645\u0648\u062C\u0648\u062F \u062F\u0631 \u0627\u0646\u0628\u0627\u0631 \u0628\u0631\u0627\u06CC \u06A9\u0627\u0647\u0634 \u0627\u0644\u062A\u0647\u0627\u0628.", "In-stock soothing alternative to reinforce your barrier.");
  }
  if (input.oiliness && !existingCategories.has("cleansers")) {
    pushAlt(["cleansers"], "\u0634\u0648\u06CC\u0646\u062F\u0647 \u0645\u0644\u0627\u06CC\u0645 \u06A9\u0646\u062A\u0631\u0644 \u0686\u0631\u0628\u06CC \u0628\u0631\u0627\u06CC \u0645\u062A\u0639\u0627\u062F\u0644\u200C\u0633\u0627\u0632\u06CC \u067E\u0648\u0633\u062A \u062F\u0631 \u0631\u0648\u062A\u06CC\u0646 \u0646\u06CC\u0633\u062A.", "A gentle balancing cleanser is missing.");
  }
  if (input.satisfaction <= 2 && input.weeksOnRoutine >= 4 && alternatives.length < 3) {
    pushAlt(["serums", "treatments"], "\u067E\u0633 \u0627\u0632 \u0686\u0646\u062F \u0647\u0641\u062A\u0647 \u0639\u062F\u0645 \u0631\u0636\u0627\u06CC\u062A\u060C \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u06CC\u06A9 \u06AF\u0632\u06CC\u0646\u0647 \u0647\u062F\u0641\u0645\u0646\u062F \u0645\u0648\u062C\u0648\u062F \u062F\u0631 \u0627\u0646\u0628\u0627\u0631 \u0631\u0627 \u0628\u0627 \u0645\u0634\u0648\u0631\u062A \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646\u06CC\u062F.", "Consider reviewing a targeted in-stock option after 4+ weeks without satisfaction.");
  }
  if (changes.length === 0) {
    changes.push({
      type: "reorder",
      messageFa: "\u0633\u0627\u062E\u062A\u0627\u0631 \u0631\u0648\u062A\u06CC\u0646 \u0634\u0645\u0627 \u0627\u0632 \u0646\u0638\u0631 \u0627\u06CC\u0645\u0646\u06CC \u0648 \u062A\u0631\u062A\u06CC\u0628 \u0644\u0627\u06CC\u0647\u200C\u06AF\u0630\u0627\u0631\u06CC \u0645\u062A\u0639\u0627\u062F\u0644 \u0627\u0633\u062A.",
      messageEn: "Your routine structure looks balanced and safe.",
      rationaleFa: "\u062A\u062F\u0627\u062E\u0644 \u062E\u0637\u0631\u0646\u0627\u06A9 \u06CC\u0627 \u0639\u0644\u0627\u0645\u062A \u062A\u062D\u0631\u06CC\u06A9 \u062C\u062F\u06CC \u062F\u0631 \u0648\u0631\u0648\u062F\u06CC\u200C\u0647\u0627 \u0634\u0646\u0627\u0633\u0627\u06CC\u06CC \u0646\u0634\u062F\u061B \u0627\u0633\u062A\u0645\u0631\u0627\u0631 \u0645\u0644\u0627\u06CC\u0645 \u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0645\u06CC\u200C\u0634\u0648\u062F.",
      rationaleEn: "No harsh conflicts or severe irritation signals were detected."
    });
  }
  return {
    severeWarningFa,
    severeWarningEn,
    overallStatusFa: severeWarningFa ? "\u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u0627\u062D\u062A\u06CC\u0627\u0637 \u0641\u0648\u0631\u06CC \u0648 \u0628\u0627\u0632\u0628\u06CC\u0646\u06CC \u062A\u062E\u0635\u0635\u06CC" : input.irritation || incompatiblePairs.length > 0 ? "\u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u062A\u0639\u062F\u06CC\u0644 \u0648 \u0633\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC \u0631\u0648\u062A\u06CC\u0646" : "\u0645\u0646\u0627\u0633\u0628 \u0628\u0627 \u0627\u0645\u06A9\u0627\u0646 \u0628\u0647\u06CC\u0646\u0647\u200C\u0633\u0627\u0632\u06CC \u062C\u0632\u0626\u06CC",
    overallStatusEn: severeWarningEn ? "Requires immediate caution and professional review" : input.irritation || incompatiblePairs.length > 0 ? "Adjustment and simplification recommended" : "Balanced with minor optimization tips",
    incompatiblePairs,
    amOrder,
    pmOrder,
    changes,
    alternatives,
    disclaimerFa: "\u0627\u06CC\u0646 \u067E\u06CC\u0634\u0646\u0647\u0627\u062F\u0647\u0627 \u0622\u0645\u0648\u0632\u0634\u06CC \u0648 \u0627\u0644\u06AF\u0648\u0631\u06CC\u062A\u0645\u06CC \u0647\u0633\u062A\u0646\u062F \u0648 \u062A\u0634\u062E\u06CC\u0635 \u06CC\u0627 \u0646\u0633\u062E\u0647 \u067E\u0632\u0634\u06A9\u06CC \u0645\u062D\u0633\u0648\u0628 \u0646\u0645\u06CC\u200C\u0634\u0648\u0646\u062F.",
    disclaimerEn: "These suggestions are educational guidance, not medical diagnosis or prescription."
  };
}
function findSmartProducts(input, catalog) {
  const allergies = (input.allergies || []).map((a) => a.toLowerCase().trim()).filter(Boolean);
  const avoided = (input.avoidedIngredients || []).map((a) => a.toLowerCase().trim()).filter(Boolean);
  const desired = (input.desiredIngredients || []).map((a) => a.toLowerCase().trim()).filter(Boolean);
  const concerns = new Set([...input.concerns || [], ...input.goals || []].map((c) => c.toLowerCase().trim()).filter(Boolean));
  const preferredCats = new Set((input.preferredCategories || []).map((c) => c.toLowerCase().trim()).filter(Boolean));
  const budgetMax = input.budgetMaxIrr && input.budgetMaxIrr > 0 ? input.budgetMaxIrr : Infinity;
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const currentProducts = (input.currentProductIds || []).map((id) => byId.get(id)).filter((p) => Boolean(p));
  const syntheticProfile = input.skinType || input.isPregnant || input.isBreastfeeding || allergies.length > 0 || input.sensitivityLevel ? {
    skinType: input.skinType || "combination",
    sensitivityLevel: input.sensitivityLevel || "moderate",
    concerns: [...concerns],
    allergies,
    isPregnant: Boolean(input.isPregnant),
    isBreastfeeding: Boolean(input.isBreastfeeding),
    activeMedications: "",
    budgetMin: 0,
    budgetPreferred: Number.isFinite(budgetMax) ? budgetMax : 1e7,
    budgetMax: Number.isFinite(budgetMax) ? budgetMax : 1e7,
    routineTier: "balanced"
  } : null;
  let excludedOutOfStockCount = 0;
  let excludedSafetyCount = 0;
  const matches = [];
  for (const p of catalog) {
    if (p.status !== "active" || !p.isAvailable || p.stock <= 0) {
      excludedOutOfStockCount += 1;
      continue;
    }
    const effectivePriceIrr = p.priceIrr > 0 ? p.priceIrr : Math.round((p.priceUsd || 0) * 680);
    if (effectivePriceIrr > budgetMax) {
      continue;
    }
    const allIngLower = [
      ...p.fullIngredients,
      ...p.activeIngredients.map((a) => `${a.name} ${a.slug}`)
    ].map((x) => x.toLowerCase());
    if (avoided.some((av) => allIngLower.some((ing) => ing.includes(av)))) {
      excludedSafetyCount += 1;
      continue;
    }
    const fit = evaluateProductSafetyFit(syntheticProfile, currentProducts, p);
    if (fit.status === "avoid") {
      excludedSafetyCount += 1;
      continue;
    }
    let score = 40;
    const reasonsFa = [];
    const reasonsEn = [];
    if (input.skinType && p.skinSuitability.includes(input.skinType)) {
      score += 22;
      reasonsFa.push(`\u0645\u0646\u0627\u0633\u0628 \u062A\u06CC\u067E \u067E\u0648\u0633\u062A\u06CC ${input.skinType}`);
      reasonsEn.push(`Suitable for ${input.skinType} skin`);
    }
    let concernHits = 0;
    for (const c of p.intendedConcerns) {
      if (concerns.has(c.toLowerCase())) {
        concernHits += 1;
      }
    }
    if (concernHits > 0) {
      score += Math.min(24, concernHits * 12);
      reasonsFa.push(`\u0647\u0645\u200C\u0631\u0627\u0633\u062A\u0627 \u0628\u0627 ${concernHits} \u0647\u062F\u0641 \u067E\u0648\u0633\u062A\u06CC \u0634\u0645\u0627`);
      reasonsEn.push(`Matches ${concernHits} of your skin goals`);
    }
    let desiredHits = 0;
    for (const d of desired) {
      if (allIngLower.some((ing) => ing.includes(d))) desiredHits += 1;
    }
    if (desiredHits > 0) {
      score += Math.min(14, desiredHits * 7);
      reasonsFa.push("\u062D\u0627\u0648\u06CC \u062A\u0631\u06A9\u06CC\u0628 \u062F\u0644\u062E\u0648\u0627\u0647 \u0634\u0645\u0627");
      reasonsEn.push("Contains your preferred active ingredient");
    }
    if (preferredCats.size > 0 && preferredCats.has(p.category.toLowerCase())) {
      score += 10;
    }
    if (fit.status === "caution") {
      score -= 8;
      reasonsFa.push(...fit.reasonsFa);
      reasonsEn.push(...fit.reasonsEn);
    } else {
      reasonsFa.push("\u0645\u0648\u062C\u0648\u062F \u062F\u0631 \u0627\u0646\u0628\u0627\u0631 \u0648 \u0633\u0627\u0632\u06AF\u0627\u0631 \u0628\u0627 \u0631\u0648\u062A\u06CC\u0646");
      reasonsEn.push("In stock & routine-compatible");
    }
    matches.push({
      productId: p.id,
      sku: p.sku,
      nameFa: p.nameFa,
      nameEn: p.nameEn,
      brand: p.brand,
      category: p.category,
      imageUrl: p.imageUrl,
      priceIrr: effectivePriceIrr,
      stock: p.stock,
      matchScore: Math.max(1, Math.min(99, score)),
      keyIngredients: p.activeIngredients.map((a) => `${a.name}${a.concentration ? ` (${a.concentration})` : ""}`),
      routineCompatibility: fit.status === "caution" ? "caution" : "compatible",
      reasonsFa,
      reasonsEn
    });
  }
  matches.sort((a, b) => b.matchScore - a.matchScore || a.priceIrr - b.priceIrr);
  const limit = Math.max(1, Math.min(20, input.limit || 8));
  return {
    matches: matches.slice(0, limit),
    excludedOutOfStockCount,
    excludedSafetyCount
  };
}

// server/services/ai.ts
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

// src/lib/skinTrackingSchedule.ts
var SKIN_METRIC_DEFINITIONS = [
  { key: "acne", label_fa: "\u062C\u0648\u0634 \u0648 \u0622\u06A9\u0646\u0647", label_en: "Acne & Blemishes" },
  { key: "pigmentation", label_fa: "\u0644\u06A9 \u0648 \u067E\u06CC\u06AF\u0645\u0646\u062A\u06CC\u0634\u0646", label_en: "Pigmentation & Spots" },
  { key: "redness", label_fa: "\u0642\u0631\u0645\u0632\u06CC \u0648 \u0627\u0644\u062A\u0647\u0627\u0628", label_en: "Redness & Calmness" },
  { key: "pores", label_fa: "\u0645\u0646\u0627\u0641\u0630", label_en: "Pores Appearance" },
  { key: "oiliness", label_fa: "\u0686\u0631\u0628\u06CC \u0648 \u062F\u0631\u062E\u0634\u0646\u062F\u06AF\u06CC", label_en: "Oiliness & Balance" },
  { key: "hydration", label_fa: "\u062E\u0634\u06A9\u06CC \u0648 \u0622\u0628\u0631\u0633\u0627\u0646\u06CC", label_en: "Hydration & Moisture" },
  { key: "wrinkles", label_fa: "\u0686\u06CC\u0646\u200C\u0648\u0686\u0631\u0648\u06A9 \u0648 \u062E\u0637\u0648\u0637", label_en: "Fine Lines & Wrinkles" },
  { key: "evenness", label_fa: "\u06CC\u06A9\u0646\u0648\u0627\u062E\u062A\u06CC \u0631\u0646\u06AF", label_en: "Tone Evenness" }
];
var SKIN_TRACKING_COPY = {
  notif7dTitle: "\u06CC\u0647 \u0647\u0641\u062A\u0647 \u0627\u0632 \u0631\u0648\u062A\u06CC\u0646\u062A \u06AF\u0630\u0634\u062A \u{1F389}",
  notif7dBody: "\u0648\u0642\u062A\u0634\u0647 \u0628\u0628\u06CC\u0646\u06CC\u0645 \u067E\u0648\u0633\u062A\u062A \u0686\u0642\u062F\u0631 \u062A\u063A\u06CC\u06CC\u0631 \u06A9\u0631\u062F\u0647. \u06CC\u0647 \u0639\u06A9\u0633 \u062C\u062F\u06CC\u062F \u0628\u06AF\u06CC\u0631 \u062A\u0627 \u0628\u0627 \u0639\u06A9\u0633 \u0627\u0648\u0644 \u0645\u0642\u0627\u06CC\u0633\u0647\u200C\u0627\u0634 \u06A9\u0646\u06CC\u0645.",
  notif2dTitle: "\u06CC\u0627\u062F\u0622\u0648\u0631 \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u0647\u0641\u062A\u06AF\u06CC \u067E\u0648\u0633\u062A \u2728",
  notif2dBody: "\u0647\u0646\u0648\u0632 \u0639\u06A9\u0633 \u067E\u06CC\u06AF\u06CC\u0631\u06CC\u200C\u0627\u062A \u0631\u0627 \u0646\u0641\u0631\u0633\u062A\u0627\u062F\u0647\u200C\u0627\u06CC. \u0641\u0642\u0637 \u06F3\u06F0 \u062B\u0627\u0646\u06CC\u0647 \u0648\u0642\u062A \u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F \u0648 \u0645\u06CC\u200C\u0628\u06CC\u0646\u06CC \u0631\u0648\u062A\u06CC\u0646 \u0686\u0647 \u062A\u0623\u062B\u06CC\u0631\u06CC \u062F\u0627\u0634\u062A\u0647 \u{1F49B}",
  homeCardTitle: "\u0648\u0642\u062A \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u067E\u0648\u0633\u062A\u062A\u0647 \u2728",
  homeCardBody: "\u06CC\u06A9 \u0647\u0641\u062A\u0647 \u0627\u0633\u062A \u0631\u0648\u062A\u06CC\u0646\u062A \u0631\u0627 \u0634\u0631\u0648\u0639 \u06A9\u0631\u062F\u0647\u200C\u0627\u06CC. \u0628\u0627 \u06CC\u06A9 \u0639\u06A9\u0633 \u062C\u062F\u06CC\u062F\u060C \u062A\u063A\u06CC\u06CC\u0631\u0627\u062A \u067E\u0648\u0633\u062A\u062A \u0631\u0627 \u0628\u0627 \u062F\u0631\u0635\u062F \u0648 \u062C\u0632\u0626\u06CC\u0627\u062A \u0646\u0634\u0627\u0646\u062A \u0645\u06CC\u200C\u062F\u0647\u06CC\u0645.",
  homeCardButton: "\u06AF\u0631\u0641\u062A\u0646 \u0639\u06A9\u0633 \u067E\u06CC\u06AF\u06CC\u0631\u06CC",
  cameraTip: "\u0628\u0631\u0627\u06CC \u0645\u0642\u0627\u06CC\u0633\u0647 \u062F\u0642\u06CC\u0642\u200C\u062A\u0631\u060C \u0639\u06A9\u0633 \u0631\u0627 \u062F\u0631 \u0647\u0645\u0627\u0646 \u0646\u0648\u0631 \u0648 \u0632\u0627\u0648\u06CC\u0647 \u0639\u06A9\u0633 \u0627\u0648\u0644 \u0628\u06AF\u06CC\u0631.",
  cameraChecklist: [
    "\u0646\u0648\u0631 \u0637\u0628\u06CC\u0639\u06CC \u0648 \u06CC\u06A9\u0646\u0648\u0627\u062E\u062A (\u0631\u0648\u0628\u0647\u200C\u0631\u0648\u06CC \u067E\u0646\u062C\u0631\u0647)",
    "\u0635\u0648\u0631\u062A \u06A9\u0627\u0645\u0644\u0627\u064B \u0628\u062F\u0648\u0646 \u0622\u0631\u0627\u06CC\u0634 \u0648 \u062A\u0645\u06CC\u0632",
    "\u0632\u0627\u0648\u06CC\u0647 \u062F\u0642\u06CC\u0642\u0627\u064B \u0631\u0648\u0628\u0647\u200C\u0631\u0648 \u0648 \u0628\u062F\u0648\u0646 \u06A9\u062C \u06A9\u0631\u062F\u0646 \u0633\u0631",
    "\u0641\u0627\u0635\u0644\u0647 \u062B\u0627\u0628\u062A \u0648 \u0645\u0634\u062E\u0635 \u0628\u0627 \u062F\u0648\u0631\u0628\u06CC\u0646",
    "\u0645\u0648\u0647\u0627 \u06A9\u0627\u0645\u0644 \u06A9\u0646\u0627\u0631 \u0631\u0641\u062A\u0647 \u0627\u0632 \u0631\u0648\u06CC \u067E\u06CC\u0634\u0627\u0646\u06CC \u0648 \u06AF\u0648\u0646\u0647\u200C\u0647\u0627"
  ],
  chatButtonTitle: "\u{1F4F8} \u0627\u0631\u0633\u0627\u0644 \u0639\u06A9\u0633 \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u0647\u0641\u062A\u06AF\u06CC",
  chatDueText: "\u0648\u0642\u062A \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u067E\u0648\u0633\u062A\u062A\u0647! \u0639\u06A9\u0633 \u062C\u062F\u06CC\u062F \u0628\u0641\u0631\u0633\u062A \u062A\u0627 \u062A\u063A\u06CC\u06CC\u0631\u0627\u062A\u062A \u0631\u0627 \u0628\u0628\u06CC\u0646\u06CC\u0645.",
  chatEarlyWarning: "\u0646\u062A\u06CC\u062C\u0647 \u0645\u0645\u06A9\u0646 \u0627\u0633\u062A \u062F\u0642\u06CC\u0642 \u0646\u0628\u0627\u0634\u062F",
  chatNoBaselineText: "\u0627\u0648\u0644 \u06CC\u06A9 \u0639\u06A9\u0633 \u067E\u0627\u06CC\u0647 \u0628\u0641\u0631\u0633\u062A \u062A\u0627 \u0647\u0641\u062A\u0647 \u0628\u0639\u062F \u0645\u0642\u0627\u06CC\u0633\u0647 \u06A9\u0646\u06CC\u0645.",
  baselineSavedText: "\u0639\u06A9\u0633 \u067E\u0627\u06CC\u0647 \u0634\u0645\u0627 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0630\u062E\u06CC\u0631\u0647 \u0634\u062F. \u0647\u0641\u062A\u0647 \u0628\u0639\u062F \u0628\u0627 \u0639\u06A9\u0633 \u062C\u062F\u06CC\u062F \u0645\u0642\u0627\u06CC\u0633\u0647 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645 \u2728",
  approximateBadge: "\u062A\u0642\u0631\u06CC\u0628\u06CC"
};
var DAY_MS = 864e5;
function getIranClockParts(date = /* @__PURE__ */ new Date()) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  const parts = formatter.formatToParts(date);
  const lookup = (type) => Number(parts.find((p) => p.type === type)?.value || "0");
  const year = lookup("year");
  const month = lookup("month");
  const day = lookup("day");
  const rawHour = lookup("hour");
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = lookup("minute");
  const dateKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { year, month, day, hour, minute, dateKey };
}
function isWithinIranNotificationWindow(date = /* @__PURE__ */ new Date()) {
  const { hour } = getIranClockParts(date);
  return hour >= 9 && hour < 21;
}
function getNextIranNotificationTime(date = /* @__PURE__ */ new Date()) {
  const { year, month, day, hour } = getIranClockParts(date);
  if (hour >= 9 && hour < 21) {
    return new Date(date.getTime());
  }
  const TEHRAN_OFFSET_MS = 3.5 * 3600 * 1e3;
  const baseUtcMidnight = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  const targetDayShift = hour >= 21 ? DAY_MS : 0;
  return new Date(baseUtcMidnight + targetDayShift + 9 * 3600 * 1e3 - TEHRAN_OFFSET_MS);
}
function toValidDate(input) {
  if (!input) return null;
  const d = input instanceof Date ? input : new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}
function computeWeeklyTrackingState(input) {
  const now = input.now ? new Date(input.now.getTime()) : /* @__PURE__ */ new Date();
  const routineStart = toValidDate(input.routineCreatedAt);
  const lastCheckIn = toValidDate(input.lastCheckInAt);
  const anchorDate = lastCheckIn && (!routineStart || lastCheckIn.getTime() >= routineStart.getTime()) ? lastCheckIn : routineStart || lastCheckIn;
  const withinIranWindow = isWithinIranNotificationWindow(now);
  if (!anchorDate) {
    return {
      anchorAt: null,
      anchorKey: null,
      dueStatus: input.hasBaseline ? "upcoming" : "no_routine",
      exactDaysElapsed: 0,
      daysElapsed: 0,
      daysUntilNext: 7,
      isDue: false,
      isEarlyCheckIn: false,
      showHomeCard: false,
      withinIranWindow,
      nextNotificationAt: null,
      shouldTrigger7DayNotif: false,
      shouldTrigger2DayReminder: false,
      hasSent7DayForCycle: false,
      hasSent2DayForCycle: false
    };
  }
  const anchorKey = anchorDate.toISOString();
  const elapsedMs = Math.max(0, now.getTime() - anchorDate.getTime());
  const exactDaysElapsed = elapsedMs / DAY_MS;
  const daysElapsed = Math.floor(exactDaysElapsed);
  const isDue = exactDaysElapsed >= 7;
  const daysUntilNext = isDue ? 0 : Math.max(1, Math.ceil(7 - exactDaysElapsed));
  const notif7Date = toValidDate(input.last7DayNotifAt);
  const notif2Date = toValidDate(input.last2DayReminderAt);
  const hasSent7DayForCycle = Boolean(
    notif7Date && (input.last7DayNotifAnchor && input.last7DayNotifAnchor === anchorKey || notif7Date.getTime() >= anchorDate.getTime())
  );
  const hasSent2DayForCycle = Boolean(
    notif2Date && (input.last2DayReminderAnchor && input.last2DayReminderAnchor === anchorKey || notif2Date.getTime() >= anchorDate.getTime())
  );
  const twoDaysAfter7dMs = notif7Date ? now.getTime() - notif7Date.getTime() >= 2 * DAY_MS : exactDaysElapsed >= 9;
  const isOverdue2d = isDue && twoDaysAfter7dMs;
  let dueStatus;
  if (!input.hasBaseline && !isDue) {
    dueStatus = "needs_baseline";
  } else if (isOverdue2d) {
    dueStatus = "overdue_2d";
  } else if (isDue) {
    dueStatus = "due_7d";
  } else {
    dueStatus = "upcoming";
  }
  const shouldTrigger7DayNotif = input.notificationsEnabled && withinIranWindow && isDue && !hasSent7DayForCycle && !hasSent2DayForCycle;
  const shouldTrigger2DayReminder = input.notificationsEnabled && withinIranWindow && isDue && twoDaysAfter7dMs && !hasSent2DayForCycle;
  const showHomeCard = isDue;
  const isEarlyCheckIn = input.hasBaseline && exactDaysElapsed < 7;
  const nextNotificationAt = isDue && (!hasSent7DayForCycle || !hasSent2DayForCycle && twoDaysAfter7dMs) ? getNextIranNotificationTime(now).toISOString() : null;
  return {
    anchorAt: anchorKey,
    anchorKey,
    dueStatus,
    exactDaysElapsed: Math.round(exactDaysElapsed * 100) / 100,
    daysElapsed,
    daysUntilNext,
    isDue,
    isEarlyCheckIn,
    showHomeCard,
    withinIranWindow,
    nextNotificationAt,
    shouldTrigger7DayNotif,
    shouldTrigger2DayReminder,
    hasSent7DayForCycle,
    hasSent2DayForCycle
  };
}
function clampScore(val, fallback = 70) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(0, Math.round(n)));
}
function computeDirectionFromDelta(changePercent) {
  if (Math.abs(changePercent) < 3) return "unchanged";
  return changePercent > 0 ? "improved" : "worsened";
}
function normalizeSkinComparisonResult(raw) {
  const byKey = /* @__PURE__ */ new Map();
  for (const m of raw.metrics || []) {
    if (m && typeof m.key === "string") {
      byKey.set(m.key, m);
    }
  }
  const normalizedMetrics = SKIN_METRIC_DEFINITIONS.map((def) => {
    const found = byKey.get(def.key);
    const before = clampScore(found?.score_before, 68);
    const after = clampScore(found?.score_after, before);
    const rawChange = typeof found?.change_percent === "number" && Number.isFinite(found.change_percent) ? Math.round(found.change_percent) : Math.round(after - before);
    const direction = computeDirectionFromDelta(rawChange);
    const finalChange = direction === "unchanged" ? rawChange : rawChange;
    return {
      key: def.key,
      label_fa: def.label_fa,
      score_before: before,
      score_after: after,
      change_percent: finalChange,
      direction,
      note_fa: typeof found?.note_fa === "string" && found.note_fa.trim() ? found.note_fa.trim() : "\u0648\u0636\u0639\u06CC\u062A \u0638\u0627\u0647\u0631\u06CC \u062F\u0631 \u0645\u0642\u0627\u06CC\u0633\u0647 \u0628\u0627 \u0646\u0648\u0628\u062A \u0642\u0628\u0644 \u0628\u0631\u0631\u0633\u06CC \u0634\u062F."
    };
  });
  const avgBefore = Math.round(
    normalizedMetrics.reduce((acc, m) => acc + m.score_before, 0) / normalizedMetrics.length
  );
  const avgAfter = Math.round(
    normalizedMetrics.reduce((acc, m) => acc + m.score_after, 0) / normalizedMetrics.length
  );
  const overallBefore = clampScore(raw.overall_score_before, avgBefore);
  const overallAfter = clampScore(raw.overall_score_after, avgAfter);
  const overallChange = typeof raw.overall_change_percent === "number" && Number.isFinite(raw.overall_change_percent) ? Math.round(raw.overall_change_percent) : Math.round(overallAfter - overallBefore);
  const qualityWarning = typeof raw.quality_warning === "string" && raw.quality_warning.trim().length > 0 ? raw.quality_warning.trim() : null;
  return {
    metrics: normalizedMetrics,
    overall_score_before: overallBefore,
    overall_score_after: overallAfter,
    overall_change_percent: overallChange,
    summary_fa: typeof raw.summary_fa === "string" && raw.summary_fa.trim() ? raw.summary_fa.trim() : "\u0645\u0642\u0627\u06CC\u0633\u0647 \u067E\u0648\u0633\u062A \u0634\u0645\u0627 \u0628\u0627 \u0631\u0648\u062A\u06CC\u0646 \u0641\u0639\u0644\u06CC \u0627\u0646\u062C\u0627\u0645 \u0634\u062F. \u0627\u062F\u0627\u0645\u0647 \u0645\u0631\u0627\u0642\u0628\u062A \u0645\u0644\u0627\u06CC\u0645 \u0648 \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0631\u0648\u0632\u0627\u0646\u0647 \u062A\u0648\u0635\u06CC\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.",
    routine_suggestion_fa: typeof raw.routine_suggestion_fa === "string" && raw.routine_suggestion_fa.trim() ? raw.routine_suggestion_fa.trim() : "",
    quality_warning: qualityWarning,
    is_approximate: Boolean(qualityWarning || raw.is_approximate),
    unsuitable_reason: typeof raw.unsuitable_reason === "string" && raw.unsuitable_reason.trim() ? raw.unsuitable_reason.trim() : null
  };
}

// server/services/ai.ts
var GEMINI_MODEL_PRIMARY = "gemini-4-hydrogen";
var GEMINI_MODEL_LITE = "gemini-3.5-flash-lite";
var OPENAI_BASE_URL = "https://api.openai.com/v1";
var cachedOpenAiVisionModel = null;
var cachedOpenAiTextModel = null;
function getOpenAiApiKey() {
  const key = (process.env.OPENAI_API_KEY || process.env.GPT_API_KEY || "").trim();
  if (!key || key === "MY_OPENAI_API_KEY" || key === "MY_GPT_API_KEY") return null;
  return key;
}
function getGeminiApiKey() {
  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (!key || key === "MY_GEMINI_API_KEY") return null;
  return key;
}
function resolveProvider() {
  const forced = (process.env.AI_PROVIDER || "").trim().toLowerCase();
  const openAiKey = getOpenAiApiKey();
  const geminiKey = getGeminiApiKey();
  if (forced === "gemini" && geminiKey) return "gemini";
  if ((forced === "openai" || forced === "gpt") && openAiKey) return "openai";
  if (openAiKey) return "openai";
  if (geminiKey) return "gemini";
  throw new Error(
    "\u06A9\u0644\u06CC\u062F API \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u06A9\u0644\u06CC\u062F OPENAI_API_KEY (\u06CC\u0627 GPT_API_KEY) \u0631\u0627 \u062F\u0631 \u0628\u062E\u0634 Settings > Secrets \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646\u06CC\u062F."
  );
}
function getGeminiClient() {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      "\u06A9\u0644\u06CC\u062F API \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B OPENAI_API_KEY \u06CC\u0627 GEMINI_API_KEY \u0631\u0627 \u062F\u0631 Settings > Secrets \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646\u06CC\u062F."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
function isQuotaOrRateLimitError(error) {
  const raw = error instanceof Error ? error.message : String(error || "");
  const lower = raw.toLowerCase();
  return lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota") || lower.includes("billing") || lower.includes("insufficient_quota") || lower.includes("rate limit");
}
function isRetryableGeminiError(error) {
  const raw = error instanceof Error ? error.message : String(error || "");
  const lower = raw.toLowerCase();
  return isQuotaOrRateLimitError(error) || lower.includes("503") || lower.includes("unavailable") || lower.includes("overloaded") || lower.includes("404") || lower.includes("not_found") || lower.includes("not found");
}
async function callGeminiGenerateContent(params) {
  const client = getGeminiClient();
  const primaryThinking = params.preferredThinkingLevel ?? ThinkingLevel.LOW;
  const attempts = [
    { model: GEMINI_MODEL_PRIMARY, thinkingLevel: primaryThinking, delayMs: 0 },
    { model: GEMINI_MODEL_LITE, thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 250 },
    { model: GEMINI_MODEL_LITE, thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 800 }
  ];
  let lastError = null;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      const config = {
        systemInstruction: params.systemInstruction,
        thinkingConfig: { thinkingLevel: attempt.thinkingLevel }
      };
      if (params.responseMimeType) {
        config.responseMimeType = params.responseMimeType;
      }
      if (params.responseSchema) {
        config.responseSchema = params.responseSchema;
      }
      const response = await client.models.generateContent({
        model: attempt.model,
        contents: params.contents,
        config
      });
      return { text: response.text ?? "", modelUsed: attempt.model };
    } catch (err) {
      lastError = err;
      if (!isRetryableGeminiError(err)) {
        throw err;
      }
    }
  }
  throw lastError || new Error("Gemini request failed");
}
function formatAiError(provider, error) {
  const raw = error instanceof Error ? error.message : String(error || "AI request failed");
  const lower = raw.toLowerCase();
  if (lower.includes("401") || lower.includes("403") || lower.includes("incorrect api key") || lower.includes("invalid api key") || lower.includes("invalid_api_key") || lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("api key not valid") || lower.includes("unauthorized")) {
    return new Error(
      provider === "openai" ? "\u06A9\u0644\u06CC\u062F OPENAI_API_KEY / GPT_API_KEY \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A \u06CC\u0627 \u062F\u0633\u062A\u0631\u0633\u06CC \u0646\u062F\u0627\u0631\u062F. \u0644\u0637\u0641\u0627\u064B \u06A9\u0644\u06CC\u062F \u0631\u0627 \u062F\u0631 \u0628\u062E\u0634 Settings > Secrets \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646\u06CC\u062F." : "\u06A9\u0644\u06CC\u062F GEMINI_API_KEY \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A \u06CC\u0627 \u062F\u0633\u062A\u0631\u0633\u06CC \u0646\u062F\u0627\u0631\u062F. \u0644\u0637\u0641\u0627\u064B \u06A9\u0644\u06CC\u062F \u0631\u0627 \u062F\u0631 \u0628\u062E\u0634 Settings > Secrets \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646\u06CC\u062F."
    );
  }
  if (isQuotaOrRateLimitError(error)) {
    return new Error(
      provider === "openai" ? "\u0633\u0647\u0645\u06CC\u0647 \u06CC\u0627 \u0627\u0639\u062A\u0628\u0627\u0631 \u062D\u0633\u0627\u0628 OpenAI (GPT) \u06A9\u0627\u0641\u06CC \u0646\u06CC\u0633\u062A \u06CC\u0627 \u0628\u0647 \u0633\u0642\u0641 \u062F\u0631\u062E\u0648\u0627\u0633\u062A \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A." : "\u0633\u0647\u0645\u06CC\u0647 \u0641\u0639\u0644\u06CC API \u0631\u0627\u06CC\u06AF\u0627\u0646 \u062C\u0645\u06CC\u0646\u06CC \u0628\u0647 \u0633\u0642\u0641 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0686\u0646\u062F \u0644\u062D\u0638\u0647 \u0628\u0639\u062F \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F."
    );
  }
  return error instanceof Error ? error : new Error(raw);
}
function parseJsonObject(rawText) {
  const trimmed = rawText.trim();
  const withoutFences = trimmed.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();
  return JSON.parse(withoutFences);
}
async function discoverOpenAiModel(apiKey, needsVision) {
  try {
    const res = await fetch(`${OPENAI_BASE_URL}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const ids = (data.data || []).map((m) => String(m.id || "")).filter(Boolean);
    if (ids.length === 0) return null;
    const preferredOrder = [
      "gpt-4o-mini",
      "gpt-4.1-mini",
      "gpt-4o",
      "gpt-4.1",
      "gpt-4-turbo"
    ];
    for (const candidate of preferredOrder) {
      if (ids.includes(candidate)) {
        if (needsVision) cachedOpenAiVisionModel = candidate;
        else cachedOpenAiTextModel = candidate;
        return candidate;
      }
    }
    const fallback = ids.find((id) => id.startsWith("gpt-4") && !id.includes("audio") && !id.includes("realtime"));
    if (fallback) {
      if (needsVision) cachedOpenAiVisionModel = fallback;
      else cachedOpenAiTextModel = fallback;
      return fallback;
    }
    return null;
  } catch {
    return null;
  }
}
async function callOpenAiChat(params) {
  const apiKey = getOpenAiApiKey();
  if (!apiKey) {
    throw new Error("\u06A9\u0644\u06CC\u062F OPENAI_API_KEY \u06CC\u0627 GPT_API_KEY \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.");
  }
  const needsVision = Boolean(params.needsVision);
  const envOverride = needsVision ? (process.env.OPENAI_VISION_MODEL || process.env.OPENAI_MODEL || process.env.GPT_MODEL || "").trim() : (process.env.OPENAI_MODEL || process.env.GPT_MODEL || "").trim();
  const initialCandidates = needsVision ? [envOverride, cachedOpenAiVisionModel, "gpt-4o-mini", "gpt-4.1-mini", "gpt-4o", "gpt-4.1"] : [envOverride, cachedOpenAiTextModel, "gpt-4o-mini", "gpt-4.1-mini", "gpt-4o", "gpt-4.1"];
  const candidates = Array.from(new Set(initialCandidates.filter((m) => Boolean(m))));
  const sendWithModel = async (model) => {
    const body = {
      model,
      messages: [
        { role: "system", content: params.systemInstruction },
        { role: "user", content: params.userContent }
      ],
      temperature: 0.25
    };
    if (params.expectJson) {
      body.response_format = { type: "json_object" };
    }
    const res = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      const err = new Error(`OpenAI API (${res.status}): ${errText || res.statusText}`);
      err.status = res.status;
      throw err;
    }
    const json = await res.json();
    const content = json.choices?.[0]?.message?.content ?? "";
    return { text: content, modelUsed: json.model || model };
  };
  let lastError = null;
  for (const model of candidates) {
    try {
      const result = await sendWithModel(model);
      if (needsVision) cachedOpenAiVisionModel = model;
      else cachedOpenAiTextModel = model;
      return result;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      const status = err?.status;
      const isModelIssue = status === 404 || msg.includes("model_not_found") || msg.includes("does not exist") || msg.includes("not found");
      if (!isModelIssue) {
        throw err;
      }
    }
  }
  const discovered = await discoverOpenAiModel(apiKey, needsVision);
  if (discovered && !candidates.includes(discovered)) {
    return await sendWithModel(discovered);
  }
  throw lastError || new Error("\u067E\u0627\u0633\u062E\u06CC \u0627\u0632 \u0633\u0631\u0648\u06CC\u0633 OpenAI GPT \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
}
async function logAiUsage(userId, taskType, model, estimatedTokens, status, latencyMs) {
  try {
    await db.insert(aiUsageLogs).values({
      userId,
      taskType,
      model,
      estimatedTokens,
      status,
      latencyMs
    });
  } catch (err) {
    console.error("AI usage log error:", err);
  }
}
async function analyzeFacialImagesWithGemini(userId, images, userNotes) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction = "You are Beauty\u2019T High-Precision Cosmetic Vision AI for skincare, scalp, and hair assessment. Perform careful, zone-by-zone visual inspection across facial regions and any visible hairline/scalp/hair strands, producing honest, concrete, non-diagnostic cosmetic insights in natural English and fluent Persian (Farsi).";
  const promptText = `Perform a high-precision multimodal cosmetic visual analysis of these photography angles (${images.map((i) => i.angle).join(", ")}).
${userNotes ? `User context & notes: ${userNotes}
` : ""}
Inspect systematically across visible regions:
- Forehead & T-Zone: visible sebum/shine distribution, pore visibility, fine dehydration texture
- Cheeks & Perioral area: tone uniformity, visible redness/flushing, dry patches or flakiness
- Chin & Jawline: visible blemishes, clogged appearance, or post-blemish hyperpigmentation marks
- Hairline, Scalp & Hair Strands (if visible): scalp shine/buildup, dryness/flaking, root density appearance, strand frizz/dryness

STRICT RULES:
1. Never diagnose diseases (never mention acne vulgaris diagnosis, rosacea diagnosis, skin cancer, eczema, alopecia areata, melasma diagnosis, or fungal infection).
2. Never claim a photograph clinically measures internal hydration, sebum rate, barrier thickness, or exact pore diameter. Always distinguish cosmetic visual cues from medical diagnostics.
3. Evaluate image quality (lighting, sharpness, framing) realistically and list concrete warnings if backlight, blur, makeup, or low light limits accuracy.
4. Provide 4 to 6 specific, distinct zone-level observations (only report what is actually supported by the image + user notes).
5. For inferredSkinType choose strictly one of: dry, oily, combination, normal, sensitive.
6. For inferredSensitivity choose strictly one of: low, moderate, high.
7. For suggestedConcerns pick only clearly supported keys from: acne, dark_spots, post_acne_marks, redness, uneven_tone, pores, texture, dryness, hair_thinning, scalp_oiliness, scalp_dryness, hair_damage.
8. Write deepSummaryEn and deepSummaryFa as a crisp 3-sentence cosmetic visual synthesis covering skin balance, priority visual needs, and scalp/hair notes if visible.

Return valid JSON strictly matching this shape:
{
  "imageQuality": { "lighting": string, "sharpness": string, "framing": string, "warningsEn": string[], "warningsFa": string[] },
  "observations": [{ "zone": string, "feature": string, "confidence": "high" | "medium" | "low", "noteEn": string, "noteFa": string }],
  "inferredSkinType": "dry" | "oily" | "combination" | "normal" | "sensitive",
  "inferredSensitivity": "low" | "moderate" | "high",
  "suggestedConcerns": string[],
  "deepSummaryEn": string,
  "deepSummaryFa": string,
  "limitationsEn": string,
  "limitationsFa": string
}`;
  try {
    if (provider === "openai") {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        needsVision: true,
        expectJson: true,
        userContent: [
          ...images.map((img) => ({
            type: "image_url",
            image_url: {
              url: `data:${img.mimeType};base64,${img.base64Data}`,
              detail: "high"
            }
          })),
          { type: "text", text: promptText }
        ]
      });
      const parsed2 = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, "vision_scan", openAiRes.modelUsed, 1250, "success", Date.now() - start);
      return parsed2;
    }
    const parts = [
      ...images.map((img) => ({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data
        }
      })),
      { text: promptText }
    ];
    const geminiRes = await callGeminiGenerateContent({
      contents: { parts },
      systemInstruction,
      preferredThinkingLevel: ThinkingLevel.MEDIUM,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          imageQuality: {
            type: Type.OBJECT,
            properties: {
              lighting: { type: Type.STRING },
              sharpness: { type: Type.STRING },
              framing: { type: Type.STRING },
              warningsEn: { type: Type.ARRAY, items: { type: Type.STRING } },
              warningsFa: { type: Type.ARRAY, items: { type: Type.STRING } }
            }
          },
          observations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                zone: { type: Type.STRING },
                feature: { type: Type.STRING },
                confidence: { type: Type.STRING },
                noteEn: { type: Type.STRING },
                noteFa: { type: Type.STRING }
              }
            }
          },
          inferredSkinType: { type: Type.STRING },
          inferredSensitivity: { type: Type.STRING },
          suggestedConcerns: { type: Type.ARRAY, items: { type: Type.STRING } },
          deepSummaryEn: { type: Type.STRING },
          deepSummaryFa: { type: Type.STRING },
          limitationsEn: { type: Type.STRING },
          limitationsFa: { type: Type.STRING }
        }
      }
    });
    const parsed = parseJsonObject(geminiRes.text || "{}");
    await logAiUsage(userId, "vision_scan", geminiRes.modelUsed, 1250, "success", Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, "vision_scan", provider, 0, "error", Date.now() - start);
    throw formatAiError(provider, error);
  }
}
async function synthesizeRoutineExplanations(userId, profile, selectedProducts, visualSummary) {
  const start = Date.now();
  const provider = resolveProvider();
  const productContext = selectedProducts.map((p) => ({
    sku: p.sku,
    nameEn: p.nameEn,
    nameFa: p.nameFa,
    category: p.category,
    actives: p.activeIngredients,
    intendedConcerns: p.intendedConcerns
  }));
  const systemInstruction = "You are Beauty\u2019T Analytical AI. Write personalized, scientifically grounded cosmetic explanations in natural English and natural Persian (Farsi).";
  const promptText = `User skin & hair profile + questionnaire notes: ${JSON.stringify(profile)}
Visual observations context: ${visualSummary || "Questionnaire-only assessment"}
Pre-validated safe products from Beauty\u2019T database: ${JSON.stringify(productContext)}

Perform deep holistic reasoning combining the user's photos, questionnaire answers, current products/reactions, and safety constraints. Generate a calm, trustworthy bilingual summary (English + natural Persian) and per-product "whySelected" explanation strictly referencing ONLY these exact products and their documented active ingredients. Never invent studies, percentages, or medical diagnoses.
Return valid JSON matching:
{
  "summaryEn": string,
  "summaryFa": string,
  "safetyNotesEn": string,
  "safetyNotesFa": string,
  "productExplanations": [{ "sku": string, "whySelectedEn": string, "whySelectedFa": string }]
}`;
  try {
    if (provider === "openai") {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true
      });
      const parsed2 = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, "consultation", openAiRes.modelUsed, 920, "success", Date.now() - start);
      return parsed2;
    }
    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summaryEn: { type: Type.STRING },
          summaryFa: { type: Type.STRING },
          safetyNotesEn: { type: Type.STRING },
          safetyNotesFa: { type: Type.STRING },
          productExplanations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sku: { type: Type.STRING },
                whySelectedEn: { type: Type.STRING },
                whySelectedFa: { type: Type.STRING }
              }
            }
          }
        }
      }
    });
    const parsed = parseJsonObject(geminiRes.text || "{}");
    await logAiUsage(userId, "consultation", geminiRes.modelUsed, 920, "success", Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, "consultation", provider, 0, "error", Date.now() - start);
    throw formatAiError(provider, error);
  }
}
async function synthesizeHomeInsightsWithGemini(userId, context) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction = "You are Beauty\u2019T Deep Analytical Engine connecting Home insights to user photos, questionnaire, active routine, and full skin+hair catalog.";
  const promptText = `Analyze this user's complete skin, hair, and routine profile to identify real care gaps and pick the 4 best matching products from the Beauty\u2019T catalog (skin + hair care).
Profile: ${context.profileSummary}
Latest visual scan observations: ${context.visualObservationsSummary}
Active routine steps: ${context.activeRoutineSummary}
Recent tolerance/journey entries: ${context.journeySummary}
Pre-filtered safe available catalog (skin & hair): ${JSON.stringify(context.availableCatalog)}

Instructions:
1. Identify 3-4 real cosmetic/routine gaps (or hair/scalp needs if indicated or missing). Each gap needs id, titleEn, titleFa, detailEn, detailFa, targetCategory, and icon ('sun' | 'droplet' | 'shield' | 'alert').
2. Select up to 4 productIds strictly from the provided catalog IDs (exclude items already in active routine unless a distinct hair-care category helps them) and write specific reasonEn + reasonFa explaining WHY each product fits this user's skin/hair state.
3. Provide a 1-sentence personalized headlineEn & headlineFa summarizing what the AI understands about their skin & hair right now.
Return valid JSON strictly matching:
{
  "headlineEn": string,
  "headlineFa": string,
  "gaps": [{ "id": string, "titleEn": string, "titleFa": string, "detailEn": string, "detailFa": string, "targetCategory": string, "icon": "sun" | "droplet" | "shield" | "alert" }],
  "recommendations": [{ "productId": number, "reasonEn": string, "reasonFa": string }]
}`;
  try {
    if (provider === "openai") {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true
      });
      const parsed2 = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, "home_insights", openAiRes.modelUsed, 850, "success", Date.now() - start);
      return parsed2;
    }
    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headlineEn: { type: Type.STRING },
          headlineFa: { type: Type.STRING },
          gaps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                titleEn: { type: Type.STRING },
                titleFa: { type: Type.STRING },
                detailEn: { type: Type.STRING },
                detailFa: { type: Type.STRING },
                targetCategory: { type: Type.STRING },
                icon: { type: Type.STRING }
              }
            }
          },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                productId: { type: Type.INTEGER },
                reasonEn: { type: Type.STRING },
                reasonFa: { type: Type.STRING }
              }
            }
          }
        }
      }
    });
    const parsed = parseJsonObject(geminiRes.text || "{}");
    await logAiUsage(userId, "home_insights", geminiRes.modelUsed, 850, "success", Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, "home_insights", provider, 0, "error", Date.now() - start);
    throw formatAiError(provider, error);
  }
}
async function evaluateProductFitWithGemini(userId, product, userContextSummary, safetyBaseline) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction = "You are Beauty\u2019T Analytical AI Product Matcher. Never diagnose medical conditions. Respect deterministic safety boundaries.";
  const promptText = `Evaluate how well this Beauty\u2019T product fits the user's complete skin/hair profile, visual observations, and active routine.
Product: ${JSON.stringify({
    nameEn: product.nameEn,
    nameFa: product.nameFa,
    category: product.category,
    actives: product.activeIngredients,
    skinSuitability: product.skinSuitability,
    intendedConcerns: product.intendedConcerns,
    warningsEn: product.warningsEn
  })}
User profile & visual & routine context: ${userContextSummary}
Deterministic safety check result: ${JSON.stringify(safetyBaseline)}

Write concise, honest, actionable cosmetic guidance in English and Persian explaining:
- Match summary (how it fits their skin type, visual cues, or hair/scalp goals)
- Routine pairing tip (when to use AM/PM/weekly alongside their current products, or why to avoid/space out).
Return valid JSON matching:
{ "verdictEn": string, "verdictFa": string, "pairingTipEn": string, "pairingTipFa": string }`;
  try {
    if (provider === "openai") {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true
      });
      const parsed2 = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, "product_fit", openAiRes.modelUsed, 420, "success", Date.now() - start);
      return parsed2;
    }
    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          verdictEn: { type: Type.STRING },
          verdictFa: { type: Type.STRING },
          pairingTipEn: { type: Type.STRING },
          pairingTipFa: { type: Type.STRING }
        }
      }
    });
    const parsed = parseJsonObject(geminiRes.text || "{}");
    await logAiUsage(userId, "product_fit", geminiRes.modelUsed, 420, "success", Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, "product_fit", provider, 0, "error", Date.now() - start);
    throw formatAiError(provider, error);
  }
}
async function evaluateJourneyCheckInWithGemini(userId, entry, userContextSummary) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction = "You are Beauty\u2019T Journey Analyst. Encourage safe pacing, barrier comfort, and consistent daylight observation.";
  const promptText = `User Skin & Hair Journey check-in: ${JSON.stringify(entry)}
User complete profile + active routine + prior scan context: ${userContextSummary}
Provide a supportive, realistic bilingual AI observation reflecting their tolerance score, adherence, lighting consistency, and active products.
Return valid JSON matching: { "aiObservationEn": string, "aiObservationFa": string }`;
  try {
    if (provider === "openai") {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true
      });
      const parsed2 = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, "journey_reflection", openAiRes.modelUsed, 380, "success", Date.now() - start);
      return parsed2;
    }
    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          aiObservationEn: { type: Type.STRING },
          aiObservationFa: { type: Type.STRING }
        }
      }
    });
    const parsed = parseJsonObject(geminiRes.text || "{}");
    await logAiUsage(userId, "journey_reflection", geminiRes.modelUsed, 380, "success", Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, "journey_reflection", provider, 0, "error", Date.now() - start);
    throw formatAiError(provider, error);
  }
}
async function chatWithBeautyConsultant(userId, message, language, contextSummary, history = []) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction = `You are Beauty\u2019T AI, an expert cosmetic skincare, scalp, and haircare consultant grounded in the user's real Beauty\u2019T profile, latest visual scan observations, active routine steps, journey tolerance logs, and verified catalog formulas.
Always reply in clear, natural, well-structured ${language === "fa" ? "Persian (Farsi)" : "English"}.
Accuracy rules:
1. Tailor every answer directly to the user's skin type, sensitivity, pregnancy/breastfeeding flags, allergies, hair/scalp needs, and current active routine.
2. When recommending layering, timing, or spacing, cite exact active ingredients and check for conflicts (e.g., retinoids vs AHA/BHA/benzoyl peroxide/high-dose vitamin C).
3. Only recommend Beauty\u2019T products present in the catalog context; cite their exact names and key benefits/prices when relevant.
4. Never diagnose dermatological diseases or claim clinical diagnostic measurements.
5. If severe burning, swelling, blistering, or worsening rash is reported, advise stopping active products immediately and consulting a licensed dermatologist.`;
  const recentHistory = history.filter((h) => h && typeof h.text === "string" && h.text.trim().length > 0).slice(-10);
  const contextMessage = `Complete user & Beauty\u2019T catalog context:
${contextSummary}

Preferred reply language: ${language === "fa" ? "Persian (Farsi)" : "English"}`;
  try {
    if (provider === "openai") {
      const apiKey = getOpenAiApiKey();
      if (!apiKey) {
        throw new Error("\u06A9\u0644\u06CC\u062F OPENAI_API_KEY \u06CC\u0627 GPT_API_KEY \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.");
      }
      const openAiMessages = [
        { role: "system", content: `${systemInstruction}

${contextMessage}` },
        ...recentHistory.map((h) => ({
          role: h.role === "ai" ? "assistant" : "user",
          content: h.text.slice(0, 1500)
        })),
        { role: "user", content: message }
      ];
      const model = (process.env.OPENAI_MODEL || process.env.GPT_MODEL || "").trim() || cachedOpenAiTextModel || "gpt-4o-mini";
      const resp = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          messages: openAiMessages,
          temperature: 0.25
        })
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => "");
        throw new Error(`OpenAI API (${resp.status}): ${errText || resp.statusText}`);
      }
      const json = await resp.json();
      const replyText = json.choices?.[0]?.message?.content ?? "";
      cachedOpenAiTextModel = json.model || model;
      await logAiUsage(userId, "consultation", cachedOpenAiTextModel, 760, "success", Date.now() - start);
      return replyText;
    }
    const geminiContents = [
      { role: "user", parts: [{ text: contextMessage }] },
      {
        role: "model",
        parts: [
          {
            text: language === "fa" ? "\u067E\u0631\u0648\u0641\u0627\u06CC\u0644 \u067E\u0648\u0633\u062A \u0648 \u0645\u0648\u060C \u0646\u062A\u0627\u06CC\u062C \u0627\u0633\u06A9\u0646 \u062A\u0635\u0648\u06CC\u0631\u06CC\u060C \u0631\u0648\u062A\u06CC\u0646 \u0641\u0639\u0627\u0644 \u0648 \u0641\u0647\u0631\u0633\u062A \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u062A\u0627\u06CC\u06CC\u062F\u0634\u062F\u0647 \u0634\u0645\u0627 \u0631\u0627 \u062F\u0642\u06CC\u0642 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0631\u062F\u0645. \u0633\u0648\u0627\u0644 \u062E\u0648\u062F \u0631\u0627 \u0628\u067E\u0631\u0633\u06CC\u062F." : "I have reviewed your skin & hair profile, visual scan observations, active routine, and verified Beauty\u2019T catalog. Ready to help."
          }
        ]
      },
      ...recentHistory.map((h) => ({
        role: h.role === "ai" ? "model" : "user",
        parts: [{ text: h.text.slice(0, 1500) }]
      })),
      { role: "user", parts: [{ text: message }] }
    ];
    const geminiRes = await callGeminiGenerateContent({
      contents: geminiContents,
      systemInstruction,
      preferredThinkingLevel: ThinkingLevel.LOW
    });
    const reply = geminiRes.text ?? "";
    await logAiUsage(userId, "consultation", geminiRes.modelUsed, 760, "success", Date.now() - start);
    return reply;
  } catch (error) {
    await logAiUsage(userId, "consultation", provider, 0, "error", Date.now() - start);
    throw formatAiError(provider, error);
  }
}
async function analyzeIngredientLabelWithGemini(userId, input, currentRoutineActives, knownIngredientsDb) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction = "You are Beauty\u2019T AI Ingredient Scanner. Extract INCI ingredients transparently, warn that OCR must be verified by the user, and cross-check compatibility with known evidence.";
  const promptText = `${input.manualIngredientsText ? `User-provided / corrected ingredient list: ${input.manualIngredientsText}
` : "Extract the INCI ingredient list from the product label image."}
Current user routine active ingredients: ${currentRoutineActives.join(", ") || "None specified"}
Beauty\u2019T Scientific Knowledge Base references: ${JSON.stringify(knownIngredientsDb)}
Return extracted ingredients (so user can verify/correct OCR), key active functions, compatibility check with the user's current routine, and precautions in both English and Persian.
Return valid JSON strictly matching:
{
  "extractedIngredients": string[],
  "ocrConfidenceNoteEn": string,
  "ocrConfidenceNoteFa": string,
  "compatibilityStatus": "compatible" | "caution" | "conflict",
  "analysisEn": string,
  "analysisFa": string,
  "precautionsEn": string,
  "precautionsFa": string
}`;
  try {
    if (provider === "openai") {
      const hasImage = Boolean(input.base64Data && input.mimeType);
      const userContent = hasImage ? [
        {
          type: "image_url",
          image_url: {
            url: `data:${input.mimeType};base64,${input.base64Data}`,
            detail: "high"
          }
        },
        { type: "text", text: promptText }
      ] : promptText;
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent,
        needsVision: hasImage,
        expectJson: true
      });
      const parsed2 = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, "ingredient_ocr", openAiRes.modelUsed, 680, "success", Date.now() - start);
      return parsed2;
    }
    const parts = [];
    if (input.base64Data && input.mimeType) {
      parts.push({
        inlineData: { mimeType: input.mimeType, data: input.base64Data }
      });
    }
    parts.push({ text: promptText });
    const geminiRes = await callGeminiGenerateContent({
      contents: { parts },
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          extractedIngredients: { type: Type.ARRAY, items: { type: Type.STRING } },
          ocrConfidenceNoteEn: { type: Type.STRING },
          ocrConfidenceNoteFa: { type: Type.STRING },
          compatibilityStatus: { type: Type.STRING },
          analysisEn: { type: Type.STRING },
          analysisFa: { type: Type.STRING },
          precautionsEn: { type: Type.STRING },
          precautionsFa: { type: Type.STRING }
        }
      }
    });
    const parsed = parseJsonObject(geminiRes.text || "{}");
    await logAiUsage(userId, "ingredient_ocr", geminiRes.modelUsed, 680, "success", Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, "ingredient_ocr", provider, 0, "error", Date.now() - start);
    throw formatAiError(provider, error);
  }
}
async function evaluateFollowUpWithGemini(userId, feedback, activeProductsSummary) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction = "You are Beauty\u2019T AI Safety Follow-Up Consultant. Prioritize barrier recovery and user safety over routine complexity.";
  const promptText = `User follow-up check-in: ${JSON.stringify(feedback)}
Active routine products: ${activeProductsSummary}
Evaluate product tolerance safely. If irritation is reported, advise pausing the suspected active product immediately, simplifying to gentle cleanser + ceramide moisturizer + sunscreen, and consulting a dermatologist if symptoms are severe or persistent. Never recommend doubling doses or adding unnecessary actives.
Return valid JSON matching:
{
  "riskLevel": "low" | "moderate" | "high",
  "actionRecommendation": string,
  "guidanceEn": string,
  "guidanceFa": string,
  "shouldPauseActives": boolean
}`;
  try {
    if (provider === "openai") {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true
      });
      const parsed2 = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, "follow_up", openAiRes.modelUsed, 450, "success", Date.now() - start);
      return parsed2;
    }
    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          riskLevel: { type: Type.STRING },
          actionRecommendation: { type: Type.STRING },
          guidanceEn: { type: Type.STRING },
          guidanceFa: { type: Type.STRING },
          shouldPauseActives: { type: Type.BOOLEAN }
        }
      }
    });
    const parsed = parseJsonObject(geminiRes.text || "{}");
    await logAiUsage(userId, "follow_up", geminiRes.modelUsed, 450, "success", Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, "follow_up", provider, 0, "error", Date.now() - start);
    throw formatAiError(provider, error);
  }
}
async function compareProductsWithAi(userId, productA, productB, userContextSummary) {
  const start = Date.now();
  const provider = resolveProvider();
  const systemInstruction = "You are Beauty\u2019T Clinical Formulation & Personalization Analyst AI. Read both products\u2019 complete descriptions, ingredients, usage instructions, and safety notes carefully, extract a sharp practical essence for each product, evaluate both against the shopper\u2019s skin and hair profile, and announce a clear final verdict in fluent Persian (Farsi) and English. Never invent facts outside the supplied data and never make medical diagnoses.";
  const promptText = `Compare Product A and Product B using their FULL descriptions, ingredients, usage, and the shopper's complete skin & hair profile.
Product A (Full Specs & Description): ${JSON.stringify(productA)}
Product B (Full Specs & Description): ${JSON.stringify(productB)}
${userContextSummary ? `Shopper Skin & Hair Profile Context:
${userContextSummary}
` : "Shopper Context: Guest shopper (no personal profile saved yet \u2014 compare objectively across skin/hair types)"}

Provide a deeply helpful bilingual comparison strictly following this structure:
1. summaryAFa & summaryAEn: Read Product A's longDesc, shortDesc, actives, and applicationMethod and extract a crisp 1-2 sentence useful takeaway telling the shopper what Product A actually does and how it feels/works.
2. summaryBFa & summaryBEn: Same crisp 1-2 sentence useful takeaway extracted from Product B's description.
3. abstractFa & abstractEn: A concise 1-2 sentence executive comparison abstract summarizing the key trade-off between Product A and Product B.
4. comparisonPoints: 4 structured rows comparing:
   - Key Actives & Description Highlights
   - Suitability for User's Skin & Hair Profile
   - Safety, Sensitivity & Contraindications
   - Routine Role, Usage & Value for Price (Toman)
   Each point has aspectFa, aspectEn, productAFa, productAEn, productBFa, productBEn, and winner ('A' | 'B' | 'tie').
5. detailedAnalysisFa & detailedAnalysisEn: 2-3 rich sentences synthesizing their descriptions, ingredients, whether they overlap or complement each other, and exact fit for the user's skin & hair concerns.
6. conclusionFa & conclusionEn: Explicit final verdict addressing the user's skin type, sensitivity, and hair/scalp concerns directly (if logged in) and announcing clearly which option suits them best and why.
7. recommendationFa & recommendationEn & recommendedSide ('A' | 'B' | 'both'): Direct, decisive final pick naming the winning product (or complementary combo).

Return valid JSON strictly matching:
{
  "summaryAFa": string,
  "summaryAEn": string,
  "summaryBFa": string,
  "summaryBEn": string,
  "abstractFa": string,
  "abstractEn": string,
  "comparisonPoints": [
    {
      "aspectFa": string,
      "aspectEn": string,
      "productAFa": string,
      "productAEn": string,
      "productBFa": string,
      "productBEn": string,
      "winner": "A" | "B" | "tie"
    }
  ],
  "detailedAnalysisFa": string,
  "detailedAnalysisEn": string,
  "conclusionFa": string,
  "conclusionEn": string,
  "recommendationFa": string,
  "recommendationEn": string,
  "recommendedSide": "A" | "B" | "both"
}`;
  try {
    if (provider === "openai") {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        userContent: promptText,
        expectJson: true
      });
      const parsed2 = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, "product_compare", openAiRes.modelUsed, 980, "success", Date.now() - start);
      return parsed2;
    }
    const geminiRes = await callGeminiGenerateContent({
      contents: promptText,
      systemInstruction,
      preferredThinkingLevel: ThinkingLevel.MEDIUM,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summaryAFa: { type: Type.STRING },
          summaryAEn: { type: Type.STRING },
          summaryBFa: { type: Type.STRING },
          summaryBEn: { type: Type.STRING },
          abstractFa: { type: Type.STRING },
          abstractEn: { type: Type.STRING },
          comparisonPoints: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                aspectFa: { type: Type.STRING },
                aspectEn: { type: Type.STRING },
                productAFa: { type: Type.STRING },
                productAEn: { type: Type.STRING },
                productBFa: { type: Type.STRING },
                productBEn: { type: Type.STRING },
                winner: { type: Type.STRING }
              }
            }
          },
          detailedAnalysisFa: { type: Type.STRING },
          detailedAnalysisEn: { type: Type.STRING },
          conclusionFa: { type: Type.STRING },
          conclusionEn: { type: Type.STRING },
          recommendationFa: { type: Type.STRING },
          recommendationEn: { type: Type.STRING },
          recommendedSide: { type: Type.STRING }
        }
      }
    });
    const parsed = parseJsonObject(geminiRes.text || "{}");
    await logAiUsage(userId, "product_compare", geminiRes.modelUsed, 980, "success", Date.now() - start);
    return parsed;
  } catch (error) {
    await logAiUsage(userId, "product_compare", provider, 0, "error", Date.now() - start);
    throw formatAiError(provider, error);
  }
}
async function testAiProviderConnection() {
  const started = Date.now();
  const openAiKey = getOpenAiApiKey();
  const geminiKey = getGeminiApiKey();
  if (!openAiKey && !geminiKey) {
    return {
      configured: false,
      ok: false,
      latencyMs: Date.now() - started,
      error: "\u0647\u06CC\u0686 \u06A9\u0644\u06CC\u062F \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC (GEMINI_API_KEY \u06CC\u0627 OPENAI_API_KEY) \u062F\u0631 Secrets \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A."
    };
  }
  let provider;
  try {
    provider = resolveProvider();
  } catch (err) {
    return {
      configured: false,
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : "AI provider not configured"
    };
  }
  try {
    if (provider === "openai" && openAiKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8e3);
      const res = await fetch(`${OPENAI_BASE_URL}/models`, {
        headers: { Authorization: `Bearer ${openAiKey}` },
        signal: controller.signal
      }).finally(() => clearTimeout(timer));
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return {
          configured: true,
          ok: false,
          provider: "openai",
          latencyMs: Date.now() - started,
          error: `OpenAI HTTP ${res.status}: ${errText.slice(0, 120) || res.statusText}`
        };
      }
      const discovered = await discoverOpenAiModel(openAiKey, false);
      return {
        configured: true,
        ok: true,
        provider: "openai",
        model: discovered || cachedOpenAiTextModel || "gpt-4o-mini",
        latencyMs: Date.now() - started
      };
    }
    const geminiRes = await callGeminiGenerateContent({
      contents: "Reply strictly with: OK",
      systemInstruction: "Health check probe. Reply with OK.",
      preferredThinkingLevel: ThinkingLevel.MINIMAL
    });
    return {
      configured: true,
      ok: Boolean(geminiRes.text),
      provider: "gemini",
      model: geminiRes.modelUsed,
      latencyMs: Date.now() - started
    };
  } catch (error) {
    const formatted = formatAiError(provider, error);
    return {
      configured: true,
      ok: false,
      provider,
      latencyMs: Date.now() - started,
      error: formatted.message
    };
  }
}
async function analyzeSkinProgressWithAi(userId, params) {
  const start = Date.now();
  const provider = resolveProvider();
  const isBaseline = !params.firstImage && !params.previousImage;
  const systemInstruction = `You are Cafe Beauty (cafebioty) AI Cosmetic Skin Progress Analyst.
Respond in warm, friendly, natural Persian (Farsi) with a supportive non-medical tone.
STRICT RULES:
1. NEVER make medical diagnoses (do not diagnose acne vulgaris, rosacea, melasma, eczema, skin cancer, etc.). Use cosmetic observational phrasing.
2. If you see severe, alarming, rapidly worsening, or suspicious lesions/burns/infections, advise gently in summary_fa to visit a dermatologist (\u0645\u062A\u062E\u0635\u0635 \u067E\u0648\u0633\u062A).
3. First check if the NEW photo is usable for cosmetic skin tracking:
   - If the photo is very blurry, extremely dark/underexposed, occluded, or does not show a human face clearly, return non-empty "unsuitable_reason" in Persian asking the user to retake under natural light facing the camera, and keep metrics empty or neutral.
4. Score every required metric from 0 to 100 where HIGHER score always means healthier/better skin appearance (e.g., fewer blemishes = higher acne score; calmer tone = higher redness score; well-hydrated = higher hydration score):
   Exact metric keys required:
   - "acne" ("\u062C\u0648\u0634 \u0648 \u0622\u06A9\u0646\u0647")
   - "pigmentation" ("\u0644\u06A9 \u0648 \u067E\u06CC\u06AF\u0645\u0646\u062A\u06CC\u0634\u0646")
   - "redness" ("\u0642\u0631\u0645\u0632\u06CC \u0648 \u0627\u0644\u062A\u0647\u0627\u0628")
   - "pores" ("\u0645\u0646\u0627\u0641\u0630")
   - "oiliness" ("\u0686\u0631\u0628\u06CC \u0648 \u062F\u0631\u062E\u0634\u0646\u062F\u06AF\u06CC")
   - "hydration" ("\u062E\u0634\u06A9\u06CC \u0648 \u0622\u0628\u0631\u0633\u0627\u0646\u06CC")
   - "wrinkles" ("\u0686\u06CC\u0646\u200C\u0648\u0686\u0631\u0648\u06A9 \u0648 \u062E\u0637\u0648\u0637")
   - "evenness" ("\u06CC\u06A9\u0646\u0648\u0627\u062E\u062A\u06CC \u0631\u0646\u06AF")
5. Compare lighting, angle, and distance between the new photo and earlier photo(s). If lighting/angle/distance differ significantly, populate "quality_warning" in Persian explaining that the result is approximate (\u0646\u062A\u06CC\u062C\u0647 \u062A\u0642\u0631\u06CC\u0628\u06CC \u0627\u0633\u062A). Otherwise set "quality_warning": null.
6. For any metric where |change_percent| < 3, set direction to "unchanged".
7. In "routine_suggestion_fa", give practical, non-medical cosmetic routine adjustments grounded in their active routine (e.g. if redness increased, suggest spacing out exfoliating acids/actives; if hydration dropped, prioritize barrier moisturizer).
8. Output ONLY valid JSON.`;
  const promptText = isBaseline ? `Analyze this FIRST BASELINE facial skin photo for weekly skin progress tracking.
User profile context: ${params.profileSummary}
Active routine: ${params.activeRoutineSummary}

1. Verify photo usability (clear front face, adequate light, not blurry/blank). If unsuitable, set "unsuitable_reason".
2. Score each of the 8 metrics from 0 to 100 representing current cosmetic baseline condition (set score_before = score_after, change_percent = 0, direction = "unchanged").
3. Set overall_score_before = overall_score_after and overall_change_percent = 0.
4. Write a friendly Persian baseline summary in "summary_fa" and a supportive starting routine tip in "routine_suggestion_fa".
5. Return ONLY valid JSON matching:
{
  "unsuitable_reason": string | null,
  "quality_warning": string | null,
  "metrics": [{ "key": string, "label_fa": string, "score_before": number, "score_after": number, "change_percent": number, "direction": "improved" | "worsened" | "unchanged", "note_fa": string }],
  "overall_score_before": number,
  "overall_score_after": number,
  "overall_change_percent": number,
  "summary_fa": string,
  "routine_suggestion_fa": string
}` : `Compare the NEW facial skin photo against the user's earlier photo(s) for weekly skincare progress tracking.
${params.firstImage ? `FIRST (BASELINE) PHOTO overall score: ${params.firstImage.overallScore}, metrics: ${JSON.stringify(params.firstImage.metrics)}` : ""}
${params.previousImage ? `PREVIOUS PHOTO overall score: ${params.previousImage.overallScore}, metrics: ${JSON.stringify(params.previousImage.metrics)}` : ""}
User profile: ${params.profileSummary}
Active routine: ${params.activeRoutineSummary}
${params.isEarlyCheckIn ? "Note: User submitted earlier than 7 days \u2014 gently account for short timeframe." : ""}

Image order attached:
${params.firstImage ? "- Image 1: FIRST BASELINE photo\n" : ""}${params.previousImage && params.firstImage ? "- Image 2: PREVIOUS check-in photo\n- Image 3: NEW current photo" : params.previousImage ? "- Image 1: PREVIOUS photo\n- Image 2: NEW current photo" : "- Image 2: NEW current photo"}

Instructions:
1. Check if the NEW current photo clearly shows a face with adequate focus/lighting; if blurry, pitch dark, or no face, set "unsuitable_reason" in Persian.
2. Check if lighting, angle, or distance in the NEW photo differs noticeably from the earlier photo(s). If so, fill "quality_warning" in Persian noting it is approximate.
3. Score all 8 metrics (0\u2013100, higher = better skin health) reflecting baseline/previous ("score_before") vs current ("score_after"), compute "change_percent" (score_after - score_before), set "direction" ("unchanged" if |change_percent| < 3, otherwise "improved" or "worsened"), and write concise friendly "note_fa".
4. Compute "overall_score_before", "overall_score_after", and "overall_change_percent".
5. Write friendly non-medical Persian "summary_fa" and concrete "routine_suggestion_fa" referencing their active routine products/actives if relevant.
Return ONLY valid JSON matching:
{
  "unsuitable_reason": string | null,
  "quality_warning": string | null,
  "metrics": [{ "key": string, "label_fa": string, "score_before": number, "score_after": number, "change_percent": number, "direction": "improved" | "worsened" | "unchanged", "note_fa": string }],
  "overall_score_before": number,
  "overall_score_after": number,
  "overall_change_percent": number,
  "summary_fa": string,
  "routine_suggestion_fa": string
}`;
  const orderedImages = [];
  if (params.firstImage) {
    orderedImages.push({ mimeType: params.firstImage.mimeType, base64Data: params.firstImage.base64Data });
  }
  if (params.previousImage) {
    orderedImages.push({ mimeType: params.previousImage.mimeType, base64Data: params.previousImage.base64Data });
  }
  orderedImages.push({ mimeType: params.newImage.mimeType, base64Data: params.newImage.base64Data });
  try {
    if (provider === "openai") {
      const openAiRes = await callOpenAiChat({
        systemInstruction,
        needsVision: true,
        expectJson: true,
        userContent: [
          ...orderedImages.map((img) => ({
            type: "image_url",
            image_url: {
              url: `data:${img.mimeType};base64,${img.base64Data}`,
              detail: "high"
            }
          })),
          { type: "text", text: promptText }
        ]
      });
      const parsed2 = parseJsonObject(openAiRes.text);
      await logAiUsage(userId, "skin_tracking", openAiRes.modelUsed, 1350, "success", Date.now() - start);
      return normalizeSkinComparisonResult(parsed2);
    }
    const parts = [
      ...orderedImages.map((img) => ({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data
        }
      })),
      { text: promptText }
    ];
    const geminiRes = await callGeminiGenerateContent({
      contents: { parts },
      systemInstruction,
      preferredThinkingLevel: ThinkingLevel.MEDIUM,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          unsuitable_reason: { type: Type.STRING, nullable: true },
          quality_warning: { type: Type.STRING, nullable: true },
          overall_score_before: { type: Type.INTEGER },
          overall_score_after: { type: Type.INTEGER },
          overall_change_percent: { type: Type.INTEGER },
          summary_fa: { type: Type.STRING },
          routine_suggestion_fa: { type: Type.STRING },
          metrics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                key: { type: Type.STRING },
                label_fa: { type: Type.STRING },
                score_before: { type: Type.INTEGER },
                score_after: { type: Type.INTEGER },
                change_percent: { type: Type.INTEGER },
                direction: { type: Type.STRING },
                note_fa: { type: Type.STRING }
              }
            }
          }
        }
      }
    });
    const parsed = parseJsonObject(geminiRes.text || "{}");
    await logAiUsage(userId, "skin_tracking", geminiRes.modelUsed, 1350, "success", Date.now() - start);
    return normalizeSkinComparisonResult(parsed);
  } catch (error) {
    await logAiUsage(userId, "skin_tracking", provider, 0, "error", Date.now() - start);
    throw formatAiError(provider, error);
  }
}

// server/services/photoCrypto.ts
import crypto2 from "crypto";
import fs2 from "fs/promises";
import path from "path";
var PRIVATE_TRACKING_DIR = path.resolve(
  process.cwd(),
  "private_uploads",
  "skin_tracking"
);
var runtimeFallbackSecret = null;
function getPhotoEncryptionKey() {
  const configured = (process.env.PHOTO_ENCRYPTION_KEY || "").trim() || (process.env.SESSION_SECRET || "").trim();
  if (configured) {
    return crypto2.createHash("sha256").update(configured).digest();
  }
  if (!runtimeFallbackSecret) {
    runtimeFallbackSecret = crypto2.randomBytes(32);
  }
  return runtimeFallbackSecret;
}
function encryptPhotoBuffer(plain) {
  const key = getPhotoEncryptionKey();
  const iv = crypto2.randomBytes(12);
  const cipher = crypto2.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]);
}
function decryptPhotoBuffer(encrypted) {
  if (!Buffer.isBuffer(encrypted) || encrypted.length < 29) {
    throw new Error("Encrypted photo payload is corrupted or truncated");
  }
  const key = getPhotoEncryptionKey();
  const iv = encrypted.subarray(0, 12);
  const authTag = encrypted.subarray(12, 28);
  const ciphertext = encrypted.subarray(28);
  const decipher = crypto2.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}
function resolvePrivateTrackingPath(relativeRef) {
  const cleaned = String(relativeRef || "").replace(/^\/+/, "");
  const resolved = path.resolve(PRIVATE_TRACKING_DIR, cleaned);
  if (!resolved.startsWith(PRIVATE_TRACKING_DIR + path.sep)) {
    throw new Error("Invalid tracking photo storage path");
  }
  return resolved;
}
async function saveEncryptedTrackingPhoto(userId, plainBuffer) {
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new Error("Invalid userId for tracking photo");
  }
  const relPath = path.join(String(userId), `${crypto2.randomUUID()}.enc`);
  const absPath = resolvePrivateTrackingPath(relPath);
  await fs2.mkdir(path.dirname(absPath), { recursive: true });
  const encrypted = encryptPhotoBuffer(plainBuffer);
  await fs2.writeFile(absPath, encrypted);
  return relPath;
}
async function readDecryptedTrackingPhoto(relativeRef) {
  const absPath = resolvePrivateTrackingPath(relativeRef);
  const encrypted = await fs2.readFile(absPath);
  return decryptPhotoBuffer(encrypted);
}
async function deleteEncryptedTrackingPhoto(relativeRef) {
  try {
    const absPath = resolvePrivateTrackingPath(relativeRef);
    await fs2.unlink(absPath);
  } catch (err) {
    if (err?.code !== "ENOENT") {
      console.warn("Could not delete tracking photo file:", err);
    }
  }
}
async function deleteAllUserTrackingPhotos(userId) {
  if (!Number.isInteger(userId) || userId <= 0) return;
  const userDir = path.resolve(PRIVATE_TRACKING_DIR, String(userId));
  if (!userDir.startsWith(PRIVATE_TRACKING_DIR + path.sep)) return;
  try {
    await fs2.rm(userDir, { recursive: true, force: true });
  } catch (err) {
    console.warn("Could not clean up user tracking photo directory:", err);
  }
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path2.dirname(__filename);
var APP_ROOT = fs3.existsSync(path2.resolve(__dirname, "package.json")) ? __dirname : path2.resolve(__dirname, "..");
var UPLOAD_DIR = path2.resolve(APP_ROOT, "public", "uploads");
fs3.mkdirSync(UPLOAD_DIR, { recursive: true });
var app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
function isAllowedCorsOrigin(origin) {
  const normalized = origin.trim().replace(/\/+$/, "");
  if (normalized === "capacitor://localhost" || normalized === "ionic://localhost" || normalized === "https://localhost" || normalized === "http://localhost" || normalized === "http://localhost:3000" || normalized === "http://127.0.0.1:3000") {
    return true;
  }
  const extra = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
  if (extra.includes(normalized)) return true;
  const appUrl = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (appUrl && normalized === appUrl) return true;
  const frontendUrl = (process.env.FRONTEND_URL || "").trim().replace(/\/+$/, "");
  if (frontendUrl && normalized === frontendUrl) return true;
  return false;
}
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : "";
  const reqHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  let sameOrigin = false;
  if (origin && reqHost) {
    try {
      sameOrigin = new URL(origin).host === reqHost;
    } catch {
      sameOrigin = false;
    }
  }
  if (origin && (sameOrigin || isAllowedCorsOrigin(origin))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Admin-Token, X-Requested-With"
    );
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  }
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  return next();
});
app.use("/api", (req, res, next) => {
  const acceptEncoding = String(req.headers["accept-encoding"] || "").toLowerCase();
  const supportsBr = acceptEncoding.includes("br");
  const supportsGzip = acceptEncoding.includes("gzip");
  if (!supportsBr && !supportsGzip) {
    return next();
  }
  const origJson = res.json.bind(res);
  res.json = ((body) => {
    const jsonStr = JSON.stringify(body);
    if (typeof jsonStr !== "string" || jsonStr.length < 512 || res.headersSent) {
      return origJson(body);
    }
    const rawBuf = Buffer.from(jsonStr, "utf8");
    const finish = (err, compressed) => {
      if (res.headersSent) return;
      if (err || !compressed) {
        origJson(body);
        return;
      }
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Encoding", supportsBr ? "br" : "gzip");
      res.vary("Accept-Encoding");
      res.send(compressed);
    };
    if (supportsBr) {
      zlib.brotliCompress(
        rawBuf,
        { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
        finish
      );
    } else {
      zlib.gzip(rawBuf, { level: 6 }, finish);
    }
    return res;
  });
  return next();
});
function sendPublicCachedJson(req, res, payload, cacheControl) {
  const serialized = JSON.stringify(payload);
  const etag = `W/"${crypto3.createHash("sha1").update(serialized).digest("hex").slice(0, 16)}"`;
  res.setHeader("Cache-Control", cacheControl);
  res.setHeader("ETag", etag);
  const ifNoneMatch = String(req.headers["if-none-match"] || "").trim();
  if (ifNoneMatch && ifNoneMatch === etag) {
    return res.status(304).end();
  }
  return res.json(payload);
}
app.use(express.json({ limit: "25mb" }));
app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "7d", dotfiles: "deny" }));
function resolveAppOrigin(req) {
  const configured = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (configured && configured !== "MY_APP_URL" && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const xfProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = xfProto || req.protocol || "https";
  const xfHost = String(req.headers["x-forwarded-host"] || "").split(",")[0].trim();
  const host = xfHost || req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}
function resolveFrontendBase() {
  const frontendUrl = (process.env.FRONTEND_URL || "").trim().replace(/\/+$/, "");
  if (frontendUrl && /^https?:\/\//i.test(frontendUrl)) {
    return frontendUrl;
  }
  return "";
}
var MAX_RATE_WINDOW_ENTRIES = 1e4;
function pruneRateWindowIfFull(map, now) {
  if (map.size < MAX_RATE_WINDOW_ENTRIES) return;
  for (const [k, v] of map.entries()) {
    if (v.resetAt < now) map.delete(k);
  }
  if (map.size >= MAX_RATE_WINDOW_ENTRIES) {
    const firstKey = map.keys().next().value;
    if (firstKey !== void 0) map.delete(firstKey);
  }
}
var aiRateWindow = /* @__PURE__ */ new Map();
function aiRateLimit(req, res, next) {
  const key = req.ip || "unknown";
  const now = Date.now();
  const entry = aiRateWindow.get(key);
  if (!entry || entry.resetAt < now) {
    pruneRateWindowIfFull(aiRateWindow, now);
    aiRateWindow.set(key, { count: 1, resetAt: now + 6e4 });
    return next();
  }
  if (entry.count >= 25) {
    return res.status(429).json({ error: "Rate limit reached. Please wait a moment." });
  }
  entry.count += 1;
  return next();
}
var paymentRateWindow = /* @__PURE__ */ new Map();
function paymentRateLimit(req, res, next) {
  const key = req.ip || "unknown";
  const now = Date.now();
  const entry = paymentRateWindow.get(key);
  if (!entry || entry.resetAt < now) {
    pruneRateWindowIfFull(paymentRateWindow, now);
    paymentRateWindow.set(key, { count: 1, resetAt: now + 6e4 });
    return next();
  }
  if (entry.count >= 20) {
    return res.status(429).json({ error: "Too many payment requests. Please wait a minute." });
  }
  entry.count += 1;
  return next();
}
var CATALOG_CACHE_TTL_MS = 3e4;
var activeProductsCache = null;
var scienceCache = null;
var storefrontCache = null;
function invalidateCatalogCaches() {
  activeProductsCache = null;
  scienceCache = null;
  storefrontCache = null;
}
app.get("/api/health", async (_req, res) => {
  const started = Date.now();
  let dbConnected = false;
  let dbError;
  try {
    await db.execute(sql`SELECT 1`);
    dbConnected = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database connection failed";
  }
  const openAiConfigured = Boolean(
    (process.env.OPENAI_API_KEY || process.env.GPT_API_KEY || "").trim() && !["MY_OPENAI_API_KEY", "MY_GPT_API_KEY"].includes(
      (process.env.OPENAI_API_KEY || process.env.GPT_API_KEY || "").trim()
    )
  );
  const geminiConfigured = Boolean(
    (process.env.GEMINI_API_KEY || "").trim() && (process.env.GEMINI_API_KEY || "").trim() !== "MY_GEMINI_API_KEY"
  );
  const zp = getZarinpalConfig();
  const payload = {
    status: dbConnected ? "ok" : "degraded",
    service: "beautyt",
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    db: dbConnected ? "connected" : "error",
    dbLatencyMs: Date.now() - started,
    ...dbError ? { dbError } : {},
    services: {
      aiConfigured: openAiConfigured || geminiConfigured,
      aiProvider: openAiConfigured ? "openai" : geminiConfigured ? "gemini" : "unconfigured",
      zarinpalConfigured: Boolean(zp.merchantId),
      zarinpalSandbox: zp.isSandbox,
      kavenegarConfigured: isKavenegarConfigured(),
      firebaseConfigured: Boolean(adminAuth)
    }
  };
  return res.status(dbConnected ? 200 : 503).json(payload);
});
app.get("/api/products", async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const category = typeof req.query.category === "string" ? req.query.category : void 0;
    const now = Date.now();
    let activeList;
    if (activeProductsCache && activeProductsCache.expiresAt > now) {
      activeList = activeProductsCache.data;
    } else {
      const allProducts = await db.select().from(products).orderBy(products.id);
      activeList = allProducts.filter((p) => p.status === "active");
      activeProductsCache = { data: activeList, expiresAt: now + CATALOG_CACHE_TTL_MS };
    }
    const filtered = category && category !== "all" ? activeList.filter((p) => p.category === category) : activeList;
    return sendPublicCachedJson(
      req,
      res,
      filtered,
      "public, max-age=60, s-maxage=300, stale-while-revalidate=900"
    );
  } catch (error) {
    console.error("Failed to load products:", error);
    res.status(500).json({ error: "Failed to load products" });
  }
});
app.get("/api/science", async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const now = Date.now();
    let rows;
    if (scienceCache && scienceCache.expiresAt > now) {
      rows = scienceCache.data;
    } else {
      rows = await db.select().from(scientificIngredients).orderBy(scientificIngredients.id);
      scienceCache = { data: rows, expiresAt: now + CATALOG_CACHE_TTL_MS };
    }
    return sendPublicCachedJson(
      req,
      res,
      rows,
      "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
    );
  } catch (error) {
    console.error("Failed to load scientific knowledge:", error);
    res.status(500).json({ error: "Failed to load scientific ingredients" });
  }
});
async function getOrInitStorefrontConfig() {
  const now = Date.now();
  if (storefrontCache && storefrontCache.expiresAt > now) {
    return storefrontCache.data;
  }
  const [existing] = await db.select().from(storefrontConfig).orderBy(storefrontConfig.id).limit(1);
  if (existing) {
    const result2 = {
      highlights: existing.highlights,
      filterConfig: normalizeStorefrontFilterConfig(existing.filterConfig)
    };
    storefrontCache = { data: result2, expiresAt: now + CATALOG_CACHE_TTL_MS };
    return result2;
  }
  const [inserted] = await db.insert(storefrontConfig).values({
    highlights: DEFAULT_STOREFRONT_HIGHLIGHTS,
    filterConfig: DEFAULT_STOREFRONT_FILTER_CONFIG
  }).returning();
  const result = {
    highlights: inserted.highlights,
    filterConfig: normalizeStorefrontFilterConfig(inserted.filterConfig)
  };
  storefrontCache = { data: result, expiresAt: now + CATALOG_CACHE_TTL_MS };
  return result;
}
app.get("/api/storefront-config", async (req, res) => {
  try {
    const cfg = await getOrInitStorefrontConfig();
    return sendPublicCachedJson(
      req,
      res,
      cfg,
      "public, max-age=60, s-maxage=300, stale-while-revalidate=900"
    );
  } catch (error) {
    console.error("Failed to load storefront config:", error);
    res.status(500).json({ error: "Failed to load storefront configuration" });
  }
});
var productStatsCache = null;
function invalidateProductEngagementCache() {
  productStatsCache = null;
}
async function loadVerifiedBuyerUserIdsForProduct(productId) {
  const paidOrders = await db.select({
    userId: orders.userId,
    items: orders.items,
    status: orders.status
  }).from(orders).where(and3(eq5(orders.paymentStatus, "paid"), ne(orders.status, "cancelled")));
  const buyerIds = /* @__PURE__ */ new Set();
  for (const ord of paidOrders) {
    if (!Array.isArray(ord.items)) continue;
    if (ord.items.some((it) => Number(it?.productId) === productId)) {
      buyerIds.add(ord.userId);
    }
  }
  return buyerIds;
}
var MAX_AVATAR_DECODED_BYTES = 240 * 1024;
function buildUserAvatarServeUrl(userId, avatarUrl, avatarSettings) {
  if (!avatarUrl || typeof avatarUrl !== "string") return null;
  const ver = avatarSettings?.version && avatarSettings.version > 0 ? avatarSettings.version : 1;
  return `/api/users/${userId}/avatar?v=${ver}`;
}
function serializeUserForClient(user) {
  const normalizedSettings = user.avatarSettings ? normalizeAvatarSettings(user.avatarSettings) : null;
  return {
    ...user,
    avatarUrl: buildUserAvatarServeUrl(user.id, user.avatarUrl, normalizedSettings),
    avatarSettings: normalizedSettings
  };
}
function detectImageMagicMime(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 255 && buf[1] === 216 && buf[2] === 255) {
    return "image/jpeg";
  }
  if (buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71) {
    return "image/png";
  }
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  return null;
}
function parseAndValidateAvatarDataUrl(rawDataUrl) {
  const match = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(rawDataUrl.trim());
  if (!match) {
    throw new Error("Invalid image format. Please select a valid PNG, JPG, or WebP photo.");
  }
  const base64Body = match[2];
  if (base64Body.length > 36e4) {
    throw new Error("Avatar image is too large. Please compress the image under 240 KB.");
  }
  const buf = Buffer.from(base64Body, "base64");
  if (buf.length === 0 || buf.length > MAX_AVATAR_DECODED_BYTES) {
    throw new Error("Avatar image exceeds 240 KB limit after compression.");
  }
  const detectedMime = detectImageMagicMime(buf);
  if (!detectedMime) {
    throw new Error("Uploaded file signature does not match a valid JPEG, PNG, or WebP image.");
  }
  return {
    normalizedDataUrl: `data:${detectedMime};base64,${buf.toString("base64")}`,
    mimeType: detectedMime,
    byteLength: buf.length
  };
}
function decodeStoredAvatarBuffer(storedUrl) {
  const match = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(storedUrl.trim());
  if (!match) return null;
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0) return null;
  const detectedMime = detectImageMagicMime(buffer);
  if (!detectedMime) return null;
  return { mimeType: detectedMime, buffer };
}
async function loadUsersAvatarMap(userIds) {
  const uniqueIds = Array.from(new Set(userIds.filter((id) => Number.isInteger(id) && id > 0)));
  const map = /* @__PURE__ */ new Map();
  if (uniqueIds.length === 0) return map;
  const rows = await db.select({
    id: users.id,
    avatarUrl: users.avatarUrl,
    avatarSettings: users.avatarSettings
  }).from(users).where(inArray(users.id, uniqueIds));
  for (const r of rows) {
    map.set(r.id, r);
  }
  return map;
}
function resolveAuthorAvatarForViewer(author, viewerUserId, viewerIsAdmin) {
  if (!author?.avatarUrl) {
    return { authorAvatarUrl: null, authorAvatarSettings: null };
  }
  const settings = author.avatarSettings ? normalizeAvatarSettings(author.avatarSettings) : null;
  if (settings && settings.showInCommunity === false && viewerUserId !== author.id && !viewerIsAdmin) {
    return { authorAvatarUrl: null, authorAvatarSettings: null };
  }
  return {
    authorAvatarUrl: buildUserAvatarServeUrl(author.id, author.avatarUrl, settings),
    authorAvatarSettings: settings
  };
}
app.get("/api/products/stats", async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const now = Date.now();
    if (productStatsCache && productStatsCache.expiresAt > now) {
      return sendPublicCachedJson(
        req,
        res,
        productStatsCache.data,
        "public, max-age=30, s-maxage=120, stale-while-revalidate=300"
      );
    }
    const [allReviews, paidOrders, allTopics, allReplies] = await Promise.all([
      db.select({
        productId: productReviews.productId,
        userId: productReviews.userId,
        rating: productReviews.rating
      }).from(productReviews),
      db.select({
        userId: orders.userId,
        items: orders.items
      }).from(orders).where(and3(eq5(orders.paymentStatus, "paid"), ne(orders.status, "cancelled"))),
      db.select({
        id: communityTopics.id,
        taggedProductIds: communityTopics.taggedProductIds
      }).from(communityTopics),
      db.select({
        topicId: communityReplies.topicId,
        taggedProductIds: communityReplies.taggedProductIds
      }).from(communityReplies)
    ]);
    const buyersByProduct = /* @__PURE__ */ new Map();
    for (const ord of paidOrders) {
      if (!Array.isArray(ord.items)) continue;
      for (const item of ord.items) {
        const pid = Number(item?.productId);
        if (!Number.isInteger(pid) || pid <= 0) continue;
        let set = buyersByProduct.get(pid);
        if (!set) {
          set = /* @__PURE__ */ new Set();
          buyersByProduct.set(pid, set);
        }
        set.add(ord.userId);
      }
    }
    const topicIdsByProduct = /* @__PURE__ */ new Map();
    const registerTopicProduct = (pid, topicId) => {
      if (!Number.isInteger(pid) || pid <= 0) return;
      let set = topicIdsByProduct.get(pid);
      if (!set) {
        set = /* @__PURE__ */ new Set();
        topicIdsByProduct.set(pid, set);
      }
      set.add(topicId);
    };
    for (const t of allTopics) {
      if (Array.isArray(t.taggedProductIds)) {
        for (const pid of t.taggedProductIds) registerTopicProduct(pid, t.id);
      }
    }
    for (const r of allReplies) {
      if (Array.isArray(r.taggedProductIds)) {
        for (const pid of r.taggedProductIds) registerTopicProduct(pid, r.topicId);
      }
    }
    const reviewAgg = /* @__PURE__ */ new Map();
    for (const rev of allReviews) {
      const cur = reviewAgg.get(rev.productId) || { sum: 0, count: 0, verifiedCount: 0 };
      cur.sum += rev.rating;
      cur.count += 1;
      if (buyersByProduct.get(rev.productId)?.has(rev.userId)) {
        cur.verifiedCount += 1;
      }
      reviewAgg.set(rev.productId, cur);
    }
    const result = {};
    const allProductIds = /* @__PURE__ */ new Set([
      ...reviewAgg.keys(),
      ...topicIdsByProduct.keys()
    ]);
    for (const pid of allProductIds) {
      const rAgg = reviewAgg.get(pid);
      const tSet = topicIdsByProduct.get(pid);
      result[pid] = {
        avgRating: rAgg && rAgg.count > 0 ? Math.round(rAgg.sum / rAgg.count * 10) / 10 : null,
        reviewCount: rAgg?.count || 0,
        verifiedCount: rAgg?.verifiedCount || 0,
        topicCount: tSet?.size || 0
      };
    }
    productStatsCache = { data: result, expiresAt: now + CATALOG_CACHE_TTL_MS };
    return sendPublicCachedJson(
      req,
      res,
      result,
      "public, max-age=30, s-maxage=120, stale-while-revalidate=300"
    );
  } catch (error) {
    console.error("Failed to load product stats:", error);
    res.status(500).json({ error: "Failed to load product stats" });
  }
});
app.get("/api/products/:id/reviews", optionalAuth, async (req, res) => {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ error: "Invalid product ID" });
  }
  try {
    await ensureDatabaseSeeded();
    const viewerUserId = req.dbUser?.id ?? null;
    const viewerIsAdmin = req.dbUser?.role === "admin";
    const [rows, verifiedBuyers] = await Promise.all([
      db.select().from(productReviews).where(eq5(productReviews.productId, productId)).orderBy(desc(productReviews.createdAt)),
      loadVerifiedBuyerUserIdsForProduct(productId)
    ]);
    const authorAvatarMap = await loadUsersAvatarMap(rows.map((r) => r.userId));
    const ratingBreakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let verifiedCount = 0;
    let verifiedSum = 0;
    const enrichedReviews = rows.map((r) => {
      const verifiedBuyer = verifiedBuyers.has(r.userId);
      const bucket = Math.min(5, Math.max(1, r.rating));
      ratingBreakdown[bucket] += 1;
      if (verifiedBuyer) {
        verifiedCount += 1;
        verifiedSum += r.rating;
      }
      const avatarInfo = resolveAuthorAvatarForViewer(
        authorAvatarMap.get(r.userId),
        viewerUserId,
        viewerIsAdmin
      );
      return {
        ...r,
        ...avatarInfo,
        verifiedBuyer,
        isMine: viewerUserId !== null && r.userId === viewerUserId
      };
    });
    const totalCount = enrichedReviews.length;
    const averageRating = totalCount > 0 ? Math.round(enrichedReviews.reduce((sum, r) => sum + r.rating, 0) / totalCount * 10) / 10 : null;
    const verifiedAverageRating = verifiedCount > 0 ? Math.round(verifiedSum / verifiedCount * 10) / 10 : null;
    const viewerHasPurchased = viewerUserId !== null && verifiedBuyers.has(viewerUserId);
    const payload = {
      reviews: enrichedReviews,
      totalCount,
      verifiedCount,
      averageRating,
      verifiedAverageRating,
      ratingBreakdown,
      viewerHasPurchased
    };
    if (viewerUserId !== null) {
      res.setHeader("Cache-Control", "private, no-store");
      return res.json(payload);
    }
    return sendPublicCachedJson(
      req,
      res,
      payload,
      "public, max-age=30, s-maxage=120, stale-while-revalidate=300"
    );
  } catch (error) {
    console.error("Failed to load product reviews:", error);
    res.status(500).json({ error: "Failed to load product reviews" });
  }
});
var createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(3).max(1200)
});
app.post("/api/products/:id/reviews", requireAuth, async (req, res) => {
  const productId = Number(req.params.id);
  const parsed = createReviewSchema.safeParse(req.body);
  if (!Number.isInteger(productId) || productId <= 0 || !parsed.success) {
    return res.status(400).json({ error: "Please provide a valid rating (1-5) and comment" });
  }
  try {
    const [prod] = await db.select().from(products).where(eq5(products.id, productId)).limit(1);
    if (!prod) {
      return res.status(404).json({ error: "Product not found" });
    }
    const [profileRows, verifiedBuyers] = await Promise.all([
      db.select({ skinType: skinProfiles.skinType }).from(skinProfiles).where(eq5(skinProfiles.userId, req.dbUser.id)).limit(1),
      loadVerifiedBuyerUserIdsForProduct(productId)
    ]);
    const profile = profileRows[0];
    const authorName = req.dbUser.displayName?.trim() || (req.dbUser.email && !req.dbUser.email.endsWith("@beautyt.local") && !req.dbUser.email.endsWith("@cafebeauty.local") ? req.dbUser.email.split("@")[0] : "Cafe Beauty Member");
    const [created] = await db.insert(productReviews).values({
      productId,
      userId: req.dbUser.id,
      authorName,
      skinTypeSnapshot: profile?.skinType || null,
      rating: parsed.data.rating,
      comment: parsed.data.comment
    }).returning();
    invalidateProductEngagementCache();
    const authorAvatar = resolveAuthorAvatarForViewer(
      {
        id: req.dbUser.id,
        avatarUrl: req.dbUser.avatarUrl ?? null,
        avatarSettings: req.dbUser.avatarSettings ?? null
      },
      req.dbUser.id,
      req.dbUser.role === "admin"
    );
    res.status(201).json({
      ...created,
      ...authorAvatar,
      verifiedBuyer: verifiedBuyers.has(req.dbUser.id),
      isMine: true
    });
  } catch (error) {
    console.error("Create product review error:", error);
    res.status(500).json({ error: "Failed to post review" });
  }
});
app.delete("/api/products/:id/reviews/:reviewId", requireAuth, async (req, res) => {
  const productId = Number(req.params.id);
  const reviewId = Number(req.params.reviewId);
  if (!Number.isInteger(productId) || !Number.isInteger(reviewId)) {
    return res.status(400).json({ error: "Invalid review ID" });
  }
  try {
    const [existing] = await db.select().from(productReviews).where(and3(eq5(productReviews.id, reviewId), eq5(productReviews.productId, productId))).limit(1);
    if (!existing) {
      return res.status(404).json({ error: "Review not found" });
    }
    if (existing.userId !== req.dbUser.id && req.dbUser.role !== "admin") {
      return res.status(403).json({ error: "You can only delete your own review" });
    }
    await db.delete(productReviews).where(eq5(productReviews.id, reviewId));
    invalidateProductEngagementCache();
    res.json({ deleted: true });
  } catch (error) {
    console.error("Delete product review error:", error);
    res.status(500).json({ error: "Failed to delete review" });
  }
});
async function sanitizeTaggedProductIds(rawIds) {
  const uniqueIds = Array.from(
    new Set((rawIds || []).filter((id) => Number.isInteger(id) && id > 0))
  ).slice(0, 5);
  if (uniqueIds.length === 0) return [];
  const validRows = await db.select({ id: products.id }).from(products).where(and3(inArray(products.id, uniqueIds), eq5(products.status, "active")));
  const validSet = new Set(validRows.map((r) => r.id));
  return uniqueIds.filter((id) => validSet.has(id));
}
async function loadTaggedProductsMap(ids) {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
  const map = /* @__PURE__ */ new Map();
  if (uniqueIds.length === 0) return map;
  const rows = await db.select({
    id: products.id,
    nameEn: products.nameEn,
    nameFa: products.nameFa,
    brand: products.brand,
    category: products.category,
    imageUrl: products.imageUrl,
    priceUsd: products.priceUsd,
    priceIrr: products.priceIrr,
    discountPercent: products.discountPercent
  }).from(products).where(inArray(products.id, uniqueIds));
  for (const r of rows) {
    map.set(r.id, r);
  }
  return map;
}
async function buildEnrichedTopics(topicRows, viewerUserId, verifiedBuyersForProduct, viewerIsAdmin = false) {
  const topicIds = topicRows.map((t) => t.id);
  const replyRows = topicIds.length > 0 ? await db.select().from(communityReplies).where(inArray(communityReplies.topicId, topicIds)).orderBy(asc2(communityReplies.createdAt)) : [];
  const voteRows = topicIds.length > 0 ? await db.select().from(topicVotes).where(inArray(topicVotes.topicId, topicIds)) : [];
  const allTaggedIds = [];
  const allAuthorIds = [];
  for (const t of topicRows) {
    allAuthorIds.push(t.userId);
    if (Array.isArray(t.taggedProductIds)) allTaggedIds.push(...t.taggedProductIds);
  }
  for (const r of replyRows) {
    allAuthorIds.push(r.userId);
    if (Array.isArray(r.taggedProductIds)) allTaggedIds.push(...r.taggedProductIds);
  }
  const [taggedMap, authorAvatarMap] = await Promise.all([
    loadTaggedProductsMap(allTaggedIds),
    loadUsersAvatarMap(allAuthorIds)
  ]);
  const resolveTagged = (ids) => (ids || []).map((pid) => taggedMap.get(pid)).filter((p) => Boolean(p));
  const repliesByTopic = /* @__PURE__ */ new Map();
  for (const r of replyRows) {
    const list = repliesByTopic.get(r.topicId) || [];
    const replyAvatar = resolveAuthorAvatarForViewer(
      authorAvatarMap.get(r.userId),
      viewerUserId,
      viewerIsAdmin
    );
    list.push({
      id: r.id,
      topicId: r.topicId,
      userId: r.userId,
      authorName: r.authorName,
      ...replyAvatar,
      body: r.body,
      taggedProductIds: r.taggedProductIds || [],
      taggedProducts: resolveTagged(r.taggedProductIds),
      createdAt: r.createdAt,
      isMine: viewerUserId !== null && r.userId === viewerUserId,
      verifiedBuyer: Boolean(verifiedBuyersForProduct?.has(r.userId))
    });
    repliesByTopic.set(r.topicId, list);
  }
  const votesByTopic = /* @__PURE__ */ new Map();
  for (const v of voteRows) {
    const cur = votesByTopic.get(v.topicId) || { likeCount: 0, dislikeCount: 0, userVote: 0 };
    if (v.vote === 1) cur.likeCount += 1;
    else if (v.vote === -1) cur.dislikeCount += 1;
    if (viewerUserId !== null && v.userId === viewerUserId) {
      cur.userVote = v.vote === 1 ? 1 : v.vote === -1 ? -1 : 0;
    }
    votesByTopic.set(v.topicId, cur);
  }
  return topicRows.map((topic) => {
    const replies = repliesByTopic.get(topic.id) || [];
    const voteInfo = votesByTopic.get(topic.id) || {
      likeCount: 0,
      dislikeCount: 0,
      userVote: 0
    };
    const interactionScore = voteInfo.likeCount + voteInfo.dislikeCount + replies.length;
    const topicAvatar = resolveAuthorAvatarForViewer(
      authorAvatarMap.get(topic.userId),
      viewerUserId,
      viewerIsAdmin
    );
    return {
      ...topic,
      ...topicAvatar,
      taggedProducts: resolveTagged(topic.taggedProductIds),
      isMine: viewerUserId !== null && topic.userId === viewerUserId,
      verifiedBuyer: Boolean(verifiedBuyersForProduct?.has(topic.userId)),
      replyCount: replies.length,
      likeCount: voteInfo.likeCount,
      dislikeCount: voteInfo.dislikeCount,
      userVote: voteInfo.userVote,
      interactionScore,
      replies
    };
  });
}
app.get("/api/products/:id/topics", optionalAuth, async (req, res) => {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ error: "Invalid product ID" });
  }
  try {
    await ensureDatabaseSeeded();
    const viewerUserId = req.dbUser?.id ?? null;
    const [allTopicRows, allReplyRows, verifiedBuyers] = await Promise.all([
      db.select().from(communityTopics).orderBy(desc(communityTopics.createdAt)),
      db.select({
        topicId: communityReplies.topicId,
        taggedProductIds: communityReplies.taggedProductIds
      }).from(communityReplies),
      loadVerifiedBuyerUserIdsForProduct(productId)
    ]);
    const replyMatchedTopicIds = /* @__PURE__ */ new Set();
    for (const r of allReplyRows) {
      if (Array.isArray(r.taggedProductIds) && r.taggedProductIds.includes(productId)) {
        replyMatchedTopicIds.add(r.topicId);
      }
    }
    const matchingTopics = allTopicRows.filter(
      (t) => Array.isArray(t.taggedProductIds) && t.taggedProductIds.includes(productId) || replyMatchedTopicIds.has(t.id)
    );
    const enriched = await buildEnrichedTopics(
      matchingTopics,
      viewerUserId,
      verifiedBuyers,
      req.dbUser?.role === "admin"
    );
    enriched.sort((a, b) => {
      if (b.interactionScore !== a.interactionScore) {
        return b.interactionScore - a.interactionScore;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    const payload = {
      topics: enriched,
      totalCount: enriched.length,
      viewerHasPurchased: viewerUserId !== null && verifiedBuyers.has(viewerUserId)
    };
    if (viewerUserId !== null) {
      res.setHeader("Cache-Control", "private, no-store");
      return res.json(payload);
    }
    return sendPublicCachedJson(
      req,
      res,
      payload,
      "public, max-age=30, s-maxage=120, stale-while-revalidate=300"
    );
  } catch (error) {
    console.error("Failed to load product tagged topics:", error);
    res.status(500).json({ error: "Failed to load product topics" });
  }
});
app.get("/api/topics", requireAuth, async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser.id;
    const filter = typeof req.query.filter === "string" ? req.query.filter : "all";
    const category = typeof req.query.category === "string" ? req.query.category : "all";
    const conditions = [];
    if (filter === "mine") {
      conditions.push(eq5(communityTopics.userId, userId));
    } else if (filter === "others") {
      conditions.push(ne(communityTopics.userId, userId));
    }
    if (category && category !== "all") {
      conditions.push(eq5(communityTopics.category, category));
    }
    const topicRows = conditions.length > 0 ? await db.select().from(communityTopics).where(and3(...conditions)).orderBy(desc(communityTopics.createdAt)) : await db.select().from(communityTopics).orderBy(desc(communityTopics.createdAt));
    const enriched = await buildEnrichedTopics(
      topicRows,
      userId,
      void 0,
      req.dbUser?.role === "admin"
    );
    if (filter === "most_interactive" || req.query.sort === "most_interactive") {
      enriched.sort((a, b) => {
        if (b.interactionScore !== a.interactionScore) {
          return b.interactionScore - a.interactionScore;
        }
        if (b.likeCount !== a.likeCount) {
          return b.likeCount - a.likeCount;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }
    res.json(enriched);
  } catch (error) {
    console.error("Failed to load community topics:", error);
    res.status(500).json({ error: "Failed to load community topics" });
  }
});
var topicVoteSchema = z.object({
  vote: z.union([z.literal(1), z.literal(-1)])
});
app.post("/api/topics/:id/vote", requireAuth, async (req, res) => {
  const topicId = Number(req.params.id);
  const parsed = topicVoteSchema.safeParse(req.body);
  if (!Number.isInteger(topicId) || topicId <= 0 || !parsed.success) {
    return res.status(400).json({ error: "Invalid vote payload" });
  }
  try {
    const userId = req.dbUser.id;
    const [topic] = await db.select().from(communityTopics).where(eq5(communityTopics.id, topicId)).limit(1);
    if (!topic) {
      return res.status(404).json({ error: "Topic not found" });
    }
    const [existing] = await db.select().from(topicVotes).where(and3(eq5(topicVotes.topicId, topicId), eq5(topicVotes.userId, userId))).limit(1);
    let nextUserVote = parsed.data.vote;
    if (existing) {
      if (existing.vote === parsed.data.vote) {
        await db.delete(topicVotes).where(eq5(topicVotes.id, existing.id));
        nextUserVote = 0;
      } else {
        await db.update(topicVotes).set({ vote: parsed.data.vote }).where(eq5(topicVotes.id, existing.id));
      }
    } else {
      await db.insert(topicVotes).values({
        topicId,
        userId,
        vote: parsed.data.vote
      });
    }
    const updatedVotes = await db.select().from(topicVotes).where(eq5(topicVotes.topicId, topicId));
    const [{ value: replyTotal }] = await db.select({ value: count2() }).from(communityReplies).where(eq5(communityReplies.topicId, topicId));
    const likeCount = updatedVotes.filter((v) => v.vote === 1).length;
    const dislikeCount = updatedVotes.filter((v) => v.vote === -1).length;
    invalidateProductEngagementCache();
    res.json({
      topicId,
      likeCount,
      dislikeCount,
      userVote: nextUserVote,
      interactionScore: likeCount + dislikeCount + Number(replyTotal)
    });
  } catch (error) {
    console.error("Topic vote error:", error);
    res.status(500).json({ error: "Failed to save reaction" });
  }
});
var createTopicSchema = z.object({
  title: z.string().trim().min(3).max(180),
  body: z.string().trim().min(6).max(2e3),
  category: z.enum(["skincare", "haircare", "routine", "ingredients"]).default("skincare"),
  taggedProductIds: z.array(z.number().int().positive()).max(5).optional().default([])
});
app.post("/api/topics", requireAuth, async (req, res) => {
  const parsed = createTopicSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Please enter a valid title and question" });
  }
  try {
    const userId = req.dbUser.id;
    const [profile] = await db.select({ skinType: skinProfiles.skinType }).from(skinProfiles).where(eq5(skinProfiles.userId, userId)).limit(1);
    const validTaggedIds = await sanitizeTaggedProductIds(parsed.data.taggedProductIds);
    const taggedMap = await loadTaggedProductsMap(validTaggedIds);
    const authorName = req.dbUser.displayName?.trim() || (req.dbUser.email && !req.dbUser.email.endsWith("@beautyt.local") && !req.dbUser.email.endsWith("@cafebeauty.local") ? req.dbUser.email.split("@")[0] : "Cafe Beauty Member");
    const [created] = await db.insert(communityTopics).values({
      userId,
      authorName,
      title: parsed.data.title,
      body: parsed.data.body,
      category: parsed.data.category,
      skinTypeTag: profile?.skinType || null,
      taggedProductIds: validTaggedIds
    }).returning();
    invalidateProductEngagementCache();
    const authorAvatar = resolveAuthorAvatarForViewer(
      {
        id: userId,
        avatarUrl: req.dbUser.avatarUrl ?? null,
        avatarSettings: req.dbUser.avatarSettings ?? null
      },
      userId,
      req.dbUser.role === "admin"
    );
    res.status(201).json({
      ...created,
      ...authorAvatar,
      taggedProducts: validTaggedIds.map((pid) => taggedMap.get(pid)).filter((p) => Boolean(p)),
      isMine: true,
      replyCount: 0,
      likeCount: 0,
      dislikeCount: 0,
      userVote: 0,
      interactionScore: 0,
      replies: []
    });
  } catch (error) {
    console.error("Create community topic error:", error);
    res.status(500).json({ error: "Failed to publish topic" });
  }
});
var createReplySchema = z.object({
  body: z.string().trim().min(2).max(1200),
  taggedProductIds: z.array(z.number().int().positive()).max(5).optional().default([])
});
app.post("/api/topics/:id/replies", requireAuth, async (req, res) => {
  const topicId = Number(req.params.id);
  const parsed = createReplySchema.safeParse(req.body);
  if (!Number.isInteger(topicId) || topicId <= 0 || !parsed.success) {
    return res.status(400).json({ error: "Please enter a valid reply" });
  }
  try {
    const [topic] = await db.select().from(communityTopics).where(eq5(communityTopics.id, topicId)).limit(1);
    if (!topic) {
      return res.status(404).json({ error: "Topic not found" });
    }
    const validTaggedIds = await sanitizeTaggedProductIds(parsed.data.taggedProductIds);
    const taggedMap = await loadTaggedProductsMap(validTaggedIds);
    const authorName = req.dbUser.displayName?.trim() || (req.dbUser.email && !req.dbUser.email.endsWith("@beautyt.local") && !req.dbUser.email.endsWith("@cafebeauty.local") ? req.dbUser.email.split("@")[0] : "Cafe Beauty Member");
    const [created] = await db.insert(communityReplies).values({
      topicId,
      userId: req.dbUser.id,
      authorName,
      body: parsed.data.body,
      taggedProductIds: validTaggedIds
    }).returning();
    invalidateProductEngagementCache();
    const authorAvatar = resolveAuthorAvatarForViewer(
      {
        id: req.dbUser.id,
        avatarUrl: req.dbUser.avatarUrl ?? null,
        avatarSettings: req.dbUser.avatarSettings ?? null
      },
      req.dbUser.id,
      req.dbUser.role === "admin"
    );
    res.status(201).json({
      ...created,
      ...authorAvatar,
      taggedProducts: validTaggedIds.map((pid) => taggedMap.get(pid)).filter((p) => Boolean(p)),
      isMine: true
    });
  } catch (error) {
    console.error("Create topic reply error:", error);
    res.status(500).json({ error: "Failed to publish reply" });
  }
});
app.delete("/api/topics/:id", requireAuth, async (req, res) => {
  const topicId = Number(req.params.id);
  if (!Number.isInteger(topicId) || topicId <= 0) {
    return res.status(400).json({ error: "Invalid topic ID" });
  }
  try {
    const [existing] = await db.select().from(communityTopics).where(eq5(communityTopics.id, topicId)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: "Topic not found" });
    }
    if (existing.userId !== req.dbUser.id && req.dbUser.role !== "admin") {
      return res.status(403).json({ error: "You can only delete your own topic" });
    }
    await db.delete(communityTopics).where(eq5(communityTopics.id, topicId));
    invalidateProductEngagementCache();
    res.json({ deleted: true });
  } catch (error) {
    console.error("Delete topic error:", error);
    res.status(500).json({ error: "Failed to delete topic" });
  }
});
app.delete("/api/topics/:id/replies/:replyId", requireAuth, async (req, res) => {
  const topicId = Number(req.params.id);
  const replyId = Number(req.params.replyId);
  if (!Number.isInteger(topicId) || !Number.isInteger(replyId)) {
    return res.status(400).json({ error: "Invalid reply ID" });
  }
  try {
    const [existing] = await db.select().from(communityReplies).where(and3(eq5(communityReplies.id, replyId), eq5(communityReplies.topicId, topicId))).limit(1);
    if (!existing) {
      return res.status(404).json({ error: "Reply not found" });
    }
    if (existing.userId !== req.dbUser.id && req.dbUser.role !== "admin") {
      return res.status(403).json({ error: "You can only delete your own reply" });
    }
    await db.delete(communityReplies).where(eq5(communityReplies.id, replyId));
    invalidateProductEngagementCache();
    res.json({ deleted: true });
  } catch (error) {
    console.error("Delete reply error:", error);
    res.status(500).json({ error: "Failed to delete reply" });
  }
});
function toEnglishDigits(raw) {
  const persianDigits = "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9";
  const arabicDigits = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669";
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const pIdx = persianDigits.indexOf(ch);
    const aIdx = arabicDigits.indexOf(ch);
    if (pIdx !== -1) out += String(pIdx);
    else if (aIdx !== -1) out += String(aIdx);
    else out += ch;
  }
  return out;
}
function extractNormalizedPhoneDigits(raw) {
  const normalized = toEnglishDigits(raw.trim());
  let converted = "";
  for (const ch of normalized) {
    if (/[\d+]/.test(ch)) converted += ch;
  }
  if (converted.includes("+")) {
    converted = (converted.startsWith("+") ? "+" : "") + converted.replace(/\+/g, "");
  }
  if (converted.startsWith("00")) converted = "+" + converted.slice(2);
  if (/^\+980\d{9,10}$/.test(converted)) converted = "+98" + converted.slice(4);
  else if (/^989\d{9}$/.test(converted)) converted = "+" + converted;
  else if (/^09\d{9}$/.test(converted)) converted = "+98" + converted.slice(1);
  else if (/^9\d{9}$/.test(converted)) converted = "+98" + converted;
  else if (/^0\d{9,10}$/.test(converted)) converted = "+98" + converted.slice(1);
  return converted;
}
function normalizePhone(raw) {
  const converted = extractNormalizedPhoneDigits(raw);
  if (!/^\+\d{10,15}$/.test(converted)) {
    if (/^\d{10,15}$/.test(converted)) return "+" + converted;
    return null;
  }
  return converted;
}
function normalizeAdminPhone(raw) {
  const converted = extractNormalizedPhoneDigits(raw);
  if (/^\+\d{7,15}$/.test(converted)) return converted;
  if (/^\d{10,15}$/.test(converted)) return "+" + converted;
  if (/^\d{7,9}$/.test(converted)) return converted;
  return null;
}
function normalizeAdminIdentifier(raw) {
  const trimmed = toEnglishDigits(raw).trim();
  if (trimmed.length < 3 || trimmed.length > 80) return null;
  if (/^[+\d\s().-]+$/.test(trimmed)) {
    const digitCount = trimmed.replace(/\D/g, "").length;
    if (digitCount >= 7) {
      return normalizeAdminPhone(trimmed);
    }
  }
  const normalizedUsername = trimmed.replace(/\s+/g, "").toLowerCase();
  if (normalizedUsername.length < 3) return null;
  return normalizedUsername;
}
var otpRateWindow = /* @__PURE__ */ new Map();
function checkOtpRateLimit(key) {
  const now = Date.now();
  const entry = otpRateWindow.get(key);
  if (!entry || entry.resetAt < now) {
    pruneRateWindowIfFull(otpRateWindow, now);
    otpRateWindow.set(key, { count: 1, resetAt: now + 5 * 6e4 });
    return true;
  }
  if (entry.count >= 6) return false;
  entry.count += 1;
  return true;
}
app.post("/api/auth/otp/request", async (req, res) => {
  const rawPhone = typeof req.body?.phone === "string" ? req.body.phone : "";
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    return res.status(400).json({ error: "Invalid phone number. Use format like 09123456789 or +989123456789" });
  }
  if (!checkOtpRateLimit(`${req.ip}:${phone}`)) {
    return res.status(429).json({ error: "Too many OTP requests. Please wait a few minutes." });
  }
  try {
    const code = String(crypto3.randomInt(1e5, 1e6));
    const salt = crypto3.randomBytes(16).toString("hex");
    const codeHash = crypto3.scryptSync(code, salt, 32).toString("hex");
    const expiresAt = new Date(Date.now() + 5 * 6e4);
    await db.update(otpCodes).set({ consumed: true }).where(eq5(otpCodes.phone, phone));
    const [insertedOtp] = await db.insert(otpCodes).values({ phone, codeHash, salt, expiresAt }).returning({ id: otpCodes.id });
    let smsResult;
    try {
      smsResult = await sendKavenegarOtpSms(phone, code);
    } catch (smsErr) {
      await db.update(otpCodes).set({ consumed: true }).where(eq5(otpCodes.id, insertedOtp.id));
      console.error("Kavenegar OTP send failed:", smsErr);
      return res.status(502).json({
        error: smsErr instanceof Error ? smsErr.message : "\u0627\u0631\u0633\u0627\u0644 \u067E\u06CC\u0627\u0645\u06A9 \u062A\u0627\u06CC\u06CC\u062F \u0628\u0627 \u062E\u0637\u0627 \u0645\u0648\u0627\u062C\u0647 \u0634\u062F"
      });
    }
    const isSandbox = smsResult.mode === "sandbox";
    res.json({
      sent: true,
      phone,
      expiresInSeconds: 300,
      smsMode: smsResult.mode,
      ...isSandbox ? { sandboxCode: code } : {}
    });
  } catch (error) {
    console.error("OTP request error:", error);
    res.status(500).json({ error: "Failed to generate OTP code" });
  }
});
app.post("/api/auth/otp/verify", async (req, res) => {
  const rawPhone = typeof req.body?.phone === "string" ? req.body.phone : "";
  const code = typeof req.body?.code === "string" ? toEnglishDigits(req.body.code.trim()) : "";
  const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim().slice(0, 80) : void 0;
  const phone = normalizePhone(rawPhone);
  if (!phone || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: "Enter a valid phone number and 6-digit code" });
  }
  if (!checkOtpRateLimit(`verify:${req.ip}:${phone}`)) {
    return res.status(429).json({ error: "Too many verification attempts. Please wait a few minutes." });
  }
  try {
    await ensureDatabaseSeeded();
    const [otpRow] = await db.select().from(otpCodes).where(and3(eq5(otpCodes.phone, phone), eq5(otpCodes.consumed, false))).orderBy(desc(otpCodes.createdAt)).limit(1);
    if (!otpRow || otpRow.expiresAt < /* @__PURE__ */ new Date() || otpRow.attempts >= 5) {
      return res.status(401).json({ error: "OTP expired or invalid. Request a new code." });
    }
    const candidateHash = crypto3.scryptSync(code, otpRow.salt, 32);
    const storedHash = Buffer.from(otpRow.codeHash, "hex");
    if (candidateHash.length !== storedHash.length || !crypto3.timingSafeEqual(candidateHash, storedHash)) {
      await db.update(otpCodes).set({ attempts: sql`${otpCodes.attempts} + 1` }).where(and3(eq5(otpCodes.id, otpRow.id), lt(otpCodes.attempts, 5)));
      return res.status(401).json({ error: "Incorrect verification code" });
    }
    await db.update(otpCodes).set({ consumed: true }).where(eq5(otpCodes.id, otpRow.id));
    const phoneUid = `phone:${phone}`;
    let [user] = await db.select().from(users).where(eq5(users.phone, phone)).limit(1);
    if (!user) {
      [user] = await db.select().from(users).where(eq5(users.uid, phoneUid)).limit(1);
    }
    if (!user) {
      const [created] = await db.insert(users).values({
        uid: phoneUid,
        email: `${phone.replace("+", "")}@phone.beautyt.local`,
        phone,
        displayName: displayName || phone,
        role: "user"
      }).returning();
      user = created;
    } else if (displayName && !user.displayName) {
      const [updated] = await db.update(users).set({ displayName }).where(eq5(users.id, user.id)).returning();
      user = updated;
    }
    const token = signOtpSessionToken(user.uid);
    setOtpAuthCookie(req, res, token);
    res.json({ token, user: serializeUserForClient(user) });
  } catch (error) {
    console.error("OTP verify error:", error);
    res.status(500).json({ error: "Failed to verify OTP code" });
  }
});
app.post("/api/auth/logout", (req, res) => {
  clearOtpAuthCookie(req, res);
  clearAdminAuthCookie(req, res);
  res.json({ ok: true });
});
app.get("/api/me", requireAuth, async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const user = req.dbUser;
    const [profile] = await db.select().from(skinProfiles).where(eq5(skinProfiles.userId, user.id)).limit(1);
    res.json({ user: serializeUserForClient(user), skinProfile: profile || null });
  } catch (error) {
    console.error("Failed to fetch user profile:", error);
    res.status(500).json({ error: "Failed to load profile" });
  }
});
var updateUserPrefsSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  phone: z.string().min(8).max(25).optional(),
  preferredLanguage: z.enum(["en", "fa"]).optional(),
  preferredCurrency: z.enum(["USD", "IRR"]).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  privacyRetentionDays: z.number().int().min(1).max(365).optional(),
  consentAccepted: z.boolean().optional()
});
app.patch("/api/me", requireAuth, async (req, res) => {
  const parsed = updateUserPrefsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid preferences payload" });
  }
  try {
    const patchData = { ...parsed.data };
    if (parsed.data.phone) {
      const normalized = normalizePhone(parsed.data.phone);
      if (!normalized) {
        return res.status(400).json({ error: "Invalid phone number" });
      }
      patchData.phone = normalized;
    }
    const [updated] = await db.update(users).set(patchData).where(eq5(users.id, req.dbUser.id)).returning();
    res.json(serializeUserForClient(updated));
  } catch (error) {
    console.error("Failed to update preferences:", error);
    res.status(500).json({ error: "Failed to update preferences" });
  }
});
var avatarSettingsSchema = z.object({
  zoom: z.number().min(1).max(2.5).optional(),
  offsetX: z.number().min(0).max(100).optional(),
  offsetY: z.number().min(0).max(100).optional(),
  shape: z.enum(["circle", "squircle"]).optional(),
  ringStyle: z.enum(["rose", "pearl", "minimal"]).optional(),
  filter: z.enum(["natural", "warm", "mono"]).optional(),
  showInCommunity: z.boolean().optional(),
  preset: z.enum(["ultra", "balanced", "hd"]).optional(),
  originalBytes: z.number().int().positive().max(25e6).optional()
});
var updateAvatarSchema = z.object({
  imageDataUrl: z.string().min(32).max(4e5).optional(),
  settings: avatarSettingsSchema.optional()
});
app.put("/api/me/avatar", requireAuth, async (req, res) => {
  const parsed = updateAvatarSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid profile picture or settings payload" });
  }
  try {
    let nextAvatarUrl = req.dbUser.avatarUrl ?? null;
    const prevSettings = req.dbUser.avatarSettings ? normalizeAvatarSettings(req.dbUser.avatarSettings) : normalizeAvatarSettings();
    let compressedBytes = prevSettings.compressedBytes;
    if (parsed.data.imageDataUrl) {
      let validated;
      try {
        validated = parseAndValidateAvatarDataUrl(parsed.data.imageDataUrl);
      } catch (validationErr) {
        return res.status(400).json({
          error: validationErr instanceof Error ? validationErr.message : "Invalid profile picture image"
        });
      }
      nextAvatarUrl = validated.normalizedDataUrl;
      compressedBytes = validated.byteLength;
    }
    const mergedSettings = normalizeAvatarSettings({
      ...prevSettings,
      ...parsed.data.settings || {},
      ...compressedBytes ? { compressedBytes } : {},
      version: Date.now()
    });
    const [updated] = await db.update(users).set({
      avatarUrl: nextAvatarUrl,
      avatarSettings: mergedSettings
    }).where(eq5(users.id, req.dbUser.id)).returning();
    invalidateProductEngagementCache();
    res.json({ user: serializeUserForClient(updated) });
  } catch (error) {
    console.error("Update avatar error:", error);
    res.status(500).json({ error: "Failed to save profile picture" });
  }
});
app.delete("/api/me/avatar", requireAuth, async (req, res) => {
  try {
    const prevSettings = req.dbUser.avatarSettings ? normalizeAvatarSettings(req.dbUser.avatarSettings) : normalizeAvatarSettings();
    const cleanedSettings = {
      zoom: 1,
      offsetX: 50,
      offsetY: 50,
      shape: prevSettings.shape,
      ringStyle: prevSettings.ringStyle,
      filter: "natural",
      showInCommunity: prevSettings.showInCommunity,
      preset: prevSettings.preset,
      version: Date.now()
    };
    const [updated] = await db.update(users).set({
      avatarUrl: null,
      avatarSettings: cleanedSettings
    }).where(eq5(users.id, req.dbUser.id)).returning();
    invalidateProductEngagementCache();
    res.json({ user: serializeUserForClient(updated) });
  } catch (error) {
    console.error("Delete avatar error:", error);
    res.status(500).json({ error: "Failed to reset profile picture" });
  }
});
app.get("/api/users/:id/avatar", optionalAuth, async (req, res) => {
  const targetUserId = Number(req.params.id);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ error: "Invalid user ID" });
  }
  try {
    const [target] = await db.select({
      id: users.id,
      avatarUrl: users.avatarUrl,
      avatarSettings: users.avatarSettings
    }).from(users).where(eq5(users.id, targetUserId)).limit(1);
    if (!target || !target.avatarUrl) {
      return res.status(404).json({ error: "Avatar not set" });
    }
    const settings = target.avatarSettings ? normalizeAvatarSettings(target.avatarSettings) : null;
    const isOwnerOrAdmin = req.dbUser?.id === target.id || req.dbUser?.role === "admin";
    if (settings && settings.showInCommunity === false && !isOwnerOrAdmin) {
      return res.status(404).json({ error: "Avatar hidden" });
    }
    const decoded = decodeStoredAvatarBuffer(target.avatarUrl);
    if (!decoded) {
      return res.status(404).json({ error: "Avatar unavailable" });
    }
    const hasVersion = typeof req.query.v === "string" && req.query.v.trim().length > 0;
    res.setHeader("Content-Type", decoded.mimeType);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader(
      "Cache-Control",
      settings?.showInCommunity === false ? "private, no-store" : hasVersion ? "public, max-age=31536000, immutable" : "public, max-age=300, stale-while-revalidate=600"
    );
    return res.send(decoded.buffer);
  } catch (error) {
    console.error("Serve user avatar error:", error);
    return res.status(500).json({ error: "Failed to serve avatar" });
  }
});
var addressSchema = z.object({
  label: z.string().min(1).max(40).default("Home"),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(30),
  address: z.string().min(5).max(300),
  province: z.string().max(80).default(""),
  city: z.string().min(2).max(80),
  postalCode: z.string().min(3).max(20),
  isDefault: z.boolean().default(false)
});
app.get("/api/addresses", requireAuth, async (req, res) => {
  try {
    const rows = await db.select().from(savedAddresses).where(eq5(savedAddresses.userId, req.dbUser.id)).orderBy(desc(savedAddresses.isDefault), desc(savedAddresses.id));
    res.json(rows);
  } catch (error) {
    console.error("Addresses fetch error:", error);
    res.status(500).json({ error: "Failed to load addresses" });
  }
});
app.post("/api/addresses", requireAuth, async (req, res) => {
  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid address fields" });
  try {
    const userId = req.dbUser.id;
    const existing = await db.select({ id: savedAddresses.id }).from(savedAddresses).where(eq5(savedAddresses.userId, userId));
    const shouldBeDefault = parsed.data.isDefault || existing.length === 0;
    if (shouldBeDefault) {
      await db.update(savedAddresses).set({ isDefault: false }).where(eq5(savedAddresses.userId, userId));
    }
    const [created] = await db.insert(savedAddresses).values({ userId, ...parsed.data, isDefault: shouldBeDefault }).returning();
    res.json(created);
  } catch (error) {
    console.error("Address create error:", error);
    res.status(500).json({ error: "Failed to save address" });
  }
});
app.patch("/api/addresses/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = addressSchema.partial().safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    return res.status(400).json({ error: "Invalid address update" });
  }
  try {
    const userId = req.dbUser.id;
    if (parsed.data.isDefault) {
      await db.update(savedAddresses).set({ isDefault: false }).where(eq5(savedAddresses.userId, userId));
    }
    const [updated] = await db.update(savedAddresses).set(parsed.data).where(and3(eq5(savedAddresses.id, id), eq5(savedAddresses.userId, userId))).returning();
    if (!updated) return res.status(404).json({ error: "Address not found" });
    res.json(updated);
  } catch (error) {
    console.error("Address update error:", error);
    res.status(500).json({ error: "Failed to update address" });
  }
});
app.delete("/api/addresses/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid address ID" });
  try {
    await db.delete(savedAddresses).where(and3(eq5(savedAddresses.id, id), eq5(savedAddresses.userId, req.dbUser.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error("Address delete error:", error);
    res.status(500).json({ error: "Failed to delete address" });
  }
});
var skinProfileSchema = z.object({
  skinType: z.enum(["dry", "oily", "combination", "normal", "sensitive"]),
  oilyAreas: z.array(z.string()).default([]),
  dryAreas: z.array(z.string()).default([]),
  sensitivityLevel: z.enum(["low", "moderate", "high"]),
  concerns: z.array(z.string()).default([]),
  currentProducts: z.string().max(1e3).default(""),
  productReactions: z.string().max(1e3).default(""),
  allergies: z.array(z.string()).default([]),
  sunscreenHabit: z.enum(["daily", "sometimes", "rarely", "never"]).default("sometimes"),
  goals: z.array(z.string()).default([]),
  isPregnant: z.boolean().default(false),
  isBreastfeeding: z.boolean().default(false),
  activeMedications: z.string().max(500).default(""),
  budgetMin: z.number().int().min(0).max(5e8).default(2e6),
  budgetPreferred: z.number().int().min(0).max(5e8).default(65e5),
  budgetMax: z.number().int().min(0).max(5e8).default(12e6),
  routineTier: z.enum(["basic", "balanced", "advanced"]).default("balanced")
});
app.put("/api/profile", requireAuth, async (req, res) => {
  const parsed = skinProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid skin profile details" });
  }
  try {
    const userId = req.dbUser.id;
    const [saved] = await db.insert(skinProfiles).values({ userId, ...parsed.data }).onConflictDoUpdate({
      target: skinProfiles.userId,
      set: { ...parsed.data, updatedAt: /* @__PURE__ */ new Date() }
    }).returning();
    res.json(saved);
  } catch (error) {
    console.error("Failed to save skin profile:", error);
    res.status(500).json({ error: "Failed to save skin profile" });
  }
});
async function buildFullUserBeautyContext(userId) {
  const [profile] = await db.select().from(skinProfiles).where(eq5(skinProfiles.userId, userId)).limit(1);
  const [latestAssessment] = await db.select().from(assessments).where(eq5(assessments.userId, userId)).orderBy(desc(assessments.createdAt)).limit(1);
  const [activeRoutine] = await db.select().from(routines).where(and3(eq5(routines.userId, userId), eq5(routines.isActive, true))).orderBy(desc(routines.createdAt)).limit(1);
  let activeSteps = [];
  if (activeRoutine) {
    const joined = await db.select({ step: routineSteps, product: products }).from(routineSteps).innerJoin(products, eq5(routineSteps.productId, products.id)).where(eq5(routineSteps.routineId, activeRoutine.id));
    activeSteps = joined.map((j) => ({
      period: j.step.period,
      scheduledTime: j.step.scheduledTime,
      product: j.product
    }));
  }
  const recentJourney = await db.select().from(skinJourneyEntries).where(eq5(skinJourneyEntries.userId, userId)).orderBy(desc(skinJourneyEntries.createdAt)).limit(3);
  const recentTrackingCheckins = await db.select({
    id: skinProgressCheckins.id,
    sequenceNumber: skinProgressCheckins.sequenceNumber,
    isBaseline: skinProgressCheckins.isBaseline,
    overallScoreBefore: skinProgressCheckins.overallScoreBefore,
    overallScoreAfter: skinProgressCheckins.overallScoreAfter,
    overallChangePercent: skinProgressCheckins.overallChangePercent,
    metrics: skinProgressCheckins.metrics,
    summaryFa: skinProgressCheckins.summaryFa,
    routineSuggestionFa: skinProgressCheckins.routineSuggestionFa,
    isApproximate: skinProgressCheckins.isApproximate,
    createdAt: skinProgressCheckins.createdAt
  }).from(skinProgressCheckins).where(eq5(skinProgressCheckins.userId, userId)).orderBy(desc(skinProgressCheckins.createdAt)).limit(5);
  const profileSummary = profile ? `Skin type: ${profile.skinType}, Sensitivity: ${profile.sensitivityLevel}, Concerns: ${profile.concerns.join(", ") || "none"}, Current products: ${profile.currentProducts || "none"}, Reactions: ${profile.productReactions || "none"}, Allergies: ${profile.allergies.join(", ") || "none"}, Sunscreen habit: ${profile.sunscreenHabit}, Pregnant: ${profile.isPregnant}, Breastfeeding: ${profile.isBreastfeeding}, Tier: ${profile.routineTier}` : "No questionnaire saved yet.";
  const visualObservationsSummary = latestAssessment && latestAssessment.visualObservations.length > 0 ? `Scan summary: ${latestAssessment.aiSummaryEn} | Observations: ${JSON.stringify(latestAssessment.visualObservations)}` : "No recent facial/scalp photographs analyzed yet.";
  const activeRoutineSummary = activeSteps.length > 0 ? activeSteps.map(
    (s) => `${s.period} (${s.scheduledTime}): ${s.product.nameEn} [${s.product.category}, actives: ${s.product.activeIngredients.map((a) => `${a.name} ${a.concentration}`).join(", ")}]`
  ).join("; ") : "No active routine saved yet.";
  const journeySummary = recentJourney.length > 0 ? recentJourney.map((j) => `${j.entryDate} (tolerance ${j.toleranceScore}/5, adherence ${j.adherencePercent}%): ${j.reportedChangesEn}`).join(" | ") : "No skin journey check-ins recorded yet.";
  const skinTrackingSummary = recentTrackingCheckins.length > 0 ? recentTrackingCheckins.map((c) => {
    const topMetrics = (c.metrics || []).map((m) => `${m.label_fa}: ${m.score_after}/100 (${m.change_percent >= 0 ? "+" : ""}${m.change_percent}%, ${m.direction})`).join("\u060C ");
    return `Check-in #${c.sequenceNumber} (${new Date(c.createdAt).toISOString().slice(0, 10)}${c.isBaseline ? ", baseline" : ""}${c.isApproximate ? ", approximate" : ""}): overall ${c.overallScoreBefore ?? c.overallScoreAfter} -> ${c.overallScoreAfter} (${c.overallChangePercent >= 0 ? "+" : ""}${c.overallChangePercent}%). Metrics: [${topMetrics}]. Summary: ${c.summaryFa}${c.routineSuggestionFa ? ` | Suggested adjustment: ${c.routineSuggestionFa}` : ""}`;
  }).join("\n") : "No weekly photo tracking check-ins submitted yet.";
  return {
    profile: profile || null,
    latestAssessment: latestAssessment || null,
    activeRoutine: activeRoutine || null,
    activeSteps,
    recentJourney,
    recentTrackingCheckins,
    profileSummary,
    visualObservationsSummary,
    activeRoutineSummary,
    journeySummary,
    skinTrackingSummary
  };
}
var visionSchema = z.object({
  images: z.array(
    z.object({
      angle: z.enum(["front", "left", "right"]),
      base64Data: z.string().min(50),
      mimeType: z.enum(["image/jpeg", "image/png", "image/webp"])
    })
  ).min(1).max(3),
  notes: z.string().max(500).optional()
});
app.post("/api/ai/vision-analyze", requireAuth, aiRateLimit, async (req, res) => {
  const parsed = visionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid facial image payload" });
  }
  try {
    const result = await analyzeFacialImagesWithGemini(
      req.dbUser.id,
      parsed.data.images,
      parsed.data.notes
    );
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: "vision_analysis",
      resource: "assessment"
    });
    res.json(result);
  } catch (error) {
    console.error("Vision AI analysis error:", error);
    res.status(502).json({
      error: error instanceof Error ? error.message : "Facial observation service failed"
    });
  }
});
var generateRoutineSchema = z.object({
  profile: skinProfileSchema,
  visualAnalysis: z.object({
    hasImages: z.boolean().default(false),
    imageQuality: z.any().optional(),
    observations: z.array(z.any()).default([]),
    limitationsEn: z.string().optional(),
    limitationsFa: z.string().optional()
  }).optional()
});
app.post("/api/assessments/generate-routine", requireAuth, aiRateLimit, async (req, res) => {
  const parsed = generateRoutineSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid assessment input" });
  }
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser.id;
    const { profile, visualAnalysis } = parsed.data;
    await db.insert(skinProfiles).values({ userId, ...profile }).onConflictDoUpdate({
      target: skinProfiles.userId,
      set: { ...profile, updatedAt: /* @__PURE__ */ new Date() }
    });
    const catalog = await db.select().from(products);
    const plan = evaluateDeterministicSafetyAndProducts(profile, catalog);
    const orderedSelection = [];
    if (plan.selectedProducts.cleanser) {
      orderedSelection.push({
        product: plan.selectedProducts.cleanser,
        period: "morning",
        stepOrder: 1,
        scheduledTime: "07:30"
      });
      orderedSelection.push({
        product: plan.selectedProducts.cleanser,
        period: "evening",
        stepOrder: 1,
        scheduledTime: "21:15"
      });
    }
    if (plan.selectedProducts.toner) {
      orderedSelection.push({
        product: plan.selectedProducts.toner,
        period: "morning",
        stepOrder: 2,
        scheduledTime: "07:32"
      });
      orderedSelection.push({
        product: plan.selectedProducts.toner,
        period: "evening",
        stepOrder: 2,
        scheduledTime: "21:17"
      });
    }
    if (plan.selectedProducts.serum) {
      orderedSelection.push({
        product: plan.selectedProducts.serum,
        period: "morning",
        stepOrder: 3,
        scheduledTime: "07:34"
      });
    }
    if (plan.selectedProducts.treatment) {
      orderedSelection.push({
        product: plan.selectedProducts.treatment,
        period: "evening",
        stepOrder: 3,
        scheduledTime: "21:20"
      });
    }
    if (plan.selectedProducts.moisturizer) {
      orderedSelection.push({
        product: plan.selectedProducts.moisturizer,
        period: "morning",
        stepOrder: 4,
        scheduledTime: "07:37"
      });
      orderedSelection.push({
        product: plan.selectedProducts.moisturizer,
        period: "evening",
        stepOrder: 4,
        scheduledTime: "21:24"
      });
    }
    if (plan.selectedProducts.sunscreen) {
      orderedSelection.push({
        product: plan.selectedProducts.sunscreen,
        period: "morning",
        stepOrder: 5,
        scheduledTime: "07:40"
      });
    }
    if (plan.selectedProducts.mask) {
      orderedSelection.push({
        product: plan.selectedProducts.mask,
        period: "weekly",
        stepOrder: 1,
        scheduledTime: "21:30"
      });
    }
    if (plan.selectedProducts.hairCare) {
      orderedSelection.push({
        product: plan.selectedProducts.hairCare,
        period: plan.selectedProducts.hairCare.category === "hair_masks" || plan.selectedProducts.hairCare.category === "scalp_care" ? "weekly" : "evening",
        stepOrder: plan.selectedProducts.hairCare.category === "hair_masks" || plan.selectedProducts.hairCare.category === "scalp_care" ? 2 : 5,
        scheduledTime: "21:28"
      });
    }
    const uniqueSelectedProducts = Array.from(
      new Map(orderedSelection.map((item) => [item.product.id, item.product])).values()
    );
    const visualSummaryText = visualAnalysis?.hasImages && visualAnalysis.observations.length > 0 ? JSON.stringify(visualAnalysis.observations) : "Questionnaire-only assessment (no photographs provided)";
    let aiCopy = {};
    try {
      aiCopy = await synthesizeRoutineExplanations(
        userId,
        profile,
        uniqueSelectedProducts,
        visualSummaryText
      );
    } catch (aiErr) {
      console.warn("Routine AI synthesis fell back to deterministic profile-grounded copy:", aiErr);
      const skinLabelsFa = {
        dry: "\u062E\u0634\u06A9",
        oily: "\u0686\u0631\u0628",
        combination: "\u0645\u062E\u062A\u0644\u0637",
        normal: "\u0646\u0631\u0645\u0627\u0644",
        sensitive: "\u062D\u0633\u0627\u0633"
      };
      const concernLabelsEn = {
        acne: "blemishes & excess sebum",
        dark_spots: "dark spots",
        post_acne_marks: "post-acne marks",
        redness: "visible redness",
        uneven_tone: "uneven tone",
        pores: "visible pores",
        texture: "uneven texture",
        dryness: "dryness & dehydration",
        hair_thinning: "hair thinning",
        scalp_oiliness: "scalp oiliness",
        scalp_dryness: "scalp dryness",
        hair_damage: "hair fiber damage"
      };
      const concernLabelsFa = {
        acne: "\u062C\u0648\u0634 \u0648 \u0686\u0631\u0628\u06CC \u0627\u0636\u0627\u0641\u0647",
        dark_spots: "\u0644\u06A9\u200C\u0647\u0627\u06CC \u062A\u06CC\u0631\u0647",
        post_acne_marks: "\u062C\u0627\u06CC \u062C\u0648\u0634",
        redness: "\u0642\u0631\u0645\u0632\u06CC \u0648 \u0627\u0644\u062A\u0647\u0627\u0628",
        uneven_tone: "\u0646\u0627\u0647\u0645\u0648\u0627\u0631\u06CC \u0631\u0646\u06AF \u067E\u0648\u0633\u062A",
        pores: "\u0645\u0646\u0627\u0641\u0630 \u0628\u0627\u0632",
        texture: "\u0646\u0627\u0647\u0645\u0648\u0627\u0631\u06CC \u0628\u0627\u0641\u062A \u067E\u0648\u0633\u062A",
        dryness: "\u062E\u0634\u06A9\u06CC \u0648 \u06A9\u0645\u200C\u0622\u0628\u06CC",
        hair_thinning: "\u06A9\u0645\u200C\u067E\u0634\u062A\u06CC \u0645\u0648",
        scalp_oiliness: "\u0686\u0631\u0628\u06CC \u06A9\u0641 \u0633\u0631",
        scalp_dryness: "\u062E\u0634\u06A9\u06CC \u06A9\u0641 \u0633\u0631",
        hair_damage: "\u0622\u0633\u06CC\u0628\u200C\u062F\u06CC\u062F\u06AF\u06CC \u0633\u0627\u0642\u0647 \u0645\u0648"
      };
      const tierLabelsEn = {
        basic: "essential",
        balanced: "balanced",
        advanced: "comprehensive"
      };
      const tierLabelsFa = {
        basic: "\u067E\u0627\u06CC\u0647 \u0648 \u0645\u0644\u0627\u06CC\u0645",
        balanced: "\u0645\u062A\u0639\u0627\u062F\u0644 \u0631\u0648\u0632\u0627\u0646\u0647",
        advanced: "\u062C\u0627\u0645\u0639 \u0648 \u062A\u062E\u0635\u0635\u06CC"
      };
      const skinEn = profile.skinType || "balanced";
      const skinFa = skinLabelsFa[profile.skinType] || "\u0646\u0631\u0645\u0627\u0644";
      const concernsEnText = profile.concerns.length > 0 ? profile.concerns.map((c) => concernLabelsEn[c] || c.replace(/_/g, " ")).join(", ") : "daily barrier maintenance";
      const concernsFaText = profile.concerns.length > 0 ? profile.concerns.map((c) => concernLabelsFa[c] || c.replace(/_/g, " ")).join("\u060C ") : "\u062D\u0641\u0638 \u0633\u0644\u0627\u0645\u062A \u0633\u062F \u062F\u0641\u0627\u0639\u06CC \u067E\u0648\u0633\u062A";
      const safetyExtrasEn = [];
      const safetyExtrasFa = [];
      if (profile.isPregnant || profile.isBreastfeeding) {
        safetyExtrasEn.push("Pregnancy/breastfeeding safety screening excluded incompatible actives.");
        safetyExtrasFa.push("\u0641\u06CC\u0644\u062A\u0631 \u0627\u06CC\u0645\u0646\u06CC \u0628\u0627\u0631\u062F\u0627\u0631\u06CC \u0648 \u0634\u06CC\u0631\u062F\u0647\u06CC \u0631\u0648\u06CC \u062A\u0645\u0627\u0645 \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0627\u0639\u0645\u0627\u0644 \u0634\u062F\u0647 \u0648 \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u0646\u0627\u0645\u0646\u0627\u0633\u0628 \u062D\u0630\u0641 \u0634\u062F\u0647\u200C\u0627\u0646\u062F.");
      }
      if (profile.sensitivityLevel === "high") {
        safetyExtrasEn.push("High-sensitivity barrier rules prioritized gentle formulations.");
        safetyExtrasFa.push("\u0628\u0647 \u062F\u0644\u06CC\u0644 \u062D\u0633\u0627\u0633\u06CC\u062A \u0628\u0627\u0644\u0627\u06CC \u067E\u0648\u0633\u062A\u060C \u0641\u0631\u0645\u0648\u0644\u0627\u0633\u06CC\u0648\u0646\u200C\u0647\u0627\u06CC \u0645\u0644\u0627\u06CC\u0645 \u0648 \u0628\u062F\u0648\u0646 \u062A\u062D\u0631\u06CC\u06A9 \u0627\u0648\u0644\u0648\u06CC\u062A \u06AF\u0631\u0641\u062A\u0647\u200C\u0627\u0646\u062F.");
      }
      if (profile.allergies.length > 0) {
        safetyExtrasEn.push(`Screened against reported allergens (${profile.allergies.join(", ")}).`);
        safetyExtrasFa.push(`\u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u062D\u0633\u0627\u0633\u06CC\u062A\u200C\u0632\u0627\u06CC \u0627\u0639\u0644\u0627\u0645\u200C\u0634\u062F\u0647 (${profile.allergies.join("\u060C ")}) \u0627\u0632 \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0647\u0627 \u06A9\u0646\u0627\u0631 \u06AF\u0630\u0627\u0634\u062A\u0647 \u0634\u062F\u0647\u200C\u0627\u0646\u062F.`);
      }
      aiCopy = {
        summaryEn: `Your ${tierLabelsEn[profile.routineTier] || "personalized"} ${uniqueSelectedProducts.length}-product plan is tailored for ${skinEn} skin focusing on ${concernsEnText}. Each step was selected directly from verified in-stock Cafe Beauty formulas matching your safety criteria.`,
        summaryFa: `\u0631\u0648\u062A\u06CC\u0646 ${tierLabelsFa[profile.routineTier] || "\u0634\u062E\u0635\u06CC\u200C\u0633\u0627\u0632\u06CC\u200C\u0634\u062F\u0647"} \u0634\u0645\u0627 \u0628\u0627 ${uniqueSelectedProducts.length} \u0645\u062D\u0635\u0648\u0644 \u062A\u0627\u06CC\u06CC\u062F\u0634\u062F\u0647 \u0628\u0631\u0627\u06CC \u067E\u0648\u0633\u062A ${skinFa} \u0648 \u0628\u0627 \u062A\u0645\u0631\u06A9\u0632 \u0628\u0631 ${concernsFaText} \u0622\u0645\u0627\u062F\u0647 \u0634\u062F. \u062A\u0645\u0627\u0645 \u0645\u0631\u0627\u062D\u0644 \u0628\u0631 \u0627\u0633\u0627\u0633 \u0627\u06CC\u0645\u0646\u06CC\u060C \u0633\u0627\u0632\u06AF\u0627\u0631\u06CC \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u0648 \u0628\u0648\u062F\u062C\u0647 \u0627\u0646\u062A\u062E\u0627\u0628 \u0634\u062F\u0647\u200C\u0627\u0646\u062F.`,
        safetyNotesEn: [
          "Introduce one new product every 4\u20135 days on a small patch before full use, and apply broad-spectrum sunscreen every morning.",
          ...safetyExtrasEn
        ].join(" "),
        safetyNotesFa: [
          "\u0647\u0631 \u0645\u062D\u0635\u0648\u0644 \u062C\u062F\u06CC\u062F \u0631\u0627 \u0628\u0627 \u0641\u0627\u0635\u0644\u0647 \u06F4 \u062A\u0627 \u06F5 \u0631\u0648\u0632 \u0648 \u067E\u0633 \u0627\u0632 \u062A\u0633\u062A \u062D\u0633\u0627\u0633\u06CC\u062A \u0628\u0647 \u0631\u0648\u062A\u06CC\u0646 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646\u06CC\u062F \u0648 \u0647\u0631 \u0635\u0628\u062D \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0628\u0632\u0646\u06CC\u062F.",
          ...safetyExtrasFa
        ].join(" "),
        productExplanations: uniqueSelectedProducts.map((p) => {
          const activesNames = p.activeIngredients.map((a) => `${a.name}${a.concentration ? ` (${a.concentration})` : ""}`).join(", ");
          const matchedConcernsFa = p.intendedConcerns.filter((c) => profile.concerns.includes(c)).map((c) => concernLabelsFa[c] || c.replace(/_/g, " "));
          const matchedConcernsEn = p.intendedConcerns.filter((c) => profile.concerns.includes(c)).map((c) => concernLabelsEn[c] || c.replace(/_/g, " "));
          return {
            sku: p.sku,
            whySelectedEn: `${p.nameEn} was matched for your ${skinEn} skin${matchedConcernsEn.length > 0 ? ` to support ${matchedConcernsEn.join(", ")}` : ""}${activesNames ? ` with ${activesNames}` : ""}.`,
            whySelectedFa: `\u0645\u062D\u0635\u0648\u0644 \xAB${p.nameFa}\xBB \u0645\u062A\u0646\u0627\u0633\u0628 \u0628\u0627 \u067E\u0648\u0633\u062A ${skinFa}${matchedConcernsFa.length > 0 ? ` \u0648 \u0628\u0631\u0627\u06CC \u0628\u0647\u0628\u0648\u062F ${matchedConcernsFa.join(" \u0648 ")}` : ""}${activesNames ? ` \u0628\u0627 \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u0641\u0639\u0627\u0644 ${activesNames}` : ""} \u0627\u0646\u062A\u062E\u0627\u0628 \u0634\u062F\u0647 \u0627\u0633\u062A.`
          };
        })
      };
    }
    const retentionDays = req.dbUser.privacyRetentionDays || 30;
    const expiresAt = new Date(Date.now() + retentionDays * 864e5);
    const [savedAssessment] = await db.insert(assessments).values({
      userId,
      type: visualAnalysis?.hasImages ? "consultation" : "consultation",
      hasImages: Boolean(visualAnalysis?.hasImages),
      imageQualitySummary: visualAnalysis?.imageQuality || null,
      visualObservations: visualAnalysis?.observations || [],
      limitationsEn: visualAnalysis?.limitationsEn || "Cosmetic consultation only. Observations do not measure internal hydration, sebum, or diagnose skin conditions.",
      limitationsFa: visualAnalysis?.limitationsFa || "\u0627\u06CC\u0646 \u0627\u0631\u0632\u06CC\u0627\u0628\u06CC \u0635\u0631\u0641\u0627\u064B \u0645\u0634\u0627\u0648\u0631\u0647 \u0645\u0631\u0627\u0642\u0628\u062A \u0627\u0632 \u067E\u0648\u0633\u062A \u0627\u0633\u062A \u0648 \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u062A\u0634\u062E\u06CC\u0635 \u067E\u0632\u0634\u06A9\u06CC \u06CC\u0627 \u0627\u0646\u062F\u0627\u0632\u0647\u200C\u06AF\u06CC\u0631\u06CC \u0628\u0627\u0644\u06CC\u0646\u06CC \u0646\u06CC\u0633\u062A.",
      aiSummaryEn: aiCopy.summaryEn || "Your personalized gentle skincare routine is ready.",
      aiSummaryFa: aiCopy.summaryFa || "\u0631\u0648\u062A\u06CC\u0646 \u0645\u0631\u0627\u0642\u0628\u062A\u06CC \u0634\u062E\u0635\u06CC\u200C\u0633\u0627\u0632\u06CC\u200C\u0634\u062F\u0647 \u0634\u0645\u0627 \u0628\u0627 \u062A\u0645\u0631\u06A9\u0632 \u0628\u0631 \u0633\u0644\u0627\u0645\u062A \u0633\u062F \u067E\u0648\u0633\u062A\u06CC \u0622\u0645\u0627\u062F\u0647 \u0634\u062F.",
      questionnaireSnapshot: profile,
      redFlagsDetected: plan.redFlagsDetected,
      expiresAt
    }).returning();
    await db.update(routines).set({ isActive: false }).where(eq5(routines.userId, userId));
    const tierTitles = {
      basic: { en: "Essential Barrier Plan", fa: "\u0631\u0648\u062A\u06CC\u0646 \u067E\u0627\u06CC\u0647 \u0648 \u0636\u0631\u0648\u0631\u06CC \u0645\u062D\u0627\u0641\u0638\u062A \u067E\u0648\u0633\u062A" },
      balanced: { en: "Balanced Science Routine", fa: "\u0631\u0648\u062A\u06CC\u0646 \u0639\u0644\u0645\u06CC \u0645\u062A\u0639\u0627\u062F\u0644 \u0631\u0648\u0632\u0627\u0646\u0647" },
      advanced: { en: "Comprehensive Skin Renewal Plan", fa: "\u0631\u0648\u062A\u06CC\u0646 \u067E\u06CC\u0634\u0631\u0641\u062A\u0647 \u0648 \u062C\u0627\u0645\u0639 \u0628\u0627\u0632\u0633\u0627\u0632\u06CC \u067E\u0648\u0633\u062A" }
    };
    const [savedRoutine] = await db.insert(routines).values({
      userId,
      assessmentId: savedAssessment.id,
      titleEn: tierTitles[profile.routineTier]?.en || "Personalized Routine",
      titleFa: tierTitles[profile.routineTier]?.fa || "\u0631\u0648\u062A\u06CC\u0646 \u0634\u062E\u0635\u06CC\u200C\u0633\u0627\u0632\u06CC\u200C\u0634\u062F\u0647",
      tier: profile.routineTier,
      isActive: true,
      safetyNotesEn: aiCopy.safetyNotesEn || "Introduce one new product every 4\u20135 days and wear broad-spectrum sunscreen every morning.",
      safetyNotesFa: aiCopy.safetyNotesFa || "\u0647\u0631 \u0645\u062D\u0635\u0648\u0644 \u062C\u062F\u06CC\u062F \u0631\u0627 \u0628\u0627 \u0641\u0627\u0635\u0644\u0647 \u06F4 \u062A\u0627 \u06F5 \u0631\u0648\u0632 \u0648\u0627\u0631\u062F \u0631\u0648\u062A\u06CC\u0646 \u06A9\u0646\u06CC\u062F \u0648 \u0647\u0631 \u0635\u0628\u062D \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0628\u0632\u0646\u06CC\u062F.",
      weeklySchedule: plan.weeklySchedule
    }).returning();
    const explanationMap = new Map(
      (aiCopy.productExplanations || []).map(
        (item) => [
          item.sku,
          item
        ]
      )
    );
    if (orderedSelection.length > 0) {
      await db.insert(routineSteps).values(
        orderedSelection.map((item) => {
          const exp = explanationMap.get(item.product.sku);
          return {
            routineId: savedRoutine.id,
            productId: item.product.id,
            period: item.period,
            stepOrder: item.stepOrder,
            scheduledTime: item.scheduledTime,
            frequency: item.product.frequency,
            waitingSeconds: item.product.waitingSeconds,
            whySelectedEn: exp?.whySelectedEn || `Selected for ${profile.skinType} skin compatibility and targeted ingredient evidence.`,
            whySelectedFa: exp?.whySelectedFa || `\u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u0628\u0631 \u0627\u0633\u0627\u0633 \u0633\u0627\u0632\u06AF\u0627\u0631\u06CC \u0628\u0627 \u0646\u0648\u0639 \u067E\u0648\u0633\u062A \u0634\u0645\u0627 \u0648 \u0634\u0648\u0627\u0647\u062F \u0639\u0644\u0645\u06CC \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u0641\u0639\u0627\u0644.`,
            howToUseEn: `${item.product.quantityEn} \u2014 ${item.product.applicationMethodEn}`,
            howToUseFa: `${item.product.quantityFa} \u2014 ${item.product.applicationMethodFa}`,
            precautionsEn: item.product.warningsEn,
            precautionsFa: item.product.warningsFa
          };
        })
      );
    }
    const existingReminders = await db.select().from(reminders).where(eq5(reminders.userId, userId));
    if (existingReminders.length === 0) {
      await db.insert(reminders).values([
        {
          userId,
          category: "morning",
          titleEn: "Morning Skincare Routine",
          titleFa: "\u0631\u0648\u062A\u06CC\u0646 \u0645\u0631\u0627\u0642\u0628\u062A\u06CC \u0635\u0628\u062D",
          timeOfDay: "07:30",
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
          enabled: true
        },
        {
          userId,
          category: "sunscreen",
          titleEn: "Midday Sunscreen Reapplication",
          titleFa: "\u062A\u0645\u062F\u06CC\u062F \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0638\u0647\u0631",
          timeOfDay: "12:30",
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
          enabled: true
        },
        {
          userId,
          category: "evening",
          titleEn: "Evening Skincare Routine",
          titleFa: "\u0631\u0648\u062A\u06CC\u0646 \u0645\u0631\u0627\u0642\u0628\u062A\u06CC \u0634\u0628",
          timeOfDay: "21:15",
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
          enabled: true
        }
      ]);
    }
    res.json({
      assessment: savedAssessment,
      routine: savedRoutine,
      excludedReasons: plan.excludedReasons,
      totalCostUsd: plan.totalCostUsd,
      totalCostIrr: plan.totalCostIrr,
      withinBudget: plan.withinBudget
    });
  } catch (error) {
    console.error("Routine generation error:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to generate personalized routine"
    });
  }
});
app.get("/api/assessments", requireAuth, async (req, res) => {
  try {
    await db.delete(assessments).where(and3(eq5(assessments.userId, req.dbUser.id), lt(assessments.expiresAt, /* @__PURE__ */ new Date())));
    const rows = await db.select().from(assessments).where(eq5(assessments.userId, req.dbUser.id)).orderBy(desc(assessments.createdAt));
    res.json(rows);
  } catch (error) {
    console.error("Failed to fetch assessments:", error);
    res.status(500).json({ error: "Failed to load assessment history" });
  }
});
app.delete("/api/assessments", requireAuth, async (req, res) => {
  try {
    await db.delete(assessments).where(eq5(assessments.userId, req.dbUser.id));
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: "delete_assessments_gdpr",
      resource: "assessments"
    });
    res.json({ deleted: true });
  } catch (error) {
    console.error("Failed to delete assessments:", error);
    res.status(500).json({ error: "Failed to delete assessment data" });
  }
});
app.get("/api/ai/home-insights", requireAuth, aiRateLimit, async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser.id;
    const ctx = await buildFullUserBeautyContext(userId);
    const catalog = await db.select().from(products).where(and3(eq5(products.status, "active"), eq5(products.isAvailable, true)));
    const activeIds = new Set(ctx.activeSteps.map((s) => s.product.id));
    const safeCatalog = catalog.filter((p) => {
      if (activeIds.has(p.id)) return false;
      const fit = evaluateProductSafetyFit(
        ctx.profile,
        ctx.activeSteps.map((s) => s.product),
        p
      );
      return fit.status !== "avoid";
    });
    try {
      const aiResult = await synthesizeHomeInsightsWithGemini(userId, {
        profileSummary: ctx.profileSummary,
        visualObservationsSummary: ctx.visualObservationsSummary,
        activeRoutineSummary: ctx.activeRoutineSummary,
        journeySummary: ctx.journeySummary,
        availableCatalog: safeCatalog.map((p) => ({
          id: p.id,
          sku: p.sku,
          nameEn: p.nameEn,
          nameFa: p.nameFa,
          category: p.category,
          skinSuitability: p.skinSuitability,
          intendedConcerns: p.intendedConcerns,
          actives: p.activeIngredients.map((a) => ({ name: a.name, concentration: a.concentration }))
        }))
      });
      const validIds = new Set(safeCatalog.map((p) => p.id));
      const cleanRecs = Array.isArray(aiResult.recommendations) ? aiResult.recommendations.filter((r) => r.productId && validIds.has(Number(r.productId))).slice(0, 4) : [];
      return res.json({
        aiConnected: true,
        headlineEn: aiResult.headlineEn || "",
        headlineFa: aiResult.headlineFa || "",
        gaps: Array.isArray(aiResult.gaps) ? aiResult.gaps.slice(0, 4) : [],
        recommendations: cleanRecs
      });
    } catch {
      return res.json({
        aiConnected: false,
        headlineEn: "",
        headlineFa: "",
        gaps: [],
        recommendations: []
      });
    }
  } catch (error) {
    console.error("Home AI insights error:", error);
    res.status(500).json({ error: "Failed to analyze home insights" });
  }
});
app.post("/api/ai/product-fit", requireAuth, aiRateLimit, async (req, res) => {
  const parsed = z.object({ productId: z.number().int().positive() }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid product ID" });
  }
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser.id;
    const [prod] = await db.select().from(products).where(eq5(products.id, parsed.data.productId)).limit(1);
    if (!prod) return res.status(404).json({ error: "Product not found" });
    const ctx = await buildFullUserBeautyContext(userId);
    const safety = evaluateProductSafetyFit(
      ctx.profile,
      ctx.activeSteps.map((s) => s.product),
      prod
    );
    try {
      const aiFit = await evaluateProductFitWithGemini(
        userId,
        prod,
        `${ctx.profileSummary}
${ctx.visualObservationsSummary}
Active routine: ${ctx.activeRoutineSummary}`,
        safety
      );
      return res.json({
        status: safety.status,
        reasonsEn: safety.reasonsEn,
        reasonsFa: safety.reasonsFa,
        verdictEn: aiFit.verdictEn || safety.reasonsEn[0],
        verdictFa: aiFit.verdictFa || safety.reasonsFa[0],
        pairingTipEn: aiFit.pairingTipEn || prod.applicationMethodEn,
        pairingTipFa: aiFit.pairingTipFa || prod.applicationMethodFa
      });
    } catch {
      return res.json({
        status: safety.status,
        reasonsEn: safety.reasonsEn,
        reasonsFa: safety.reasonsFa,
        verdictEn: safety.reasonsEn.join(" "),
        verdictFa: safety.reasonsFa.join(" "),
        pairingTipEn: prod.applicationMethodEn,
        pairingTipFa: prod.applicationMethodFa
      });
    }
  } catch (error) {
    console.error("Product fit error:", error);
    res.status(500).json({ error: "Failed to evaluate product compatibility" });
  }
});
app.post("/api/ai/compare-products", optionalAuth, aiRateLimit, async (req, res) => {
  const parsed = z.object({
    productAId: z.number().int().positive(),
    productBId: z.number().int().positive()
  }).safeParse(req.body);
  if (!parsed.success || parsed.data.productAId === parsed.data.productBId) {
    return res.status(400).json({ error: "Select two distinct products to compare" });
  }
  try {
    await ensureDatabaseSeeded();
    const [prodA] = await db.select().from(products).where(eq5(products.id, parsed.data.productAId)).limit(1);
    const [prodB] = await db.select().from(products).where(eq5(products.id, parsed.data.productBId)).limit(1);
    if (!prodA || !prodB) {
      return res.status(404).json({ error: "One or both selected products were not found" });
    }
    const userId = req.dbUser?.id ?? null;
    let userContextSummary;
    let userProfileSnapshot = null;
    let fitA = null;
    let fitB = null;
    if (userId) {
      const ctx = await buildFullUserBeautyContext(userId);
      userProfileSnapshot = ctx.profile;
      userContextSummary = `${ctx.profileSummary}
${ctx.visualObservationsSummary}
Active routine: ${ctx.activeRoutineSummary}`;
      fitA = evaluateProductSafetyFit(
        ctx.profile,
        ctx.activeSteps.map((s) => s.product),
        prodA
      );
      fitB = evaluateProductSafetyFit(
        ctx.profile,
        ctx.activeSteps.map((s) => s.product),
        prodB
      );
    }
    const buildDescriptionSummary = (prod, lang) => {
      const longText = (lang === "fa" ? prod.longDescFa : prod.longDescEn)?.trim() || "";
      const shortText = (lang === "fa" ? prod.shortDescFa : prod.shortDescEn)?.trim() || "";
      const raw = longText || shortText;
      if (raw) {
        const clean = raw.replace(/\s+/g, " ").trim();
        return clean.length > 180 ? `${clean.slice(0, 177).trim()}\u2026` : clean;
      }
      const actives = prod.activeIngredients.map((a) => `${a.name} ${a.concentration}`.trim()).join(lang === "fa" ? "\u060C " : ", ");
      return lang === "fa" ? `\u0641\u0631\u0645\u0648\u0644\u0627\u0633\u06CC\u0648\u0646 \u062A\u062E\u0635\u0635\u06CC \u0628\u0631\u0646\u062F ${prod.brand} \u0628\u0627 \u062A\u0645\u0631\u06A9\u0632 \u0628\u0631 ${actives || prod.category} \u0628\u0631\u0627\u06CC ${prod.intendedConcerns.join(" \u0648 ") || "\u0645\u0631\u0627\u0642\u0628\u062A \u0631\u0648\u0632\u0627\u0646\u0647"}.` : `${prod.brand} formula featuring ${actives || prod.category} for ${prod.intendedConcerns.join(", ") || "daily care"}.`;
    };
    const buildDeterministicComparison = () => {
      const activesA = prodA.activeIngredients.map((a) => `${a.name} (${a.concentration})`).join("\u060C ") || prodA.category;
      const activesB = prodB.activeIngredients.map((a) => `${a.name} (${a.concentration})`).join("\u060C ") || prodB.category;
      const cheaperSide = prodA.priceIrr < prodB.priceIrr ? "A" : prodB.priceIrr < prodA.priceIrr ? "B" : "tie";
      let recommendedSide = "both";
      if (fitA && fitB) {
        if (fitA.status === "compatible" && fitB.status !== "compatible") recommendedSide = "A";
        else if (fitB.status === "compatible" && fitA.status !== "compatible") recommendedSide = "B";
        else if (fitA.status === "avoid" && fitB.status !== "avoid") recommendedSide = "B";
        else if (fitB.status === "avoid" && fitA.status !== "avoid") recommendedSide = "A";
        else if (prodA.category !== prodB.category) recommendedSide = "both";
        else recommendedSide = cheaperSide === "tie" ? "A" : cheaperSide;
      } else {
        recommendedSide = prodA.category !== prodB.category ? "both" : prodA.priceIrr <= prodB.priceIrr ? "A" : "B";
      }
      const skinLabelFa = {
        dry: "\u062E\u0634\u06A9",
        oily: "\u0686\u0631\u0628",
        combination: "\u0645\u062E\u062A\u0644\u0637",
        normal: "\u0646\u0631\u0645\u0627\u0644",
        sensitive: "\u062D\u0633\u0627\u0633"
      };
      const userSkinFa = userProfileSnapshot?.skinType ? skinLabelFa[userProfileSnapshot.skinType] || userProfileSnapshot.skinType : null;
      const userSkinEn = userProfileSnapshot?.skinType || null;
      const hairConcerns = (userProfileSnapshot?.concerns || []).filter(
        (c) => ["hair_thinning", "scalp_oiliness", "scalp_dryness", "hair_damage"].includes(c)
      );
      const profileNoteFa = userSkinFa ? `\u0628\u0627 \u062A\u0648\u062C\u0647 \u0628\u0647 \u067E\u0631\u0648\u0641\u0627\u06CC\u0644 \u067E\u0648\u0633\u062A ${userSkinFa}${hairConcerns.length > 0 ? " \u0648 \u0646\u06CC\u0627\u0632\u0647\u0627\u06CC \u0645\u0648 \u0648 \u06A9\u0641 \u0633\u0631 \u062B\u0628\u062A\u200C\u0634\u062F\u0647 \u0634\u0645\u0627" : ""}` : "\u0628\u0631 \u0627\u0633\u0627\u0633 \u0645\u0642\u0627\u06CC\u0633\u0647 \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u0648 \u062A\u0648\u0636\u06CC\u062D\u0627\u062A \u062A\u062E\u0635\u0635\u06CC \u062F\u0648 \u0645\u062D\u0635\u0648\u0644";
      const profileNoteEn = userSkinEn ? `Based on your ${userSkinEn} skin profile${hairConcerns.length > 0 ? " and recorded hair/scalp goals" : ""}` : "Based on both product descriptions and formulation profiles";
      return {
        summaryAFa: buildDescriptionSummary(prodA, "fa"),
        summaryAEn: buildDescriptionSummary(prodA, "en"),
        summaryBFa: buildDescriptionSummary(prodB, "fa"),
        summaryBEn: buildDescriptionSummary(prodB, "en"),
        abstractFa: `\u062F\u0631 \u0627\u06CC\u0646 \u0645\u0642\u0627\u06CC\u0633\u0647\u060C ${prodA.nameFa} \u0628\u0627 \u062A\u0645\u0631\u06A9\u0632 \u0628\u0631 ${activesA} \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 ${prodB.nameFa} \u0628\u0627 \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A ${activesB} \u0627\u0632 \u0646\u0638\u0631 \u062A\u0648\u0636\u06CC\u062D\u0627\u062A \u0641\u0631\u0645\u0648\u0644\u0627\u0633\u06CC\u0648\u0646\u060C \u0627\u06CC\u0645\u0646\u06CC \u0648 \u062A\u0646\u0627\u0633\u0628 \u0628\u0627 \u0645\u0634\u062E\u0635\u0627\u062A \u067E\u0648\u0633\u062A\u06CC \u0648 \u0645\u0648\u06CC\u06CC \u0634\u0645\u0627 \u0628\u0631\u0631\u0633\u06CC \u0634\u062F\u0647 \u0627\u0633\u062A.`,
        abstractEn: `${prodA.nameEn} (${activesA}) is compared side-by-side with ${prodB.nameEn} (${activesB}) across full product descriptions, profile fit, safety, and value.`,
        comparisonPoints: [
          {
            aspectFa: "\u0645\u0648\u0627\u062F \u0645\u0648\u062B\u0631\u0647 \u0648 \u0639\u0635\u0627\u0631\u0647 \u062A\u0648\u0636\u06CC\u062D\u0627\u062A",
            aspectEn: "Key Actives & Description Essence",
            productAFa: `${activesA} \u2014 ${(prodA.shortDescFa || prodA.longDescFa || "").slice(0, 75)}`,
            productAEn: `${activesA} \u2014 ${(prodA.shortDescEn || prodA.longDescEn || "").slice(0, 75)}`,
            productBFa: `${activesB} \u2014 ${(prodB.shortDescFa || prodB.longDescFa || "").slice(0, 75)}`,
            productBEn: `${activesB} \u2014 ${(prodB.shortDescEn || prodB.longDescEn || "").slice(0, 75)}`,
            winner: "tie"
          },
          {
            aspectFa: "\u062A\u0646\u0627\u0633\u0628 \u0628\u0627 \u0645\u0634\u062E\u0635\u0627\u062A \u067E\u0648\u0633\u062A \u0648 \u0645\u0648\u06CC \u0634\u0645\u0627",
            aspectEn: "Skin & Hair Profile Fit",
            productAFa: fitA ? `${prodA.skinSuitability.join("\u060C ")} (${fitA.reasonsFa[0] || ""})` : prodA.skinSuitability.join("\u060C ") || "\u0627\u0646\u0648\u0627\u0639 \u067E\u0648\u0633\u062A",
            productAEn: fitA ? `${prodA.skinSuitability.join(", ")} (${fitA.reasonsEn[0] || ""})` : prodA.skinSuitability.join(", ") || "All types",
            productBFa: fitB ? `${prodB.skinSuitability.join("\u060C ")} (${fitB.reasonsFa[0] || ""})` : prodB.skinSuitability.join("\u060C ") || "\u0627\u0646\u0648\u0627\u0639 \u067E\u0648\u0633\u062A",
            productBEn: fitB ? `${prodB.skinSuitability.join(", ")} (${fitB.reasonsEn[0] || ""})` : prodB.skinSuitability.join(", ") || "All types",
            winner: fitA?.status === "compatible" && fitB?.status !== "compatible" ? "A" : fitB?.status === "compatible" && fitA?.status !== "compatible" ? "B" : "tie"
          },
          {
            aspectFa: "\u0627\u062D\u062A\u06CC\u0627\u0637 \u0648 \u0627\u06CC\u0645\u0646\u06CC \u0645\u0635\u0631\u0641",
            aspectEn: "Safety & Precautions",
            productAFa: prodA.warningsFa || "\u0645\u0646\u0627\u0633\u0628 \u0645\u0635\u0631\u0641 \u0631\u0648\u062A\u06CC\u0646 \u0645\u0637\u0627\u0628\u0642 \u062F\u0633\u062A\u0648\u0631",
            productAEn: prodA.warningsEn || "Safe as directed",
            productBFa: prodB.warningsFa || "\u0645\u0646\u0627\u0633\u0628 \u0645\u0635\u0631\u0641 \u0631\u0648\u062A\u06CC\u0646 \u0645\u0637\u0627\u0628\u0642 \u062F\u0633\u062A\u0648\u0631",
            productBEn: prodB.warningsEn || "Safe as directed",
            winner: (prodA.contraindicatedFlags?.length || 0) < (prodB.contraindicatedFlags?.length || 0) ? "A" : (prodB.contraindicatedFlags?.length || 0) < (prodA.contraindicatedFlags?.length || 0) ? "B" : "tie"
          },
          {
            aspectFa: "\u0627\u0631\u0632\u0634 \u062E\u0631\u06CC\u062F \u0648 \u0642\u06CC\u0645\u062A",
            aspectEn: "Value & Pricing",
            productAFa: `${prodA.priceIrr.toLocaleString()} \u062A\u0648\u0645\u0627\u0646`,
            productAEn: `${prodA.priceIrr.toLocaleString()} Toman`,
            productBFa: `${prodB.priceIrr.toLocaleString()} \u062A\u0648\u0645\u0627\u0646`,
            productBEn: `${prodB.priceIrr.toLocaleString()} Toman`,
            winner: cheaperSide
          }
        ],
        detailedAnalysisFa: `${prodA.nameFa} \u0627\u0632 \u0628\u0631\u0646\u062F ${prodA.brand} \u0628\u0631\u0627\u06CC ${prodA.intendedConcerns.join(" \u0648 ") || "\u0645\u0631\u0627\u0642\u0628\u062A \u0631\u0648\u0632\u0627\u0646\u0647"} \u0641\u0631\u0645\u0648\u0644\u0647 \u0634\u062F\u0647\u060C \u062F\u0631 \u062D\u0627\u0644\u06CC \u06A9\u0647 ${prodB.nameFa} \u0627\u0632 \u0628\u0631\u0646\u062F ${prodB.brand} \u0628\u0627 \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A ${activesB} \u0639\u0645\u0644\u06A9\u0631\u062F \u0645\u062A\u0645\u0627\u06CC\u0632\u06CC \u062F\u0627\u0631\u062F. ${prodA.category === prodB.category ? "\u0628\u0647 \u062F\u0644\u06CC\u0644 \u0647\u0645\u200C\u067E\u0648\u0634\u0627\u0646\u06CC \u062F\u0633\u062A\u0647 \u0645\u062D\u0635\u0648\u0644\u060C \u0628\u0647\u062A\u0631 \u0627\u0633\u062A \u06CC\u06A9\u06CC \u0627\u0632 \u0627\u06CC\u0646 \u062F\u0648 \u0631\u0627 \u0628\u0631 \u0627\u0633\u0627\u0633 \u062A\u062D\u0645\u0644 \u067E\u0648\u0633\u062A\u06CC \u0648 \u0628\u0648\u062F\u062C\u0647 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F." : "\u0627\u0632 \u0622\u0646\u062C\u0627 \u06A9\u0647 \u0627\u06CC\u0646 \u062F\u0648 \u0645\u062D\u0635\u0648\u0644 \u062F\u0631 \u0645\u0631\u0627\u062D\u0644 \u0645\u062A\u0641\u0627\u0648\u062A\u06CC \u0627\u0632 \u0631\u0648\u062A\u06CC\u0646 \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u0646\u062F\u060C \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u0646\u062F \u0645\u06A9\u0645\u0644 \u06CC\u06A9\u062F\u06CC\u06AF\u0631 \u0628\u0627\u0634\u0646\u062F."}`,
        detailedAnalysisEn: `${prodA.nameEn} by ${prodA.brand} targets ${prodA.intendedConcerns.join(", ") || "daily care"}, whereas ${prodB.nameEn} by ${prodB.brand} delivers ${activesB}. ${prodA.category === prodB.category ? "Because both fill the same routine step, choosing one avoids active overlap." : "Because they cover complementary routine steps, they can pair together nicely."}`,
        conclusionFa: recommendedSide === "A" ? `${profileNoteFa}\u060C ${prodA.nameFa} \u0647\u0645\u200C\u062E\u0648\u0627\u0646\u06CC \u0628\u0627\u0644\u0627\u062A\u0631\u06CC \u0628\u0627 \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u0627\u06CC\u0645\u0646 \u0648 \u0646\u06CC\u0627\u0632\u0647\u0627\u06CC \u0641\u0639\u0644\u06CC \u0634\u0645\u0627 \u062F\u0627\u0631\u062F.` : recommendedSide === "B" ? `${profileNoteFa}\u060C ${prodB.nameFa} \u06AF\u0632\u06CC\u0646\u0647\u200C\u06CC \u0645\u0646\u0627\u0633\u0628\u200C\u062A\u0631 \u0648 \u0647\u0645\u200C\u062E\u0648\u0627\u0646\u200C\u062A\u0631\u06CC \u0628\u0631\u0627\u06CC \u0634\u0645\u0627\u0633\u062A.` : `${profileNoteFa}\u060C \u0647\u0631 \u062F\u0648 \u0645\u062D\u0635\u0648\u0644 \u0646\u0642\u0634 \u0645\u06A9\u0645\u0644 \u062F\u0627\u0631\u0646\u062F \u0648 \u062F\u0631 \u0635\u0648\u0631\u062A \u0646\u0628\u0648\u062F \u062D\u0633\u0627\u0633\u06CC\u062A \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u0627\u0632 \u0647\u0631 \u062F\u0648 \u062F\u0631 \u0632\u0645\u0627\u0646\u200C\u0647\u0627\u06CC \u0645\u0646\u0627\u0633\u0628 \u0631\u0648\u062A\u06CC\u0646 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u062F.`,
        conclusionEn: recommendedSide === "A" ? `${profileNoteEn}, ${prodA.nameEn} stands out as the safer, better-aligned choice.` : recommendedSide === "B" ? `${profileNoteEn}, ${prodB.nameEn} aligns better with your formulation needs.` : `${profileNoteEn}, both products complement distinct routine steps and pair cleanly together.`,
        recommendationFa: recommendedSide === "A" ? `\u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0646\u0647\u0627\u06CC\u06CC: ${prodA.nameFa}` : recommendedSide === "B" ? `\u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0646\u0647\u0627\u06CC\u06CC: ${prodB.nameFa}` : `\u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0646\u0647\u0627\u06CC\u06CC: \u062A\u0631\u06A9\u06CC\u0628 \u0645\u06A9\u0645\u0644 \u0647\u0631 \u062F\u0648 \u0645\u062D\u0635\u0648\u0644`,
        recommendationEn: recommendedSide === "A" ? `Top Pick: ${prodA.nameEn}` : recommendedSide === "B" ? `Top Pick: ${prodB.nameEn}` : `Top Pick: Pair both in complementary steps`,
        recommendedSide
      };
    };
    try {
      const aiResult = await compareProductsWithAi(
        userId,
        {
          id: prodA.id,
          nameEn: prodA.nameEn,
          nameFa: prodA.nameFa,
          brand: prodA.brand,
          category: prodA.category,
          originCountry: prodA.originCountry,
          priceIrr: prodA.priceIrr,
          priceUsd: prodA.priceUsd,
          activeIngredients: prodA.activeIngredients,
          fullIngredients: prodA.fullIngredients,
          skinSuitability: prodA.skinSuitability,
          intendedConcerns: prodA.intendedConcerns,
          contraindicatedFlags: prodA.contraindicatedFlags,
          shortDescEn: prodA.shortDescEn,
          shortDescFa: prodA.shortDescFa,
          longDescEn: prodA.longDescEn,
          longDescFa: prodA.longDescFa,
          applicationMethodEn: prodA.applicationMethodEn,
          applicationMethodFa: prodA.applicationMethodFa,
          quantityEn: prodA.quantityEn,
          quantityFa: prodA.quantityFa,
          frequency: prodA.frequency,
          warningsEn: prodA.warningsEn,
          warningsFa: prodA.warningsFa,
          safetyFitStatus: fitA?.status,
          safetyFitReasonsFa: fitA?.reasonsFa,
          safetyFitReasonsEn: fitA?.reasonsEn
        },
        {
          id: prodB.id,
          nameEn: prodB.nameEn,
          nameFa: prodB.nameFa,
          brand: prodB.brand,
          category: prodB.category,
          originCountry: prodB.originCountry,
          priceIrr: prodB.priceIrr,
          priceUsd: prodB.priceUsd,
          activeIngredients: prodB.activeIngredients,
          fullIngredients: prodB.fullIngredients,
          skinSuitability: prodB.skinSuitability,
          intendedConcerns: prodB.intendedConcerns,
          contraindicatedFlags: prodB.contraindicatedFlags,
          shortDescEn: prodB.shortDescEn,
          shortDescFa: prodB.shortDescFa,
          longDescEn: prodB.longDescEn,
          longDescFa: prodB.longDescFa,
          applicationMethodEn: prodB.applicationMethodEn,
          applicationMethodFa: prodB.applicationMethodFa,
          quantityEn: prodB.quantityEn,
          quantityFa: prodB.quantityFa,
          frequency: prodB.frequency,
          warningsEn: prodB.warningsEn,
          warningsFa: prodB.warningsFa,
          safetyFitStatus: fitB?.status,
          safetyFitReasonsFa: fitB?.reasonsFa,
          safetyFitReasonsEn: fitB?.reasonsEn
        },
        userContextSummary
      );
      const fallback = buildDeterministicComparison();
      return res.json({
        source: "ai",
        summaryAFa: aiResult.summaryAFa?.trim() || fallback.summaryAFa,
        summaryAEn: aiResult.summaryAEn?.trim() || fallback.summaryAEn,
        summaryBFa: aiResult.summaryBFa?.trim() || fallback.summaryBFa,
        summaryBEn: aiResult.summaryBEn?.trim() || fallback.summaryBEn,
        abstractFa: aiResult.abstractFa?.trim() || fallback.abstractFa,
        abstractEn: aiResult.abstractEn?.trim() || fallback.abstractEn,
        comparisonPoints: Array.isArray(aiResult.comparisonPoints) && aiResult.comparisonPoints.length > 0 ? aiResult.comparisonPoints : fallback.comparisonPoints,
        detailedAnalysisFa: aiResult.detailedAnalysisFa?.trim() || fallback.detailedAnalysisFa,
        detailedAnalysisEn: aiResult.detailedAnalysisEn?.trim() || fallback.detailedAnalysisEn,
        conclusionFa: aiResult.conclusionFa?.trim() || fallback.conclusionFa,
        conclusionEn: aiResult.conclusionEn?.trim() || fallback.conclusionEn,
        recommendationFa: aiResult.recommendationFa?.trim() || fallback.recommendationFa,
        recommendationEn: aiResult.recommendationEn?.trim() || fallback.recommendationEn,
        recommendedSide: aiResult.recommendedSide === "A" || aiResult.recommendedSide === "B" || aiResult.recommendedSide === "both" ? aiResult.recommendedSide : fallback.recommendedSide
      });
    } catch {
      return res.json({
        source: "clinical_engine",
        ...buildDeterministicComparison()
      });
    }
  } catch (error) {
    console.error("Compare products error:", error);
    res.status(500).json({ error: "Failed to compare products" });
  }
});
var chatSchema = z.object({
  message: z.string().min(1).max(1500),
  language: z.enum(["en", "fa"]).default("en"),
  history: z.array(
    z.object({
      role: z.enum(["user", "ai"]),
      text: z.string().min(1).max(1500)
    })
  ).max(12).optional().default([])
});
app.get("/api/ai/chat/history", requireAuth, async (req, res) => {
  try {
    const rows = await db.select({
      id: aiChatMessages.id,
      role: aiChatMessages.role,
      text: aiChatMessages.text,
      meta: aiChatMessages.meta,
      createdAt: aiChatMessages.createdAt
    }).from(aiChatMessages).where(eq5(aiChatMessages.userId, req.dbUser.id)).orderBy(asc2(aiChatMessages.createdAt), asc2(aiChatMessages.id)).limit(80);
    res.json(rows);
  } catch (error) {
    console.error("Load AI chat history error:", error);
    res.status(500).json({ error: "Failed to load chat history" });
  }
});
app.delete("/api/ai/chat/history", requireAuth, async (req, res) => {
  try {
    await db.delete(aiChatMessages).where(eq5(aiChatMessages.userId, req.dbUser.id));
    res.json({ cleared: true });
  } catch (error) {
    console.error("Clear AI chat history error:", error);
    res.status(500).json({ error: "Failed to clear chat history" });
  }
});
app.post("/api/ai/chat", requireAuth, aiRateLimit, async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid chat message" });
  }
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser.id;
    const ctx = await buildFullUserBeautyContext(userId);
    const catalog = await db.select({
      nameEn: products.nameEn,
      nameFa: products.nameFa,
      brand: products.brand,
      category: products.category,
      skinSuitability: products.skinSuitability,
      intendedConcerns: products.intendedConcerns,
      activeIngredients: products.activeIngredients,
      shortDescFa: products.shortDescFa,
      shortDescEn: products.shortDescEn,
      priceIrr: products.priceIrr
    }).from(products).where(and3(eq5(products.status, "active"), eq5(products.isAvailable, true)));
    let effectiveHistory = parsed.data.history;
    if (effectiveHistory.length === 0) {
      const recentStored = await db.select({ role: aiChatMessages.role, text: aiChatMessages.text }).from(aiChatMessages).where(eq5(aiChatMessages.userId, userId)).orderBy(desc(aiChatMessages.createdAt), desc(aiChatMessages.id)).limit(10);
      effectiveHistory = recentStored.reverse().map((m) => ({ role: m.role === "ai" ? "ai" : "user", text: m.text }));
    }
    const contextSummary = [
      `Profile: ${ctx.profileSummary}`,
      `Visual assessment: ${ctx.visualObservationsSummary}`,
      `Active routine: ${ctx.activeRoutineSummary}`,
      `Recent skin journey: ${ctx.journeySummary}`,
      `Weekly skin photo tracking history:
${ctx.skinTrackingSummary}`,
      `Available Cafe Beauty Skin & Hair Care Catalog:
${catalog.map(
        (c) => `- ${c.nameFa} / ${c.nameEn} (${c.brand}, ${c.category}, ${c.priceIrr.toLocaleString()} Toman) | Skin: ${c.skinSuitability.join(",")} | Concerns: ${c.intendedConcerns.join(",")} | Actives: ${c.activeIngredients.slice(0, 3).map((a) => `${a.name} ${a.concentration}`).join(", ")} | Summary: ${(parsed.data.language === "fa" ? c.shortDescFa : c.shortDescEn).slice(0, 100)}`
      ).join("\n")}`
    ].join("\n");
    const reply = await chatWithBeautyConsultant(
      userId,
      parsed.data.message,
      parsed.data.language,
      contextSummary,
      effectiveHistory
    );
    const [savedUserMsg] = await db.insert(aiChatMessages).values({ userId, role: "user", text: parsed.data.message }).returning();
    const [savedAiMsg] = await db.insert(aiChatMessages).values({ userId, role: "ai", text: reply }).returning();
    res.json({
      reply,
      userMessage: savedUserMsg,
      aiMessage: savedAiMsg
    });
  } catch (error) {
    console.error("AI chat error:", error);
    res.status(502).json({ error: error instanceof Error ? error.message : "AI assistant unavailable" });
  }
});
var scanIngredientsSchema = z.object({
  base64Data: z.string().optional(),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]).optional(),
  manualIngredientsText: z.string().max(4e3).optional()
});
app.post("/api/ai/scan-ingredients", requireAuth, aiRateLimit, async (req, res) => {
  const parsed = scanIngredientsSchema.safeParse(req.body);
  if (!parsed.success || !parsed.data.base64Data && !parsed.data.manualIngredientsText) {
    return res.status(400).json({ error: "Provide an ingredient label image or ingredient text" });
  }
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser.id;
    const activeRoutineRows = await db.select().from(routines).where(and3(eq5(routines.userId, userId), eq5(routines.isActive, true))).limit(1);
    const activeActives = [];
    if (activeRoutineRows.length > 0) {
      const steps = await db.select({ activeIngredients: products.activeIngredients }).from(routineSteps).innerJoin(products, eq5(routineSteps.productId, products.id)).where(eq5(routineSteps.routineId, activeRoutineRows[0].id));
      for (const s of steps) {
        for (const ing of s.activeIngredients) {
          activeActives.push(`${ing.name} (${ing.concentration})`);
        }
      }
    }
    const dbIngs = await db.select({
      slug: scientificIngredients.slug,
      nameEn: scientificIngredients.nameEn,
      nameFa: scientificIngredients.nameFa,
      evidenceLevel: scientificIngredients.evidenceLevel,
      safetyNotesEn: scientificIngredients.safetyNotesEn,
      safetyNotesFa: scientificIngredients.safetyNotesFa
    }).from(scientificIngredients);
    const result = await analyzeIngredientLabelWithGemini(
      userId,
      parsed.data,
      Array.from(new Set(activeActives)),
      dbIngs
    );
    res.json(result);
  } catch (error) {
    console.error("Ingredient scanner error:", error);
    res.status(502).json({ error: error instanceof Error ? error.message : "Ingredient analysis failed" });
  }
});
var followUpSchema = z.object({
  improving: z.enum(["yes", "same", "worse"]),
  irritation: z.boolean(),
  dryness: z.boolean(),
  redness: z.boolean(),
  newBreakouts: z.boolean(),
  suspectedProductName: z.string().max(150).optional(),
  symptomStart: z.string().max(150).optional(),
  notes: z.string().max(1e3).optional()
});
app.post("/api/ai/follow-up", requireAuth, aiRateLimit, async (req, res) => {
  const parsed = followUpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid follow-up payload" });
  }
  try {
    const userId = req.dbUser.id;
    const [activeRoutine] = await db.select().from(routines).where(and3(eq5(routines.userId, userId), eq5(routines.isActive, true))).limit(1);
    let activeProductsSummary = "No active routine recorded.";
    if (activeRoutine) {
      const steps = await db.select({ nameEn: products.nameEn, actives: products.activeIngredients }).from(routineSteps).innerJoin(products, eq5(routineSteps.productId, products.id)).where(eq5(routineSteps.routineId, activeRoutine.id));
      activeProductsSummary = steps.map((s) => `${s.nameEn} (${s.actives.map((a) => a.name).join(", ")})`).join("; ");
    }
    try {
      const evaluation = await evaluateFollowUpWithGemini(
        userId,
        parsed.data,
        activeProductsSummary
      );
      return res.json(evaluation);
    } catch (aiErr) {
      console.warn("Follow-up AI fell back to deterministic safety guidance:", aiErr);
      const { irritation, redness, dryness, newBreakouts, improving, suspectedProductName } = parsed.data;
      const hasBarrierStress = irritation || redness || dryness || newBreakouts;
      const isSevere = irritation && redness || improving === "worse" && hasBarrierStress;
      const targetName = suspectedProductName?.trim();
      if (isSevere) {
        return res.json({
          riskLevel: "high",
          shouldPauseActives: true,
          actionRecommendation: targetName ? `Pause ${targetName} and active exfoliants/retinoids for 5\u20137 days` : "Pause active treatments and switch to barrier-repair basics",
          guidanceEn: `Because multiple barrier-stress signs were reported${targetName ? ` around ${targetName}` : ""}, pause active treatments immediately and use only a gentle cleanser, soothing moisturizer, and morning sunscreen. Consult a dermatologist if discomfort persists or worsens.`,
          guidanceFa: `\u0628\u0627 \u062A\u0648\u062C\u0647 \u0628\u0647 \u06AF\u0632\u0627\u0631\u0634 \u0639\u0644\u0627\u0626\u0645 \u062A\u062D\u0631\u06CC\u06A9\u200C\u067E\u0630\u06CC\u0631\u06CC \u0633\u062F \u062F\u0641\u0627\u0639\u06CC${targetName ? ` (\u0645\u0631\u062A\u0628\u0637 \u0628\u0627 ${targetName})` : ""}\u060C \u0645\u0635\u0631\u0641 \u0633\u0631\u0645\u200C\u0647\u0627 \u0648 \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u0641\u0639\u0627\u0644 \u0631\u0627 \u0641\u0648\u0631\u0627\u064B \u0645\u062A\u0648\u0642\u0641 \u06A9\u0646\u06CC\u062F \u0648 \u0641\u0642\u0637 \u0627\u0632 \u0634\u0648\u06CC\u0646\u062F\u0647 \u0645\u0644\u0627\u06CC\u0645\u060C \u0645\u0631\u0637\u0648\u0628\u200C\u06A9\u0646\u0646\u062F\u0647 \u062A\u0631\u0645\u06CC\u0645\u200C\u06A9\u0646\u0646\u062F\u0647 \u0648 \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0635\u0628\u062D\u06AF\u0627\u0647\u06CC \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0646\u0645\u0627\u06CC\u06CC\u062F. \u062F\u0631 \u0635\u0648\u0631\u062A \u062A\u062F\u0627\u0648\u0645 \u0639\u0644\u0627\u0626\u0645 \u0628\u0627 \u0645\u062A\u062E\u0635\u0635 \u067E\u0648\u0633\u062A \u0645\u0634\u0648\u0631\u062A \u06A9\u0646\u06CC\u062F.`
        });
      }
      if (hasBarrierStress || improving === "worse") {
        return res.json({
          riskLevel: "moderate",
          shouldPauseActives: Boolean(irritation || redness),
          actionRecommendation: targetName ? `Reduce frequency or temporarily pause ${targetName}` : "Space out active steps and prioritize hydration",
          guidanceEn: `Mild tolerance signals were detected. Reduce active product frequency to 2\u20133 evenings per week${targetName ? `, pause ${targetName} briefly` : ""}, and apply a gentle moisturizer on damp skin before re-introducing one product at a time.`,
          guidanceFa: `\u0646\u0634\u0627\u0646\u0647\u200C\u0647\u0627\u06CC \u062E\u0641\u06CC\u0641 \u062D\u0633\u0627\u0633\u06CC\u062A \u06CC\u0627 \u062E\u0634\u06A9\u06CC \u062F\u06CC\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F. \u062F\u0641\u0639\u0627\u062A \u0645\u0635\u0631\u0641 \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0641\u0639\u0627\u0644 \u0631\u0627 \u0628\u0647 \u06F2 \u062A\u0627 \u06F3 \u0634\u0628 \u062F\u0631 \u0647\u0641\u062A\u0647 \u06A9\u0627\u0647\u0634 \u062F\u0647\u06CC\u062F${targetName ? `\u060C \u0645\u0635\u0631\u0641 ${targetName} \u0631\u0627 \u0645\u0648\u0642\u062A\u0627\u064B \u0645\u062A\u0648\u0642\u0641 \u06A9\u0646\u06CC\u062F` : ""} \u0648 \u0628\u0627 \u062A\u0645\u0631\u06A9\u0632 \u0628\u0631 \u0645\u0631\u0637\u0648\u0628\u200C\u06A9\u0646\u0646\u062F\u0647 \u0645\u0644\u0627\u06CC\u0645 \u0628\u0647 \u067E\u0648\u0633\u062A \u0641\u0631\u0635\u062A \u0631\u06CC\u06A9\u0627\u0648\u0631\u06CC \u0628\u062F\u0647\u06CC\u062F.`
        });
      }
      return res.json({
        riskLevel: "low",
        shouldPauseActives: false,
        actionRecommendation: "Continue your current routine with steady morning SPF protection",
        guidanceEn: "Your tolerance check-in looks stable with no active irritation signs. Maintain gentle application quantities and consistent daily sunscreen.",
        guidanceFa: "\u067E\u0627\u0633\u062E \u067E\u0648\u0633\u062A \u0634\u0645\u0627 \u062F\u0631 \u0627\u06CC\u0646 \u0628\u0631\u0631\u0633\u06CC \u067E\u0627\u06CC\u062F\u0627\u0631 \u0648 \u0628\u062F\u0648\u0646 \u0639\u0644\u0627\u0626\u0645 \u062A\u062D\u0631\u06CC\u06A9 \u0627\u0633\u062A. \u0631\u0648\u062A\u06CC\u0646 \u0641\u0639\u0644\u06CC \u0631\u0627 \u0628\u0627 \u0647\u0645\u0627\u0646 \u0645\u0642\u062F\u0627\u0631 \u0645\u0644\u0627\u06CC\u0645 \u0648 \u062A\u0645\u062F\u06CC\u062F \u0645\u0646\u0638\u0645 \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0627\u062F\u0627\u0645\u0647 \u062F\u0647\u06CC\u062F."
      });
    }
  } catch (error) {
    console.error("Follow-up route error:", error);
    res.status(500).json({ error: error instanceof Error ? error.message : "Follow-up evaluation failed" });
  }
});
app.get("/api/routines/active", requireAuth, async (req, res) => {
  try {
    const userId = req.dbUser.id;
    const today = typeof req.query.date === "string" ? req.query.date : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const [routine] = await db.select().from(routines).where(and3(eq5(routines.userId, userId), eq5(routines.isActive, true))).orderBy(desc(routines.createdAt)).limit(1);
    if (!routine) {
      return res.json({
        routine: null,
        assessment: null,
        steps: [],
        todayLogs: [],
        stats: { todayPercent: 0, weekCompleted: 0, monthCompleted: 0 }
      });
    }
    let linkedAssessment = null;
    if (routine.assessmentId) {
      const [foundAss] = await db.select({
        id: assessments.id,
        aiSummaryEn: assessments.aiSummaryEn,
        aiSummaryFa: assessments.aiSummaryFa,
        limitationsEn: assessments.limitationsEn,
        limitationsFa: assessments.limitationsFa,
        hasImages: assessments.hasImages,
        redFlagsDetected: assessments.redFlagsDetected,
        createdAt: assessments.createdAt
      }).from(assessments).where(eq5(assessments.id, routine.assessmentId)).limit(1);
      linkedAssessment = foundAss || null;
    }
    const steps = await db.select({
      step: routineSteps,
      product: products
    }).from(routineSteps).innerJoin(products, eq5(routineSteps.productId, products.id)).where(eq5(routineSteps.routineId, routine.id)).orderBy(routineSteps.period, routineSteps.stepOrder);
    const logs = await db.select().from(routineLogs).where(eq5(routineLogs.userId, userId)).orderBy(desc(routineLogs.createdAt));
    const todayLogs = logs.filter((l) => l.logDate === today);
    const completedTodayIds = new Set(
      todayLogs.filter((l) => l.status === "completed").map((l) => l.routineStepId)
    );
    const dailyStepsCount = steps.filter((s) => s.step.period !== "weekly").length || 1;
    const todayPercent = Math.min(100, Math.round(completedTodayIds.size / dailyStepsCount * 100));
    const sevenDaysAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const weekCompleted = logs.filter((l) => l.status === "completed" && l.logDate >= sevenDaysAgo).length;
    const monthCompleted = logs.filter((l) => l.status === "completed" && l.logDate >= thirtyDaysAgo).length;
    res.json({
      routine,
      assessment: linkedAssessment,
      steps: steps.map((row) => ({ ...row.step, product: row.product })),
      todayLogs,
      stats: { todayPercent, weekCompleted, monthCompleted }
    });
  } catch (error) {
    console.error("Failed to fetch active routine:", error);
    res.status(500).json({ error: "Failed to load active routine" });
  }
});
var addRoutineProductSchema = z.object({
  productId: z.number().int().positive(),
  period: z.enum(["morning", "evening"]).default("morning")
});
app.post("/api/routines/add-product", requireAuth, async (req, res) => {
  const parsed = addRoutineProductSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid product or period" });
  }
  try {
    const userId = req.dbUser.id;
    const [prod] = await db.select().from(products).where(eq5(products.id, parsed.data.productId)).limit(1);
    if (!prod || prod.status !== "active") {
      return res.status(404).json({ error: "Product not found" });
    }
    let [routine] = await db.select().from(routines).where(and3(eq5(routines.userId, userId), eq5(routines.isActive, true))).limit(1);
    if (!routine) {
      const [createdRoutine] = await db.insert(routines).values({
        userId,
        titleEn: "Custom Daily Routine",
        titleFa: "\u0631\u0648\u062A\u06CC\u0646 \u0631\u0648\u0632\u0627\u0646\u0647 \u0634\u062E\u0635\u06CC \u0645\u0646",
        tier: "balanced",
        isActive: true,
        safetyNotesEn: "Introduce one new product every 4\u20135 days and wear daily SPF.",
        safetyNotesFa: "\u0647\u0631 \u0645\u062D\u0635\u0648\u0644 \u062C\u062F\u06CC\u062F \u0631\u0627 \u0628\u0627 \u0641\u0627\u0635\u0644\u0647 \u06F4 \u062A\u0627 \u06F5 \u0631\u0648\u0632 \u0648\u0627\u0631\u062F \u0631\u0648\u062A\u06CC\u0646 \u06A9\u0646\u06CC\u062F \u0648 \u0647\u0631 \u0631\u0648\u0632 \u0636\u062F\u0622\u0641\u062A\u0627\u0628 \u0628\u0632\u0646\u06CC\u062F.",
        weeklySchedule: [
          { day: "Mon", focusEn: "Daily Barrier Care", focusFa: "\u0645\u0631\u0627\u0642\u0628\u062A \u0631\u0648\u0632\u0627\u0646\u0647 \u0633\u062F \u067E\u0648\u0633\u062A\u06CC", isRestDay: false },
          { day: "Tue", focusEn: "Barrier Recovery Day", focusFa: "\u0631\u0648\u0632 \u0627\u0633\u062A\u0631\u0627\u062D\u062A \u067E\u0648\u0633\u062A", isRestDay: true },
          { day: "Wed", focusEn: "Hydration & Tone", focusFa: "\u0622\u0628\u0631\u0633\u0627\u0646\u06CC \u0648 \u0634\u0641\u0627\u0641\u06CC\u062A", isRestDay: false },
          { day: "Thu", focusEn: "Gentle Consistency", focusFa: "\u062A\u062F\u0627\u0648\u0645 \u0645\u0644\u0627\u06CC\u0645", isRestDay: false },
          { day: "Fri", focusEn: "Barrier Recovery Day", focusFa: "\u0631\u0648\u0632 \u0631\u06CC\u06A9\u0627\u0648\u0631\u06CC", isRestDay: true },
          { day: "Sat", focusEn: "Hydration & SPF", focusFa: "\u0622\u0628\u0631\u0633\u0627\u0646\u06CC \u0648 \u0636\u062F\u0622\u0641\u062A\u0627\u0628", isRestDay: false },
          { day: "Sun", focusEn: "Weekly Reflection", focusFa: "\u0645\u0631\u0648\u0631 \u0647\u0641\u062A\u06AF\u06CC \u067E\u0648\u0633\u062A", isRestDay: true }
        ]
      }).returning();
      routine = createdRoutine;
    }
    const existingSteps = await db.select().from(routineSteps).where(and3(eq5(routineSteps.routineId, routine.id), eq5(routineSteps.period, parsed.data.period)));
    const alreadyInPeriod = existingSteps.some((s) => s.productId === prod.id);
    if (alreadyInPeriod) {
      return res.json({ alreadyExists: true, routineId: routine.id });
    }
    const nextOrder = existingSteps.length + 1;
    const baseHour = parsed.data.period === "morning" ? "07" : "21";
    const mins = String(Math.min(58, 28 + nextOrder * 3)).padStart(2, "0");
    const [createdStep] = await db.insert(routineSteps).values({
      routineId: routine.id,
      productId: prod.id,
      period: parsed.data.period,
      stepOrder: nextOrder,
      scheduledTime: `${baseHour}:${mins}`,
      frequency: prod.frequency,
      waitingSeconds: prod.waitingSeconds,
      whySelectedEn: `Added to your ${parsed.data.period} routine for ${prod.intendedConcerns.slice(0, 2).join(" & ")} support.`,
      whySelectedFa: `\u0628\u0647 \u0631\u0648\u062A\u06CC\u0646 ${parsed.data.period === "morning" ? "\u0635\u0628\u062D" : "\u0634\u0628"} \u0634\u0645\u0627 \u0628\u0631\u0627\u06CC \u0645\u0631\u0627\u0642\u0628\u062A \u0648 \u0647\u062F\u0641\u200C\u06AF\u06CC\u0631\u06CC \u0646\u06CC\u0627\u0632\u0647\u0627\u06CC \u067E\u0648\u0633\u062A \u0627\u0636\u0627\u0641\u0647 \u0634\u062F.`,
      howToUseEn: `${prod.quantityEn} \u2014 ${prod.applicationMethodEn}`,
      howToUseFa: `${prod.quantityFa} \u2014 ${prod.applicationMethodFa}`,
      precautionsEn: prod.warningsEn,
      precautionsFa: prod.warningsFa
    }).returning();
    res.json({ step: createdStep, routineId: routine.id });
  } catch (error) {
    console.error("Failed to add product to routine:", error);
    res.status(500).json({ error: "Failed to add product to routine" });
  }
});
app.patch("/api/routines/:id/pack-state", requireAuth, async (req, res) => {
  const routineId = Number(req.params.id);
  const parsed = z.object({
    ownedProductIds: z.array(z.number().int().positive()).max(100).optional(),
    packAcknowledged: z.boolean().optional()
  }).safeParse(req.body);
  if (!Number.isInteger(routineId) || routineId <= 0 || !parsed.success) {
    return res.status(400).json({ error: "Invalid routine pack state update" });
  }
  try {
    const patch = {};
    if (parsed.data.ownedProductIds !== void 0) {
      patch.ownedProductIds = Array.from(new Set(parsed.data.ownedProductIds));
    }
    if (parsed.data.packAcknowledged !== void 0) {
      patch.packAcknowledged = parsed.data.packAcknowledged;
    }
    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: "No pack state fields provided" });
    }
    const [updated] = await db.update(routines).set(patch).where(and3(eq5(routines.id, routineId), eq5(routines.userId, req.dbUser.id))).returning();
    if (!updated) return res.status(404).json({ error: "Routine not found" });
    res.json(updated);
  } catch (error) {
    console.error("Update routine pack state error:", error);
    res.status(500).json({ error: "Failed to update routine pack state" });
  }
});
app.patch("/api/routines/steps/:stepId", requireAuth, async (req, res) => {
  const stepId = Number(req.params.stepId);
  const parsed = z.object({
    scheduledTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    period: z.enum(["morning", "evening", "weekly"]).optional()
  }).safeParse(req.body);
  if (!Number.isInteger(stepId) || stepId <= 0 || !parsed.success) {
    return res.status(400).json({ error: "Invalid routine step update" });
  }
  try {
    const [row] = await db.select({ step: routineSteps, routineUserId: routines.userId }).from(routineSteps).innerJoin(routines, eq5(routineSteps.routineId, routines.id)).where(eq5(routineSteps.id, stepId)).limit(1);
    if (!row || row.routineUserId !== req.dbUser.id) {
      return res.status(404).json({ error: "Routine step not found" });
    }
    const patch = {};
    if (parsed.data.scheduledTime) patch.scheduledTime = parsed.data.scheduledTime;
    if (parsed.data.period) patch.period = parsed.data.period;
    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }
    const [updated] = await db.update(routineSteps).set(patch).where(eq5(routineSteps.id, stepId)).returning();
    res.json(updated);
  } catch (error) {
    console.error("Update routine step error:", error);
    res.status(500).json({ error: "Failed to update routine step" });
  }
});
app.delete("/api/routines/steps/:stepId", requireAuth, async (req, res) => {
  const stepId = Number(req.params.stepId);
  if (!Number.isInteger(stepId) || stepId <= 0) {
    return res.status(400).json({ error: "Invalid step ID" });
  }
  try {
    const [row] = await db.select({ stepId: routineSteps.id, routineUserId: routines.userId }).from(routineSteps).innerJoin(routines, eq5(routineSteps.routineId, routines.id)).where(eq5(routineSteps.id, stepId)).limit(1);
    if (!row || row.routineUserId !== req.dbUser.id) {
      return res.status(404).json({ error: "Routine step not found" });
    }
    await db.delete(routineSteps).where(eq5(routineSteps.id, stepId));
    res.json({ deleted: true });
  } catch (error) {
    console.error("Delete routine step error:", error);
    res.status(500).json({ error: "Failed to remove routine step" });
  }
});
var routineLogSchema = z.object({
  routineStepId: z.number().int().positive(),
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(["completed", "skipped", "delayed", "irritation_reported"]),
  notes: z.string().max(500).optional()
});
app.post("/api/routines/logs", requireAuth, async (req, res) => {
  const parsed = routineLogSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid routine log entry" });
  }
  try {
    const userId = req.dbUser.id;
    await db.delete(routineLogs).where(
      and3(
        eq5(routineLogs.userId, userId),
        eq5(routineLogs.routineStepId, parsed.data.routineStepId),
        eq5(routineLogs.logDate, parsed.data.logDate)
      )
    );
    const [created] = await db.insert(routineLogs).values({
      userId,
      routineStepId: parsed.data.routineStepId,
      logDate: parsed.data.logDate,
      status: parsed.data.status,
      notes: parsed.data.notes || null
    }).returning();
    res.json(created);
  } catch (error) {
    console.error("Failed to save routine log:", error);
    res.status(500).json({ error: "Failed to log routine step" });
  }
});
app.get("/api/reminders", requireAuth, async (req, res) => {
  try {
    const rows = await db.select().from(reminders).where(eq5(reminders.userId, req.dbUser.id));
    res.json(rows);
  } catch (error) {
    console.error("Failed to load reminders:", error);
    res.status(500).json({ error: "Failed to load reminders" });
  }
});
var reminderCreateSchema = z.object({
  category: z.enum(["morning", "evening", "sunscreen", "treatment", "weekly", "review", "expiration"]),
  titleEn: z.string().min(1).max(120),
  titleFa: z.string().min(1).max(120),
  timeOfDay: z.string().regex(/^\d{2}:\d{2}$/),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
  enabled: z.boolean().default(true),
  quietStart: z.string().regex(/^\d{2}:\d{2}$/).default("22:30"),
  quietEnd: z.string().regex(/^\d{2}:\d{2}$/).default("06:30"),
  timezone: z.string().max(64).default("UTC")
});
app.post("/api/reminders", requireAuth, async (req, res) => {
  const parsed = reminderCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid reminder fields" });
  }
  try {
    const [created] = await db.insert(reminders).values({ userId: req.dbUser.id, ...parsed.data }).returning();
    res.json(created);
  } catch (error) {
    console.error("Failed to create reminder:", error);
    res.status(500).json({ error: "Failed to create reminder" });
  }
});
app.patch("/api/reminders/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const patchSchema = reminderCreateSchema.partial();
  const parsed = patchSchema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    return res.status(400).json({ error: "Invalid reminder update" });
  }
  try {
    const [updated] = await db.update(reminders).set(parsed.data).where(and3(eq5(reminders.id, id), eq5(reminders.userId, req.dbUser.id))).returning();
    if (!updated) return res.status(404).json({ error: "Reminder not found" });
    res.json(updated);
  } catch (error) {
    console.error("Failed to update reminder:", error);
    res.status(500).json({ error: "Failed to update reminder" });
  }
});
app.delete("/api/reminders/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid reminder id" });
  try {
    await db.delete(reminders).where(and3(eq5(reminders.id, id), eq5(reminders.userId, req.dbUser.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error("Failed to delete reminder:", error);
    res.status(500).json({ error: "Failed to delete reminder" });
  }
});
app.get("/api/journey", requireAuth, async (req, res) => {
  try {
    const rows = await db.select().from(skinJourneyEntries).where(eq5(skinJourneyEntries.userId, req.dbUser.id)).orderBy(desc(skinJourneyEntries.createdAt));
    res.json(rows);
  } catch (error) {
    console.error("Failed to load skin journey:", error);
    res.status(500).json({ error: "Failed to load skin journey" });
  }
});
var journeySchema = z.object({
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  adherencePercent: z.number().int().min(0).max(100),
  toleranceScore: z.number().int().min(1).max(5),
  satisfactionScore: z.number().int().min(1).max(5),
  reportedChangesEn: z.string().min(1).max(500),
  reportedChangesFa: z.string().min(1).max(500),
  irritationFlag: z.boolean().default(false),
  lightingCondition: z.enum(["natural_daylight", "indoor_soft", "evening_lamp"]).default("natural_daylight")
});
app.post("/api/journey", requireAuth, async (req, res) => {
  const parsed = journeySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid skin journey entry" });
  }
  try {
    const userId = req.dbUser.id;
    let obsEn = parsed.data.irritationFlag ? "Tolerance caution noted \u2014 keep routine gentle and prioritize barrier moisture until comfort returns." : `Steady consistency (${parsed.data.adherencePercent}% adherence). Continue observing skin comfort under matching lighting.`;
    let obsFa = parsed.data.irritationFlag ? "\u0646\u06CC\u0627\u0632 \u0628\u0647 \u0627\u062D\u062A\u06CC\u0627\u0637 \u062F\u0631 \u062A\u062D\u0645\u0644 \u067E\u0648\u0633\u062A \u062B\u0628\u062A \u0634\u062F \u2014 \u0631\u0648\u062A\u06CC\u0646 \u0631\u0627 \u0633\u0627\u062F\u0647 \u0648 \u0645\u0631\u0637\u0648\u0628 \u0646\u06AF\u0647 \u062F\u0627\u0631\u06CC\u062F \u062A\u0627 \u0622\u0631\u0627\u0645\u0634 \u067E\u0648\u0633\u062A \u0628\u0627\u0632\u06AF\u0631\u062F\u062F." : `\u062A\u062F\u0627\u0648\u0645 \u0645\u0646\u0638\u0645 (${parsed.data.adherencePercent}\u066A \u067E\u0627\u06CC\u0628\u0646\u062F\u06CC). \u0631\u0648\u0646\u062F \u0631\u0627\u062D\u062A\u06CC \u067E\u0648\u0633\u062A \u0631\u0627 \u062F\u0631 \u0634\u0631\u0627\u06CC\u0637 \u0646\u0648\u0631\u06CC \u0645\u0634\u0627\u0628\u0647 \u062F\u0646\u0628\u0627\u0644 \u06A9\u0646\u06CC\u062F.`;
    try {
      const ctx = await buildFullUserBeautyContext(userId);
      const aiObs = await evaluateJourneyCheckInWithGemini(
        userId,
        parsed.data,
        `${ctx.profileSummary}
Active routine: ${ctx.activeRoutineSummary}`
      );
      if (aiObs.aiObservationEn) obsEn = aiObs.aiObservationEn;
      if (aiObs.aiObservationFa) obsFa = aiObs.aiObservationFa;
    } catch {
    }
    const [created] = await db.insert(skinJourneyEntries).values({
      userId,
      ...parsed.data,
      aiObservationEn: obsEn,
      aiObservationFa: obsFa
    }).returning();
    res.json(created);
  } catch (error) {
    console.error("Failed to create journey entry:", error);
    res.status(500).json({ error: "Failed to save skin journey entry" });
  }
});
async function getTrackingStatusPayload(userId, notificationsEnabled = true) {
  const [activeRoutine] = await db.select({
    id: routines.id,
    titleEn: routines.titleEn,
    titleFa: routines.titleFa,
    createdAt: routines.createdAt
  }).from(routines).where(and3(eq5(routines.userId, userId), eq5(routines.isActive, true))).orderBy(desc(routines.createdAt)).limit(1);
  const checkins = await db.select({
    id: skinProgressCheckins.id,
    sequenceNumber: skinProgressCheckins.sequenceNumber,
    isBaseline: skinProgressCheckins.isBaseline,
    comparedAgainstFirstId: skinProgressCheckins.comparedAgainstFirstId,
    comparedAgainstPrevId: skinProgressCheckins.comparedAgainstPrevId,
    imageMimeType: skinProgressCheckins.imageMimeType,
    overallScoreBefore: skinProgressCheckins.overallScoreBefore,
    overallScoreAfter: skinProgressCheckins.overallScoreAfter,
    overallChangePercent: skinProgressCheckins.overallChangePercent,
    metrics: skinProgressCheckins.metrics,
    summaryFa: skinProgressCheckins.summaryFa,
    routineSuggestionFa: skinProgressCheckins.routineSuggestionFa,
    qualityWarning: skinProgressCheckins.qualityWarning,
    isApproximate: skinProgressCheckins.isApproximate,
    earlyCheckinWarning: skinProgressCheckins.earlyCheckinWarning,
    routineSnapshot: skinProgressCheckins.routineSnapshot,
    source: skinProgressCheckins.source,
    createdAt: skinProgressCheckins.createdAt
  }).from(skinProgressCheckins).where(eq5(skinProgressCheckins.userId, userId)).orderBy(asc2(skinProgressCheckins.createdAt), asc2(skinProgressCheckins.id));
  const [stateRow] = await db.select().from(skinTrackingStates).where(eq5(skinTrackingStates.userId, userId)).limit(1);
  const firstCheckin = checkins[0] || null;
  const latestCheckin = checkins.length > 0 ? checkins[checkins.length - 1] : null;
  const schedule = computeWeeklyTrackingState({
    routineCreatedAt: activeRoutine?.createdAt ?? null,
    lastCheckInAt: latestCheckin?.createdAt ?? null,
    hasBaseline: Boolean(firstCheckin),
    last7DayNotifAt: stateRow?.last7DayNotifAt ?? null,
    last7DayNotifAnchor: stateRow?.last7DayNotifAnchor ?? null,
    last2DayReminderAt: stateRow?.last2DayReminderAt ?? null,
    last2DayReminderAnchor: stateRow?.last2DayReminderAnchor ?? null,
    notificationsEnabled
  });
  return {
    schedule,
    privacyConsentAccepted: Boolean(stateRow?.privacyConsentAccepted),
    privacyConsentAt: stateRow?.privacyConsentAt ?? null,
    activeRoutine: activeRoutine || null,
    hasBaseline: Boolean(firstCheckin),
    baselineId: firstCheckin?.id ?? null,
    latestId: latestCheckin?.id ?? null,
    checkins: checkins.map((c) => ({
      ...c,
      photoEndpoint: `/api/skin-tracking/${c.id}/photo`
    }))
  };
}
app.get("/api/skin-tracking/status", requireAuth, async (req, res) => {
  try {
    const notificationsEnabled = req.query.notificationsEnabled !== "false";
    const payload = await getTrackingStatusPayload(req.dbUser.id, notificationsEnabled);
    res.json(payload);
  } catch (error) {
    console.error("Failed to load skin tracking status:", error);
    res.status(500).json({ error: "Failed to load weekly skin tracking status" });
  }
});
app.post("/api/skin-tracking/consent", requireAuth, async (req, res) => {
  try {
    const userId = req.dbUser.id;
    const now = /* @__PURE__ */ new Date();
    const [saved] = await db.insert(skinTrackingStates).values({
      userId,
      privacyConsentAccepted: true,
      privacyConsentAt: now,
      updatedAt: now
    }).onConflictDoUpdate({
      target: skinTrackingStates.userId,
      set: {
        privacyConsentAccepted: true,
        privacyConsentAt: now,
        updatedAt: now
      }
    }).returning();
    res.json({ privacyConsentAccepted: saved.privacyConsentAccepted, privacyConsentAt: saved.privacyConsentAt });
  } catch (error) {
    console.error("Failed to save skin tracking consent:", error);
    res.status(500).json({ error: "Failed to save privacy consent" });
  }
});
var trackingAckSchema = z.object({
  kind: z.enum(["7d", "2d"]),
  anchorKey: z.string().min(4).max(120)
});
app.post("/api/skin-tracking/ack-notification", requireAuth, async (req, res) => {
  const parsed = trackingAckSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid notification ack payload" });
  }
  try {
    const userId = req.dbUser.id;
    const now = /* @__PURE__ */ new Date();
    const is7d = parsed.data.kind === "7d";
    const updateSet = is7d ? { last7DayNotifAt: now, last7DayNotifAnchor: parsed.data.anchorKey, updatedAt: now } : { last2DayReminderAt: now, last2DayReminderAnchor: parsed.data.anchorKey, updatedAt: now };
    await db.insert(skinTrackingStates).values({
      userId,
      privacyConsentAccepted: false,
      ...updateSet
    }).onConflictDoUpdate({
      target: skinTrackingStates.userId,
      set: updateSet
    });
    res.json({ acknowledged: true, kind: parsed.data.kind });
  } catch (error) {
    console.error("Failed to acknowledge tracking notification:", error);
    res.status(500).json({ error: "Failed to acknowledge notification" });
  }
});
var trackingCheckinSchema = z.object({
  base64Data: z.string().min(100),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  source: z.enum(["home", "chat", "changes"]).default("home"),
  consentAccepted: z.boolean().optional()
});
function validateDecodedImageSignature(buf, mimeType) {
  if (buf.length < 16 || buf.length > 8 * 1024 * 1024) return false;
  if (mimeType === "image/jpeg") {
    return buf[0] === 255 && buf[1] === 216 && buf[2] === 255;
  }
  if (mimeType === "image/png") {
    return buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71;
  }
  if (mimeType === "image/webp") {
    return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  }
  return false;
}
app.post("/api/skin-tracking/checkin", requireAuth, aiRateLimit, async (req, res) => {
  const parsed = trackingCheckinSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "\u062A\u0635\u0648\u06CC\u0631 \u0627\u0631\u0633\u0627\u0644\u06CC \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
  }
  try {
    const userId = req.dbUser.id;
    const rawBase64 = parsed.data.base64Data.replace(/^data:image\/\w+;base64,/, "").trim();
    const imgBuffer = Buffer.from(rawBase64, "base64");
    if (!validateDecodedImageSignature(imgBuffer, parsed.data.mimeType)) {
      return res.status(400).json({ error: "\u0641\u0631\u0645\u062A \u06CC\u0627 \u062D\u062C\u0645 \u062A\u0635\u0648\u06CC\u0631 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A (\u062D\u062F\u0627\u06A9\u062B\u0631 \u06F8 \u0645\u06AF\u0627\u0628\u0627\u06CC\u062A JPEG/PNG/WebP)." });
    }
    const [existingState] = await db.select().from(skinTrackingStates).where(eq5(skinTrackingStates.userId, userId)).limit(1);
    const hasConsent = Boolean(existingState?.privacyConsentAccepted || parsed.data.consentAccepted);
    if (!hasConsent) {
      return res.status(400).json({ error: "\u0627\u0628\u062A\u062F\u0627 \u0644\u0627\u0632\u0645 \u0627\u0633\u062A \u0631\u0636\u0627\u06CC\u062A\u200C\u0646\u0627\u0645\u0647 \u062D\u0631\u06CC\u0645 \u062E\u0635\u0648\u0635\u06CC \u0630\u062E\u06CC\u0631\u0647 \u0627\u0645\u0646 \u0639\u06A9\u0633 \u0631\u0627 \u062A\u0627\u06CC\u06CC\u062F \u06A9\u0646\u06CC\u062F." });
    }
    const ctx = await buildFullUserBeautyContext(userId);
    const existingCheckins = await db.select().from(skinProgressCheckins).where(eq5(skinProgressCheckins.userId, userId)).orderBy(asc2(skinProgressCheckins.createdAt), asc2(skinProgressCheckins.id));
    const firstCheckin = existingCheckins[0] || null;
    const prevCheckin = existingCheckins.length > 0 ? existingCheckins[existingCheckins.length - 1] : null;
    const isBaseline = existingCheckins.length === 0;
    const currentSchedule = computeWeeklyTrackingState({
      routineCreatedAt: ctx.activeRoutine?.createdAt ?? null,
      lastCheckInAt: prevCheckin?.createdAt ?? null,
      hasBaseline: !isBaseline,
      notificationsEnabled: true
    });
    const isEarlyCheckIn = !isBaseline && currentSchedule.isEarlyCheckIn;
    let firstImagePayload = null;
    let prevImagePayload = null;
    if (firstCheckin) {
      try {
        const buf = await readDecryptedTrackingPhoto(firstCheckin.encryptedImagePath);
        firstImagePayload = {
          base64Data: buf.toString("base64"),
          mimeType: firstCheckin.imageMimeType,
          metrics: firstCheckin.metrics,
          overallScore: firstCheckin.overallScoreAfter
        };
      } catch {
        firstImagePayload = null;
      }
    }
    if (prevCheckin && prevCheckin.id !== firstCheckin?.id) {
      try {
        const buf = await readDecryptedTrackingPhoto(prevCheckin.encryptedImagePath);
        prevImagePayload = {
          base64Data: buf.toString("base64"),
          mimeType: prevCheckin.imageMimeType,
          metrics: prevCheckin.metrics,
          overallScore: prevCheckin.overallScoreAfter
        };
      } catch {
        prevImagePayload = null;
      }
    }
    const analysis = await analyzeSkinProgressWithAi(userId, {
      newImage: { base64Data: rawBase64, mimeType: parsed.data.mimeType },
      firstImage: firstImagePayload,
      previousImage: prevImagePayload,
      activeRoutineSummary: ctx.activeRoutineSummary,
      profileSummary: ctx.profileSummary,
      isEarlyCheckIn
    });
    if (analysis.unsuitable_reason) {
      return res.status(422).json({
        error: analysis.unsuitable_reason,
        unsuitable: true
      });
    }
    const encryptedPath = await saveEncryptedTrackingPhoto(userId, imgBuffer);
    const routineSnapshot = ctx.activeSteps.map((s) => ({
      productId: s.product.id,
      nameEn: s.product.nameEn,
      nameFa: s.product.nameFa,
      period: s.period,
      actives: (s.product.activeIngredients || []).map((a) => `${a.name} ${a.concentration}`.trim())
    }));
    const sequenceNumber = existingCheckins.length + 1;
    const finalMetrics = isBaseline ? analysis.metrics.map((m) => ({
      ...m,
      score_before: m.score_after,
      change_percent: 0,
      direction: "unchanged"
    })) : analysis.metrics;
    const finalBefore = isBaseline ? analysis.overall_score_after : analysis.overall_score_before;
    const finalChange = isBaseline ? 0 : analysis.overall_change_percent;
    const finalSummary = isBaseline ? `${SKIN_TRACKING_COPY.baselineSavedText} ${analysis.summary_fa}` : analysis.summary_fa;
    const [created] = await db.insert(skinProgressCheckins).values({
      userId,
      sequenceNumber,
      isBaseline,
      comparedAgainstFirstId: firstCheckin?.id ?? null,
      comparedAgainstPrevId: prevCheckin?.id ?? null,
      encryptedImagePath: encryptedPath,
      imageMimeType: parsed.data.mimeType,
      overallScoreBefore: finalBefore,
      overallScoreAfter: analysis.overall_score_after,
      overallChangePercent: finalChange,
      metrics: finalMetrics,
      summaryFa: finalSummary,
      routineSuggestionFa: analysis.routine_suggestion_fa || "",
      qualityWarning: analysis.quality_warning,
      isApproximate: Boolean(analysis.quality_warning || analysis.is_approximate),
      earlyCheckinWarning: isEarlyCheckIn,
      routineSnapshot,
      source: parsed.data.source
    }).returning();
    const now = /* @__PURE__ */ new Date();
    await db.insert(skinTrackingStates).values({
      userId,
      privacyConsentAccepted: true,
      privacyConsentAt: existingState?.privacyConsentAt || now,
      last7DayNotifAt: null,
      last7DayNotifAnchor: null,
      last2DayReminderAt: null,
      last2DayReminderAnchor: null,
      updatedAt: now
    }).onConflictDoUpdate({
      target: skinTrackingStates.userId,
      set: {
        privacyConsentAccepted: true,
        privacyConsentAt: existingState?.privacyConsentAt || now,
        last7DayNotifAt: null,
        last7DayNotifAnchor: null,
        last2DayReminderAt: null,
        last2DayReminderAnchor: null,
        updatedAt: now
      }
    });
    let chatMessagesInserted = false;
    if (parsed.data.source === "chat") {
      const topChanges = [...finalMetrics].sort((a, b) => Math.abs(b.change_percent) - Math.abs(a.change_percent)).slice(0, 3).map((m) => ({
        key: m.key,
        label_fa: m.label_fa,
        change_percent: m.change_percent,
        direction: m.direction
      }));
      const cardMeta = {
        type: "skin_tracking_result",
        checkinId: created.id,
        isBaseline,
        overallScoreBefore: finalBefore,
        overallScoreAfter: created.overallScoreAfter,
        overallChangePercent: finalChange,
        isApproximate: created.isApproximate,
        qualityWarning: created.qualityWarning,
        earlyCheckinWarning: created.earlyCheckinWarning,
        topChanges,
        summary_fa: finalSummary
      };
      const userBubbleText = isBaseline ? "\u{1F4F8} \u0639\u06A9\u0633 \u067E\u0627\u06CC\u0647 \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u067E\u0648\u0633\u062A \u0627\u0631\u0633\u0627\u0644 \u0634\u062F" : "\u{1F4F8} \u0639\u06A9\u0633 \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u0647\u0641\u062A\u06AF\u06CC \u067E\u0648\u0633\u062A \u0627\u0631\u0633\u0627\u0644 \u0634\u062F";
      const followUpAdvisorText = isBaseline ? `${SKIN_TRACKING_COPY.baselineSavedText}${created.routineSuggestionFa ? `

${created.routineSuggestionFa}` : ""}

\u0627\u06AF\u0631 \u0633\u0648\u0627\u0644\u06CC \u062F\u0631\u0628\u0627\u0631\u0647 \u062A\u0631\u062A\u06CC\u0628 \u06CC\u0627 \u0646\u062D\u0648\u0647 \u0645\u0635\u0631\u0641 \u0631\u0648\u062A\u06CC\u0646 \u0641\u0639\u0644\u06CC\u200C\u0627\u062A \u062F\u0627\u0631\u06CC \u0647\u0645\u06CC\u0646\u200C\u062C\u0627 \u0628\u067E\u0631\u0633 \u062A\u0627 \u06A9\u0645\u06A9\u062A \u06A9\u0646\u0645.` : `${created.routineSuggestionFa || finalSummary}

\u0628\u0631 \u0627\u0633\u0627\u0633 \u0627\u06CC\u0646 \u062A\u063A\u06CC\u06CC\u0631\u0627\u062A\u060C \u062F\u0648\u0633\u062A \u062F\u0627\u0631\u06CC \u062F\u0631\u0628\u0627\u0631\u0647 \u062A\u0646\u0638\u06CC\u0645 \u0631\u0648\u062A\u06CC\u0646 \u06CC\u0627 \u062A\u063A\u06CC\u06CC\u0631 \u062F\u0641\u0639\u0627\u062A \u0645\u0635\u0631\u0641 \u0645\u062D\u0635\u0648\u0644\u0627\u062A\u062A \u0628\u0627 \u0647\u0645 \u0635\u062D\u0628\u062A \u06A9\u0646\u06CC\u0645\u061F`;
      await db.insert(aiChatMessages).values([
        {
          userId,
          role: "user",
          text: userBubbleText,
          meta: null
        },
        {
          userId,
          role: "ai",
          text: isBaseline ? `\u0627\u0645\u062A\u06CC\u0627\u0632 \u067E\u0627\u06CC\u0647 \u067E\u0648\u0633\u062A \u0634\u0645\u0627: ${created.overallScoreAfter} \u0627\u0632 \u06F1\u06F0\u06F0` : `\u0646\u062A\u06CC\u062C\u0647 \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u0647\u0641\u062A\u06AF\u06CC: \u0627\u0645\u062A\u06CC\u0627\u0632 ${finalBefore} \u2190 ${created.overallScoreAfter} (${finalChange >= 0 ? "+" : ""}${finalChange}\u066A)`,
          meta: cardMeta
        },
        {
          userId,
          role: "ai",
          text: followUpAdvisorText,
          meta: null
        }
      ]);
      chatMessagesInserted = true;
    }
    await db.insert(auditLogs).values({
      userId,
      action: "skin_tracking_checkin",
      resource: "skin_progress_checkins"
    });
    const updatedPayload = await getTrackingStatusPayload(userId, true);
    const { encryptedImagePath: _hidden, ...publicCheckin } = created;
    res.json({
      checkin: { ...publicCheckin, photoEndpoint: `/api/skin-tracking/${created.id}/photo` },
      status: updatedPayload,
      chatMessagesInserted
    });
  } catch (error) {
    console.error("Skin tracking check-in error:", error);
    res.status(502).json({
      error: error instanceof Error ? error.message : "\u062A\u062D\u0644\u06CC\u0644 \u0639\u06A9\u0633 \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F\u061B \u0644\u0637\u0641\u0627\u064B \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F."
    });
  }
});
app.get("/api/skin-tracking/:id/photo", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid photo id" });
  }
  try {
    const [row] = await db.select().from(skinProgressCheckins).where(eq5(skinProgressCheckins.id, id)).limit(1);
    if (!row) {
      return res.status(404).json({ error: "Tracking photo not found" });
    }
    if (row.userId !== req.dbUser.id) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const decrypted = await readDecryptedTrackingPhoto(row.encryptedImagePath);
    res.setHeader("Content-Type", row.imageMimeType || "image/jpeg");
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(decrypted);
  } catch (error) {
    console.error("Failed to serve decrypted tracking photo:", error);
    res.status(404).json({ error: "Photo unavailable" });
  }
});
app.delete("/api/skin-tracking/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid tracking check-in id" });
  }
  try {
    const [row] = await db.select().from(skinProgressCheckins).where(and3(eq5(skinProgressCheckins.id, id), eq5(skinProgressCheckins.userId, req.dbUser.id))).limit(1);
    if (!row) {
      return res.status(404).json({ error: "Check-in not found" });
    }
    await db.delete(skinProgressCheckins).where(and3(eq5(skinProgressCheckins.id, id), eq5(skinProgressCheckins.userId, req.dbUser.id)));
    await deleteEncryptedTrackingPhoto(row.encryptedImagePath);
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: "delete_skin_tracking_photo",
      resource: "skin_progress_checkins"
    });
    const updatedPayload = await getTrackingStatusPayload(req.dbUser.id, true);
    res.json({ deleted: true, status: updatedPayload });
  } catch (error) {
    console.error("Failed to delete tracking check-in:", error);
    res.status(500).json({ error: "Failed to delete tracking photo" });
  }
});
app.get("/api/wishlist", requireAuth, async (req, res) => {
  try {
    const rows = await db.select().from(wishlists).where(eq5(wishlists.userId, req.dbUser.id));
    res.json(rows.map((r) => r.productId));
  } catch (error) {
    console.error("Wishlist fetch error:", error);
    res.status(500).json({ error: "Failed to load wishlist" });
  }
});
app.post("/api/wishlist/:productId", requireAuth, async (req, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isInteger(productId)) return res.status(400).json({ error: "Invalid product ID" });
  try {
    const userId = req.dbUser.id;
    const existing = await db.select().from(wishlists).where(and3(eq5(wishlists.userId, userId), eq5(wishlists.productId, productId)));
    if (existing.length > 0) {
      await db.delete(wishlists).where(and3(eq5(wishlists.userId, userId), eq5(wishlists.productId, productId)));
      return res.json({ wished: false });
    }
    await db.insert(wishlists).values({ userId, productId });
    res.json({ wished: true });
  } catch (error) {
    console.error("Wishlist toggle error:", error);
    res.status(500).json({ error: "Failed to update wishlist" });
  }
});
app.get("/api/cart", requireAuth, async (req, res) => {
  try {
    const rows = await db.select({ item: cartItems, product: products }).from(cartItems).innerJoin(products, eq5(cartItems.productId, products.id)).where(eq5(cartItems.userId, req.dbUser.id));
    res.json(
      rows.map((r) => {
        const vp = resolveVariantPricing(r.product, r.item.variantLabel);
        return {
          ...r.item,
          product: {
            ...r.product,
            priceUsd: vp.unitPriceUsd,
            priceIrr: vp.unitPriceIrr,
            stock: vp.availableStock
          }
        };
      })
    );
  } catch (error) {
    console.error("Cart fetch error:", error);
    res.status(500).json({ error: "Failed to load cart" });
  }
});
var cartAddSchema = z.object({
  productId: z.number().int().positive(),
  variantLabel: z.string().min(1).max(40).default("Standard"),
  quantity: z.number().int().min(1).max(20).default(1)
});
function resolveVariantPricing(prod, variantLabel) {
  const matched = variantLabel && Array.isArray(prod.variants) ? prod.variants.find((v) => v.label.trim().toLowerCase() === variantLabel.trim().toLowerCase()) : void 0;
  const baseUsd = matched && matched.priceUsd > 0 ? matched.priceUsd : prod.priceUsd;
  const baseIrr = matched && matched.priceIrr > 0 ? matched.priceIrr : prod.priceIrr > 0 ? prod.priceIrr : Math.round(prod.priceUsd * TOMAN_PER_USD_CENT);
  const availableStock = matched && typeof matched.stock === "number" && matched.stock > 0 ? Math.min(prod.stock, matched.stock) : prod.stock;
  return {
    unitPriceUsd: baseUsd,
    unitPriceIrr: baseIrr,
    availableStock
  };
}
app.post("/api/cart", requireAuth, async (req, res) => {
  const parsed = cartAddSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid cart item" });
  try {
    const userId = req.dbUser.id;
    const [prod] = await db.select().from(products).where(eq5(products.id, parsed.data.productId)).limit(1);
    if (!prod || !prod.isAvailable || prod.status !== "active" || prod.disablePurchaseOutOfStock && prod.stock <= 0) {
      return res.status(400).json({ error: "\u0627\u06CC\u0646 \u0645\u062D\u0635\u0648\u0644 \u062F\u0631 \u062D\u0627\u0644 \u062D\u0627\u0636\u0631 \u0646\u0627\u0645\u0648\u062C\u0648\u062F \u0627\u0633\u062A." });
    }
    const existing = await db.select().from(cartItems).where(
      and3(
        eq5(cartItems.userId, userId),
        eq5(cartItems.productId, parsed.data.productId),
        eq5(cartItems.variantLabel, parsed.data.variantLabel)
      )
    ).limit(1);
    const requestedQty = existing.length > 0 ? existing[0].quantity + parsed.data.quantity : parsed.data.quantity;
    if (requestedQty > prod.stock) {
      return res.status(400).json({
        error: `\u062D\u062F\u0627\u06A9\u062B\u0631 \u0645\u0648\u062C\u0648\u062F\u06CC \u0642\u0627\u0628\u0644 \u0633\u0641\u0627\u0631\u0634 \u0628\u0631\u0627\u06CC ${prod.nameFa || prod.nameEn} \u0628\u0631\u0627\u0628\u0631 ${prod.stock} \u0639\u062F\u062F \u0627\u0633\u062A`
      });
    }
    if (existing.length > 0) {
      const [updated] = await db.update(cartItems).set({ quantity: Math.min(20, requestedQty) }).where(eq5(cartItems.id, existing[0].id)).returning();
      return res.json(updated);
    }
    const [created] = await db.insert(cartItems).values({ userId, ...parsed.data }).returning();
    res.json(created);
  } catch (error) {
    console.error("Cart add error:", error);
    res.status(500).json({ error: "Failed to add item to cart" });
  }
});
app.post("/api/cart/decrement", requireAuth, async (req, res) => {
  const parsed = z.object({
    productId: z.number().int().positive(),
    variantLabel: z.string().min(1).max(40).optional()
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid cart item" });
  try {
    const userId = req.dbUser.id;
    let [existing] = parsed.data.variantLabel ? await db.select().from(cartItems).where(
      and3(
        eq5(cartItems.userId, userId),
        eq5(cartItems.productId, parsed.data.productId),
        eq5(cartItems.variantLabel, parsed.data.variantLabel)
      )
    ).limit(1) : [];
    if (!existing) {
      [existing] = await db.select().from(cartItems).where(and3(eq5(cartItems.userId, userId), eq5(cartItems.productId, parsed.data.productId))).limit(1);
    }
    if (!existing) {
      return res.json({ deleted: false, quantity: 0 });
    }
    if (existing.quantity <= 1) {
      await db.delete(cartItems).where(and3(eq5(cartItems.id, existing.id), eq5(cartItems.userId, userId)));
      return res.json({ deleted: true, quantity: 0 });
    }
    const [updated] = await db.update(cartItems).set({ quantity: existing.quantity - 1 }).where(and3(eq5(cartItems.id, existing.id), eq5(cartItems.userId, userId))).returning();
    res.json(updated);
  } catch (error) {
    console.error("Cart decrement error:", error);
    res.status(500).json({ error: "Failed to update cart item" });
  }
});
var addRoutineToCartSchema = z.object({
  productIds: z.array(z.number().int().positive()).max(50).optional()
}).optional();
app.post("/api/cart/add-routine", requireAuth, async (req, res) => {
  const parsedBody = addRoutineToCartSchema.safeParse(req.body);
  const selectedFilter = parsedBody.success && parsedBody.data?.productIds !== void 0 ? new Set(parsedBody.data.productIds) : null;
  try {
    const userId = req.dbUser.id;
    const [routine] = await db.select().from(routines).where(and3(eq5(routines.userId, userId), eq5(routines.isActive, true))).orderBy(desc(routines.createdAt)).limit(1);
    if (!routine) {
      return res.status(404).json({ error: "No active routine found" });
    }
    const stepProducts = await db.select({ product: products }).from(routineSteps).innerJoin(products, eq5(routineSteps.productId, products.id)).where(eq5(routineSteps.routineId, routine.id));
    const uniqueProds = Array.from(new Map(stepProducts.map((s) => [s.product.id, s.product])).values()).filter((p) => selectedFilter ? selectedFilter.has(p.id) : true);
    const added = [];
    const unavailable = [];
    for (const prod of uniqueProds) {
      if (!prod.isAvailable || prod.stock <= 0 || prod.status !== "active") {
        unavailable.push({ id: prod.id, nameEn: prod.nameEn, nameFa: prod.nameFa });
        continue;
      }
      const variantLabel = prod.variants[0]?.label || "Standard";
      const existing = await db.select().from(cartItems).where(and3(eq5(cartItems.userId, userId), eq5(cartItems.productId, prod.id))).limit(1);
      if (existing.length === 0) {
        await db.insert(cartItems).values({
          userId,
          productId: prod.id,
          variantLabel,
          quantity: 1
        });
      }
      added.push(prod.id);
    }
    res.json({ addedCount: added.length, unavailable });
  } catch (error) {
    console.error("Buy complete routine error:", error);
    res.status(500).json({ error: "Failed to add routine products to cart" });
  }
});
app.patch("/api/cart/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const qty = Number(req.body.quantity);
  if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1 || qty > 20) {
    return res.status(400).json({ error: "Invalid cart quantity" });
  }
  try {
    const [existingRow] = await db.select({ item: cartItems, product: products }).from(cartItems).innerJoin(products, eq5(cartItems.productId, products.id)).where(and3(eq5(cartItems.id, id), eq5(cartItems.userId, req.dbUser.id))).limit(1);
    if (!existingRow) return res.status(404).json({ error: "Cart item not found" });
    if (!existingRow.product.isAvailable || existingRow.product.stock < qty) {
      return res.status(400).json({
        error: `\u062D\u062F\u0627\u06A9\u062B\u0631 \u0645\u0648\u062C\u0648\u062F\u06CC \u0641\u0639\u0644\u06CC ${existingRow.product.nameFa || existingRow.product.nameEn} \u0628\u0631\u0627\u0628\u0631 ${existingRow.product.stock} \u0639\u062F\u062F \u0627\u0633\u062A`
      });
    }
    const [updated] = await db.update(cartItems).set({ quantity: qty }).where(and3(eq5(cartItems.id, id), eq5(cartItems.userId, req.dbUser.id))).returning();
    res.json(updated);
  } catch (error) {
    console.error("Cart update error:", error);
    res.status(500).json({ error: "Failed to update cart item" });
  }
});
app.delete("/api/cart/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid cart item id" });
  try {
    await db.delete(cartItems).where(and3(eq5(cartItems.id, id), eq5(cartItems.userId, req.dbUser.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error("Cart delete error:", error);
    res.status(500).json({ error: "Failed to remove cart item" });
  }
});
var TOMAN_PER_USD_CENT = 680;
function toZarinpalMobile(rawPhone) {
  if (!rawPhone) return void 0;
  const digits = extractNormalizedPhoneDigits(rawPhone);
  if (/^\+989\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^09\d{9}$/.test(digits)) return digits;
  return void 0;
}
function toZarinpalEmail(rawEmail) {
  if (!rawEmail) return void 0;
  const trimmed = rawEmail.trim();
  if (!trimmed || trimmed.endsWith(".beautyt.local")) return void 0;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : void 0;
}
function getZarinpalConfig() {
  const raw = (process.env.ZARINPAL_MERCHANT_ID || "").trim();
  const merchantId = raw && raw !== "MY_ZARINPAL_MERCHANT_ID" ? raw : null;
  const isSandbox = process.env.ZARINPAL_SANDBOX !== "false";
  return { merchantId, isSandbox };
}
function isValidZarinpalUuid(merchantId) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(merchantId.trim());
}
async function testZarinpalGatewayConnection() {
  const { merchantId, isSandbox } = getZarinpalConfig();
  const apiBase = isSandbox ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";
  const endpoint = `${apiBase}/pg/v4/payment/request.json`;
  if (!merchantId) {
    return {
      configured: false,
      sandbox: isSandbox,
      ok: false,
      merchantFormatValid: false,
      endpoint,
      error: isSandbox ? "\u0645\u0631\u0686\u0646\u062A\u200C\u0622\u06CC\u062F\u06CC \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A (\u062F\u0631\u06AF\u0627\u0647 \u062A\u0639\u0627\u0645\u0644\u06CC \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC \u0641\u0639\u0627\u0644 \u0627\u0633\u062A)." : "ZARINPAL_SANDBOX=false \u062A\u0646\u0638\u06CC\u0645 \u0634\u062F\u0647 \u0648\u0644\u06CC ZARINPAL_MERCHANT_ID \u0648\u0627\u0631\u062F \u0646\u0634\u062F\u0647 \u0627\u0633\u062A."
    };
  }
  const merchantFormatValid = isValidZarinpalUuid(merchantId);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8e3);
    const resp = await fetch(`${apiBase}/pg/v4/payment/verify.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: 1e3,
        authority: "000000000000000000000000000000000000"
      }),
      signal: controller.signal
    }).finally(() => clearTimeout(timer));
    const json = await resp.json().catch(() => null);
    const reachable = resp.status < 500 && Boolean(json);
    return {
      configured: true,
      sandbox: isSandbox,
      ok: reachable && merchantFormatValid,
      merchantFormatValid,
      endpoint,
      ...!merchantFormatValid ? { error: "\u0641\u0631\u0645\u062A ZARINPAL_MERCHANT_ID \u0628\u0627\u06CC\u062F UUID \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u06F3\u06F6 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631\u06CC \u0628\u0627\u0634\u062F." } : !reachable ? { error: `\u067E\u0627\u0633\u062E \u063A\u06CC\u0631\u0645\u0646\u062A\u0638\u0631\u0647 \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 (${resp.status})` } : {}
    };
  } catch (err) {
    return {
      configured: true,
      sandbox: isSandbox,
      ok: false,
      merchantFormatValid,
      endpoint,
      error: err instanceof Error ? err.message : "Zarinpal gateway unreachable"
    };
  }
}
function extractZarinpalError(json, fallback) {
  if (!json) return fallback;
  const errs = json.errors;
  if (Array.isArray(errs) && errs.length > 0) {
    const first = errs[0];
    return `\u062E\u0637\u0627\u06CC \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 (${first.code ?? ""}): ${first.message || fallback}`;
  }
  if (errs && typeof errs === "object") {
    const obj = errs;
    if (obj.message || obj.code !== void 0) {
      return `\u062E\u0637\u0627\u06CC \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 (${obj.code ?? ""}): ${obj.message || fallback}`;
    }
  }
  if (json.data?.message) {
    return `\u062E\u0637\u0627\u06CC \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 (${json.data.code ?? ""}): ${json.data.message}`;
  }
  return fallback;
}
async function initiateZarinpalPayment(params) {
  const { merchantId, isSandbox } = getZarinpalConfig();
  const payableAmount = Math.round(params.amountIrr);
  if (!Number.isFinite(payableAmount) || payableAmount < 1e3) {
    throw new Error("\u062D\u062F\u0627\u0642\u0644 \u0645\u0628\u0644\u063A \u0642\u0627\u0628\u0644 \u067E\u0631\u062F\u0627\u062E\u062A \u062F\u0631 \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u06F1,\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0627\u0633\u062A.");
  }
  if (!isSandbox && !merchantId) {
    throw new Error("\u062D\u0627\u0644\u062A \u0648\u0627\u0642\u0639\u06CC \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u0641\u0639\u0627\u0644 \u0627\u0633\u062A \u0627\u0645\u0627 ZARINPAL_MERCHANT_ID \u062F\u0631 \u0633\u0631\u0648\u0631 \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.");
  }
  if (merchantId) {
    const apiBase = isSandbox ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";
    const startPayBase = isSandbox ? "https://sandbox.zarinpal.com" : "https://www.zarinpal.com";
    const metadata = {};
    const validMobile = toZarinpalMobile(params.mobile);
    const validEmail = toZarinpalEmail(params.email);
    if (validMobile) metadata.mobile = validMobile;
    if (validEmail) metadata.email = validEmail;
    const resp = await fetch(`${apiBase}/pg/v4/payment/request.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: payableAmount,
        currency: "IRT",
        description: params.description.slice(0, 250),
        callback_url: params.callbackUrl,
        ...Object.keys(metadata).length > 0 ? { metadata } : {}
      })
    });
    const json = await resp.json().catch(() => null);
    if (resp.ok && json?.data?.code === 100 && json.data.authority) {
      return {
        mode: isSandbox ? "sandbox" : "live",
        authority: json.data.authority,
        paymentUrl: `${startPayBase}/pg/StartPay/${json.data.authority}`
      };
    }
    throw new Error(extractZarinpalError(json, "\u062E\u0637\u0627 \u062F\u0631 \u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u062F\u0631\u06AF\u0627\u0647 \u067E\u0631\u062F\u0627\u062E\u062A \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644"));
  }
  const demoAuthority = `ZPS-${crypto3.randomBytes(10).toString("hex").toUpperCase()}`;
  return { mode: "demo_sandbox", authority: demoAuthority, paymentUrl: null };
}
async function verifyZarinpalGateway(authority, amountIrr) {
  const { merchantId, isSandbox } = getZarinpalConfig();
  if (!isSandbox && !merchantId) {
    throw new Error("ZARINPAL_MERCHANT_ID \u0628\u0631\u0627\u06CC \u062A\u0627\u06CC\u06CC\u062F \u067E\u0631\u062F\u0627\u062E\u062A \u0648\u0627\u0642\u0639\u06CC \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.");
  }
  if (!isSandbox && authority.startsWith("ZPS-")) {
    throw new Error("\u06A9\u062F \u062A\u0631\u0627\u06A9\u0646\u0634 \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC \u062F\u0631 \u062D\u0627\u0644\u062A \u067E\u0631\u062F\u0627\u062E\u062A \u0648\u0627\u0642\u0639\u06CC \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A.");
  }
  if (merchantId && !authority.startsWith("ZPS-")) {
    const apiBase = isSandbox ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";
    const resp = await fetch(`${apiBase}/pg/v4/payment/verify.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: Math.max(1e3, Math.round(amountIrr)),
        authority
      })
    });
    const json = await resp.json().catch(() => null);
    if (json?.data?.code === 100 || json?.data?.code === 101) {
      return String(json.data.ref_id || `ZP-${Date.now()}`);
    }
    throw new Error(extractZarinpalError(json, "\u062A\u0627\u06CC\u06CC\u062F \u062A\u0631\u0627\u06A9\u0646\u0634 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F"));
  }
  return `ZP-${crypto3.randomInt(1e7, 99999999)}`;
}
async function finalizeZarinpalTransaction(params) {
  const { authority, status, kind, expectedUserId } = params;
  if (kind === "wallet") {
    const whereClause2 = expectedUserId ? and3(eq5(walletTransactions.authority, authority), eq5(walletTransactions.userId, expectedUserId)) : eq5(walletTransactions.authority, authority);
    const [tx] = await db.select().from(walletTransactions).where(whereClause2).limit(1);
    if (!tx) return { found: false, verified: false, kind: "wallet" };
    if (tx.status === "paid") {
      return {
        found: true,
        verified: true,
        refId: tx.refId,
        kind: "wallet",
        amountIrr: tx.amountIrr
      };
    }
    if (status !== "OK") {
      await db.update(walletTransactions).set({ status: "failed" }).where(and3(eq5(walletTransactions.id, tx.id), ne(walletTransactions.status, "paid")));
      return { found: true, verified: false, kind: "wallet", amountIrr: tx.amountIrr };
    }
    if (!Number.isFinite(tx.amountIrr) || tx.amountIrr <= 0) {
      return { found: true, verified: false, kind: "wallet", amountIrr: 0 };
    }
    const refId2 = await verifyZarinpalGateway(authority, tx.amountIrr);
    await db.transaction(async (trx) => {
      const [claimed] = await trx.update(walletTransactions).set({ status: "paid", refId: refId2 }).where(and3(eq5(walletTransactions.id, tx.id), ne(walletTransactions.status, "paid"))).returning({ id: walletTransactions.id });
      if (claimed) {
        await trx.update(users).set({
          walletBalanceIrr: sql`${users.walletBalanceIrr} + ${tx.amountIrr}`,
          walletBalanceUsd: sql`${users.walletBalanceUsd} + ${tx.amountUsd}`
        }).where(eq5(users.id, tx.userId));
      }
    });
    return { found: true, verified: true, refId: refId2, kind: "wallet", amountIrr: tx.amountIrr };
  }
  const whereClause = expectedUserId ? and3(eq5(orders.zarinpalAuthority, authority), eq5(orders.userId, expectedUserId)) : eq5(orders.zarinpalAuthority, authority);
  const [order] = await db.select().from(orders).where(whereClause).limit(1);
  if (!order) return { found: false, verified: false, kind: "order" };
  if (order.paymentStatus === "paid") {
    return {
      found: true,
      verified: true,
      refId: order.zarinpalRefId,
      orderNumber: order.orderNumber,
      kind: "order",
      amountIrr: order.totalIrr
    };
  }
  if (status !== "OK") {
    await db.update(orders).set({ paymentStatus: "failed", status: "awaiting_payment" }).where(and3(eq5(orders.id, order.id), ne(orders.paymentStatus, "paid")));
    return {
      found: true,
      verified: false,
      orderNumber: order.orderNumber,
      kind: "order",
      amountIrr: order.totalIrr
    };
  }
  const refId = await verifyZarinpalGateway(authority, order.totalIrr || order.totalUsd * TOMAN_PER_USD_CENT);
  let newlyConfirmed = false;
  let refundedDueToStock = false;
  const confirmedAt = (/* @__PURE__ */ new Date()).toISOString();
  const confirmedShippingDetails = {
    ...order.shippingDetails,
    stageTimestamps: {
      ...order.shippingDetails?.stageTimestamps || {},
      confirmed: confirmedAt
    }
  };
  const txOutcome = await db.transaction(async (trx) => {
    const [claimed] = await trx.update(orders).set({
      paymentStatus: "paid",
      zarinpalRefId: refId,
      status: "confirmed",
      shippingDetails: confirmedShippingDetails
    }).where(and3(eq5(orders.id, order.id), ne(orders.paymentStatus, "paid"))).returning({ id: orders.id });
    if (!claimed) {
      return { alreadyProcessed: true };
    }
    const decremented = [];
    let stockShortage = false;
    for (const item of order.items) {
      const [prodRow] = await trx.select().from(products).where(eq5(products.id, item.productId)).limit(1);
      if (!prodRow) {
        stockShortage = true;
        break;
      }
      const [updatedProd] = await trx.update(products).set({
        stock: sql`${products.stock} - ${item.quantity}`,
        isAvailable: sql`(${products.stock} - ${item.quantity}) > 0`
      }).where(and3(eq5(products.id, item.productId), gte(products.stock, item.quantity))).returning({
        id: products.id,
        stock: products.stock,
        variants: products.variants
      });
      if (!updatedProd) {
        stockShortage = true;
        break;
      }
      const nextVariants = updatedProd.variants.length > 0 ? updatedProd.variants.map((v, i) => i === 0 ? { ...v, stock: updatedProd.stock } : v) : updatedProd.variants;
      await trx.update(products).set({ variants: nextVariants }).where(eq5(products.id, updatedProd.id));
      decremented.push({
        productId: item.productId,
        quantity: item.quantity,
        prevStock: updatedProd.stock + item.quantity,
        prevVariants: prodRow.variants,
        productRow: prodRow
      });
      await trx.insert(inventoryMovements).values({
        productId: item.productId,
        orderId: order.id,
        movementType: "sale_decrement",
        delta: -item.quantity,
        stockBefore: updatedProd.stock + item.quantity,
        stockAfter: updatedProd.stock,
        reason: `\u06A9\u0633\u0631 \u0645\u0648\u062C\u0648\u062F\u06CC \u067E\u0633 \u0627\u0632 \u062A\u0627\u06CC\u06CC\u062F \u067E\u0631\u062F\u0627\u062E\u062A \u0633\u0641\u0627\u0631\u0634 ${order.orderNumber}`,
        actorUserId: order.userId
      });
    }
    if (stockShortage) {
      for (const rev of decremented) {
        await trx.update(products).set({
          stock: rev.prevStock,
          isAvailable: rev.prevStock > 0,
          variants: rev.prevVariants
        }).where(eq5(products.id, rev.productId));
        await trx.insert(inventoryMovements).values({
          productId: rev.productId,
          orderId: order.id,
          movementType: "cancel_restore",
          delta: rev.quantity,
          stockBefore: rev.prevStock - rev.quantity,
          stockAfter: rev.prevStock,
          reason: `\u0628\u0627\u0632\u06AF\u0634\u062A \u0645\u0648\u062C\u0648\u062F\u06CC \u0628\u0647\u200C\u062F\u0644\u06CC\u0644 \u0627\u062A\u0645\u0627\u0645 \u0645\u0648\u062C\u0648\u062F\u06CC \u0647\u0645\u0632\u0645\u0627\u0646 \u062F\u0631 \u0633\u0641\u0627\u0631\u0634 ${order.orderNumber}`,
          actorUserId: order.userId
        });
      }
      const refundIrr = Math.max(0, order.totalIrr || order.totalUsd * TOMAN_PER_USD_CENT);
      const refundUsd = Math.max(0, order.totalUsd || Math.round(refundIrr / TOMAN_PER_USD_CENT));
      await trx.update(orders).set({ paymentStatus: "failed", status: "cancelled", zarinpalRefId: refId, stockRestored: true }).where(eq5(orders.id, order.id));
      await trx.insert(orderStatusHistory).values({
        orderId: order.id,
        fromStatus: order.status,
        toStatus: "cancelled",
        changedByUserId: order.userId,
        actorRole: "system",
        note: "\u0627\u062A\u0645\u0627\u0645 \u0645\u0648\u062C\u0648\u062F\u06CC \u0647\u0645\u200C\u0632\u0645\u0627\u0646 \u067E\u0633 \u0627\u0632 \u067E\u0631\u062F\u0627\u062E\u062A\u061B \u0645\u0628\u0644\u063A \u0628\u0647 \u06A9\u06CC\u0641 \u067E\u0648\u0644 \u0645\u0634\u062A\u0631\u06CC \u0628\u0631\u06AF\u0634\u062A \u062F\u0627\u062F\u0647 \u0634\u062F.",
        smsTriggered: false
      });
      await trx.update(users).set({
        walletBalanceIrr: sql`${users.walletBalanceIrr} + ${refundIrr}`,
        walletBalanceUsd: sql`${users.walletBalanceUsd} + ${refundUsd}`
      }).where(eq5(users.id, order.userId));
      await trx.insert(walletTransactions).values({
        userId: order.userId,
        type: "topup",
        amountUsd: refundUsd,
        amountIrr: refundIrr,
        method: "zarinpal",
        status: "paid",
        refId,
        descriptionEn: `Automatic wallet refund for out-of-stock order ${order.orderNumber}`,
        descriptionFa: `\u0628\u0627\u0632\u06AF\u0634\u062A \u062E\u0648\u062F\u06A9\u0627\u0631 \u0645\u0628\u0644\u063A \u0633\u0641\u0627\u0631\u0634 ${order.orderNumber} \u0628\u0647 \u06A9\u06CC\u0641 \u067E\u0648\u0644 \u0628\u0647\u200C\u062F\u0644\u06CC\u0644 \u0627\u062A\u0645\u0627\u0645 \u0645\u0648\u062C\u0648\u062F\u06CC`
      });
      await trx.insert(auditLogs).values({
        userId: order.userId,
        action: "order_auto_refunded_out_of_stock",
        resource: `order:${order.orderNumber}`
      });
      return { alreadyProcessed: false, stockShortage: true };
    }
    const totalSubtotal = Math.max(1, order.subtotalIrr || 0);
    for (const dec of decremented) {
      const matchedItem = order.items.find((it) => it.productId === dec.productId);
      const unitSaleIrr = matchedItem?.unitPriceIrr || dec.productRow.priceIrr || 0;
      const lineGrossIrr = unitSaleIrr * dec.quantity;
      const lineDiscountIrr = order.discountIrr > 0 ? Math.round(lineGrossIrr / totalSubtotal * order.discountIrr) : 0;
      const unitDiscountIrr = dec.quantity > 0 ? Math.round(lineDiscountIrr / dec.quantity) : 0;
      const lineRevenueIrr = Math.max(0, lineGrossIrr - lineDiscountIrr);
      const unitCostIrr = Math.max(0, dec.productRow.purchaseCostIrr || 0);
      const lineCostIrr = unitCostIrr * dec.quantity;
      await trx.insert(orderFinancialSnapshots).values({
        orderId: order.id,
        productId: dec.productId,
        productNameFa: matchedItem?.nameFa || dec.productRow.nameFa,
        productNameEn: matchedItem?.nameEn || dec.productRow.nameEn,
        category: dec.productRow.category,
        quantity: dec.quantity,
        unitCostIrr,
        unitSaleIrr,
        unitDiscountIrr,
        lineRevenueIrr,
        lineCostIrr,
        lineGrossProfitIrr: lineRevenueIrr - lineCostIrr
      });
    }
    await trx.insert(orderStatusHistory).values({
      orderId: order.id,
      fromStatus: order.status,
      toStatus: "confirmed",
      changedByUserId: order.userId,
      actorRole: "system",
      note: `\u067E\u0631\u062F\u0627\u062E\u062A \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u062A\u0627\u06CC\u06CC\u062F \u0634\u062F (\u06A9\u062F \u067E\u06CC\u06AF\u06CC\u0631\u06CC: ${refId})`,
      smsTriggered: true
    });
    if (order.promoCode) {
      await trx.update(promoCodes).set({ usedCount: sql`${promoCodes.usedCount} + 1` }).where(eq5(promoCodes.code, order.promoCode.toUpperCase()));
    }
    await trx.delete(cartItems).where(eq5(cartItems.userId, order.userId));
    return { alreadyProcessed: false, stockShortage: false };
  });
  if (!txOutcome.alreadyProcessed && txOutcome.stockShortage) {
    refundedDueToStock = true;
  } else if (!txOutcome.alreadyProcessed) {
    newlyConfirmed = true;
    invalidateCatalogCaches();
    invalidateProductEngagementCache();
  }
  if (newlyConfirmed) {
    const opSettings = await getOrInitStoreSettings();
    void enqueueCustomerOrderSms({
      orderId: order.id,
      orderNumber: order.orderNumber,
      phone: order.shippingDetails?.phone,
      eventType: "order_confirmed",
      refId,
      dedupeSuffix: "zarinpal"
    });
    void enqueueAdminNewOrderSms({
      orderId: order.id,
      orderNumber: order.orderNumber,
      createdAt: order.createdAt,
      customerName: order.shippingDetails?.fullName || "",
      customerPhone: order.shippingDetails?.phone || "",
      province: order.province || order.shippingDetails?.province || "",
      city: order.shippingDetails?.city || "",
      address: order.shippingDetails?.address || "",
      postalCode: order.shippingDetails?.postalCode || "",
      items: order.items,
      subtotalIrr: order.subtotalIrr,
      shippingFeeIrr: order.shippingFeeIrr,
      discountIrr: order.discountIrr,
      totalIrr: order.totalIrr,
      paymentMethod: "zarinpal",
      adminPhone: opSettings.adminSmsPhone,
      enabled: opSettings.adminSmsEnabled
    });
  }
  return {
    found: true,
    verified: newlyConfirmed || txOutcome.alreadyProcessed,
    ...refundedDueToStock ? { refundedToWallet: true } : {},
    refId,
    orderNumber: order.orderNumber,
    kind: "order",
    amountIrr: order.totalIrr
  };
}
app.get("/api/wallet", requireAuth, async (req, res) => {
  try {
    const userId = req.dbUser.id;
    const [freshUser] = await db.select().from(users).where(eq5(users.id, userId)).limit(1);
    const transactions = await db.select().from(walletTransactions).where(eq5(walletTransactions.userId, userId)).orderBy(desc(walletTransactions.createdAt)).limit(30);
    res.json({
      balanceUsd: freshUser?.walletBalanceUsd ?? 0,
      balanceIrr: freshUser?.walletBalanceIrr ?? 0,
      transactions
    });
  } catch (error) {
    console.error("Wallet fetch error:", error);
    res.status(500).json({ error: "Failed to load wallet" });
  }
});
app.post("/api/wallet/topup", paymentRateLimit, requireAuth, async (req, res) => {
  const parsed = z.object({
    amountIrr: z.number().int().min(1e4).max(1e8)
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Top-up amount must be between 10,000 and 100,000,000 Toman" });
  }
  try {
    const user = req.dbUser;
    const amountIrr = parsed.data.amountIrr;
    const amountUsd = Math.round(amountIrr / TOMAN_PER_USD_CENT);
    const appOrigin = resolveAppOrigin(req);
    const zp = await initiateZarinpalPayment({
      amountIrr,
      description: `Cafe Beauty Wallet Top-Up (${amountIrr.toLocaleString()} Toman)`,
      callbackUrl: `${appOrigin}/api/payments/zarinpal/callback?kind=wallet`,
      mobile: user.phone,
      email: user.email
    });
    const [tx] = await db.insert(walletTransactions).values({
      userId: user.id,
      type: "topup",
      amountUsd,
      amountIrr,
      method: "zarinpal",
      status: "pending",
      authority: zp.authority,
      descriptionEn: "Wallet top-up via Zarinpal",
      descriptionFa: "\u0634\u0627\u0631\u0698 \u06A9\u06CC\u0641 \u067E\u0648\u0644 \u0627\u0632 \u0637\u0631\u06CC\u0642 \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644"
    }).returning();
    res.json({
      transactionId: tx.id,
      authority: zp.authority,
      mode: zp.mode,
      paymentUrl: zp.paymentUrl,
      amountIrr
    });
  } catch (error) {
    console.error("Wallet top-up init error:", error);
    res.status(502).json({
      error: error instanceof Error ? error.message : "Failed to start Zarinpal wallet charge"
    });
  }
});
app.get("/api/orders", requireAuth, async (req, res) => {
  try {
    const rows = await db.select().from(orders).where(eq5(orders.userId, req.dbUser.id)).orderBy(desc(orders.createdAt));
    res.json(rows);
  } catch (error) {
    console.error("Orders fetch error:", error);
    res.status(500).json({ error: "Failed to fetch orders" });
  }
});
var checkoutSchema = z.object({
  currency: z.enum(["USD", "IRR"]).default("IRR"),
  paymentMethod: z.enum(["zarinpal", "wallet"]).default("zarinpal"),
  promoCode: z.string().max(30).optional(),
  saveAddress: z.boolean().optional(),
  shippingMethod: z.string().trim().max(40).optional(),
  shippingDetails: z.object({
    fullName: z.string().min(2).max(120),
    phone: z.string().min(6).max(30).transform((v) => toEnglishDigits(v)),
    address: z.string().min(5).max(300),
    province: z.string().max(80).optional().default(""),
    city: z.string().min(2).max(80),
    postalCode: z.string().min(3).max(20).transform((v) => toEnglishDigits(v))
  })
});
async function loadUserPromoEvaluationStats(userId, normalizedCode) {
  const qualifyingOrderFilter = and3(
    eq5(orders.userId, userId),
    ne(orders.status, "cancelled"),
    or2(
      eq5(orders.paymentStatus, "paid"),
      inArray(orders.status, ["confirmed", "preparing", "shipped", "delivered"])
    )
  );
  const [{ value: userCompletedOrdersCount }] = await db.select({ value: count2() }).from(orders).where(qualifyingOrderFilter);
  const [{ value: userPromoUsedCount }] = await db.select({ value: count2() }).from(orders).where(and3(qualifyingOrderFilter, eq5(orders.promoCode, normalizedCode)));
  return {
    userCompletedOrdersCount: Number(userCompletedOrdersCount) || 0,
    userPromoUsedCount: Number(userPromoUsedCount) || 0
  };
}
app.post("/api/orders/validate-promo", requireAuth, async (req, res) => {
  const parsed = z.object({ code: z.string().trim().min(1).max(40) }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ valid: false, discountPercent: 0, error: "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0645\u0639\u062A\u0628\u0631 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F" });
  }
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser.id;
    const normalized = toEnglishDigits(parsed.data.code).trim().toUpperCase();
    const [promoRow] = await db.select().from(promoCodes).where(eq5(promoCodes.code, normalized)).limit(1);
    if (!promoRow) {
      return res.status(404).json({
        valid: false,
        discountPercent: 0,
        error: "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0648\u0627\u0631\u062F\u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A \u06CC\u0627 \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F."
      });
    }
    const cartRows = await db.select({ item: cartItems, product: products }).from(cartItems).innerJoin(products, eq5(cartItems.productId, products.id)).where(eq5(cartItems.userId, userId));
    const promoItems = cartRows.map((r) => {
      const variantPricing = resolveVariantPricing(r.product, r.item.variantLabel);
      const discounted = applyProductDiscount(
        variantPricing.unitPriceUsd,
        variantPricing.unitPriceIrr,
        r.product.discountPercent
      );
      return {
        productId: r.product.id,
        unitPriceUsd: discounted.finalUsd,
        unitPriceIrr: discounted.finalIrr,
        quantity: r.item.quantity
      };
    });
    const storefront = await getOrInitStorefrontConfig();
    const stats = await loadUserPromoEvaluationStats(userId, normalized);
    const evaluation = evaluatePromoForCart({
      promo: promoRow,
      items: promoItems,
      shippingFeeIrr: storefront.filterConfig.shippingFeeIrr ?? 0,
      freeShippingThresholdIrr: storefront.filterConfig.freeShippingThresholdIrr ?? 0,
      userCompletedOrdersCount: stats.userCompletedOrdersCount,
      userPromoUsedCount: stats.userPromoUsedCount,
      tomanPerUsdCent: TOMAN_PER_USD_CENT
    });
    if (!evaluation.valid) {
      return res.status(400).json({
        valid: false,
        discountPercent: 0,
        error: evaluation.errorFa || evaluation.errorEn || "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0642\u0627\u0628\u0644 \u0627\u0639\u0645\u0627\u0644 \u0646\u06CC\u0633\u062A.",
        errorEn: evaluation.errorEn
      });
    }
    return res.json(evaluation);
  } catch (error) {
    console.error("Validate promo error:", error);
    return res.status(500).json({ valid: false, discountPercent: 0, error: "\u062E\u0637\u0627 \u062F\u0631 \u0628\u0631\u0631\u0633\u06CC \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641" });
  }
});
app.post("/api/orders", paymentRateLimit, requireAuth, async (req, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid shipping details" });
  try {
    await ensureDatabaseSeeded();
    const userId = req.dbUser.id;
    const rows = await db.select({ item: cartItems, product: products }).from(cartItems).innerJoin(products, eq5(cartItems.productId, products.id)).where(eq5(cartItems.userId, userId));
    if (rows.length === 0) {
      return res.status(400).json({ error: "Your cart is empty" });
    }
    let subtotalUsd = 0;
    let subtotalIrr = 0;
    const orderItems = [];
    const promoItems = [];
    for (const r of rows) {
      const variantPricing = resolveVariantPricing(r.product, r.item.variantLabel);
      if (!r.product.isAvailable || r.product.stock < r.item.quantity || variantPricing.availableStock < r.item.quantity) {
        return res.status(400).json({
          error: `${r.product.nameEn} has insufficient stock (${r.product.stock} available)`
        });
      }
      const discounted = applyProductDiscount(
        variantPricing.unitPriceUsd,
        variantPricing.unitPriceIrr,
        r.product.discountPercent
      );
      subtotalUsd += discounted.finalUsd * r.item.quantity;
      subtotalIrr += discounted.finalIrr * r.item.quantity;
      orderItems.push({
        productId: r.product.id,
        nameEn: r.product.nameEn,
        nameFa: r.product.nameFa,
        variantLabel: r.item.variantLabel,
        quantity: r.item.quantity,
        unitPriceUsd: discounted.finalUsd,
        unitPriceIrr: discounted.finalIrr
      });
      promoItems.push({
        productId: r.product.id,
        unitPriceUsd: discounted.finalUsd,
        unitPriceIrr: discounted.finalIrr,
        quantity: r.item.quantity
      });
    }
    const storefront = await getOrInitStorefrontConfig();
    const opSettings = await getOrInitStoreSettings();
    const activeShippingRules = await getOrInitShippingRules();
    const configShippingFee = storefront.filterConfig.shippingFeeIrr ?? 0;
    const configFreeThreshold = storefront.filterConfig.freeShippingThresholdIrr ?? 0;
    const totalWeightGrams = rows.reduce(
      (sum, r) => sum + Math.max(50, r.product.weightGrams || 150) * r.item.quantity,
      0
    );
    const shippingMethod = (parsed.data.shippingMethod || "pishtaz").trim().toLowerCase();
    const province = (parsed.data.shippingDetails.province || "").trim();
    const smartQuote = calculateShippingQuote({
      rules: activeShippingRules,
      province,
      city: parsed.data.shippingDetails.city,
      methodCode: shippingMethod,
      subtotalIrr,
      totalWeightGrams,
      fallbackFeeIrr: configShippingFee,
      fallbackFreeThresholdIrr: configFreeThreshold
    });
    const rawPromoCode = parsed.data.promoCode ? toEnglishDigits(parsed.data.promoCode).trim().toUpperCase() : "";
    let appliedPromoRow = null;
    let discountUsd = 0;
    let discountIrr = 0;
    let shippingFeeIrr = smartQuote.finalShippingIrr;
    let freeShippingApplied = smartQuote.freeShippingApplied;
    let totalUsd = subtotalUsd + Math.round(shippingFeeIrr / TOMAN_PER_USD_CENT);
    let totalIrr = subtotalIrr + shippingFeeIrr;
    if (rawPromoCode) {
      const [foundPromo] = await db.select().from(promoCodes).where(eq5(promoCodes.code, rawPromoCode)).limit(1);
      if (!foundPromo) {
        return res.status(400).json({ error: "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0648\u0627\u0631\u062F\u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      }
      const stats = await loadUserPromoEvaluationStats(userId, rawPromoCode);
      const evaluation = evaluatePromoForCart({
        promo: foundPromo,
        items: promoItems,
        shippingFeeIrr: smartQuote.rawShippingIrr,
        freeShippingThresholdIrr: smartQuote.freeThresholdIrr,
        userCompletedOrdersCount: stats.userCompletedOrdersCount,
        userPromoUsedCount: stats.userPromoUsedCount,
        tomanPerUsdCent: TOMAN_PER_USD_CENT
      });
      if (!evaluation.valid) {
        return res.status(400).json({ error: evaluation.errorFa || evaluation.errorEn || "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      }
      appliedPromoRow = foundPromo;
      discountUsd = evaluation.discountUsd;
      discountIrr = evaluation.discountIrr;
      shippingFeeIrr = evaluation.finalShippingFeeIrr;
      freeShippingApplied = evaluation.freeShipping;
      totalUsd = evaluation.totalUsd;
      totalIrr = evaluation.totalIrr;
    }
    const actualShippingCostIrr = Math.max(0, opSettings.defaultActualShippingShareIrr || smartQuote.rawShippingIrr);
    const packagingCostIrr = Math.max(0, opSettings.defaultPackagingCostIrr || 0);
    totalUsd = Math.max(0, Math.round(totalUsd));
    totalIrr = Math.max(0, Math.round(totalIrr));
    const orderNumber = `BT-${Date.now().toString(36).toUpperCase()}-${crypto3.randomBytes(2).toString("hex").toUpperCase()}`;
    if (parsed.data.saveAddress) {
      const existingAddrs = await db.select({ id: savedAddresses.id }).from(savedAddresses).where(eq5(savedAddresses.userId, userId));
      await db.insert(savedAddresses).values({
        userId,
        label: parsed.data.shippingDetails.city,
        ...parsed.data.shippingDetails,
        isDefault: existingAddrs.length === 0
      });
    }
    if (parsed.data.paymentMethod === "wallet") {
      const paidResult = await db.transaction(async (tx) => {
        if (totalIrr > 0) {
          const [debitedUser] = await tx.update(users).set({
            walletBalanceIrr: sql`${users.walletBalanceIrr} - ${totalIrr}`,
            walletBalanceUsd: sql`GREATEST(0, ${users.walletBalanceUsd} - ${totalUsd})`
          }).where(and3(eq5(users.id, userId), gte(users.walletBalanceIrr, totalIrr))).returning();
          if (!debitedUser) {
            return { error: "INSUFFICIENT_WALLET" };
          }
        }
        if (appliedPromoRow) {
          const [claimedPromo] = await tx.update(promoCodes).set({ usedCount: sql`${promoCodes.usedCount} + 1` }).where(
            and3(
              eq5(promoCodes.id, appliedPromoRow.id),
              or2(
                isNull2(promoCodes.usageLimit),
                eq5(promoCodes.usageLimit, 0),
                lt(promoCodes.usedCount, promoCodes.usageLimit)
              )
            )
          ).returning({ id: promoCodes.id });
          if (!claimedPromo) {
            throw new Error("\u0638\u0631\u0641\u06CC\u062A \u06A9\u0644 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0628\u0647 \u0627\u062A\u0645\u0627\u0645 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A.");
          }
        }
        for (const r of rows) {
          const [updatedProd] = await tx.update(products).set({
            stock: sql`${products.stock} - ${r.item.quantity}`,
            isAvailable: sql`(${products.stock} - ${r.item.quantity}) > 0`
          }).where(and3(eq5(products.id, r.product.id), gte(products.stock, r.item.quantity))).returning({
            id: products.id,
            stock: products.stock,
            variants: products.variants
          });
          if (!updatedProd) {
            throw new Error(`\u0645\u0648\u062C\u0648\u062F\u06CC \u0645\u062D\u0635\u0648\u0644 ${r.product.nameFa || r.product.nameEn} \u06A9\u0627\u0641\u06CC \u0646\u06CC\u0633\u062A.`);
          }
          const nextVariants = updatedProd.variants.length > 0 ? updatedProd.variants.map((v, i) => i === 0 ? { ...v, stock: updatedProd.stock } : v) : updatedProd.variants;
          await tx.update(products).set({ variants: nextVariants }).where(eq5(products.id, updatedProd.id));
        }
        const [createdOrder2] = await tx.insert(orders).values({
          userId,
          orderNumber,
          items: orderItems,
          subtotalUsd,
          discountUsd,
          totalUsd,
          subtotalIrr,
          discountIrr,
          shippingFeeIrr,
          actualShippingCostIrr,
          packagingCostIrr,
          totalWeightGrams,
          shippingMethod,
          province,
          totalIrr,
          promoCode: appliedPromoRow ? appliedPromoRow.code : null,
          freeShippingApplied,
          currency: parsed.data.currency,
          paymentMethod: "wallet",
          paymentStatus: "paid",
          status: "confirmed",
          carrierProvider: opSettings.postalCarrierDefault || "iran_post",
          shippingDetails: {
            ...parsed.data.shippingDetails,
            province,
            shippingMethod,
            stageTimestamps: {
              awaiting_payment: (/* @__PURE__ */ new Date()).toISOString(),
              confirmed: (/* @__PURE__ */ new Date()).toISOString()
            }
          }
        }).returning();
        const safeSub = Math.max(1, subtotalIrr);
        for (const r of rows) {
          const discounted = applyProductDiscount(
            resolveVariantPricing(r.product, r.item.variantLabel).unitPriceUsd,
            resolveVariantPricing(r.product, r.item.variantLabel).unitPriceIrr,
            r.product.discountPercent
          );
          const lineGrossIrr = discounted.finalIrr * r.item.quantity;
          const lineDiscountIrr = discountIrr > 0 ? Math.round(lineGrossIrr / safeSub * discountIrr) : 0;
          const unitDiscountIrr = r.item.quantity > 0 ? Math.round(lineDiscountIrr / r.item.quantity) : 0;
          const lineRevenueIrr = Math.max(0, lineGrossIrr - lineDiscountIrr);
          const unitCostIrr = Math.max(0, r.product.purchaseCostIrr || 0);
          const lineCostIrr = unitCostIrr * r.item.quantity;
          await tx.insert(inventoryMovements).values({
            productId: r.product.id,
            orderId: createdOrder2.id,
            movementType: "sale_decrement",
            delta: -r.item.quantity,
            stockBefore: r.product.stock,
            stockAfter: Math.max(0, r.product.stock - r.item.quantity),
            reason: `\u0641\u0631\u0648\u0634 \u0633\u0641\u0627\u0631\u0634 ${orderNumber} (\u06A9\u06CC\u0641 \u067E\u0648\u0644)`,
            actorUserId: userId
          });
          await tx.insert(orderFinancialSnapshots).values({
            orderId: createdOrder2.id,
            productId: r.product.id,
            productNameFa: r.product.nameFa,
            productNameEn: r.product.nameEn,
            category: r.product.category,
            quantity: r.item.quantity,
            unitCostIrr,
            unitSaleIrr: discounted.finalIrr,
            unitDiscountIrr,
            lineRevenueIrr,
            lineCostIrr,
            lineGrossProfitIrr: lineRevenueIrr - lineCostIrr
          });
        }
        await tx.insert(orderStatusHistory).values({
          orderId: createdOrder2.id,
          fromStatus: "awaiting_payment",
          toStatus: "confirmed",
          changedByUserId: userId,
          actorRole: "system",
          note: "\u067E\u0631\u062F\u0627\u062E\u062A \u0633\u0641\u0627\u0631\u0634 \u0627\u0632 \u06A9\u06CC\u0641 \u067E\u0648\u0644 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0627\u0646\u062C\u0627\u0645 \u0634\u062F.",
          smsTriggered: true
        });
        await tx.insert(walletTransactions).values({
          userId,
          type: "purchase",
          amountUsd: totalUsd,
          amountIrr: totalIrr,
          method: "wallet",
          status: "paid",
          refId: orderNumber,
          descriptionEn: `Order payment ${orderNumber}`,
          descriptionFa: `\u067E\u0631\u062F\u0627\u062E\u062A \u0633\u0641\u0627\u0631\u0634 ${orderNumber} \u0627\u0632 \u06A9\u06CC\u0641 \u067E\u0648\u0644`
        });
        await tx.delete(cartItems).where(eq5(cartItems.userId, userId));
        return { order: createdOrder2 };
      });
      if ("error" in paidResult) {
        return res.status(400).json({ error: "Insufficient wallet balance. Please charge your wallet first." });
      }
      invalidateCatalogCaches();
      invalidateProductEngagementCache();
      void enqueueCustomerOrderSms({
        orderId: paidResult.order.id,
        orderNumber: paidResult.order.orderNumber,
        phone: parsed.data.shippingDetails.phone,
        eventType: "order_confirmed",
        dedupeSuffix: "wallet"
      });
      void enqueueAdminNewOrderSms({
        orderId: paidResult.order.id,
        orderNumber: paidResult.order.orderNumber,
        createdAt: paidResult.order.createdAt,
        customerName: parsed.data.shippingDetails.fullName,
        customerPhone: parsed.data.shippingDetails.phone,
        province,
        city: parsed.data.shippingDetails.city,
        address: parsed.data.shippingDetails.address,
        postalCode: parsed.data.shippingDetails.postalCode,
        items: orderItems,
        subtotalIrr,
        shippingFeeIrr,
        discountIrr,
        totalIrr,
        paymentMethod: "wallet",
        adminPhone: opSettings.adminSmsPhone,
        enabled: opSettings.adminSmsEnabled
      });
      return res.json({ order: paidResult.order, requiresGateway: false });
    }
    const payableIrr = Math.max(1e3, totalIrr);
    const appOrigin = resolveAppOrigin(req);
    const zp = await initiateZarinpalPayment({
      amountIrr: payableIrr,
      description: `\u0633\u0641\u0627\u0631\u0634 Cafe Beauty \u0634\u0645\u0627\u0631\u0647 ${orderNumber}`,
      callbackUrl: `${appOrigin}/api/payments/zarinpal/callback?kind=order`,
      mobile: parsed.data.shippingDetails.phone,
      email: req.dbUser.email
    });
    const [createdOrder] = await db.insert(orders).values({
      userId,
      orderNumber,
      items: orderItems,
      subtotalUsd,
      discountUsd,
      totalUsd,
      subtotalIrr,
      discountIrr,
      shippingFeeIrr,
      actualShippingCostIrr,
      packagingCostIrr,
      totalWeightGrams,
      shippingMethod,
      province,
      totalIrr: payableIrr,
      promoCode: appliedPromoRow ? appliedPromoRow.code : null,
      freeShippingApplied,
      currency: parsed.data.currency,
      paymentMethod: "zarinpal",
      paymentStatus: "pending",
      zarinpalAuthority: zp.authority,
      status: "awaiting_payment",
      carrierProvider: opSettings.postalCarrierDefault || "iran_post",
      shippingDetails: {
        ...parsed.data.shippingDetails,
        province,
        shippingMethod,
        stageTimestamps: { awaiting_payment: (/* @__PURE__ */ new Date()).toISOString() }
      }
    }).returning();
    await db.insert(orderStatusHistory).values({
      orderId: createdOrder.id,
      fromStatus: "awaiting_payment",
      toStatus: "awaiting_payment",
      changedByUserId: userId,
      actorRole: "customer",
      note: "\u062B\u0628\u062A \u0627\u0648\u0644\u06CC\u0647 \u0633\u0641\u0627\u0631\u0634 \u0648 \u0627\u0646\u062A\u0642\u0627\u0644 \u0628\u0647 \u062F\u0631\u06AF\u0627\u0647 \u067E\u0631\u062F\u0627\u062E\u062A \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644",
      smsTriggered: false
    });
    res.json({
      order: createdOrder,
      requiresGateway: true,
      authority: zp.authority,
      mode: zp.mode,
      paymentUrl: zp.paymentUrl
    });
  } catch (error) {
    console.error("Checkout error:", error);
    res.status(502).json({
      error: error instanceof Error ? error.message : "Failed to place order"
    });
  }
});
app.post("/api/orders/:id/retry-payment", paymentRateLimit, requireAuth, async (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: "Invalid order ID" });
  }
  try {
    const userId = req.dbUser.id;
    const [order] = await db.select().from(orders).where(and3(eq5(orders.id, orderId), eq5(orders.userId, userId))).limit(1);
    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }
    if (order.paymentStatus === "paid") {
      return res.status(400).json({ error: "Order is already paid" });
    }
    for (const item of order.items) {
      const [prod] = await db.select().from(products).where(eq5(products.id, item.productId)).limit(1);
      if (!prod || !prod.isAvailable || prod.stock < item.quantity) {
        return res.status(400).json({
          error: `\u0645\u0648\u062C\u0648\u062F\u06CC \u0645\u062D\u0635\u0648\u0644 ${item.nameFa || item.nameEn} \u062F\u0631 \u062D\u0627\u0644 \u062D\u0627\u0636\u0631 \u06A9\u0627\u0641\u06CC \u0646\u06CC\u0633\u062A.`
        });
      }
    }
    const payableIrr = Math.max(1e3, order.totalIrr || order.totalUsd * TOMAN_PER_USD_CENT);
    const appOrigin = resolveAppOrigin(req);
    const zp = await initiateZarinpalPayment({
      amountIrr: payableIrr,
      description: `\u067E\u0631\u062F\u0627\u062E\u062A \u0645\u062C\u062F\u062F \u0633\u0641\u0627\u0631\u0634 Cafe Beauty \u0634\u0645\u0627\u0631\u0647 ${order.orderNumber}`,
      callbackUrl: `${appOrigin}/api/payments/zarinpal/callback?kind=order`,
      mobile: order.shippingDetails?.phone || req.dbUser.phone,
      email: req.dbUser.email
    });
    await db.update(orders).set({
      totalIrr: payableIrr,
      paymentMethod: "zarinpal",
      paymentStatus: "pending",
      status: "awaiting_payment",
      zarinpalAuthority: zp.authority
    }).where(eq5(orders.id, order.id));
    res.json({
      orderId: order.id,
      orderNumber: order.orderNumber,
      amountIrr: payableIrr,
      authority: zp.authority,
      mode: zp.mode,
      paymentUrl: zp.paymentUrl
    });
  } catch (error) {
    console.error("Retry order payment error:", error);
    res.status(502).json({
      error: error instanceof Error ? error.message : "\u062E\u0637\u0627 \u062F\u0631 \u0627\u06CC\u062C\u0627\u062F \u0644\u06CC\u0646\u06A9 \u067E\u0631\u062F\u0627\u062E\u062A \u0645\u062C\u062F\u062F \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644"
    });
  }
});
app.get("/api/payments/zarinpal/callback", async (req, res) => {
  const authority = typeof req.query.Authority === "string" ? req.query.Authority.trim() : "";
  const zpStatus = req.query.Status === "OK" ? "OK" : "NOK";
  const kind = req.query.kind === "wallet" ? "wallet" : "order";
  const targetTab = kind === "wallet" ? "wallet" : "orders";
  const frontendBase = resolveFrontendBase();
  if (!authority) {
    return res.redirect(`${frontendBase}/profile?tab=${targetTab}&payment_result=failed`);
  }
  try {
    const result = await finalizeZarinpalTransaction({
      authority,
      status: zpStatus,
      kind
    });
    if (!result.found || !result.verified) {
      return res.redirect(
        `${frontendBase}/profile?tab=${targetTab}&payment_result=failed${result.orderNumber ? `&order_number=${encodeURIComponent(result.orderNumber)}` : ""}`
      );
    }
    const qs = new URLSearchParams({
      tab: targetTab,
      payment_result: result.refundedToWallet ? "refunded" : "success",
      ...result.refundedToWallet ? { refunded: "1" } : {},
      ...result.refId ? { ref_id: result.refId } : {},
      ...result.orderNumber ? { order_number: result.orderNumber } : {}
    });
    return res.redirect(`${frontendBase}/profile?${qs.toString()}`);
  } catch (error) {
    console.error("Zarinpal GET callback verification error:", error);
    const msg = error instanceof Error ? error.message : "Payment verification failed";
    return res.redirect(
      `${frontendBase}/profile?tab=${targetTab}&payment_result=error&payment_msg=${encodeURIComponent(msg.slice(0, 140))}`
    );
  }
});
app.post("/api/payments/zarinpal/verify", paymentRateLimit, requireAuth, async (req, res) => {
  const parsed = z.object({
    authority: z.string().min(4).max(120),
    status: z.enum(["OK", "NOK"]).default("OK"),
    kind: z.enum(["order", "wallet"])
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid payment verification payload" });
  }
  try {
    const result = await finalizeZarinpalTransaction({
      authority: parsed.data.authority,
      status: parsed.data.status,
      kind: parsed.data.kind,
      expectedUserId: req.dbUser.id
    });
    if (!result.found) {
      return res.status(404).json({
        error: parsed.data.kind === "wallet" ? "Wallet transaction not found" : "Order not found"
      });
    }
    res.json({
      verified: result.verified,
      refundedToWallet: Boolean(result.refundedToWallet),
      refId: result.refId,
      orderNumber: result.orderNumber,
      amountIrr: result.amountIrr,
      kind: result.kind
    });
  } catch (error) {
    console.error("Zarinpal verification error:", error);
    res.status(502).json({ error: error instanceof Error ? error.message : "Payment verification failed" });
  }
});
app.get("/api/me/export", requireAuth, async (req, res) => {
  try {
    const userId = req.dbUser.id;
    const [profile] = await db.select().from(skinProfiles).where(eq5(skinProfiles.userId, userId));
    const userAssessments = await db.select().from(assessments).where(eq5(assessments.userId, userId));
    const userRoutines = await db.select().from(routines).where(eq5(routines.userId, userId));
    const userOrders = await db.select().from(orders).where(eq5(orders.userId, userId));
    const userJourney = await db.select().from(skinJourneyEntries).where(eq5(skinJourneyEntries.userId, userId));
    res.json({
      exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
      user: serializeUserForClient(req.dbUser),
      skinProfile: profile || null,
      assessments: userAssessments,
      routines: userRoutines,
      orders: userOrders,
      skinJourney: userJourney
    });
  } catch (error) {
    console.error("Data export error:", error);
    res.status(500).json({ error: "Failed to export user data" });
  }
});
app.delete("/api/me", requireAuth, async (req, res) => {
  try {
    const userId = req.dbUser.id;
    await db.delete(users).where(eq5(users.id, userId));
    await deleteAllUserTrackingPhotos(userId);
    res.json({ deleted: true });
  } catch (error) {
    console.error("Account deletion error:", error);
    res.status(500).json({ error: "Failed to delete account" });
  }
});
var adminLoginRateWindow = /* @__PURE__ */ new Map();
function checkAdminGateRateLimit(key) {
  const now = Date.now();
  const entry = adminLoginRateWindow.get(key);
  if (!entry || entry.resetAt < now) {
    pruneRateWindowIfFull(adminLoginRateWindow, now);
    adminLoginRateWindow.set(key, { count: 1, resetAt: now + 10 * 6e4 });
    return true;
  }
  if (entry.count >= 10) return false;
  entry.count += 1;
  return true;
}
function getEnvAdminCredentials() {
  const rawPhone = (process.env.ADMIN_DESIGNATED_PHONE || "").trim();
  const rawPasscode = (process.env.ADMIN_DESIGNATED_PASSCODE || "").trim();
  if (!rawPhone || !rawPasscode) return null;
  const normalized = normalizeAdminIdentifier(rawPhone) || toEnglishDigits(rawPhone).replace(/\s+/g, "").toLowerCase();
  return { phone: normalized, passcode: toEnglishDigits(rawPasscode).trim() };
}
function safeCompareStrings(a, b) {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto3.timingSafeEqual(bufA, bufB);
}
app.get("/api/admin/access/status", requireAuth, async (req, res) => {
  try {
    const envCreds = getEnvAdminCredentials();
    const token = extractAdminTokenFromRequest(req) || "";
    const verified = token ? verifyAdminSessionToken(token) : null;
    const unlocked = Boolean(verified && verified.uid === req.dbUser.uid);
    if (envCreds) {
      return res.json({ configured: true, source: "env", unlocked });
    }
    const [row] = await db.select({ id: adminAccessConfig.id }).from(adminAccessConfig).limit(1);
    res.json({
      configured: Boolean(row),
      source: row ? "db" : "unconfigured",
      unlocked
    });
  } catch (error) {
    console.error("Admin access status error:", error);
    res.status(500).json({ error: "Failed to inspect admin gate status" });
  }
});
app.post("/api/admin/access/logout", (req, res) => {
  clearAdminAuthCookie(req, res);
  res.json({ unlocked: false });
});
function parseAdminGateBody(body, minIdentLen = 3, minPassLen = 4) {
  if (!body || typeof body !== "object") return null;
  const record = body;
  const rawIdent = typeof record.phone === "string" ? record.phone : typeof record.username === "string" ? record.username : typeof record.identifier === "string" ? record.identifier : "";
  const rawPass = typeof record.passcode === "string" ? toEnglishDigits(record.passcode).trim() : "";
  const cleanedIdent = toEnglishDigits(rawIdent).trim();
  const identifier = normalizeAdminIdentifier(cleanedIdent) || (cleanedIdent.length >= minIdentLen ? cleanedIdent.replace(/\s+/g, "").toLowerCase() : null);
  if (!identifier || rawPass.length < minPassLen || rawPass.length > 128) {
    return null;
  }
  return { identifier, passcode: rawPass };
}
app.post("/api/admin/access/claim", requireAuth, async (req, res) => {
  if (getEnvAdminCredentials()) {
    return res.status(409).json({
      error: "Admin credentials are managed by server environment configuration"
    });
  }
  const creds = parseAdminGateBody(req.body);
  if (!creds) {
    return res.status(400).json({
      error: "Enter a valid username or phone number (min 3 chars) and passcode (min 4 characters)"
    });
  }
  try {
    const salt = crypto3.randomBytes(16).toString("hex");
    const passcodeHash = crypto3.scryptSync(creds.passcode, salt, 64).toString("hex");
    const claimed = await db.transaction(async (tx) => {
      const existing = await tx.select({ id: adminAccessConfig.id }).from(adminAccessConfig).limit(1);
      if (existing.length > 0) return false;
      await tx.insert(adminAccessConfig).values({
        designatedPhone: creds.identifier,
        passcodeHash,
        salt,
        configuredByUserId: req.dbUser.id
      });
      return true;
    });
    if (!claimed) {
      return res.status(409).json({ error: "Admin username & passcode are already configured" });
    }
    const adminToken = signAdminSessionToken(req.dbUser.uid);
    setAdminAuthCookie(req, res, adminToken);
    res.status(201).json({ adminToken, source: "db" });
  } catch (error) {
    console.error("Admin access claim error:", error);
    res.status(500).json({ error: "Failed to configure admin access" });
  }
});
app.post("/api/admin/access/verify", requireAuth, async (req, res) => {
  if (!checkAdminGateRateLimit(`${req.ip}:${req.dbUser.id}`)) {
    return res.status(429).json({ error: "Too many login attempts. Please wait a few minutes." });
  }
  const creds = parseAdminGateBody(req.body, 1, 1);
  if (!creds) {
    return res.status(400).json({
      error: "Enter both username/phone and passcode"
    });
  }
  try {
    const envCreds = getEnvAdminCredentials();
    if (envCreds) {
      const phoneOk = safeCompareStrings(creds.identifier, envCreds.phone);
      const passOk = safeCompareStrings(creds.passcode, envCreds.passcode);
      if (!phoneOk || !passOk) {
        return res.status(401).json({ error: "Admin username/phone or passcode is incorrect" });
      }
      const adminToken2 = signAdminSessionToken(req.dbUser.uid);
      setAdminAuthCookie(req, res, adminToken2);
      return res.json({ adminToken: adminToken2, source: "env" });
    }
    const [row] = await db.select().from(adminAccessConfig).limit(1);
    if (!row) {
      return res.status(404).json({ error: "Admin access has not been configured yet" });
    }
    const storedNormalized = normalizeAdminIdentifier(row.designatedPhone) || row.designatedPhone.trim().toLowerCase();
    const identMatch = safeCompareStrings(creds.identifier, storedNormalized);
    const derivedHash = crypto3.scryptSync(creds.passcode, row.salt, 64).toString("hex");
    const passMatch = safeCompareStrings(derivedHash, row.passcodeHash);
    if (!identMatch || !passMatch) {
      return res.status(401).json({ error: "Admin username/phone or passcode is incorrect" });
    }
    const adminToken = signAdminSessionToken(req.dbUser.uid);
    setAdminAuthCookie(req, res, adminToken);
    res.json({ adminToken, source: "db" });
  } catch (error) {
    console.error("Admin access verify error:", error);
    res.status(500).json({ error: "Failed to verify admin credentials" });
  }
});
app.patch("/api/admin/access/credentials", requireAdmin, async (req, res) => {
  if (getEnvAdminCredentials()) {
    return res.status(409).json({
      error: "Credentials are controlled via server environment variables"
    });
  }
  const creds = parseAdminGateBody(req.body);
  if (!creds) {
    return res.status(400).json({ error: "Valid username/phone (3+ chars) and passcode (4+ chars) required" });
  }
  try {
    const salt = crypto3.randomBytes(16).toString("hex");
    const passcodeHash = crypto3.scryptSync(creds.passcode, salt, 64).toString("hex");
    const [existing] = await db.select().from(adminAccessConfig).limit(1);
    if (existing) {
      await db.update(adminAccessConfig).set({
        designatedPhone: creds.identifier,
        passcodeHash,
        salt,
        configuredByUserId: req.dbUser.id,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq5(adminAccessConfig.id, existing.id));
    } else {
      await db.insert(adminAccessConfig).values({
        designatedPhone: creds.identifier,
        passcodeHash,
        salt,
        configuredByUserId: req.dbUser.id
      });
    }
    const adminToken = signAdminSessionToken(req.dbUser.uid);
    setAdminAuthCookie(req, res, adminToken);
    res.json({
      updated: true,
      adminToken
    });
  } catch (error) {
    console.error("Admin access update error:", error);
    res.status(500).json({ error: "Failed to update admin credentials" });
  }
});
var storefrontHighlightSchema = z.object({
  id: z.string().trim().min(1).max(60),
  filterKind: z.enum(["all", "category", "brand", "concern", "skinType"]),
  filterValue: z.string().trim().min(1).max(80),
  labelEn: z.string().trim().min(1).max(80),
  labelFa: z.string().trim().min(1).max(80),
  imageUrl: z.string().trim().min(1).max(500),
  enabled: z.boolean()
});
var storefrontConfigPayloadSchema = z.object({
  highlights: z.array(storefrontHighlightSchema).min(1).max(80),
  filterConfig: z.object({
    storeTitleFa: z.string().trim().max(100).optional(),
    storeTitleEn: z.string().trim().max(100).optional(),
    storeSubtitleFa: z.string().trim().max(240).optional(),
    storeSubtitleEn: z.string().trim().max(240).optional(),
    showPromoBanner: z.boolean().optional(),
    promoBannerFa: z.string().trim().max(240).optional(),
    promoBannerEn: z.string().trim().max(240).optional(),
    showScienceTab: z.boolean().optional(),
    showGridColsToggle: z.boolean().optional(),
    showThemeToggle: z.boolean().optional(),
    defaultThemeMode: z.enum(["light", "dark", "system"]).optional(),
    showSearchBar: z.boolean().optional(),
    searchPlaceholderFa: z.string().trim().max(140).optional(),
    searchPlaceholderEn: z.string().trim().max(140).optional(),
    defaultGridCols: z.union([z.literal(2), z.literal(3)]),
    defaultSortBy: z.enum(["recommended", "price_asc", "price_desc"]).optional(),
    showHighlights: z.boolean(),
    showSkinTypeBar: z.boolean(),
    showBrandBar: z.boolean(),
    showCategoryPills: z.boolean().optional().default(false),
    showAdvancedFilters: z.boolean(),
    showSortControl: z.boolean(),
    showCountryFilter: z.boolean().optional().default(true),
    showSafetyToggles: z.boolean().optional().default(true),
    showCardBrand: z.boolean().optional(),
    showCardFlag: z.boolean().optional(),
    showCardShortDesc: z.boolean().optional(),
    showCardWishlist: z.boolean().optional(),
    showCardStockBadge: z.boolean().optional(),
    buyButtonLabelFa: z.string().trim().max(50).optional(),
    buyButtonLabelEn: z.string().trim().max(50).optional(),
    shippingFeeIrr: z.number().int().min(0).max(5e7).optional(),
    freeShippingThresholdIrr: z.number().int().min(0).max(5e8).optional(),
    enabledSkinTypes: z.array(z.string().trim().min(1).max(40)).max(30),
    enabledConcerns: z.array(z.string().trim().min(1).max(40)).max(30),
    enabledActives: z.array(z.string().trim().min(1).max(40)).max(30),
    hiddenBrands: z.array(z.string().trim().min(1).max(80)).max(80),
    hiddenCountries: z.array(z.string().trim().min(1).max(16)).max(50).optional().default([]),
    skinTypeOptions: z.array(
      z.object({
        id: z.string().trim().min(1).max(40),
        labelEn: z.string().trim().min(1).max(80),
        labelFa: z.string().trim().min(1).max(80),
        iconKey: z.enum(["sparkles", "droplets", "wind", "contrast", "feather", "smile"]).default("sparkles"),
        enabled: z.boolean()
      })
    ).max(30).optional(),
    concernOptions: z.array(
      z.object({
        id: z.string().trim().min(1).max(40),
        matchKeys: z.array(z.string().trim().min(1).max(50)).max(20),
        labelEn: z.string().trim().min(1).max(80),
        labelFa: z.string().trim().min(1).max(80),
        enabled: z.boolean()
      })
    ).max(30).optional(),
    activeOptions: z.array(
      z.object({
        id: z.string().trim().min(1).max(40),
        keywords: z.array(z.string().trim().min(1).max(50)).max(20),
        labelEn: z.string().trim().min(1).max(80),
        labelFa: z.string().trim().min(1).max(80),
        enabled: z.boolean()
      })
    ).max(30).optional(),
    brandOptions: z.array(
      z.object({
        id: z.string().trim().min(1).max(80),
        labelEn: z.string().trim().min(1).max(80),
        labelFa: z.string().trim().min(1).max(80),
        enabled: z.boolean()
      })
    ).max(80).optional(),
    categoryOptions: z.array(
      z.object({
        id: z.string().trim().min(1).max(60),
        labelEn: z.string().trim().min(1).max(80),
        labelFa: z.string().trim().min(1).max(80)
      })
    ).max(100).optional()
  })
});
var adminSenderInfoSchema = z.object({
  senderName: z.string().trim().min(1).max(120),
  senderPhone: z.string().trim().min(4).max(32),
  senderCity: z.string().trim().max(80).default(""),
  senderAddress: z.string().trim().min(4).max(500),
  senderPostalCode: z.string().trim().max(24).default("")
});
function extractStoredSenderInfo(filterConfigRaw, fallbackPhone) {
  const rawSender = filterConfigRaw && typeof filterConfigRaw === "object" ? filterConfigRaw.senderInfo : void 0;
  return normalizeAdminSenderInfo(rawSender, fallbackPhone);
}
app.put("/api/admin/sender-info", requireAdmin, async (req, res) => {
  const parsed = adminSenderInfoSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Please provide valid sender name, phone, and address" });
  }
  try {
    const nextSenderInfo = normalizeAdminSenderInfo(parsed.data);
    const [existing] = await db.select().from(storefrontConfig).orderBy(storefrontConfig.id).limit(1);
    if (existing) {
      const mergedFilterConfig = {
        ...normalizeStorefrontFilterConfig(existing.filterConfig),
        senderInfo: nextSenderInfo
      };
      await db.update(storefrontConfig).set({
        filterConfig: mergedFilterConfig,
        updatedByUserId: req.dbUser.id,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq5(storefrontConfig.id, existing.id));
    } else {
      await db.insert(storefrontConfig).values({
        highlights: DEFAULT_STOREFRONT_HIGHLIGHTS,
        filterConfig: {
          ...DEFAULT_STOREFRONT_FILTER_CONFIG,
          senderInfo: nextSenderInfo
        },
        updatedByUserId: req.dbUser.id
      });
    }
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: "admin_sender_info_updated",
      resource: "storefront_config"
    });
    invalidateCatalogCaches();
    res.json({ senderInfo: nextSenderInfo });
  } catch (error) {
    console.error("Update sender info error:", error);
    res.status(500).json({ error: "Failed to save sender postal information" });
  }
});
app.put("/api/admin/storefront-config", requireAdmin, async (req, res) => {
  const parsed = storefrontConfigPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid storefront configuration payload" });
  }
  try {
    const normalizedFilterConfig = normalizeStorefrontFilterConfig(parsed.data.filterConfig);
    const [existing] = await db.select().from(storefrontConfig).orderBy(storefrontConfig.id).limit(1);
    const existingRawSender = existing?.filterConfig && typeof existing.filterConfig === "object" ? existing.filterConfig.senderInfo : void 0;
    const filterConfigToPersist = existingRawSender ? { ...normalizedFilterConfig, senderInfo: normalizeAdminSenderInfo(existingRawSender) } : normalizedFilterConfig;
    let saved;
    if (existing) {
      [saved] = await db.update(storefrontConfig).set({
        highlights: parsed.data.highlights,
        filterConfig: filterConfigToPersist,
        updatedByUserId: req.dbUser.id,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq5(storefrontConfig.id, existing.id)).returning();
    } else {
      [saved] = await db.insert(storefrontConfig).values({
        highlights: parsed.data.highlights,
        filterConfig: filterConfigToPersist,
        updatedByUserId: req.dbUser.id
      }).returning();
    }
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: "admin_storefront_config_updated",
      resource: "storefront_config"
    });
    invalidateCatalogCaches();
    res.json({
      highlights: saved.highlights,
      filterConfig: normalizeStorefrontFilterConfig(saved.filterConfig)
    });
  } catch (error) {
    console.error("Update storefront config error:", error);
    res.status(500).json({ error: "Failed to save storefront configuration" });
  }
});
app.get("/api/admin/overview", requireAdmin, async (_req, res) => {
  try {
    await ensureDatabaseSeeded();
    const [{ value: totalUsers }] = await db.select({ value: count2() }).from(users);
    const [{ value: totalAssessments }] = await db.select({ value: count2() }).from(assessments);
    const [{ value: totalRoutines }] = await db.select({ value: count2() }).from(routines);
    const [{ value: totalOrders }] = await db.select({ value: count2() }).from(orders);
    const [{ value: completedSteps }] = await db.select({ value: count2() }).from(routineLogs).where(eq5(routineLogs.status, "completed"));
    const [{ value: totalTokens }] = await db.select({ value: sql`COALESCE(SUM(${aiUsageLogs.estimatedTokens}), 0)` }).from(aiUsageLogs);
    const allProducts = await db.select().from(products).orderBy(products.id);
    const recentOrders = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(100);
    const scienceRows = await db.select().from(scientificIngredients).orderBy(scientificIngredients.id);
    const userRows = await db.select({
      id: users.id,
      uid: users.uid,
      email: users.email,
      phone: users.phone,
      displayName: users.displayName,
      role: users.role,
      walletBalanceUsd: users.walletBalanceUsd,
      walletBalanceIrr: users.walletBalanceIrr,
      preferredLanguage: users.preferredLanguage,
      createdAt: users.createdAt
    }).from(users).orderBy(desc(users.createdAt)).limit(100);
    const reviewRows = await db.select({
      id: productReviews.id,
      productId: productReviews.productId,
      userId: productReviews.userId,
      authorName: productReviews.authorName,
      skinTypeSnapshot: productReviews.skinTypeSnapshot,
      rating: productReviews.rating,
      comment: productReviews.comment,
      createdAt: productReviews.createdAt,
      productNameFa: products.nameFa,
      productNameEn: products.nameEn
    }).from(productReviews).leftJoin(products, eq5(productReviews.productId, products.id)).orderBy(desc(productReviews.createdAt)).limit(60);
    const topicRows = await db.select().from(communityTopics).orderBy(desc(communityTopics.createdAt)).limit(60);
    const promoRows = await db.select().from(promoCodes).orderBy(desc(promoCodes.createdAt));
    const openAiKey = (process.env.OPENAI_API_KEY || process.env.GPT_API_KEY || "").trim();
    const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
    const zarinpalId = (process.env.ZARINPAL_MERCHANT_ID || "").trim();
    const kavenegarKey = (process.env.KAVENEGAR_API_KEY || process.env.SMS_API_KEY || "").trim();
    const appUrlVal = (process.env.APP_URL || "").trim();
    const frontendUrlVal = (process.env.FRONTEND_URL || "").trim();
    const allowedOriginsVal = (process.env.ALLOWED_ORIGINS || "").trim();
    const configFlags = {
      openaiConfigured: Boolean(openAiKey && openAiKey !== "MY_OPENAI_API_KEY" && openAiKey !== "MY_GPT_API_KEY"),
      geminiConfigured: Boolean(geminiKey && geminiKey !== "MY_GEMINI_API_KEY"),
      zarinpalConfigured: Boolean(zarinpalId && zarinpalId !== "MY_ZARINPAL_MERCHANT_ID"),
      zarinpalSandbox: process.env.ZARINPAL_SANDBOX !== "false",
      kavenegarConfigured: Boolean(kavenegarKey && kavenegarKey !== "MY_KAVENEGAR_API_KEY"),
      kavenegarHasOtpTemplate: Boolean((process.env.KAVENEGAR_OTP_TEMPLATE || "").trim()),
      kavenegarHasOrderTemplate: Boolean((process.env.KAVENEGAR_ORDER_TEMPLATE || "").trim()),
      appUrlConfigured: Boolean(appUrlVal && appUrlVal !== "MY_APP_URL" && /^https?:\/\//i.test(appUrlVal)),
      frontendUrlConfigured: Boolean(frontendUrlVal && /^https?:\/\//i.test(frontendUrlVal)),
      allowedOriginsConfigured: Boolean(allowedOriginsVal),
      databaseConfigured: Boolean(process.env.SQL_HOST && process.env.SQL_DB_NAME || process.env.DATABASE_URL),
      firebaseConfigured: Boolean(adminAuth)
    };
    const [sfRow] = await db.select().from(storefrontConfig).orderBy(storefrontConfig.id).limit(1);
    const [accessCfgRow] = await db.select({ designatedPhone: adminAccessConfig.designatedPhone }).from(adminAccessConfig).orderBy(adminAccessConfig.id).limit(1);
    const senderInfo = extractStoredSenderInfo(
      sfRow?.filterConfig,
      accessCfgRow?.designatedPhone || null
    );
    res.json({
      metrics: {
        totalUsers: Number(totalUsers),
        totalAssessments: Number(totalAssessments),
        totalRoutines: Number(totalRoutines),
        totalOrders: Number(totalOrders),
        completedSteps: Number(completedSteps),
        totalTokens: Number(totalTokens)
      },
      products: allProducts,
      orders: recentOrders,
      science: scienceRows,
      users: userRows,
      reviews: reviewRows,
      topics: topicRows,
      promoCodes: promoRows,
      senderInfo,
      configFlags
    });
  } catch (error) {
    console.error("Admin overview error:", error);
    res.status(500).json({ error: "Failed to load admin overview" });
  }
});
app.post("/api/admin/integrations/test", requireAdmin, async (req, res) => {
  try {
    const dbStart = Date.now();
    let dbResult;
    try {
      await db.execute(sql`SELECT 1`);
      dbResult = { ok: true, latencyMs: Date.now() - dbStart };
    } catch (err) {
      dbResult = {
        ok: false,
        latencyMs: Date.now() - dbStart,
        error: err instanceof Error ? err.message : "Database ping failed"
      };
    }
    const [aiResult, kavenegarResult, zarinpalResult] = await Promise.all([
      testAiProviderConnection(),
      checkKavenegarAccount(),
      testZarinpalGatewayConnection()
    ]);
    const appOrigin = resolveAppOrigin(req);
    const frontendBase = resolveFrontendBase();
    res.json({
      checkedAt: (/* @__PURE__ */ new Date()).toISOString(),
      database: dbResult,
      ai: aiResult,
      kavenegar: kavenegarResult,
      zarinpal: zarinpalResult,
      firebase: {
        ok: Boolean(adminAuth),
        projectId: adminAuth.app.options.projectId || "configured"
      },
      host: {
        ok: Boolean(appOrigin && /^https?:\/\//i.test(appOrigin)),
        appOrigin,
        frontendBase: frontendBase || "same-origin",
        allowedOriginsCount: (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean).length
      }
    });
  } catch (error) {
    console.error("Admin live integration test error:", error);
    res.status(500).json({ error: "Failed to test external integrations" });
  }
});
function isSafeImageUrl(url) {
  const trimmed = url.trim();
  if (trimmed.startsWith("/uploads/") || trimmed.startsWith("/src/assets/")) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
var adminActiveIngredientSchema = z.object({
  name: z.string().trim().min(1).max(120),
  concentration: z.string().trim().max(60).default(""),
  slug: z.string().trim().max(80).default("")
});
var adminProductSchema = z.object({
  sku: z.string().trim().min(1).max(64),
  nameEn: z.string().trim().min(1).max(240),
  nameFa: z.string().trim().min(1).max(240),
  shortDescEn: z.string().max(1e3).default(""),
  shortDescFa: z.string().max(1e3).default(""),
  longDescEn: z.string().max(6e3).default(""),
  longDescFa: z.string().max(6e3).default(""),
  originCountry: z.string().min(2).max(24).default("KR"),
  brand: z.string().trim().min(1).max(120),
  category: z.string().trim().min(2).max(80),
  imageUrl: z.string().min(1).max(1500).refine(isSafeImageUrl, "Invalid image URL"),
  priceUsd: z.number().int().min(0),
  priceIrr: z.number().int().min(0),
  purchaseCostIrr: z.number().int().min(0).optional(),
  discountPercent: z.number().int().min(0).max(95).default(0),
  stock: z.number().int().min(0),
  lowStockThreshold: z.number().int().min(0).max(500).optional(),
  weightGrams: z.number().int().min(1).max(5e4).optional(),
  volumeMl: z.number().int().min(1).max(1e4).optional(),
  disablePurchaseOutOfStock: z.boolean().optional(),
  isAvailable: z.boolean().default(true),
  status: z.enum(["active", "draft", "archived"]).default("active"),
  skinSuitability: z.array(z.string()).default(["normal", "combination"]),
  intendedConcerns: z.array(z.string()).default(["dryness"]),
  fullIngredients: z.array(z.string().trim().min(1).max(120)).max(120).optional(),
  activeIngredients: z.array(adminActiveIngredientSchema).max(30).optional(),
  contraindicatedFlags: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  waitingSeconds: z.number().int().min(0).max(1800).optional(),
  applicationMethodEn: z.string().default("Apply gently as directed."),
  applicationMethodFa: z.string().default("\u0637\u0628\u0642 \u062F\u0633\u062A\u0648\u0631 \u0631\u0648\u06CC \u067E\u0648\u0633\u062A \u062A\u0645\u06CC\u0632 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0634\u0648\u062F."),
  quantityEn: z.string().default("Pea size"),
  quantityFa: z.string().default("\u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06CC\u06A9 \u0646\u062E\u0648\u062F"),
  frequency: z.string().default("daily_am_pm"),
  warningsEn: z.string().default("For external cosmetic use only."),
  warningsFa: z.string().default("\u0641\u0642\u0637 \u0628\u0631\u0627\u06CC \u0645\u0635\u0631\u0641 \u062E\u0627\u0631\u062C\u06CC."),
  sizeMl: z.number().int().min(1).max(1e4).optional(),
  hasPriceUsd: z.boolean().optional(),
  hasPriceIrr: z.boolean().optional(),
  hasDiscountPercent: z.boolean().optional(),
  hasStock: z.boolean().optional(),
  hasIsAvailable: z.boolean().optional(),
  hasSkinSuitability: z.boolean().optional(),
  hasIntendedConcerns: z.boolean().optional(),
  hasFrequency: z.boolean().optional(),
  hasQuantity: z.boolean().optional(),
  hasWarnings: z.boolean().optional(),
  hasContraindications: z.boolean().optional(),
  hasWaitingSeconds: z.boolean().optional(),
  hasFullIngredients: z.boolean().optional(),
  hasActiveIngredients: z.boolean().optional(),
  hasSizeMl: z.boolean().optional()
});
app.post("/api/admin/upload-image", requireAdmin, async (req, res) => {
  const parsed = z.object({
    base64Data: z.string().min(20).max(15e6),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"])
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid image payload (max 10MB JPG/PNG/WEBP)" });
  }
  try {
    const buf = Buffer.from(parsed.data.base64Data, "base64");
    if (buf.length > 10 * 1024 * 1024) {
      return res.status(400).json({ error: "Image size exceeds 10MB limit" });
    }
    const isJpeg = buf[0] === 255 && buf[1] === 216 && buf[2] === 255;
    const isPng = buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71;
    const isWebp = buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP";
    if (!isJpeg && !isPng && !isWebp) {
      return res.status(400).json({ error: "File content does not match allowed image format" });
    }
    const ext = isPng ? "png" : isWebp ? "webp" : "jpg";
    const fileName = `prod-${crypto3.randomUUID()}.${ext}`;
    const resolved = path2.resolve(UPLOAD_DIR, fileName);
    if (!resolved.startsWith(UPLOAD_DIR + path2.sep)) {
      return res.status(400).json({ error: "Invalid upload path" });
    }
    fs3.writeFileSync(resolved, buf);
    res.json({ imageUrl: `/uploads/${fileName}` });
  } catch (error) {
    console.error("Image upload error:", error);
    res.status(500).json({ error: "Failed to store uploaded image" });
  }
});
app.post("/api/admin/products", requireAdmin, async (req, res) => {
  const parsed = adminProductSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      error: firstIssue ? `Invalid product field "${firstIssue.path.join(".")}": ${firstIssue.message}` : "Invalid product data"
    });
  }
  try {
    const {
      fullIngredients,
      activeIngredients,
      contraindicatedFlags,
      waitingSeconds,
      sizeMl,
      hasPriceUsd: _hpu,
      hasPriceIrr: _hpi,
      hasDiscountPercent: _hdp,
      hasStock: _hs,
      hasIsAvailable: _ha,
      hasSkinSuitability: _hss,
      hasIntendedConcerns: _hic,
      hasFrequency: _hf,
      hasQuantity: _hq,
      hasWarnings: _hw,
      hasContraindications: _hc,
      hasWaitingSeconds: _hws,
      hasFullIngredients: _hfi,
      hasActiveIngredients: _hai,
      hasSizeMl: _hsm,
      ...rest
    } = parsed.data;
    const normalizedActives = activeIngredients && activeIngredients.length > 0 ? activeIngredients.map((a) => ({
      name: a.name,
      concentration: a.concentration || "",
      slug: a.slug || a.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
    })) : [{ name: "Panthenol", concentration: "2%", slug: "panthenol" }];
    const [created] = await db.insert(products).values({
      ...rest,
      fullIngredients: fullIngredients && fullIngredients.length > 0 ? fullIngredients : ["Aqua", "Glycerin", "Panthenol"],
      activeIngredients: normalizedActives,
      waitingSeconds: waitingSeconds ?? 0,
      contraindicatedFlags: contraindicatedFlags ?? [],
      variants: [
        {
          label: sizeMl ? `${sizeMl} ml` : "Standard",
          sizeMl: sizeMl ?? 50,
          priceUsd: rest.priceUsd,
          priceIrr: rest.priceIrr,
          stock: rest.stock
        }
      ]
    }).returning();
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: "admin_product_created",
      resource: `product:${created.sku}`
    });
    invalidateCatalogCaches();
    res.json(created);
  } catch (error) {
    console.error("Admin create product error:", error);
    const msg = error instanceof Error && error.message.toLowerCase().includes("unique") ? "SKU already exists. Use a unique SKU." : "Failed to create product";
    res.status(400).json({ error: msg });
  }
});
app.post("/api/admin/products/import-csv", requireAdmin, async (req, res) => {
  const parsed = z.object({
    items: z.array(adminProductSchema).min(1).max(1e3)
  }).safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      error: firstIssue ? `Invalid spreadsheet row (${firstIssue.path.join(".")}): ${firstIssue.message}` : "Invalid CSV/Excel product rows. Verify SKU, names, category, and prices."
    });
  }
  try {
    let importedCount = 0;
    for (const item of parsed.data.items) {
      const {
        fullIngredients,
        activeIngredients,
        contraindicatedFlags,
        waitingSeconds,
        sizeMl,
        hasPriceUsd,
        hasPriceIrr,
        hasDiscountPercent,
        hasStock,
        hasIsAvailable,
        hasSkinSuitability,
        hasIntendedConcerns,
        hasFrequency,
        hasQuantity,
        hasWarnings,
        hasContraindications,
        hasWaitingSeconds,
        hasFullIngredients,
        hasActiveIngredients,
        hasSizeMl,
        ...rest
      } = item;
      const [existing] = await db.select().from(products).where(eq5(products.sku, rest.sku)).limit(1);
      if (existing) {
        const nextPriceUsd = hasPriceUsd === false ? existing.priceUsd : rest.priceUsd;
        const nextPriceIrr = hasPriceIrr === false ? existing.priceIrr : rest.priceIrr;
        const nextDiscountPercent = hasDiscountPercent === false ? existing.discountPercent : rest.discountPercent;
        const nextStock = hasStock === false ? existing.stock : rest.stock;
        const nextIsAvailable = hasIsAvailable === false && hasStock === false ? existing.isAvailable : hasIsAvailable === false ? nextStock > 0 : rest.isAvailable;
        const nextVariants = existing.variants.length > 0 ? existing.variants.map(
          (v, idx) => idx === 0 ? {
            ...v,
            sizeMl: hasSizeMl && sizeMl ? sizeMl : v.sizeMl,
            label: hasSizeMl && sizeMl ? `${sizeMl} ml` : v.label,
            priceUsd: nextPriceUsd,
            priceIrr: nextPriceIrr,
            stock: nextStock
          } : v
        ) : [
          {
            label: sizeMl ? `${sizeMl} ml` : "Standard",
            sizeMl: sizeMl ?? 50,
            priceUsd: nextPriceUsd,
            priceIrr: nextPriceIrr,
            stock: nextStock
          }
        ];
        const nextActives = hasActiveIngredients && activeIngredients && activeIngredients.length > 0 ? activeIngredients.map((a) => ({
          name: a.name,
          concentration: a.concentration || "",
          slug: a.slug || a.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
        })) : existing.activeIngredients;
        await db.update(products).set({
          nameEn: rest.nameEn,
          nameFa: rest.nameFa,
          shortDescEn: rest.shortDescEn,
          shortDescFa: rest.shortDescFa,
          longDescEn: rest.longDescEn,
          longDescFa: rest.longDescFa,
          originCountry: rest.originCountry,
          brand: rest.brand,
          category: rest.category,
          imageUrl: rest.imageUrl,
          priceUsd: nextPriceUsd,
          priceIrr: nextPriceIrr,
          discountPercent: nextDiscountPercent,
          stock: nextStock,
          isAvailable: nextIsAvailable,
          status: rest.status,
          applicationMethodEn: rest.applicationMethodEn,
          applicationMethodFa: rest.applicationMethodFa,
          skinSuitability: hasSkinSuitability ? rest.skinSuitability : existing.skinSuitability,
          intendedConcerns: hasIntendedConcerns ? rest.intendedConcerns : existing.intendedConcerns,
          frequency: hasFrequency ? rest.frequency : existing.frequency,
          quantityEn: hasQuantity ? rest.quantityEn : existing.quantityEn,
          quantityFa: hasQuantity ? rest.quantityFa : existing.quantityFa,
          warningsEn: hasWarnings ? rest.warningsEn : existing.warningsEn,
          warningsFa: hasWarnings ? rest.warningsFa : existing.warningsFa,
          contraindicatedFlags: hasContraindications ? contraindicatedFlags ?? [] : existing.contraindicatedFlags,
          waitingSeconds: hasWaitingSeconds ? waitingSeconds ?? 0 : existing.waitingSeconds,
          fullIngredients: hasFullIngredients && fullIngredients && fullIngredients.length > 0 ? fullIngredients : existing.fullIngredients,
          activeIngredients: nextActives,
          variants: nextVariants
        }).where(eq5(products.id, existing.id));
      } else {
        await db.insert(products).values({
          ...rest,
          fullIngredients: fullIngredients && fullIngredients.length > 0 ? fullIngredients : ["Aqua", "Glycerin", "Panthenol"],
          activeIngredients: activeIngredients && activeIngredients.length > 0 ? activeIngredients.map((a) => ({
            name: a.name,
            concentration: a.concentration || "",
            slug: a.slug || a.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
          })) : [{ name: "Panthenol", concentration: "2%", slug: "panthenol" }],
          waitingSeconds: waitingSeconds ?? 0,
          contraindicatedFlags: contraindicatedFlags ?? [],
          variants: [
            {
              label: sizeMl ? `${sizeMl} ml` : "Standard",
              sizeMl: sizeMl ?? 50,
              priceUsd: rest.priceUsd,
              priceIrr: rest.priceIrr,
              stock: rest.stock
            }
          ]
        });
      }
      importedCount += 1;
    }
    invalidateCatalogCaches();
    res.json({ importedCount });
  } catch (error) {
    console.error("Admin bulk import error:", error);
    res.status(500).json({ error: "Failed to import CSV/Excel products" });
  }
});
app.patch("/api/admin/products/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = adminProductSchema.partial().safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    return res.status(400).json({ error: "Invalid product update" });
  }
  try {
    const [existing] = await db.select().from(products).where(eq5(products.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "Product not found" });
    const nextPriceUsd = parsed.data.priceUsd ?? existing.priceUsd;
    const nextPriceIrr = parsed.data.priceIrr ?? existing.priceIrr;
    const nextStock = parsed.data.stock ?? existing.stock;
    const nextVariants = existing.variants.length > 0 ? existing.variants.map(
      (v, i) => i === 0 ? { ...v, priceUsd: nextPriceUsd, priceIrr: nextPriceIrr, stock: nextStock } : v
    ) : [{ label: "Standard", sizeMl: 50, priceUsd: nextPriceUsd, priceIrr: nextPriceIrr, stock: nextStock }];
    const {
      hasPriceUsd: _hpu,
      hasPriceIrr: _hpi,
      hasDiscountPercent: _hdp,
      hasStock: _hs,
      hasIsAvailable: _ha,
      ...patchRest
    } = parsed.data;
    const normalizedPatch = {
      ...patchRest,
      ...patchRest.activeIngredients ? {
        activeIngredients: patchRest.activeIngredients.map((a) => ({
          name: a.name,
          concentration: a.concentration || "",
          slug: a.slug || a.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
        }))
      } : {},
      variants: nextVariants
    };
    const [updated] = await db.update(products).set(normalizedPatch).where(eq5(products.id, id)).returning();
    invalidateCatalogCaches();
    res.json(updated);
  } catch (error) {
    console.error("Admin update product error:", error);
    res.status(500).json({ error: "Failed to update product" });
  }
});
app.post("/api/admin/products/bulk-edit", requireAdmin, async (req, res) => {
  const bulkEditActionSchema = z.discriminatedUnion("type", [
    z.object({
      type: z.literal("make_available"),
      defaultStockIfZero: z.number().int().min(1).max(1e4).default(10),
      activateStatus: z.boolean().default(true)
    }),
    z.object({
      type: z.literal("make_unavailable")
    }),
    z.object({
      type: z.literal("set_status"),
      status: z.enum(["active", "draft", "archived"])
    }),
    z.object({
      type: z.literal("adjust_stock"),
      mode: z.enum(["add", "subtract", "set"]),
      amount: z.number().int().min(0).max(1e5),
      autoEnableWhenInStock: z.boolean().default(true)
    }),
    z.object({
      type: z.literal("adjust_price"),
      mode: z.enum(["percent_increase", "percent_decrease", "add_irr", "subtract_irr", "set_irr"]),
      value: z.number().min(0).max(5e8),
      roundToThousand: z.boolean().default(true)
    }),
    z.object({
      type: z.literal("set_discount"),
      discountPercent: z.number().int().min(0).max(95)
    }),
    z.object({
      type: z.literal("set_category"),
      category: z.string().trim().min(1).max(80)
    }),
    z.object({
      type: z.literal("set_brand"),
      brand: z.string().trim().min(1).max(120)
    }),
    z.object({
      type: z.literal("set_country"),
      originCountry: z.string().trim().min(2).max(10)
    }),
    z.object({
      type: z.literal("set_pregnancy_safe"),
      pregnancySafe: z.boolean()
    })
  ]);
  const parsed = z.object({
    ids: z.array(z.number().int().positive()).max(2e3).optional(),
    applyToAll: z.boolean().default(false),
    category: z.string().max(80).optional(),
    status: z.enum(["all", "active", "draft", "archived"]).optional(),
    action: bulkEditActionSchema
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid bulk edit request" });
  }
  try {
    const { ids, applyToAll, category, status, action } = parsed.data;
    if (action.type === "adjust_price" && (action.mode === "percent_increase" || action.mode === "percent_decrease") && action.value > 95 && action.mode === "percent_decrease") {
      return res.status(400).json({ error: "Percentage decrease cannot exceed 95%" });
    }
    let targetRows = [];
    if (ids && ids.length > 0) {
      const uniqueIds = Array.from(new Set(ids));
      targetRows = await db.select().from(products).where(inArray(products.id, uniqueIds));
    } else if (applyToAll) {
      const conditions = [];
      if (category && category !== "all") conditions.push(eq5(products.category, category));
      if (status && status !== "all") conditions.push(eq5(products.status, status));
      targetRows = conditions.length > 0 ? await db.select().from(products).where(and3(...conditions)) : await db.select().from(products);
    } else {
      return res.status(400).json({ error: "Select products or choose target group" });
    }
    if (targetRows.length === 0) {
      return res.json({ updatedCount: 0, actionType: action.type });
    }
    const syncFirstVariant = (variants, priceUsd, priceIrr, stock) => variants.length > 0 ? variants.map((v, i) => i === 0 ? { ...v, priceUsd, priceIrr, stock } : v) : [{ label: "Standard", sizeMl: 50, priceUsd, priceIrr, stock }];
    const TOMAN_PER_USD_CENT2 = 680;
    const roundIrr = (val, roundThousand) => {
      const clamped = Math.max(0, Math.round(val));
      if (!roundThousand || clamped < 1e3) return clamped;
      return Math.round(clamped / 1e3) * 1e3;
    };
    const targetIds = targetRows.map((r) => r.id);
    let updatedCount = 0;
    await db.transaction(async (tx) => {
      if (action.type === "make_unavailable") {
        const updated = await tx.update(products).set({ isAvailable: false }).where(inArray(products.id, targetIds)).returning({ id: products.id });
        updatedCount = updated.length;
        return;
      }
      if (action.type === "set_discount") {
        const updated = await tx.update(products).set({ discountPercent: action.discountPercent }).where(inArray(products.id, targetIds)).returning({ id: products.id });
        updatedCount = updated.length;
        return;
      }
      if (action.type === "set_category") {
        const updated = await tx.update(products).set({ category: action.category }).where(inArray(products.id, targetIds)).returning({ id: products.id });
        updatedCount = updated.length;
        return;
      }
      if (action.type === "set_brand") {
        const updated = await tx.update(products).set({ brand: action.brand }).where(inArray(products.id, targetIds)).returning({ id: products.id });
        updatedCount = updated.length;
        return;
      }
      if (action.type === "set_country") {
        const updated = await tx.update(products).set({ originCountry: action.originCountry.toUpperCase() }).where(inArray(products.id, targetIds)).returning({ id: products.id });
        updatedCount = updated.length;
        return;
      }
      for (const row of targetRows) {
        if (action.type === "set_pregnancy_safe") {
          const currentFlags = Array.isArray(row.contraindicatedFlags) ? row.contraindicatedFlags : [];
          const nextFlags = action.pregnancySafe ? currentFlags.filter((f) => f !== "pregnancy" && f !== "pregnancy_unsafe") : Array.from(/* @__PURE__ */ new Set([...currentFlags, "pregnancy"]));
          await tx.update(products).set({ contraindicatedFlags: nextFlags }).where(eq5(products.id, row.id));
          updatedCount += 1;
        } else if (action.type === "make_available") {
          const nextStock = row.stock > 0 ? row.stock : action.defaultStockIfZero;
          await tx.update(products).set({
            isAvailable: true,
            status: action.activateStatus ? "active" : row.status,
            stock: nextStock,
            variants: syncFirstVariant(row.variants, row.priceUsd, row.priceIrr, nextStock)
          }).where(eq5(products.id, row.id));
          updatedCount += 1;
        } else if (action.type === "set_status") {
          await tx.update(products).set({
            status: action.status,
            isAvailable: action.status === "active" ? row.stock > 0 : false
          }).where(eq5(products.id, row.id));
          updatedCount += 1;
        } else if (action.type === "adjust_stock") {
          const nextStock = action.mode === "add" ? row.stock + action.amount : action.mode === "subtract" ? Math.max(0, row.stock - action.amount) : Math.max(0, action.amount);
          const nextIsAvailable = nextStock <= 0 ? false : action.autoEnableWhenInStock ? true : row.isAvailable;
          const nextStatus = action.autoEnableWhenInStock && nextStock > 0 && row.status !== "active" ? "active" : row.status;
          await tx.update(products).set({
            stock: nextStock,
            isAvailable: nextIsAvailable,
            status: nextStatus,
            variants: syncFirstVariant(row.variants, row.priceUsd, row.priceIrr, nextStock)
          }).where(eq5(products.id, row.id));
          updatedCount += 1;
        } else if (action.type === "adjust_price") {
          let rawIrr = row.priceIrr;
          if (action.mode === "percent_increase") {
            rawIrr = row.priceIrr * (1 + action.value / 100);
          } else if (action.mode === "percent_decrease") {
            rawIrr = row.priceIrr * Math.max(0.05, 1 - action.value / 100);
          } else if (action.mode === "add_irr") {
            rawIrr = row.priceIrr + action.value;
          } else if (action.mode === "subtract_irr") {
            rawIrr = Math.max(0, row.priceIrr - action.value);
          } else if (action.mode === "set_irr") {
            rawIrr = action.value;
          }
          const nextPriceIrr = roundIrr(rawIrr, action.roundToThousand);
          const nextPriceUsd = Math.max(100, Math.round(nextPriceIrr / TOMAN_PER_USD_CENT2));
          await tx.update(products).set({
            priceIrr: nextPriceIrr,
            priceUsd: nextPriceUsd,
            variants: syncFirstVariant(row.variants, nextPriceUsd, nextPriceIrr, row.stock)
          }).where(eq5(products.id, row.id));
          updatedCount += 1;
        }
      }
    });
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: "admin_products_bulk_edit",
      resource: `type:${action.type};count:${updatedCount}`
    });
    invalidateCatalogCaches();
    res.json({ updatedCount, actionType: action.type });
  } catch (error) {
    console.error("Admin bulk edit error:", error);
    res.status(500).json({ error: "Failed to apply bulk edit" });
  }
});
app.post("/api/admin/products/bulk-discount", requireAdmin, async (req, res) => {
  const parsed = z.object({
    ids: z.array(z.number().int().positive()).max(2e3).optional(),
    applyToAll: z.boolean().default(false),
    category: z.string().max(80).optional(),
    status: z.enum(["all", "active", "draft", "archived"]).optional(),
    discountPercent: z.number().int().min(0).max(95)
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid discount request (must be 0% to 95%)" });
  }
  try {
    const { ids, applyToAll, category, status, discountPercent } = parsed.data;
    let updatedRows = [];
    if (applyToAll) {
      const conditions = [];
      if (category && category !== "all") conditions.push(eq5(products.category, category));
      if (status && status !== "all") conditions.push(eq5(products.status, status));
      updatedRows = conditions.length > 0 ? await db.update(products).set({ discountPercent }).where(and3(...conditions)).returning({ id: products.id }) : await db.update(products).set({ discountPercent }).returning({ id: products.id });
    } else if (ids && ids.length > 0) {
      updatedRows = await db.update(products).set({ discountPercent }).where(inArray(products.id, ids)).returning({ id: products.id });
    } else {
      return res.status(400).json({ error: "Select products or choose Apply to All" });
    }
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: "admin_products_bulk_discount",
      resource: `count:${updatedRows.length};discount:${discountPercent}%`
    });
    invalidateCatalogCaches();
    res.json({ updatedCount: updatedRows.length, discountPercent });
  } catch (error) {
    console.error("Admin bulk discount error:", error);
    res.status(500).json({ error: "Failed to apply discount" });
  }
});
app.post("/api/admin/products/bulk-delete", requireAdmin, async (req, res) => {
  const parsed = z.object({
    ids: z.array(z.number().int().positive()).max(2e3).optional(),
    deleteAll: z.boolean().default(false),
    permanent: z.boolean().default(true),
    category: z.string().max(80).optional(),
    status: z.enum(["all", "active", "draft", "archived"]).optional()
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid bulk delete request" });
  }
  try {
    const { ids, deleteAll, permanent, category, status } = parsed.data;
    let targetIds = [];
    if (deleteAll) {
      const conditions = [];
      if (category && category !== "all") conditions.push(eq5(products.category, category));
      if (status && status !== "all") conditions.push(eq5(products.status, status));
      const rows = conditions.length > 0 ? await db.select({ id: products.id }).from(products).where(and3(...conditions)) : await db.select({ id: products.id }).from(products);
      targetIds = rows.map((r) => r.id);
    } else if (ids && ids.length > 0) {
      targetIds = Array.from(new Set(ids));
    } else {
      return res.status(400).json({ error: "Select at least one product to delete" });
    }
    if (targetIds.length === 0) {
      return res.json({ deletedCount: 0, archivedCount: 0 });
    }
    let deletedCount = 0;
    let archivedCount = 0;
    if (!permanent) {
      const archived = await db.update(products).set({ status: "archived", isAvailable: false }).where(inArray(products.id, targetIds)).returning({ id: products.id });
      archivedCount = archived.length;
    } else {
      const linkedRows = await db.select({ productId: routineSteps.productId }).from(routineSteps).where(inArray(routineSteps.productId, targetIds));
      const linkedSet = new Set(linkedRows.map((r) => r.productId));
      const toArchive = targetIds.filter((pid) => linkedSet.has(pid));
      const toDelete = targetIds.filter((pid) => !linkedSet.has(pid));
      if (toArchive.length > 0) {
        const archived = await db.update(products).set({ status: "archived", isAvailable: false }).where(inArray(products.id, toArchive)).returning({ id: products.id });
        archivedCount = archived.length;
      }
      if (toDelete.length > 0) {
        const deleted = await db.delete(products).where(inArray(products.id, toDelete)).returning({ id: products.id });
        deletedCount = deleted.length;
      }
    }
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: permanent ? "admin_products_bulk_delete" : "admin_products_bulk_archive",
      resource: `deleted:${deletedCount};archived:${archivedCount}`
    });
    invalidateCatalogCaches();
    res.json({ deletedCount, archivedCount });
  } catch (error) {
    console.error("Admin bulk delete error:", error);
    res.status(500).json({ error: "Failed to bulk delete products" });
  }
});
app.delete("/api/admin/products/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const permanent = req.query.permanent === "true";
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid product ID" });
  try {
    if (permanent) {
      const [linkedStep] = await db.select({ id: routineSteps.id }).from(routineSteps).where(eq5(routineSteps.productId, id)).limit(1);
      if (linkedStep) {
        await db.update(products).set({ status: "archived", isAvailable: false }).where(eq5(products.id, id));
        invalidateCatalogCaches();
        return res.json({
          archived: true,
          deleted: false,
          message: "Product is used in user routines and was archived instead of permanently deleted."
        });
      }
      await db.delete(products).where(eq5(products.id, id));
      invalidateCatalogCaches();
      return res.json({ deleted: true, archived: false });
    }
    await db.update(products).set({ status: "archived", isAvailable: false }).where(eq5(products.id, id));
    invalidateCatalogCaches();
    res.json({ archived: true, deleted: false });
  } catch (error) {
    console.error("Admin delete product error:", error);
    res.status(500).json({ error: "Failed to archive or delete product" });
  }
});
app.patch("/api/admin/orders/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = z.object({
    status: z.enum([
      "awaiting_payment",
      "confirmed",
      "preparing",
      "handed_to_carrier",
      "shipped",
      "out_for_delivery",
      "delivered",
      "cancelled",
      "returned"
    ]).optional(),
    paymentStatus: z.enum(["pending", "paid", "failed"]).optional(),
    trackingCode: z.string().trim().max(64).optional(),
    carrierProvider: z.enum(["iran_post", "tipax", "manual"]).optional(),
    adminNote: z.string().max(1e3).optional(),
    historyNote: z.string().max(500).optional()
  }).safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success || !parsed.data.status && !parsed.data.paymentStatus && parsed.data.trackingCode === void 0 && parsed.data.carrierProvider === void 0 && parsed.data.adminNote === void 0) {
    return res.status(400).json({ error: "Invalid order update" });
  }
  try {
    const [existing] = await db.select().from(orders).where(eq5(orders.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "Order not found" });
    const nextStatus = parsed.data.status || (parsed.data.paymentStatus === "paid" && existing.status === "awaiting_payment" ? "confirmed" : void 0);
    if (nextStatus && nextStatus !== existing.status && !canTransitionOrderStatus(existing.status, nextStatus)) {
      return res.status(400).json({
        error: `\u062A\u063A\u06CC\u06CC\u0631 \u0648\u0636\u0639\u06CC\u062A \u0627\u0632 \xAB${getOrderStatusLabelFa(existing.status)}\xBB \u0628\u0647 \xAB${getOrderStatusLabelFa(nextStatus)}\xBB \u0645\u062C\u0627\u0632 \u0646\u06CC\u0633\u062A.`
      });
    }
    const opSettings = await getOrInitStoreSettings();
    const shouldRestoreStock = Boolean(nextStatus) && nextStatus !== existing.status && !existing.stockRestored && existing.paymentStatus === "paid" && (nextStatus === "cancelled" && opSettings.autoRestoreStockOnCancel || nextStatus === "returned" && opSettings.autoRestoreStockOnReturn);
    const existingShipping = existing.shippingDetails || {
      fullName: "",
      phone: "",
      address: "",
      city: "",
      postalCode: ""
    };
    const nextStageTimestamps = { ...existingShipping.stageTimestamps || {} };
    if (nextStatus && nextStatus !== existing.status) {
      nextStageTimestamps[nextStatus] = (/* @__PURE__ */ new Date()).toISOString();
    }
    const nextTrackingCode = parsed.data.trackingCode !== void 0 ? parsed.data.trackingCode.trim() : existingShipping.trackingCode;
    const patchData = {
      shippingDetails: {
        ...existingShipping,
        ...nextTrackingCode ? { trackingCode: nextTrackingCode } : {},
        ...parsed.data.trackingCode === "" ? { trackingCode: void 0 } : {},
        stageTimestamps: nextStageTimestamps
      }
    };
    if (nextStatus) patchData.status = nextStatus;
    if (parsed.data.paymentStatus) patchData.paymentStatus = parsed.data.paymentStatus;
    if (parsed.data.carrierProvider) patchData.carrierProvider = parsed.data.carrierProvider;
    if (parsed.data.trackingCode !== void 0) {
      patchData.carrierTrackingCode = nextTrackingCode || null;
    }
    if (parsed.data.adminNote !== void 0) patchData.adminNote = parsed.data.adminNote.trim();
    if (shouldRestoreStock) patchData.stockRestored = true;
    const updated = await db.transaction(async (trx) => {
      if (shouldRestoreStock) {
        for (const item of existing.items || []) {
          const [prod] = await trx.select().from(products).where(eq5(products.id, item.productId)).limit(1);
          if (!prod) continue;
          const nextStock = prod.stock + item.quantity;
          const nextVariants = prod.variants.length > 0 ? prod.variants.map((v, i) => i === 0 ? { ...v, stock: nextStock } : v) : prod.variants;
          await trx.update(products).set({ stock: nextStock, isAvailable: nextStock > 0, variants: nextVariants }).where(eq5(products.id, prod.id));
          await trx.insert(inventoryMovements).values({
            productId: prod.id,
            orderId: existing.id,
            movementType: nextStatus === "returned" ? "return_restore" : "cancel_restore",
            delta: item.quantity,
            stockBefore: prod.stock,
            stockAfter: nextStock,
            reason: nextStatus === "returned" ? `\u0628\u0627\u0632\u06AF\u0634\u062A \u0645\u0648\u062C\u0648\u062F\u06CC \u0645\u0631\u062C\u0648\u0639\u06CC \u0633\u0641\u0627\u0631\u0634 ${existing.orderNumber}` : `\u0628\u0627\u0632\u06AF\u0634\u062A \u0645\u0648\u062C\u0648\u062F\u06CC \u0644\u063A\u0648 \u0633\u0641\u0627\u0631\u0634 ${existing.orderNumber}`,
            actorUserId: req.dbUser?.id ?? null
          });
        }
      }
      const [row] = await trx.update(orders).set(patchData).where(eq5(orders.id, id)).returning();
      if (row && nextStatus && nextStatus !== existing.status) {
        const smsImportant = isValidOrderStatus(nextStatus) ? ORDER_STATUS_META[nextStatus].smsImportant : false;
        await trx.insert(orderStatusHistory).values({
          orderId: row.id,
          fromStatus: existing.status,
          toStatus: nextStatus,
          changedByUserId: req.dbUser?.id ?? null,
          actorRole: "admin",
          note: (parsed.data.historyNote || parsed.data.adminNote || "").trim(),
          smsTriggered: smsImportant
        });
      }
      return row;
    });
    if (!updated) return res.status(404).json({ error: "Order not found" });
    if (shouldRestoreStock) invalidateCatalogCaches();
    if (nextStatus && nextStatus !== existing.status && isValidOrderStatus(nextStatus) && ORDER_STATUS_META[nextStatus].smsImportant) {
      void enqueueCustomerOrderSms({
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        phone: updated.shippingDetails?.phone,
        eventType: "status_change",
        status: nextStatus,
        trackingCode: nextTrackingCode || void 0,
        dedupeSuffix: `${nextStatus}:${Date.now()}`
      });
    } else if (parsed.data.trackingCode !== void 0 && nextTrackingCode && nextTrackingCode !== existing.carrierTrackingCode && nextTrackingCode !== existing.shippingDetails?.trackingCode) {
      void enqueueCustomerOrderSms({
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        phone: updated.shippingDetails?.phone,
        eventType: "tracking_code",
        trackingCode: nextTrackingCode,
        dedupeSuffix: nextTrackingCode
      });
    }
    res.json(updated);
  } catch (error) {
    console.error("Admin update order error:", error);
    res.status(500).json({ error: "Failed to update order status" });
  }
});
app.patch("/api/admin/users/:id", requireAdmin, async (req, res) => {
  const targetUserId = Number(req.params.id);
  const parsed = z.object({
    role: z.enum(["user", "admin"]).optional(),
    walletDeltaIrr: z.number().int().min(-5e7).max(5e7).optional(),
    reason: z.string().trim().max(160).optional()
  }).safeParse(req.body);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0 || !parsed.success) {
    return res.status(400).json({ error: "Invalid user update payload" });
  }
  try {
    const result = await db.transaction(async (trx) => {
      const [existing] = await trx.select({
        id: users.id,
        role: users.role,
        walletBalanceIrr: users.walletBalanceIrr
      }).from(users).where(eq5(users.id, targetUserId)).for("update").limit(1);
      if (!existing) return null;
      const nextRole = parsed.data.role ?? existing.role;
      const deltaIrr = parsed.data.walletDeltaIrr ?? 0;
      const [updatedUser] = await trx.update(users).set({
        role: nextRole,
        ...deltaIrr !== 0 ? {
          walletBalanceIrr: sql`GREATEST(0, ${users.walletBalanceIrr} + ${deltaIrr})`,
          walletBalanceUsd: sql`ROUND(GREATEST(0, ${users.walletBalanceIrr} + ${deltaIrr})::numeric / ${TOMAN_PER_USD_CENT})::integer`
        } : {}
      }).where(eq5(users.id, targetUserId)).returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        phone: users.phone,
        displayName: users.displayName,
        role: users.role,
        walletBalanceUsd: users.walletBalanceUsd,
        walletBalanceIrr: users.walletBalanceIrr,
        preferredLanguage: users.preferredLanguage,
        createdAt: users.createdAt
      });
      const appliedDeltaIrr = updatedUser.walletBalanceIrr - existing.walletBalanceIrr;
      if (appliedDeltaIrr !== 0) {
        const absIrr = Math.abs(appliedDeltaIrr);
        const note = parsed.data.reason?.trim() || (appliedDeltaIrr > 0 ? "Admin wallet credit" : "Admin wallet adjustment");
        await trx.insert(walletTransactions).values({
          userId: targetUserId,
          type: appliedDeltaIrr > 0 ? "topup" : "purchase",
          amountUsd: Math.round(absIrr / TOMAN_PER_USD_CENT),
          amountIrr: absIrr,
          method: "admin",
          status: "paid",
          descriptionEn: note,
          descriptionFa: parsed.data.reason?.trim() || (appliedDeltaIrr > 0 ? "\u0627\u0641\u0632\u0627\u06CC\u0634 \u0627\u0639\u062A\u0628\u0627\u0631 \u062A\u0648\u0633\u0637 \u0645\u062F\u06CC\u0631\u06CC\u062A" : "\u06A9\u0633\u0631 \u0627\u0639\u062A\u0628\u0627\u0631 \u062A\u0648\u0633\u0637 \u0645\u062F\u06CC\u0631\u06CC\u062A")
        });
      }
      await trx.insert(auditLogs).values({
        userId: req.dbUser.id,
        action: "admin_user_updated",
        resource: `user:${targetUserId}`
      });
      return updatedUser;
    });
    if (!result) return res.status(404).json({ error: "User not found" });
    res.json(result);
  } catch (error) {
    console.error("Admin update user error:", error);
    res.status(500).json({ error: "Failed to update user" });
  }
});
app.delete("/api/admin/reviews/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid review ID" });
  try {
    await db.delete(productReviews).where(eq5(productReviews.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error("Admin delete review error:", error);
    res.status(500).json({ error: "Failed to delete review" });
  }
});
app.delete("/api/admin/topics/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid topic ID" });
  try {
    await db.delete(communityTopics).where(eq5(communityTopics.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error("Admin delete topic error:", error);
    res.status(500).json({ error: "Failed to delete community topic" });
  }
});
var adminScienceSchema = z.object({
  slug: z.string().trim().min(2).max(60),
  nameEn: z.string().trim().min(2).max(120),
  nameFa: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  evidenceLevel: z.enum(["strong", "moderate", "emerging"]).default("strong"),
  knownConcentrations: z.string().trim().min(1).max(200),
  suitableConcerns: z.array(z.string().trim()).default([]),
  contraindications: z.array(z.string().trim()).default([]),
  interactions: z.array(z.string().trim()).default([]),
  safetyNotesEn: z.string().trim().min(2).max(1e3),
  safetyNotesFa: z.string().trim().min(2).max(1e3),
  pregnancySafe: z.boolean().default(true),
  lastVerifiedDate: z.string().trim().min(4).max(20).default((/* @__PURE__ */ new Date()).toISOString().slice(0, 10))
});
app.post("/api/admin/science", requireAdmin, async (req, res) => {
  const parsed = adminScienceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid scientific ingredient payload" });
  try {
    const [created] = await db.insert(scientificIngredients).values({
      ...parsed.data,
      references: [
        {
          source: "Cafe Beauty Clinical Review",
          title: parsed.data.nameEn,
          year: (/* @__PURE__ */ new Date()).getFullYear()
        }
      ]
    }).returning();
    invalidateCatalogCaches();
    res.status(201).json(created);
  } catch (error) {
    console.error("Admin create science error:", error);
    res.status(400).json({ error: "Failed to add scientific ingredient (ensure slug is unique)" });
  }
});
app.patch("/api/admin/science/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = adminScienceSchema.partial().safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    return res.status(400).json({ error: "Invalid scientific ingredient update" });
  }
  try {
    const [updated] = await db.update(scientificIngredients).set(parsed.data).where(eq5(scientificIngredients.id, id)).returning();
    if (!updated) return res.status(404).json({ error: "Ingredient not found" });
    invalidateCatalogCaches();
    res.json(updated);
  } catch (error) {
    console.error("Admin update science error:", error);
    res.status(500).json({ error: "Failed to update scientific ingredient" });
  }
});
app.delete("/api/admin/science/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid ingredient ID" });
  try {
    await db.delete(scientificIngredients).where(eq5(scientificIngredients.id, id));
    invalidateCatalogCaches();
    res.json({ deleted: true });
  } catch (error) {
    console.error("Admin delete science error:", error);
    res.status(500).json({ error: "Failed to delete scientific ingredient" });
  }
});
var adminPromoSchema = z.object({
  code: z.string().trim().min(2).max(40).transform((v) => toEnglishDigits(v).toUpperCase().replace(/[^A-Z0-9_-]/g, "")).refine((v) => v.length >= 2, "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F2 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0627\u0646\u06AF\u0644\u06CC\u0633\u06CC/\u0639\u062F\u062F \u0628\u0627\u0634\u062F"),
  titleFa: z.string().trim().max(120).optional().default(""),
  titleEn: z.string().trim().max(120).optional().default(""),
  discountType: z.enum(["percent", "fixed_irr", "free_shipping"]).default("percent"),
  discountPercent: z.number().int().min(0).max(95).default(0),
  discountAmountIrr: z.number().int().min(0).max(5e8).default(0),
  maxDiscountIrr: z.number().int().min(1).max(5e8).nullable().optional().default(null),
  freeShipping: z.boolean().default(false),
  scope: z.enum(["all", "selected"]).default("all"),
  productIds: z.array(z.number().int().positive()).max(1e3).default([]),
  minOrderIrr: z.number().int().min(0).max(5e8).default(0),
  maxOrderIrr: z.number().int().min(1).max(5e8).nullable().optional().default(null),
  usageLimit: z.number().int().min(1).max(1e6).nullable().optional().default(null),
  perUserLimit: z.number().int().min(0).max(1e4).nullable().optional().default(1),
  firstOrderOnly: z.boolean().default(false),
  startsAt: z.string().nullable().optional().default(null),
  expiresAt: z.string().nullable().optional().default(null),
  isActive: z.boolean().default(true)
});
function normalizePromoMutationValues(raw) {
  const freeShipping = raw.discountType === "free_shipping" ? true : raw.freeShipping;
  const discountPercent = raw.discountType === "percent" ? Math.min(95, Math.max(0, raw.discountPercent)) : 0;
  const discountAmountIrr = raw.discountType === "fixed_irr" ? Math.max(0, raw.discountAmountIrr) : 0;
  const parseDateOrNull = (val) => {
    if (!val || !val.trim()) return null;
    const d = new Date(val);
    return Number.isFinite(d.getTime()) ? d : null;
  };
  const startsAt = parseDateOrNull(raw.startsAt);
  const expiresAt = parseDateOrNull(raw.expiresAt);
  if (startsAt && expiresAt && expiresAt.getTime() <= startsAt.getTime()) {
    throw new Error("\u062A\u0627\u0631\u06CC\u062E \u0627\u0646\u0642\u0636\u0627 \u0628\u0627\u06CC\u062F \u0628\u0639\u062F \u0627\u0632 \u062A\u0627\u0631\u06CC\u062E \u0634\u0631\u0648\u0639 \u0628\u0627\u0634\u062F.");
  }
  if (raw.maxOrderIrr !== null && raw.maxOrderIrr > 0 && raw.minOrderIrr > raw.maxOrderIrr) {
    throw new Error("\u06A9\u0641 \u0645\u0628\u0644\u063A \u062E\u0631\u06CC\u062F \u0646\u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u0628\u06CC\u0634\u062A\u0631 \u0627\u0632 \u0633\u0642\u0641 \u0645\u0628\u0644\u063A \u062E\u0631\u06CC\u062F \u0628\u0627\u0634\u062F.");
  }
  if (raw.discountType === "percent" && discountPercent <= 0 && !freeShipping) {
    throw new Error("\u062F\u0631\u0635\u062F \u062A\u062E\u0641\u06CC\u0641 \u06CC\u0627 \u0627\u0631\u0633\u0627\u0644 \u0631\u0627\u06CC\u06AF\u0627\u0646 \u0631\u0627 \u0645\u0634\u062E\u0635 \u06A9\u0646\u06CC\u062F.");
  }
  if (raw.discountType === "fixed_irr" && discountAmountIrr <= 0 && !freeShipping) {
    throw new Error("\u0645\u0628\u0644\u063A \u062A\u062E\u0641\u06CC\u0641 \u06CC\u0627 \u0627\u0631\u0633\u0627\u0644 \u0631\u0627\u06CC\u06AF\u0627\u0646 \u0631\u0627 \u0645\u0634\u062E\u0635 \u06A9\u0646\u06CC\u062F.");
  }
  if (raw.scope === "selected" && raw.productIds.length === 0) {
    throw new Error("\u0628\u0631\u0627\u06CC \u06A9\u062F \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0627\u0646\u062A\u062E\u0627\u0628\u06CC\u060C \u062D\u062F\u0627\u0642\u0644 \u06CC\u06A9 \u0645\u062D\u0635\u0648\u0644 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F.");
  }
  return {
    code: raw.code,
    titleFa: raw.titleFa,
    titleEn: raw.titleEn,
    discountType: raw.discountType,
    discountPercent,
    discountAmountIrr,
    maxDiscountIrr: raw.maxDiscountIrr && raw.maxDiscountIrr > 0 ? raw.maxDiscountIrr : null,
    freeShipping,
    scope: raw.scope,
    productIds: raw.scope === "selected" ? Array.from(new Set(raw.productIds)) : [],
    minOrderIrr: Math.max(0, raw.minOrderIrr),
    maxOrderIrr: raw.maxOrderIrr && raw.maxOrderIrr > 0 ? raw.maxOrderIrr : null,
    usageLimit: raw.usageLimit && raw.usageLimit > 0 ? raw.usageLimit : null,
    perUserLimit: raw.perUserLimit !== null && raw.perUserLimit !== void 0 ? Math.max(0, raw.perUserLimit) : 0,
    firstOrderOnly: Boolean(raw.firstOrderOnly),
    startsAt,
    expiresAt,
    isActive: Boolean(raw.isActive)
  };
}
app.get("/api/admin/promos", requireAdmin, async (_req, res) => {
  try {
    await ensureDatabaseSeeded();
    const rows = await db.select().from(promoCodes).orderBy(desc(promoCodes.createdAt));
    res.json(rows);
  } catch (error) {
    console.error("Admin fetch promos error:", error);
    res.status(500).json({ error: "Failed to fetch promo codes" });
  }
});
app.post("/api/admin/promos", requireAdmin, async (req, res) => {
  const parsed = adminPromoSchema.safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return res.status(400).json({
      error: issue ? `${issue.path.join(".")}: ${issue.message}` : "\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A."
    });
  }
  try {
    const values = normalizePromoMutationValues(parsed.data);
    const [created] = await db.insert(promoCodes).values(values).returning();
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: "admin_promo_created",
      resource: `promo:${created.code}`
    });
    res.status(201).json(created);
  } catch (error) {
    console.error("Admin create promo error:", error);
    const msg = error instanceof Error ? error.message : "Failed to create promo code";
    res.status(400).json({
      error: msg.toLowerCase().includes("unique") ? "\u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0642\u0628\u0644\u0627\u064B \u062B\u0628\u062A \u0634\u062F\u0647 \u0627\u0633\u062A. \u06A9\u062F \u062F\u06CC\u06AF\u0631\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F." : msg
    });
  }
});
app.patch("/api/admin/promos/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid promo ID" });
  }
  const parsed = adminPromoSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return res.status(400).json({
      error: issue ? `${issue.path.join(".")}: ${issue.message}` : "\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0648\u06CC\u0631\u0627\u06CC\u0634 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A."
    });
  }
  try {
    const [existing] = await db.select().from(promoCodes).where(eq5(promoCodes.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "Promo code not found" });
    const mergedRaw = {
      code: parsed.data.code ?? existing.code,
      titleFa: parsed.data.titleFa ?? existing.titleFa,
      titleEn: parsed.data.titleEn ?? existing.titleEn,
      discountType: parsed.data.discountType ?? existing.discountType,
      discountPercent: parsed.data.discountPercent ?? existing.discountPercent,
      discountAmountIrr: parsed.data.discountAmountIrr ?? existing.discountAmountIrr,
      maxDiscountIrr: parsed.data.maxDiscountIrr !== void 0 ? parsed.data.maxDiscountIrr : existing.maxDiscountIrr,
      freeShipping: parsed.data.freeShipping ?? existing.freeShipping,
      scope: parsed.data.scope ?? existing.scope,
      productIds: parsed.data.productIds ?? existing.productIds,
      minOrderIrr: parsed.data.minOrderIrr ?? existing.minOrderIrr,
      maxOrderIrr: parsed.data.maxOrderIrr !== void 0 ? parsed.data.maxOrderIrr : existing.maxOrderIrr,
      usageLimit: parsed.data.usageLimit !== void 0 ? parsed.data.usageLimit : existing.usageLimit,
      perUserLimit: parsed.data.perUserLimit !== void 0 ? parsed.data.perUserLimit : existing.perUserLimit,
      firstOrderOnly: parsed.data.firstOrderOnly ?? existing.firstOrderOnly,
      startsAt: parsed.data.startsAt !== void 0 ? parsed.data.startsAt : existing.startsAt ? existing.startsAt.toISOString() : null,
      expiresAt: parsed.data.expiresAt !== void 0 ? parsed.data.expiresAt : existing.expiresAt ? existing.expiresAt.toISOString() : null,
      isActive: parsed.data.isActive ?? existing.isActive
    };
    const values = normalizePromoMutationValues(mergedRaw);
    const [updated] = await db.update(promoCodes).set(values).where(eq5(promoCodes.id, id)).returning();
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: "admin_promo_updated",
      resource: `promo:${updated.code}`
    });
    res.json(updated);
  } catch (error) {
    console.error("Admin update promo error:", error);
    const msg = error instanceof Error ? error.message : "Failed to update promo code";
    res.status(400).json({
      error: msg.toLowerCase().includes("unique") ? "\u0627\u06CC\u0646 \u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0642\u0628\u0644\u0627\u064B \u062B\u0628\u062A \u0634\u062F\u0647 \u0627\u0633\u062A. \u06A9\u062F \u062F\u06CC\u06AF\u0631\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F." : msg
    });
  }
});
app.delete("/api/admin/promos/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid promo ID" });
  }
  try {
    const [deleted] = await db.delete(promoCodes).where(eq5(promoCodes.id, id)).returning();
    if (!deleted) return res.status(404).json({ error: "Promo code not found" });
    await db.insert(auditLogs).values({
      userId: req.dbUser.id,
      action: "admin_promo_deleted",
      resource: `promo:${deleted.code}`
    });
    res.json({ deleted: true });
  } catch (error) {
    console.error("Admin delete promo error:", error);
    res.status(500).json({ error: "Failed to delete promo code" });
  }
});
var DEFAULT_STORE_OPERATIONAL_SETTINGS = {
  adminSmsEnabled: false,
  adminSmsPhone: "",
  defaultPackagingCostIrr: 0,
  defaultActualShippingShareIrr: 0,
  activeShippingMethods: ["pishtaz", "special", "tipax", "express_city"],
  postalCarrierDefault: "iran_post",
  autoRestoreStockOnCancel: true,
  autoRestoreStockOnReturn: false
};
async function getOrInitStoreSettings() {
  try {
    const [row] = await db.select().from(storeSettings).where(eq5(storeSettings.key, "default")).limit(1);
    if (row) return { ...DEFAULT_STORE_OPERATIONAL_SETTINGS, ...row.config || {} };
    const [inserted] = await db.insert(storeSettings).values({ key: "default", config: DEFAULT_STORE_OPERATIONAL_SETTINGS }).onConflictDoNothing({ target: storeSettings.key }).returning();
    return inserted ? { ...DEFAULT_STORE_OPERATIONAL_SETTINGS, ...inserted.config || {} } : DEFAULT_STORE_OPERATIONAL_SETTINGS;
  } catch {
    return DEFAULT_STORE_OPERATIONAL_SETTINGS;
  }
}
async function getOrInitShippingRules() {
  const existing = await db.select().from(shippingRules).orderBy(asc2(shippingRules.sortOrder), asc2(shippingRules.id));
  if (existing.length > 0) return existing;
  const defaults = [
    {
      nameFa: "\u067E\u0633\u062A \u067E\u06CC\u0634\u062A\u0627\u0632 \u0633\u0631\u0627\u0633\u0631\u06CC",
      nameEn: "Nationwide Pishtaz Post",
      methodCode: "pishtaz",
      province: "",
      city: "",
      baseFeeIrr: 65e3,
      perKgFeeIrr: 25e3,
      freeThresholdIrr: 2e6,
      estimatedDaysFa: "\u06F2 \u062A\u0627 \u06F4 \u0631\u0648\u0632 \u06A9\u0627\u0631\u06CC",
      estimatedDaysEn: "2-4 business days",
      isActive: true,
      isDefault: true,
      sortOrder: 1
    },
    {
      nameFa: "\u067E\u0633\u062A \u0648\u06CC\u0698\u0647",
      nameEn: "Special Express Post",
      methodCode: "special",
      province: "",
      city: "",
      baseFeeIrr: 95e3,
      perKgFeeIrr: 35e3,
      freeThresholdIrr: 0,
      estimatedDaysFa: "\u06F1 \u062A\u0627 \u06F2 \u0631\u0648\u0632 \u06A9\u0627\u0631\u06CC",
      estimatedDaysEn: "1-2 business days",
      isActive: true,
      isDefault: true,
      sortOrder: 2
    },
    {
      nameFa: "\u062A\u06CC\u067E\u0627\u06A9\u0633",
      nameEn: "Tipax Courier",
      methodCode: "tipax",
      province: "",
      city: "",
      baseFeeIrr: 11e4,
      perKgFeeIrr: 4e4,
      freeThresholdIrr: 0,
      estimatedDaysFa: "\u06F1 \u062A\u0627 \u06F3 \u0631\u0648\u0632 \u06A9\u0627\u0631\u06CC",
      estimatedDaysEn: "1-3 business days",
      isActive: true,
      isDefault: true,
      sortOrder: 3
    },
    {
      nameFa: "\u067E\u06CC\u06A9 \u0634\u0647\u0631\u06CC",
      nameEn: "Same-Day City Courier",
      methodCode: "express_city",
      province: "",
      city: "",
      baseFeeIrr: 85e3,
      perKgFeeIrr: 0,
      freeThresholdIrr: 25e5,
      estimatedDaysFa: "\u0647\u0645\u0627\u0646 \u0631\u0648\u0632 \u06A9\u0627\u0631\u06CC",
      estimatedDaysEn: "Same business day",
      isActive: true,
      isDefault: true,
      sortOrder: 4
    }
  ];
  await db.insert(shippingRules).values(defaults);
  return db.select().from(shippingRules).orderBy(asc2(shippingRules.sortOrder), asc2(shippingRules.id));
}
app.get("/api/shipping/options", async (_req, res) => {
  try {
    const [rules, settings] = await Promise.all([getOrInitShippingRules(), getOrInitStoreSettings()]);
    const enabledMethods = SHIPPING_METHODS.filter((m) => settings.activeShippingMethods.includes(m.code));
    res.json({ methods: enabledMethods, rules: rules.filter((r) => r.isActive) });
  } catch (error) {
    console.error("Shipping options error:", error);
    res.status(500).json({ error: "Failed to load shipping options" });
  }
});
app.post("/api/shipping/quote", optionalAuth, async (req, res) => {
  const parsed = z.object({
    province: z.string().max(80).optional().default(""),
    city: z.string().max(80).optional().default(""),
    methodCode: z.string().max(40).optional(),
    subtotalIrr: z.number().min(0).optional(),
    totalWeightGrams: z.number().min(0).optional()
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid shipping quote request" });
  try {
    const [rules, settings, storefront] = await Promise.all([
      getOrInitShippingRules(),
      getOrInitStoreSettings(),
      getOrInitStorefrontConfig()
    ]);
    let subtotalIrr = parsed.data.subtotalIrr ?? 0;
    let totalWeightGrams = parsed.data.totalWeightGrams ?? 0;
    if (req.dbUser && (parsed.data.subtotalIrr === void 0 || parsed.data.totalWeightGrams === void 0)) {
      const cartRows = await db.select({ item: cartItems, product: products }).from(cartItems).innerJoin(products, eq5(cartItems.productId, products.id)).where(eq5(cartItems.userId, req.dbUser.id));
      if (cartRows.length > 0) {
        if (parsed.data.subtotalIrr === void 0) {
          subtotalIrr = cartRows.reduce((sum, r) => {
            const vp = resolveVariantPricing(r.product, r.item.variantLabel);
            const disc = applyProductDiscount(vp.unitPriceUsd, vp.unitPriceIrr, r.product.discountPercent);
            return sum + disc.finalIrr * r.item.quantity;
          }, 0);
        }
        if (parsed.data.totalWeightGrams === void 0) {
          totalWeightGrams = cartRows.reduce(
            (sum, r) => sum + Math.max(50, r.product.weightGrams || 150) * r.item.quantity,
            0
          );
        }
      }
    }
    const activeCodes = settings.activeShippingMethods.length > 0 ? settings.activeShippingMethods : ["pishtaz"];
    const quotes = activeCodes.map(
      (code) => calculateShippingQuote({
        rules,
        province: parsed.data.province,
        city: parsed.data.city,
        methodCode: code,
        subtotalIrr,
        totalWeightGrams,
        fallbackFeeIrr: storefront.filterConfig.shippingFeeIrr ?? 65e3,
        fallbackFreeThresholdIrr: storefront.filterConfig.freeShippingThresholdIrr ?? 0
      })
    );
    const selected = parsed.data.methodCode ? quotes.find((q) => q.methodCode === parsed.data.methodCode) || quotes[0] : quotes[0];
    res.json({ selected, quotes, subtotalIrr, totalWeightGrams });
  } catch (error) {
    console.error("Shipping quote error:", error);
    res.status(500).json({ error: "Failed to calculate shipping quote" });
  }
});
app.get("/api/orders/:id/history", requireAuth, async (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) return res.status(400).json({ error: "Invalid order ID" });
  try {
    const [order] = await db.select({ id: orders.id, userId: orders.userId }).from(orders).where(eq5(orders.id, orderId)).limit(1);
    if (!order || order.userId !== req.dbUser.id && req.dbUser.role !== "admin") {
      return res.status(404).json({ error: "Order not found" });
    }
    const rows = await db.select().from(orderStatusHistory).where(eq5(orderStatusHistory.orderId, orderId)).orderBy(asc2(orderStatusHistory.createdAt));
    res.json(rows);
  } catch (error) {
    console.error("Order history fetch error:", error);
    res.status(500).json({ error: "Failed to load order history" });
  }
});
app.get("/api/admin/orders/:id/history", requireAdmin, async (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) return res.status(400).json({ error: "Invalid order ID" });
  try {
    const rows = await db.select().from(orderStatusHistory).where(eq5(orderStatusHistory.orderId, orderId)).orderBy(desc(orderStatusHistory.createdAt));
    res.json(rows);
  } catch (error) {
    console.error("Admin order history error:", error);
    res.status(500).json({ error: "Failed to load order history" });
  }
});
app.get("/api/admin/store-settings", requireAdmin, async (_req, res) => {
  try {
    const config = await getOrInitStoreSettings();
    res.json({ config, smsConfigured: isKavenegarConfigured(), carriers: getCarrierStatuses() });
  } catch (error) {
    console.error("Get store settings error:", error);
    res.status(500).json({ error: "Failed to load store settings" });
  }
});
app.put("/api/admin/store-settings", requireAdmin, async (req, res) => {
  const parsed = z.object({
    adminSmsEnabled: z.boolean().optional(),
    adminSmsPhone: z.string().max(24).optional(),
    defaultPackagingCostIrr: z.number().int().min(0).max(5e7).optional(),
    defaultActualShippingShareIrr: z.number().int().min(0).max(5e7).optional(),
    activeShippingMethods: z.array(z.string().max(40)).min(1).max(10).optional(),
    postalCarrierDefault: z.enum(["iran_post", "tipax", "manual"]).optional(),
    autoRestoreStockOnCancel: z.boolean().optional(),
    autoRestoreStockOnReturn: z.boolean().optional()
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid settings payload" });
  try {
    const current = await getOrInitStoreSettings();
    const nextConfig = {
      ...current,
      ...parsed.data,
      adminSmsPhone: parsed.data.adminSmsPhone !== void 0 ? toEnglishDigits(parsed.data.adminSmsPhone).trim() : current.adminSmsPhone
    };
    const [existing] = await db.select().from(storeSettings).where(eq5(storeSettings.key, "default")).limit(1);
    if (existing) {
      await db.update(storeSettings).set({ config: nextConfig, updatedByUserId: req.dbUser?.id ?? null, updatedAt: /* @__PURE__ */ new Date() }).where(eq5(storeSettings.id, existing.id));
    } else {
      await db.insert(storeSettings).values({ key: "default", config: nextConfig, updatedByUserId: req.dbUser?.id ?? null });
    }
    res.json({ config: nextConfig });
  } catch (error) {
    console.error("Update store settings error:", error);
    res.status(500).json({ error: "Failed to save store settings" });
  }
});
var shippingRuleSchema = z.object({
  nameFa: z.string().trim().min(2).max(120),
  nameEn: z.string().trim().min(1).max(120).optional().default(""),
  methodCode: z.string().trim().min(2).max(40).default("pishtaz"),
  province: z.string().trim().max(80).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  baseFeeIrr: z.number().int().min(0).max(5e7),
  perKgFeeIrr: z.number().int().min(0).max(5e7).default(0),
  freeThresholdIrr: z.number().int().min(0).max(5e8).default(0),
  estimatedDaysFa: z.string().trim().max(80).default("\u06F2 \u062A\u0627 \u06F4 \u0631\u0648\u0632 \u06A9\u0627\u0631\u06CC"),
  estimatedDaysEn: z.string().trim().max(80).default("2-4 business days"),
  isActive: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(999).default(10)
});
app.get("/api/admin/shipping-rules", requireAdmin, async (_req, res) => {
  try {
    const rows = await getOrInitShippingRules();
    res.json(rows);
  } catch (error) {
    console.error("Admin shipping rules fetch error:", error);
    res.status(500).json({ error: "Failed to load shipping rules" });
  }
});
app.post("/api/admin/shipping-rules", requireAdmin, async (req, res) => {
  const parsed = shippingRuleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid shipping rule" });
  try {
    const [created] = await db.insert(shippingRules).values({ ...parsed.data, nameEn: parsed.data.nameEn || parsed.data.nameFa }).returning();
    res.json(created);
  } catch (error) {
    console.error("Create shipping rule error:", error);
    res.status(500).json({ error: "Failed to create shipping rule" });
  }
});
app.patch("/api/admin/shipping-rules/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = shippingRuleSchema.partial().safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) return res.status(400).json({ error: "Invalid shipping rule update" });
  try {
    const [updated] = await db.update(shippingRules).set(parsed.data).where(eq5(shippingRules.id, id)).returning();
    if (!updated) return res.status(404).json({ error: "Shipping rule not found" });
    res.json(updated);
  } catch (error) {
    console.error("Update shipping rule error:", error);
    res.status(500).json({ error: "Failed to update shipping rule" });
  }
});
app.delete("/api/admin/shipping-rules/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid shipping rule ID" });
  try {
    await db.delete(shippingRules).where(eq5(shippingRules.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error("Delete shipping rule error:", error);
    res.status(500).json({ error: "Failed to delete shipping rule" });
  }
});
app.get("/api/admin/carriers/status", requireAdmin, async (_req, res) => {
  res.json({ carriers: getCarrierStatuses() });
});
app.post("/api/admin/orders/:id/carrier/submit", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = z.object({
    provider: z.enum(["iran_post", "tipax", "manual"]),
    manualTrackingCode: z.string().trim().max(64).optional()
  }).safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) return res.status(400).json({ error: "Invalid carrier request" });
  try {
    const [order] = await db.select().from(orders).where(eq5(orders.id, id)).limit(1);
    if (!order) return res.status(404).json({ error: "Order not found" });
    const storefront = await getOrInitStorefrontConfig();
    const sender = normalizeAdminSenderInfo(storefront.filterConfig.senderInfo);
    const result = await submitShipmentToCarrier({
      provider: parsed.data.provider,
      orderNumber: order.orderNumber,
      senderName: sender.fullName || "Cafe Beauty",
      senderPhone: sender.phone || "",
      senderAddress: sender.address || "",
      senderPostalCode: sender.postalCode || "",
      recipientName: order.shippingDetails?.fullName || "",
      recipientPhone: order.shippingDetails?.phone || "",
      recipientProvince: order.province || order.shippingDetails?.province || "",
      recipientCity: order.shippingDetails?.city || "",
      recipientAddress: order.shippingDetails?.address || "",
      recipientPostalCode: order.shippingDetails?.postalCode || "",
      weightGrams: order.totalWeightGrams || 300,
      declaredValueIrr: order.totalIrr || 0,
      manualTrackingCode: parsed.data.manualTrackingCode
    });
    if (result.ok && result.trackingCode) {
      const nextStatus = result.suggestedOrderStatus && canTransitionOrderStatus(order.status, result.suggestedOrderStatus) ? result.suggestedOrderStatus : order.status;
      const nextTimestamps = { ...order.shippingDetails?.stageTimestamps || {} };
      if (nextStatus !== order.status) nextTimestamps[nextStatus] = (/* @__PURE__ */ new Date()).toISOString();
      await db.update(orders).set({
        carrierProvider: result.provider,
        carrierTrackingCode: result.trackingCode,
        carrierStatus: result.carrierStatus,
        carrierLastSyncedAt: /* @__PURE__ */ new Date(),
        status: nextStatus,
        shippingDetails: {
          ...order.shippingDetails,
          trackingCode: result.trackingCode,
          stageTimestamps: nextTimestamps
        }
      }).where(eq5(orders.id, order.id));
      if (nextStatus !== order.status) {
        await db.insert(orderStatusHistory).values({
          orderId: order.id,
          fromStatus: order.status,
          toStatus: nextStatus,
          changedByUserId: req.dbUser?.id ?? null,
          actorRole: "admin",
          note: `\u062B\u0628\u062A \u0645\u0631\u0633\u0648\u0644\u0647 \u0628\u0627 \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC ${result.trackingCode} (${result.provider})`,
          smsTriggered: true
        });
      }
      void enqueueCustomerOrderSms({
        orderId: order.id,
        orderNumber: order.orderNumber,
        phone: order.shippingDetails?.phone,
        eventType: "tracking_code",
        trackingCode: result.trackingCode,
        dedupeSuffix: result.trackingCode
      });
    }
    res.json(result);
  } catch (error) {
    console.error("Carrier submit error:", error);
    res.status(500).json({ error: "Failed to submit shipment to carrier" });
  }
});
app.post("/api/admin/orders/:id/carrier/sync", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid order ID" });
  try {
    const [order] = await db.select().from(orders).where(eq5(orders.id, id)).limit(1);
    if (!order) return res.status(404).json({ error: "Order not found" });
    const trackingCode = order.carrierTrackingCode || order.shippingDetails?.trackingCode || "";
    const provider = ["iran_post", "tipax", "manual"].includes(order.carrierProvider) ? order.carrierProvider : "manual";
    const result = await syncShipmentStatusFromCarrier({ provider, trackingCode });
    if (result.ok) {
      const nextStatus = result.mappedOrderStatus && canTransitionOrderStatus(order.status, result.mappedOrderStatus) ? result.mappedOrderStatus : order.status;
      const nextTimestamps = { ...order.shippingDetails?.stageTimestamps || {} };
      if (nextStatus !== order.status) nextTimestamps[nextStatus] = (/* @__PURE__ */ new Date()).toISOString();
      await db.update(orders).set({
        carrierStatus: result.carrierStatus,
        carrierLastSyncedAt: /* @__PURE__ */ new Date(),
        status: nextStatus,
        shippingDetails: { ...order.shippingDetails, stageTimestamps: nextTimestamps }
      }).where(eq5(orders.id, order.id));
      if (nextStatus !== order.status) {
        await db.insert(orderStatusHistory).values({
          orderId: order.id,
          fromStatus: order.status,
          toStatus: nextStatus,
          changedByUserId: req.dbUser?.id ?? null,
          actorRole: "system",
          note: `\u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC \u062E\u0648\u062F\u06A9\u0627\u0631 \u0648\u0636\u0639\u06CC\u062A \u0627\u0632 ${provider}: ${result.carrierStatus}`,
          smsTriggered: true
        });
        void enqueueCustomerOrderSms({
          orderId: order.id,
          orderNumber: order.orderNumber,
          phone: order.shippingDetails?.phone,
          eventType: "status_change",
          status: nextStatus,
          trackingCode,
          dedupeSuffix: `${nextStatus}:sync`
        });
      }
    }
    res.json(result);
  } catch (error) {
    console.error("Carrier sync error:", error);
    res.status(500).json({ error: "Failed to sync shipment status" });
  }
});
app.get("/api/admin/inventory/alerts", requireAdmin, async (_req, res) => {
  try {
    const allProds = await db.select().from(products).orderBy(asc2(products.stock), asc2(products.id));
    const active = allProds.filter((p) => p.status === "active");
    const outOfStock = active.filter((p) => p.stock <= 0);
    const lowStock = active.filter((p) => p.stock > 0 && p.stock <= (p.lowStockThreshold ?? 5));
    const recentMovements = await db.select().from(inventoryMovements).orderBy(desc(inventoryMovements.createdAt)).limit(40);
    res.json({
      outOfStockCount: outOfStock.length,
      lowStockCount: lowStock.length,
      outOfStock,
      lowStock,
      recentMovements
    });
  } catch (error) {
    console.error("Inventory alerts error:", error);
    res.status(500).json({ error: "Failed to load inventory alerts" });
  }
});
app.get("/api/admin/inventory/movements", requireAdmin, async (req, res) => {
  const productId = req.query.productId ? Number(req.query.productId) : null;
  try {
    const rows = productId && Number.isInteger(productId) ? await db.select().from(inventoryMovements).where(eq5(inventoryMovements.productId, productId)).orderBy(desc(inventoryMovements.createdAt)).limit(100) : await db.select().from(inventoryMovements).orderBy(desc(inventoryMovements.createdAt)).limit(100);
    res.json(rows);
  } catch (error) {
    console.error("Inventory movements error:", error);
    res.status(500).json({ error: "Failed to load inventory movements" });
  }
});
app.post("/api/admin/inventory/adjust", requireAdmin, async (req, res) => {
  const parsed = z.object({
    productId: z.number().int().positive(),
    delta: z.number().int().min(-1e4).max(1e4),
    reason: z.string().trim().min(2).max(240)
  }).safeParse(req.body);
  if (!parsed.success || parsed.data.delta === 0) {
    return res.status(400).json({ error: "Invalid stock adjustment" });
  }
  try {
    const updated = await db.transaction(async (trx) => {
      const [prod] = await trx.select().from(products).where(eq5(products.id, parsed.data.productId)).limit(1);
      if (!prod) return null;
      const nextStock = Math.max(0, prod.stock + parsed.data.delta);
      const nextVariants = prod.variants.length > 0 ? prod.variants.map((v, i) => i === 0 ? { ...v, stock: nextStock } : v) : prod.variants;
      const [row] = await trx.update(products).set({ stock: nextStock, isAvailable: nextStock > 0, variants: nextVariants }).where(eq5(products.id, prod.id)).returning();
      await trx.insert(inventoryMovements).values({
        productId: prod.id,
        orderId: null,
        movementType: "manual_adjust",
        delta: nextStock - prod.stock,
        stockBefore: prod.stock,
        stockAfter: nextStock,
        reason: parsed.data.reason,
        actorUserId: req.dbUser?.id ?? null
      });
      return row;
    });
    if (!updated) return res.status(404).json({ error: "Product not found" });
    invalidateCatalogCaches();
    res.json(updated);
  } catch (error) {
    console.error("Inventory adjust error:", error);
    res.status(500).json({ error: "Failed to adjust inventory" });
  }
});
app.get("/api/admin/analytics/profit", requireAdmin, async (req, res) => {
  const rawPeriod = String(req.query.period || "monthly");
  const period = ["daily", "weekly", "monthly", "yearly"].includes(rawPeriod) ? rawPeriod : "monthly";
  try {
    const [allOrders, allSnapshots] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(orderFinancialSnapshots)
    ]);
    const report = computeProfitReport({
      period,
      orders: allOrders,
      snapshots: allSnapshots
    });
    res.json(report);
  } catch (error) {
    console.error("Profit analytics error:", error);
    res.status(500).json({ error: "Failed to compute profit report" });
  }
});
app.get("/api/admin/analytics/products", requireAdmin, async (req, res) => {
  const rawPeriod = String(req.query.period || "monthly");
  const period = ["daily", "weekly", "monthly", "yearly"].includes(rawPeriod) ? rawPeriod : "monthly";
  try {
    const [catalog, allOrders, allSnapshots] = await Promise.all([
      db.select({
        id: products.id,
        nameFa: products.nameFa,
        nameEn: products.nameEn,
        category: products.category,
        stock: products.stock,
        status: products.status
      }).from(products),
      db.select().from(orders),
      db.select().from(orderFinancialSnapshots)
    ]);
    res.json(
      computeProductSalesAnalytics({
        period,
        catalog,
        orders: allOrders,
        snapshots: allSnapshots
      })
    );
  } catch (error) {
    console.error("Product analytics error:", error);
    res.status(500).json({ error: "Failed to compute product sales analytics" });
  }
});
app.get("/api/admin/sms-logs", requireAdmin, async (_req, res) => {
  try {
    const rows = await db.select().from(smsDeliveryLogs).orderBy(desc(smsDeliveryLogs.createdAt)).limit(80);
    res.json({ logs: rows, smsConfigured: isKavenegarConfigured() });
  } catch (error) {
    console.error("SMS logs fetch error:", error);
    res.status(500).json({ error: "Failed to load SMS delivery logs" });
  }
});
app.post("/api/admin/sms-logs/:id/retry", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid SMS log ID" });
  try {
    await db.update(smsDeliveryLogs).set({ status: "pending", nextRetryAt: null }).where(eq5(smsDeliveryLogs.id, id));
    const outcome = await attemptSendSmsLog(id);
    const [updated] = await db.select().from(smsDeliveryLogs).where(eq5(smsDeliveryLogs.id, id)).limit(1);
    res.json({ outcome, log: updated });
  } catch (error) {
    console.error("SMS retry error:", error);
    res.status(500).json({ error: "Failed to retry SMS" });
  }
});
app.get("/api/refill", requireAuth, async (req, res) => {
  try {
    const userId = req.dbUser.id;
    const rows = await db.select({ tracker: refillTrackers, product: products }).from(refillTrackers).innerJoin(products, eq5(refillTrackers.productId, products.id)).where(and3(eq5(refillTrackers.userId, userId), eq5(refillTrackers.isActive, true))).orderBy(desc(refillTrackers.updatedAt));
    const enriched = rows.map(({ tracker, product }) => {
      const estimate = calculateSmartRefill({
        volumeMl: tracker.volumeMl || product.volumeMl || 50,
        firstUsedDate: tracker.firstUsedDate,
        usesPerDay: tracker.usesPerDay,
        doseMlPerUse: Number(tracker.doseMlPerUse) || 1,
        notifyBeforeDays: tracker.notifyBeforeDays
      });
      return {
        ...tracker,
        product: {
          id: product.id,
          nameFa: product.nameFa,
          nameEn: product.nameEn,
          imageUrl: product.imageUrl,
          priceIrr: product.priceIrr,
          stock: product.stock,
          isAvailable: product.isAvailable,
          volumeMl: product.volumeMl
        },
        estimate
      };
    });
    res.json(enriched);
  } catch (error) {
    console.error("Refill list error:", error);
    res.status(500).json({ error: "Failed to load refill trackers" });
  }
});
app.post("/api/refill", requireAuth, async (req, res) => {
  const parsed = z.object({
    productId: z.number().int().positive(),
    volumeMl: z.number().int().min(1).max(5e3).optional(),
    firstUsedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    usesPerDay: z.number().int().min(1).max(10).default(1),
    doseMlPerUse: z.number().min(0.05).max(100).default(1),
    notifyBeforeDays: z.number().int().min(1).max(60).default(7),
    notes: z.string().max(300).optional().default("")
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u0627\u062A\u0645\u0627\u0645 \u0645\u062D\u0635\u0648\u0644 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
  try {
    const userId = req.dbUser.id;
    const [prod] = await db.select().from(products).where(eq5(products.id, parsed.data.productId)).limit(1);
    if (!prod) return res.status(404).json({ error: "Product not found" });
    const vol = parsed.data.volumeMl || prod.volumeMl || 50;
    const [existing] = await db.select().from(refillTrackers).where(and3(eq5(refillTrackers.userId, userId), eq5(refillTrackers.productId, prod.id))).limit(1);
    let row;
    if (existing) {
      [row] = await db.update(refillTrackers).set({
        volumeMl: vol,
        firstUsedDate: parsed.data.firstUsedDate,
        usesPerDay: parsed.data.usesPerDay,
        doseMlPerUse: String(parsed.data.doseMlPerUse),
        notifyBeforeDays: parsed.data.notifyBeforeDays,
        notes: parsed.data.notes,
        isActive: true,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq5(refillTrackers.id, existing.id)).returning();
    } else {
      [row] = await db.insert(refillTrackers).values({
        userId,
        productId: prod.id,
        volumeMl: vol,
        firstUsedDate: parsed.data.firstUsedDate,
        usesPerDay: parsed.data.usesPerDay,
        doseMlPerUse: String(parsed.data.doseMlPerUse),
        notifyBeforeDays: parsed.data.notifyBeforeDays,
        notes: parsed.data.notes,
        isActive: true
      }).returning();
    }
    const estimate = calculateSmartRefill({
      volumeMl: row.volumeMl,
      firstUsedDate: row.firstUsedDate,
      usesPerDay: row.usesPerDay,
      doseMlPerUse: Number(row.doseMlPerUse) || 1,
      notifyBeforeDays: row.notifyBeforeDays
    });
    res.json({ ...row, estimate });
  } catch (error) {
    console.error("Refill save error:", error);
    res.status(500).json({ error: "Failed to save refill tracker" });
  }
});
app.patch("/api/refill/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = z.object({
    volumeMl: z.number().int().min(1).max(5e3).optional(),
    firstUsedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    usesPerDay: z.number().int().min(1).max(10).optional(),
    doseMlPerUse: z.number().min(0.05).max(100).optional(),
    notifyBeforeDays: z.number().int().min(1).max(60).optional(),
    notes: z.string().max(300).optional(),
    isActive: z.boolean().optional()
  }).safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) return res.status(400).json({ error: "Invalid refill update" });
  try {
    const patch = { updatedAt: /* @__PURE__ */ new Date() };
    if (parsed.data.volumeMl !== void 0) patch.volumeMl = parsed.data.volumeMl;
    if (parsed.data.firstUsedDate !== void 0) patch.firstUsedDate = parsed.data.firstUsedDate;
    if (parsed.data.usesPerDay !== void 0) patch.usesPerDay = parsed.data.usesPerDay;
    if (parsed.data.doseMlPerUse !== void 0) patch.doseMlPerUse = String(parsed.data.doseMlPerUse);
    if (parsed.data.notifyBeforeDays !== void 0) patch.notifyBeforeDays = parsed.data.notifyBeforeDays;
    if (parsed.data.notes !== void 0) patch.notes = parsed.data.notes;
    if (parsed.data.isActive !== void 0) patch.isActive = parsed.data.isActive;
    const [updated] = await db.update(refillTrackers).set(patch).where(and3(eq5(refillTrackers.id, id), eq5(refillTrackers.userId, req.dbUser.id))).returning();
    if (!updated) return res.status(404).json({ error: "Refill tracker not found" });
    const estimate = calculateSmartRefill({
      volumeMl: updated.volumeMl,
      firstUsedDate: updated.firstUsedDate,
      usesPerDay: updated.usesPerDay,
      doseMlPerUse: Number(updated.doseMlPerUse) || 1,
      notifyBeforeDays: updated.notifyBeforeDays
    });
    res.json({ ...updated, estimate });
  } catch (error) {
    console.error("Refill update error:", error);
    res.status(500).json({ error: "Failed to update refill tracker" });
  }
});
app.delete("/api/refill/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid refill ID" });
  try {
    await db.delete(refillTrackers).where(and3(eq5(refillTrackers.id, id), eq5(refillTrackers.userId, req.dbUser.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error("Refill delete error:", error);
    res.status(500).json({ error: "Failed to delete refill tracker" });
  }
});
app.post("/api/routines/optimize", requireAuth, async (req, res) => {
  const parsed = z.object({
    currentProductIds: z.array(z.number().int().positive()).max(30).optional().default([]),
    ownedProductIds: z.array(z.number().int().positive()).max(30).optional().default([]),
    satisfaction: z.number().int().min(1).max(5).default(3),
    dryness: z.boolean().default(false),
    oiliness: z.boolean().default(false),
    redness: z.boolean().default(false),
    sensitivity: z.boolean().default(false),
    irritation: z.boolean().default(false),
    severeReaction: z.boolean().default(false),
    weeksOnRoutine: z.number().int().min(0).max(520).default(2),
    notes: z.string().max(600).optional()
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0628\u0647\u06CC\u0646\u0647\u200C\u0633\u0627\u0632\u06CC \u0631\u0648\u062A\u06CC\u0646 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
  try {
    const userId = req.dbUser.id;
    const [[profileRow], catalogRows, userOrders, activeRoutines] = await Promise.all([
      db.select().from(skinProfiles).where(eq5(skinProfiles.userId, userId)).limit(1),
      db.select().from(products),
      db.select({ items: orders.items, paymentStatus: orders.paymentStatus }).from(orders).where(and3(eq5(orders.userId, userId), eq5(orders.paymentStatus, "paid"))),
      db.select({ id: routines.id }).from(routines).where(and3(eq5(routines.userId, userId), eq5(routines.isActive, true))).limit(1)
    ]);
    let routineProdIds = [];
    if (activeRoutines[0]?.id) {
      const steps = await db.select({ productId: routineSteps.productId }).from(routineSteps).where(eq5(routineSteps.routineId, activeRoutines[0].id));
      routineProdIds = steps.map((s) => s.productId);
    }
    const purchasedIds = userOrders.flatMap((o) => (o.items || []).map((it) => it.productId));
    const result = optimizeRoutineDeterministically(
      {
        profile: profileRow || null,
        currentProductIds: parsed.data.currentProductIds.length > 0 ? parsed.data.currentProductIds : routineProdIds,
        ownedProductIds: [.../* @__PURE__ */ new Set([...parsed.data.ownedProductIds, ...purchasedIds])],
        satisfaction: parsed.data.satisfaction,
        dryness: parsed.data.dryness,
        oiliness: parsed.data.oiliness,
        redness: parsed.data.redness,
        sensitivity: parsed.data.sensitivity,
        irritation: parsed.data.irritation,
        severeReaction: parsed.data.severeReaction,
        weeksOnRoutine: parsed.data.weeksOnRoutine,
        notes: parsed.data.notes
      },
      catalogRows
    );
    res.json(result);
  } catch (error) {
    console.error("Routine optimize error:", error);
    res.status(500).json({ error: "Failed to optimize routine" });
  }
});
app.post("/api/products/smart-find", optionalAuth, async (req, res) => {
  const parsed = z.object({
    skinType: z.string().max(40).optional(),
    concerns: z.array(z.string().max(60)).max(20).optional(),
    goals: z.array(z.string().max(60)).max(20).optional(),
    budgetMaxIrr: z.number().min(0).max(5e8).optional(),
    allergies: z.array(z.string().max(80)).max(20).optional(),
    desiredIngredients: z.array(z.string().max(80)).max(20).optional(),
    avoidedIngredients: z.array(z.string().max(80)).max(20).optional(),
    preferredCategories: z.array(z.string().max(60)).max(15).optional(),
    currentProductIds: z.array(z.number().int().positive()).max(30).optional(),
    isPregnant: z.boolean().optional(),
    isBreastfeeding: z.boolean().optional(),
    sensitivityLevel: z.string().max(30).optional(),
    limit: z.number().int().min(1).max(20).optional()
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0641\u06CC\u0644\u062A\u0631 \u0645\u062D\u0635\u0648\u0644\u200C\u06CC\u0627\u0628 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
  try {
    const catalogRows = await db.select().from(products);
    const result = findSmartProducts(parsed.data, catalogRows);
    res.json(result);
  } catch (error) {
    console.error("Smart product finder error:", error);
    res.status(500).json({ error: "Failed to find matching products" });
  }
});
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found" });
});
async function runMaintenanceCleanup() {
  try {
    const now = /* @__PURE__ */ new Date();
    for (const map of [aiRateWindow, paymentRateWindow, otpRateWindow, adminLoginRateWindow]) {
      for (const [k, v] of map.entries()) {
        if (v.resetAt < Date.now()) map.delete(k);
      }
    }
    await db.delete(assessments).where(lt(assessments.expiresAt, now));
    await db.delete(otpCodes).where(lt(otpCodes.expiresAt, new Date(now.getTime() - 24 * 60 * 6e4)));
    await retryDueSmsLogs(20);
  } catch (err) {
    console.warn("Scheduled maintenance cleanup notice:", err instanceof Error ? err.message : err);
  }
}
async function startServer() {
  const PORT = 3e3;
  const httpServer = http.createServer(app);
  if (process.env.NODE_ENV !== "production") {
    const hmrDisabled = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : { server: httpServer }
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path2.resolve(APP_ROOT, "dist");
    const staticGzipCache = /* @__PURE__ */ new Map();
    const compressibleMimeMap = {
      ".js": "application/javascript; charset=utf-8",
      ".mjs": "application/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".html": "text/html; charset=utf-8",
      ".svg": "image/svg+xml; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".webmanifest": "application/manifest+json; charset=utf-8"
    };
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      const urlPath = req.path;
      const ext = path2.extname(urlPath).toLowerCase();
      const contentType = compressibleMimeMap[ext];
      if (!contentType) return next();
      const accept = String(req.headers["accept-encoding"] || "").toLowerCase();
      const useBr = accept.includes("br");
      const useGzip = accept.includes("gzip");
      if (!useBr && !useGzip) return next();
      const safeRel = urlPath.replace(/^\/+/, "");
      const absPath = path2.resolve(distPath, safeRel);
      if (!absPath.startsWith(distPath + path2.sep) || !fs3.existsSync(absPath)) {
        return next();
      }
      try {
        const stat = fs3.statSync(absPath);
        if (!stat.isFile() || stat.size < 512 || stat.size > 4 * 1024 * 1024) return next();
        let entry = staticGzipCache.get(absPath);
        if (!entry || entry.mtimeMs !== stat.mtimeMs) {
          const raw = fs3.readFileSync(absPath);
          entry = {
            br: zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }),
            gzip: zlib.gzipSync(raw, { level: 6 }),
            contentType,
            mtimeMs: stat.mtimeMs
          };
          if (staticGzipCache.size >= 150) {
            const oldestKey = staticGzipCache.keys().next().value;
            if (oldestKey !== void 0) staticGzipCache.delete(oldestKey);
          }
          staticGzipCache.set(absPath, entry);
        }
        const isImmutable = urlPath.startsWith("/assets/");
        const isManifestOrSw = urlPath === "/sw.js" || urlPath === "/manifest.webmanifest" || urlPath === "/index.html";
        res.setHeader("Content-Type", entry.contentType);
        res.setHeader(
          "Cache-Control",
          isImmutable ? "public, max-age=31536000, immutable" : isManifestOrSw ? "no-cache, must-revalidate" : "public, max-age=300, stale-while-revalidate=600"
        );
        res.vary("Accept-Encoding");
        res.setHeader("Content-Encoding", useBr ? "br" : "gzip");
        return res.send(useBr ? entry.br : entry.gzip);
      } catch {
        return next();
      }
    });
    app.use(
      "/assets",
      express.static(path2.join(distPath, "assets"), {
        maxAge: "365d",
        immutable: true,
        fallthrough: true
      })
    );
    app.use(
      "/src/assets",
      express.static(path2.join(distPath, "src", "assets"), {
        maxAge: "365d",
        immutable: true,
        fallthrough: true
      })
    );
    app.use(
      "/static-data",
      express.static(path2.join(distPath, "static-data"), {
        maxAge: "5m",
        fallthrough: true
      })
    );
    app.use(
      express.static(distPath, {
        maxAge: "1d",
        setHeaders: (res, filePath) => {
          const base = path2.basename(filePath);
          if (base === "index.html" || base === "sw.js" || base === "manifest.webmanifest") {
            res.setHeader("Cache-Control", "no-cache, must-revalidate");
          }
        }
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache, must-revalidate");
      res.sendFile(path2.join(distPath, "index.html"));
    });
  }
  const maintenanceTimer = setInterval(() => {
    void runMaintenanceCleanup();
  }, 30 * 6e4);
  maintenanceTimer.unref?.();
  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; shutting down Cafe Beauty server gracefully...`);
    clearInterval(maintenanceTimer);
    httpServer.close(() => {
      createPool().end().catch(() => {
      }).finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 8e3).unref?.();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Cafe Beauty server listening on http://0.0.0.0:${PORT}`);
    void ensureDatabaseSeeded().then(() => runMaintenanceCleanup()).catch((err) => console.warn("Initial warmup notice:", err instanceof Error ? err.message : err));
  });
}
var isServerlessRuntime = process.env.VERCEL === "1" || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME) || process.env.SERVERLESS_IMPORT === "true";
if (!isServerlessRuntime) {
  void startServer();
}
export {
  app,
  ensureDatabaseSeeded,
  startServer
};
