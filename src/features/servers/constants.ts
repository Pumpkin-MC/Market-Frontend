import type { ParseKeys } from 'i18next';
import type { LucideIcon } from 'lucide-react';
import {
  Award,
  Bed,
  Blocks,
  BookOpen,
  Boxes,
  CalendarHeart,
  Castle,
  Cloud,
  Coins,
  Compass,
  Cpu,
  Crown,
  Flame,
  Footprints,
  Gamepad2,
  Globe2,
  Heart,
  HeartHandshake,
  Lock,
  Mic,
  Mountain,
  Palette,
  Pickaxe,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Tent,
  Theater,
  Trophy,
  Users,
} from 'lucide-react';

export type ServerTagCategory = 'core' | 'gamemode' | 'gameplay' | 'community';

export interface ServerTagDefinition {
  value: string;
  labelKey: Extract<ParseKeys, `serversUi.tag_${string}`>;
  category: ServerTagCategory;
  descriptionKey: Extract<ParseKeys, `serversUi.tagHint_${string}`>;
  icon: LucideIcon;
  featured?: boolean;
}

export const MAX_SERVER_TAGS = 8;

export const SERVER_TAG_CATEGORIES: {
  id: ServerTagCategory;
  labelKey: Extract<ParseKeys, `serversUi.tag_${string}`>;
}[] = [
  { id: 'core', labelKey: 'serversUi.tag_core' },
  { id: 'gamemode', labelKey: 'serversUi.tag_gamemode' },
  { id: 'gameplay', labelKey: 'serversUi.tag_gameplay' },
  { id: 'community', labelKey: 'serversUi.tag_community' },
];

export const SERVER_TAGS: ServerTagDefinition[] = [
  // Core Modes (8)
  {
    value: 'vanilla',
    labelKey: 'serversUi.tag_vanilla',
    category: 'core',
    descriptionKey: 'serversUi.tagHint_vanilla',
    icon: Blocks,
    featured: true,
  },
  {
    value: 'semi-vanilla',
    labelKey: 'serversUi.tag_semi_vanilla',
    category: 'core',
    descriptionKey: 'serversUi.tagHint_semi_vanilla',
    icon: Pickaxe,
    featured: true,
  },
  {
    value: 'survival',
    labelKey: 'serversUi.tag_survival',
    category: 'core',
    descriptionKey: 'serversUi.tagHint_survival',
    icon: Compass,
    featured: true,
  },
  {
    value: 'smp',
    labelKey: 'serversUi.tag_smp',
    category: 'core',
    descriptionKey: 'serversUi.tagHint_smp',
    icon: Tent,
    featured: true,
  },
  {
    value: 'hardcore',
    labelKey: 'serversUi.tag_hardcore',
    category: 'core',
    descriptionKey: 'serversUi.tagHint_hardcore',
    icon: Skull,
  },
  {
    value: 'creative',
    labelKey: 'serversUi.tag_creative',
    category: 'core',
    descriptionKey: 'serversUi.tagHint_creative',
    icon: Palette,
  },
  {
    value: 'adventure',
    labelKey: 'serversUi.tag_adventure',
    category: 'core',
    descriptionKey: 'serversUi.tagHint_adventure',
    icon: Mountain,
  },
  {
    value: 'anarchy',
    labelKey: 'serversUi.tag_anarchy',
    category: 'core',
    descriptionKey: 'serversUi.tagHint_anarchy',
    icon: Flame,
  },

  // Gamemodes (12)
  {
    value: 'skyblock',
    labelKey: 'serversUi.tag_skyblock',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_skyblock',
    icon: Cloud,
    featured: true,
  },
  {
    value: 'oneblock',
    labelKey: 'serversUi.tag_oneblock',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_oneblock',
    icon: Boxes,
  },
  {
    value: 'factions',
    labelKey: 'serversUi.tag_factions',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_factions',
    icon: Castle,
  },
  {
    value: 'towny',
    labelKey: 'serversUi.tag_towny',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_towny',
    icon: Crown,
  },
  {
    value: 'prison',
    labelKey: 'serversUi.tag_prison',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_prison',
    icon: Award,
  },
  {
    value: 'minigames',
    labelKey: 'serversUi.tag_minigames',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_minigames',
    icon: Gamepad2,
    featured: true,
  },
  {
    value: 'bedwars',
    labelKey: 'serversUi.tag_bedwars',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_bedwars',
    icon: Bed,
  },
  {
    value: 'skywars',
    labelKey: 'serversUi.tag_skywars',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_skywars',
    icon: Trophy,
  },
  {
    value: 'parkour',
    labelKey: 'serversUi.tag_parkour',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_parkour',
    icon: Footprints,
  },
  {
    value: 'lifesteal',
    labelKey: 'serversUi.tag_lifesteal',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_lifesteal',
    icon: Heart,
    featured: true,
  },
  {
    value: 'boxpvp',
    labelKey: 'serversUi.tag_boxpvp',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_boxpvp',
    icon: Shield,
  },
  {
    value: 'uhc',
    labelKey: 'serversUi.tag_uhc',
    category: 'gamemode',
    descriptionKey: 'serversUi.tagHint_uhc',
    icon: Swords,
  },

  // Gameplay & RPG (7)
  {
    value: 'pvp',
    labelKey: 'serversUi.tag_pvp',
    category: 'gameplay',
    descriptionKey: 'serversUi.tagHint_pvp',
    icon: Swords,
    featured: true,
  },
  {
    value: 'pve',
    labelKey: 'serversUi.tag_pve',
    category: 'gameplay',
    descriptionKey: 'serversUi.tagHint_pve',
    icon: Users,
  },
  {
    value: 'rpg',
    labelKey: 'serversUi.tag_rpg',
    category: 'gameplay',
    descriptionKey: 'serversUi.tagHint_rpg',
    icon: Sparkles,
    featured: true,
  },
  {
    value: 'economy',
    labelKey: 'serversUi.tag_economy',
    category: 'gameplay',
    descriptionKey: 'serversUi.tagHint_economy',
    icon: Coins,
    featured: true,
  },
  {
    value: 'quests',
    labelKey: 'serversUi.tag_quests',
    category: 'gameplay',
    descriptionKey: 'serversUi.tagHint_quests',
    icon: BookOpen,
  },
  {
    value: 'earth',
    labelKey: 'serversUi.tag_earth',
    category: 'gameplay',
    descriptionKey: 'serversUi.tagHint_earth',
    icon: Globe2,
  },
  {
    value: 'roleplay',
    labelKey: 'serversUi.tag_roleplay',
    category: 'gameplay',
    descriptionKey: 'serversUi.tagHint_roleplay',
    icon: Theater,
  },

  // Community & Tech (5)
  {
    value: 'whitelist',
    labelKey: 'serversUi.tag_whitelist',
    category: 'community',
    descriptionKey: 'serversUi.tagHint_whitelist',
    icon: Lock,
  },
  {
    value: 'family-friendly',
    labelKey: 'serversUi.tag_family_friendly',
    category: 'community',
    descriptionKey: 'serversUi.tagHint_family_friendly',
    icon: HeartHandshake,
  },
  {
    value: 'events',
    labelKey: 'serversUi.tag_events',
    category: 'community',
    descriptionKey: 'serversUi.tagHint_events',
    icon: CalendarHeart,
  },
  {
    value: 'voice-chat',
    labelKey: 'serversUi.tag_voice_chat',
    category: 'community',
    descriptionKey: 'serversUi.tagHint_voice_chat',
    icon: Mic,
    featured: true,
  },
  {
    value: 'wasm-plugins',
    labelKey: 'serversUi.tag_wasm_plugins',
    category: 'community',
    descriptionKey: 'serversUi.tagHint_wasm_plugins',
    icon: Cpu,
    featured: true,
  },
];

