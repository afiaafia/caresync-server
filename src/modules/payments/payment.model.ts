import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";

const paymentTransactionSchema = new Schema(
  {
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
      index: true,
    },
    patientId: { type: String, required: true, index: true },
    doctorId: {
      type: Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },
    tranId: { type: String, required: true, unique: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    currency: { type: String, required: true, enum: ["BDT"], default: "BDT" },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled", "verification_failed"],
      required: true,
      default: "pending",
      index: true,
    },
    providerValidationId: { type: String, select: false },
    providerTransactionId: { type: String, default: "" },
    failureCode: { type: String, default: "" },
    paidAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);

paymentTransactionSchema.index({ patientId: 1, createdAt: -1 });
paymentTransactionSchema.index({ doctorId: 1, status: 1, createdAt: -1 });

export type PaymentTransaction = InferSchemaType<
  typeof paymentTransactionSchema
>;

const PaymentTransactionModel =
  (mongoose.models.PaymentTransaction as
    | Model<PaymentTransaction>
    | undefined) ??
  mongoose.model<PaymentTransaction>(
    "PaymentTransaction",
    paymentTransactionSchema,
  );

export default PaymentTransactionModel;
