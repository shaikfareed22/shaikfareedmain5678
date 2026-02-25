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
  [key: string]: unknown;
};

type UploadResponse = {
  file_path?: string;
  detail?: string;
  error?: string;
};

const normalizeApiBase = (url: string) => url.replace(/\/$/, '');

const getApiBaseCandidates = (): string[] => {
  const envBase = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (envBase) {
    const normalized = normalizeApiBase(envBase);
    if (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && normalized.includes('localhost')) {
      return [normalized, '/api', 'https://billscan-api.onrender.com'];
    }
    return [normalized];
  }

  const defaults = ['/api'];
  if (typeof window !== 'undefined' && window.location.hostname.includes('github.dev')) {
    defaults.push('https://billscan-api.onrender.com');
  }
  return defaults;
};

const API_BASE_CANDIDATES = getApiBaseCandidates();

async function fetchJson(path: string, init?: RequestInit) {
  let lastError: unknown;

  for (const base of API_BASE_CANDIDATES) {
    try {
      const res = await fetch(`${base}${path}`, init);
      return { res, data: await res.json(), base };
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
      const uploadRes = uploadResp.res;
      const uploadData = uploadResp.data as UploadResponse;

      if (!uploadRes.ok) {
        throw new Error(uploadData?.detail || uploadData?.error || `Upload failed with status ${uploadRes.status}`);
      }

      if (!uploadData?.file_path) {
        throw new Error('Upload succeeded but no file path returned. Backend error.');
      }

      const analyzeResp = await fetchJson(`/analyze-bill?file_path=${encodeURIComponent(uploadData.file_path)}`, {
        method: 'POST',
      });
      const analyzeRes = analyzeResp.res;
      const analysis = analyzeResp.data;

      if (!analyzeRes.ok) {
        throw new Error(analysis?.detail || `Analysis failed with status ${analyzeRes.status}`);
      }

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
