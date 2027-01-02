/** An account the current user belongs to, from `GET /team/memberships`. */
export interface TeamMembership {
    owner_id: number;
    owner_username: string;
    display_name: string;
    role: string;
    permissions: string[];
    plugin_ids: number[] | null;
}

/** A pending team invitation for the current user, from `GET /team/invitations`. */
export interface IncomingTeamInvite {
    id: number;
    owner_id: number;
    owner_username: string;
    display_name: string;
    invited_by: string | null;
    role: string;
    plugin_ids: number[] | null;
    created_at: string;
}

/** A pending studio ownership transfer to the current user, from `GET /team/transfers`. */
export interface IncomingStudioTransfer {
    id: number;
    owner_id: number;
    owner_username: string;
    display_name: string;
    plugin_count: number;
    keep_access: boolean;
    created_at: string;
}

/** A pending plugin transfer to the current user, from `GET /user/transfers/incoming`. */
export interface IncomingPluginTransfer {
    id: number;
    plugin_id: number;
    plugin_name: string;
    plugin_category: string | null;
    preview_url: string | null;
    sender_id: number;
    sender_name: string;
    status: string;
    created_at: string | null;
}
