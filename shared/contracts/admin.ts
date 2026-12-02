export type TeacherAllowlistSource = 'factcheck' | 'legacy';

export interface AdminTeacherEntry {
  email: string;
  active: boolean;
  note: string;
  sources: TeacherAllowlistSource[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AdminTeacherListResponse {
  teachers: AdminTeacherEntry[];
  masterEmails: string[];
  adminEmails: string[];
}

export interface AdminTeacherCreateRequest {
  email: string;
  note?: string;
  active?: boolean;
}

export interface AdminTeacherCreateResponse {
  teacher: AdminTeacherEntry;
  created: boolean;
}

export interface AdminTeacherUpdateRequest {
  email: string;
  nextEmail?: string;
  note?: string;
  active?: boolean;
}

export interface AdminTeacherUpdateResponse {
  teacher: AdminTeacherEntry;
}

export interface AdminTeacherDeleteRequest {
  email: string;
}

export interface AdminTeacherDeleteResponse {
  deleted: boolean;
  sources: TeacherAllowlistSource[];
}
