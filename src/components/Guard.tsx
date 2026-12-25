// Keeps the page running when a part fails or can't be downloaded: that part just isn't shown,
// and onFail lets the page show something else, such as the 2D version of a 3D view.
import { Component, type ReactNode } from 'react';

export class Guard extends Component<{ what: string; onFail?: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(`Could not show ${this.props.what}`, error);
    this.props.onFail?.();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
