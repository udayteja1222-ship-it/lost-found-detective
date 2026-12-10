import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { auth, authFetch } from '../lib/firebase.ts';
import {
  createFoundReport,
  createLostReport,
  createNotification,
  logAgentActivity,
  saveAiMatch,
} from '../services/firestoreService.ts';
import {
  DEFAULT_CAMPUS_LOCATIONS,
  DEFAULT_CATEGORIES,
  type CampusLocation,
  type FoundItem,
  type LostItem,
} from '../types/detective.ts';

interface ReportFormProps {
  mode: 'lost' | 'found';
  categories: string[];
  locations: CampusLocation[];
  existingLostItems: LostItem[];
  existingFoundItems: FoundItem[];
  onCompleted: (summary: {
    itemName: string;
    matchesFound: number;
    analysisMode: 'gemini-ai' | 'heuristic-fallback';
  }) => void;
  onCancel: () => void;
}

export const ReportForm: React.FC<ReportFormProps> = ({
  mode,
  categories,
  locations,
  existingLostItems,
  existingFoundItems,
  onCompleted,
  onCancel,
}) => {
  const availableCategories = categories.length > 0 ? categories : DEFAULT_CATEGORIES;
  const availableLocations =
    locations.length > 0 ? locations : DEFAULT_CAMPUS_LOCATIONS;

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState(availableCategories[0] || 'Bags');
  const [description, setDescription] = useState('');
  const [visibleCharacteristics, setVisibleCharacteristics] = useState('');
  const [dateTime, setDateTime] = useState(() => new Date().toISOString().slice(0, 16));
  const [location, setLocation] = useState(availableLocations[0]?.name || 'Central Library');
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const [custodyStatus, setCustodyStatus] = useState('Held at Campus Security Dispatch Desk');
  const [identifyingDetails, setIdentifyingDetails] = useState('');
  const [contactPreference, setContactPreference] = useState('Campus Email');
  const [contactValue, setContactValue] = useState(auth.currentUser?.email || '');

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageMimeType, setImageMimeType] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [stageText, setStageText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('Please select a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('Image must be smaller than 4MB.');
      return;
    }

    setImageFile(file);
    setImageMimeType(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setImagePreview(result);
      setImageBase64(result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!auth.currentUser) {
      setErrorMsg('Please sign in first to submit a report.');
      return;
    }

    if (!auth.currentUser.emailVerified) {
      setErrorMsg('Your email must be verified before submitting a report.');
      return;
    }

    if (itemName.trim().length < 2 || description.trim().length < 5) {
      setErrorMsg('Provide an item name and a clear description (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    try {
      let uploadedImageUrl = '';
      if (imageFile) {
        setStageText('Uploading item photo securely...');
        const formData = new FormData();
        formData.append('image', imageFile);
        const upRes = await authFetch('/api/upload', {
          method: 'POST',
          body: formData,
        });
        if (!upRes.ok) {
          const errJson = (await upRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || 'Image upload failed.');
        }
        const upData = (await upRes.json()) as { imageUrl: string };
        uploadedImageUrl = upData.imageUrl;
      }

      setStageText('Image & Description Detectives analyzing item...');
      const analyzeRes = await authFetch('/api/ai/analyze-item', {
        method: 'POST',
        body: JSON.stringify({
          itemName: itemName.trim(),
          category,
          description: description.trim(),
          visibleCharacteristics: visibleCharacteristics.trim(),
          imageUrl: uploadedImageUrl,
          imageBase64: !uploadedImageUrl && imageBase64 ? imageBase64 : undefined,
          imageMimeType: imageMimeType || undefined,
        }),
      });

      const analysis = analyzeRes.ok
        ? ((await analyzeRes.json()) as {
            visualTags: string[];
            detectedCategory: string;
            primaryColors: string[];
            brandGuess: string;
            summary: string;
            mode: 'gemini-ai' | 'heuristic-fallback';
          })
        : {
            visualTags: [category.toLowerCase()],
            detectedCategory: category,
            primaryColors: color ? [color.toLowerCase()] : [],
            brandGuess: brand || 'Unspecified',
            summary: `${itemName.trim()} reported at ${location}.`,
            mode: 'heuristic-fallback' as const,
          };

      setStageText('Saving report & isolating private identifying details...');
      let createdItemId = '';
      let createdReporterUid = auth.currentUser.uid;

      if (mode === 'lost') {
        const created = await createLostReport(
          {
            itemName: itemName.trim(),
            category,
            description: description.trim(),
            imageUrl: uploadedImageUrl,
            lastSeenDate: dateTime,
            lastSeenLocation: location,
            color: color.trim() || analysis.primaryColors[0] || '',
            brand: brand.trim() || analysis.brandGuess || '',
            aiVisualTags: analysis.visualTags,
            aiSummary: analysis.summary,
            aiMode: analysis.mode,
          },
          {
            identifyingDetails:
              identifyingDetails.trim() || 'Owner will confirm contents during verification.',
            contactPreference,
            contactValue: contactValue.trim() || auth.currentUser.email || '',
          },
        );
        createdItemId = created.id;
      } else {
        const created = await createFoundReport(
          {
            itemName: itemName.trim(),
            category,
            description: description.trim(),
            visibleCharacteristics: visibleCharacteristics.trim(),
            imageUrl: uploadedImageUrl,
            foundDate: dateTime,
            foundLocation: location,
            custodyStatus: custodyStatus.trim(),
            color: color.trim() || analysis.primaryColors[0] || '',
            brand: brand.trim() || analysis.brandGuess || '',
            aiVisualTags: analysis.visualTags,
            aiSummary: analysis.summary,
            aiMode: analysis.mode,
          },
          {
            identifyingDetails:
              identifyingDetails.trim() || visibleCharacteristics.trim() || description.trim(),
            custodyLocation: custodyStatus.trim(),
            contactPreference,
            contactValue: contactValue.trim() || auth.currentUser.email || '',
          },
        );
        createdItemId = created.id;
      }

      await logAgentActivity({
        agentName: 'Image Detective',
        action: `Analyzed ${mode} report: ${itemName.trim()}`,
        summary: analysis.summary,
        relatedItemId: createdItemId,
        confidence: 90,
        mode: analysis.mode,
      });

      setStageText('Match Coordinator scanning opposing campus reports...');
      const candidates =
        mode === 'lost'
          ? existingFoundItems
              .filter((f) => f.status !== 'Recovered' && f.status !== 'Closed')
              .map((f) => ({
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
              }))
          : existingLostItems
              .filter((l) => l.status !== 'Recovered' && l.status !== 'Closed')
              .map((l) => ({
                id: l.id,
                reporterUid: l.reporterUid,
                itemName: l.itemName,
                category: l.category,
                description: l.description,
                color: l.color,
                brand: l.brand,
                location: l.lastSeenLocation,
                date: l.lastSeenDate,
                imageUrl: l.imageUrl,
                aiVisualTags: l.aiVisualTags,
              }));

      let matchesSaved = 0;
      let matchMode: 'gemini-ai' | 'heuristic-fallback' = analysis.mode;

      if (candidates.length > 0) {
        const matchRes = await authFetch('/api/ai/match', {
          method: 'POST',
          body: JSON.stringify({
            source: {
              id: createdItemId,
              reporterUid: createdReporterUid,
              itemName: itemName.trim(),
              category,
              description: description.trim(),
              visibleCharacteristics: visibleCharacteristics.trim(),
              color: color.trim() || analysis.primaryColors[0] || '',
              brand: brand.trim() || analysis.brandGuess || '',
              location,
              date: dateTime,
              imageUrl: uploadedImageUrl,
              aiVisualTags: analysis.visualTags,
            },
            sourceType: mode,
            candidates,
            locations: availableLocations,
          }),
        });

        if (matchRes.ok) {
          const { matches } = (await matchRes.json()) as {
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

          for (const m of matches) {
            if (m.analysisMode) matchMode = m.analysisMode;
            const lostId = mode === 'lost' ? createdItemId : m.candidateId;
            const foundId = mode === 'found' ? createdItemId : m.candidateId;
            const lostOwnerUid = mode === 'lost' ? createdReporterUid : m.candidateReporterUid;
            const foundReporterUid = mode === 'found' ? createdReporterUid : m.candidateReporterUid;

            const savedMatch = await saveAiMatch({
              lostItemId: lostId,
              foundItemId: foundId,
              lostOwnerUid,
              foundReporterUid,
              lostItemName: mode === 'lost' ? itemName.trim() : m.candidateName,
              foundItemName: mode === 'found' ? itemName.trim() : m.candidateName,
              lostImageUrl: mode === 'lost' ? uploadedImageUrl : m.candidateImageUrl,
              foundImageUrl: mode === 'found' ? uploadedImageUrl : m.candidateImageUrl,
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
            matchesSaved += 1;

            await createNotification({
              recipientUid: lostOwnerUid,
              type: 'match',
              title: `Potential ${m.confidenceScore}% Match Identified`,
              message: `${m.candidateName} matched your report (${m.analysisMode === 'gemini-ai' ? 'Gemini AI' : 'Heuristic'}). Complete ownership verification to claim.`,
              relatedMatchId: savedMatch.id,
              relatedItemId: lostId,
            });
          }

          if (matchesSaved > 0) {
            await logAgentActivity({
              agentName: 'Match Coordinator',
              action: `Linked ${matchesSaved} candidate match(es) for ${itemName.trim()}`,
              summary: `Top match confidence ${matches[0].confidenceScore}% (${matchMode}).`,
              relatedItemId: createdItemId,
              confidence: matches[0].confidenceScore,
              mode: matchMode,
            });
          }
        }
      }

      onCompleted({
        itemName: itemName.trim(),
        matchesFound: matchesSaved,
        analysisMode: matchMode,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
      setStageText('');
    }
  };

  return (
    <div className="max-w-3xl mx-auto rounded-2xl border border-slate-800 bg-[#0B1120] p-6 sm:p-8 space-y-6">
      <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold text-white">
            {mode === 'lost' ? 'Report a Lost Item' : 'Report a Found Item'}
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            {mode === 'lost'
              ? 'Public details help AI match your item; private identifying clues stay hidden for ownership verification.'
              : 'Never include sensitive ID numbers publicly. Private clues remain encrypted in isolated storage.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-2 rounded-lg border border-slate-800 text-slate-400 hover:text-white"
          aria-label="Cancel report"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-sm text-rose-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {mode === 'lost' ? 'Item Name *' : 'Found Item Name *'}
            </label>
            <input
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder={mode === 'lost' ? 'e.g., Black Backpack' : 'e.g., Black Laptop Bag'}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {mode === 'lost' ? 'Last Seen Date & Time *' : 'Found Date & Time *'}
            </label>
            <input
              type="datetime-local"
              required
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {mode === 'lost' ? 'Last Seen Campus Location *' : 'Found Location *'}
            </label>
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              {availableLocations.map((loc) => (
                <option key={loc.id} value={loc.name}>
                  {loc.name} ({loc.zone})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Primary Color
            </label>
            <input
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="e.g., Matte Black, Silver, Navy"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Brand / Model (Optional)
            </label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g., Apple, Sony, Aer"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Public Description *
          </label>
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe appearance, size, and general context without exposing private serial numbers or personal IDs..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
          />
        </div>

        {mode === 'found' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Visible Characteristics
              </label>
              <input
                type="text"
                value={visibleCharacteristics}
                onChange={(e) => setVisibleCharacteristics(e.target.value)}
                placeholder="Outer wear, strap type, case color"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Current Item Custody Status *
              </label>
              <input
                type="text"
                required
                value={custodyStatus}
                onChange={(e) => setCustodyStatus(e.target.value)}
                placeholder="e.g., Turned in at Library Desk"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
        )}

        {/* Image Upload & Preview */}
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Upload Item Photo (JPEG, PNG, WebP up to 4MB)
          </label>
          <div className="rounded-xl border border-dashed border-slate-700 bg-[#060913] p-5 flex flex-col sm:flex-row items-center gap-5">
            {imagePreview ? (
              <img
                src={imagePreview}
                alt="Selected item preview"
                className="w-32 h-24 rounded-lg object-cover border border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-32 h-24 rounded-lg bg-[#0B1120] border border-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                <Upload className="w-6 h-6" />
              </div>
            )}
            <div className="flex-1 space-y-2">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="block w-full text-xs text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-500 cursor-pointer"
              />
              <p className="text-xs text-slate-500">
                Image Detective analyzes uploaded photos to extract visual attributes and rank
                matches.
              </p>
            </div>
          </div>
        </div>

        {/* Private Details Section */}
        <div className="rounded-xl border border-slate-800 bg-[#060913] p-5 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
            <CheckCircle2 className="w-4 h-4" />
            <span>Private Verification Clues (Never Shown Publicly)</span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {mode === 'lost'
                ? 'Private Identifying Details (stickers, lockscreen, contents, engraving)'
                : 'Hidden Identifying Details (only visible to owner/admin)'}
            </label>
            <textarea
              rows={2}
              value={identifyingDetails}
              onChange={(e) => setIdentifyingDetails(e.target.value)}
              placeholder="e.g., Blue carabiner inside front pocket, engraved initials M.L. on bottom..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1120] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Preferred Contact Method
              </label>
              <select
                value={contactPreference}
                onChange={(e) => setContactPreference(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1120] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value="Campus Email">Campus Email</option>
                <option value="SMS / Phone">SMS / Phone</option>
                <option value="Campus Security Desk Only">Campus Security Desk Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Private Contact Info
              </label>
              <input
                type="text"
                value={contactValue}
                onChange={(e) => setContactValue(e.target.value)}
                placeholder="email or phone"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1120] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl border border-slate-700 text-sm font-medium text-slate-300 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-sm font-semibold text-white transition-all disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {stageText || 'Processing...'}
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                {mode === 'lost' ? 'Submit Lost Report & Scan' : 'Submit Found Report & Match'}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
