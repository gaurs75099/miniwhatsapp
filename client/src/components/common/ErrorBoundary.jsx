/**
 * @file Top-level React ErrorBoundary preventing uncaught render crashes from blanking the UI.
 */
import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

/** Catches descendant React errors and displays a recovery screen with Try Again & Reload. */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error && error.message ? error.message : 'An unexpected UI error occurred.',
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  handleReset = () => this.setState({ hasError: false, errorMessage: '' });
  handleReload = () => window.location.reload();

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary-screen">
          <div className="error-boundary-card">
            <div className="error-boundary-icon">
              <AlertTriangle size={34} color="#ef5350" />
            </div>
            <h2>Something went wrong</h2>
            <p className="error-boundary-msg">{this.state.errorMessage}</p>
            <div className="error-boundary-actions">
              <button type="button" className="btn-secondary" onClick={this.handleReset}>
                Try Again
              </button>
              <button type="button" className="btn-primary" onClick={this.handleReload}>
                <RotateCcw size={15} /> Reload App
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
