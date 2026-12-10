import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import fs from 'fs';
import path from 'path';

export type AnalysisMode = 'gemini-ai' | 'heuristic-fallback';

export interface AnalyzeItemInput {
  itemName: string;
  category: string;
  description: string;
  visibleCharacteristics?: string;
  imageUrl?: string;
  imageBase64?: string;
  imageMimeType?: string;
}

export interface AnalyzeItemOutput {
  visualTags: string[];
  detectedCategory: string;
  primaryColors: string[];
  brandGuess: string;
  summary: string;
  mode: AnalysisMode;
  fallbackReason?: string;
}

export interface MatchCandidateInput {
  id: string;
  reporterUid: string;
  itemName: string;
  category: string;
  description: string;
  visibleCharacteristics?: string;
  color?: string;
  brand?: string;
  location: string;
  date: string;
  imageUrl?: string;
  aiVisualTags?: string[];
}

export interface CampusLocationRef {
  name: string;
  zone: string;
  latitude: number;
  longitude: number;
}

export interface MatchResult {
  candidateId: string;
  candidateReporterUid: string;
  candidateName: string;
  candidateImageUrl: string;
  confidenceScore: number;
  categoryScore: number;
  descriptionScore: number;
  visualScore: number;
  locationScore: number;
  timeScore: number;
  explanation: string;
  verificationQuestions: string[];
  analysisMode: AnalysisMode;
  fallbackReason?: string;
}

export interface VerifyAnswersInput {
  itemName: string;
  category: string;
  privateDetails: string;
  visibleCharacteristics?: string;
  questions: string[];
  answers: string[];
}

export interface VerifyAnswersOutput {
  score: number;
  status: 'Approved' | 'Needs Admin Review' | 'Rejected';
  notes: string;
  mode: AnalysisMode;
  fallbackReason?: string;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function loadLocalImageIfSafe(imageUrl?: string): { data: string; mimeType: string } | null {
  if (!imageUrl || typeof imageUrl !== 'string') return null;

  const allowedRoots = [
    path.resolve(process.cwd(), 'uploads'),
    path.resolve(process.cwd(), 'src', 'assets', 'images'),
  ];

  let relative = imageUrl.trim();
  if (relative.startsWith('/uploads/')) {
    relative = relative.slice('/uploads/'.length);
    const resolved = path.resolve(allowedRoots[0], relative);
    if (!resolved.startsWith(allowedRoots[0] + path.sep) || !fs.existsSync(resolved)) return null;
    const ext = path.extname(resolved).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return { data: fs.readFileSync(resolved).toString('base64'), mimeType };
  }

  if (relative.startsWith('/src/assets/images/')) {
    relative = relative.slice('/src/assets/images/'.length);
    const resolved = path.resolve(allowedRoots[1], relative);
    if (!resolved.startsWith(allowedRoots[1] + path.sep) || !fs.existsSync(resolved)) return null;
    const ext = path.extname(resolved).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return { data: fs.readFileSync(resolved).toString('base64'), mimeType };
  }

  return null;
}

const KNOWN_COLORS = [
  'black', 'navy', 'blue', 'silver', 'gray', 'grey', 'charcoal', 'white',
  'red', 'crimson', 'green', 'olive', 'brown', 'tan', 'gold', 'brass', 'purple', 'pink',
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['the', 'and', 'with', 'near', 'from', 'that', 'this', 'have', 'was'].includes(w));
}

function jaccardSimilarity(a: string[], b: string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : Math.round((intersection / union) * 100);
}

