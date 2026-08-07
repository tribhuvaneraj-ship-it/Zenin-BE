import { Router } from 'express';
import Session from '../models/Session.js';
import Message from '../models/Message.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);

router.get('/', async (req, res, next) => {
  try {
    const sessions = await Session.find({ user: req.user._id })
      .sort({ updatedAt: -1 })
      .lean();
    const counts = await Message.aggregate([
      { $match: { session: { $in: sessions.map((s) => s._id) } } },
      { $group: { _id: '$session', count: { $sum: 1 } } },
    ]);
    const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));
    res.json(
      sessions.map((s) => ({
        id: s._id,
        title: s.title,
        updatedAt: s.updatedAt,
        messageCount: countMap[String(s._id)] || 0,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const session = await Session.create({ user: req.user._id });
    res.status(201).json({ id: session._id, title: session.title, messageCount: 0 });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const session = await Session.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { title: req.body.title },
      { new: true }
    );
    if (!session) return res.status(404).json({ message: 'Session not found' });
    res.json({ id: session._id, title: session.title });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const session = await Session.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    await Message.deleteMany({ session: session._id });
    res.json({ message: 'Session deleted' });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/messages', async (req, res, next) => {
  try {
    const session = await Session.findOne({ _id: req.params.id, user: req.user._id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    const messages = await Message.find({ session: session._id }).sort({ createdAt: 1 });
    res.json(
      messages.map((m) => ({ id: m._id, role: m.role, content: m.content, createdAt: m.createdAt }))
    );
  } catch (err) {
    next(err);
  }
});

export default router;
