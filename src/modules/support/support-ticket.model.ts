import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";

const supportTicketSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 5000 },
    status: {
      type: String,
      enum: ["open", "in_progress", "resolved"],
      default: "open",
      index: true,
    },
  },
  { timestamps: true, versionKey: false },
);

supportTicketSchema.index({ createdAt: -1 });
supportTicketSchema.index({ email: 1, createdAt: -1 });

export type SupportTicket = InferSchemaType<typeof supportTicketSchema>;

const SupportTicketModel =
  (mongoose.models.SupportTicket as Model<SupportTicket> | undefined) ??
  mongoose.model<SupportTicket>("SupportTicket", supportTicketSchema);

export default SupportTicketModel;
