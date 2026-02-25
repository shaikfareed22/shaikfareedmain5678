import React, { useRef, useState } from 'react';
import NavBar from './components/NavBar';
import Hero from './components/Hero';
import HowItWorks from './components/HowItWorks';
import Features from './components/Features';
import Demo from './components/Demo';
import Technology from './components/Technology';
import WhyMatters from './components/WhyMatters';
import Testimonials from './components/Testimonials';
import FAQ from './components/FAQ';
import Footer from './components/Footer';
import EarlyAccessForm from './components/EarlyAccessForm';

type AnalysisReport = {
  verdict?: string;
  possible_savings?: number;
  detail?: string;
  error?: string;
  [key: string]: unknown;
};

type UploadResponse = {
  file_path?: string;
  detail?: string;
  error?: string;
};

type FetchResult = {
  base: string;
  res: Response;
  data: unknown;
};

const normalizeApiBase = (url: string) => url.replace(/\/$/, '');

const getGithubDevBackendCandidate = (): string | null => {
  if (typeof window === 'undefined') return null;
  const host = window.location.hostname;
  // Codespaces/GitHub forwarded URLs look like: <id>-5173.app.github.dev
  if (!host.endsWith('.app.github.dev')) return null;
  const maybeBackendHost = host.replace(/-\d+\.app\.github\.dev$/, '-8000.app.github.dev');
  return maybeBackendHost === host ? null : `${window.location.protocol}//${maybeBackendHost}`;
};

const getApiBaseCandidates = (): string[] => {
  const candidates: string[] = [];

  const envBase = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (envBase) candidates.push(normalizeApiBase(envBase));

  const githubDevBackend = getGithubDevBackendCandidate();
  if (githubDevBackend) candidates.push(githubDevBackend);

  // Hosted backend so frontend-only run works without starting local FastAPI.
  candidates.push('https://billscan-api.onrender.com');

  // Keep local proxy as fallback for local full-stack development.
  candidates.push('/api');

  // Deduplicate while preserving order
  return [...new Set(candidates)];
};

const API_BASE_CANDIDATES = getApiBaseCandidates();

const parseResponseData = async (res: Response): Promise<unknown> => {
  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      return await res.json();
    } catch {
      return { detail: 'Invalid JSON response from API.' };
    }
  }

  const text = await res.text();
  return { detail: text || `Non-JSON response (status ${res.status})` };
};

async function fetchJson(path: string, init?: RequestInit): Promise<FetchResult> {
  let lastError: unknown;

  for (const base of API_BASE_CANDIDATES) {
    try {
      const res = await fetch(`${base}${path}`, init);
      const data = await parseResponseData(res);

      // Only accept 2xx. For 404/500 we continue trying other candidates.
      if (!res.ok) {
        lastError = new Error(
          typeof data === 'object' && data !== null && 'detail' in data
            ? String((data as { detail?: unknown }).detail)
            : `Request failed with status ${res.status}`,
        );
        continue;
      }

      return { base, res, data };
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to fetch from all API base URLs');
}

function App() {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openPicker = () => fileRef.current?.click();

  const upload = async (file: File) => {
    try {
      setLoading(true);
      setError(null);
      setReport(null);

      if (!file) throw new Error('No file selected');
      if (file.size > 50 * 1024 * 1024) throw new Error('File too large (max 50 MB)');

      const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/bmp', 'image/tiff', 'application/pdf'];
      if (!validTypes.includes(file.type) && !file.name.match(/\.(jpg|jpeg|png|gif|bmp|tiff|pdf)$/i)) {
        throw new Error('Invalid file type. Use JPG, PNG, PDF, etc.');
      }

      const form = new FormData();
      form.append('file', file, file.name);

      const uploadResp = await fetchJson('/upload-bill', {
        method: 'POST',
        body: form,
      });
      const uploadData = uploadResp.data as UploadResponse;

      if (!uploadData?.file_path) {
        throw new Error('Upload succeeded but no file path returned. Backend error.');
      }

      const analyzeResp = await fetchJson(`/analyze-bill?file_path=${encodeURIComponent(uploadData.file_path)}`, {
        method: 'POST',
      });
      const analysis = analyzeResp.data;

      setReport((analysis && typeof analysis === 'object' ? analysis : {}) as AnalysisReport);
    } catch (e: unknown) {
      const errorMsg = e instanceof Error ? e.message : String(e);
      if (e instanceof TypeError && errorMsg.toLowerCase().includes('failed to fetch')) {
        setError(
          `Cannot connect to backend API. Tried: ${API_BASE_CANDIDATES.join(', ')}. ` +
            'Set VITE_API_BASE_URL to your live backend URL.',
        );
      } else {
        setError(errorMsg);
      }
    } finally {
      setLoading(false);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files && e.target.files[0];
    if (f) upload(f);
  };

  const reportText = report ? JSON.stringify(report, null, 2) : '';

  const getVerdictBadge = () => {
    if (!report) return null;
    const verdict = report.verdict;
    if (!verdict) return null;

    const badgeMap: { [key: string]: { bg: string; text: string; emoji: string } } = {
      GREEN: { bg: 'bg-green-100', text: 'text-green-700', emoji: '🟢' },
      YELLOW: { bg: 'bg-yellow-100', text: 'text-yellow-700', emoji: '🟡' },
      RED: { bg: 'bg-red-100', text: 'text-red-700', emoji: '🔴' },
    };

    const style = badgeMap[verdict] || { bg: 'bg-gray-100', text: 'text-gray-700', emoji: '❓' };
    const savings = typeof report.possible_savings === 'number' ? report.possible_savings : 0;

    return (
      <div className={`${style.bg} ${style.text} p-4 rounded-lg mb-4 border`}>
        <div className="text-lg font-bold mb-2">{style.emoji} Verdict: {verdict}</div>
        <div className="text-sm">
          Possible Savings: <span className="font-semibold">₹{savings}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-white">
      <NavBar />
      <Hero onPick={openPicker} />
      <div className="max-w-3xl mx-auto px-3 sm:px-4 py-4">
        <div className="flex items-center gap-2 sm:gap-3 mb-4">
          {loading && (
            <div className="flex items-center gap-2 text-blue-600 font-medium text-sm sm:text-base">
              <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
              Processing...
            </div>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,.pdf"
          style={{ display: 'none' }}
          onChange={onFileChange}
        />

        {error && (
          <div className="mb-4 p-3 sm:p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs sm:text-sm">
            Error: {error}
          </div>
        )}

        {report != null && (
          <div className="mt-4 bg-gray-50 p-3 sm:p-4 rounded-lg border border-gray-200">
            <h3 className="font-semibold mb-3 text-sm sm:text-base">Analysis Report</h3>
            {getVerdictBadge()}
            <div className="overflow-x-auto">
              <pre className="whitespace-pre-wrap text-xs sm:text-sm max-h-96 overflow-y-auto">{reportText}</pre>
            </div>
          </div>
        )}

        <div className="my-8">
          <EarlyAccessForm />
        </div>
      </div>

      <HowItWorks />
      <Features />
      <Demo />
      <Technology />
      <WhyMatters />
      <Testimonials />
      <FAQ />
      <Footer />
    </div>
  );
}

export default App;
