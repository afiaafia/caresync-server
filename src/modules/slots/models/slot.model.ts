import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";

const slotSchema = new Schema(
  {
    doctor: {
      type: Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },
    startsAt: {
      type: Date,
      required: true,
    },
    endsAt: {
      type: Date,
      required: true,
    },
    consultationFee: {
      type: Number,
      min: 0,
    },
    mode: {
      type: String,
      enum: ["online", "in_person"],
      default: "in_person",
    },
    status: {
      type: String,
      enum: ["available", "booked"],
      default: "available",
      index: true,
    },
    bookedBy: {
      type: String,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

slotSchema.index({ doctor: 1, startsAt: 1 }, { unique: true });

export type Slot = InferSchemaType<typeof slotSchema>;

const SlotModel =
  (mongoose.models.Slot as Model<Slot> | undefined) ??
  mongoose.model<Slot>("Slot", slotSchema);

export default SlotModel;
