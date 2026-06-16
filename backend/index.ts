import dotenv from "dotenv";
dotenv.config();
import cors from "cors";
import express from "express";
import { streamText } from "ai";
import { google } from "@ai-sdk/google";
import { tavily } from "@tavily/core";

import { MessageRole } from "./prisma/generated/enums";
import { PROMPT_TEMPLATE, SYSTEM_PROMPT } from "./prompt";
import { prisma } from "./db";
import { middleware } from "./middleware";

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "http://localhost:3001");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }
  next();
});

const tavilyClient = tavily({ apiKey: process.env.TAVILY_API_KEY! });

console.log("GOOGLE:", !!process.env.GOOGLE_GENERATIVE_AI_API_KEY);
console.log("TAVILY:", !!process.env.TAVILY_API_KEY);
console.log("JWT:   ", !!process.env.JWT_SECRET);
console.log("DB:    ", !!process.env.DATABASE_URL);

// ── Helpers ───────────────────────────────────────────────────────────────────

function setSseHeaders(res: express.Response) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
}

// ── GET /conversation — list all conversations for the logged-in user ─────────
app.get("/conversation", middleware, async (req: any, res) => {
  try {
    const conversations = await prisma.conversation.findMany({
      where: { userId: req.userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return res.json({ success: true, conversations });
  } catch (err) {
    console.error("GET /conversation error:", err);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
});

// ── GET /conversation/:conversationId — single conversation with messages ─────
app.get("/conversation/:conversationId", middleware, async (req: any, res) => {
  try {
    const { conversationId } = req.params;

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });

    if (!conversation) {
      return res.status(404).json({ success: false, message: "Conversation not found" });
    }

    if (conversation.userId !== req.userId) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }

    return res.json({ success: true, conversation });
  } catch (err) {
    console.error("GET /conversation/:id error:", err);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
});

app.post("/Friday_ask", middleware, async (req: any, res) => {
  try {
    const { query } = req.body;
    if (!query) {
      return res.status(400).json({ success: false, message: "Query is required" });
    }

    const webSearchResponse = await tavilyClient.search(query, { searchDepth: "advanced" });
    const webSearchResults = webSearchResponse.results;
    const sources = webSearchResults.map((r) => ({ url: r.url, title: r.title }));

    const prompt = PROMPT_TEMPLATE
      .replace("{{WEB_SEARCH_RESULTS}}", JSON.stringify(webSearchResults, null, 2))
      .replace("{{USER_QUERY}}", query);

    setSseHeaders(res);
    let fullResponse = "";

    const result = streamText({
      model: google("gemini-2.5-flash"),
      system: SYSTEM_PROMPT,
      prompt,
    });

    for await (const textPart of result.textStream) {
      fullResponse += textPart;
      res.write(textPart);
    }

    // ✅ FIX: assign conversation.id to conversationId
    const conversation = await prisma.conversation.create({
      data: {
        slug: crypto.randomUUID(),
        user: { connect: { id: req.userId } },
        title: query.slice(0, 60),
        messages: {
          create: [
            { role: MessageRole.User, content: query },
            { role: MessageRole.Assistant, content: fullResponse },
          ],
        },
      },
    });

    const conversationId = conversation.id; // ✅ was null before, never written

    res.write("<SOURCES>");
    res.write(JSON.stringify(sources));
    res.write("</SOURCES>");

    res.write("<CONVERSATION_ID>");
    res.write(conversationId);        // ✅ now always written
    res.write("</CONVERSATION_ID>");

    res.end();
  } catch (err) {
    console.error("POST /Friday_ask error:", err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: "Internal Server Error" });
    } else {
      res.end();
    }
  }
});

// ── POST /Friday_ask/follow_up — follow-up within an existing conversation ────
app.post("/Friday_ask/follow_up", middleware, async (req: any, res) => {
  try {
    if (req.isGuest) {
      return res.status(403).json({
        success: false,
        message: "Sign in to use follow-up questions",
      });
    }

    const { conversationId, query } = req.body;

    if (!conversationId || !query) {
      return res.status(400).json({
        success: false,
        message: "conversationId and query are required",
      });
    }

    // 1. Fetch conversation + history
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });

    if (!conversation) {
      return res.status(404).json({ success: false, message: "Conversation not found" });
    }

    if (conversation.userId !== req.userId) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }

    // 2. Build message history for the model
    const history = conversation.messages.map((m) => ({
      role: m.role === MessageRole.User ? ("user" as const) : ("assistant" as const),
      content: m.content,
    }));

    // 3. Web search for the follow-up query
    const webSearchResponse = await tavilyClient.search(query, { searchDepth: "basic" });
    const webSearchResults = webSearchResponse.results;
    const sources = webSearchResults.map((r) => ({ url: r.url, title: r.title }));

    const followUpPrompt = PROMPT_TEMPLATE
      .replace("{{WEB_SEARCH_RESULTS}}", JSON.stringify(webSearchResults, null, 2))
      .replace("{{USER_QUERY}}", query);

    // 4. Stream
    setSseHeaders(res);

    let fullResponse = "";

    const result = streamText({
      model: google("gemini-2.5-flash"),
      system: SYSTEM_PROMPT,
      messages: [
        ...history,
        { role: "user", content: followUpPrompt },
      ],
    });

    for await (const textPart of result.textStream) {
      fullResponse += textPart;
      res.write(textPart);
    }

    res.write("<SOURCES>");
    res.write(JSON.stringify(sources));
    res.write("</SOURCES>");

    res.end();

    // 5. Persist after response is sent — non-blocking
    setImmediate(async () => {
      try {
        await prisma.message.createMany({
          data: [
            { conversationId, role: MessageRole.User, content: query },
            {
              conversationId,
              role: MessageRole.Assistant,
              content: fullResponse,
              sources: JSON.stringify(sources),
            },
          ],
        });

        // Touch updatedAt via a real field write
        await prisma.conversation.update({
          where: { id: conversationId },
          data: { title: conversation.title }, // no-op value, triggers @updatedAt
        });
      } catch (dbErr) {
        console.error("DB follow-up save error:", dbErr);
      }
    });
  } catch (err) {
    console.error("POST /Friday_ask/follow_up error:", err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: "Internal Server Error" });
    } else {
      res.end();
    }
  }
});

// ── DELETE /conversation/:conversationId — delete a conversation ──────────────
app.delete("/conversation/:conversationId", middleware, async (req: any, res) => {
  try {
    const { conversationId } = req.params;

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation) {
      return res.status(404).json({ success: false, message: "Conversation not found" });
    }

    if (conversation.userId !== req.userId) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }

    await prisma.conversation.delete({ where: { id: conversationId } });

    return res.json({ success: true, message: "Conversation deleted" });
  } catch (err) {
    console.error("DELETE /conversation/:id error:", err);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
});

  // ── Start ─────────────────────────────────────────────────────────────────────
  app.listen(4001, () => console.log("Server running on port 4001"));