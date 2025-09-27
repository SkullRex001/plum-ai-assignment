import { TestResult, NormalizedTests } from "../../shared/schema.js";
import { normalizeTestName, normalizeUnit, convertValue, medicalDictionary } from "./medicalDictionary.js";

export class NormalizationService {
  normalizeTests(rawTests: string[]): NormalizedTests {
    const normalizedTests: TestResult[] = [];
    let totalConfidence = 0;
    let processedCount = 0;

    for (const rawTest of rawTests) {
      try {
        const normalized = this.normalizeTest(rawTest);
        if (normalized) {
          normalizedTests.push(normalized);
          totalConfidence += 0.9; // High confidence for successfully normalized tests
          processedCount++;
        }
      } catch (error) {
        console.error(`Failed to normalize test: ${rawTest}`, error);
        totalConfidence += 0.3; // Lower confidence for failed normalizations
        processedCount++;
      }
    }

    const averageConfidence = processedCount > 0 ? totalConfidence / processedCount : 0;

    return {
      tests: normalizedTests,
      normalization_confidence: Math.max(0.1, Math.min(1.0, averageConfidence))
    };
  }

  private normalizeTest(rawTest: string): TestResult | null {
    // Extract test components using regex patterns
    const testInfo = this.extractTestComponents(rawTest);
    
    if (!testInfo) {
      return null;
    }

    const { name, value, unit, status } = testInfo;

    // Normalize the test name
    const standardName = normalizeTestName(name);
    
    if (!standardName) {
      return null;
    }

    // Get test definition for reference ranges
    const testDef = Object.values(medicalDictionary).find(def => 
      def.standardName === standardName
    );
    
    if (!testDef) {
      return null;
    }

    // Normalize unit and convert value if needed
    const standardUnit = normalizeUnit(unit, standardName);
    const convertedValue = convertValue(value, unit, standardUnit, standardName);

    // Determine status if not provided
    const finalStatus = status || this.determineStatus(convertedValue, testDef.referenceRange);

    return {
      name: standardName,
      value: convertedValue,
      unit: standardUnit,
      status: finalStatus as "low" | "normal" | "high",
      ref_range: {
        low: testDef.referenceRange.low,
        high: testDef.referenceRange.high
      }
    };
  }

  private extractTestComponents(rawTest: string): {
    name: string;
    value: number;
    unit: string;
    status?: string;
  } | null {
    // Common patterns for medical test results
    const patterns = [
      // Pattern: "CBC: Hemoglobin 10.2 g/dL (Low)" - extract the actual test name after the colon
      /(?:.*?:)?\s*([A-Za-z\s]+)\s+(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s*([^\s\(]*)\s*\(?(low|high|normal)?\)?/i,
      // Pattern: "Test Name: Value Unit (Status)"
      /(.+?):\s*(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s*([^\s\(]*)\s*\(?(low|high|normal)?\)?/i,
      // Pattern: "Test Name Value Unit Status"  
      /(.+?)\s+(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s+([^\s\(]+)\s*\(?(low|high|normal)?\)?/i,
      // Pattern: "Test Name: Value (Status)"
      /(.+?):\s*(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s*\(?(low|high|normal)?\)?/i,
    ];

    for (const pattern of patterns) {
      const match = rawTest.match(pattern);
      
      if (match) {
        let name = match[1].trim();
        const valueString = match[2].replace(/,/g, ''); // Remove commas from numbers
        const value = parseFloat(valueString);
        const unit = match[3]?.trim() || "";
        const status = match[4]?.toLowerCase().trim();

        // Clean up the test name - remove prefixes like "CBC:"
        if (name.includes(':')) {
          const parts = name.split(':');
          name = parts[parts.length - 1].trim();
        }

        if (!isNaN(value) && name.length > 0) {
          return { name, value, unit, status };
        }
      }
    }

    return null;
  }

  private determineStatus(value: number, referenceRange: { low: number; high: number }): string {
    if (value < referenceRange.low) return "low";
    if (value > referenceRange.high) return "high";
    return "normal";
  }
}
