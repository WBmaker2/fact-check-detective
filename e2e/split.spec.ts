import path from 'node:path';
import { expect, test } from '@playwright/test';

const fixture = (name: string) => path.join(process.cwd(), 'src', 'lib', '__fixtures__', name);

test('교사가 한 파일을 여러 자료 카드로 나눈다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: '개발용 교사 로그인 (에뮬레이터)' }).click();
  await expect(page).toHaveURL(/\/teacher$/);

  await page.getByRole('link', { name: /사건 만들기/ }).first().click();
  await expect(page).toHaveURL(/\/teacher\/cases\/new$/);
  await page.getByRole('tab', { name: /내 자료로 만들기/ }).click();

  await page.locator('input[type="file"]').setInputFiles(fixture('split.docx'));
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('발행처').fill('테스트 학교');
  await dialog.getByRole('button', { name: '여러 자료로 나누기' }).click();
  await expect(dialog.getByText('나눈 자료 2개')).toBeVisible();
  await dialog.getByRole('button', { name: '선택한 2개를 자료로 추가' }).click();
  await expect(dialog).toBeHidden();

  await expect(page.locator('#source-body-0')).toHaveValue(/한 번에 두 권까지/);
  await expect(page.locator('#source-body-1')).toHaveValue(/여름 축제/);
});
