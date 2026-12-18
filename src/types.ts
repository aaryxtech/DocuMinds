export type NavSection = 'home' | 'history' | 'library' | 'settings' | 'about' | 'privacy';

export type AnalysisMode = 'summarize' | 'questions' | 'extract' | 'insights' | 'chat';

export interface StoredDocument {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  uploadedAt: number;
  textContent?: string;
  base64Data?: string;
  previewSnippet: string;
}

export interface HistoryItem {
  id: string;
  documentId: string | null;
  documentName: string;
  mode: AnalysisMode;
  prompt: string;
  response: string;
  createdAt: number;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  responseDepth: 'concise' | 'detailed';
  autoSaveHistory: boolean;
}
