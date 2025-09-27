import { sql } from "drizzle-orm";
import { pgTable, text, varchar, jsonb, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const medicalReports = pgTable("medical_reports", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  originalText: text("original_text"),
  ocrConfidence: real("ocr_confidence"),
  rawTests: jsonb("raw_tests"),
  normalizedTests: jsonb("normalized_tests"),
  summary: text("summary"),
  explanations: jsonb("explanations"),
  status: varchar("status", { length: 50 }).notNull().default("processing"),
  processingError: text("processing_error"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Zod schemas for validation
export const testResultSchema = z.object({
  name: z.string(),
  value: z.number(),
  unit: z.string(),
  status: z.enum(["low", "normal", "high"]),
  ref_range: z.object({
    low: z.number(),
    high: z.number(),
  }),
});

export const rawTestSchema = z.object({
  tests_raw: z.array(z.string()),
  confidence: z.number().min(0).max(1),
});

export const normalizedTestsSchema = z.object({
  tests: z.array(testResultSchema),
  normalization_confidence: z.number().min(0).max(1),
});

export const summarySchema = z.object({
  summary: z.string(),
  explanations: z.array(z.string()),
});

export const finalOutputSchema = z.object({
  tests: z.array(testResultSchema),
  summary: z.string(),
  status: z.enum(["ok", "unprocessed"]),
  reason: z.string().optional(),
});

export const processTextInputSchema = z.object({
  text: z.string().min(1, "Text input is required"),
});

export const insertMedicalReportSchema = createInsertSchema(medicalReports).omit({
  id: true,
  createdAt: true,
});

export type InsertMedicalReport = z.infer<typeof insertMedicalReportSchema>;
export type MedicalReport = typeof medicalReports.$inferSelect;
export type TestResult = z.infer<typeof testResultSchema>;
export type RawTestResult = z.infer<typeof rawTestSchema>;
export type NormalizedTests = z.infer<typeof normalizedTestsSchema>;
export type Summary = z.infer<typeof summarySchema>;
export type FinalOutput = z.infer<typeof finalOutputSchema>;
export type ProcessTextInput = z.infer<typeof processTextInputSchema>;
