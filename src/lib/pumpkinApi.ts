export const CURRENT_PUMPKIN_VERSION = '0.3';
export const REQUIRED_PUMPKIN_API_VERSION = '0.2';

/**
 * Parse a semver-like string ("0.2", "v0.2.0", "0.2.0-rc1") into [major, minor, patch].
 */
export function parseSemverTuple(raw?: string | null): [number, number, number] | null {
    if (!raw) return null;
    const trimmed = raw.trim().replace(/^[vV]/, '');
    if (!trimmed) return null;
    const core = trimmed.split(/[-+]/)[0]?.trim();
    if (!core) return null;
    const parts = core.split('.');
    if (parts.length < 1 || parts.length > 3) return null;
    const nums = parts.map(p => Number(p));
    if (nums.some(n => !Number.isInteger(n) || n < 0)) return null;
    return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}

/**
 * Returns true when a plugin's detected API version is missing, unparseable,
 * or older than the currently required Pumpkin API version.
 */
export function isOutdatedPumpkinApi(
    apiVersion?: string | null,
    required: string = REQUIRED_PUMPKIN_API_VERSION,
): boolean {
    const req = parseSemverTuple(required);
    if (!req) return false;
    const cur = parseSemverTuple(apiVersion);
    if (!cur) return true;
    for (let i = 0; i < 3; i++) {
        if (cur[i] !== req[i]) return cur[i] < req[i];
    }
    return false;
}
