import { textGeneration } from "@huggingface/inference";
import { TestResult, Summary } from "../../shared/schema.js";

export class AIService {
  private accessToken: string;

  constructor() {
    this.accessToken = process.env.HUGGINGFACE_API_KEY || process.env.HF_API_KEY|| ""
    if (!this.accessToken) {
      throw new Error("Hugging Face API key is required");
    }
  }

  async generatePatientFriendlyExplanation(tests: TestResult[]): Promise<Summary> {
    // Use template-based explanations for reliable, consistent results
    return this.generateTemplateExplanation(tests);
  }

  private createExplanationPrompt(tests: TestResult[]): string {
    const testDescriptions = tests.map(test => 
      `${test.name}: ${test.value} ${test.unit} (${test.status}, normal range: ${test.ref_range.low}-${test.ref_range.high} ${test.unit})`
    ).join('\n');

    return `Generate a patient-friendly medical explanation for these test results. Be clear, concise, and avoid medical jargon. Do not diagnose or provide treatment advice.

Test Results:
${testDescriptions}

Provide:
1. A brief summary of the findings
2. Simple explanations for each abnormal result
3. What these results might indicate (without diagnosing)

Keep explanations under 100 words each and use simple language:`;
  }

  private parseAIResponse(generatedText: string, tests: TestResult[]): Summary {
    // Extract summary and individual explanations from AI response
    const lines = generatedText.split('\n').filter(line => line.trim());
    
    let summary = "";
    const explanations: string[] = [];
    
    // Try to identify summary and explanations in the response
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (i === 0 || line.toLowerCase().includes('summary')) {
        summary = line.replace(/summary:?/i, '').trim();
      } else if (line.length > 20) {
        explanations.push(line);
      }
    }

    // If AI response is not well-structured, generate template explanation
    if (!summary || explanations.length === 0) {
      return this.generateTemplateExplanation(tests);
    }

    return { summary, explanations };
  }

  private generateTemplateExplanation(tests: TestResult[]): Summary {
    const abnormalTests = tests.filter(test => test.status !== "normal");
    
    // Generate summary
    const testNames = abnormalTests.map(test => {
      const statusDescription = test.status === "low" ? "low" : "elevated";
      return `${statusDescription} ${test.name.toLowerCase()}`;
    });
    
    const summary = abnormalTests.length > 0 
      ? `Your blood test shows ${testNames.join(" and ")}.`
      : "All your test results are within normal ranges.";

    // Generate explanations for abnormal tests
    const explanations: string[] = [];
    
    for (const test of abnormalTests) {
      let explanation = "";
      
      switch (test.name.toLowerCase()) {
        case "hemoglobin":
          explanation = test.status === "low" 
            ? "Low hemoglobin may indicate anemia, which can cause fatigue and weakness. This could be due to iron deficiency or other factors your doctor can help identify."
            : "High hemoglobin levels may indicate dehydration or other conditions that should be evaluated by your healthcare provider.";
          break;
          
        case "wbc":
          explanation = test.status === "high"
            ? "High white blood cell count often indicates your body is fighting an infection or responding to inflammation. This is usually temporary but should be monitored."
            : "Low white blood cell count may affect your immune system's ability to fight infections. Your doctor may want to investigate the underlying cause.";
          break;
          
        case "glucose":
          explanation = test.status === "high"
            ? "Elevated blood glucose may indicate prediabetes or diabetes. Your doctor may recommend dietary changes or further testing."
            : "Low blood glucose can cause symptoms like dizziness or weakness. Your doctor can help determine if this needs attention.";
          break;
          
        case "total cholesterol":
          explanation = test.status === "high"
            ? "High cholesterol increases the risk of heart disease. Your doctor may recommend dietary changes, exercise, or medication to help manage levels."
            : "Your cholesterol levels are within a healthy range, which is good for heart health.";
          break;
          
        default:
          explanation = `${test.status === "high" ? "Elevated" : "Low"} ${test.name} levels should be discussed with your healthcare provider for proper evaluation and guidance.`;
      }
      
      explanations.push(explanation);
    }

    return { summary, explanations };
  }

  // Guardrail method to check for hallucinated tests
  validateTestsAgainstInput(normalizedTests: TestResult[], originalInput: string): boolean {
    const inputLower = originalInput.toLowerCase();
    
    for (const test of normalizedTests) {
      const testNameVariations = [
        test.name.toLowerCase(),
        test.name.toLowerCase().replace(/\s+/g, ''),
        ...this.getTestAliases(test.name)
      ];
      
      const testFoundInInput = testNameVariations.some(variation => 
        inputLower.includes(variation)
      );
      
      if (!testFoundInInput) {
        console.warn(`Potential hallucinated test detected: ${test.name}`);
        return false;
      }
    }
    
    return true;
  }

  private getTestAliases(testName: string): string[] {
    const aliases: Record<string, string[]> = {
      "hemoglobin": ["hgb", "hb", "hemoglobine"],
      "wbc": ["white blood cell", "leukocyte"],
      "glucose": ["blood sugar", "blood glucose"],
      "total cholesterol": ["cholesterol", "chol"],
      "rbc": ["red blood cell", "erythrocyte"],
      "hematocrit": ["hct", "packed cell volume"]
    };
    
    return aliases[testName.toLowerCase()] || [];
  }
}
