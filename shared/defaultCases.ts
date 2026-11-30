import raw from './defaultCases.json';
import type { CaseAnswerKey, CaseQuality, CaseSource, FactCase } from './contracts/case';

export interface BuiltinCase {
  case: FactCase;
  sources: CaseSource[];
  answerKey: {
    claims: CaseAnswerKey['claims'];
    hints: CaseAnswerKey['hints'];
  };
  quality: CaseQuality;
}

export const BUILTIN_CASES = raw.cases as unknown as BuiltinCase[];

export function builtinAnswerKey(item: BuiltinCase, caseId: string): CaseAnswerKey {
  return {
    caseId,
    claims: item.answerKey.claims,
    hints: item.answerKey.hints,
    quality: item.quality,
    promptVersion: item.case.promptVersion,
  };
}

export function builtinCaseForClassroom(
  item: BuiltinCase,
  options: { id: string; classroomId: string; teacherId: string; caseNumber: string },
): FactCase {
  return {
    ...item.case,
    id: options.id,
    classroomId: options.classroomId,
    teacherId: options.teacherId,
    caseNumber: options.caseNumber,
    errorCount: item.answerKey.claims.filter((claim) => claim.isFalse).length,
    status: 'published',
  };
}
