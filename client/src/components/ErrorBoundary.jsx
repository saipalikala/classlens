import { Component } from "react";

/** If a page breaks, students see a way forward instead of an empty screen. The menu keeps working. */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="px-6 pt-[25vh] text-center">
        <h1 className="text-[26px] font-medium tracking-tight">This page stopped working</h1>
        <p className="mt-3 text-[17px] text-sky-soft">Your notes are saved. Reload the page to continue.</p>
        <button
          onClick={() => window.location.reload()}
          className="btn-chrome mt-7 rounded-md px-6 py-3 text-[16px] font-medium"
        >
          Reload page
        </button>
      </main>
    );
  }
}
