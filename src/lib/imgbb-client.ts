import { AppError } from "./errors.js";

export const uploadImageBufferToImgBB = async (
  file: Buffer,
  filename: string,
  contentType: string,
  apiKey: string,
): Promise<string> => {
  if (!apiKey.trim()) {
    throw new AppError(503, "Image upload is unavailable until IMGBB_API_KEY is configured");
  }

  const form = new FormData();
  const imageBytes = new Uint8Array(file.byteLength);
  imageBytes.set(file);
  form.append("image", new Blob([imageBytes], { type: contentType }), filename);

  let response: Response;
  try {
    response = await fetch(
      `https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(20_000),
      },
    );
  } catch {
    throw new AppError(502, "Image provider is temporarily unavailable");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AppError(502, "Image provider returned an invalid response");
  }

  const imageUrl =
    typeof payload === "object" &&
    payload !== null &&
    "data" in payload &&
    typeof payload.data === "object" &&
    payload.data !== null &&
    "url" in payload.data &&
    typeof payload.data.url === "string"
      ? payload.data.url
      : null;
  let parsedImageUrl: URL | undefined;
  try {
    if (imageUrl) parsedImageUrl = new URL(imageUrl);
  } catch {
    parsedImageUrl = undefined;
  }
  if (
    !response.ok ||
    !imageUrl ||
    parsedImageUrl?.hostname !== "i.ibb.co" ||
    parsedImageUrl.protocol !== "https:"
  ) {
    throw new AppError(502, "Image provider could not store this image");
  }
  return imageUrl;
};
