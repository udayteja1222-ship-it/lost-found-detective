import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Clock,
  Cpu,
  Eye,
  FileText,
  Loader2,
  MapPin,
  Play,
  ShieldCheck,
  Waypoints,
} from 'lucide-react';
import { auth, authFetch } from '../lib/firebase.ts';
import {
  createNotification,
  logAgentActivity,
  saveAiMatch,
} from '../services/firestoreService.ts';
import type {
  AgentActivity,
  AgentName,
  AiMatch,
  CampusLocation,
  FoundItem,
  LostItem,
} from '../types/detective.ts';

interface AiControlCenterProps {
  aiConfigured: boolean;
  lostItems: LostItem[];
  foundItems: FoundItem[];
  matches: AiMatch[];
  activities: AgentActivity[];
  locations: CampusLocation[];
  onRefresh: () => void;
  onStartVerification: (match: AiMatch) => void;
}

const SPECIALIST_AGENTS: Array<{
  name: AgentName;
  role: string;
  x: number;
  y: number;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}> = [
  {
    name: 'Image Detective',
    role: 'Visual tags, colors & object recognition',
    x: 16,
    y: 18,
    icon: Eye,
    accent: 'text-cyan-300',
  },
  {
    name: 'Description Detective',
    role: 'Semantic NLP & keyword alignment',
    x: 84,
    y: 18,
    icon: FileText,
    accent: 'text-blue-400',
  },
  {
    name: 'Location Detective',
    role: 'Campus Haversine & zone proximity',
    x: 14,
    y: 78,
    icon: MapPin,
    accent: 'text-violet-400',
  },
  {
    name: 'Time Detective',
    role: 'Temporal window & decay scoring',
    x: 86,
    y: 78,
    icon: Clock,
    accent: 'text-indigo-300',
  },
  {
    name: 'Verification Agent',
    role: 'Private challenge & escalation gate',
    x: 50,
    y: 88,
    icon: ShieldCheck,
    accent: 'text-emerald-400',
  },
];

