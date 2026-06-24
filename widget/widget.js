(function() {
    // Universal AI Agent - Invisible Voice-Only Version
    const scriptTag = document.currentScript;
    const siteId = scriptTag ? (scriptTag.getAttribute('data-site-id') || 'default') : 'default';
    const sessionId = 'sess_' + Math.random().toString(36).substr(2, 9);
    const BACKEND_URL = 'http://localhost:3000/api/chat';

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    let recognition = null;
    let isSpeaking = false;
    let hasGreeted = false;

    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.continuous = false; // We will manually restart it if needed
        recognition.interimResults = false;
        
        recognition.onresult = function(event) {
            const transcript = event.results[0][0].transcript;
            console.log("User said:", transcript);
            sendMessage(transcript);
        };
        
        recognition.onerror = function(event) {
            console.error("Speech recognition error", event.error);
            // If it errors (e.g. no speech detected), restart it after a brief pause unless we are speaking
            if (!isSpeaking) {
                setTimeout(() => {
                    try { recognition.start(); } catch(e) {}
                }, 1000);
            }
        };
        
        recognition.onend = function() {
            // Keep listening if we aren't currently speaking
            if (!isSpeaking) {
                try { recognition.start(); } catch(e) {}
            }
        };
    } else {
        console.warn("SpeechRecognition is not supported in this browser.");
    }

    let selectedVoice = null;

    // Load and lock a single consistent voice for the agent
    function setConsistentVoice() {
        if (!selectedVoice && 'speechSynthesis' in window) {
            const voices = window.speechSynthesis.getVoices();
            if (voices.length > 0) {
                // Try to find a standard English voice, default to the first available
                selectedVoice = voices.find(v => v.lang.startsWith('en-') && v.name.includes('Google'))
                             || voices.find(v => v.lang.startsWith('en-'))
                             || voices[0];
            }
        }
    }

    // Some browsers load voices asynchronously
    if ('speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = setConsistentVoice;
        setConsistentVoice();
    }

    async function sendMessage(text) {
        if (!text.trim()) return;
        
        try {
            const res = await fetch(BACKEND_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ site_id: siteId, session_id: sessionId, message: text })
            });
            const data = await res.json();
            
            if (data.response) {
                console.log("Agent response:", data.response);
                speakText(data.response);
            }
        } catch (err) {
            console.error('Agent Backend error:', err);
            speakText("Sorry, I am having trouble connecting to my server right now.");
        }
    }

    function speakText(text) {
        if ('speechSynthesis' in window) {
            // Cancel any currently playing speech so voices don't overlap
            window.speechSynthesis.cancel();

            // Stop listening while speaking to prevent the agent from hearing itself
            isSpeaking = true;
            if (recognition) {
                try { recognition.abort(); } catch(e) {}
            }

            // Strip markdown formatting so the TTS engine doesn't read it out loud
            const cleanText = text.replace(/[*#_`~]/g, '').replace(/-\s/g, '');
            const utterance = new SpeechSynthesisUtterance(cleanText);
            
            // Apply the locked consistent voice
            if (selectedVoice) {
                utterance.voice = selectedVoice;
            }
            
            utterance.onend = function() {
                isSpeaking = false;
                // Resume listening after finishing speaking
                if (recognition) {
                    try { recognition.start(); } catch(e) {}
                }
            };
            
            utterance.onerror = function() {
                isSpeaking = false;
            }

            window.speechSynthesis.speak(utterance);
        }
    }

    // Auto-greet like a physical salesman
    function autoGreet() {
        if (hasGreeted) return;
        hasGreeted = true;
        
        console.log("Agent Activated. Welcoming user...");
        speakText("Welcome to our store! I am your AI assistant. How can I help you today?");
    }

    // Many browsers block autoplay audio until the user interacts with the page.
    // We attach it to the first click anywhere on the page.
    document.addEventListener('click', autoGreet, { once: true });

})();
