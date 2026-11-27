/** An error the HTTP layer turns into `{ error: code, message }` with `status`. */
export class StreamError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
