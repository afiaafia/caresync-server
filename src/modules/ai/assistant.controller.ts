import type { RequestHandler } from "express";
import { z } from "zod";

import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import type { SymptomAssessmentInput } from "./assistant.validation.js";

const assessmentSchema = z.object({
  summary: z.string().min(1).max(2000),
  urgency: z.enum(["emergency", "prompt", "routine"]),
  departments: z.array(z.string().min(1).max(100)).max(5),
  specialists: z.array(z.string().min(1).max(120)).max(5),
  nextSteps: z.array(z.string().min(1).max(500)).max(5),
});

export const getSymptomAssessment: RequestHandler = async (
  _req,
  res,
  next,
) => {
  try {
    if (!env.GEMINI_API_KEY) {
      next(new AppError(503, "AI assistant is unavailable until an AI provider key is configured"));
      return;
    }

    const input = res.locals.validated as SymptomAssessmentInput;
    const prompt = [
      "You are a friendly, conversational CareSync AI Health Assistant. If the user sends a greeting or general message (like suno, hello, কেমন আছো, or general health/platform questions), reply warmly and naturally in their language (Bengali for Bangla/Banglish, English for English) instead of saying symptoms are unclear, and return empty arrays for departments and specialists (`departments: []`, `specialists: []`) unless the user describes actual symptoms or explicitly asks for a doctor recommendation.",
      "When symptoms are shared, provide conservative, non-diagnostic triage guidance.",
      "Do not diagnose, prescribe, recommend medication, or imply certainty.",
      "If symptoms could indicate immediate danger, mark urgency emergency and tell the person to contact local emergency services now.",
      "Return only JSON with keys summary, urgency (emergency|prompt|routine), departments (up to 5), specialists (up to 5), and nextSteps (up to 5).",
      "Recommendations must be general healthcare departments or clinician specialties in English (e.g. Cardiology, Pediatrics, Dermatology, Neurology, General Medicine) so specialist matching works, not named doctors.",
      "If the user writes in Bengali (Bangla script) or Banglish (Romanized Bengali), write the summary and nextSteps in clear, empathetic Bengali (বাংলা), while keeping urgency and departments in English.",
      `Symptoms: ${input.symptoms}`,
      ...(input.duration ? [`Duration: ${input.duration}`] : []),
      ...(input.age === undefined ? [] : [`Age: ${input.age}`]),
    ].join("\n");

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: "You are a cautious symptom information assistant. Your output is not medical advice or a diagnosis. Never minimize red-flag symptoms.",
              },
            ],
          },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    const responseText = await response.text();
    const safeResponseText = responseText.split(env.GEMINI_API_KEY).join("[REDACTED]");
    if (!response.ok) {
      console.error(
        `[Gemini API] ${response.status} ${response.statusText} for model "${env.GEMINI_MODEL}": ${safeResponseText}`,
      );
      next(new AppError(503, "AI assessment is temporarily unavailable; please try again later"));
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(responseText) as unknown;
    } catch {
      console.error(
        `[Gemini API] Returned invalid JSON for model "${env.GEMINI_MODEL}": ${safeResponseText}`,
      );
      next(new AppError(502, "AI provider returned an invalid response"));
      return;
    }
    const text = extractGeneratedText(payload);
    if (!text) {
      next(new AppError(502, "AI provider returned an incomplete assessment"));
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      next(new AppError(502, "AI provider returned an invalid assessment"));
      return;
    }
    const assessment = assessmentSchema.safeParse(parsed);
    if (!assessment.success) {
      next(new AppError(502, "AI provider returned an incomplete assessment"));
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        ...assessment.data,
        disclaimer:
          "AI-generated information is not a diagnosis or substitute for professional care. Seek emergency help for severe or rapidly worsening symptoms.",
      },
    });
  } catch (error) {
    next(error);
  }
};

const extractGeneratedText = (payload: unknown): string | null => {
  if (typeof payload !== "object" || payload === null || !("candidates" in payload)) {
    return null;
  }
  const candidates = payload.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const content = candidates[0];
  if (typeof content !== "object" || content === null || !("content" in content)) {
    return null;
  }
  const body = content.content;
  if (typeof body !== "object" || body === null || !("parts" in body)) return null;
  const parts = body.parts;
  if (!Array.isArray(parts)) return null;
  const texts = parts.flatMap((part) =>
    typeof part === "object" &&
    part !== null &&
    "text" in part &&
    typeof part.text === "string"
      ? [part.text]
      : [],
  );
  return texts.length ? texts.join("\n").trim() : null;
};
