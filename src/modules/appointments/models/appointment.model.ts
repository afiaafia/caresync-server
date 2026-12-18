import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";

const appointmentSchema = new Schema(
  {
    patientId: {
      type: String,
      required: true,
      index: true,
    },
    doctor: {
      type: Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },
    slot: {
      type: Schema.Types.ObjectId,
      ref: "Slot",
      required: true,
      index: true,
    },
    startsAt: {
      type: Date,
      required: true,
      index: true,
    },
    endsAt: {
      type: Date,
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    status: {
      type: String,
      enum: ["booked", "cancelled", "completed"],
      default: "booked",
      index: true,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

appointmentSchema.index({ patientId: 1, startsAt: -1 });
appointmentSchema.index({ doctor: 1, startsAt: 1, status: 1 });

export type Appointment = InferSchemaType<typeof appointmentSchema>;

const AppointmentModel =
  (mongoose.models.Appointment as Model<Appointment> | undefined) ??
  mongoose.model<Appointment>("Appointment", appointmentSchema);

export default AppointmentModel;
