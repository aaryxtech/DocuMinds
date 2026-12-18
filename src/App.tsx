import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Send,
  Zap,
  FileText,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Copy,
  Check,
  Menu,
  Home,
  History,
  Folder,
  Settings,
  Download,
  ArrowLeft,
  ArrowRight,
  Info,
  ShieldCheck,
} from 'lucide-react';
import {
  AnalysisMode,
  AppSettings,
  HistoryItem,
  NavSection,
  StoredDocument,
} from './types';
import { SilkyWaveBackdrop } from './components/SilkyWaveBackdrop';
import {
  CloudUploadBlueIcon,
  ExtractDocIcon,
  HalfMoonThemeIcon,
  HeroDocSparkleIcon,
  InsightsBarsIcon,
  PromptChatIcon,
  SidebarBrandMark,
  SparkleAccentIcon,
} from './components/DocuMindIcons';
import {
  AboutView,
  HistoryView,
  LibraryView,
  PrivacyPolicyView,
  SearchModal,
  SettingsView,
  formatBytes,
} from './components/DocumentViews';
import {
  FormattedAnalysisOutput,
  formatCleanPlainText,
} from './components/FormattedAnalysisOutput';
import { parseApiResponse } from './utils/apiClient';
import { extractDocumentForAnalysis } from './utils/documentExtractor';

const STORAGE_DOCS_KEY = 'documind_documents_v1';
const STORAGE_HISTORY_KEY = 'documind_history_v1';
const STORAGE_SETTINGS_KEY = 'documind_settings_v1';
const MAX_FILE_BYTES = 50 * 1024 * 1024;

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function parseSectionFromLocation(): NavSection {
  try {
    const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
    if (
      hash === 'history' ||
      hash === 'library' ||
      hash === 'settings' ||
      hash === 'about' ||
      hash === 'privacy' ||
      hash === 'home'
    ) {
      return hash;
    }
    const pathSeg = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (
      pathSeg === 'history' ||
      pathSeg === 'library' ||
      pathSeg === 'settings' ||
      pathSeg === 'about' ||
      pathSeg === 'privacy'
    ) {
      return pathSeg;
    }
  } catch {
    // ignore URL access errors
  }
  return 'home';
}