export const AiControlCenter: React.FC<AiControlCenterProps> = ({
  aiConfigured,
  lostItems,
  foundItems,
  matches,
  activities,
  locations,
  onRefresh,
  onStartVerification,
}) => {
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [selectedAgent, setSelectedAgent] = useState<AgentName | 'All'>('All');

  const agentStats = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const a of activities) {
      counts[a.agentName] = (counts[a.agentName] || 0) + 1;
    }
    const geminiRuns = activities.filter((a) => a.mode === 'gemini-ai').length;
    const heuristicRuns = activities.filter((a) => a.mode === 'heuristic-fallback').length;
    return { counts, geminiRuns, heuristicRuns };
  }, [activities]);

  const filteredActivities = useMemo(() => {
    if (selectedAgent === 'All') return activities;
    return activities.filter((a) => a.agentName === selectedAgent);
  }, [activities, selectedAgent]);

  const handleRunScan = async () => {
    if (!auth.currentUser) return;
    const openLost = lostItems.filter((l) => l.status === 'Lost' || l.status === 'Matching');
    const openFound = foundItems.filter((f) => f.status === 'Found' || f.status === 'Matching');

    if (openLost.length === 0 || openFound.length === 0) {
      setScanMessage('Add at least one open Lost report and one open Found report to run a scan.');
      return;
    }

    setScanning(true);
    setScanMessage('Match Coordinator dispatching specialists across open reports...');
    try {
      const targetLost = openLost.find((l) => l.reporterUid === auth.currentUser?.uid) || openLost[0];
      const candidates = openFound.map((f) => ({
        id: f.id,
        reporterUid: f.reporterUid,
        itemName: f.itemName,
        category: f.category,
        description: f.description,
        visibleCharacteristics: f.visibleCharacteristics,
        color: f.color,
        brand: f.brand,
        location: f.foundLocation,
        date: f.foundDate,
        imageUrl: f.imageUrl,
        aiVisualTags: f.aiVisualTags,
      }));

      const res = await authFetch('/api/ai/match', {
        method: 'POST',
        body: JSON.stringify({
          source: {
            id: targetLost.id,
            reporterUid: targetLost.reporterUid,
            itemName: targetLost.itemName,
            category: targetLost.category,
            description: targetLost.description,
            color: targetLost.color,
            brand: targetLost.brand,
            location: targetLost.lastSeenLocation,
            date: targetLost.lastSeenDate,
            imageUrl: targetLost.imageUrl,
            aiVisualTags: targetLost.aiVisualTags,
          },
          sourceType: 'lost',
          candidates,
          locations,
        }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Match scan failed.');
      }

      const data = (await res.json()) as {
        matches: Array<{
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
          analysisMode: 'gemini-ai' | 'heuristic-fallback';
        }>;
      };

      let saved = 0;
      for (const m of data.matches) {
        const alreadyExists = matches.some(
          (ex) => ex.lostItemId === targetLost.id && ex.foundItemId === m.candidateId,
        );
        if (alreadyExists) continue;
        // Rules require caller to be lostOwnerUid, foundReporterUid, or admin
        const canSave =
          targetLost.reporterUid === auth.currentUser.uid ||
          m.candidateReporterUid === auth.currentUser.uid;
        if (!canSave) continue;

        const created = await saveAiMatch({
          lostItemId: targetLost.id,
          foundItemId: m.candidateId,
          lostOwnerUid: targetLost.reporterUid,
          foundReporterUid: m.candidateReporterUid,
          lostItemName: targetLost.itemName,
          foundItemName: m.candidateName,
          lostImageUrl: targetLost.imageUrl || '',
          foundImageUrl: m.candidateImageUrl || '',
          confidenceScore: m.confidenceScore,
          categoryScore: m.categoryScore,
          descriptionScore: m.descriptionScore,
          visualScore: m.visualScore,
          locationScore: m.locationScore,
          timeScore: m.timeScore,
          explanation: m.explanation,
          analysisMode: m.analysisMode,
          status: 'Matching',
          verificationQuestions: m.verificationQuestions,
        });
        saved += 1;
        await createNotification({
          recipientUid: targetLost.reporterUid,
          type: 'match',
          title: `AI Match Found (${m.confidenceScore}%)`,
          message: `${m.candidateName} matched ${targetLost.itemName}.`,
          relatedMatchId: created.id,
          relatedItemId: targetLost.id,
        });
      }

      const mode = data.matches[0]?.analysisMode || (aiConfigured ? 'gemini-ai' : 'heuristic-fallback');
      await logAgentActivity({
        agentName: 'Match Coordinator',
        action: `Campus sweep for ${targetLost.itemName}`,
        summary: `Evaluated ${candidates.length} found item(s); identified ${data.matches.length} candidate(s), saved ${saved} new match(es).`,
        relatedItemId: targetLost.id,
        confidence: data.matches[0]?.confidenceScore ?? 0,
        mode,
      });

      setScanMessage(
        `Sweep completed via ${mode === 'gemini-ai' ? 'Gemini AI' : 'Heuristic Fallback'}: ${data.matches.length} candidate(s) scored.`,
      );
      onRefresh();
    } catch (err) {
      setScanMessage(err instanceof Error ? err.message : 'Scan encountered an error.');
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            AI Detective Control Center
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {aiConfigured
              ? 'Live Gemini multimodal reasoning connected alongside spatial and temporal specialists.'
              : 'GEMINI_API_KEY is not configured — running transparent deterministic heuristic fallback matching.'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRunScan}
          disabled={scanning}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-xs font-semibold text-white whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {scanning ? 'Coordinating Agents...' : 'Run Multi-Agent Scan'}
        </button>
      </div>

      {scanMessage && (
        <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 px-4 py-3 text-sm text-cyan-200">
          {scanMessage}
        </div>
      )}

      {/* Animated Multi-Agent Coordination Network */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-white">
            Multi-Agent Coordination Topology
          </h2>
          <div className="text-xs text-slate-400 font-mono tabular-nums flex items-center gap-4">
            <span>Gemini Runs: {agentStats.geminiRuns}</span>
            <span>Heuristic Runs: {agentStats.heuristicRuns}</span>
            <span>Active Matches: {matches.length}</span>
          </div>
        </div>

        {/* Desktop Interactive SVG Graph */}
        <div className="relative h-[26rem] rounded-xl border border-slate-800/80 bg-[#060913] overflow-hidden hidden md:block">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <linearGradient id="agentLineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.85" />
              </linearGradient>
            </defs>
            {SPECIALIST_AGENTS.map((agent, idx) => (
              <g key={agent.name}>
                <path
                  d={`M ${agent.x} ${agent.y} Q ${(agent.x + 50) / 2} 50 50 48`}
                  fill="none"
                  stroke="url(#agentLineGrad)"
                  strokeWidth="0.45"
                  strokeDasharray="1.8 1.2"
                />
                <motion.circle
                  r="0.9"
                  fill={scanning ? '#22d3ee' : '#60a5fa'}
                  animate={{
                    cx: [agent.x, 50],
                    cy: [agent.y, 48],
                    opacity: [0.2, 1, 0.2],
                  }}
                  transition={{
                    duration: scanning ? 1.1 : 2.6,
                    repeat: Infinity,
                    delay: idx * 0.35,
                    ease: 'easeInOut',
                  }}
                />
              </g>
            ))}
          </svg>

          {/* Central Match Coordinator Node */}
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 w-56 rounded-2xl border border-cyan-500/40 bg-[#0D1630]/95 p-4 text-center shadow-2xl"
            style={{ left: '50%', top: '48%' }}
          >
            <div className="flex items-center justify-center gap-2 text-cyan-300">
              <Waypoints className="w-5 h-5" />
              <span className="text-sm font-semibold text-white">Match Coordinator</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {scanning ? 'Synthesizing agent confidence scores...' : 'Aggregating visual, NLP, spatial & temporal signals'}
            </p>
          </div>

          {/* 5 Specialist Nodes */}
          {SPECIALIST_AGENTS.map((agent) => {
            const Icon = agent.icon;
            return (
              <button
                key={agent.name}
                type="button"
                onClick={() => setSelectedAgent(agent.name)}
                className={`absolute -translate-x-1/2 -translate-y-1/2 w-52 rounded-xl border p-3.5 text-left transition-all ${
                  selectedAgent === agent.name
                    ? 'border-cyan-400 bg-[#121D3D]'
                    : 'border-slate-800 bg-[#0B1120]/95 hover:border-slate-700'
                }`}
                style={{ left: `${agent.x}%`, top: `${agent.y}%` }}
              >
                <div className="flex items-center justify-between">
                  <span className={`inline-flex items-center gap-2 text-xs font-semibold ${agent.accent}`}>
                    <Icon className="w-4 h-4" />
                    {agent.name}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {agentStats.counts[agent.name] || 0}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">{agent.role}</p>
              </button>
            );
          })}
        </div>

        {/* Mobile / Compact Agent Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:hidden">
          <div className="rounded-xl border border-cyan-500/40 bg-[#0D1630] p-4">
            <div className="flex items-center gap-2 text-cyan-300 font-semibold text-sm">
              <Cpu className="w-4 h-4" />
              Match Coordinator
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Combines specialist agent scores into ranked match recommendations.
            </p>
          </div>
          {SPECIALIST_AGENTS.map((agent) => {
            const Icon = agent.icon;
            return (
              <div key={agent.name} className="rounded-xl border border-slate-800 bg-[#060913] p-4">
                <div className={`flex items-center gap-2 text-xs font-semibold ${agent.accent}`}>
                  <Icon className="w-4 h-4" />
                  {agent.name}
                </div>
                <p className="text-xs text-slate-400 mt-1">{agent.role}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Matches + Agent Communication Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Agent Communication Timeline</h2>
            <select
              value={selectedAgent}
              onChange={(e) => setSelectedAgent(e.target.value as AgentName | 'All')}
              aria-label="Filter timeline by agent"
              className="px-3 py-1.5 rounded-lg bg-[#060913] border border-slate-800 text-xs text-slate-200"
            >
              <option value="All">All Agents</option>
              <option value="Image Detective">Image Detective</option>
              <option value="Description Detective">Description Detective</option>
              <option value="Location Detective">Location Detective</option>
              <option value="Time Detective">Time Detective</option>
              <option value="Match Coordinator">Match Coordinator</option>
              <option value="Verification Agent">Verification Agent</option>
            </select>
          </div>

          {filteredActivities.length === 0 ? (
            <p className="text-sm text-slate-400 py-6">
              Submit a report or run a multi-agent scan to view live agent reasoning logs.
            </p>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {filteredActivities.map((act) => (
                <div
                  key={act.id}
                  className="rounded-xl border border-slate-800/80 bg-[#060913] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-cyan-300">{act.agentName}</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {act.mode === 'gemini-ai' ? 'Gemini AI' : 'Heuristic'}
                      {act.confidence ? ` · ${act.confidence}%` : ''}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-white">{act.action}</p>
                  <p className="text-xs text-slate-400 leading-relaxed">{act.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-4">
          <h2 className="text-lg font-semibold text-white">Ranked Match Candidates</h2>
          {matches.length === 0 ? (
            <p className="text-sm text-slate-400 py-6">
              No ranked matches available yet for your account.
            </p>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {matches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-800 bg-[#060913] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">
                      {m.lostItemName} ↔ {m.foundItemName}
                    </span>
                    <span className="font-mono text-sm font-bold text-cyan-300 tabular-nums">
                      {m.confidenceScore}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{m.explanation}</p>
                  <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
                    <span>
                      {m.analysisMode === 'gemini-ai' ? 'Gemini AI' : 'Heuristic'} · {m.status}
                    </span>
                    {m.status === 'Matching' && (
                      <button
                        type="button"
                        onClick={() => onStartVerification(m)}
                        className="text-blue-400 hover:text-blue-300 font-semibold"
                      >
                        Answer Verification Questions
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
