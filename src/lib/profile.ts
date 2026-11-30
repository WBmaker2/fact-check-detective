export interface AppProfile {
  uid: string;
  role: 'student' | 'teacher' | 'admin';
  classroomId: string | null;
  classroomName?: string | null;
  label: string;
  email?: string;
  displayName?: string;
  active?: boolean;
}

export type LoadState = 'idle' | 'loading' | 'ready' | 'error';

export function profileFromData(uid: string, data: Record<string, unknown>): AppProfile {
  return {
    uid,
    role: data.role === 'teacher' || data.role === 'admin' ? data.role : 'student',
    classroomId: typeof data.classroomId === 'string' ? data.classroomId : null,
    classroomName: typeof data.classroomName === 'string' ? data.classroomName : null,
    label:
      typeof data.label === 'string'
        ? data.label
        : typeof data.displayName === 'string'
          ? data.displayName
          : '수사관',
    email: typeof data.email === 'string' ? data.email : undefined,
    displayName: typeof data.displayName === 'string' ? data.displayName : undefined,
    active: data.active !== false,
  };
}

export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === 'object' && value !== null) {
    if ('toDate' in value && typeof (value as { toDate?: unknown }).toDate === 'function') {
      return (value as { toDate: () => Date }).toDate();
    }
    if ('seconds' in value && typeof (value as { seconds?: unknown }).seconds === 'number') {
      return new Date((value as { seconds: number }).seconds * 1000);
    }
  }
  return null;
}

export function dateLabel(value: unknown): string {
  const date = toDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function timeLabel(value: unknown): string {
  const date = toDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