export const SERVER_TAG_MAP: Record<string, ServerTagDefinition> = Object.fromEntries(
  SERVER_TAGS.map((t) => [t.value, t])
);

export interface PublicDirectoryStats {
  totalServers: number;
  onlineServers: number;
  onlinePlayers: number;
}

export interface PublicServerCard {
  publicId: string;
  slug: string;
  name: string;
  tagline: string;
  iconUrl: string | null;
  javaAddress: string;
  bedrockAddress: string | null;
  tags: string[];
  isOnline: boolean;
  onlinePlayers: number;
  maxPlayers: number;
  serverType: string;
  serverVersion: string | null;
  minecraftVersion: string | null;
  country: string | null;
  countryName: string | null;
  ownerUsername: string;
  upvotesCount: number;
  hasUpvoted: boolean;
  publishedAt: string | null;
  lastPing: string | null;
}

export interface PublicServersListResponse {
  stats: PublicDirectoryStats;
  tagCounts?: Record<string, number>;
  servers: PublicServerCard[];
  total: number;
  page: number;
  limit: number;
}

export interface PublicPlayerHistoryPoint {
  timestamp: string;
  onlinePlayers: number;
  maxPlayers: number;
}

export interface PublicMarketPluginEntry {
  publicId: string;
  pluginId: number;
  name: string;
  version: string | null;
  language: string | null;
  category: string | null;
  previewUrl: string | null;
}

export interface PublicServerDetailResponse {
  server: PublicServerCard;
  description: string;
  websiteUrl: string | null;
  discordUrl: string | null;
  ownerAvatarUrl: string | null;
  peakPlayers24h: number;
  samples: PublicPlayerHistoryPoint[];
  marketPlugins: PublicMarketPluginEntry[];
}

export interface OwnerServerListingResponse {
  serverId: number;
  publicId: string | null;
  slug: string;
  isListed: boolean;
  javaAddress: string;
  bedrockAddress: string | null;
  tagline: string;
  description: string;
  iconUrl: string | null;
  tags: string[];
  websiteUrl: string | null;
  discordUrl: string | null;
  moderationStatus: 'active' | 'hidden' | 'banned' | string;
  moderationReason: string | null;
  upvotesCount: number;
  isOnline: boolean;
  hasTelemetry: boolean;
  publishedAt: string | null;
}
