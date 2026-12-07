import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

function isAuthorizedRuntimeOrigin(): boolean {
  if (typeof window === 'undefined') return true;
  const { protocol, hostname } = window.location;
  if (protocol === 'file:') return false;
  if (protocol === 'http:' || protocol === 'https:') {
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname.length > 0;
  }
  return false;
}

function UnauthorizedLocalCopyScreen() {
  return (
    <div className="min-h-screen bg-[#F9F6F0] dark:bg-[#121110] text-[#1C1917] dark:text-[#F5F2EB] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-white dark:bg-[#1C1917] p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#B91C1C]/10 text-[#B91C1C] dark:bg-[#EF4444]/15 dark:text-[#FCA5A5]">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-6 w-6"
            aria-hidden="true"
          >
            <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>
        <h1 className="text-xl font-semibold tracking-tight">Unauthorized Local Copy</h1>
        <p className="mt-2 text-sm text-[#57534E] dark:text-[#A8A29E]">
          This application cannot run from a downloaded local file. Please open it through the official web URL.
        </p>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  isAuthorizedRuntimeOrigin() ? <App /> : <UnauthorizedLocalCopyScreen />,
);
