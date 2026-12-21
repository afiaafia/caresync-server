import type { DemoImage } from "./demo-data.js";
import { unsplashLicenseUrl } from "./demo-data.js";
import { uploadImageBufferToImgBB } from "../lib/imgbb-client.js";

const isHostedImgBBUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "i.ibb.co";
  } catch {
    return false;
  }
};

export const verifyHostedImageUrl = async (value: string): Promise<boolean> => {
  if (!isHostedImgBBUrl(value)) return false;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(value, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });
      const finalUrl = new URL(response.url);
      const valid =
        response.ok &&
        finalUrl.protocol === "https:" &&
        finalUrl.hostname === "i.ibb.co" &&
        response.headers.get("content-type")?.startsWith("image/") === true;
      await response.body?.cancel();
      if (valid) return true;
    } catch {
      // Retry transient ImgBB/CDN failures below.
    }
    await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
  }
  return false;
};

const downloadSourceImage = async (
  source: DemoImage,
  aspect: "portrait" | "landscape",
): Promise<Buffer> => {
  const url = new URL(`https://images.unsplash.com/${source.photoId}`);
  if (url.hostname !== "images.unsplash.com") {
    throw new Error("Demo image source is not an approved Unsplash host.");
  }
  url.searchParams.set("fit", "crop");
  url.searchParams.set("crop", "top");
  url.searchParams.set("w", aspect === "portrait" ? "800" : "1200");
  url.searchParams.set("h", aspect === "portrait" ? "1000" : "750");
  url.searchParams.set("q", "84");
  url.searchParams.set("fm", "jpg");

  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  });
  const finalUrl = new URL(response.url);
  const contentType = response.headers.get("content-type")?.split(";")[0];
  if (
    !response.ok ||
    finalUrl.protocol !== "https:" ||
    finalUrl.hostname !== "images.unsplash.com" ||
    contentType !== "image/jpeg"
  ) {
    throw new Error(`Could not download licensed demo image ${source.photoId}.`);
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 5 * 1024 * 1024) {
    throw new Error(`Demo image ${source.photoId} is empty or exceeds 5 MB.`);
  }
  return bytes;
};

export const resolveDemoImageUrl = async (
  source: DemoImage,
  aspect: "portrait" | "landscape",
  existingUrl: unknown,
  filename: string,
  apiKey: string,
): Promise<string> => {
  if (
    typeof existingUrl === "string" &&
    (await verifyHostedImageUrl(existingUrl))
  ) {
    return existingUrl;
  }

  const image = await downloadSourceImage(source, aspect);
  const hostedUrl = await uploadImageBufferToImgBB(
    image,
    filename,
    "image/jpeg",
    apiKey,
  );
  if (!(await verifyHostedImageUrl(hostedUrl))) {
    throw new Error(`ImgBB image verification failed for ${filename}.`);
  }
  return hostedUrl;
};

export const getDemoImageSourceUrl = (source: DemoImage): string =>
  `https://images.unsplash.com/${source.photoId}`;

export const getDemoImageLicenseUrl = (): string => unsplashLicenseUrl;
