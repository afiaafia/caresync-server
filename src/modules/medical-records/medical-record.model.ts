import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";

const prescriptionSchema = new Schema(
  {
    medicine: { type: String, trim: true, required: true, maxlength: 120 },
    instructions: { type: String, trim: true, required: true, maxlength: 500 },
  },
  { _id: false },
);

const medicalRecordSchema = new Schema(
  {
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
      unique: true,
      index: true,
    },
    patientId: { type: String, required: true, index: true },
    doctorId: {
      type: Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },
    consultationNotes: { type: String, trim: true, required: true, maxlength: 5000 },
    assessment: { type: String, trim: true, default: "", maxlength: 2000 },
    prescriptions: { type: [prescriptionSchema], default: [] },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true, versionKey: false },
);

medicalRecordSchema.index({ patientId: 1, createdAt: -1 });

export type MedicalRecord = InferSchemaType<typeof medicalRecordSchema>;

const MedicalRecordModel =
  (mongoose.models.MedicalRecord as Model<MedicalRecord> | undefined) ??
  mongoose.model<MedicalRecord>("MedicalRecord", medicalRecordSchema);

export default MedicalRecordModel;
