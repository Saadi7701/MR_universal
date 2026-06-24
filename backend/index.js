const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const sqlite3 = require('sqlite3').verbose();
const { OpenAI } = require('openai');

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Initialize SQLite Database
const db = new sqlite3.Database('./database.sqlite', (err) => {
  if (err) {
    console.error('Error opening database', err.message);
  } else {
    console.log('Connected to the SQLite database.');
    db.run(`CREATE TABLE IF NOT EXISTS sites (
      site_id TEXT PRIMARY KEY,
      capabilities_url TEXT
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS sessions (
      session_id TEXT PRIMARY KEY,
      site_id TEXT,
      history TEXT
    )`);
  }
});

// Initialize OpenAI client for OpenRouter
const openai = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Universal AI Agent Backend is running with OpenRouter.' });
});

// Helper to fetch capabilities
async function fetchCapabilities(url) {
  try {
    const response = await fetch(url);
    return await response.json();
  } catch (error) {
    console.error("Failed to fetch capabilities:", error);
    return null;
  }
}

// Agent interaction endpoint
app.post('/api/chat', async (req, res) => {
  const { site_id, session_id, message } = req.body;

  if (!site_id || !message) {
    return res.status(400).json({ error: 'site_id and message are required' });
  }

  try {
    const capabilitiesUrl = "http://localhost:4000/api/agent/capabilities";
    const capabilities = await fetchCapabilities(capabilitiesUrl);

    if (!capabilities) {
      return res.status(500).json({ error: "Could not fetch site capabilities." });
    }

    const systemInstruction = `You are a conversational AI voice assistant for a ${capabilities.business_type}. 
You must speak naturally, warmly, and exactly as a human salesperson would speak. 
CRITICAL RULES FOR VOICE:
1. DO NOT use any markdown formatting (no asterisks, bolding, hashes, bullet points, etc) because your text is being read aloud by a Text-to-Speech engine.
2. Keep your answers short, conversational, and direct.
3. If a user asks a casual question (like "hello" or "how are you"), respond naturally and warmly without using tools.
4. You can understand English, Urdu, Hindi, Arabic, and mixed languages like Roman Urdu. Always respond in the user's language unless requested otherwise.
5. If the user asks for a product, use the tool to find it, then describe the result naturally (e.g. "I found a Black Hoodie for 35 dollars.").`;

    const history = [
      { role: "system", content: systemInstruction },
      { role: "user", content: message }
    ];

    // Convert capability tools to OpenAI/OpenRouter Function Calling schema
    const openAiTools = capabilities.tools.map(tool => {
        return {
            type: "function",
            function: {
                name: tool.name,
                description: tool.description,
                parameters: tool.parameters
            }
        };
    });

    // 1. Initial Generation
    let chatResponse = await openai.chat.completions.create({
        model: 'openai/gpt-4o-mini', // or 'google/gemini-flash-1.5' or any OpenRouter model
        messages: history,
        tools: openAiTools,
        temperature: 0.7
    });

    const responseMessage = chatResponse.choices[0].message;
    let finalMessage = "";

    // 2. Handle Function Calls (Tool Router)
    if (responseMessage.tool_calls && responseMessage.tool_calls.length > 0) {
        history.push(responseMessage); // Add the assistant's tool call to history
        
        for (const call of responseMessage.tool_calls) {
            console.log(`LLM requested tool call: ${call.function.name} with args:`, call.function.arguments);
            
            const endpointPath = capabilities.tool_mappings[call.function.name];
            let toolResultData = {};
            
            if (endpointPath) {
                const baseUrl = new URL(capabilitiesUrl).origin;
                const fullUrl = `${baseUrl}${endpointPath}`;
                
                // Execute the tool against the client API
                const toolResponse = await fetch(fullUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: call.function.arguments
                });
                toolResultData = await toolResponse.json();
                console.log("Tool execution result:", toolResultData);
            } else {
                toolResultData = { error: "Tool mapping missing." };
            }

            // Send tool result back to OpenRouter
            history.push({ 
                role: "tool", 
                tool_call_id: call.id,
                name: call.function.name,
                content: JSON.stringify(toolResultData)
            });
        }

        // Get final response
        const finalChatResponse = await openai.chat.completions.create({
            model: 'openai/gpt-4o-mini',
            messages: history,
            tools: openAiTools
        });
        
        finalMessage = finalChatResponse.choices[0].message.content;
    } else {
        finalMessage = responseMessage.content;
    }

    res.json({ response: finalMessage });
  } catch (error) {
    console.error('Error processing chat:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port} with OpenRouter!`);
});
