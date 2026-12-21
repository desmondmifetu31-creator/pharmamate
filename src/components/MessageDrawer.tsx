import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { markMessageRead, sendRxMessage } from '../lib/dataService';
import {
  FIELD_LIMITS,
  type Prescription,
  type RxMessage,
  type UserProfile,
  type WorkspaceMode,
} from '../types/medication';
import { FOOD_META, FREQUENCY_META } from '../lib/schedule';

interface MessageDrawerProps {
  rx: Prescription | null;
  profile: UserProfile;
  workspaceMode: WorkspaceMode;
  onClose: () => void;
}

export function MessageDrawer({ rx, profile, workspaceMode, onClose }: MessageDrawerProps) {
  const [messages, setMessages] = useState<RxMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const rxId = rx?.rxId ?? null;
  const rxPatientId = rx?.patientId ?? null;
  const scopeField = rxPatientId === profile.uid ? 'patientId' : 'pharmacistId';

  useEffect(() => {
    if (!rxId) {
      setMessages([]);
      return;
    }
    setLoading(true);
    setError(null);
    const path = `prescriptions/${rxId}/messages`;
    const q = query(
      collection(db, path),
      where(scopeField, '==', profile.uid),
      limit(50),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => d.data() as RxMessage)
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER;
            const tb = b.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER;
            return ta - tb;
          });
        setMessages(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [rxId, scopeField, profile.uid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    if (!rxId) return;
    for (const msg of messages) {
      if (!msg.isRead && msg.senderId !== profile.uid) {
        void markMessageRead(rxId, msg.messageId);
      }
    }
  }, [messages, rxId, profile.uid]);

  if (!rx) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError(null);
    try {
      await sendRxMessage(rx, profile, workspaceMode, trimmed);
      setDraft('');
    } catch {
      setError('Unable to send message. Please check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  const formatMsgTime = (msg: RxMessage) => {
    if (!msg.createdAt) return 'Sending...';
    const d = msg.createdAt.toDate();
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-[#0F172A]/30 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative w-full max-w-md bg-white border-l border-[#E2E8F0] h-dvh flex flex-col">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-xs text-[#64748B] truncate">{rx.rxNumber}</p>
            <h2 className="font-display text-base font-semibold text-[#0F172A] truncate">
              {rx.medicationName} · {rx.dosage}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 truncate">
              {workspaceMode === 'patient'
                ? `Pharmacist: ${rx.pharmacistName}`
                : `Patient: ${rx.patientName}`}
              {' · '}
              {FREQUENCY_META[rx.frequency].shortLabel} · {FOOD_META[rx.withFood].shortLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close messages"
            className="p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 bg-[#F7F9FA]">
          {loading ? (
            <div className="space-y-3">
              <div className="h-16 rounded-lg bg-[#E2E8F0]/60 animate-pulse w-3/4" />
              <div className="h-16 rounded-lg bg-[#E2E8F0]/60 animate-pulse w-2/3 ml-auto" />
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-12 px-4">
              <p className="text-sm font-medium text-[#0F172A] mb-1">No messages yet</p>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Ask about timing, side effects, missed doses, or refills for {rx.medicationName}.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderId === profile.uid && msg.senderRole === workspaceMode;
              return (
                <div
                  key={msg.messageId}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div className="text-[11px] text-[#64748B] mb-1 px-1">
                    {msg.senderName} · {msg.senderRole === 'pharmacist' ? 'Pharmacist' : 'Patient'} ·{' '}
                    {formatMsgTime(msg)}
                  </div>
                  <div
                    className={`max-w-[85%] px-4 py-2.5 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                      isMine
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#0F172A]'
                    }`}
                  >
                    {msg.body}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSubmit} className="p-3.5 sm:p-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] border-t border-[#E2E8F0] bg-white">
          {error && (
            <p className="text-xs text-[#B91C1C] mb-2" role="alert">
              {error}
            </p>
          )}
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={FIELD_LIMITS.messageBodyMax}
              rows={2}
              placeholder={
                workspaceMode === 'patient'
                  ? 'Write a question for your pharmacist...'
                  : 'Send guidance or follow-up to the patient...'
              }
              className="flex-1 resize-none rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Send message"
              className="h-10 px-4 inline-flex items-center gap-1.5 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </div>
          <p className="text-[11px] text-[#64748B] mt-2">
            {draft.length}/{FIELD_LIMITS.messageBodyMax} characters
          </p>
        </form>
      </aside>
    </div>
  );
}