function computeLocationProximity(
  locA: string,
  locB: string,
  locations: CampusLocationRef[],
): number {
  const aLower = locA.toLowerCase().trim();
  const bLower = locB.toLowerCase().trim();
  if (!aLower || !bLower) return 40;
  if (aLower === bLower) return 100;
  if (aLower.includes(bLower) || bLower.includes(aLower)) return 92;

  const foundA = locations.find(
    (l) => aLower.includes(l.name.toLowerCase()) || l.name.toLowerCase().includes(aLower),
  );
  const foundB = locations.find(
    (l) => bLower.includes(l.name.toLowerCase()) || l.name.toLowerCase().includes(bLower),
  );

  if (foundA && foundB) {
    if (foundA.name === foundB.name) return 100;
    const R = 6371e3;
    const phi1 = (foundA.latitude * Math.PI) / 180;
    const phi2 = (foundB.latitude * Math.PI) / 180;
    const dPhi = ((foundB.latitude - foundA.latitude) * Math.PI) / 180;
    const dLambda = ((foundB.longitude - foundA.longitude) * Math.PI) / 180;
    const val =
      Math.sin(dPhi / 2) ** 2 +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
    const meters = R * 2 * Math.atan2(Math.sqrt(val), Math.sqrt(1 - val));
    if (meters < 120) return 90;
    if (meters < 300) return 78;
    if (meters < 600) return 62;
    if (foundA.zone === foundB.zone) return 72;
    return 35;
  }

  const tokensA = tokenize(aLower);
  const tokensB = tokenize(bLower);
  const overlap = jaccardSimilarity(tokensA, tokensB);
  return Math.max(30, Math.min(88, 35 + overlap));
}

function computeTimeProximity(dateA: string, dateB: string): number {
  const tA = Date.parse(dateA);
  const tB = Date.parse(dateB);
  if (Number.isNaN(tA) || Number.isNaN(tB)) return 55;
  const diffHours = Math.abs(tA - tB) / (1000 * 60 * 60);
  if (diffHours <= 6) return 98;
  if (diffHours <= 24) return 90;
  if (diffHours <= 48) return 80;
  if (diffHours <= 120) return 65;
  if (diffHours <= 336) return 45;
  return 20;
}

function heuristicAnalyzeItem(input: AnalyzeItemInput, fallbackReason?: string): AnalyzeItemOutput {
  const combined = `${input.itemName} ${input.description} ${input.visibleCharacteristics || ''}`.toLowerCase();
  const colors = KNOWN_COLORS.filter((c) => combined.includes(c));
  const tokens = Array.from(new Set(tokenize(combined))).slice(0, 6);
  const visualTags = Array.from(new Set([...colors, ...tokens])).slice(0, 8);

  return {
    visualTags: visualTags.length ? visualTags : [input.category.toLowerCase()],
    detectedCategory: input.category,
    primaryColors: colors.length ? colors.slice(0, 3) : ['unspecified'],
    brandGuess: 'Unspecified',
    summary: `Heuristic feature extraction identified ${visualTags.slice(0, 4).join(', ')} under ${input.category}.`,
    mode: 'heuristic-fallback',
    fallbackReason,
  };
}

