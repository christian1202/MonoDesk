import { ApiError, fieldErrors } from "../../../lib/api";

export interface FormFeedback {
  tone: "error" | "success";
  message: string;
}

/** First server field error when present, otherwise the safe API message or a fallback. */
export function formErrorMessage(error: unknown, fallback: string): string {
  const fields = error instanceof ApiError ? fieldErrors(error) : {};
  return Object.values(fields)[0] ?? (error instanceof ApiError ? error.message : fallback);
}
