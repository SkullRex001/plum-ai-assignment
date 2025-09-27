import Tesseract from "tesseract.js";
import { commonTypos } from "./medicalDictionary.js";
import { RawTestResult } from "../../shared/schema.js";

export class OCRService {
  async extractTextFromImage(imageBuffer: Buffer): Promise<RawTestResult> {
    try {
      const { data } = await Tesseract.recognize(imageBuffer, 'eng', {
        logger: m => console.log(m)
      });

      console.log("image data "  , data)
      
      const extractedText = data.text;
      const confidence = data.confidence / 100; // Convert to 0-1 scale
      
      // Parse the extracted text to identify test results
      const testsRaw = this.parseTestResults(extractedText);
      
      return {
        tests_raw: testsRaw,
        confidence: Math.max(0.1, Math.min(1.0, confidence))
      };
    } catch (error) {
      console.error('OCR Error:', error);
      throw new Error('Failed to extract text from image');
    }
  }

  async extractTextFromText(inputText: string): Promise<RawTestResult> {
    // For text input, we have high confidence but still need to parse
    const testsRaw = this.parseTestResults(inputText);
    
    return {
      tests_raw: testsRaw,
      confidence: 0.95 // High confidence for direct text input
    };
  }

  private parseTestResults(text: string): string[] {
    const results: string[] = [];
    
    // Apply common typo corrections
    let correctedText = text;
    for (const [typo, correction] of Object.entries(commonTypos)) {
      const regex = new RegExp(typo, 'gi');
      correctedText = correctedText.replace(regex, correction);
    }
    
    // Split text into lines and process each line
    const lines = correctedText.split('\n').map(line => line.trim());
    
    for (const line of lines) {
      // Parse multiple tests from a single line (e.g., "CBC: Hemoglobin 10.2 g/dL (Low), WBC 11,200 /μL (High)")
      const individualTests = this.extractIndividualTests(line);
      if (individualTests.length > 0) {
        results.push(...individualTests);
      } else if (this.isTestResult(line)) {
        results.push(line);
      }
    }
    
    // If no structured results found, try to extract from the full text
    if (results.length === 0) {
      const extractedTests = this.extractTestsFromUnstructuredText(correctedText);
      results.push(...extractedTests);
    }
    
    return results;
  }

  private isTestResult(line: string): boolean {
    // Check if line contains typical test result patterns
    const testPatterns = [
      /\b(hemoglobin|hgb|hb)\s*:?\s*[\d.]+\s*(g\/dl|mg\/dl)/i,
      /\b(wbc|white blood cell)\s*:?\s*[\d,]+\s*(\/ul|\/μl|cells\/ul)/i,
      /\b(glucose|blood sugar)\s*:?\s*[\d.]+\s*(mg\/dl|mmol\/l)/i,
      /\b(cholesterol|chol)\s*:?\s*[\d.]+\s*(mg\/dl|mmol\/l)/i,
      /\b(rbc|red blood cell)\s*:?\s*[\d.]+\s*(million\/ul|million\/μl)/i,
      /\b(hematocrit|hct)\s*:?\s*[\d.]+\s*%/i,
    ];
    
    return testPatterns.some(pattern => pattern.test(line)) || 
           (line.includes(':') && /\d/.test(line) && /(low|high|normal)/i.test(line));
  }

  private extractIndividualTests(line: string): string[] {
    const results: string[] = [];
    
    // Handle lines like "CBC: Hemoglobin 10.2 g/dL (Low), WBC 11,200 /μL (High)"
    // Use smarter splitting that respects numbers with commas
    const parts = this.smartSplitTests(line);
    
    for (const part of parts) {
      // Check if this part contains a test result
      if (this.isTestResult(part)) {
        results.push(part);
      } else {
        // Try to extract test from this part using patterns
        const extractedTest = this.extractSingleTest(part);
        if (extractedTest) {
          results.push(extractedTest);
        }
      }
    }
    
    return results;
  }

  private smartSplitTests(line: string): string[] {
    const results: string[] = [];
    
    // Pattern to match test results including numbers with commas
    const testPattern = /([A-Za-z\s:]+)(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s*([^\s\(,]*)\s*\(?(low|high|normal)?\)?/gi;
    
    let lastIndex = 0;
    let match;
    
    while ((match = testPattern.exec(line)) !== null) {
      const fullMatch = match[0];
      const startIndex = match.index;
      
      // Add any text before this match
      if (startIndex > lastIndex) {
        const beforeText = line.substring(lastIndex, startIndex).trim();
        if (beforeText && beforeText !== ',') {
          results.push(beforeText);
        }
      }
      
      results.push(fullMatch.trim());
      lastIndex = startIndex + fullMatch.length;
    }
    
    // Add any remaining text
    if (lastIndex < line.length) {
      const remainingText = line.substring(lastIndex).trim();
      if (remainingText && remainingText !== ',') {
        results.push(remainingText);
      }
    }
    
    // If no patterns matched, fall back to simple comma splitting but be smarter about it
    if (results.length === 0) {
      const parts = line.split(/,(?!\d{3})/).map(part => part.trim());
      return parts.filter(part => part.length > 0);
    }
    
    return results.filter(result => result.length > 0);
  }

  private extractSingleTest(text: string): string | null {
    // Pattern to match: TestName Value Unit (Status)
    const patterns = [
      /(?:hemoglobin|hgb|hb)\s*:?\s*(\d+\.?\d*)\s*(g\/dl|mg\/dl)?\s*\(?(low|high|normal)?\)?/i,
      /(?:wbc|white blood cell)\s*:?\s*(\d{1,3}(?:,\d{3})*)\s*(\/ul|\/μl|cells\/ul)?\s*\(?(low|high|normal)?\)?/i,
      /(?:glucose|blood sugar)\s*:?\s*(\d+\.?\d*)\s*(mg\/dl|mmol\/l)?\s*\(?(low|high|normal)?\)?/i,
      /(?:cholesterol|chol)\s*:?\s*(\d+\.?\d*)\s*(mg\/dl|mmol\/l)?\s*\(?(low|high|normal)?\)?/i,
      /(?:rbc|red blood cell)\s*:?\s*(\d+\.?\d*)\s*(million\/ul|million\/μl)?\s*\(?(low|high|normal)?\)?/i,
      /(?:hematocrit|hct)\s*:?\s*(\d+\.?\d*)\s*%?\s*\(?(low|high|normal)?\)?/i,
    ];
    
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        return match[0];
      }
    }
    
    return null;
  }

  private extractTestsFromUnstructuredText(text: string): string[] {
    const results: string[] = [];
    
    // More aggressive pattern matching for unstructured text
    const patterns = [
      /(?:hemoglobin|hgb|hb)[:\s]*(\d+\.?\d*)\s*(g\/dl|mg\/dl)?\s*\(?(low|high|normal)?\)?/gi,
      /(?:wbc|white blood cell)[:\s]*(\d{1,3}(?:,\d{3})*)\s*(\/ul|\/μl|cells\/ul)?\s*\(?(low|high|normal)?\)?/gi,
      /(?:glucose|blood sugar)[:\s]*(\d+\.?\d*)\s*(mg\/dl|mmol\/l)?\s*\(?(low|high|normal)?\)?/gi,
      /(?:cholesterol|chol)[:\s]*(\d+\.?\d*)\s*(mg\/dl|mmol\/l)?\s*\(?(low|high|normal)?\)?/gi,
    ];
    
    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        results.push(match[0]);
      }
    }
    
    return results;
  }
}
