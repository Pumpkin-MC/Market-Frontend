import type { PluginLicenseType, PluginStatus } from '../../types/plugin';

/** Raw WASM inspection metadata stored on a plugin (`wasm_capabilities`). */
export interface StaffWasmCapabilities {
    metadata_status?: 'extracted' | 'failed' | 'unavailable' | 'pending' | 'not_applicable';
    metadata_extracted?: boolean;
    metadata_scan_failed?: boolean;
    metadata_scan_version?: number;
    is_component?: boolean;
    sha256?: string | null;
    permissions?: string[] | null;
    dependencies?: string[];
    capabilities?: string[];
}

/**
 * Plugin row from `GET /admin/plugins`. Analytics' `recently_updated_plugins`
 * returns a subset of these fields (plus `latest_release_*`), so inspection
 * fields are optional.
 */
export interface StaffPlugin {
    id: number;
    public_id: string;
    name: string;
    version?: string | null;
    api_version?: string | null;
    file_size?: number;
    has_binary?: boolean;
    sha256?: string | null;
    wasm_capabilities?: StaffWasmCapabilities | null;
    has_icon?: boolean;
    preview_url?: string | null;
    has_description?: boolean;
    screenshots_count?: number;
    commands_count?: number;
    versions_count?: number;
    open_reports_count?: number;
    downloads?: number;
    type: PluginLicenseType;
    price_cents?: number | null;
    category?: string | null;
    source_link?: string | null;
    status?: PluginStatus | null;
    rejection_reason?: string | null;
    claimed_by_id?: number | null;
    claimed_by_name?: string | null;
    claimed_at?: string | null;
    dev_id?: number;
    dev_name?: string;
    dev_verified?: boolean;
    dev_payouts_ready?: boolean;
    dev_secure_auth?: boolean;
    created_at: string;
    updated_at: string;
    deleted_at?: string | null;
    latest_release_version?: string | null;
    latest_release_notes?: string | null;
    latest_release_track?: string | null;
    latest_release_at?: string | null;
}

/** User row from `GET /admin/users`. */
export interface StaffUser {
    id: number;
    username: string;
    email?: string | null;
    role: string;
    payouts_ready?: boolean;
    is_developer: boolean;
    is_verified: boolean;
    plugin_count: number;
    totp_enabled: boolean;
    has_passkey: boolean;
    created_at: string;
    deleted_at?: string | null;
    avatar_url?: string;
}

/** Server listing from `GET /admin/servers`. */
export interface StaffServerListing {
    serverId: number;
    publicId: string;
    slug: string;
    name: string;
    tagline: string;
    iconUrl?: string | null;
    javaAddress: string;
    bedrockAddress?: string | null;
    tags: string[];
    websiteUrl?: string | null;
    discordUrl?: string | null;
    isListed: boolean;
    moderationStatus: string;
    moderationReason?: string | null;
    moderatedAt?: string | null;
    ownerId: number;
    ownerUsername: string;
    isOnline: boolean;
    onlinePlayers: number;
    maxPlayers: number;
    upvotesCount: number;
    updatedAt: string;
}

/** Content report from `GET /admin/reports`. */
export interface StaffReport {
    id: number;
    target_type: string;
    plugin_id: number;
    review_id?: number | null;
    reason: string;
    status: string;
    resolution_note?: string | null;
    created_at: string;
    resolved_at?: string | null;
    reporter_username: string;
    plugin_name: string;
    plugin_public_id: string;
    plugin_status: PluginStatus;
    review_comment?: string | null;
    review_rating?: number | null;
    review_deleted: boolean;
    review_author_username?: string | null;
    resolved_by_username?: string | null;
}

/** Moderation audit entry from `GET /admin/logs`. */
export interface StaffLog {
    id: number;
    moderator_name: string;
    target_type: string;
    target_id: number;
    action: string;
    reason?: string | null;
    created_at: string;
}

export interface StaffAnalyticsTimelinePoint {
    date?: string;
    month?: string;
    label: string;
    plugins_uploaded: number;
    plugin_updates: number;
    new_users: number;
    downloads: number;
}

/** Response of `GET /admin/analytics`. */
export interface StaffAnalytics {
    plugins?: {
        total_active: number;
        total_published: number;
        total_under_review: number;
        total_drafts: number;
        total_rejected: number;
        uploaded_7d: number;
        uploaded_30d: number;
        uploaded_365d: number;
        updated_7d: number;
        updated_30d: number;
        updated_365d: number;
        releases_total: number;
        releases_7d: number;
        releases_30d: number;
        releases_365d: number;
        free_count: number;
        paid_count: number;
        adwall_count: number;
    };
    users?: {
        total_active: number;
        total_deleted: number;
        new_7d: number;
        new_30d: number;
        new_365d: number;
        developers_count: number;
        verified_devs_count: number;
        payouts_ready_devs_count: number;
        mfa_enabled_count: number;
        admins_count: number;
        moderators_count: number;
        reviewers_count: number;
    };
    activity?: {
        total_downloads: number;
        total_views: number;
        downloads_7d: number;
        downloads_30d: number;
        downloads_365d: number;
        total_reviews: number;
        reviews_30d: number;
        avg_rating: number;
        total_purchases: number;
        revenue_cents_total: number;
        revenue_cents_30d: number;
    };
    timeline?: {
        daily_30d?: StaffAnalyticsTimelinePoint[];
        monthly_12m?: StaffAnalyticsTimelinePoint[];
    };
    categories?: { category: string; count: number; downloads: number }[];
    recently_updated_plugins?: StaffPlugin[];
}

export type StaffSelectedItem =
    | { type: 'user'; data: StaffUser }
    | { type: 'plugin'; data: StaffPlugin }
    | { type: 'server'; data: StaffServerListing }
    | { type: 'report'; data: StaffReport }
    | { type: 'log'; data: StaffLog };
