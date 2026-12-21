import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";

const doctorDocumentSchema = new Schema(
  {
    kind: {
      type: String,
      enum: ["license", "identity", "certificate"],
      required: true,
    },
    storageKey: { type: String, required: true },
    originalName: { type: String, required: true, maxlength: 180 },
    contentType: { type: String, required: true },
    uploadedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: true },
);

const doctorSchema = new Schema(
  {
    firstName: {
      type: String,
      required: [true, "Doctor first name is required"],
      trim: true,
      maxlength: 80,
    },
    lastName: {
      type: String,
      required: [true, "Doctor last name is required"],
      trim: true,
      maxlength: 80,
    },
    email: {
      type: String,
      required: [true, "Doctor email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    phone: {
      type: String,
      required: [true, "Doctor phone number is required"],
      trim: true,
      maxlength: 32,
    },
    licenseNumber: {
      type: String,
      required: [true, "Doctor license number is required"],
      unique: true,
      trim: true,
      maxlength: 64,
    },
    specialization: {
      type: String,
      required: [true, "Doctor specialization is required"],
      trim: true,
      maxlength: 120,
    },
    department: {
      type: Schema.Types.ObjectId,
      ref: "Department",
      required: [true, "Doctor department is required"],
    },
    userId: {
      type: String,
      trim: true,
      index: true,
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
    demoDataKey: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
      select: false,
    },
    registrationStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    verificationStatus: {
      type: String,
      enum: ["pending", "verified", "rejected"],
      default: "pending",
      index: true,
    },
    professionalTitle: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    qualifications: {
      type: [{ type: String, trim: true, maxlength: 120 }],
      default: [],
    },
    yearsOfExperience: {
      type: Number,
      min: 0,
      max: 80,
      default: 0,
    },
    consultationFee: {
      type: Number,
      required: [true, "Consultation fee is required"],
      min: 0,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    consultationModes: {
      type: [
        {
          type: String,
          enum: ["online", "in_person"],
        },
      ],
      default: ["in_person"],
    },
    clinicAffiliation: {
      type: String,
      trim: true,
      maxlength: 180,
      default: "",
    },
    languages: {
      type: [{ type: String, trim: true, maxlength: 40 }],
      default: [],
    },
    avatarUrl: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: "",
    },
    avatarSourceUrl: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: "",
    },
    avatarLicenseUrl: {
      type: String,
      trim: true,
      maxlength: 512,
      default: "",
    },
    documents: {
      type: [doctorDocumentSchema],
      default: [],
      select: false,
    },
    location: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },
    isActive: {
      type: Boolean,
      default: false,
    },
    suspendedByAdmin: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

doctorSchema.index({
  isActive: 1,
  registrationStatus: 1,
  verificationStatus: 1,
  department: 1,
  consultationFee: 1,
});

export type Doctor = InferSchemaType<typeof doctorSchema>;

export const VERIFIED_DOCTOR_FILTER = {
  verificationStatus: "verified",
} as const;

export const APPROVED_DOCTOR_FILTER = {
  registrationStatus: "approved",
  ...VERIFIED_DOCTOR_FILTER,
} as const;

const DoctorModel =
  (mongoose.models.Doctor as Model<Doctor> | undefined) ??
  mongoose.model<Doctor>("Doctor", doctorSchema);

export default DoctorModel;
