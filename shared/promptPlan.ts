import { ERROR_TYPE_LABEL, type ErrorType, type GradeBand } from './contracts/case';

export interface ClaimPlanInput {
  grade: GradeBand;
  sourceCount: number;
  errorTypes: ErrorType[];
}

export interface ClaimPlanResult {
  falseCount: number;
  trueCount: number;
  plan: string[];
}

/**
 * AI 프롬프트에 넣는 주장 구성표.
 * 거짓/참을 번갈아 배치해 "모두 거짓"으로 흐르지 않게 한다.
 */
export function buildClaimPlan(input: ClaimPlanInput): ClaimPlanResult {
  const falseCount = input.grade === 4 ? 2 : 3;
  const trueCount = input.grade === 4 ? 2 : input.sourceCount >= 5 ? 3 : 2;
  const plan: string[] = [];
  let falseIndex = 0;
  for (let index = 0; index < falseCount + trueCount; index += 1) {
    const claimId = `c${index + 1}`;
    if (index % 2 === 0) {
      const type = input.errorTypes[falseIndex % Math.max(1, input.errorTypes.length)] ?? 'factual_error';
      falseIndex += 1;
      plan.push(
        `- ${claimId}: isFalse=true, errorType=${type} (${ERROR_TYPE_LABEL[type] ?? type})`,
      );
    } else {
      plan.push(`- ${claimId}: isFalse=false, errorType=null (자료가 직접 뒷받침하는 사실 주장)`);
    }
  }
  return { falseCount, trueCount, plan };
}
