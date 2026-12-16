import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import { parseApiResponse } from './apiClient';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MAX_TRANSPORT_CHARS = 96000;
const RAW_AUDIO_DIRECT_LIMIT_BYTES = 3.5 * 1024 * 1024;
const AUDIO_CHUNK_SECONDS = 90;

export interface ExtractedDocumentPayload {
  mimeType: string;
  textContent?: string;
  base64Data?: string;
  previewSnippet: string;
  truncatedFromLength?: number;
}

export type ProgressCallback = (status: string, percent?: number) => void;

export function condenseLargeText(
  rawText: string,
  maxChars: number = MAX_TRANSPORT_CHARS
): { text: string; wasSampled: boolean } {
  const cleaned = rawText
    .replace(/\u0000/g, ' ')
    .replace(/[ \t]{3,}/g, '  ')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();

  if (cleaned.length <= maxChars) {
    return { text: cleaned, wasSampled: false };
  }

  const segmentCount = 6;
  const markerOverhead = 120;
  const segmentSize = Math.floor((maxChars - segmentCount * markerOverhead) / segmentCount);
  const step = Math.floor((cleaned.length - segmentSize) / (segmentCount - 1));

  const parts: string[] = [];
  for (let i = 0; i < segmentCount; i++) {
    const start = i === segmentCount - 1 ? cleaned.length - segmentSize : i * step;
    const slice = cleaned.slice(Math.max(0, start), Math.max(0, start) + segmentSize).trim();
    const pctStart = Math.round((start / cleaned.length) * 100);
    parts.push(`[Document Section ~${pctStart}%]\n${slice}`);
  }

  return {
    text: parts.join('\n\n---\n\n'),
    wasSampled: true,
  };
}

async function extractTextFromPdfFile(
  file: File,
  onProgress?: ProgressCallback
): Promise<string> {
  onProgress?.('Loading PDF document...', 5);
  const buffer = await file.arrayBuffer();
  const data = new Uint8Array(buffer);

  let pdfDoc: pdfjsLib.PDFDocumentProxy;
  try {
    pdfDoc = await pdfjsLib.getDocument({ data: data.slice() }).promise;
  } catch {
    pdfDoc = await pdfjsLib.getDocument({
      data: data.slice(),
      disableWorker: true,
    } as Parameters<typeof pdfjsLib.getDocument>[0]).promise;
  }

  const totalPages = pdfDoc.numPages;
  const pageTexts: string[] = [];
  let totalCharsCollected = 0;
  const maxExtractChars = 600000;

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const content = await page.getTextContent();
    const strings: string[] = [];

    for (const item of content.items) {
      if ('str' in item && typeof item.str === 'string' && item.str.trim()) {
        strings.push(item.str);
      }
    }

    const pageStr = strings.join(' ').trim();
    if (pageStr) {
      pageTexts.push(`[Page ${pageNum}]\n${pageStr}`);
      totalCharsCollected += pageStr.length;
    }

    if (pageNum === totalPages || pageNum % 5 === 0) {
      const pct = Math.min(95, Math.round((pageNum / totalPages) * 90) + 5);
      onProgress?.(`Extracting PDF page ${pageNum} of ${totalPages}...`, pct);
    }

    page.cleanup();

    // If a 40MB PDF has massive text volume, avoid OOM in browser tabs
    if (totalCharsCollected >= maxExtractChars && pageNum < totalPages) {
      // Sample remaining pages evenly
      const remainingStep = Math.max(2, Math.floor((totalPages - pageNum) / 15));
      for (let samplePage = pageNum + remainingStep; samplePage <= totalPages; samplePage += remainingStep) {
        const sp = await pdfDoc.getPage(samplePage);
        const sc = await sp.getTextContent();
        const sStrings: string[] = [];
        for (const item of sc.items) {
          if ('str' in item && typeof item.str === 'string' && item.str.trim()) {
            sStrings.push(item.str);
          }
        }
        const sStr = sStrings.join(' ').trim();
        if (sStr) {
          pageTexts.push(`[Page ${samplePage}]\n${sStr}`);
        }
        sp.cleanup();
      }
      break;
    }
  }

  await pdfDoc.cleanup();
  return pageTexts.join('\n\n').trim();
}

async function extractTextFromDocxFile(
  file: File,
  onProgress?: ProgressCallback
): Promise<string> {
  onProgress?.('Reading Word document...', 25);
  const arrayBuffer = await file.arrayBuffer();
  onProgress?.('Extracting document text...', 65);
  const result = await mammoth.extractRawText({ arrayBuffer });
  return (result.value || '').trim();
}

function encodeWavFromMonoFloat32(samples: Float32Array, sampleRate: number): Blob {
  const numBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + numBytes);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numBytes, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numBytes, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

async function uploadAudioChunkForTranscription(
  blob: Blob,
  fileName: string,
  mimeType: string
): Promise<string> {
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'x-file-name': encodeURIComponent(fileName),
      'x-file-mime': mimeType || 'audio/mpeg',
    },
    body: blob,
  });

  const data = await parseApiResponse<{ text?: string; error?: string }>(res);
  if (!res.ok) {
    throw new Error(data.error || `Audio transcription failed (HTTP ${res.status}).`);
  }
  return (data.text || '').trim();
}

