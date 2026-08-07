import { Router } from 'express';
import OpenAI from 'openai';
import Session from '../models/Session.js';
import Message from '../models/Message.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const SYSTEM_PROMPT =
  'You are Zenin, a friendly, helpful AI assistant. Answer clearly and concisely.';

function titleFromMessage(text) {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 40) return cleaned || 'New chat';
  return cleaned.slice(0, 40).trimEnd() + '...';
}

router.post('/', async (req, res, next) => {
  try {
    const { sessionId, message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ message: 'Message is required' });
    }

    let session;
    if (sessionId) {
      session = await Session.findOne({ _id: sessionId, user: req.user._id });
      if (!session) return res.status(404).json({ message: 'Session not found' });
    } else {
      session = await Session.create({ user: req.user._id });
    }

    const userMessage = await Message.create({
      session: session._id,
      role: 'user',
      content: message.trim(),
    });

    if (session.title === 'New chat') {
      session.title = titleFromMessage(message);
      await session.save();
    }

    const history = await Message.find({ session: session._id }).sort({ createdAt: 1 });
    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history.map((m) => ({ role: m.role, content: m.content })),
    ];

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Zenin-Session-Id', String(session._id));

    const stream = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages,
      stream: true,
    });

    let full = '';
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) {
        full += delta;
        res.write(delta);
      }
    }

    if (full.trim()) {
      await Message.create({
        session: session._id,
        role: 'assistant',
        content: full,
      });
    }

    res.write('\n');
    res.end();
  } catch (err) {
    if (!res.headersSent) return next(err);
    console.error('Stream error:', err.message);
    res.write('\n[stream error]');
    res.end();
  }
});

export default router;
