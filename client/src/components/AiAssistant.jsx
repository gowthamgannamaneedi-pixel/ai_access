import React, { useState } from 'react';
import { API } from '../services/api';
import { usePOS } from '../context/POSContext';
import { Bot, Mic, Send, Sparkles } from 'lucide-react';

export const AiAssistant = () => {
  const { addToCart, fetchProducts } = usePOS();
  const [prompt, setPrompt] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: 'ai',
      text: 'Hello! I am your QuickBill AI Assistant powered by Google Gemini. Ask me to add products to cart, check inventory, or generate sales reports.'
    }
  ]);

  const handleSend = async (textToSend) => {
    const text = textToSend || prompt;
    if (!text.trim()) return;

    const userMsg = { sender: 'user', text };
    setMessages(prev => [...prev, userMsg]);
    if (!textToSend) setPrompt('');
    setIsThinking(true);

    try {
      const res = await API.sendVoiceCommand(text);
      if (res.success) {
        const aiMsg = { sender: 'ai', text: res.response || res.message || 'Command executed successfully.' };
        setMessages(prev => [...prev, aiMsg]);

        // Auto-action handling
        if (res.action === 'ADD_TO_CART' && res.product) {
          addToCart(res.product);
        } else if (res.action === 'REFRESH_INVENTORY') {
          fetchProducts();
        }
      } else {
        setMessages(prev => [...prev, { sender: 'ai', text: `⚠️ ${res.message || 'AI request error'}` }]);
      }
    } catch (err) {
      setMessages(prev => [...prev, { sender: 'ai', text: `⚠️ ${err.message || 'AI Assistant unavailable'}` }]);
    } finally {
      setIsThinking(false);
    }
  };

  const startVoiceInput = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('Speech Recognition is not supported in this browser. Please use Chrome or Edge.');
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      handleSend(transcript);
    };

    recognition.start();
  };

  return (
    <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '1.25rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', height: '600px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', paddingBottom: '1rem', borderBottom: '1px solid #E2E8F0' }}>
        <div style={{ width: '40px', height: '40px', background: '#EFF6FF', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2563EB' }}>
          <Bot size={24} />
        </div>
        <div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: '700', color: '#0F172A' }}>Google Gemini AI Voice & Assistant</h3>
          <p style={{ fontSize: '0.78rem', color: '#64748B' }}>Smart voice control for billing, inventory & sales insights</p>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 0', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        {messages.map((msg, idx) => (
          <div
            key={idx}
            style={{
              alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '80%',
              background: msg.sender === 'user' ? '#2563EB' : '#F8FAFC',
              color: msg.sender === 'user' ? '#FFFFFF' : '#0F172A',
              border: msg.sender === 'user' ? 'none' : '1px solid #E2E8F0',
              borderRadius: '12px',
              padding: '0.75rem 1rem',
              fontSize: '0.9rem',
              lineHeight: '1.4'
            }}
          >
            {msg.sender === 'ai' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', fontWeight: '700', color: '#2563EB', marginBottom: '0.35rem' }}>
                <Sparkles size={12} /> Gemini POS AI
              </div>
            )}
            {msg.text}
          </div>
        ))}
        {isThinking && (
          <div style={{ alignSelf: 'flex-start', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '0.75rem 1rem', fontSize: '0.85rem', color: '#64748B' }}>
            ✨ Gemini AI is analyzing request...
          </div>
        )}
      </div>

      {/* Input controls */}
      <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} style={{ display: 'flex', gap: '0.5rem', borderTop: '1px solid #E2E8F0', paddingTop: '1rem' }}>
        <button
          type="button"
          onClick={startVoiceInput}
          style={{
            padding: '0.75rem',
            background: isListening ? '#FEF2F2' : '#EFF6FF',
            color: isListening ? '#DC2626' : '#2563EB',
            border: isListening ? '1px solid #DC2626' : '1px solid #2563EB',
            borderRadius: '10px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          title="Speak command"
        >
          <Mic size={18} />
        </button>

        <input
          type="text"
          placeholder="Ask AI e.g. 'Add 2 apples', 'What is total revenue today?'"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          style={{ flex: 1, padding: '0.75rem 1rem', border: '1px solid #E2E8F0', borderRadius: '10px', fontSize: '0.9rem', outline: 'none' }}
        />

        <button
          type="submit"
          style={{ padding: '0.75rem 1.25rem', background: '#2563EB', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
        >
          <Send size={16} /> Send
        </button>
      </form>
    </div>
  );
};
