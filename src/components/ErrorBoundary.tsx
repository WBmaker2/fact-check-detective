import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportClientError } from '../lib/monitoring';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('앱 오류', error, info.componentStack);
    reportClientError(error, 'ErrorBoundary');
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="center-screen">
          <div className="paper-card stack center-text" style={{ maxWidth: 440 }}>
            <span className="eyebrow">CASE FILE ERROR</span>
            <h1>사건 파일을 펼치다가 문제가 생겼어요</h1>
            <p className="muted">새로고침하면 대부분 해결돼요. 계속되면 선생님께 알려 주세요.</p>
            <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
              새로고침
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
