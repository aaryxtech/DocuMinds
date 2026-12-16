export async function parseApiResponse<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (trimmed) {
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      // Non-JSON response received from server or edge proxy
    }
  }

  const lower = trimmed.toLowerCase();

  if (
    res.status === 413 ||
    lower.includes('413') ||
    lower.includes('request entity too large') ||
    lower.includes('payload too large')
  ) {
    throw new Error(
      'File request was too large for the server proxy. Please re-upload the file so DocuMind extracts its text locally before sending.'
    );
  }

  if (
    res.status === 404 ||
    lower.includes('the page could not be found') ||
    lower.includes('the page cannot be found') ||
    lower.includes('cannot post /api')
  ) {
    throw new Error(
      'This URL is serving static files only (no Node backend running for /api/analyze, HTTP 404). Open the live full-stack preview or publish to Cloud Run (npm start) with OPENROUTER_API_KEY configured.'
    );
  }

  if (res.status === 502 || res.status === 503 || res.status === 504) {
    throw new Error(
      `The server temporarily timed out or is restarting (HTTP ${res.status}). Please try again in a moment.`
    );
  }

  if (trimmed.startsWith('<')) {
    throw new Error(
      `Server returned an HTML error page instead of JSON (HTTP ${res.status}). Please try again or upload a smaller section.`
    );
  }

  throw new Error(
    trimmed
      ? `Unexpected server response (HTTP ${res.status}): ${trimmed.slice(0, 140)}`
      : `Empty server response (HTTP ${res.status}).`
  );
}