export async function analyzeItemWithDetectiveAgents(
  input: AnalyzeItemInput,
): Promise<AnalyzeItemOutput> {
  const ai = createGeminiClient();
  if (!ai) {
    return heuristicAnalyzeItem(input, 'Gemini API key is not configured on the server.');
  }

  try {
    const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];

    if (input.imageBase64 && input.imageMimeType) {
      parts.push({
        inlineData: {
          mimeType: input.imageMimeType,
          data: input.imageBase64.replace(/^data:[^;]+;base64,/, ''),
        },
      });
    } else {
      const localImg = loadLocalImageIfSafe(input.imageUrl);
      if (localImg) {
        parts.push({
          inlineData: {
            mimeType: localImg.mimeType,
            data: localImg.data,
          },
        });
      }
    }

    parts.push({
      text: `You are Agent 1 (Image Detective) and Agent 2 (Description Detective) for a campus Lost & Found platform.
Analyze the uploaded item photo (if present) and text report:
- Item Name: ${input.itemName}
- Reported Category: ${input.category}
- Description: ${input.description}
- Visible Characteristics: ${input.visibleCharacteristics || 'None provided'}

Extract concise visual tags (max 8 short lowercase tags), primary colors, likely brand or model if identifiable (or "Unspecified"), best category, and a 1-2 sentence objective summary.`,
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            visualTags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            detectedCategory: { type: Type.STRING },
            primaryColors: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            brandGuess: { type: Type.STRING },
            summary: { type: Type.STRING },
          },
          required: ['visualTags', 'detectedCategory', 'primaryColors', 'brandGuess', 'summary'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<AnalyzeItemOutput>;
    return {
      visualTags: (parsed.visualTags ?? []).slice(0, 8),
      detectedCategory: parsed.detectedCategory || input.category,
      primaryColors: (parsed.primaryColors ?? []).slice(0, 4),
      brandGuess: parsed.brandGuess || 'Unspecified',
      summary: parsed.summary || `AI analyzed ${input.itemName}.`,
      mode: 'gemini-ai',
    };
  } catch (error) {
    console.error('Gemini analyzeItem failed, using heuristic fallback:', error);
    const reason = error instanceof Error ? error.message : 'Gemini request failed';
    return heuristicAnalyzeItem(input, reason);
  }
}

function heuristicMatchCandidates(
  source: MatchCandidateInput,
  candidates: MatchCandidateInput[],
  locations: CampusLocationRef[],
  fallbackReason?: string,
): MatchResult[] {
  const sourceTokens = tokenize(
    `${source.itemName} ${source.description} ${source.visibleCharacteristics || ''} ${source.color || ''} ${source.brand || ''} ${(source.aiVisualTags || []).join(' ')}`,
  );

  return candidates
    .map((cand) => {
      const categoryScore =
        source.category.toLowerCase() === cand.category.toLowerCase()
          ? 100
          : (source.category.toLowerCase().includes('bag') && cand.category.toLowerCase().includes('bag')) ||
              (source.category.toLowerCase().includes('electronic') &&
                ['laptops', 'mobile phones', 'electronics'].includes(cand.category.toLowerCase()))
            ? 70
            : 25;

      const candTokens = tokenize(
        `${cand.itemName} ${cand.description} ${cand.visibleCharacteristics || ''} ${cand.color || ''} ${cand.brand || ''} ${(cand.aiVisualTags || []).join(' ')}`,
      );
      const overlap = jaccardSimilarity(sourceTokens, candTokens);
      const descriptionScore = Math.min(100, Math.round(overlap * 1.45 + 18));
      const visualScore =
        source.color && cand.color && source.color.toLowerCase() === cand.color.toLowerCase()
          ? Math.min(100, descriptionScore + 15)
          : descriptionScore;

      const locationScore = computeLocationProximity(source.location, cand.location, locations);
      const timeScore = computeTimeProximity(source.date, cand.date);

      const confidenceScore = Math.round(
        categoryScore * 0.22 +
          descriptionScore * 0.28 +
          visualScore * 0.18 +
          locationScore * 0.18 +
          timeScore * 0.14,
      );

      return {
        candidateId: cand.id,
        candidateReporterUid: cand.reporterUid,
        candidateName: cand.itemName,
        candidateImageUrl: cand.imageUrl || '',
        confidenceScore: Math.max(0, Math.min(100, confidenceScore)),
        categoryScore,
        descriptionScore,
        visualScore,
        locationScore,
        timeScore,
        explanation: `Heuristic Match Coordinator scored ${confidenceScore}% across category (${categoryScore}%), text similarity (${descriptionScore}%), location proximity (${locationScore}%), and time window (${timeScore}%).`,
        verificationQuestions: [
          `What unique mark, sticker, engraving, or accessory is inside or attached to this ${source.category.toLowerCase()}?`,
          `Which specific items or contents were inside or stored with the ${source.itemName} when last seen?`,
          `Can you describe the exact room, floor, or seating area near ${source.location}?`,
        ],
        analysisMode: 'heuristic-fallback' as const,
        fallbackReason,
      };
    })
    .filter((m) => m.confidenceScore >= 42)
    .sort((a, b) => b.confidenceScore - a.confidenceScore)
    .slice(0, 5);
}

export async function runMultiAgentMatchCoordinator(
  source: MatchCandidateInput,
  sourceType: 'lost' | 'found',
  candidates: MatchCandidateInput[],
  locations: CampusLocationRef[],
): Promise<MatchResult[]> {
  if (candidates.length === 0) return [];

  // Pre-compute deterministic spatial + temporal signals and shortlist top 6 candidates
  const preScored = candidates
    .map((cand) => {
      const locationScore = computeLocationProximity(source.location, cand.location, locations);
      const timeScore = computeTimeProximity(source.date, cand.date);
      const heuristic = heuristicMatchCandidates(source, [cand], locations)[0];
      return {
        cand,
        locationScore,
        timeScore,
        baseScore: heuristic ? heuristic.confidenceScore : 30,
      };
    })
    .sort((a, b) => b.baseScore - a.baseScore)
    .slice(0, 6);

  const ai = createGeminiClient();
  if (!ai) {
    return heuristicMatchCandidates(
      source,
      preScored.map((p) => p.cand),
      locations,
      'Gemini API key is not configured on the server.',
    );
  }

  try {
    const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
    const srcImg = loadLocalImageIfSafe(source.imageUrl);
    if (srcImg) {
      parts.push({ inlineData: { mimeType: srcImg.mimeType, data: srcImg.data } });
    }

    const candidateSummary = preScored.map((p, idx) => ({
      index: idx,
      id: p.cand.id,
      itemName: p.cand.itemName,
      category: p.cand.category,
      description: p.cand.description,
      visibleCharacteristics: p.cand.visibleCharacteristics || '',
      color: p.cand.color || '',
      brand: p.cand.brand || '',
      location: p.cand.location,
      date: p.cand.date,
      aiVisualTags: p.cand.aiVisualTags || [],
      computedLocationScore: p.locationScore,
      computedTimeScore: p.timeScore,
    }));

    parts.push({
      text: `You are Agent 5 (Match Coordinator) and Agent 6 (Verification Agent) coordinating with Image, Description, Location, and Time Detectives.
Compare this ${sourceType.toUpperCase()} item report against the candidate ${sourceType === 'lost' ? 'FOUND' : 'LOST'} reports.

SOURCE REPORT:
- Name: ${source.itemName}
- Category: ${source.category}
- Description: ${source.description}
- Color/Brand: ${source.color || 'Unknown'} / ${source.brand || 'Unknown'}
- Location: ${source.location}
- Date: ${source.date}
- Visual Tags: ${(source.aiVisualTags || []).join(', ') || 'None'}

CANDIDATE REPORTS:
${JSON.stringify(candidateSummary, null, 2)}

For each plausible match (confidenceScore >= 45), output:
- candidateId
- confidenceScore (0-100)
- categoryScore (0-100)
- descriptionScore (0-100)
- visualScore (0-100)
- explanation (clear 1-2 sentence multi-agent reasoning referencing similarity, location, and time)
- verificationQuestions (3 specific questions to verify true ownership WITHOUT leaking private details from either report)`,
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  candidateId: { type: Type.STRING },
                  confidenceScore: { type: Type.NUMBER },
                  categoryScore: { type: Type.NUMBER },
                  descriptionScore: { type: Type.NUMBER },
                  visualScore: { type: Type.NUMBER },
                  explanation: { type: Type.STRING },
                  verificationQuestions: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: [
                  'candidateId',
                  'confidenceScore',
                  'categoryScore',
                  'descriptionScore',
                  'visualScore',
                  'explanation',
                  'verificationQuestions',
                ],
              },
            },
          },
          required: ['matches'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{"matches":[]}').trim()) as {
      matches?: Array<{
        candidateId: string;
        confidenceScore: number;
        categoryScore: number;
        descriptionScore: number;
        visualScore: number;
        explanation: string;
        verificationQuestions: string[];
      }>;
    };

    const results: MatchResult[] = [];
    for (const m of parsed.matches ?? []) {
      const ref = preScored.find((p) => p.cand.id === m.candidateId);
      if (!ref) continue;
      results.push({
        candidateId: ref.cand.id,
        candidateReporterUid: ref.cand.reporterUid,
        candidateName: ref.cand.itemName,
        candidateImageUrl: ref.cand.imageUrl || '',
        confidenceScore: Math.max(0, Math.min(100, Math.round(m.confidenceScore))),
        categoryScore: Math.max(0, Math.min(100, Math.round(m.categoryScore))),
        descriptionScore: Math.max(0, Math.min(100, Math.round(m.descriptionScore))),
        visualScore: Math.max(0, Math.min(100, Math.round(m.visualScore))),
        locationScore: ref.locationScore,
        timeScore: ref.timeScore,
        explanation: m.explanation,
        verificationQuestions: (m.verificationQuestions || []).slice(0, 5),
        analysisMode: 'gemini-ai',
      });
    }

    return results.sort((a, b) => b.confidenceScore - a.confidenceScore).slice(0, 5);
  } catch (error) {
    console.error('Gemini match coordinator failed, falling back to heuristic matcher:', error);
    const reason = error instanceof Error ? error.message : 'Gemini request failed';
    return heuristicMatchCandidates(
      source,
      preScored.map((p) => p.cand),
      locations,
      reason,
    );
  }
}

