/** Errors carry a code and its values. The interface turns them into a sentence in the language of the user. */
export type ErrorInfo = { code: string; params?: Record<string, string | number> };

export class AppError extends Error {
  readonly info: ErrorInfo;
  constructor(code: string, params?: ErrorInfo['params']) { super(params ? `${code} ${JSON.stringify(params)}` : code); this.info = params ? { code, params } : { code }; }
}
/** Something the user can put right. */
export class UserError extends AppError {}
export const errorInfo = (e: unknown): ErrorInfo => (e instanceof AppError ? e.info : { code: 'internal', params: { detail: (e as Error).message } });
