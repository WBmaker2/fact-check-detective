import { expect, test } from '@playwright/test';
import { signInTeacherWithKey } from './helpers';

test('Gemini API 키로 교사 계정을 만들고 같은 키로 다시 로그인한다', async ({ page }) => {
  const apiKey = 'AIzaSyE2E-New-Account-Key-1234567890';

  await page.goto('/login');
  await expect(page.getByRole('button', { name: /Google로 로그인/ })).toHaveCount(0);
  await page.getByRole('button', { name: '제미나이 API key 입력' }).click();

  const dialog = page.getByRole('dialog', { name: '제미나이 API 키를 입력해 주세요' });
  await expect(dialog).toBeVisible();
  const issuer = dialog.getByRole('link', { name: /AI Studio에서 Gemini API 키 발급받기/ });
  await expect(issuer).toHaveAttribute('href', 'https://aistudio.google.com/app/apikey');
  await expect(issuer).toHaveAttribute('target', '_blank');

  await dialog.getByLabel('제미나이 API 키').fill(apiKey);
  await dialog.getByRole('button', { name: '연결 확인' }).click();
  await expect(dialog.getByText('연결이 정상이에요.')).toBeVisible();
  await expect(dialog.getByText(/gemini-3\.5-flash-lite API에 바로 연결할 수 있어요/)).toBeVisible();
  await dialog.getByRole('button', { name: '키 연결하고 시작하기' }).click();
  await expect(page).toHaveURL(/\/teacher$/, { timeout: 20_000 });

  await page.goto('/teacher/settings');
  await expect(page.getByRole('heading', { name: '내 Gemini API 키' })).toBeVisible();
  await expect(page.getByText('연결됨', { exact: true })).toBeVisible();
  await expect(page.getByText('AIza••••••••7890')).toBeVisible();

  // 원문 키는 화면과 DOM에 다시 나타나지 않고, 현재 창의 저장소에만 남는다.
  await expect(page.locator('body')).not.toContainText(apiKey);
  const storageKeyBefore = await page.evaluate(() => {
    const storageKey = Object.keys(window.sessionStorage).find((key) => key.startsWith('fcd:gemini-api-key:'));
    return storageKey && window.sessionStorage.getItem(storageKey) === 'AIzaSyE2E-New-Account-Key-1234567890'
      ? storageKey
      : null;
  });
  expect(storageKeyBefore).not.toBeNull();

  await page.getByRole('button', { name: '연결 확인' }).click();
  await expect(page.getByText('gemini-3.5-flash-lite 연결이 정상이에요.')).toBeVisible();

  await page.getByRole('button', { name: '연결 해제' }).click();
  await expect(page.getByText('Gemini API 키 연결을 해제했어요.')).toBeVisible();
  await expect(page.getByText('연결 안 됨')).toBeVisible();
  const afterClear = await page.evaluate(() => {
    const storageKey = Object.keys(window.sessionStorage).find((key) => key.startsWith('fcd:gemini-api-key:'));
    return storageKey ? window.sessionStorage.getItem(storageKey) : null;
  });
  expect(afterClear).toBeNull();

  // 로그아웃 후 같은 키로 다시 들어오면 같은 교사 계정으로 이어진다.
  await page.getByRole('button', { name: '나가기' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await signInTeacherWithKey(page, apiKey);
  const storageKeyAfter = await page.evaluate(() => {
    const storageKey = Object.keys(window.sessionStorage).find((key) => key.startsWith('fcd:gemini-api-key:'));
    return storageKey && window.sessionStorage.getItem(storageKey) === 'AIzaSyE2E-New-Account-Key-1234567890'
      ? storageKey
      : null;
  });
  expect(storageKeyAfter).toBe(storageKeyBefore);
});
