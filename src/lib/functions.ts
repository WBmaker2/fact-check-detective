import { httpsCallable } from 'firebase/functions';
import { ensureAppCheckToken, functions } from './firebase';
import { toAppError } from './errors';
import type {
  CaseCloneRequest,
  CaseCloneResponse,
  DeleteSessionRequest,
  DeleteSessionResponse,
  CaseGenerateRequest,
  CaseGenerateResponse,
  CaseHintRequest,
  CaseHintResponse,
  CasePublishRequest,
  CasePublishResponse,
  CaseQualityRequest,
  CaseQualityResponse,
  CaseReviewGetRequest,
  CaseReviewGetResponse,
  CaseUpdateRequest,
  CaseUpdateResponse,
  CaseSaveFlagsRequest,
  CaseSaveFlagsResponse,
  CaseStartRequest,
  CaseStartResponse,
  CaseSubmitRequest,
  CaseSubmitResponse,
  GeminiKeyCheckRequest,
  GeminiKeyCheckResponse,
  ClassroomCreateRequest,
  ClassroomCreateResponse,
  ClassroomUpdateRequest,
  ClassroomUpdateResponse,
  ClientErrorReportRequest,
  ClientErrorReportResponse,
  DeleteClassroomRequest,
  DeleteClassroomResponse,
  IssueRejoinCodeResponse,
  JoinClassRequest,
  JoinClassResponse,
  RejoinWithCodeRequest,
  RejoinWithCodeResponse,
  TeacherSignInResponse,
  UsageSummaryResponse,
} from '../../shared/contracts/case';
import type {
  AdminTeacherCreateRequest,
  AdminTeacherCreateResponse,
  AdminTeacherDeleteRequest,
  AdminTeacherDeleteResponse,
  AdminTeacherListResponse,
  AdminTeacherUpdateRequest,
  AdminTeacherUpdateResponse,
} from '../../shared/contracts/admin';

async function call<Request, Response>(name: string, data: Request, timeout: number): Promise<Response> {
  await ensureAppCheckToken();
  try {
    const fn = httpsCallable<Request, Response>(functions, name, { timeout });
    const result = await fn(data);
    return result.data;
  } catch (error) {
    throw toAppError(error);
  }
}

export const api = {
  joinClass: (data: JoinClassRequest) => call<JoinClassRequest, JoinClassResponse>('fcdJoinClass', data, 20_000),
  issueRejoinCode: () =>
    call<Record<string, never>, IssueRejoinCodeResponse>('fcdIssueRejoinCode', {}, 20_000),
  rejoinWithCode: (data: RejoinWithCodeRequest) =>
    call<RejoinWithCodeRequest, RejoinWithCodeResponse>('fcdRejoinWithCode', data, 20_000),
  teacherSignIn: () =>
    call<Record<string, never>, TeacherSignInResponse>('fcdTeacherSignIn', {}, 20_000),
  classroomCreate: (data: ClassroomCreateRequest) =>
    call<ClassroomCreateRequest, ClassroomCreateResponse>('fcdClassroomCreate', data, 30_000),
  classroomUpdate: (data: ClassroomUpdateRequest) =>
    call<ClassroomUpdateRequest, ClassroomUpdateResponse>('fcdClassroomUpdate', data, 20_000),
  deleteClassroom: (data: DeleteClassroomRequest) =>
    call<DeleteClassroomRequest, DeleteClassroomResponse>('fcdDeleteClassroom', data, 120_000),
  logClientError: (data: ClientErrorReportRequest) =>
    call<ClientErrorReportRequest, ClientErrorReportResponse>('fcdLogClientError', data, 10_000),
  caseStart: (data: CaseStartRequest) =>
    call<CaseStartRequest, CaseStartResponse>('fcdCaseStart', data, 30_000),
  caseSaveFlags: (data: CaseSaveFlagsRequest) =>
    call<CaseSaveFlagsRequest, CaseSaveFlagsResponse>('fcdCaseSaveFlags', data, 20_000),
  caseHint: (data: CaseHintRequest) =>
    call<CaseHintRequest, CaseHintResponse>('fcdCaseHint', data, 20_000),
  caseSubmit: (data: CaseSubmitRequest) =>
    call<CaseSubmitRequest, CaseSubmitResponse>('fcdCaseSubmit', data, 100_000),
  caseGenerate: (data: CaseGenerateRequest) =>
    call<CaseGenerateRequest, CaseGenerateResponse>('fcdCaseGenerate', data, 130_000),
  caseQuality: (data: CaseQualityRequest) =>
    call<CaseQualityRequest, CaseQualityResponse>('fcdCaseQuality', data, 100_000),
  caseReviewGet: (data: CaseReviewGetRequest) =>
    call<CaseReviewGetRequest, CaseReviewGetResponse>('fcdCaseReviewGet', data, 20_000),
  caseUpdate: (data: CaseUpdateRequest) =>
    call<CaseUpdateRequest, CaseUpdateResponse>('fcdCaseUpdate', data, 30_000),
  casePublish: (data: CasePublishRequest) =>
    call<CasePublishRequest, CasePublishResponse>('fcdCasePublish', data, 20_000),
  caseClone: (data: CaseCloneRequest) =>
    call<CaseCloneRequest, CaseCloneResponse>('fcdCaseClone', data, 30_000),
  deleteSession: (data: DeleteSessionRequest) =>
    call<DeleteSessionRequest, DeleteSessionResponse>('fcdDeleteSession', data, 20_000),
  usageSummary: () =>
    call<Record<string, never>, UsageSummaryResponse>('fcdUsageSummary', {}, 20_000),
  geminiKeyCheck: (data: GeminiKeyCheckRequest) =>
    call<GeminiKeyCheckRequest, GeminiKeyCheckResponse>('fcdGeminiKeyCheck', data, 30_000),
  adminTeacherList: () =>
    call<Record<string, never>, AdminTeacherListResponse>('fcdAdminTeacherList', {}, 20_000),
  adminTeacherCreate: (data: AdminTeacherCreateRequest) =>
    call<AdminTeacherCreateRequest, AdminTeacherCreateResponse>('fcdAdminTeacherCreate', data, 20_000),
  adminTeacherUpdate: (data: AdminTeacherUpdateRequest) =>
    call<AdminTeacherUpdateRequest, AdminTeacherUpdateResponse>('fcdAdminTeacherUpdate', data, 20_000),
  adminTeacherDelete: (data: AdminTeacherDeleteRequest) =>
    call<AdminTeacherDeleteRequest, AdminTeacherDeleteResponse>('fcdAdminTeacherDelete', data, 20_000),
};
