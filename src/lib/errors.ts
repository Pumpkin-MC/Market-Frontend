interface ErrorLike {
  name?: unknown;
  message?: unknown;
  response?: {
    status?: number;
    data?: { error?: unknown } | null;
  } | null;
}

function asErrorLike(err: unknown): ErrorLike {
  return typeof err === 'object' && err !== null ? err : {};
}

/** The `error` field of an API error response body, if any. */
export function apiErrorDetail(err: unknown): string | undefined {
  const detail = asErrorLike(err).response?.data?.error;
  return typeof detail === 'string' ? detail : undefined;
}

/** The `name` of a thrown error (e.g. DOMException names from WebAuthn). */
export function errorName(err: unknown): string | undefined {
  const name = asErrorLike(err).name;
  return typeof name === 'string' ? name : undefined;
}

export function errorMessage(err: unknown): string | undefined {
  const message = asErrorLike(err).message;
  return typeof message === 'string' ? message : undefined;
}

/** HTTP status of a failed API request, if the error carries a response. */
export function apiErrorStatus(err: unknown): number | undefined {
  return asErrorLike(err).response?.status;
}
