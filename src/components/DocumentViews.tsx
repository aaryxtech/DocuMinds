import React from 'react';
import {
  FileText,
  Trash2,
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Clock,
  FolderOpen,
  Search,
  X,
  Sun,
  Moon,
  Sparkles,
  Home,
  History,
  Folder,
  Settings,
  Info,
  ShieldCheck,
  Zap,
  BarChart3,
} from 'lucide-react';
import { AppSettings, HistoryItem, NavSection, StoredDocument } from '../types';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDateTime(ts: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ts));
}

interface PageNavigationBarProps {
  currentSection: Exclude<NavSection, 'home'>;
  currentTitle: string;
  historyCount: number;
  libraryCount: number;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onNavigate: (section: NavSection) => void;
}

function PageNavigationBar({
  currentSection,
  currentTitle,
  historyCount,
  libraryCount,
  canGoForward,
  onBack,
  onForward,
  onNavigate,
}: PageNavigationBarProps) {
  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'history', label: 'History', icon: History, count: historyCount },
    { id: 'library', label: 'Library', icon: Folder, count: libraryCount },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'about', label: 'About Us', icon: Info },
    { id: 'privacy', label: 'Privacy Policy', icon: ShieldCheck },
  ];

  return (
    <div className="mb-5 flex flex-col gap-3">
      {/* Top Row: Back / Forward + Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-[#334155] shadow-xs transition-colors hover:bg-white hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={onForward}
            disabled={!canGoForward}
            aria-label="Go forward"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border border-slate-200/90 bg-white/95 px-2.5 py-1.5 text-xs font-medium text-[#334155] shadow-xs transition-colors hover:bg-white hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:text-white"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1 text-xs text-[#64748B] dark:text-slate-400"
        >
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="rounded px-1.5 py-1 font-medium hover:text-[#1C6BFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Home
          </button>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
          <span className="font-semibold text-[#0F172A] dark:text-white">
            {currentTitle}
          </span>
        </nav>
      </div>

      {/* Quick Page Switcher Tabs */}
      <nav
        aria-label="Page navigation"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.id === currentSection;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                active
                  ? 'bg-[#1C6BFF] text-white shadow-xs'
                  : 'border border-slate-200/90 bg-white/85 text-[#475569] hover:bg-white hover:text-[#0F172A] dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span
                  className={`font-mono-tabular rounded-full px-1.5 py-0.2 text-[10.5px] ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-[#475569] dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

interface HistoryViewProps {
  history: HistoryItem[];
  libraryCount: number;
  canGoForward: boolean;
  onOpenItem: (item: HistoryItem) => void;
  onDeleteItem: (id: string) => void;
  onGoHome: () => void;
  onBack: () => void;
  onForward: () => void;
  onNavigate: (section: NavSection) => void;
}

export function HistoryView({
  history,
  libraryCount,
  canGoForward,
  onOpenItem,
  onDeleteItem,
  onGoHome,
  onBack,
  onForward,
  onNavigate,
}: HistoryViewProps) {
  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col px-4 py-6 sm:px-8 sm:py-10">
      <PageNavigationBar
        currentSection="history"
        currentTitle="History"
        historyCount={history.length}
        libraryCount={libraryCount}
        canGoForward={canGoForward}
        onBack={onBack}
        onForward={onForward}
        onNavigate={onNavigate}
      />

      <div className="mb-6 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-[#0F172A] dark:text-white sm:text-2xl">
            Analysis History
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-slate-400">
            Revisit previous document questions, summaries, and extracted insights.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoHome}
          className="min-h-[38px] shrink-0 rounded-full bg-[#1C6BFF] px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#155DFC] whitespace-nowrap"
        >
          New Analysis
        </button>
      </div>

      {history.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/85 px-6 py-16 text-center backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/75">
          <Clock className="mb-3 h-9 w-9 text-[#1C6BFF]" strokeWidth={1.7} />
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-white">
            No analysis history yet
          </h2>
          <p className="mt-1 max-w-sm text-sm text-[#64748B] dark:text-slate-400">
            Upload a document or ask a question on the Home screen to save your insights here.
          </p>
          <button
            type="button"
            onClick={onGoHome}
            className="mt-5 rounded-full bg-[#1C6BFF] px-5 py-2 text-sm font-medium text-white hover:bg-[#155DFC]"
          >
            Go to Home
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 shadow-sm backdrop-blur-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/85">
          {history.map((item) => (
            <div
              key={item.id}
              className="flex items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
            >
              <button
                type="button"
                onClick={() => onOpenItem(item)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
                  <span className="font-medium text-[#1C6BFF] capitalize">{item.mode}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{item.documentName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular whitespace-nowrap">
                    {formatDateTime(item.createdAt)}
                  </span>
                </div>
                <div className="mt-1 truncate text-sm font-semibold text-[#0F172A] dark:text-white">
                  {item.prompt}
                </div>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                  {item.response}
                </p>
              </button>
              <div className="flex shrink-0 items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenItem(item)}
                  aria-label="Open analysis"
                  className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-blue-50 hover:text-[#1C6BFF] dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <ArrowUpRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  aria-label="Delete history item"
                  className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface LibraryViewProps {
  documents: StoredDocument[];
  historyCount: number;
  canGoForward: boolean;
  activeDocumentId: string | null;
  onSelectDocument: (doc: StoredDocument) => void;
  onDeleteDocument: (id: string) => void;
  onTriggerUpload: () => void;
  onBack: () => void;
  onForward: () => void;
  onNavigate: (section: NavSection) => void;
}

export function LibraryView({
  documents,
  historyCount,
  canGoForward,
  activeDocumentId,
  onSelectDocument,
  onDeleteDocument,
  onTriggerUpload,
  onBack,
  onForward,
  onNavigate,
}: LibraryViewProps) {
  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col px-4 py-6 sm:px-8 sm:py-10">
      <PageNavigationBar
        currentSection="library"
        currentTitle="Library"
        historyCount={historyCount}
        libraryCount={documents.length}
        canGoForward={canGoForward}
        onBack={onBack}
        onForward={onForward}
        onNavigate={onNavigate}
      />

      <div className="mb-6 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-[#0F172A] dark:text-white sm:text-2xl">
            Document Library
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-slate-400">
            Manage uploaded documents and open any file in your assistant workspace.
          </p>
        </div>
        <button
          type="button"
          onClick={onTriggerUpload}
          className="min-h-[38px] shrink-0 rounded-full bg-[#1C6BFF] px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#155DFC] whitespace-nowrap"
        >
          Upload Document
        </button>
      </div>

      {documents.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/85 px-6 py-16 text-center backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/75">
          <FolderOpen className="mb-3 h-9 w-9 text-[#1C6BFF]" strokeWidth={1.7} />
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-white">
            Your library is empty
          </h2>
          <p className="mt-1 max-w-sm text-sm text-[#64748B] dark:text-slate-400">
            Upload PDF, DOCX, TXT, Markdown, CSV, or image files up to 50MB.
          </p>
          <button
            type="button"
            onClick={onTriggerUpload}
            className="mt-5 rounded-full bg-[#1C6BFF] px-5 py-2 text-sm font-medium text-white hover:bg-[#155DFC]"
          >
            Upload First Document
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 shadow-sm backdrop-blur-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/85">
          {documents.map((doc) => {
            const isSelected = doc.id === activeDocumentId;
            return (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1C6BFF] dark:bg-blue-950/60">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-[#0F172A] dark:text-white">
                        {doc.name}
                      </span>
                      {isSelected && (
                        <span className="text-xs font-medium text-[#1C6BFF]">· Active</span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
                      <span className="font-mono-tabular">{formatBytes(doc.size)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{formatDateTime(doc.uploadedAt)}</span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectDocument(doc)}
                    className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#1C6BFF] hover:text-[#1C6BFF] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    Ask AI
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDocument(doc.id)}
                    aria-label="Remove document"
                    className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface SettingsViewProps {
  settings: AppSettings;
  historyCount: number;
  libraryCount: number;
  canGoForward: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onClearHistory: () => void;
  onClearLibrary: () => void;
  onBack: () => void;
  onForward: () => void;
  onNavigate: (section: NavSection) => void;
}

export function SettingsView({
  settings,
  historyCount,
  libraryCount,
  canGoForward,
  onUpdateSettings,
  onClearHistory,
  onClearLibrary,
  onBack,
  onForward,
  onNavigate,
}: SettingsViewProps) {
  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-col px-4 py-6 sm:px-8 sm:py-10">
      <PageNavigationBar
        currentSection="settings"
        currentTitle="Settings"
        historyCount={historyCount}
        libraryCount={libraryCount}
        canGoForward={canGoForward}
        onBack={onBack}
        onForward={onForward}
        onNavigate={onNavigate}
      />

      <div className="mb-6">
        <h1 className="font-display text-xl font-bold text-[#0F172A] dark:text-white sm:text-2xl">
          Settings
        </h1>
        <p className="mt-1 text-sm text-[#64748B] dark:text-slate-400">
          Customize your DocuMinds workspace preferences and local storage.
        </p>
      </div>

      <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 shadow-sm backdrop-blur-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/85">
        <div className="flex flex-col items-start gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-5">
          <div>
            <div className="text-sm font-semibold text-[#0F172A] dark:text-white">
              Appearance
            </div>
            <div className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Switch between bright daylight canvas and dark slate mode.
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'light' })}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                settings.theme === 'light'
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'dark' })}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                settings.theme === 'dark'
                  ? 'bg-slate-700 text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>
        </div>

        <div className="flex flex-col items-start gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-5">
          <div>
            <div className="text-sm font-semibold text-[#0F172A] dark:text-white">
              Response Depth
            </div>
            <div className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Choose how detailed document summaries and answers should be.
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onUpdateSettings({ responseDepth: 'concise' })}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                settings.responseDepth === 'concise'
                  ? 'bg-white text-[#0F172A] shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400'
              }`}
            >
              Concise
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ responseDepth: 'detailed' })}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                settings.responseDepth === 'detailed'
                  ? 'bg-white text-[#0F172A] shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400'
              }`}
            >
              Detailed
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6 sm:py-5">
          <div>
            <div className="text-sm font-semibold text-[#0F172A] dark:text-white">
              Save Analysis History
            </div>
            <div className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Automatically store questions and responses in your browser.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoSaveHistory}
            onClick={() =>
              onUpdateSettings({ autoSaveHistory: !settings.autoSaveHistory })
            }
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
              settings.autoSaveHistory
                ? 'bg-[#1C6BFF]'
                : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                settings.autoSaveHistory ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex flex-col items-start gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-5">
          <div>
            <div className="text-sm font-semibold text-[#0F172A] dark:text-white">
              Local Data Management
            </div>
            <div className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Clear saved history items or uploaded documents from this device.
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClearHistory}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-[#475569] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Clear History
            </button>
            <button
              type="button"
              onClick={onClearLibrary}
              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30 whitespace-nowrap"
            >
              Clear Library
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface StaticPageProps {
  historyCount: number;
  libraryCount: number;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onNavigate: (section: NavSection) => void;
  onGoHome: () => void;
}

export function AboutView({
  historyCount,
  libraryCount,
  canGoForward,
  onBack,
  onForward,
  onNavigate,
  onGoHome,
}: StaticPageProps) {
  return (
    <div className="mx-auto flex w-full max-w-[780px] flex-col px-4 py-6 sm:px-8 sm:py-10">
      <PageNavigationBar
        currentSection="about"
        currentTitle="About Us"
        historyCount={historyCount}
        libraryCount={libraryCount}
        canGoForward={canGoForward}
        onBack={onBack}
        onForward={onForward}
        onNavigate={onNavigate}
      />

      <div className="mb-6">
        <h1 className="font-display text-xl font-bold text-[#0F172A] dark:text-white sm:text-2xl">
          About DocuMinds
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#64748B] dark:text-slate-400">
          Documents without barriers. DocuMinds turns dense files, reports, slides, images, and recordings into clear answers and structured takeaways in seconds.
        </p>
      </div>

      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white/90 p-5 shadow-sm backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/85 sm:p-6">
          <h2 className="font-display text-base font-bold text-[#0F172A] dark:text-white">
            Built for Fast, Effortless Document Intelligence
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-slate-300">
            DocuMinds processes PDF, DOCX, TXT, Markdown, CSV, JSON, images, and audio files up to 50MB directly in your browser before sending compact extracted text to AI models. That keeps uploads fast on phones and desktops alike while preserving clarity and structure.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/90 bg-white/90 p-5 shadow-sm backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1C6BFF] dark:bg-blue-950/60">
              <Zap className="h-4.5 w-4.5" />
            </div>
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
              Instant Summaries &amp; Q&amp;A
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
              Generate executive summaries, ask targeted questions, and jump straight to the answers hidden inside long documents.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white/90 p-5 shadow-sm backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/85">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1C6BFF] dark:bg-blue-950/60">
              <BarChart3 className="h-4.5 w-4.5" />
            </div>
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
              Structured Extraction &amp; Insights
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
              Pull out dates, metrics, entities, risks, and action items formatted cleanly with one-click Copy and `.txt` Download exports.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white/90 px-5 py-4 shadow-sm backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/85">
          <span className="text-sm font-medium text-[#0F172A] dark:text-white">
            Ready to analyze a document?
          </span>
          <button
            type="button"
            onClick={onGoHome}
            className="min-h-[38px] rounded-full bg-[#1C6BFF] px-5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#155DFC]"
          >
            Go to Workspace
          </button>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPolicyView({
  historyCount,
  libraryCount,
  canGoForward,
  onBack,
  onForward,
  onNavigate,
}: Omit<StaticPageProps, 'onGoHome'>) {
  return (
    <div className="mx-auto flex w-full max-w-[780px] flex-col px-4 py-6 sm:px-8 sm:py-10">
      <PageNavigationBar
        currentSection="privacy"
        currentTitle="Privacy Policy"
        historyCount={historyCount}
        libraryCount={libraryCount}
        canGoForward={canGoForward}
        onBack={onBack}
        onForward={onForward}
        onNavigate={onNavigate}
      />

      <div className="mb-6">
        <h1 className="font-display text-xl font-bold text-[#0F172A] dark:text-white sm:text-2xl">
          Privacy Policy
        </h1>
        <p className="mt-1.5 text-sm text-[#64748B] dark:text-slate-400">
          How DocuMinds handles your uploaded documents, analysis history, and device storage.
        </p>
      </div>

      <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 shadow-sm backdrop-blur-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/85">
        <div className="p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-[#0F172A] dark:text-white">
            1. Local File Processing
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-slate-300 sm:text-[13px]">
            PDF, DOCX, and text files are parsed locally inside your browser before analysis. Only the extracted text or compressed image data required to answer your request is sent over HTTPS to our serverless analysis endpoint.
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-[#0F172A] dark:text-white">
            2. Browser-Only Storage &amp; Controls
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-slate-300 sm:text-[13px]">
            Your Document Library, Analysis History, and workspace preferences are stored locally in your browser&apos;s `localStorage` on your device—not in a public account database. You can disable automatic history saving or clear all saved documents and history anytime in{' '}
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="font-semibold text-[#1C6BFF] hover:underline"
            >
              Settings
            </button>
            .
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-[#0F172A] dark:text-white">
            3. AI Processing &amp; Security
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-slate-300 sm:text-[13px]">
            Document prompts are processed via server-side API routes so API credentials remain private on the server and are never exposed in browser code. Avoid uploading sensitive personal identifiers unless required for your analysis.
          </p>
        </div>
      </div>
    </div>
  );
}

interface SearchModalProps {
  open: boolean;
  query: string;
  onQueryChange: (q: string) => void;
  onClose: () => void;
  documents: StoredDocument[];
  history: HistoryItem[];
  onSelectDocument: (doc: StoredDocument) => void;
  onOpenHistoryItem: (item: HistoryItem) => void;
}

export function SearchModal({
  open,
  query,
  onQueryChange,
  onClose,
  documents,
  history,
  onSelectDocument,
  onOpenHistoryItem,
}: SearchModalProps) {
  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedDocs = documents.filter((d) => d.name.toLowerCase().includes(q));
  const matchedHistory = history.filter(
    (h) =>
      h.prompt.toLowerCase().includes(q) ||
      h.documentName.toLowerCase().includes(q) ||
      h.response.toLowerCase().includes(q)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/25 px-4 pt-16 backdrop-blur-xs sm:pt-24"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
          <Search className="h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search uploaded documents and history..."
            className="flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none dark:text-white"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-md p-1 text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-3">
          {matchedDocs.length === 0 && matchedHistory.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center text-sm text-[#64748B] dark:text-slate-400">
              <Sparkles className="mb-2 h-5 w-5 text-[#1C6BFF]" />
              No matching documents or history items found.
            </div>
          ) : (
            <div className="space-y-4">
              {matchedDocs.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                    Documents
                  </div>
                  <div className="space-y-1">
                    {matchedDocs.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => {
                          onSelectDocument(doc);
                          onClose();
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <span className="truncate font-medium text-[#0F172A] dark:text-white">
                          {doc.name}
                        </span>
                        <span className="font-mono-tabular text-xs text-[#64748B]">
                          {formatBytes(doc.size)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedHistory.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                    History
                  </div>
                  <div className="space-y-1">
                    {matchedHistory.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onOpenHistoryItem(item);
                          onClose();
                        }}
                        className="block w-full rounded-lg px-2.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <div className="truncate text-sm font-medium text-[#0F172A] dark:text-white">
                          {item.prompt}
                        </div>
                        <div className="truncate text-xs text-[#64748B] dark:text-slate-400">
                          {item.documentName}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