async function extractTranscriptFromAudioFile(
  file: File,
  onProgress?: ProgressCallback
): Promise<string> {
  if (file.size <= RAW_AUDIO_DIRECT_LIMIT_BYTES) {
    onProgress?.('Transcribing audio with OpenRouter...', 45);
    return uploadAudioChunkForTranscription(file, file.name, file.type || 'audio/mpeg');
  }

  onProgress?.('Preparing large audio for chunked transcription...', 15);
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('This browser cannot split large audio files (>16MB) for transcription.');
  }

  const audioCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await audioCtx.decodeAudioData(arrayBuffer);
  } finally {
    await audioCtx.close().catch(() => {});
  }

  const targetRate = 16000;
  const totalOutSamples = Math.ceil(decoded.duration * targetRate);
  const offlineCtx = new OfflineAudioContext(1, totalOutSamples, targetRate);
  const src = offlineCtx.createBufferSource();
  src.buffer = decoded;
  src.connect(offlineCtx.destination);
  src.start(0);
  const resampled = await offlineCtx.startRendering();
  const mono = resampled.getChannelData(0);

  const samplesPerChunk = targetRate * AUDIO_CHUNK_SECONDS;
  const totalChunks = Math.ceil(mono.length / samplesPerChunk);
  const transcripts: string[] = [];

  for (let i = 0; i < totalChunks; i++) {
    const start = i * samplesPerChunk;
    const end = Math.min(mono.length, (i + 1) * samplesPerChunk);
    const slice = mono.subarray(start, end);
    const wavBlob = encodeWavFromMonoFloat32(slice, targetRate);
    const pct = 20 + Math.round(((i + 0.5) / totalChunks) * 75);
    onProgress?.(`Transcribing audio part ${i + 1} of ${totalChunks}...`, pct);
    const partText = await uploadAudioChunkForTranscription(
      wavBlob,
      `${file.name}-part-${i + 1}.wav`,
      'audio/wav'
    );
    if (partText) {
      transcripts.push(partText);
    }
  }

  return transcripts.join(' ').trim();
}

async function compressImageToBase64(
  file: File,
  onProgress?: ProgressCallback
): Promise<{ base64Data: string; mimeType: string }> {
  onProgress?.('Optimizing image for analysis...', 45);
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing canvas unavailable.');
    }
    ctx.drawImage(img, 0, 0, width, height);
    const outMime = file.type === 'image/png' && file.size < 2 * 1024 * 1024 ? 'image/png' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(outMime, 0.85);
    const commaIdx = dataUrl.indexOf(',');
    return {
      base64Data: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      mimeType: outMime,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractDocumentForAnalysis(
  file: File,
  onProgress?: ProgressCallback
): Promise<ExtractedDocumentPayload> {
  const lowerName = file.name.toLowerCase();
  const mimeType = file.type || 'text/plain';

  if (mimeType.startsWith('image/')) {
    const { base64Data, mimeType: outMime } = await compressImageToBase64(file, onProgress);
    onProgress?.('Preparing image for AI analysis...', 95);
    return {
      mimeType: outMime,
      base64Data,
      previewSnippet: `Image file: ${file.name}`,
    };
  }

  const isPdf = mimeType === 'application/pdf' || lowerName.endsWith('.pdf');
  const isDocx =
    mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lowerName.endsWith('.docx');
  const isAudio =
    mimeType.startsWith('audio/') ||
    /\.(mp3|wav|m4a|ogg|flac|webm|aac)$/i.test(lowerName);

  let rawText = '';
  let resolvedMime = mimeType;

  if (isPdf) {
    resolvedMime = 'application/pdf';
    rawText = await extractTextFromPdfFile(file, onProgress);
    if (!rawText) {
      throw new Error(
        'Could not extract selectable text from this PDF (it may contain only scanned images). Please upload a text-based PDF, DOCX, TXT, CSV, or MD file.'
      );
    }
  } else if (isDocx) {
    resolvedMime =
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    rawText = await extractTextFromDocxFile(file, onProgress);
    if (!rawText) {
      throw new Error('Could not extract text from this Word document.');
    }
  } else if (isAudio) {
    resolvedMime = mimeType.startsWith('audio/') ? mimeType : 'audio/mpeg';
    rawText = await extractTranscriptFromAudioFile(file, onProgress);
    if (!rawText) {
      throw new Error('Could not transcribe speech from this audio file.');
    }
  } else {
    onProgress?.('Reading file content...', 35);
    rawText = await file.text();
    if (!rawText.trim()) {
      throw new Error('The uploaded file appears to be empty.');
    }
  }

  onProgress?.('Preparing document for AI analysis...', 98);
  const { text: condensed, wasSampled } = condenseLargeText(rawText);

  return {
    mimeType: resolvedMime,
    textContent: condensed,
    previewSnippet: condensed.slice(0, 180).replace(/\s+/g, ' ').trim(),
    truncatedFromLength: wasSampled ? rawText.length : undefined,
  };
}
