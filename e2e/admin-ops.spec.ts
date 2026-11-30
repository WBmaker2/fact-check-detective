import { expect, test } from '@playwright/test';

test('관리자는 운영 화면에서 일일·주간 요약과 P3를 본다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: '개발용 관리자 로그인 (에뮬레이터)' }).click();
  await expect(page).toHaveURL(/\/admin\/ops$/);
  await expect(page.getByRole('heading', { name: '운영 상태', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: '일일 운영 요약' })).toBeVisible();
  await expect(page.getByText(/11월 29일/).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: '주간 요약' })).toBeVisible();
  await expect(page.getByText('2026-11-24 ~ 2026-11-30')).toBeVisible();
  await expect(page.getByText('P3 FINGERPRINTS')).toBeVisible();
  await expect(page.getByText('fp-upload-01').first()).toBeVisible();
  await expect(page.getByText('AI 폴백·오류가 1시간 20%를 넘었어요')).toBeVisible();
  await expect(page.getByRole('link', { name: '운영', exact: true })).toBeVisible();
});

test('일반 교사는 관리자 운영 화면으로 들어갈 수 없다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: '개발용 교사 로그인 (에뮬레이터)' }).click();
  await expect(page).toHaveURL(/\/teacher$/);
  await page.goto('/admin/ops');
  await expect(page).toHaveURL(/\/teacher$/);
  await expect(page.getByRole('heading', { name: '운영 상태', level: 1 })).toHaveCount(0);
});
