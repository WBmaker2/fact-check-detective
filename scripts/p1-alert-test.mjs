#!/usr/bin/env node
/**
 * P1 알림 발화 테스트.
 *
 * 실제 운영 업타임 체크를 건드리지 않고, 일부러 실패하는 테스트용 업타임 체크와
 * 임시 알림 정책을 만든 뒤 Cloud Monitoring incidents(alerts)에 뜨는지 확인한다.
 * 테스트가 끝나면 정책과 업타임 체크를 반드시 삭제한다.
 *
 * 사용:
 *   node scripts/p1-alert-test.mjs
 *   node scripts/p1-alert-test.mjs --timeout-minutes 10 --out p1-test-record.json
 *
 * Firebase CLI 로그인 계정의 OAuth 토큰을 사용한다. 토큰은 출력하지 않는다.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const args = process.argv.slice(2);
function argValue(name, fallback) {
  const prefix = `--${name}=`;
  const inline = args.find((item) => item.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}
function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

const projectId = argValue('project', 'teaching-lab-wbmaker2');
const timeoutMinutes = Math.max(5, Math.min(20, Number(argValue('timeout-minutes', '10')) || 10));
const channelArg = argValue('channel');
const outPath = argValue('out');

async function loadApiClient() {
  const configured = process.env.FIREBASE_TOOLS_PATH;
  const globalRoot = configured || execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
  return require(join(globalRoot, 'firebase-tools/lib/api.js'));
}

async function getAccessToken() {
  const configPath = join(homedir(), '.config/configstore/firebase-tools.json');
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  const refreshToken = config?.tokens?.refresh_token;
  if (!refreshToken) throw new Error('Firebase CLI 로그인 토큰을 찾지 못했어요. `firebase login` 후 다시 실행하세요.');
  const api = await loadApiClient();
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: api.clientId(),
    client_secret: api.clientSecret(),
    refresh_token: refreshToken,
  });
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body });
  const data = await response.json();
  if (!response.ok || typeof data.access_token !== 'string') {
    throw new Error(`OAuth 토큰 갱신 실패 (${data.error || response.status})`);
  }
  return data.access_token;
}

async function main() {
  const token = await getAccessToken();
  const base = `https://monitoring.googleapis.com/v3/projects/${projectId}`;
  const headers = { Authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  async function api(path, options = {}) {
    const response = await fetch(`${base}${path}`, { headers, ...options });
    const text = await response.text();
    let body = {};
    if (text) {
      try { body = JSON.parse(text); } catch { body = { raw: text }; }
    }
    if (!response.ok) {
      throw new Error(`${options.method || 'GET'} ${path} 실패 (${response.status}): ${body.error?.message || text.slice(0, 300)}`);
    }
    return body;
  }

  const channels = await api('/notificationChannels');
  const channel =
    channelArg ||
    (channels.notificationChannels || []).find((item) => item.displayName === 'FactCheck Ops Email')?.name;
  if (!channel) throw new Error('FactCheck Ops Email 알림 채널을 찾지 못했어요. --channel로 지정해 주세요.');

  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const displayName = `FactCheck P1 test ${stamp}`;
  const check = await api('/uptimeCheckConfigs', {
    method: 'POST',
    body: JSON.stringify({
      displayName,
      monitoredResource: {
        type: 'uptime_url',
        labels: { host: 'factcheck-p1-test.invalid', project_id: projectId },
      },
      httpCheck: {
        useSsl: true,
        path: '/',
        port: 443,
        validateSsl: true,
        requestMethod: 'GET',
      },
      period: '60s',
      timeout: '10s',
      selectedRegions: ['USA', 'EUROPE', 'ASIA_PACIFIC'],
    }),
  });
  const checkName = check.name;
  const checkId = String(checkName).split('/').pop();
  console.log(`테스트 업타임 체크 생성: ${checkId}`);

  const policy = await api('/alertPolicies', {
    method: 'POST',
    body: JSON.stringify({
      displayName: `P1 TEST · ${displayName}`,
      combiner: 'OR',
      enabled: true,
      conditions: [
        {
          displayName: '테스트 업타임 체크 실패 (1분, true 비율 < 99%)',
          conditionThreshold: {
            filter: `metric.type="monitoring.googleapis.com/uptime_check/check_passed" resource.type="uptime_url" metric.label."check_id"="${checkId}"`,
            aggregations: [
              {
                alignmentPeriod: '60s',
                perSeriesAligner: 'ALIGN_FRACTION_TRUE',
                crossSeriesReducer: 'REDUCE_MEAN',
              },
            ],
            comparison: 'COMPARISON_LT',
            thresholdValue: 0.99,
            duration: '60s',
            trigger: { count: 1 },
          },
        },
      ],
      alertStrategy: { autoClose: '1800s' },
      notificationChannels: [channel],
      documentation: {
        mimeType: 'text/markdown',
        content: 'FactCheck P1 알림 발화 테스트입니다. 확인 후 이 정책과 테스트 업타임 체크를 삭제하세요. 학생 이름·판정 원문은 포함하지 않습니다.',
      },
      userLabels: { app: 'factcheck', purpose: 'p1-alert-test' },
    }),
  });
  const policyName = policy.name;
  console.log(`테스트 알림 정책 생성: ${policyName}`);
  console.log(`알림 채널: ${channel}`);
  console.log(`최대 ${timeoutMinutes}분 동안 incidents(alerts)를 확인합니다.`);

  const startedAt = new Date().toISOString();
  let incident = null;
  try {
    const deadline = Date.now() + timeoutMinutes * 60_000;
    while (Date.now() < deadline) {
      await sleep(30_000);
      const alerts = await api('/alerts');
      const list = alerts.alerts || [];
      incident = list.find((item) => {
        const target = item.policy?.name || item.alertPolicy || item.policyName || item.policy || '';
        return String(target).includes(String(policyName).split('/').pop());
      }) || null;
      if (incident) break;
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 60_000));
      console.log(`  ... 대기 중 (남은 ${remaining}분, 현재 알림 ${list.length}건)`);
    }
    if (!incident) throw new Error(`${timeoutMinutes}분 안에 알림 incident가 발생하지 않았어요.`);
    const record = {
      projectId,
      testAt: startedAt,
      alertPolicy: policyName,
      uptimeCheck: checkName,
      channel,
      incident,
      emailReceipt: '사용자가 FactCheck Ops Email 수신함에서 직접 확인해야 합니다.',
    };
    console.log('P1 알림 incident 발생 확인');
    console.log(JSON.stringify(record, null, 2));
    if (outPath) {
      const absolute = resolve(outPath);
      await mkdir(dirname(absolute), { recursive: true });
      await writeFile(absolute, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
      console.log(`테스트 기록 저장: ${absolute}`);
    }
  } finally {
    try {
      await api(`/alertPolicies/${String(policyName).split('/').pop()}`, { method: 'DELETE' });
      console.log('테스트 알림 정책 삭제 완료');
    } catch (error) {
      console.error(`테스트 알림 정책 삭제 실패: ${error.message}`);
    }
    try {
      await api(`/uptimeCheckConfigs/${checkId}`, { method: 'DELETE' });
      console.log('테스트 업타임 체크 삭제 완료');
    } catch (error) {
      console.error(`테스트 업타임 체크 삭제 실패: ${error.message}`);
    }
  }
}

main().catch((error) => {
  console.error('P1 알림 테스트 실패:', error.message);
  process.exit(1);
});
