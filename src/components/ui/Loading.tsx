import { Icon } from './Icon';

export function LoadingScreen({ label = '사건 파일을 펼치고 있어요' }: { label?: string }) {
  return (
    <div className="loading-screen" role="status">
      <div className="loading-screen__mark">
        <Icon name="search" width={34} height={34} />
      </div>
      <p className="muted">{label}</p>
      <div className="loading-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

export function InlineLoading({ label = '불러오는 중' }: { label?: string }) {
  return (
    <span className="inline-loading" role="status">
      <span className="btn__spinner" aria-hidden="true" />
      {label}
    </span>
  );
}
