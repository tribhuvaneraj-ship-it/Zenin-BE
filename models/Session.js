import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, default: 'New chat' },
  },
  { timestamps: true }
);

export default mongoose.model('Session', sessionSchema);
