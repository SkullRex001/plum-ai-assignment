import type { Express } from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import { storage } from "./storage.js";
import { OCRService } from "./services/ocrService.js";
import { NormalizationService } from "./services/normalizationService.js";
import { AIService } from "./services/aiService.js";
import { processTextInputSchema, finalOutputSchema } from "../shared/schema.js";
import { z } from "zod";

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max file size
  },
  fileFilter: (req, file, cb) => {
    // Accept images and PDFs
    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only image and PDF files are allowed'));
    }
  },
});

export async function registerRoutes(app: Express): Promise<Server> {
  const ocrService = new OCRService();
  const normalizationService = new NormalizationService();
  const aiService = new AIService();

  // Process text input
  app.post("/api/process-text", async (req, res) => {
    try {
      const validatedData = processTextInputSchema.parse(req.body);
      const { text } = validatedData;

      // Step 1: Extract tests from text
      const rawResult = await ocrService.extractTextFromText(text);

      // Create initial report record
      const report = await storage.createMedicalReport({
        originalText: text,
        ocrConfidence: rawResult.confidence,
        rawTests: rawResult,
        status: "processing",
      });

      // Step 2: Normalize tests
      const normalizedResult = normalizationService.normalizeTests(rawResult.tests_raw);

      // Step 3: Validate against input to prevent hallucination
      const isValid = aiService.validateTestsAgainstInput(normalizedResult.tests, text);
      
      if (!isValid) {
        await storage.updateMedicalReport(report.id, {
          status: "unprocessed",
          processingError: "hallucinated tests not present in input",
        });

        return res.json({
          status: "unprocessed",
          reason: "hallucinated tests not present in input"
        });
      }

      // Step 4: Generate patient-friendly explanation
      const summary = await aiService.generatePatientFriendlyExplanation(normalizedResult.tests);

      // Update report with final results
      await storage.updateMedicalReport(report.id, {
        normalizedTests: normalizedResult,
        summary: summary.summary,
        explanations: summary.explanations,
        status: "ok",
      });

      // Return final output
      const finalOutput = {
        tests: normalizedResult.tests,
        summary: summary.summary,
        status: "ok" as const,
      };

      res.json(finalOutput);
    } catch (error) {
      console.error("Processing error:", error);
      res.status(500).json({ 
        status: "error",
        message: error instanceof Error ? error.message : "Internal server error" 
      });
    }
  });

  // Process image upload
  app.post("/api/process-image", upload.single('image'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ 
          status: "error",
          message: "No image file provided" 
        });
      }

      // Step 1: OCR processing
      const rawResult = await ocrService.extractTextFromImage(req.file.buffer);

      console.log("raw result " , rawResult.tests_raw);

      // Create initial report record
      const report = await storage.createMedicalReport({
        originalText: `[OCR from ${req.file.originalname}]`,
        ocrConfidence: rawResult.confidence,
        rawTests: rawResult,
        status: "processing",
      });

      // Step 2: Normalize tests
      const normalizedResult = normalizationService.normalizeTests(rawResult.tests_raw);

      // Step 3: Validate against OCR text to prevent hallucination
      const combinedText = rawResult.tests_raw.join(' ');
      const isValid = aiService.validateTestsAgainstInput(normalizedResult.tests, combinedText);
      
      if (!isValid) {
        await storage.updateMedicalReport(report.id, {
          status: "unprocessed",
          processingError: "hallucinated tests not present in input",
        });

        return res.json({
          status: "unprocessed",
          reason: "hallucinated tests not present in input"
        });
      }

      // Step 4: Generate patient-friendly explanation
      const summary = await aiService.generatePatientFriendlyExplanation(normalizedResult.tests);

      // Update report with final results
      await storage.updateMedicalReport(report.id, {
        normalizedTests: normalizedResult,
        summary: summary.summary,
        explanations: summary.explanations,
        status: "ok",
      });

      // Return final output with OCR details
      const finalOutput = {
        tests: normalizedResult.tests,
        summary: summary.summary,
        status: "ok" as const,
        ocr_confidence: rawResult.confidence,
        raw_tests: rawResult.tests_raw,
      };

      res.json(finalOutput);
    } catch (error) {
      console.error("Image processing error:", error);
      res.status(500).json({ 
        status: "error",
        message: error instanceof Error ? error.message : "Internal server error" 
      });
    }
  });

  // Get processing steps for a report
  app.get("/api/reports/:id/steps", async (req, res) => {
    try {
      const { id } = req.params;
      const report = await storage.getMedicalReport(id);
      
      if (!report) {
        return res.status(404).json({ 
          status: "error",
          message: "Report not found" 
        });
      }

      res.json({
        id: report.id,
        status: report.status,
        steps: {
          ocr: {
            completed: !!report.rawTests,
            confidence: report.ocrConfidence,
            raw_tests: report.rawTests,
          },
          normalization: {
            completed: !!report.normalizedTests,
            data: report.normalizedTests,
          },
          ai_explanation: {
            completed: !!report.summary,
            summary: report.summary,
            explanations: report.explanations,
          },
        },
        error: report.processingError,
      });
    } catch (error) {
      console.error("Get steps error:", error);
      res.status(500).json({ 
        status: "error",
        message: error instanceof Error ? error.message : "Internal server error" 
      });
    }
  });

  // Get all reports
  app.get("/api/reports", async (req, res) => {
    try {
      const reports = await storage.listMedicalReports();
      res.json(reports);
    } catch (error) {
      console.error("List reports error:", error);
      res.status(500).json({ 
        status: "error",
        message: error instanceof Error ? error.message : "Internal server error" 
      });
    }
  });

  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({ 
      status: "ok", 
      timestamp: new Date().toISOString(),
      services: {
        ocr: "ready",
        normalization: "ready",
        ai: !!process.env.HUGGINGFACE_API_KEY || !!process.env.HF_API_KEY ? "ready" : "no_api_key",
      }
    });
  });

  const httpServer = createServer(app);
  return httpServer;
}
