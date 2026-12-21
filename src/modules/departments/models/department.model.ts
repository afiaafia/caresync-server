import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";

const departmentSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Department name is required"],
      unique: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    slug: {
      type: String,
      required: [true, "Department slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    imageUrl: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: "",
    },
    imageSourceUrl: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: "",
    },
    imageLicenseUrl: {
      type: String,
      trim: true,
      maxlength: 512,
      default: "",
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

export type Department = InferSchemaType<typeof departmentSchema>;

const DepartmentModel =
  (mongoose.models.Department as Model<Department> | undefined) ??
  mongoose.model<Department>("Department", departmentSchema);

export default DepartmentModel;
