export interface ErrorLike {
  code?: string | number;
  message?: string;
  name?: string;
  stack?: string;
  logs?: string[];
  error?: { code?: string | number; message?: string };
  constructor?: { name?: string };
}

export function asErrorLike(error: unknown): ErrorLike {
  if (!error || typeof error !== "object") {
    return { message: error == null ? undefined : String(error) };
  }
  return error as ErrorLike;
}

export function errorMessage(error: unknown, fallback = "Unknown error"): string {
  return asErrorLike(error).message || (error instanceof Error ? error.message : String(error)) || fallback;
}