function heuristicVerifyAnswers(input: VerifyAnswersInput, fallbackReason?: string): VerifyAnswersOutput {
  const refTokens = tokenize(`${input.privateDetails} ${input.visibleCharacteristics || ''}`);
  const ansTokens = tokenize(input.answers.join(' '));

  if (ansTokens.length === 0) {
    return {
      score: 10,
      status: 'Needs Admin Review',
      notes: 'Answers were too brief for automated verification; escalated to campus administrator review.',
      mode: 'heuristic-fallback',
      fallbackReason,
    };
  }

  let hits = 0;
  for (const tok of ansTokens) {
    if (refTokens.includes(tok)) hits++;
  }
  const ratio = refTokens.length > 0 ? hits / Math.min(refTokens.length, 6) : 0.4;
  const score = Math.max(25, Math.min(96, Math.round(35 + ratio * 60)));

  const status: VerifyAnswersOutput['status'] =
    score >= 76 ? 'Approved' : score >= 45 ? 'Needs Admin Review' : 'Rejected';

  return {
    score,
    status,
    notes:
      status === 'Approved'
        ? 'Heuristic verification matched key private identifying attributes. Ready for recovery handover.'
        : status === 'Needs Admin Review'
          ? 'Partial detail overlap detected. Escalated to an administrator for manual verification.'
          : 'Submitted details did not sufficiently match private item records.',
    mode: 'heuristic-fallback',
    fallbackReason,
  };
}

