/** Circle transport errors. Provider payloads stay internal. */

export class CircleError extends Error {
  status: number;
  code: string;
  retryable: boolean;
  requestId?: string;
  providerCode?: number;
  body?: unknown;

  constructor(
    message: string,
    opts: {
      status?: number;
      code?: string;
      retryable?: boolean;
      requestId?: string;
      providerCode?: number;
      body?: unknown;
    } = {},
  ) {
    super(message);
    this.name = "CircleError";
    this.status = opts.status ?? 0;
    this.code = opts.code ?? "circle_error";
    this.retryable = opts.retryable ?? false;
    this.requestId = opts.requestId;
    this.providerCode = opts.providerCode;
    this.body = opts.body;
  }
}

export class CircleNotConfiguredError extends CircleError {
  constructor(message = "Circle is not configured on this deployment") {
    super(message, { status: 503, code: "circle_not_configured" });
    this.name = "CircleNotConfiguredError";
  }
}

export class CircleValidationError extends CircleError {
  constructor(message: string) {
    super(message, { status: 400, code: "circle_invalid_request" });
    this.name = "CircleValidationError";
  }
}

/**
 * Only request-level failures are definitive. A timeout or a 5xx leaves the
 * outcome unknown and must never be treated as "nothing happened" by a caller
 * that writes money.
 */
export function isDefinitiveCircleRejection(error: unknown): boolean {
  return error instanceof CircleError && [400, 401, 403, 404, 409, 422].includes(error.status);
}
