import { AppError } from "./errors.js";

export type AcceptedUpload = {
  contentType: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  extension: "jpg" | "png" | "webp" | "pdf";
};

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const identifyUpload = (
  file: Buffer,
  allowed: readonly AcceptedUpload["contentType"][],
): AcceptedUpload => {
  if (!file.length || file.length > MAX_UPLOAD_BYTES) {
    throw new AppError(413, "File must be between 1 byte and 5 MB");
  }

  let detected: AcceptedUpload | undefined;
  if (file.length >= 3 && file[0] === 0xff && file[1] === 0xd8 && file[2] === 0xff) {
    detected = { contentType: "image/jpeg", extension: "jpg" };
  } else if (file.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    detected = { contentType: "image/png", extension: "png" };
  } else if (
    file.length >= 12 &&
    file.toString("ascii", 0, 4) === "RIFF" &&
    file.toString("ascii", 8, 12) === "WEBP"
  ) {
    detected = { contentType: "image/webp", extension: "webp" };
  } else if (file.toString("ascii", 0, 5) === "%PDF-") {
    detected = { contentType: "application/pdf", extension: "pdf" };
  }

  if (!detected || !allowed.includes(detected.contentType)) {
    throw new AppError(415, "Unsupported file type");
  }
  return detected;
};
