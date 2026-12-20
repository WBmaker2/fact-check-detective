import { expect, type Page } from '@playwright/test';

export const E2E_TEACHER_KEY = 'AIzaSyE2E-Teacher-Key-1234567890';

export async function signInTeacherWithKey(page: Page, apiKey = E2E_TEACHER_KEY) {
  await page.goto('/login');
  await page.getByRole('button', { name: '제미나이 API key 입력' }).click();
  const dialog = page.getByRole('dialog', { name: '제미나이 API 키를 입력해 주세요' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('제미나이 API 키').fill(apiKey);
  await dialog.getByRole('button', { name: '키 연결하고 시작하기' }).click();
  await expect(page).toHaveURL(/\/teacher(\/.*)?$/, { timeout: 20_000 });
}
