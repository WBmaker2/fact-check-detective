import { expect, test } from '@playwright/test';

const STUDENTS = ['리허설1', '리허설2', '리허설3', '리허설4', '리허설5'];
const VERDICT = '자료의 문장과 기사 주장을 비교하면 내용이 서로 달라서 이 주장은 틀렸습니다.';

test('5명 학생이 입장부터 제출·보고서까지 한 사건을 완주한다', async ({ browser }) => {
  test.setTimeout(600_000);

  for (const nickname of STUDENTS) {
    console.log(`[pilot] ${nickname} 시작`);
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await page.goto('/join?code=TEST01');
      await expect(page.getByLabel('학급 코드')).toHaveValue('TEST01');
      await page.getByLabel('내 별명').fill(nickname);
      await page.locator('input[type="checkbox"]').check();
      await page.getByRole('button', { name: '수사대 입장' }).click();
      await expect(page).toHaveURL(/\/student$/, { timeout: 20_000 });
      await expect(page.getByRole('heading', { name: new RegExp(`${nickname} 수사관`) })).toBeVisible();

      await page.locator('.today-case a.case-folder').first().click();
      await expect(page).toHaveURL(/\/student\/case\//, { timeout: 20_000 });
      await expect(page.locator('.claim-span').first()).toBeVisible();

      await page.locator('.claim-span').first().click();
      await expect(page.locator('.flag-modal')).toBeVisible();
      await page.locator('.error-option').first().click();
      await page.locator('.source-sentence').first().click({ force: true });
      await expect(page.locator('.source-sentence').first()).toHaveAttribute('aria-pressed', 'true');
      await page.locator('.flag-modal textarea').last().fill(VERDICT);
      await page.getByRole('button', { name: '표시 저장' }).click();
      await expect(page.locator('.flag-modal')).toBeHidden({ timeout: 20_000 });

      await page.getByRole('button', { name: '증거 제출' }).first().click();
      await expect(page.getByRole('dialog').getByText('이대로 제출할까요?')).toBeVisible();
      await page.getByRole('button', { name: '최종 제출' }).click();
      await expect(page).toHaveURL(/\/student\/report\//, { timeout: 60_000 });
      await expect(page.getByRole('heading', { name: '수사 보고서' })).toBeVisible({ timeout: 20_000 });
      console.log(`[pilot] ${nickname} 완료`);
    } finally {
      await context.close();
    }
  }
});
