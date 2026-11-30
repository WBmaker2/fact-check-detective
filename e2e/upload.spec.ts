import path from 'node:path';
import { expect, test } from '@playwright/test';

const fixture = (name: string) => path.join(process.cwd(), 'src', 'lib', '__fixtures__', name);

async function openPreview(page: import('@playwright/test').Page) {
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByText('추출한 텍스트를 확인해 주세요')).toBeVisible();
}

async function addPreviewSource(
  page: import('@playwright/test').Page,
  publisher: string,
) {
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('발행처').fill(publisher);
  await dialog.getByRole('button', { name: '이 텍스트를 자료로 추가' }).click();
  await expect(dialog).toBeHidden();
}

test('교사가 PDF·DOCX·HWP·HWPX를 자료 카드로 만들고 라이브러리에 저장한다', async ({ page }) => {
  test.setTimeout(150_000);

  await page.goto('/login');
  await page.getByRole('button', { name: '개발용 교사 로그인 (에뮬레이터)' }).click();
  await expect(page).toHaveURL(/\/teacher$/);

  await page.getByRole('link', { name: /사건 만들기/ }).first().click();
  await expect(page).toHaveURL(/\/teacher\/cases\/new$/);
  await page.getByRole('tab', { name: /내 자료로 만들기/ }).click();

  // DOCX: 미리보기 → 자료 카드 추가
  await page.locator('input[type="file"]').setInputFiles(fixture('sample.docx'));
  await openPreview(page);
  await addPreviewSource(page, '테스트 학교 도서관');
  await expect(page.locator('#source-body-0')).toHaveValue(/한 번에 두 권까지/);

  // PDF: Esc로 닫은 뒤 다시 열어 추가
  await page.locator('input[type="file"]').setInputFiles(fixture('text.pdf'));
  await openPreview(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: '미리보기' }).last().click();
  await openPreview(page);
  await addPreviewSource(page, '테스트 자료실');
  await expect(page.locator('#source-body-1')).toHaveValue(/This is a sample PDF document/);

  // 암호 PDF: 오류 안내와 직접 붙여넣기 폴백
  await page.locator('input[type="file"]').setInputFiles(fixture('encrypted.pdf'));
  await expect(page.getByText('암호가 걸린 PDF는 읽을 수 없어요. 직접 붙여넣어 주세요.')).toBeVisible();
  await page.getByRole('button', { name: '직접 붙여넣기' }).click();
  await expect(page.locator('#source-body-2')).toBeFocused();
  await page.getByRole('button', { name: 'encrypted.pdf 빼기' }).click();

  // 긴 DOCX: 2,000자 절단 경고
  await page.locator('input[type="file"]').setInputFiles(fixture('long.docx'));
  await openPreview(page);
  await expect(page.getByRole('dialog').getByText(/뒷부분이 잘렸어요/)).toBeVisible();
  const previewLength = await page.getByRole('dialog').locator('textarea').evaluate((element) => (element as HTMLTextAreaElement).value.length);
  expect(previewLength).toBeLessThanOrEqual(2_000);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: 'long.docx 빼기' }).click();

  // HWPX: 문단 텍스트 추출
  await page.locator('input[type="file"]').setInputFiles(fixture('sample.hwpx'));
  await openPreview(page);
  await addPreviewSource(page, '테스트 한글 자료실');
  await expect(page.locator('#source-body-2')).toHaveValue(/우리 학교 도서관은 다음 주부터/);

  // HWP 5.0: 바이너리 문서 텍스트 추출
  await page.locator('input[type="file"]').setInputFiles(fixture('sample.hwp'));
  await openPreview(page);
  await addPreviewSource(page, '테스트 한글 자료실');
  await expect(page.locator('#source-body-3')).toHaveValue(/리포트의 제목/);
  await expect(page.locator('#source-body-3')).toHaveValue(/R E P O R T/);

  // 자료 라이브러리 저장 → 다시 불러오기
  const firstSource = page.locator('.source-builder__item').nth(0);
  await firstSource.getByRole('button', { name: '라이브러리에 저장' }).click();
  await expect(page.getByText(/자료 라이브러리에 저장했어요/)).toBeVisible();
  const library = page.locator('.source-library');
  await library.getByRole('button', { name: /열기/ }).click();
  await expect(library.getByText('도서관 대출 규칙 안내', { exact: true })).toBeVisible();
  await library.getByRole('button', { name: '불러오기' }).click();
  await expect(page.locator('#source-body-4')).toHaveValue(/한 번에 두 권까지/);

  // 자료 5개가 되면 파일 선택이 잠긴다.
  await expect(page.getByRole('button', { name: '파일 선택' })).toBeDisabled();
});
