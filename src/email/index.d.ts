/**
 * Types for the shared email-capture Worker module (src/email/index.js).
 * The implementation stays plain JavaScript so Worker bundling is unchanged.
 */
export declare const PROJECTS: string[];

export declare const LEAD_MAGNETS: Record<string, unknown>;

export declare const SECURITY_HEADERS: Record<string, string>;

export declare function escapeHtml(value: unknown): string;

export declare function normalizeEmail(raw: unknown): string | null;

declare const emailCapture: {
  fetch(request: Request, env: unknown): Promise<Response>;
};

export default emailCapture;
