import DepartmentModel from "../departments/models/department.model.js";
import DoctorModel from "./models/doctor.model.js";

export async function ensureOwnDoctorProfile(
  userId: string,
  email?: string | null,
  name?: string | null,
) {
  const normalizedEmail = email?.trim().toLowerCase();
  const existing = await DoctorModel.findOne({
    $or: [{ userId }, ...(normalizedEmail ? [{ email: normalizedEmail }] : [])],
  });
  if (existing) {
    if (!existing.userId) {
      existing.userId = userId;
      await existing.save();
    }
    return existing;
  }

  let department = await DepartmentModel.findOne({ isActive: true });
  if (!department) {
    department = await DepartmentModel.create({
      name: "General Medicine",
      slug: "general-medicine",
      description: "General medical consultations.",
      isActive: true,
    });
  }

  const parts = (name ?? "CareSync Demo Doctor").trim().split(/\s+/);
  const firstName = parts[0] ?? "CareSync";
  const lastName = parts.slice(1).join(" ") || "Demo Doctor";
  const doctorEmail = normalizedEmail ?? `${userId}@caresync.local`;

  return DoctorModel.create({
    firstName,
    lastName,
    email: doctorEmail,
    phone: "+880000000000",
    licenseNumber: `DEMO-${userId}`,
    specialization: "General Medicine",
    department: department._id,
    userId,
    isActive: true,
    registrationStatus: "approved",
    verificationStatus: "verified",
    consultationFee: 1500,
    consultationModes: ["online", "in_person"],
  });
}
