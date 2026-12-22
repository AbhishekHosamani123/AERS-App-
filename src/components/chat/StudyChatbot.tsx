import { useEffect, useRef, useState } from 'react';
import { KeyError, sendStudyQuestion, type ChatMessage } from '../../services/groqService';
import { readGroqKey, removeGroqKey } from '../../services/groqKey';
import { GroqKeySetup } from './GroqKeySetup';
import { MarkdownRenderer } from './MarkdownRenderer';
import { Icon } from '../icons/Icon';
import { showToast } from '../../state/toastStore';
import './StudyChatbot.css';

const STORAGE_KEY = 'aers_study_chat_v2';

const SUGGESTIONS = ['How do I finish a level?', 'What is the Employability Passport?', 'What should I do next?', 'How do I change my phone?'];

const INITIAL_GREETING: ChatMessage = {
  id: 'init-msg-1',
  role: 'assistant',
  timestamp: Date.now(),
  content: 'Hi! How can I help you with AERS?',
};

export function StudyChatbot() {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map((m) => (m.id === INITIAL_GREETING.id ? INITIAL_GREETING : m));
      }
    } catch {
      // ignore
    }
    return [INITIAL_GREETING];
  });

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasKey, setHasKey] = useState(() => readGroqKey() !== '');
  const [keyNotice, setKeyNotice] = useState('');
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll chat log on new messages
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, loading, hasKey]);

  // Persist messages to local storage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // ignore
    }
  }, [messages]);

  const handleSend = async (suggestion?: string) => {
    const textToSend = (suggestion ?? input).trim();
    if (!textToSend || loading) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: textToSend,
      timestamp: Date.now(),
    };

    const newHistory = [...messages, userMessage];
    setMessages(newHistory);
    setInput('');
    setLoading(true);

    try {
      const replyText = await sendStudyQuestion(messages, textToSend);
      const botMessage: ChatMessage = {
        id: `bot-${Date.now()}`,
        role: 'assistant',
        content: replyText,
        timestamp: Date.now(),
      };
      setMessages([...newHistory, botMessage]);
    } catch (err: any) {
      if (err instanceof KeyError) {
        removeGroqKey();
        setKeyNotice(err.message);
        setHasKey(false);
        setMessages(messages);
        setInput(textToSend);
        return;
      }
      const errorMessage: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content: `⚠️ ${
          err?.message || 'Unable to connect to the assistant right now. Please try again.'
        }`,
        timestamp: Date.now(),
      };
      setMessages([...newHistory, errorMessage]);
      showToast('Could not get an answer', 'error');
    } finally {
      setLoading(false);
    }
  };

  const copyAnswer = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied to clipboard', 'success');
    } catch {
      showToast('Could not copy', 'error');
    }
  };

  const header = (
    <div className="study-bot__head">
      <span className="study-bot__avatar"><Icon name="chat" size={20} /></span>
      <div className="study-bot__who">
        <h1>AERS Assistant</h1>
        <p><i className={hasKey ? 'is-on' : ''} />{hasKey ? 'Ready to help' : 'Add your Groq key to start'}</p>
      </div>
      {hasKey && (
        <>
          <button type="button" className="study-bot__headbtn" aria-label="Clear chat" onClick={() => { if (window.confirm('Clear this chat?')) setMessages([INITIAL_GREETING]); }}><Icon name="trash" size={18} /></button>
          <button type="button" className="study-bot__headbtn" aria-label="Change Groq key" onClick={() => { if (window.confirm('Remove your Groq key from this phone? You can paste a new one.')) { removeGroqKey(); setKeyNotice(''); setHasKey(false); } }}><Icon name="lock" size={18} /></button>
        </>
      )}
    </div>
  );

  if (!hasKey) {
    return (
      <div className="study-bot">
        {header}
        <GroqKeySetup notice={keyNotice} onReady={() => { setHasKey(true); showToast('Chat is ready', 'success'); }} />
      </div>
    );
  }

  return (
    <div className="study-bot">
      {header}
      {/* Chat Messages Feed — Pure User Messages & AI Responses */}
      <div className="study-bot__messages" ref={chatContainerRef}>
        {messages.map((m) => {
          const isMe = m.role === 'user';
          return (
            <div
              key={m.id}
              className={`study-bot__item ${
                isMe ? 'study-bot__item--user' : 'study-bot__item--ai'
              }`}
            >
              {isMe ? (
                /* User Message in Bubble */
                <div className="study-bot__user-bubble">
                  <p>{m.content}</p>
                </div>
              ) : (
                /* AI Reply (Not in bubble — clean direct text) */
                <div className="study-bot__ai-reply">
                  <div className="study-bot__ai-content">
                    <MarkdownRenderer content={m.content} />
                  </div>
                  <div className="study-bot__ai-actions">
                    <button
                      className="study-bot__copy-action"
                      onClick={() => copyAnswer(m.content)}
                      type="button"
                      title="Copy response"
                    >
                      <Icon name="copy" size={12} />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {messages.length === 1 && !loading && (
          <div className="study-bot__suggest">
            {SUGGESTIONS.map((q) => <button key={q} type="button" onClick={() => handleSend(q)}>{q}</button>)}
          </div>
        )}
        {/* Loading Indicator */}
        {loading && (
          <div className="study-bot__item study-bot__item--ai">
            <div className="study-bot__ai-reply">
              <div className="study-bot__typing">
                <span className="study-bot__typing-dot" />
                <span className="study-bot__typing-dot" />
                <span className="study-bot__typing-dot" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Clean Minimal Input Bar */}
      <div className="study-bot__input-bar">
        <form
          className="study-bot__form"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <input
            ref={inputRef}
            type="text"
            placeholder="Ask about AERS..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            className="study-bot__input"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="study-bot__send"
            aria-label="Send"
          >
            <Icon name="arrow-right" size={17} />
          </button>
        </form>
      </div>
    </div>
  );
}
