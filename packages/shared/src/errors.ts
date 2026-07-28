export interface ApiErrorBody {
  status: number;
  code: string;
  title: string;
  detail?: string;
  traceId: string;
}

/** A stable, serializable error for business and request failures. */
export class DomainError extends Error {
  public readonly code: string;
  public readonly title: string;
  public readonly status: number;

  public constructor(input: {
    code: string;
    title: string;
    detail?: string;
    status?: number;
  }) {
    super(input.detail ?? input.title);
    this.name = 'DomainError';
    this.code = input.code;
    this.title = input.title;
    this.status = input.status ?? 409;
  }
}
