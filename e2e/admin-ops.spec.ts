import { expect, test } from '@playwright/test';

test('관리자는 운영 화면에서 일일·주간 요약과 P3를 본다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: '개발용 관리자 로그인 (에뮬레이터)' }).click();
  await expect(page).toHaveURL(/\/admin\/teachers$/);
  await page.getByRole('link', { name: '운영 상태' }).click();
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
  await expect(page.getByRole('link', { name: '교사 관리', exact: true })).toBeVisible();
});

test('관리자는 교사 계정을 등록·수정·삭제한다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: '개발용 관리자 로그인 (에뮬레이터)' }).click();
  await expect(page).toHaveURL(/\/admin\/teachers$/);
  await expect(page.getByRole('heading', { name: '교사 계정 관리', level: 1 })).toBeVisible();
  await expect(page.getByText('ketarou85@gmail.com')).toBeVisible();

  await page.getByLabel('교사 구글 계정').fill('e2e.teacher@example.com');
  await page.getByLabel('메모 (선택)').fill('E2E 담임');
  await page.getByRole('button', { name: '교사 등록' }).click();
  await expect(page.getByText('교사 계정을 등록했어요.')).toBeVisible();
  await expect(page.getByText('e2e.teacher@example.com')).toBeVisible();

  const row = page.getByRole('row', { name: /e2e\.teacher@example\.com/ });
  await row.getByRole('button', { name: /수정/ }).click();
  const editDialog = page.getByRole('dialog', { name: '교사 계정 수정' });
  await editDialog.getByLabel('교사 구글 계정').fill('e2e.teacher2@example.com');
  await editDialog.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('교사 계정을 수정했어요.')).toBeVisible();
  await expect(page.getByText('e2e.teacher2@example.com')).toBeVisible();
  await expect(page.getByText('e2e.teacher@example.com')).toHaveCount(0);

  const renamedRow = page.getByRole('row', { name: /e2e\.teacher2@example\.com/ });
  await renamedRow.getByRole('button', { name: /삭제/ }).click();
  const deleteDialog = page.getByRole('dialog', { name: '교사 계정을 삭제할까요?' });
  await deleteDialog.getByRole('button', { name: '계정 삭제' }).click();
  await expect(page.getByText('교사 계정을 삭제했어요.')).toBeVisible();
  await expect(page.getByText('e2e.teacher2@example.com')).toHaveCount(0);
});

test('일반 교사는 관리자 화면으로 들어갈 수 없다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: '개발용 교사 로그인 (에뮬레이터)' }).click();
  await expect(page).toHaveURL(/\/teacher$/);
  await page.goto('/admin/ops');
  await expect(page).toHaveURL(/\/teacher$/);
  await expect(page.getByRole('heading', { name: '운영 상태', level: 1 })).toHaveCount(0);
  await page.goto('/admin/teachers');
  await expect(page).toHaveURL(/\/teacher$/);
  await expect(page.getByRole('heading', { name: '교사 계정 관리', level: 1 })).toHaveCount(0);
});
