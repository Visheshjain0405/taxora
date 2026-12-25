import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageSquare, Send, X } from 'lucide-react';
import {
  INITIAL_QUICK_REPLIES,
  WELCOME_MESSAGE,
  matchChatbotQuery,
} from '../../data/chatbotKnowledge';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';
import { ChatbotHeader } from './ChatbotHeader';
import { ChatMessage } from './ChatMessage';
import { QuickReplies } from './QuickReplies';

function createMessageId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function ChatbotWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const launcherRef = useRef(null);
  const wasOpenRef = useRef(false);

  const location = useLocation();
  const navigate = useNavigate();
  const { prefersReducedMotion } = useMotionPreferences();

  const latestBotMessage = [...messages].reverse().find((msg) => msg.sender === 'bot');
  const activeQuickReplies = latestBotMessage?.quickReplies || INITIAL_QUICK_REPLIES;

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isOpen]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      wasOpenRef.current = true;
      return () => clearTimeout(timer);
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      launcherRef.current?.focus();
    }
    return undefined;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const sendMessage = (rawText) => {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return;

    const result = matchChatbotQuery(trimmed);
    if (!result) return;

    const userMsg = {
      id: createMessageId('user'),
      sender: 'user',
      text: trimmed,
    };

    const botMsg = {
      id: createMessageId('bot'),
      sender: 'bot',
      text: result.text,
      cta: result.cta,
      quickReplies: result.quickReplies,
    };

    setMessages((prev) => [...prev, userMsg, botMsg]);
    setInput('');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    sendMessage(input);
  };

  const handleInputKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage(input);
    }
  };

  const handleReset = () => {
    setMessages([WELCOME_MESSAGE]);
    setInput('');
    inputRef.current?.focus();
  };

  const handleNavigateToSection = (targetId) => {
    const scrollToTarget = () => {
      const target = document.getElementById(targetId);
      if (!target) return;
      const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    };

    if (window.innerWidth < 640) {
      setIsOpen(false);
    }

    if (location.pathname === '/') {
      scrollToTarget();
    } else {
      navigate('/');
      setTimeout(scrollToTarget, 120);
    }
  };

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end sm:right-6 sm:bottom-6">
      {/* Chat Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            id="taxora-chatbot-panel"
            role="dialog"
            aria-label="Taxora Assistant chat"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: 'easeOut' }}
            className="mb-3 flex w-[calc(100vw-2rem)] max-w-[380px] origin-bottom-right flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl"
            style={{ height: 'min(72vh, 520px)' }}
          >
            <ChatbotHeader onReset={handleReset} onClose={() => setIsOpen(false)} />

            {/* Messages */}
            <div
              className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
              aria-live="polite"
              aria-label="Chat messages"
            >
              {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  onNavigateToSection={handleNavigateToSection}
                />
              ))}

              <QuickReplies options={activeQuickReplies} onSelect={sendMessage} />
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <form
              onSubmit={handleSubmit}
              className="border-t border-slate-200 bg-white px-3 py-2.5"
            >
              <div className="flex items-end gap-2">
                <label htmlFor="taxora-chat-input" className="sr-only">
                  Ask a question about Taxora
                </label>
                <textarea
                  id="taxora-chat-input"
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Ask about features, security, or early access..."
                  className="max-h-24 min-h-[38px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs transition hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-1.5 text-[10px] text-slate-400">
                Press Enter to send · Shift+Enter for new line
              </p>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Floating Launcher Button */}
      <motion.button
        ref={launcherRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
        aria-expanded={isOpen}
        aria-controls="taxora-chatbot-panel"
        aria-label={isOpen ? 'Close Taxora Assistant' : 'Open Taxora Assistant'}
        className="flex h-13 w-13 items-center justify-center rounded-full bg-slate-900 text-white shadow-lg ring-1 ring-slate-900/10 transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:h-14 sm:w-14"
      >
        {isOpen ? (
          <X className="h-6 w-6" aria-hidden="true" />
        ) : (
          <MessageSquare className="h-6 w-6 text-blue-400" aria-hidden="true" />
        )}
      </motion.button>
    </div>
  );
}
