// The single AI module of the backend (SDD, M8). The rest of the code calls
// only generateSummary(), so the provider can change without touching routes.
//
// - mock: builds a summary from the records without any network call. Used in
//   all tests and CI (NFR-04), and when no API key is set.
// - gemini: calls the Google Gemini API. The key stays on the backend in
//   backend/.env and is never sent to the browser or pushed (NFR-03).

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const REQUEST_TIMEOUT_MS = 30 * 1000;

// Thrown when the AI provider cannot give a summary.
class AiServiceError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AiServiceError';
  }
}

function sourceIds(prefix, records) {
  return records.map((record) => `[${prefix}${record.id}]`).join(' ');
}

// A fixed summary made from the records, so tests and demos work offline.
// It follows the same rules as the real prompts: it cites record ids and
// presents everything as a suggestion.
function buildMockSummary({ audience, tasks, entries }) {
  const done = tasks.filter((task) => task.status === 'done');
  const open = tasks.filter((task) => task.status !== 'done');
  const sentences = ['Deneme özeti (gerçek yapay zeka kullanılmadı).'];

  if (tasks.length > 0) {
    sentences.push(
      `Bu hafta ${tasks.length} görevin ${done.length} tanesi tamamlandı ${sourceIds('T', tasks)}.`
    );
  }
  if (open.length > 0) {
    sentences.push(
      `Açık kalan görevler: ${open.map((task) => task.title).join(', ')} ${sourceIds('T', open)}.`
    );
  }
  if (entries.length > 0) {
    sentences.push(`Uzmanlar ${entries.length} gözlem kaydı yazdı ${sourceIds('E', entries)}.`);
  }
  sentences.push(
    audience === 'parent'
      ? 'Öneri: Açık kalan görevlerden birini bu hafta evde birlikte deneyebilirsiniz.'
      : 'Öneri: Açık kalan görevleri ve gözlem kayıtlarını bir sonraki seansta gözden geçirebilirsiniz.'
  );
  sentences.push('Bu özet yalnızca bir öneridir; karar size aittir.');
  return sentences.join(' ');
}

function createMockAiClient() {
  return {
    provider: 'mock',
    async generateSummary(request) {
      return buildMockSummary(request);
    },
  };
}

// fetchImpl can be replaced in tests, so no real request is ever sent there.
function createGeminiAiClient({ apiKey, model = DEFAULT_GEMINI_MODEL, fetchImpl = fetch }) {
  return {
    provider: 'gemini',
    async generateSummary({ systemPrompt, recordsText }) {
      let res;
      try {
        res = await fetchImpl(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: recordsText }] }],
            generationConfig: { temperature: 0.3 },
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        throw new AiServiceError(`AI provider could not be reached: ${error.message}`);
      }
      if (!res.ok) {
        throw new AiServiceError(`AI provider answered with status ${res.status}`);
      }

      const data = await res.json();
      const text = (data?.candidates?.[0]?.content?.parts ?? [])
        .map((part) => part.text ?? '')
        .join('')
        .trim();
      if (!text) {
        throw new AiServiceError('AI provider returned no text');
      }
      return text;
    },
  };
}

// Picks the client from the environment (backend/.env):
//   AI_PROVIDER=mock            -> mock, even if a key is set
//   GEMINI_API_KEY=...          -> Gemini (model: GEMINI_MODEL, optional)
//   nothing set                 -> mock
function createAiClient(env = process.env) {
  const provider = env.AI_PROVIDER || (env.GEMINI_API_KEY ? 'gemini' : 'mock');
  if (provider === 'mock') {
    return createMockAiClient();
  }
  if (provider === 'gemini') {
    if (!env.GEMINI_API_KEY) {
      throw new Error('AI_PROVIDER is gemini but GEMINI_API_KEY is not set in backend/.env.');
    }
    return createGeminiAiClient({
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
    });
  }
  throw new Error(`Unknown AI_PROVIDER: ${provider} (use "mock" or "gemini").`);
}

module.exports = {
  AiServiceError,
  DEFAULT_GEMINI_MODEL,
  buildMockSummary,
  createAiClient,
  createGeminiAiClient,
  createMockAiClient,
};
