import React, { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  Globe,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAirCare } from '../../context/AirCareContext';
import { chatWithAirCareApi } from '../../services/apiClient';
import {
  addChatMessage,
  createChatThread,
  deleteChatThread,
  subscribeToChatMessages,
  subscribeToChatThreads,
} from '../../services/firestoreService';
import type { ChatMessage, ChatThread } from '../../types/aircare';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const LANGUAGES = [
  'English',
  'Hindi',
  'Spanish',
  'French',
  'Arabic',
  'Mandarin',
  'Japanese',
  'German',
  'Portuguese',
];

const EXAMPLE_QUESTIONS = [
  'Is it safe to go for a morning walk today?',
  'How can I reduce indoor dust?',
  'How can my family reduce vehicle emissions?',
  'What should I do when PM2.5 is high?',
  'Suggest a low-emission routine for a student.',
  'How can I make my home more pollution-conscious on a limited budget?',
];

export function AIAssistantView() {
  const { user, profile, activeLocation, airQuality, addToast } = useAirCare();

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [language, setLanguage] = useState<string>(profile?.preferences?.language || 'English');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [threadToDelete, setThreadToDelete] = useState<ChatThread | null>(null);
  const [deleting, setDeleting] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeToChatThreads(user.uid, (list) => {
      setThreads(list);
      setActiveThreadId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    });
    return () => unsub();
  }, [user]);

  useEffect(() => {
    if (!user || !activeThreadId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeToChatMessages(user.uid, activeThreadId, setMessages);
    return () => unsub();
  }, [user, activeThreadId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = async () => {
    if (!user) return;
    try {
      const id = await createChatThread(user.uid, 'New AirCare Consultation', language);
      setActiveThreadId(id);
    } catch {
      addToast('Could not create new chat thread', 'error');
    }
  };

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || !user || sending) return;

    setInput('');
    setSending(true);
    try {
      let threadId = activeThreadId;
      let isFirstMessage = messages.length === 0;
      if (!threadId) {
        threadId = await createChatThread(user.uid, text.slice(0, 72), language);
        setActiveThreadId(threadId);
        isFirstMessage = true;
      }

      await addChatMessage(
        user.uid,
        threadId,
        'user',
        text,
        language,
        isFirstMessage ? text.slice(0, 72) : undefined
      );

      const historyPayload = messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const resp = await chatWithAirCareApi({
        message: text,
        history: historyPayload,
        language,
        profile,
        airQuality,
      });

      await addChatMessage(user.uid, threadId, 'assistant', resp.reply, language);
    } catch (err) {
      addToast(
        'AirCare Assistant could not reply',
        'error',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleConfirmDeleteThread = async () => {
    if (!user || !threadToDelete) return;
    setDeleting(true);
    try {
      await deleteChatThread(user.uid, threadToDelete.id);
      if (activeThreadId === threadToDelete.id) {
        setActiveThreadId(null);
      }
      setThreadToDelete(null);
      addToast('Conversation deleted', 'info');
    } catch {
      addToast('Failed to delete conversation', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E1E7E0] dark:border-[#20312A]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">AirCare Assistant</h1>
          <p className="text-sm text-[#5A6B63] dark:text-[#96ABA0] mt-1">
            Location-aware environmental guidance powered by Gemini · Multilingual support
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#15201C] border border-[#D4DDD4] dark:border-[#283B33]">
            <Globe className="w-3.5 h-3.5 text-[#174C3A] dark:text-[#A7C9AE]" />
            <select
              aria-label="Assistant language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-transparent text-xs font-medium focus:outline-none"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang} className="dark:bg-[#15201C]">
                  {lang}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-xs font-medium whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Chat
          </button>
        </div>
      </section>

      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Saved Conversations List */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-4 flex flex-col max-h-[640px]">
          <p className="text-xs font-semibold text-[#4B5C54] dark:text-[#A8BBB1] px-2 mb-3">
            Saved Conversations ({threads.length})
          </p>
          <div className="flex-1 overflow-y-auto space-y-1">
            {threads.length === 0 ? (
              <p className="text-xs text-[#64756D] dark:text-[#8DA297] p-3">
                Ask your first question to start a saved conversation.
              </p>
            ) : (
              threads.map((t) => {
                const active = t.id === activeThreadId;
                return (
                  <div
                    key={t.id}
                    className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl transition-colors ${
                      active
                        ? 'bg-[#E9F3EC] dark:bg-[#1A3429] text-[#174C3A] dark:text-[#D7E8A8]'
                        : 'hover:bg-[#F3F6F1] dark:hover:bg-[#1B2B25] text-[#46574F] dark:text-[#A8BBB1]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveThreadId(t.id)}
                      className="flex-1 min-w-0 text-left flex items-center gap-2"
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-xs font-medium truncate">{t.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setThreadToDelete(t)}
                      aria-label={`Delete conversation ${t.title}`}
                      className="p-1 rounded text-[#7A8A82] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] opacity-70 group-hover:opacity-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
          <div className="pt-3 mt-3 border-t border-[#EAEFEA] dark:border-[#20312A] text-[11px] text-[#607169] dark:text-[#8CA196] leading-relaxed">
            Context attached: {activeLocation?.name || profile?.city || 'Not set'} ·{' '}
            {airQuality?.aqi.value !== null && airQuality?.aqi.value !== undefined
              ? `${airQuality.aqi.scale === 'european_aqi' ? 'EAQI' : 'US AQI'} ${airQuality.aqi.value}`
              : 'Live AQI unavailable'}
          </div>
        </aside>

        {/* Main Chat Workspace */}
        <section className="lg:col-span-8 xl:col-span-9 bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl flex flex-col h-[640px] overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col justify-center max-w-2xl mx-auto space-y-6">
                <div>
                  <h2 className="text-lg font-semibold">How can AirCare Assistant help today?</h2>
                  <p className="text-xs text-[#5E6F67] dark:text-[#94A99E] mt-1 leading-relaxed">
                    Ask in English, Hindi, Spanish, French, Arabic, Mandarin, Japanese, or other
                    languages. Responses use your real environmental readings when available and
                    clearly distinguish facts, estimates, and suggestions.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  {EXAMPLE_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSend(q)}
                      className="text-left p-3.5 rounded-xl bg-[#F6F8F4] dark:bg-[#101A16] border border-[#E0E7DF] dark:border-[#23352D] hover:border-[#174C3A] dark:hover:border-[#A7C9AE] text-xs font-medium text-[#35463E] dark:text-[#C5D6CD] transition-colors leading-relaxed"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#174C3A] text-white'
                        : 'bg-[#F4F7F2] dark:bg-[#111C18] border border-[#E0E7DF] dark:border-[#24362E] text-[#24312B] dark:text-[#E5EEE8]'
                    }`}
                  >
                    {msg.role === 'assistant' ? (
                      <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-li:my-0.5">
                        <Markdown>{msg.content}</Markdown>
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    )}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="px-4 py-3 rounded-2xl bg-[#F4F7F2] dark:bg-[#111C18] border border-[#E0E7DF] dark:border-[#24362E] text-xs text-[#5E6F67] dark:text-[#94A99E]">
                  AirCare Assistant is checking your local air context and drafting a response...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="p-4 border-t border-[#EAEFEA] dark:border-[#20312A] space-y-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="flex gap-2.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
                placeholder={`Ask AirCare Assistant in ${language}...`}
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm focus:outline-none focus:border-[#174C3A]"
              />
              <button
                type="submit"
                disabled={sending || input.trim().length === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
            <p className="text-[11px] text-[#64756D] dark:text-[#8BA095] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#174C3A] dark:text-[#A7C9AE]" />
              Environmental guidance only — not a medical diagnosis. Never relies on fabricated live AQI values.
            </p>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(threadToDelete)}
        title="Delete conversation?"
        description="This permanently removes this conversation thread and all of its messages from your Firestore history."
        confirmLabel="Delete Chat"
        destructive
        busy={deleting}
        onConfirm={handleConfirmDeleteThread}
        onCancel={() => setThreadToDelete(null)}
      />
    </div>
  );
}
