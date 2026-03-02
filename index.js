const express = require("express");
const Anthropic = require("@anthropic-ai/sdk");
const twilio = require("twilio");

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Historial en memoria por número (se resetea al reiniciar)
const conversationHistory = {};

// System prompt: personaliza esto como quieras
const SYSTEM_PROMPT = `Eres un asistente personal inteligente respondiendo por WhatsApp.
Sé conciso, directo y útil. Responde siempre en el mismo idioma que el usuario.
Puedes ayudar con preguntas generales, redacción, análisis, resúmenes y más.`;

app.get("/", (req, res) => res.send("Bot WhatsApp activo ✅"));

app.post("/webhook", async (req, res) => {
  const twiml = new twilio.twiml.MessagingResponse();

  try {
    const incomingMsg = req.body.Body?.trim();
    const from = req.body.From; // ej: "whatsapp:+56912345678"

    if (!incomingMsg) {
      twiml.message("No entendí tu mensaje. Escribe algo.");
      return res.type("text/xml").send(twiml.toString());
    }

    // Inicializar historial si no existe
    if (!conversationHistory[from]) {
      conversationHistory[from] = [];
    }

    // Comando para limpiar historial
    if (incomingMsg.toLowerCase() === "/reset") {
      conversationHistory[from] = [];
      twiml.message("🔄 Conversación reiniciada.");
      return res.type("text/xml").send(twiml.toString());
    }

    // Agregar mensaje del usuario al historial
    conversationHistory[from].push({
      role: "user",
      content: incomingMsg,
    });

    // Mantener solo los últimos 20 mensajes (10 turnos)
    if (conversationHistory[from].length > 20) {
      conversationHistory[from] = conversationHistory[from].slice(-20);
    }

    // Llamar a Claude
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: conversationHistory[from],
    });

    const botReply = response.content[0].text;

    // Guardar respuesta en historial
    conversationHistory[from].push({
      role: "assistant",
      content: botReply,
    });

    twiml.message(botReply);
  } catch (error) {
    console.error("Error:", error.message);
    twiml.message("❌ Error procesando tu mensaje. Intenta de nuevo.");
  }

  res.type("text/xml").send(twiml.toString());
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Bot escuchando en puerto ${PORT}`));