export default function App() {
  const [navStack, setNavStack] = useState<NavSection[]>(() => {
    const initial = parseSectionFromLocation();
    return initial === 'home' ? ['home'] : ['home', initial];
  });
  const [forwardStack, setForwardStack] = useState<NavSection[]>([]);
  const activeNav = navStack[navStack.length - 1];
  const canGoBack = navStack.length > 1 || activeNav !== 'home';
  const canGoForward = forwardStack.length > 0;

  const syncUrl = (section: NavSection, replace = false) => {
    try {
      const nextUrl = section === 'home' ? '/' : `/${section}`;
      if (window.location.pathname !== nextUrl) {
        if (replace) {
          window.history.replaceState({ section }, '', nextUrl);
        } else {
          window.history.pushState({ section }, '', nextUrl);
        }
      }
    } catch {
      // ignore history API errors in sandboxed frames
    }
  };

  const scrollToTop = () => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateTo = (section: NavSection) => {
    scrollToTop();
    if (activeNav === section) return;
    setNavStack((prev) => [...prev, section]);
    setForwardStack([]);
    syncUrl(section);
  };

  const goBack = () => {
    scrollToTop();
    if (navStack.length > 1) {
      const current = navStack[navStack.length - 1];
      const nextStack = navStack.slice(0, -1);
      setNavStack(nextStack);
      setForwardStack((prev) => [current, ...prev]);
      syncUrl(nextStack[nextStack.length - 1]);
    } else if (activeNav !== 'home') {
      setForwardStack((prev) => [activeNav, ...prev]);
      setNavStack(['home']);
      syncUrl('home');
    }
  };

  const goForward = () => {
    if (forwardStack.length === 0) return;
    scrollToTop();
    const [nextSection, ...rest] = forwardStack;
    setForwardStack(rest);
    setNavStack((prev) => [...prev, nextSection]);
    syncUrl(nextSection);
  };
  const [documents, setDocuments] = useState<StoredDocument[]>(() =>
    loadFromStorage<StoredDocument[]>(STORAGE_DOCS_KEY, [])
  );
  const [history, setHistory] = useState<HistoryItem[]>(() =>
    loadFromStorage<HistoryItem[]>(STORAGE_HISTORY_KEY, [])
  );
  const [settings, setSettings] = useState<AppSettings>(() =>
    loadFromStorage<AppSettings>(STORAGE_SETTINGS_KEY, {
      theme: 'light',
      responseDepth: 'detailed',
      autoSaveHistory: true,
    })
  );

  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractStatus, setExtractStatus] = useState<string>('');
  const [extractPercent, setExtractPercent] = useState<number>(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<{
    mode: AnalysisMode;
    prompt: string;
    answer: string;
    documentName: string;
  } | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const mainRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const promptInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const activeDocument =
    documents.find((d) => d.id === activeDocumentId) || null;

  useEffect(() => {
    const handlePopState = () => {
      const target = parseSectionFromLocation();
      setNavStack((prev) => {
        if (prev[prev.length - 1] === target) return prev;
        return target === 'home' ? ['home'] : ['home', target];
      });
    };

    const handleGlobalKeys = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goForward();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleGlobalKeys);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleGlobalKeys);
    };
  });

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      const compactDocs = documents.slice(0, 20).map((doc) => ({
        ...doc,
        base64Data: undefined,
        textContent: doc.textContent ? doc.textContent.slice(0, 60000) : undefined,
      }));
      localStorage.setItem(STORAGE_DOCS_KEY, JSON.stringify(compactDocs));
    } catch {
      // ignore storage quota errors for large documents
    }
  }, [documents]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignore storage quota errors
    }
  }, [history]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const file = fileList[0];
    setAnalysisError(null);

    if (file.size > MAX_FILE_BYTES) {
      setAnalysisError('File exceeds the 50MB maximum upload limit.');
      return;
    }

    setIsExtracting(true);
    setExtractStatus('Reading document...');
    setExtractPercent(5);

    try {
      const extracted = await extractDocumentForAnalysis(file, (status, pct) => {
        setExtractStatus(status);
        if (typeof pct === 'number') {
          setExtractPercent(pct);
        }
      });

      const newDoc: StoredDocument = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        size: file.size,
        mimeType: extracted.mimeType,
        uploadedAt: Date.now(),
        textContent: extracted.textContent,
        base64Data: extracted.base64Data,
        previewSnippet: extracted.previewSnippet || `${file.name} (${formatBytes(file.size)})`,
      };

      setDocuments((prev) => [newDoc, ...prev]);
      setActiveDocumentId(newDoc.id);
      navigateTo('home');
      setAnalysisResult(null);
    } catch (err: unknown) {
      setAnalysisError(
        err instanceof Error
          ? err.message
          : 'Could not read the selected file. Try PDF, DOCX, TXT, CSV, or MD.'
      );
    } finally {
      setIsExtracting(false);
      setExtractStatus('');
      setExtractPercent(0);
    }
  };

  const runAnalysis = async (mode: AnalysisMode, customPrompt?: string) => {
    if (isExtracting) {
      setAnalysisError('Please wait while your document finishes processing.');
      return;
    }

    const queryText = (customPrompt ?? prompt).trim();

    if (!activeDocument && !queryText) {
      if (mode === 'questions') {
        promptInputRef.current?.focus();
        return;
      }
      setAnalysisError(
        'Upload a document or enter a question in the prompt bar to get started.'
      );
      promptInputRef.current?.focus();
      return;
    }

    setIsAnalyzing(true);
    setAnalysisError(null);

    const displayPrompt =
      queryText ||
      (mode === 'summarize'
        ? `Summarize ${activeDocument?.name || 'document'}`
        : mode === 'questions'
          ? `Key questions & answers for ${activeDocument?.name || 'document'}`
          : mode === 'extract'
            ? `Extract structured info from ${activeDocument?.name || 'document'}`
            : `Get insights from ${activeDocument?.name || 'document'}`);

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: queryText,
          mode,
          depth: settings.responseDepth,
          document: activeDocument
            ? {
                name: activeDocument.name,
                mimeType: activeDocument.mimeType,
                textContent: activeDocument.textContent,
                base64Data: activeDocument.base64Data,
              }
            : null,
        }),
      });

      const data = await parseApiResponse<{ answer?: string; error?: string }>(res);

      if (!res.ok || !data.answer) {
        throw new Error(data.error || 'Unable to analyze right now.');
      }

      const resultObj = {
        mode,
        prompt: displayPrompt,
        answer: data.answer,
        documentName: activeDocument?.name || 'Direct Question',
      };

      setAnalysisResult(resultObj);

      if (settings.autoSaveHistory) {
        const entry: HistoryItem = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          documentId: activeDocument?.id || null,
          documentName: resultObj.documentName,
          mode,
          prompt: displayPrompt,
          response: data.answer,
          createdAt: Date.now(),
        };
        setHistory((prev) => [entry, ...prev]);
      }

      if (mode === 'chat') {
        setPrompt('');
      }
    } catch (err: unknown) {
      setAnalysisError(
        err instanceof Error ? err.message : 'An unexpected error occurred.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleCopyAnswer = async () => {
    if (!analysisResult) return;
    const cleanText = formatCleanPlainText(analysisResult.answer);
    try {
      await navigator.clipboard.writeText(cleanText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = cleanText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      } catch {
        // ignore clipboard fallback failure
      }
    }
  };

  const handleDownloadAnswer = () => {
    if (!analysisResult) return;
    const cleanBody = formatCleanPlainText(analysisResult.answer);
    const fullText = [
      `DocuMinds — ${analysisResult.mode.toUpperCase()}`,
      `Document: ${analysisResult.documentName}`,
      `Query: ${analysisResult.prompt}`,
      '',
      cleanBody,
    ].join('\n');

    const safeBase = analysisResult.documentName
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();
    const fileName = `documinds-${analysisResult.mode}${safeBase ? `-${safeBase}` : ''}.txt`;

    const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 1800);
  };

  const handleFooterFeature = (mode: Exclude<AnalysisMode, 'chat'>) => {
    const wasAway = activeNav !== 'home';
    navigateTo('home');
    setTimeout(
      () => {
        if (mode === 'questions' && !activeDocument && !prompt.trim()) {
          promptInputRef.current?.focus();
          return;
        }
        void runAnalysis(mode);
      },
      wasAway ? 80 : 10
    );
  };

  return (
    <div className="flex min-h-dvh w-full overflow-x-hidden bg-white text-[#0F172A] dark:bg-[#0B1221] dark:text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.md,.csv,.json,.docx,.doc,image/*,.png,.jpg,.jpeg,.webp,audio/*,.mp3,.wav,.m4a,.ogg"
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Main Content Viewport */}
      <main
        ref={mainRef}
        className="relative flex min-h-dvh w-full flex-1 flex-col overflow-x-hidden overflow-y-auto"
      >
        <SilkyWaveBackdrop />

        {/* Responsive Top Header Bar */}
        <header className="relative z-30 flex w-full shrink-0 items-center justify-between px-4 pt-3.5 pb-1 sm:px-6 sm:pt-4">
          {/* Top-Left Brand Mark */}
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex min-h-[40px] items-center gap-2 rounded-lg px-1.5 py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:gap-2.5"
          >
            <SidebarBrandMark className="h-[28px] w-[28px] sm:h-[30px] sm:w-[30px]" />
            <span className="font-display text-[15.5px] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-white whitespace-nowrap sm:text-[16px]">
              DocuMinds
            </span>
          </button>

          {/* Top-Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search documents and history"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#334155] transition-colors hover:bg-white/70 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white sm:h-9 sm:w-9"
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </button>

            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({
                  ...prev,
                  theme: prev.theme === 'light' ? 'dark' : 'light',
                }))
              }
              aria-label="Toggle light and dark theme"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#1E293B] transition-colors hover:bg-white/70 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-200 dark:hover:bg-slate-800/70 dark:hover:text-white sm:h-9 sm:w-9"
            >
              <HalfMoonThemeIcon className="h-[18px] w-[18px]" />
            </button>

            {/* 3-line Floating Menu Toggle */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Open navigation menu"
                aria-expanded={menuOpen}
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#1E293B] transition-colors hover:bg-white/70 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-200 dark:hover:bg-slate-800/70 dark:hover:text-white sm:h-9 sm:w-9"
              >
                <Menu className="h-[19px] w-[19px]" strokeWidth={2} />
              </button>

              {menuOpen && (
                <nav
                  aria-label="Floating navigation"
                  className="absolute top-11 right-0 z-40 w-56 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-[0_14px_38px_-10px_rgba(15,23,42,0.18)] backdrop-blur-md dark:border-slate-700/90 dark:bg-slate-900/95"
                >
                  {(canGoBack || canGoForward) && (
                    <div className="mb-1 flex items-center gap-1 border-b border-slate-100 pb-1.5 dark:border-slate-800">
                      <button
                        type="button"
                        disabled={!canGoBack}
                        onClick={() => {
                          goBack();
                          setMenuOpen(false);
                        }}
                        className="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium text-[#334155] transition-colors hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Back</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canGoForward}
                        onClick={() => {
                          goForward();
                          setMenuOpen(false);
                        }}
                        className="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium text-[#334155] transition-colors hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <span>Forward</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {(
                    [
                      { id: 'home', label: 'Home', icon: Home },
                      { id: 'history', label: 'History', icon: History, count: history.length },
                      { id: 'library', label: 'Library', icon: Folder, count: documents.length },
                      { id: 'settings', label: 'Settings', icon: Settings },
                      { id: 'about', label: 'About Us', icon: Info },
                      { id: 'privacy', label: 'Privacy Policy', icon: ShieldCheck },
                    ] as Array<{
                      id: NavSection;
                      label: string;
                      icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
                      count?: number;
                    }>
                  ).map((item) => {
                    const Icon = item.icon;
                    const isActive = activeNav === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          navigateTo(item.id);
                          setMenuOpen(false);
                        }}
                        className={`flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                          isActive
                            ? 'bg-blue-50 font-semibold text-[#1C6BFF] dark:bg-blue-950/60 dark:text-blue-400'
                            : 'font-medium text-[#334155] hover:bg-slate-100/80 hover:text-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon
                            className="h-[17px] w-[17px] shrink-0"
                            strokeWidth={isActive ? 2.1 : 1.75}
                          />
                          <span className="whitespace-nowrap">{item.label}</span>
                        </span>
                        {typeof item.count === 'number' && item.count > 0 && (
                          <span className="font-mono-tabular rounded-full bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#475569] dark:bg-slate-800 dark:text-slate-300">
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  <div className="mt-1 border-t border-slate-100 pt-1 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setSearchOpen(true);
                      }}
                      className="flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13.5px] font-medium text-[#334155] transition-colors hover:bg-slate-100/80 hover:text-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
                    >
                      <span className="flex items-center gap-3">
                        <Search className="h-[16px] w-[16px] shrink-0" strokeWidth={1.85} />
                        <span>Search</span>
                      </span>
                      <span className="font-mono-tabular text-[10.5px] text-[#64748B] dark:text-slate-400">
                        ⌘K
                      </span>
                    </button>
                  </div>
                </nav>
              )}
            </div>
          </div>
        </header>

        {/* Active View Content */}
        <div className="relative z-10 flex w-full flex-1 flex-col">
          {activeNav === 'home' && (
            <div className="flex flex-1 flex-col items-center justify-center px-4 pt-4 pb-8 sm:px-6 sm:py-8">
              {/* Hero Icon */}
              <HeroDocSparkleIcon className="h-16 w-16 sm:h-[72px] sm:w-[72px]" />

              {/* Brand Title */}
              <h1 className="mt-2 font-display text-[38px] font-bold leading-[1.06] tracking-[-0.03em] sm:mt-2.5 sm:text-[50px] md:text-[54px]">
                <span className="text-[#0B1221] dark:text-white">Docu</span>
                <span className="bg-gradient-to-r from-[#1A65FF] to-[#2B7AFF] bg-clip-text text-transparent">
                  Minds
                </span>
              </h1>

              {/* Subtitle */}
              <p className="mt-1.5 text-center text-[17px] font-medium tracking-[-0.01em] text-[#1E293B] dark:text-slate-200 sm:text-[20px]">
                Your AI Document Assistant
              </p>

              {/* Description */}
              <p className="mt-1.5 max-w-[300px] text-center text-[13.5px] leading-snug text-[#475569] dark:text-slate-400 sm:max-w-none sm:text-[15px]">
                Upload documents, ask questions, get instant insights.
              </p>

              {/* Upload Dropzone Card */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFilesSelected(e.dataTransfer.files);
                }}
                className={`mt-5 w-full max-w-[590px] rounded-[20px] border-[1.5px] border-dashed px-5 py-5 text-center backdrop-blur-sm transition-all duration-150 sm:mt-6 sm:rounded-[22px] sm:px-8 sm:py-6 ${
                  isDragging
                    ? 'border-[#1C6BFF] bg-blue-50/90 shadow-[0_14px_38px_-10px_rgba(28,107,255,0.2)] dark:bg-blue-950/40'
                    : 'border-[#CBD5E1]/95 bg-white/95 shadow-[0_14px_38px_-12px_rgba(37,99,235,0.08)] dark:border-slate-700 dark:bg-slate-900/90'
                }`}
              >
                {isExtracting ? (
                  <div className="flex flex-col items-center py-2">
                    <Loader2 className="h-7 w-7 animate-spin text-[#1C6BFF]" />
                    <p className="mt-2.5 text-[13.5px] font-medium text-[#0F172A] dark:text-white">
                      {extractStatus || 'Processing document...'}
                    </p>
                    <div className="mt-2.5 h-1.5 w-full max-w-[260px] overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#2573FF] to-[#135EF8] transition-all duration-200"
                        style={{ width: `${Math.max(8, extractPercent)}%` }}
                      />
                    </div>
                  </div>
                ) : !activeDocument ? (
                  <div className="flex flex-col items-center">
                    <CloudUploadBlueIcon className="h-8 w-10 sm:h-9 sm:w-11" />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-3 inline-flex min-h-[42px] items-center justify-center rounded-full bg-gradient-to-b from-[#2573FF] to-[#135EF8] px-7 py-2.5 text-[14.5px] font-medium text-white shadow-[0_6px_18px_-4px_rgba(26,102,255,0.45)] transition-all hover:brightness-105 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 whitespace-nowrap"
                    >
                      Upload Document
                    </button>
                    <p className="mt-3 text-[11.5px] text-[#64748B] dark:text-slate-400 sm:text-[12px]">
                      Supports PDF, DOCX, TXT, Images &amp; more &nbsp;•&nbsp; Max 50MB
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <div className="flex max-w-full flex-wrap items-center justify-center gap-2 text-[#0F172A] dark:text-white">
                      <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600 sm:h-5 sm:w-5" />
                      <FileText className="h-4.5 w-4.5 shrink-0 text-[#1C6BFF] sm:h-5 sm:w-5" />
                      <span className="max-w-[200px] truncate text-[14px] font-semibold sm:max-w-[340px] sm:text-[14.5px]">
                        {activeDocument.name}
                      </span>
                      <span className="font-mono-tabular text-xs text-[#64748B] dark:text-slate-400">
                        {formatBytes(activeDocument.size)}
                      </span>
                    </div>
                    <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-gradient-to-b from-[#2573FF] to-[#135EF8] px-5 py-2 text-[13px] font-medium text-white shadow-sm transition-all hover:brightness-105"
                      >
                        Replace Document
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDocumentId(null);
                          setAnalysisResult(null);
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-[13px] font-medium text-[#475569] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        <X className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* "or" Divider */}
              <div className="my-3.5 flex w-full max-w-[320px] items-center gap-3 sm:max-w-[400px]">
                <div className="h-px flex-1 bg-slate-300/60 dark:bg-slate-700/60" />
                <span className="text-[12.5px] text-[#64748B] dark:text-slate-400">
                  or
                </span>
                <div className="h-px flex-1 bg-slate-300/60 dark:bg-slate-700/60" />
              </div>

              {/* Prompt Input Pill */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAnalysis('chat');
                }}
                className="flex h-[52px] w-full max-w-[740px] items-center gap-2.5 rounded-full bg-white pl-4 pr-2 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08),0_0_0_1px_rgba(226,232,240,0.85)] transition-shadow focus-within:shadow-[0_14px_34px_-8px_rgba(28,107,255,0.16),0_0_0_1.5px_rgba(28,107,255,0.45)] dark:bg-slate-900 dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.45),0_0_0_1px_rgba(51,65,85,0.85)] sm:h-[58px] sm:gap-3.5 sm:pl-5 sm:pr-2.5"
              >
                <PromptChatIcon className="h-5 w-5 shrink-0 text-[#64748B] dark:text-slate-400" />
                <input
                  ref={promptInputRef}
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ask anything about your document..."
                  className="min-w-0 flex-1 bg-transparent text-[14px] text-[#1E293B] placeholder:text-[#64748B] focus:outline-none dark:text-white dark:placeholder:text-slate-400 sm:text-[14.5px]"
                />
                <button
                  type="submit"
                  disabled={isAnalyzing || isExtracting}
                  aria-label="Send prompt"
                  className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2B76FF] to-[#155DFC] text-white shadow-[0_4px_12px_rgba(29,107,255,0.35)] transition-transform hover:scale-[1.04] active:scale-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:h-[40px] sm:w-[40px]"
                >
                  {isAnalyzing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4 -translate-x-[0.5px] translate-y-[0.5px]" />
                  )}
                </button>
              </form>

              {/* 4 Quick Action Buttons (2x2 grid on phones, single row on tablets/desktops) */}
              <div className="mt-4 grid w-full max-w-[420px] grid-cols-2 gap-2.5 sm:mt-4.5 sm:flex sm:w-auto sm:max-w-none sm:flex-wrap sm:items-center sm:justify-center sm:gap-3">
                <button
                  type="button"
                  disabled={isAnalyzing || isExtracting}
                  onClick={() => void runAnalysis('summarize')}
                  className="flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-white/95 px-3.5 py-2.5 text-[13px] font-medium text-[#1E293B] shadow-[0_6px_18px_-6px_rgba(15,23,42,0.08),0_0_0_1px_rgba(226,232,240,0.85)] transition-all hover:bg-white hover:shadow-[0_8px_20px_-6px_rgba(37,99,235,0.16)] active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 dark:bg-slate-900/95 dark:text-slate-200 dark:shadow-[0_0_0_1px_rgba(51,65,85,0.85)] sm:px-5"
                >
                  <Zap className="h-4 w-4 shrink-0 fill-[#1D6BFF] text-[#1D6BFF]" />
                  <span>Summarize</span>
                </button>

                <button
                  type="button"
                  disabled={isAnalyzing || isExtracting}
                  onClick={() => void runAnalysis('questions')}
                  className="flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-white/95 px-3.5 py-2.5 text-[13px] font-medium text-[#1E293B] shadow-[0_6px_18px_-6px_rgba(15,23,42,0.08),0_0_0_1px_rgba(226,232,240,0.85)] transition-all hover:bg-white hover:shadow-[0_8px_20px_-6px_rgba(37,99,235,0.16)] active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 dark:bg-slate-900/95 dark:text-slate-200 dark:shadow-[0_0_0_1px_rgba(51,65,85,0.85)] sm:px-5"
                >
                  <Search className="h-4 w-4 shrink-0 text-[#1D6BFF]" strokeWidth={2.2} />
                  <span>Ask Questions</span>
                </button>

                <button
                  type="button"
                  disabled={isAnalyzing || isExtracting}
                  onClick={() => void runAnalysis('extract')}
                  className="flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-white/95 px-3.5 py-2.5 text-[13px] font-medium text-[#1E293B] shadow-[0_6px_18px_-6px_rgba(15,23,42,0.08),0_0_0_1px_rgba(226,232,240,0.85)] transition-all hover:bg-white hover:shadow-[0_8px_20px_-6px_rgba(37,99,235,0.16)] active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 dark:bg-slate-900/95 dark:text-slate-200 dark:shadow-[0_0_0_1px_rgba(51,65,85,0.85)] sm:px-5"
                >
                  <ExtractDocIcon className="h-4 w-4 shrink-0" />
                  <span>Extract Info</span>
                </button>

                <button
                  type="button"
                  disabled={isAnalyzing || isExtracting}
                  onClick={() => void runAnalysis('insights')}
                  className="flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-white/95 px-3.5 py-2.5 text-[13px] font-medium text-[#1E293B] shadow-[0_6px_18px_-6px_rgba(15,23,42,0.08),0_0_0_1px_rgba(226,232,240,0.85)] transition-all hover:bg-white hover:shadow-[0_8px_20px_-6px_rgba(37,99,235,0.16)] active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 dark:bg-slate-900/95 dark:text-slate-200 dark:shadow-[0_0_0_1px_rgba(51,65,85,0.85)] sm:px-5"
                >
                  <InsightsBarsIcon className="h-4 w-4 shrink-0" />
                  <span>Get Insights</span>
                </button>
              </div>

              {/* Error Feedback */}
              {analysisError && (
                <div className="mt-4 flex w-full max-w-[740px] items-start justify-between gap-2.5 rounded-2xl border border-red-200 bg-red-50/95 px-3.5 py-3 text-[13px] text-red-700 shadow-sm dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 sm:mt-5 sm:items-center sm:gap-3 sm:px-4 sm:text-sm">
                  <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center sm:gap-2.5">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" />
                    <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                      {analysisError}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAnalysisError(null)}
                    aria-label="Dismiss error"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-red-100 dark:hover:bg-red-900/50"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Analysis Output Card (only rendered when user triggers an action) */}
              {analysisResult && (
                <div className="mt-4 w-full max-w-[740px] overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-[0_14px_38px_-12px_rgba(15,23,42,0.1)] backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/95 sm:mt-6 sm:p-6">
                  <div className="mb-3.5 flex flex-col gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800 sm:mb-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-xs text-[#64748B] dark:text-slate-400">
                          <span className="font-semibold text-[#1C6BFF] capitalize">
                            {analysisResult.mode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="min-w-0 truncate">{analysisResult.documentName}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAnalysisResult(null)}
                          aria-label="Close analysis result"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white sm:hidden"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="mt-1 break-words [overflow-wrap:anywhere] text-[14.5px] font-semibold leading-snug text-[#0F172A] dark:text-white sm:mt-0.5 sm:text-[15px]">
                        {analysisResult.prompt}
                      </div>
                    </div>
                    <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto sm:gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAnalysisResult(null);
                          if (navStack.length > 1) {
                            goBack();
                          }
                        }}
                        className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-[#334155] shadow-2xs transition-colors hover:border-[#1C6BFF] hover:text-[#1C6BFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500 sm:min-h-[36px] sm:rounded-lg sm:py-1.5"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Back</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyAnswer()}
                        className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#334155] shadow-2xs transition-colors hover:border-[#1C6BFF] hover:text-[#1C6BFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500 sm:min-h-[36px] sm:flex-initial sm:rounded-lg sm:py-1.5"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadAnswer}
                        className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#334155] shadow-2xs transition-colors hover:border-[#1C6BFF] hover:text-[#1C6BFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500 sm:min-h-[36px] sm:flex-initial sm:rounded-lg sm:py-1.5"
                      >
                        {downloaded ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <Download className="h-3.5 w-3.5" />
                            <span>Download</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAnalysisResult(null)}
                        aria-label="Close analysis result"
                        className="hidden h-9 w-9 items-center justify-center rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white sm:flex"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <FormattedAnalysisOutput content={analysisResult.answer} />
                </div>
              )}
            </div>
          )}

          {activeNav === 'history' && (
            <HistoryView
              history={history}
              libraryCount={documents.length}
              canGoForward={canGoForward}
              onOpenItem={(item) => {
                if (item.documentId) {
                  setActiveDocumentId(item.documentId);
                }
                setAnalysisResult({
                  mode: item.mode,
                  prompt: item.prompt,
                  answer: item.response,
                  documentName: item.documentName,
                });
                navigateTo('home');
              }}
              onDeleteItem={(id) =>
                setHistory((prev) => prev.filter((item) => item.id !== id))
              }
              onGoHome={() => navigateTo('home')}
              onBack={goBack}
              onForward={goForward}
              onNavigate={navigateTo}
            />
          )}

          {activeNav === 'library' && (
            <LibraryView
              documents={documents}
              historyCount={history.length}
              canGoForward={canGoForward}
              activeDocumentId={activeDocumentId}
              onSelectDocument={(doc) => {
                setActiveDocumentId(doc.id);
                setAnalysisResult(null);
                navigateTo('home');
              }}
              onDeleteDocument={(id) => {
                setDocuments((prev) => prev.filter((d) => d.id !== id));
                if (activeDocumentId === id) {
                  setActiveDocumentId(null);
                }
              }}
              onTriggerUpload={() => fileInputRef.current?.click()}
              onBack={goBack}
              onForward={goForward}
              onNavigate={navigateTo}
            />
          )}

          {activeNav === 'settings' && (
            <SettingsView
              settings={settings}
              historyCount={history.length}
              libraryCount={documents.length}
              canGoForward={canGoForward}
              onUpdateSettings={(patch) =>
                setSettings((prev) => ({ ...prev, ...patch }))
              }
              onClearHistory={() => setHistory([])}
              onClearLibrary={() => {
                setDocuments([]);
                setActiveDocumentId(null);
              }}
              onBack={goBack}
              onForward={goForward}
              onNavigate={navigateTo}
            />
          )}

          {activeNav === 'about' && (
            <AboutView
              historyCount={history.length}
              libraryCount={documents.length}
              canGoForward={canGoForward}
              onBack={goBack}
              onForward={goForward}
              onNavigate={navigateTo}
              onGoHome={() => navigateTo('home')}
            />
          )}

          {activeNav === 'privacy' && (
            <PrivacyPolicyView
              historyCount={history.length}
              libraryCount={documents.length}
              canGoForward={canGoForward}
              onBack={goBack}
              onForward={goForward}
              onNavigate={navigateTo}
            />
          )}
        </div>

        {/* Structured Website Footer */}
        <footer className="relative z-20 mt-auto w-full shrink-0 border-t border-slate-200/80 bg-white/75 backdrop-blur-sm dark:border-slate-800/80 dark:bg-slate-900/75">
          <div className="mx-auto w-full max-w-[1040px] px-5 pt-10 pb-8 sm:px-8 sm:pt-12 sm:pb-9">
            <div className="grid grid-cols-1 gap-8 md:grid-cols-12 md:gap-10">
              {/* Brand & Tagline Column */}
              <div className="md:col-span-6 lg:col-span-6">
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="inline-flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <SidebarBrandMark className="h-[28px] w-[28px] sm:h-[30px] sm:w-[30px]" />
                  <span className="font-display text-[19px] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-white">
                    DocuMinds
                  </span>
                </button>
                <p className="mt-3 max-w-[330px] text-[13.5px] leading-[1.6] text-[#475569] dark:text-slate-400">
                  Documents without barriers.
                  <br />
                  A smarter way to summarize, extract, ask questions and gain instant insights.
                </p>
              </div>

              {/* Navigate & Features Columns (Resources removed, Privacy Policy moved to Navigate) */}
              <div className="grid grid-cols-2 gap-8 md:col-span-6 lg:col-span-6 md:justify-items-start">
                <div className="w-full">
                  <h2 className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                    Navigate
                  </h2>
                  <ul className="mt-3 space-y-2 text-[13.5px] text-[#475569] dark:text-slate-400">
                    {(
                      [
                        { id: 'home', label: 'Home' },
                        { id: 'history', label: 'History' },
                        { id: 'library', label: 'Library' },
                        { id: 'settings', label: 'Settings' },
                        { id: 'about', label: 'About Us' },
                        { id: 'privacy', label: 'Privacy Policy' },
                      ] as Array<{ id: NavSection; label: string }>
                    ).map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => navigateTo(item.id)}
                          className={`text-left transition-colors hover:text-[#1C6BFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                            activeNav === item.id
                              ? 'font-semibold text-[#1C6BFF] dark:text-blue-400'
                              : ''
                          }`}
                        >
                          {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="w-full">
                  <h2 className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                    Features
                  </h2>
                  <ul className="mt-3 space-y-2 text-[13.5px] text-[#475569] dark:text-slate-400">
                    {(
                      [
                        { mode: 'summarize', label: 'Summarize' },
                        { mode: 'questions', label: 'Ask Questions' },
                        { mode: 'extract', label: 'Extract Info' },
                        { mode: 'insights', label: 'Get Insights' },
                      ] as Array<{ mode: Exclude<AnalysisMode, 'chat'>; label: string }>
                    ).map((item) => (
                      <li key={item.mode}>
                        <button
                          type="button"
                          onClick={() => handleFooterFeature(item.mode)}
                          className="text-left transition-colors hover:text-[#1C6BFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* Divider & Bottom Copyright Row */}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/80 pt-6 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#475569] dark:text-slate-400">
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="inline-flex items-center gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <SidebarBrandMark className="h-[22px] w-[22px]" />
                  <span className="font-display text-[15px] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-white">
                    DocuMinds
                  </span>
                </button>
                <span aria-hidden="true" className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
                <span>© 2026 DocuMinds. All rights reserved.</span>
              </div>

              <button
                type="button"
                onClick={scrollToTop}
                aria-label="Back to top"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#1C6BFF] transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <SparkleAccentIcon className="h-5 w-5" />
              </button>
            </div>
          </div>
        </footer>
      </main>

      <SearchModal
        open={searchOpen}
        query={searchQuery}
        onQueryChange={setSearchQuery}
        onClose={() => setSearchOpen(false)}
        documents={documents}
        history={history}
        onSelectDocument={(doc) => {
          setActiveDocumentId(doc.id);
          setAnalysisResult(null);
          navigateTo('home');
        }}
        onOpenHistoryItem={(item) => {
          if (item.documentId) {
            setActiveDocumentId(item.documentId);
          }
          setAnalysisResult({
            mode: item.mode,
            prompt: item.prompt,
            answer: item.response,
            documentName: item.documentName,
          });
          navigateTo('home');
        }}
      />
    </div>
  );
}
