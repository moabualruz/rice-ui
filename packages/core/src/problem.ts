export type ApiProblem = {
  type: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  correlationId?: string;
};

export function normalizeProblem(value: unknown): ApiProblem | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const body = value as Record<string, unknown>;
  if (typeof body.type !== 'string' || body.type.length === 0) return undefined;
  const problem: ApiProblem = { type: body.type };
  if (typeof body.title === 'string') problem.title = body.title;
  if (typeof body.status === 'number' && Number.isInteger(body.status)) problem.status = body.status;
  if (typeof body.detail === 'string') problem.detail = body.detail;
  if (typeof body.instance === 'string') problem.instance = body.instance;
  if (typeof body.code === 'string') problem.code = body.code;
  const correlationId = typeof body.correlationId === 'string' ? body.correlationId : typeof body.correlation_id === 'string' ? body.correlation_id : undefined;
  if (correlationId) problem.correlationId = correlationId;
  return problem;
}
