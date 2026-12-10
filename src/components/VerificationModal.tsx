import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, LockKeyhole, X } from 'lucide-react';
import { auth, authFetch } from '../lib/firebase.ts';
import {
  createNotification,
  fetchPrivateItemDetails,
  logAgentActivity,
  submitVerificationClaim,
} from '../services/firestoreService.ts';
import type { AiMatch, FoundItem } from '../types/detective.ts';

interface VerificationModalProps {
  match: AiMatch | null;
  foundItems: FoundItem[];
  onClose: () => void;
  onSubmitted: () => void;
}

export const VerificationModal: React.FC<VerificationModalProps> = ({
  match,
  foundItems,
  onClose,
  onSubmitted,
}) => {
  const questions =
    match?.verificationQuestions && match.verificationQuestions.length > 0
      ? match.verificationQuestions
      : [
          'What unique mark, sticker, or engraving is on or inside this item?',
          'What specific contents or accessories were with the item?',
          'Describe the exact room or spot where you last had it.',
        ];

  const [answers, setAnswers] = useState<string[]>(questions.map(() => ''));
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [outcome, setOutcome] = useState<{
    score: number;
    status: string;
    notes: string;
    mode: string;
  } | null>(null);

  if (!match) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    if (answers.some((a) => a.trim().length < 2)) {
      setErrorMsg('Please answer all verification questions thoroughly.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      const foundItem = foundItems.find((f) => f.id === match.foundItemId);
      // Owner can read their own lost_items private clues as comparison anchor
      const lostPrivate = await fetchPrivateItemDetails('lost_items', match.lostItemId).catch(
        () => null,
      );

      const evalRes = await authFetch('/api/ai/verify-answers', {
        method: 'POST',
        body: JSON.stringify({
          itemName: match.lostItemName || foundItem?.itemName || 'Matched Item',
          category: foundItem?.category || 'Item',
          privateDetails: lostPrivate?.identifyingDetails || '',
          visibleCharacteristics: foundItem?.visibleCharacteristics || foundItem?.description || '',
          questions,
          answers: answers.map((a) => a.trim()),
        }),
      });

      const evaluation = evalRes.ok
        ? ((await evalRes.json()) as {
            score: number;
            status: 'Approved' | 'Needs Admin Review' | 'Rejected';
            notes: string;
            mode: 'gemini-ai' | 'heuristic-fallback';
          })
        : {
            score: 60,
            status: 'Needs Admin Review' as const,
            notes: 'Escalated to campus administrator review.',
            mode: 'heuristic-fallback' as const,
          };

      // Always route uncertain or high-stakes ownership claims through admin review gate unless explicitly approved by admin
      const submissionStatus =
        evaluation.status === 'Approved' ? 'Pending Review' : evaluation.status;

      await submitVerificationClaim({
        matchId: match.id,
        claimantUid: auth.currentUser.uid,
        lostItemId: match.lostItemId,
        foundItemId: match.foundItemId,
        questions,
        answers: answers.map((a) => a.trim()),
        aiEvaluationScore: evaluation.score,
        aiEvaluationNotes: evaluation.notes,
        aiEvaluationMode: evaluation.mode,
        status: submissionStatus,
        adminNotes: '',
      });

      await logAgentActivity({
        agentName: 'Verification Agent',
        action: `Evaluated ownership claim for ${match.lostItemName || 'item'}`,
        summary: `Score ${evaluation.score}% (${evaluation.mode}). Routed as ${submissionStatus}.`,
        relatedItemId: match.lostItemId,
        confidence: evaluation.score,
        mode: evaluation.mode,
      });

      await createNotification({
        recipientUid: match.foundReporterUid,
        type: 'verification_request',
        title: 'Ownership Verification Submitted',
        message: `A claimant answered verification questions for ${match.foundItemName || 'your found report'}.`,
        relatedMatchId: match.id,
        relatedItemId: match.foundItemId,
      });

      setOutcome({
        score: evaluation.score,
        status: submissionStatus,
        notes: evaluation.notes,
        mode: evaluation.mode,
      });
      onSubmitted();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit verification.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-[#0B1120] p-6 sm:p-7 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <LockKeyhole className="w-5 h-5 text-cyan-300" />
            <div>
              <h2 className="text-lg font-bold text-white">Ownership Verification Challenge</h2>
              <p className="text-xs text-slate-400">
                {match.lostItemName} ↔ {match.foundItemName} ({match.confidenceScore}% AI Match)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {outcome ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-5 space-y-2">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
                <CheckCircle2 className="w-5 h-5" />
                Verification Submitted ({outcome.status})
              </div>
              <p className="text-xs text-slate-300 font-mono tabular-nums">
                Verification Agent Score: {outcome.score}% ({outcome.mode === 'gemini-ai' ? 'Gemini AI' : 'Heuristic Fallback'})
              </p>
              <p className="text-sm text-slate-200 leading-relaxed">{outcome.notes}</p>
            </div>
            <p className="text-xs text-slate-400">
              Once an administrator finalizes approval, private pickup location and collection
              instructions will unlock in your dashboard.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white"
            >
              Return to Dashboard
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs text-slate-300 leading-relaxed">
              Answer these private questions generated by the Verification Agent. Private clues are
              never disclosed here, and uncertain claims are escalated to a campus administrator.
            </p>

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {questions.map((q, idx) => (
              <div key={q} className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-200">
                  {idx + 1}. {q}
                </label>
                <textarea
                  rows={2}
                  required
                  value={answers[idx] || ''}
                  onChange={(e) => {
                    const next = [...answers];
                    next[idx] = e.target.value;
                    setAnswers(next);
                  }}
                  placeholder="Provide specific details only the true owner would know..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            ))}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-medium text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-xs font-semibold text-white disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit Ownership Answers
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
