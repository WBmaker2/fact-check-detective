import { expect, test } from '@playwright/test';

test('교사가 Gemini API 키를 브라우저에만 연결하고 해제한다', async ({ page }) => {
  const apiKey = 'AIzaSyE2E-Browser-Only-Key-1234567890';

  await page.goto('/login');
  await page.getByRole('button', { name: '개발용 교사 로그인 (에뮬레이터)' }).click();
  await expect(page).toHaveURL(/\/teacher$/);

  await page.goto('/teacher/settings');
  await expect(page.getByRole('heading', { name: '내 Gemini API 키' })).toBeVisible();
  await expect(page.getByText('연결 안 됨')).toBeVisible();

  await page.getByLabel('Gemini API 키').fill(apiKey);
  await page.getByRole('button', { name: '키 연결', exact: true }).click();
  await expect(page.getByText(/연결을 확인했어요/)).toBeVisible();
  await expect(page.getByText('연결됨', { exact: true })).toBeVisible();
  await expect(page.getByText('AIza••••••••7890')).toBeVisible();

  // 원문 키는 화면과 DOM에 다시 나타나지 않고, 이 브라우저 저장소에만 남는다.
  await expect(page.locator('body')).not.toContainText(apiKey);
  const stored = await page.evaluate(() => {
    const storageKey = Object.keys(window.localStorage).find((key) => key.startsWith('fcd:gemini-api-key:'));
    return storageKey ? window.localStorage.getItem(storageKey) : null;
  });
  expect(stored).toBe(apiKey);

  await page.getByRole('button', { name: '연결 확인' }).click();
  await expect(page.getByText('gemini-3.5-flash-lite 연결이 정상이에요.')).toBeVisible();

  await page.getByRole('button', { name: '연결 해제' }).click();
  await expect(page.getByText('Gemini API 키 연결을 해제했어요.')).toBeVisible();
  await expect(page.getByText('연결 안 됨')).toBeVisible();
  const afterClear = await page.evaluate(() => {
    const storageKey = Object.keys(window.localStorage).find((key) => key.startsWith('fcd:gemini-api-key:'));
    return storageKey ? window.localStorage.getItem(storageKey) : null;
  });
  expect(afterClear).toBeNull();
});
