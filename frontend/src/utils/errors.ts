import axios from 'axios';

// A readable message from an API error. NestJS validation errors send
// `message` as an array of strings; other errors as one string.
export function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return 'Cannot reach the server. Check your connection and that the API is running.';
    }

    const message: unknown = (error.response.data as { message?: unknown })
      ?.message;

    if (Array.isArray(message)) return message.join(', ');
    if (typeof message === 'string' && message.trim()) return message;
  }

  return fallback;
}
