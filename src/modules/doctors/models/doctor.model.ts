import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";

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
    registrationStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "approved",
    },
    verificationStatus: {
      type: String,
      enum: ["pending", "verified", "rejected"],
      default: "verified",
      index: true,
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
    location: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export type Doctor = InferSchemaType<typeof doctorSchema>;

export const VERIFIED_DOCTOR_FILTER = {
  verificationStatus: { $nin: ["pending", "rejected"] as const },
};

export const APPROVED_DOCTOR_FILTER = {
  registrationStatus: { $nin: ["pending", "rejected"] as const },
  ...VERIFIED_DOCTOR_FILTER,
};

const DoctorModel =
  (mongoose.models.Doctor as Model<Doctor> | undefined) ??
  mongoose.model<Doctor>("Doctor", doctorSchema);

export default DoctorModel;
