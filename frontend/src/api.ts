export type Role = 'manager' | 'collaborator';
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}
export interface Sector {
  id: string;
  name: string;
}
export interface Routine {
  id: string;
  title: string;
  instruction: string;
  sectorId: string;
  assigneeId: string;
  time: string;
  startDate: string;
  weekdays: number[];
  weekdayAssignees: Partial<Record<number, string | string[]>>;
  active: boolean;
}
export type Status = 'pending' | 'blocked' | 'done';
export interface WorkHours {
  start: string;
  end: string;
}
export interface Occurrence {
  id: string;
  routineId: string;
  date: string;
  title: string;
  instruction: string;
  sectorId: string;
  sectorName: string;
  assigneeId: string;
  assigneeName: string;
  assigneeIds: string[];
  time: string;
  status: Status;
  version: number;
  reason: string | null;
}
export interface Change {
  fromStatus: Status;
  toStatus: Status;
  authorName: string;
  createdAt: string;
  reason: string | null;
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  method = 'GET',
  data?: unknown,
): Promise<T> {
  const response = await fetch('/api/' + path, {
    method,
    credentials: 'same-origin',
    headers: data ? { 'Content-Type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.text();
  let json;
  try {
    json = result ? JSON.parse(result) : null;
  } catch {
    throw new Error('A API está indisponível. Tente novamente.');
  }
  if (!response.ok) {
    if (
      response.status === 401 &&
      path !== 'auth/login' &&
      path !== 'auth/session' &&
      path !== 'auth/password'
    )
      window.dispatchEvent(new Event('expired'));
    throw new ApiError(
      response.status,
      json?.error || 'Falha ao acessar a agenda.',
    );
  }
  return json;
}
export function message(err: unknown) {
  return err instanceof Error
    ? err.message
    : 'Não foi possível concluir a operação.';
}
export const labels: Record<Status, string> = {
  pending: 'Pendente',
  blocked: 'Com impedimento',
  done: 'Concluída',
};
