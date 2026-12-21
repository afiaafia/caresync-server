import { env } from "../config/env.js";
import { AppError } from "./errors.js";
import { uploadImageBufferToImgBB } from "./imgbb-client.js";

export const uploadImageToImgBB = async (
  file: Buffer,
  filename: string,
  contentType: string,
): Promise<string> => {
  if (!env.IMGBB_API_KEY) {
    throw new AppError(503, "Image upload is unavailable until IMGBB_API_KEY is configured");
  }
  return uploadImageBufferToImgBB(
    file,
    filename,
    contentType,
    env.IMGBB_API_KEY,
  );
};
