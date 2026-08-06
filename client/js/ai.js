// QuickBill POS - "Hey Access" Enterprise Voice Assistant (Pure Client-Side NLP - 100% Offline & Keyless)

class VoiceAssistant {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.initSpeechRecognition();
  }

  initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn('[Voice Assistant] Web Speech API SpeechRecognition not supported in this browser.');
      return;
    }

    try {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = false;
      this.recognition.interimResults = false;
      this.recognition.lang = 'en-US';

      this.recognition.onstart = () => {
        this.isListening = true;
        this.updateMicStatusUI(true);
        this.showToast('🎙️ Listening... Speak your command (e.g., "add milk", "checkout", "scan barcode")');
      };

      this.recognition.onend = () => {
        this.isListening = false;
        this.updateMicStatusUI(false);
      };

      this.recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        console.log(`[Voice Assistant Heard]: "${transcript}"`);
        this.handleTranscript(transcript);
      };

      this.recognition.onerror = (err) => {
        console.warn('[Voice Assistant Error]:', err.error);
        this.isListening = false;
        this.updateMicStatusUI(false);
        if (err.error === 'not-allowed') {
          this.promptManualVoiceCommand('Microphone permission blocked. Type your voice command below:');
        }
      };
    } catch (e) {
      console.warn('[Voice Assistant Init Error]:', e.message);
    }
  }

  toggleListening() {
    if (!this.recognition) {
      this.promptManualVoiceCommand();
      return;
    }

    if (this.isListening) {
      try { this.recognition.stop(); } catch (e) {}
    } else {
      try {
        this.recognition.start();
      } catch (e) {
        this.promptManualVoiceCommand();
      }
    }
  }

  updateMicStatusUI(active) {
    const btn = document.getElementById('btn-voice-ai');
    if (!btn) return;
    if (active) {
      btn.style.background = '#FEF2F2';
      btn.style.borderColor = '#DC2626';
      btn.style.color = '#DC2626';
      btn.innerHTML = `🔴 <span style="font-weight:700;">Listening...</span>`;
    } else {
      btn.style.background = 'var(--primary-light)';
      btn.style.borderColor = 'rgba(37, 99, 235, 0.2)';
      btn.style.color = 'var(--primary)';
      btn.innerHTML = `✨ <span>"Hey Access" Voice AI</span>`;
    }
  }

  speak(text) {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        window.speechSynthesis.speak(utterance);
      }
    } catch (e) {}
  }

  showToast(msg) {
    const toast = document.getElementById('ai-toast');
    if (toast) {
      toast.innerText = msg;
      toast.style.display = 'block';
      setTimeout(() => toast.style.display = 'none', 4000);
    }
  }

  promptManualVoiceCommand(customMsg = null) {
    const text = prompt(customMsg || '🎙️ "Hey Access" Voice AI Command Terminal:\nType any voice command (e.g. "add milk", "scan barcode", "checkout", "clear cart", "language telugu"):');
    if (text) {
      this.handleTranscript(text);
    }
  }

  // Pure Client-Side Intent Parser (100% Keyless, Instant & Offline)
  parseIntent(transcript) {
    const raw = transcript.toLowerCase().trim();

    // 1. ADD TO CART
    if (raw.includes('add') || raw.includes('cart') || raw.includes('get') || raw.includes('want') || raw.includes('buy')) {
      let target = raw.replace(/add|to|cart|please|hey|access|get|me|i|want|buy|pack|of|bottle/g, '').trim();
      return { action: 'ADD_TO_CART', target };
    }

    // 2. SCAN BARCODE
    if (raw.includes('scan') || raw.includes('barcode') || raw.includes('camera')) {
      return { action: 'OPEN_BARCODE_SCANNER' };
    }

    // 3. CHECKOUT / PAY
    if (raw.includes('checkout') || raw.includes('pay') || raw.includes('bill') || raw.includes('finish') || raw.includes('done')) {
      return { action: 'TRIGGER_CHECKOUT' };
    }

    // 4. CLEAR CART
    if (raw.includes('clear') || raw.includes('empty') || raw.includes('reset')) {
      return { action: 'CLEAR_CART' };
    }

    // 5. SEARCH PRODUCT
    if (raw.includes('search') || raw.includes('find') || raw.includes('show')) {
      let target = raw.replace(/search|find|show|for|product/g, '').trim();
      return { action: 'SEARCH_PRODUCT', target };
    }

    // 6. LANGUAGE SWITCH
    if (raw.includes('telugu')) return { action: 'CHANGE_LANG', target: 'te' };
    if (raw.includes('tamil')) return { action: 'CHANGE_LANG', target: 'ta' };
    if (raw.includes('hindi')) return { action: 'CHANGE_LANG', target: 'hi' };
    if (raw.includes('spanish') || raw.includes('espanol')) return { action: 'CHANGE_LANG', target: 'es' };
    if (raw.includes('english')) return { action: 'CHANGE_LANG', target: 'en' };

    // Default fallback attempt: treatment as product add
    return { action: 'ADD_TO_CART', target: raw };
  }

  handleTranscript(transcript) {
    if (!transcript) return;
    this.showToast(`🎙️ Voice Command: "${transcript}"`);

    const intent = this.parseIntent(transcript);
    this.executeAction(intent.action, intent.target, transcript);
  }

  executeAction(action, target, rawTranscript) {
    const app = window.POS_APP;

    switch (action) {
      case 'ADD_TO_CART':
        if (!target) {
          this.speak('Please specify product name to add.');
          return;
        }
        if (app && app.products) {
          const cleanTarget = target.toLowerCase();
          const match = app.products.find(p => 
            p.name.toLowerCase().includes(cleanTarget) ||
            p.category.toLowerCase().includes(cleanTarget) ||
            p.barcode.includes(cleanTarget)
          );

          if (match) {
            app.addToCart(match);
            this.speak(`Added ${match.name} to cart.`);
            this.showToast(`✨ Voice AI: Added "${match.name}" (₹${match.price.toFixed(2)}) to cart!`);
          } else {
            this.speak(`Product ${target} not found in inventory.`);
            this.showToast(`⚠️ Voice AI: Product "${target}" not found in store catalog.`);
          }
        }
        break;

      case 'OPEN_BARCODE_SCANNER':
        this.speak('Opening barcode scanner.');
        if (app) app.openScannerModal();
        break;

      case 'TRIGGER_CHECKOUT':
        this.speak('Processing checkout.');
        if (app) app.processCheckout();
        break;

      case 'CLEAR_CART':
        this.speak('Clearing billing cart.');
        if (app) app.clearCart();
        break;

      case 'SEARCH_PRODUCT':
        if (app && target) {
          const searchInput = document.getElementById('search-input');
          if (searchInput) {
            searchInput.value = target;
            app.filterProducts();
          }
          this.speak(`Searching for ${target}`);
        }
        break;

      case 'CHANGE_LANG':
        if (app && target) {
          const langSelect = document.getElementById('lang-selector');
          if (langSelect) langSelect.value = target;
          app.changeLanguage(target);
          this.speak(`Language changed`);
        }
        break;

      default:
        this.speak(`Command ${rawTranscript} executed.`);
    }
  }
}

window.VoiceAssistantInstance = new VoiceAssistant();