export async function evaluateVerificationAnswers(
  input: VerifyAnswersInput,
): Promise<VerifyAnswersOutput> {
  const ai = createGeminiClient();
  if (!ai) {
    return heuristicVerifyAnswers(input, 'Gemini API key is not configured on the server.');
  }

  try {
    const qaPairs = input.questions.map((q, i) => ({
      question: q,
      claimantAnswer: input.answers[i] || '',
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `You are Agent 6 (Verification Agent).
Evaluate whether the claimant's answers demonstrate genuine ownership of "${input.itemName}" (${input.category}).
PRIVATE GROUND TRUTH (never copy verbatim into notes if rejected):
- Private Identifying Details: ${input.privateDetails || 'Not specified'}
- Visible Characteristics: ${input.visibleCharacteristics || 'Not specified'}

CLAIMANT Q&A:
${JSON.stringify(qaPairs, null, 2)}

Rules:
- Score 0-100 based on specificity and consistency with ground truth.
- Never approve solely on generic answers.
- If uncertain (score 45-77), status MUST be "Needs Admin Review".
- If strong match (score >= 78), status is "Approved".
- If contradictory or clearly wrong (score < 45), status is "Rejected".`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.NUMBER },
            status: { type: Type.STRING },
            notes: { type: Type.STRING },
          },
          required: ['score', 'status', 'notes'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      score?: number;
      status?: string;
      notes?: string;
    };

    const score = Math.max(0, Math.min(100, Math.round(parsed.score ?? 50)));
    const status: VerifyAnswersOutput['status'] =
      score >= 78 ? 'Approved' : score >= 45 ? 'Needs Admin Review' : 'Rejected';

    return {
      score,
      status,
      notes: parsed.notes || 'Verification evaluated by AI Verification Agent.',
      mode: 'gemini-ai',
    };
  } catch (error) {
    console.error('Gemini verification evaluation failed, using heuristic fallback:', error);
    const reason = error instanceof Error ? error.message : 'Gemini request failed';
    return heuristicVerifyAnswers(input, reason);
  }
}
