import mongoose from "mongoose"

const schema = new mongoose.Schema({
  filename: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  readyAt: { type: Date, default: Date.now, index: true },
}, { timestamps: true })

export default mongoose.model("FileCleanup", schema)
