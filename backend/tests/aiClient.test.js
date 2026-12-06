const {
  AiServiceError,
  DEFAULT_GEMINI_MODEL,
  buildMockSummary,
  createAiClient,
  createGeminiAiClient,
} = require('../src/ai/aiClient');
const { buildRecordsText, buildSystemPrompt } = require('../src/ai/prompts');

const tasks = [
  { id: 1, title: 'Read a book', status: 'done', dueDate: '2026-12-01', developmentArea: 'Language' },
  { id: 2, title: 'Count to 50', status: 'pending', dueDate: '2026-12-02', developmentArea: null },
];
const entries = [
  { id: 9, title: 'Speech session', entryDate: '2026-12-03', entryType: 'session', notes: 'Fine.' },
];

// A fetch stand-in, so no request ever leaves the test.
function fakeFetch(answer) {
  return jest.fn(async () => answer);
}

describe('AI client (M8)', () => {
  test('picks the provider from the environment', () => {
    expect(createAiClient({}).provider).toBe('mock');
    expect(createAiClient({ GEMINI_API_KEY: 'key' }).provider).toBe('gemini');
    expect(createAiClient({ AI_PROVIDER: 'mock', GEMINI_API_KEY: 'key' }).provider).toBe('mock');
    expect(() => createAiClient({ AI_PROVIDER: 'gemini' })).toThrow('GEMINI_API_KEY is not set');
    expect(() => createAiClient({ AI_PROVIDER: 'other' })).toThrow('Unknown AI_PROVIDER');
  });

  test('the mock cites the records and presents its points as suggestions', () => {
    const forParent = buildMockSummary({ audience: 'parent', tasks, entries });
    const forSpecialist = buildMockSummary({ audience: 'specialist', tasks, entries });

    expect(forParent).toContain('2 görevin 1 tanesi tamamlandı [T1] [T2]');
    expect(forParent).toContain('Açık kalan görevler: Count to 50 [T2]');
    expect(forParent).toContain('1 gözlem kaydı yazdı [E9]');
    expect(forParent).toContain('evde');
    expect(forSpecialist).toContain('seansta');
    expect(forParent).toContain('yalnızca bir öneridir');
  });

  test('the Gemini client sends the prompts and reads the answer text', async () => {
    const fetchImpl = fakeFetch({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: ' Özet ' }, { text: '[T1]' }] } }] }),
    });
    const client = createGeminiAiClient({ apiKey: 'secret-key', fetchImpl });

    const text = await client.generateSummary({ systemPrompt: 'SYSTEM', recordsText: 'RECORDS' });

    expect(text).toBe('Özet [T1]');
    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_GEMINI_MODEL}:generateContent`
    );
    // The key goes in a header, never in the address.
    expect(url).not.toContain('secret-key');
    expect(options.headers['x-goog-api-key']).toBe('secret-key');
    expect(JSON.parse(options.body)).toMatchObject({
      systemInstruction: { parts: [{ text: 'SYSTEM' }] },
      contents: [{ role: 'user', parts: [{ text: 'RECORDS' }] }],
    });
  });

  test('the Gemini client turns failures into AiServiceError', async () => {
    const notOk = createGeminiAiClient({ apiKey: 'k', fetchImpl: fakeFetch({ ok: false, status: 429 }) });
    const empty = createGeminiAiClient({
      apiKey: 'k',
      fetchImpl: fakeFetch({ ok: true, json: async () => ({ candidates: [] }) }),
    });
    const offline = createGeminiAiClient({
      apiKey: 'k',
      fetchImpl: jest.fn(async () => {
        throw new Error('getaddrinfo ENOTFOUND');
      }),
    });
    const input = { systemPrompt: 'S', recordsText: 'R' };

    await expect(notOk.generateSummary(input)).rejects.toThrow('status 429');
    await expect(empty.generateSummary(input)).rejects.toThrow('no text');
    await expect(offline.generateSummary(input)).rejects.toBeInstanceOf(AiServiceError);
  });
});

describe('Summary prompts (M8)', () => {
  test('has a prompt only for parents and specialists', () => {
    expect(buildSystemPrompt('parent')).toContain('Turkish');
    expect(() => buildSystemPrompt('child')).toThrow('No summary prompt for role: child');
  });

  test('writes the records with their ids and marks empty lists', () => {
    const text = buildRecordsText({ weekStart: '2026-11-30', weekEnd: '2026-12-06', tasks, entries: [] });

    expect(text).toContain('Week: 2026-11-30 to 2026-12-06');
    expect(text).toContain('[T1] Read a book | area: Language | due: 2026-12-01 | status: done');
    expect(text).toContain('[T2] Count to 50 | due: 2026-12-02 | status: pending');
    expect(text).toContain('Specialist observation entries this week (0):\n(none)');
  });
});
